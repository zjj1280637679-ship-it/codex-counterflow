"""Event-scoped image previews. No RPC accepts a path. No network, file writes or global gallery."""
import base64
import hashlib
from io import BytesIO
import os
from pathlib import Path
import re
from urllib.parse import urlsplit, unquote

SUFFIXES={'.png','.jpg','.jpeg','.webp','.gif','.bmp'}
MAX_BYTES=20*1024*1024
MAX_PIXELS=32_000_000
MAX_THUMB=48*1024

class Source(dict):
    """The path is a Python-only attribute. JSON receives only the permitted label and key."""
    def __init__(self,path,key,name):
        super().__init__(key=key,name=name)
        self.path=path

def local_name(raw):
    if not isinstance(raw,str) or not raw or len(raw)>4096 or any(ord(c)<32 for c in raw):return
    if raw.lower().startswith('file:'):
        try:
            ref=urlsplit(raw)
            if ref.netloc.lower() not in ('','localhost') or ref.query or ref.fragment:return
            raw=unquote(ref.path,errors='strict')
            if re.match(r'^/[a-zA-Z]:/',raw):raw=raw[1:]
        except (UnicodeError,ValueError):
            return
    if raw.startswith('\\\\?\\') and re.match(r'^[a-zA-Z]:[\\/]',raw[4:]):raw=raw[4:]
    if not raw or raw.replace('\\','/').startswith('//') or re.search(r'[\x00-\x1F]',raw):return
    if ':' in re.sub(r'^[A-Za-z]:[\\/]','',raw):return
    if any(s=='..' for s in raw.replace('\\','/').split('/')):return
    return raw

def source(raw,thread,home,root,deny,leaf,cwd=None,generated=False):
    value=local_name(raw)
    if not value:return
    try:
        name=Path(value)
        if name.suffix.lower() not in SUFFIXES:return
        if not name.is_absolute():
            if not root:return
            base=Path(local_name(cwd)) if cwd and local_name(cwd) else root
            if not base.is_absolute():return
            name=base/name
        roots=[root] if root else []
        if generated and re.fullmatch(r'[0-9a-f-]{36}',thread):
            roots.insert(0,home/'generated_images'/thread)
        for scope in roots:
            if not name.is_relative_to(scope):continue
            if deny(str(name.relative_to(scope)),media=True):return
            resolved=name.resolve()
            if not resolved.is_relative_to(scope.resolve()):return
            if deny(str(resolved.relative_to(scope.resolve())),media=True):return
            if resolved.suffix.lower() not in SUFFIXES:return
            key=hashlib.blake2s((thread+'\n'+os.path.normcase(str(resolved))).encode(),digest_size=10).hexdigest()
            return Source(resolved,key,leaf(str(name)))
    except (OSError,ValueError,RuntimeError,TypeError):
        return

def thumbnail(src):
    """Re-encode a bounded preview of frame zero. Do not propagate EXIF or embedded profiles."""
    try:
        from PIL import Image,ImageOps
        file=src.path
        if not file.is_file() or not 0<file.stat().st_size<=MAX_BYTES:return
        with file.open('rb') as f:
            raw=f.read(MAX_BYTES+1)
        if len(raw)>MAX_BYTES:return
        with Image.open(BytesIO(raw),formats=['JPEG','PNG','WEBP','GIF','BMP']) as img:
            w,h=img.size
            if w*h>MAX_PIXELS or min(w,h)<=0:return
            if img.getexif().get(274) in (5,6,7,8):w,h=h,w
            img.thumbnail((900,900),Image.Resampling.LANCZOS)
            img=ImageOps.exif_transpose(img)
            transparent=img.has_transparency_data if hasattr(img,'has_transparency_data') else ('A' in img.getbands() or 'transparency' in img.info)
            rgb=Image.new('RGB',img.size,(25,30,40))
            if transparent:
                rgba=img.convert('RGBA')
                rgb.paste(rgba,mask=rgba.getchannel('A'))
            else:rgb.paste(img.convert('RGB'))
            for limit,q in [(896,88),(704,81),(540,73),(384,64),(288,54)]:
                rgb.thumbnail((limit,limit),Image.Resampling.LANCZOS)
                buf=BytesIO()
                rgb.save(buf,'JPEG',quality=q,optimize=True)
                payload=buf.getvalue()
                if len(payload)<=MAX_THUMB:
                    return dict(w=w,h=h,rev=hashlib.blake2s(payload,digest_size=10).hexdigest(),
                                data=base64.b64encode(payload).decode('ascii'))
    except Exception:
        # Unsupported, damaged or no longer accessible images still have a work record.
        return

def resolve(packet):
    if not packet or packet.get('state')!='ok':return packet
    media=[row for row in packet['lines'] if row[0]=='media']
    if not media:return packet
    # Decode after filtering. A cold session only plays its final item.
    selected=media[-1:] if packet.get('full') and packet['lines'][-1][0]=='media' else ([] if packet.get('full') else media[-3:])
    previews={}
    # Never substitute another file if the recorded image disappeared.
    for row in reversed(selected):
        fields=row[4]
        for slot in ('result','original'):
            target=fields.get(slot)
            if not isinstance(target,Source):continue
            key=target['key']
            if key not in previews and len(previews)<4:
                preview=thumbnail(target)
                if preview:previews[key]=preview
    if previews:packet['previews']=previews
    return packet

def observation(result,original=None,edit=False,generated=False,failed=False):
    if failed:return ('err','图像操作失败','','')
    title='编辑图片' if edit else '生成图片' if generated else '查看图片'
    label=result['name'] if result else ''
    return ('media',title,label,'',{'kind':'edit' if edit else 'create' if generated else 'view',
        'result':result,'original':original if edit else None})

def edit_pair(command):
    """Match one explicit input and output on a known synchronous operation."""
    if not isinstance(command,str) or len(command)>4096 or re.search(r'[\r\n|&><]',command):return
    # Do not infer an edit from unrelated views, prose, command output or an arbitrary script.
    literal=r'''(['"])([^'"\r\n$\x60*?<>|]+?\.(?:png|jpe?g|gif|webp|bmp))\1'''
    if re.match(r'(?i)^(?:magick(?:\.exe)?|convert(?:\.exe)?)\s+',command):
        if ';' in command:return
        tokens=re.findall(r'''"[^"]*"|'[^']*'|\S+''',command)
        files=[s.strip('\'"') for s in tokens if Path(s.strip('\'"')).suffix.lower() in SUFFIXES]
        if len(files)==2 and tokens[-1].strip('\'"')==files[1]:return tuple(files)
        return
    launch=re.fullmatch(r'''(?i)(?:node(?:\.exe)?\s+-e|(?:python(?:3(?:\.\d+)?)?|py)(?:\.exe)?(?:\s+-[BIu]+)*\s+-c)\s+(['"])(.*)\1\s*''',command.strip())
    if not launch:return
    script=launch[2].replace('\\"','"').replace("\\'","'")
    if re.search(r'\b(?:if|for|while|eval|exec|function)\b',script):return
    if command.lower().startswith('node'):
        start=r'''(?:\bsharp|\brequire\(['"]sharp['"]\))\s*\(\s*'''
        end=r'\.toFile\(\s*'
    else:
        start=r'\bImage\.open\(\s*r?'
        end=r'\.save\(\s*r?'
    inp=re.findall(start+literal,script,re.I)
    out=re.findall(end+literal,script,re.I)
    if len(inp)!=1 or len(out)!=1:return
    a=script.find(inp[0][1]);b=script.find(out[0][1],a+1)
    if b<=a or ';' in script[a:b]:return
    return inp[0][1].replace('\\\\','\\'),out[0][1].replace('\\\\','\\')
