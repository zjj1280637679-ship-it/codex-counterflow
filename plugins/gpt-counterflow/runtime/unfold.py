"""Plain terminal rows for shell commands and UI checks, with local redaction."""
import base64
import json
import re

LIMIT=512*1024
ANSI=re.compile(r'\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\))')
PRIVATE=re.compile(
    r'(?ix)(?:^|[\\/ \t="\x27])(?:\.env[\w.-]*|\.npmrc|\.git-credentials|\.netrc|_netrc|'
    r'kubeconfig(?:\.\w+)?|id_(?:rsa|ed25519|ecdsa|dsa)(?:\.\w+)?|'
    r'[^/\\ \t]*\.(?:pem|key|ppk|pfx|p12|jks|keystore)|(?:secrets?|credentials?)(?:[./\\][^ \t]*)?|'
    r'(?:state_\d+|thread_history_\d+)\.sqlite(?:-\w+)?|rollout-[^ \n]*\.jsonl)(?=$|[\s"\'\x60;,)\]])'
    r'|[\\/]\.codex[\\/](?:sessions|archived_sessions|memories_v2|auth\.json)'
    r'|(?:^|[;|&\n]\s*)(?:printenv|set|env|Get-Credential|Get-Clipboard|Get-History|(?:Get-ChildItem|dir|ls|gci)\s+env:)(?:[ \n;]|$)'
    r'|\b(?:os\.environ\s*(?:\[\s*["\x27](?:\w*(?:secret|key|token|pass|auth|cookie)\w*)|\.items\()|process\.env\b(?!\.))'
    r'|\$env:\w*(?:secret|key|token|pass|auth|cookie)\w*\b'
    r'|-----\s*(?:BEGIN|END) [^-]{0,55}(?:PRIVATE KEY|CERTIFICATE)-----')
NOISE=re.compile(r'(?i)(?:^|[\\/\s"\x27])(?:node_modules|\.git|\.system_generated|\.vite|\.next)[\\/]|'
                 r'(?:package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|\.min\.(?:css|js)|\.map|scenes\.jsonl|turn_state\.json)\b')
ARG_SECRET=re.compile(r'(?i)(?<!\w)-{1,2}(?:api[-_]?key|password|passwd|token|secret|access[-_]?token|auth(?:orization)?|cookie|user)\s*(?:=|\s)\s*')
CURL_SECRET=re.compile(r'(?:^|\s)(?:-u|-H)\s*(?:=|\s)\s*')
URL=re.compile(r'(?i)\b(?:https?|wss?)://[^\s"\x27\x60<>]+')
LONG_DATA=re.compile(r'(?i)data:(?:image|application|audio|video)/[^\s]*|[A-Za-z0-9+/_=-]{120,}')
KEY_INPUT=re.compile(r'(?i)\.(?:typeText|type|fill|paste|insertText|setValue|pressKey|setFiles|writeText|setInputFiles)\s*\(')
INTERNAL=re.compile(r'(?i)(?:<\|(?:system|developer)|"type"\s*:\s*"(?:response_item|session_meta|event_msg|reasoning|agent_message|user_message)"|<environment_context>|<developer_instructions>)')
SHELL=re.compile(r'''(?is)^(?:"[^"\n]*[\\/](?:pwsh|powershell)\.exe"|(?:pwsh|powershell)(?:\.exe)?)\s+-Command\s+(["'])(.*)\1$''')
FRAME=re.compile(r'(?i)\b(?:AXWebArea|AXStaticText|AXTextField|AXButton|AXWindow|AXGroup)\b|# (?:Computer Use|Selected Browser|API Reference)|\b(?:aria-label|nodeRepl\.emitImage)\b')
UI_CONTENT=re.compile(r'\.(?:getAXState(?:AndScreenshot)?|getTab|getApp|getState|listTabs|listWindows|listApps|listBrowsers|domSnapshot|innerText|textContent|allTextContents|rewriteDocumentation)\s*\(')


def text(s):
    return s if isinstance(s,str) else ''


def sanitize(line,clean):
    def url(m):
        target=m[0].split('?',1)[0].split('#',1)[0]
        if re.match(r'(?i)https?://(?:127\.0\.0\.1|localhost|\[::1\])(?:[/:]|$)',target):
            return '本地页面'
        return re.sub(r'(?i)(/start/|/auth/|/invite/)[^/]+',r'\1••••',target)
    line=ANSI.sub('',line)
    line=URL.sub(url,line)
    flag=ARG_SECRET.search(line)
    if not flag and re.search(r'(?i)\bcurl(?:\.exe)?\b',line):
        flag=CURL_SECRET.search(line)
    if flag:line=line[:flag.end()]+'••••'
    line=LONG_DATA.sub(lambda m:'••••' if len(set(m[0]))>=28 or m[0].lower().startswith('data:') else m[0],line)
    return clean(line,len(line)+64)


def statements(script):
    """Split independent statements without splitting strings or for-loop headers."""
    for line in script.splitlines():
        start=0
        quote=''
        escaped=False
        depth=0
        for i,ch in enumerate(line):
            if escaped:
                escaped=False
            elif quote:
                if ch==quote:quote=''
                elif ch=='\\' and quote!="'":escaped=True
            elif ch in ('"',"'",'`'):
                quote=ch
            elif ch=='(':depth+=1
            elif ch==')':depth=max(0,depth-1)
            elif ch==';' and not depth and line[i+1:].strip():
                yield line[start:i+1]
                start=i+1
        if start<len(line) or not line:yield line[start:]


def rows_for(value,tone,clean,script=False):
    lines=statements(value) if script else value.splitlines()
    for line in lines:
        if PRIVATE.search(line) or INTERNAL.search(line):
            yield ('wait','','已过滤敏感内容','')
        elif not NOISE.search(line):
            yield (tone,'',sanitize(line,clean) or ' ','')


def elapsed(ms):
    if type(ms) not in (int,float) or ms<0:return ''
    return f'{ms/1000:.1f} s' if ms>=1000 else f'{int(ms)} ms'


def finish(rows,ev,ms,code=None,ui=False):
    state=ev.get('state')
    tone={'error':'err','cancel':'err','running':'run'}.get(state,'ok')
    if type(code)==int:
        tone='ok' if code==0 else 'err'
        label='退出码 '+str(code)
    else:
        label={'error':'检查失败' if ui else '命令失败','cancel':'已取消','running':'执行中'}.get(
            state,'检查完成' if ui else '命令结束')
    rows.append((tone,label,'',elapsed(ms)))
    return dict(ev,kind='stream',rows=rows)


def terminal(ev,clean,cmd,output,code,ms):
    cmd=text(cmd).strip()
    wrapper=SHELL.fullmatch(cmd)
    if wrapper:cmd=wrapper[2]
    output=text(output)
    rows=[]
    if not cmd:
        rows.append(('wait','','未记录命令文本',''))
    elif len(cmd.encode('utf8'))>LIMIT or '\x00' in cmd:
        rows.append(('wait','','命令超过文本采集范围',''))
    elif PRIVATE.search(cmd) or INTERNAL.search(cmd) or ARG_SECRET.search(cmd) or (
            re.search(r'(?i)\bcurl(?:\.exe)?\b',cmd) and CURL_SECRET.search(cmd)):
        rows.append(('wait','','敏感命令已过滤',''))
        output=''
    else:
        rows.extend(rows_for(cmd,'cmd',clean,script=True))
    if output:
        if len(output.encode('utf8'))>LIMIT or '\x00' in output:
            rows.append(('wait','','二进制或超过 512 KB 的输出不进入画布',''))
        elif INTERNAL.search(output) or '-----BEGIN ' in output or '-----END ' in output:
            rows.append(('wait','','已过滤敏感输出',''))
        else:
            rows.extend(rows_for(output,'out',clean))
    return finish(rows,ev,ms,code)


def dimensions(encoded):
    # Read only the image header. Do not forward screenshots or base64 data.
    try:
        part=encoded[:8192]
        b=base64.b64decode(part+'='*(-len(part)%4),validate=True)
        if b.startswith(b'\x89PNG\r\n\x1a\n') and len(b)>=24:
            return int.from_bytes(b[16:20],'big'),int.from_bytes(b[20:24],'big')
        if b.startswith(b'\xff\xd8'):
            i=2
            while i+9<len(b) and b[i]==0xff:
                if b[i+1] in (0xc0,0xc1,0xc2,0xc3):
                    return int.from_bytes(b[i+7:i+9],'big'),int.from_bytes(b[i+5:i+7],'big')
                i+=2+int.from_bytes(b[i+2:i+4],'big')
    except (TypeError,ValueError):
        pass
    return None


def inspection_fields(item):
    """Extract operations and result evidence. The host may wrap an image inside a text block."""
    args=item.get('arguments')
    if not isinstance(args,dict):args={}
    script=text(args.get('code'))
    title=text(args.get('title'))
    evidence=[]
    def picture(encoded):
        size=dimensions(encoded)
        evidence.append('截图'+('  '+str(size[0])+' × '+str(size[1])+' px' if size else ''))
    def block(part,depth=0):
        if not isinstance(part,dict) or depth>2:return
        if part.get('type')=='image':
            picture(text(part.get('data')))
            return
        val=text(part.get('text'))
        if not val:return
        if val.lstrip().startswith(('{','[')):
            try:
                nested=json.loads(val)
            except (ValueError,RecursionError):
                nested=None
            if isinstance(nested,dict) and isinstance(nested.get('content'),list):
                for b in nested['content']:block(b,depth+1)
                return
            if isinstance(nested,dict) and nested.get('type')=='image':
                picture(text(nested.get('data')))
                return
        # Large host envelopes can be clipped during recording. Extract only a bounded header.
        captures=list(re.finditer(r'"data"\s*:\s*"((?:/9j/|iVBORw0KGgo)[A-Za-z0-9+/=]{28,8180})',val))
        if captures:
            for m in captures:picture(m[1])
            return
        if FRAME.search(val) or UI_CONTENT.search(script) or KEY_INPUT.search(script):
            return
        if (len(val.encode('utf8'))<=LIMIT and not INTERNAL.search(val)
                and not PRIVATE.search(val) and 'base64,' not in val and not LONG_DATA.search(val)):
            evidence.append(val)
    result=item.get('result') or {}
    if isinstance(result,dict):
        for part in result.get('content') or []:block(part)
    return {'arguments':{'title':title,'code':script},'observations':evidence}


def inspection(ev,clean,item):
    if 'observations' not in item:
        item.update(inspection_fields(item))
    args=item['arguments']
    title=text(args.get('title'))
    code=text(args.get('code'))
    safe_title='' if PRIVATE.search(title) or INTERNAL.search(title) else sanitize(title,clean)
    rows=[('ui','检查界面',safe_title,'')]
    if code and not (PRIVATE.search(code) or INTERNAL.search(code) or len(code.encode('utf8'))>LIMIT):
        protect=False
        for line in statements(code):
            if protect:
                if ')' in line:protect=False
                continue
            target=KEY_INPUT.search(line)
            if target:
                protect=')' not in line[target.end():]
                line=line[:target.end()]+'••••)'
            rows.append(('js','',sanitize(line,clean) or ' ',''))
    elif code:
        rows.append(('wait','','已过滤敏感或超长脚本',''))
    else:
        rows.append(('js','','cua_repl.js',''))
    for value in item['observations']:
        rows.extend(rows_for(text(value),'out',clean))
    return finish(rows,ev,item.get('durationMs'),ui=True)
