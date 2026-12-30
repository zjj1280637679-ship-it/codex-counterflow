"""Local extensions. Only operator-enabled packages in the installed plugin folder (Counterflow public preview).
No thread content, workspace paths or code supplied by a client enter this loader.
"""
import json
import os
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]/'packs'
ID = re.compile(r'[a-z][a-z0-9-]{0,35}')
SCRIPT = re.compile(r'[a-z][a-z0-9-]{0,35}\.js')
BAD = (OSError, UnicodeError, ValueError, TypeError, RecursionError, RuntimeError, OverflowError)
# Hard resource budgets belong to the host, not to an individual performance.
# Reuse the previous total script and registration budgets, independent of file count.
MANIFEST_BYTES=4096
CONFIG_BYTES=32768
TEXTURE_BYTES=2400000
SCRIPT_BYTES=98304
SCRIPT_TOTAL=8*SCRIPT_BYTES
STYLE_BYTES=49152
CATALOG_BYTES=32*(SCRIPT_TOTAL+CONFIG_BYTES+2*STYLE_BYTES+MANIFEST_BYTES)


def read(path, limit=131072):
    if path.resolve()!=path or not path.is_file() or path.stat().st_size>limit:
        raise ValueError('unavailable')
    return path.read_text(encoding='utf8')


def performance(root=ROOT):
    try:
        path=root.resolve()/'performance.json'
        if not path.exists():
            return {}
        values=json.loads(read(path,CONFIG_BYTES))
        if isinstance(values,dict):
            literal(values)
            return values
    except BAD:
        pass
    return None


def registered(root):
    try:
        root = root.resolve()
        ids = json.loads(read(root/'enabled.json', MANIFEST_BYTES))
    except BAD:
        return
    if not isinstance(ids, list):
        return
    policy=(performance(root) or {}).get('mount')
    def budget(name):
        value=policy.get(name) if isinstance(policy,dict) else None
        return int(value) if type(value) in (int,float) and 0<value<=MANIFEST_BYTES and int(value)==value else 0
    pack_limit,script_limit=budget('packLimit'),budget('scriptLimit')
    seen = {'none'}
    accepted=0
    for key in ids:
        if pack_limit and accepted>=pack_limit:
            break
        if not isinstance(key, str) or not ID.fullmatch(key) or key in seen:
            continue
        seen.add(key)
        folder = root/key
        try:
            meta = json.loads(read(folder/'pack.json', MANIFEST_BYTES))
            if not isinstance(meta, dict) or meta.get('api')!=1 or meta.get('id')!=key:
                continue
            title, kind = meta.get('title'), meta.get('kind')
            if not isinstance(title, str) or not 1<=len(title)<=30 or kind not in ('skin','tool'):
                continue
            scripts = meta.get('scripts', ['stage.js'])
            if not isinstance(scripts, list) or not scripts or (script_limit and len(scripts)>script_limit) or not all(isinstance(s,str) and SCRIPT.fullmatch(s) for s in scripts):
                continue
            spec=dict(id=key,title=title,kind=kind,assets=meta.get('assets') is True)
            if meta.get('config') is True:
                spec['config']=True
            accepted+=1
            yield folder, spec, scripts
        except BAD:
            continue


def assets(key, root=ROOT):
    if not isinstance(key,str) or not ID.fullmatch(key):
        raise ValueError('pack')
    for folder, spec, _ in registered(root):
        if key==spec['id'] and spec['assets']:
            try:
                values=json.loads(read(folder/'assets.json', TEXTURE_BYTES))
                if isinstance(values,dict) and all(ID.fullmatch(k) and isinstance(v,str) and re.fullmatch('[A-Za-z0-9+/=]+',v) for k,v in values.items()):
                    return values
            except BAD:
                break
    raise ValueError('assets')


def literal(data):
    text=json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',',':')).replace('<','\\u003c')
    text.encode('utf8')  # Reject an isolated surrogate within this pack, not at page delivery.
    return text


def atmosphere(root=ROOT):
    try:
        data=json.loads(read(root.resolve()/'atmosphere.json', 8192))
        return literal(data) if isinstance(data,dict) else ''
    except BAD:
        return ''


def registrations(root=ROOT, offline=False):
    # Per-module script tags isolate syntax errors. Pack code must be locally trusted.
    # The standalone preview embeds art. Native panels only request it on activation.
    blocks=[]
    remaining=CATALOG_BYTES
    for folder, spec, scripts in registered(root):
        try:
            parts=[]
            available=min(SCRIPT_TOTAL,remaining)
            for file in scripts:
                script=read(folder/file, min(SCRIPT_BYTES,available))
                available-=len(script.encode('utf8'))
                parts.append(script)
            body='\n'.join(parts)
            if '</script' in body.lower() or '<!--' in body:
                continue
            for name, filename in [('css','stage.css'), ('controls','controls.html')]:
                if (folder/filename).exists():
                    spec[name]=read(folder/filename, STYLE_BYTES)
            # One optional, fixed local data file per trusted pack. Parse as
            # JSON, never as program text. Invalid data isolates just that pack.
            if spec.get('config'):
                config=json.loads(read(folder/'config.json', CONFIG_BYTES))
                if not isinstance(config,dict):
                    continue
                spec['config']=config
            if offline and spec['assets']:
                spec['data']=assets(spec['id'],root)
            block='<script>\n"use strict";\npackBank.register('+literal(spec)+', function(ctx,textures){\n'+body+'\n});\n</script>'
            size=len(block.encode('utf8'))
            if size>remaining:
                continue
            remaining-=size
            blocks.append(block)
        except BAD:
            continue
    return '\n'.join(blocks)
