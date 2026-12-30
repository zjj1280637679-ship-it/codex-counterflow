"""Independent copy of the local workspace's redaction and work-item adapter.
Only public work rows reach the terminal. Chat and reasoning are excluded.
"""
from functools import lru_cache
import os
import hashlib
import re
import sqlite3
import json
import unfold
import pictures
import scan
import selection_policy
import neighbors
from pathlib import Path

HOME = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex")
DB = HOME / "thread_history_1.sqlite"


def connect():
    db = sqlite3.connect(DB.as_uri() + "?mode=ro", uri=True, timeout=.25)
    db.execute("PRAGMA query_only = ON")
    return db


# Runs locally before the iframe receives any data. No dependence on another plugin.
_HIDDEN_FILES = frozenset((
    'runtime.json', 'bridge.json', 'authorized_keys', 'kubeconfig', '_netrc', 'scenes.jsonl',
    'turn_state.json', 'package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml',
    'cargo.lock', 'composer.lock', 'bun.lock', 'bun.lockb', 'poetry.lock', 'pipfile.lock', 'uv.lock',
    'thumbs.db', 'desktop.ini', 'gradle.lockfile',
))
_HIDDEN_DIRS = frozenset(('node_modules', '__pycache__', 'bower_components'))
_PRIVATE_NAME = re.compile(r'(?i)(?:^id_(?:rsa|ed25519|ecdsa|dsa)(?:\.|$)|secrets?|credentials?|passw(?:or)?d|api[_-]?key|token\b|^ext_prefs|^kubeconfig(?:\.|$))')
_HIDDEN_ENDS = ('.key','.pem','.p12','.pfx','.ppk','.crt','.cer','.der','.jks','.keystore','.env',
    '.min.js','.min.css','.map','.tmp','.bak','.backup','.lock','.swp','~','.wasm','.exe','.dll',
    '.bin','.db','.sqlite','.sqlite3','.db-wal','.sqlite-wal','.woff','.woff2','.otf','.ttf','.eot','.pyc',
    '.7z','.zip','.tar','.gz','.xz','.rar','.bz2','.mp4','.mkv','.avi','.mov','.mp3','.m4a','.wav',
    '.ogg','.flac','.webm','.so','.o','.obj','.class','.pdb','.docx','.pptx','.xlsx','.pdf')
_IMAGE_ENDS = ('.png','.jpg','.jpeg','.webp','.gif','.bmp','.ico','.avif','.heic','.psd')
def filtered_path(raw, media=False, extracted=False):
    if not isinstance(raw,str) or not raw:
        return False
    parts = raw.replace('\\','/').casefold().split('/')
    if any(p in _HIDDEN_DIRS or (p.startswith('.') and p!='.') or _PRIVATE_NAME.search(p) for p in parts):
        return True
    name = parts[-1].rstrip(' .')
    if extracted and name.endswith(('.docx','.pdf')):return False
    return name in _HIDDEN_FILES or name.endswith(_HIDDEN_ENDS) or (not media and name.endswith(_IMAGE_ENDS))

_NUMERIC = frozenset(('MAX_TOKENS','MIN_TOKENS','TOKEN_LIMIT','TOKEN_COUNT','TOKEN_BUDGET','TOKEN_SIZE',
    'TOTAL_TOKENS','PROMPT_TOKENS','COMPLETION_TOKENS','OUTPUT_TOKENS','INPUT_TOKENS'))
_PEM = re.compile(r'(?i)-----\s*(?:BEGIN|END) [^\r\n]{0,55}?(?:PRIVATE KEY|CERTIFICATE|PGP PRIVATE KEY BLOCK)-----')
_AUTH = re.compile(r"""(?im)(?<![\w-])([a-z0-9_-]{0,64}(?:tokens?|cookie|authorization|session[_-]?id|session[_-]?key|api[_-]?key|password|passwd|secret|private[_-]?key|access[_-]?key)[a-z0-9_-]{0,64})["']?[ \t]*[:=][ \t]*([^\r\n]*)""")
def mask_text(text):
    # Even an excerpt might omit either boundary of a key, so omit the whole block.
    if _PEM.search(text):
        text = re.sub(r'(?is)-----BEGIN [^\r\n]{0,55}?(?:PRIVATE KEY|CERTIFICATE|PGP PRIVATE KEY BLOCK)-----.*?(?:-----END [^\r\n]{0,55}?-----|\Z)','••••',text)
        if _PEM.search(text):
            return '••••'
    def masked(m):
        if m[1].upper() in _NUMERIC and re.fullmatch(r'[0-9]+[ \t]*[,;]?[ \t]*',m[2]):
            return m[0]
        return m[0][:m.start(2)-m.start(0)]+'••••'
    text = _AUTH.sub(masked,text)
    text = re.sub(r'(?i)\b(?:basic|bearer)[ \t]+[A-Za-z0-9._~+/=-]+','••••',text)
    text = re.sub(r'(?i)\b(?:eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|AKIA[A-Z0-9]{16}|xox[baprs]-[a-z0-9-]{10,})','••••',text)
    return re.sub(r'(?i)([a-z][a-z0-9+.-]*://)[^\s/@:]+:[^\s/@]+@',r'\1••••@',text)


def for_thread(thread, root_provider, neighbor_from=0, policy=None):
    THREAD = thread
    selection = selection_policy.current()
    local_root = lru_cache(maxsize=1)(root_provider)
    neighbor_budget = [8]

    def first_message(db):
        # Only the ordinal is needed to choose the current turn. Never fetch a prompt.
        n, = db.execute("""SELECT max(rollout_ordinal) FROM thread_items
            WHERE thread_id=? AND item_type='userMessage'""",(THREAD,)).fetchone()
        if n is not None:
            return n
        last, = db.execute("SELECT max(rollout_ordinal) FROM thread_items WHERE thread_id=?",(THREAD,)).fetchone()
        return (last or 0) + 1

    def fields(db, n, expr):
        # Only internal, fixed JSON field selectors. No query can be supplied by the viewer.
        return db.execute("SELECT " + expr + " FROM thread_items WHERE thread_id=? AND rollout_ordinal=?",
                          (THREAD, n)).fetchone()


    def clean(s, size=180):
        s = mask_text(str(s or ''))
        s = re.sub(r"(?i)\b(?:sk-[a-z0-9_-]{15,}|gh[pousr]_[a-z0-9_]{16,}|github_pat_[a-z0-9_]{16,}|Bearer\s+[a-z0-9._~+/-]+)", '••••', s)
        s = re.sub(r"""(?im)((?:api[_-]?key|access[_-]?token|authorization|password|secret|private[_-]?key|token)["']?\s*[:=]\s*)[^\n]+""", r"\1••••", s)
        s = re.sub(r'https?://(?:127\.0\.0\.1|localhost)[^\s)]+', '本地页面', s)
        s = re.sub(r"(?im)[a-z]:[\\/]Users[\\/][^\\/\n]+[\\/]", "~/", s)
        return s[:size] + ('…' if len(s) > size else '')


    def leaf(p):
        return clean(re.split(r'[/\\]', str(p or ''))[-1], 90)


    def allowed(p,extracted=False):
        if filtered_path(p,media=True,extracted=extracted) or not p or not isinstance(p, str) or p.startswith(('\\\\', '//')):
            return None
        ROOT = local_root()
        if ROOT is None:
            return None
        path = Path(p)
        try:
            path = (ROOT / path).resolve()
            local = path.relative_to(ROOT)
            if any(part.startswith('.') or re.search(
                    r'(?i)(?:credentials?|passw(?:or)?d|secrets?|api[_-]?key|\.pem$|\.key$|\.env\b|^id_rsa|token\b)',part)
                    for part in local.parts):
                return None
            return path
        except (OSError, ValueError, RuntimeError):
            return None


    def document_id(p):
        # Bind an edit to a file without exposing a directory name to the iframe.
        return hashlib.blake2s(os.path.normcase(str(p)).encode('utf8'),digest_size=10).hexdigest()

    def excerpt(op, raw):
        """Select a compact real diff. Keep source order, hunk numbers and both sides of a replacement."""
        if not raw or not isinstance(raw, str) or len(raw.encode("utf-8")) > 512*1024:
            return []
        old = new = None
        rows, pairs = [], {}
        minus, plus = [], []
        limits = {"-":selection['editRemoved'], "+":selection['editAdded']}
        counts = {"-":0, "+":0}

        def close_block():
            for a,b in zip(minus,plus):
                pairs[a],pairs[b]=b,a
            minus.clear()
            plus.clear()

        for line_number,line in enumerate(raw.splitlines(),1):
            if op in ('add','delete'):
                sign, text, no = ('+' if op == 'add' else '-'), line, line_number
            else:
                if line.startswith('@@'):
                    close_block()
                    header = re.match(r'^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@', line)
                    old,new = map(int,header.groups()) if header else (None,None)
                    continue
                if old is None and line.startswith(('--- ', '+++ ')):
                    continue
                if line.startswith(' '):
                    close_block()
                    if old is not None:
                        old += 1
                        new += 1
                    continue
                if not line.startswith(('+','-')):
                    continue
                sign, text = line[0], line[1:]
                no = new if sign=='+' else old
                if sign=='-' and plus:
                    close_block()
                if sign=='+' and new is not None:
                    new+=1
                if sign=='-' and old is not None:
                    old+=1
            if (not text.strip() and op not in ('add','delete')) or counts[sign]>=limits[sign]:
                continue
            counts[sign]+=1
            (minus if sign=='-' else plus).append(len(rows))
            # Redact the entire line before cropping, so the crop cannot remove a sensitive field name.
            rows.append([sign,no,clean(text,len(text))])
            if counts==limits:
                break
        close_block()

        # Give both signs room before admitting more lines of either.
        keep = dict(counts)
        while sum(keep.values())>selection['editRows']:
            keep['-' if keep['-']>=keep['+'] else '+']-=1
        width=selection['editChars']
        shift=min(selection['editStartShiftAt'],width-2)
        leading=min(selection['editLeadingChars'],width-3)
        chosen = []
        for i, (sign,no,text) in enumerate(rows):
            if not keep[sign]:
                continue
            keep[sign]-=1
            if len(text)>width:
                focus=0
                if i in pairs:
                    other=rows[pairs[i]][2]
                    size=min(len(other),len(text))
                    while focus<size and text[focus]==other[focus]:
                        focus+=1
                    if focus==len(text)==len(other):
                        focus=0
                start=0 if focus<shift else max(0,min(focus-leading,len(text)-(width-1)))
                if start:
                    text='…'+text[start:]
                if len(text)>width:
                    text=text[:width-1]+'…'
            chosen.append([sign,no,text])
        return chosen


    def files(db, n, ok):
        result = []
        for row in db.execute("""SELECT json_extract(v.value,'$.path'),json_extract(v.value,'$.kind.type'),
              CASE WHEN length(CAST(json_extract(v.value,'$.diff') AS BLOB)) <= 524288 THEN json_extract(v.value,'$.diff') END
            FROM thread_items t,json_each(t.item_json,'$.changes') v
            WHERE t.thread_id=? AND t.rollout_ordinal=?""", (THREAD,n)):
            path, op, diff = row
            if filtered_path(path):
                continue
            if _PEM.search(diff or ''):
                diff = ''
            p = allowed(path)
            title = {'add':'新建','delete':'删除','update':'修改'}.get(op, '改动')
            if not p:
                result.append({'title':'文件改动','name':'未展示内容','rows':[]})
                continue
            rows=excerpt(op,diff) if ok and (not policy or 'patch' in policy.keys) else []
            frame=None
            if rows and op=='update' and (not policy or 'around' in policy.keys) and not filtered_path(str(p.relative_to(local_root()))):
                try:
                    frame=neighbors.frame(diff,rows,p,local_root(),clean,filtered_path,_PEM,neighbor_budget if n>=neighbor_from else [0])
                except (OSError,ValueError,TypeError,IndexError):
                    pass
            result.append({'title':title,'name':leaf(path),'docId':document_id(p),'rows':rows,'frame':frame,
                           'doc':p.suffix.lower() in ('.md','.mdx','.txt','.rst','.adoc')})
        return result


    def tool(db, n):
        host, op = fields(db,n,"json_extract(item_json,'$.server'),json_extract(item_json,'$.tool')")
        if host == 'gpt_counterflow' or op in ('counterflow_open', 'counterflow_read', 'counterflow_assets','counterflow_save_fields'):
            return None, ''
        if str(op).split('.')[-1] in ('swarm_wait','read_board','ask_question','request_user_input','request_user_input_async','send_message_to_user_async'):
            return None, ''
        if host=='levity' and op in ('levity_stage_data','levity_canvas_panel'):
            return None, ''
        if host == 'codex_apps' and op == 'github.fetch_file':
            path, = fields(db,n,"json_extract(item_json,'$.arguments.path')")
            return (None, '') if filtered_path(path) else ('读取仓库文件', leaf(path))
        if host == 'codex_apps' and str(op).startswith('github.'):
            return ('检索 GitHub' if 'search' in op else '查阅 GitHub'), ''
        return {('cua_repl','js'):'检查界面', ('node_repl','js'):'运行脚本',
                ('levity','screen_capture'):'查看画面', ('codex_app','open_in_codex'):'打开侧栏',
                ('levity','canvas'):'调用画布'}.get((host,op),'调用工具'), ''


    def inspect_source(ev,cmd,out,code,cwd):
        # Only direct, unambiguous single-file reads. Never re-open a file from a command.
        if not isinstance(cmd,str) or not isinstance(out,str) or not out.strip() or code != 0:
            return
        if len(cmd)>4096 or len(out)>unfold.LIMIT or len(out.encode('utf8'))>unfold.LIMIT:
            return
        if '\x00' in out or unfold.INTERNAL.search(out) or '-----BEGIN ' in out or '-----END ' in out:
            return
        command=scan.command_line(cmd)
        if unfold.PRIVATE.search(command) or unfold.INTERNAL.search(command) or unfold.NOISE.search(command):
            return
        # Options that do not change the first source line number.
        flag=r'(?:-LiteralPath|-Path|-Raw|-Encoding\s+utf-?8|-TotalCount\s+\d+|-First\s+\d+)'
        match=re.fullmatch(r'''(?ix)(?:get-content|gc|type|cat|head(?:\s+-n\s+\d+)?)\s+
          (?:'''+flag+r'''\s+)*(?:'([^'$*?;\r\n|]+)'|"([^"$*?;\r\n|]+)"|([^\s'"$*?;|]+))
          (?:\s+'''+flag+r''')*(?:\s*\|\s*Select-Object\s+-First\s+\d+)?\s*''',command)
        first=1
        doc=scan.document_command(command)
        if match:
            name=next(v for v in match.groups() if v is not None)
        elif doc:
            name=doc
        else:
            selected=re.fullmatch(r'''(?i)(?:get-content|gc|cat)\s+(?:-LiteralPath\s+|-Path\s+)?['"]?([^'"\r\n|;$]+?)['"]?\s*\|\s*Select-Object\s+-Skip\s+(\d+)(?:\s+-First\s+\d+)?\s*''',command)
            sed=re.fullmatch(r'''sed\s+-n\s+['"]?(\d+)(?:,\d+)?p['"]?\s+['"]?([^'"\r\n|;$]+?)['"]?''',command)
            if selected:name=selected[1];first=int(selected[2])+1
            elif sed:name=sed[2];first=int(sed[1])
            else:return
        if not doc and (filtered_path(name) or not re.search(r'\.[a-zA-Z0-9]{1,12}$',name)):return
        if cwd and isinstance(cwd,str) and Path(cwd).is_absolute() and not Path(name).is_absolute():
            name=str(Path(cwd)/name)
        p=allowed(name,extracted=bool(doc))
        if p is None:return
        rows=[]
        width=selection['readChars']
        for i,line in enumerate(out.splitlines()[:selection['readRows']],first):
            if unfold.PRIVATE.search(line) or unfold.NOISE.search(line):
                value='••••'
            else:
                value=unfold.sanitize(line,clean)
            rows.append(('code','',value[:width]+('…' if len(value)>width else ''),'',i))
        if any(r[2].strip() for r in rows):
            action='文档摘录' if doc else '阅读'
            return dict(ev,kind='stream',rows=[('file',action,leaf(name),'',document_id(p)),*rows])

    def image_source(path,cwd=None):
        return pictures.source(path,THREAD,HOME,local_root(),filtered_path,leaf,cwd,True)

    def scan_file(name,cwd):
        if not pictures.local_name(name) or filtered_path(name):return
        value=Path(name)
        if cwd and isinstance(cwd,str) and pictures.local_name(cwd) and Path(cwd).is_absolute() and not value.is_absolute():
            value=Path(cwd)/value
        p=allowed(str(value))
        if not p or not local_root():return
        label='/'.join(p.relative_to(local_root()).parts[-2:])
        return document_id(p),clean(label,80)

    def terminal(db, n, ev):
        values=fields(db,n,"""json_extract(item_json,'$.command'),
            json_extract(item_json,'$.aggregatedOutput'),json_extract(item_json,'$.exitCode'),
            json_extract(item_json,'$.durationMs')""")
        cwd,=fields(db,n,"json_extract(item_json,'$.cwd')")
        if cwd:
            cwd=pictures.local_name(cwd)
            if not cwd or not Path(cwd).is_absolute():return unfold.terminal(ev,clean,*values)
        if values[2]==0 and ev.get('state')=='done':
            command=scan.command_line(values[0])
            search=scan.project(ev,command,values[1],cwd,clean,scan_file,selection)
            if search:return search
            if not unfold.PRIVATE.search(command) and not unfold.ARG_SECRET.search(command):
                pair=pictures.edit_pair(command)
                if pair:
                    old,new=(image_source(p,cwd) for p in pair)
                    # Disambiguate an overwrite from a true input/output pair.
                    if old and new and old['key']==new['key']:old=None
                    return dict(ev,kind='stream',rows=[pictures.observation(new,old,True)])
        view=inspect_source(ev,*values[:3],cwd)
        return view or unfold.terminal(ev,clean,*values)


    def project(db, meta, picture):
        n, typ, created, end, version = meta
        ev = dict(id=n, at=end or created, kind='action')
        if typ in ('reasoning','userMessage','agentMessage'):
            return None
        if typ in ('userInput','requestUserInput','userInputRequest','enteredReviewMode','exitedReviewMode'):
            return None
        if typ == 'webSearch':
            query, mode, target = fields(db,n,"""json_extract(item_json,'$.query'),
                json_extract(item_json,'$.action.type'), json_extract(item_json,'$.action.url')""")
            hits=[]
            for title, domain in db.execute("""SELECT json_extract(v.value,'$.title'),
                 json_extract(v.value,'$.domain') FROM thread_items t,json_each(t.item_json,'$.results') v
                 WHERE t.thread_id=? AND t.rollout_ordinal=? LIMIT 8""",(THREAD,n)):
                if title and [clean(title,110),clean(domain,60)] not in hits:
                    hits.append([clean(title,110),clean(domain,60)])
            heading={'openPage':'查阅网页','findInPage':'页内查找'}.get(mode,'网页检索')
            q=query or target or ''
            if q and isinstance(q,str):
                # A verbatim user question reused as a search string is redundant.
                # SQLite compares only the same turn. It returns a boolean, never the prompt.
                repeat = db.execute("""SELECT EXISTS(
                    SELECT 1 FROM thread_items t,json_each(t.item_json,'$.content') v
                    WHERE t.thread_id=? AND t.rollout_ordinal=(
                       SELECT max(rollout_ordinal) FROM thread_items WHERE thread_id=? AND item_type='userMessage'
                       AND rollout_ordinal<=?)
                    AND json_extract(v.value,'$.type')='text'
                    AND trim(json_extract(v.value,'$.text'))=trim(?) COLLATE NOCASE)""",(THREAD,THREAD,n,q)).fetchone()[0]
                if repeat:
                    q=''
            if str(q).startswith(('http:','https:')):
                q=re.split('[?#]',q)[0]
            return dict(ev,kind='search',title=heading,text=clean(q,170),hits=hits)
        if typ in ('commandExecution','mcpToolCall','fileChange','imageGeneration','collabAgentToolCall'):
            status, = fields(db,n,"json_extract(item_json,'$.status')")
            ev['state']={'completed':'done','failed':'error','cancelled':'cancel','canceled':'cancel',
                         'inProgress':'running','in_progress':'running','running':'running',
                         'declined':'cancel','interrupted':'cancel'}.get(status,'')
        if typ=='commandExecution':
            return terminal(db,n,ev)
        if typ in ('plan','planUpdate'):
            counts=db.execute("""SELECT count(*),sum(json_extract(p.value,'$.status')='completed')
                FROM thread_items t,json_each(t.item_json,'$.plan') p WHERE t.thread_id=? AND
                t.rollout_ordinal=? AND p.type='object'""",(THREAD,n)).fetchone()
            return dict(ev,kind='plan',title='更新计划',total=counts[0],done=counts[1] or 0)
        if typ=='mcpToolCall':
            title, name=tool(db,n)
            if not title:
                return None
            if title=='检查界面':
                raw,=fields(db,n,'item_json')
                return unfold.inspection(ev,clean,json.loads(raw))
            return dict(ev,title=title,name=name)
        if typ=='fileChange':
            changes=files(db,n,ev['state']=='done')
            return dict(ev,kind='file',title='文件改动',files=changes) if changes else None
        if typ in ('imageView','imageGeneration'):
            path,saved,src,edit=fields(db,n,"""json_extract(item_json,'$.path'),json_extract(item_json,'$.savedPath'),
                json_extract(item_json,'$.sourcePath'),json_extract(item_json,'$.isEdit')""")
            generated=typ=='imageGeneration'
            edit=generated and bool(edit or src)
            result=image_source(saved or path)
            old=image_source(src) if edit else None
            if old and result and old['key']==result['key']:old=None
            if ev.get('state')=='running':return dict(ev,title='图像处理中')
            return dict(ev,kind='stream',rows=[pictures.observation(result,old,edit,generated,
                         ev.get('state') in ('error','cancel'))])
        if typ=='subAgentActivity':
            kind, = fields(db,n,"json_extract(item_json,'$.kind')")
            return dict(ev,title={'started':'子代理开始工作','completed':'子代理结束',
                                  'interacted':'子代理协作'}.get(kind,'子代理动态'))
        return dict(ev,title={'contextCompaction':'整理上下文','collabAgentToolCall':'调度子代理',
                              'plan':'更新计划'}.get(typ,'工具活动'))

    return first_message, project, allowed
