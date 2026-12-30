"""A read-only, thread-scoped tail. Only a list of display lines crosses the UI boundary."""
from collections import OrderedDict, deque
from contextlib import closing
from pathlib import Path
import hashlib
import os
import re
import secrets
import sqlite3
import worklog
import journal
import pictures
import capture

UUID = re.compile(r'[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}')
TYPES = ('commandExecution','mcpToolCall','fileChange','webSearch','plan','planUpdate',
         'imageView','imageGeneration','subAgentActivity','collabAgentToolCall','contextCompaction')
COLUMNS = "rollout_ordinal,item_type,created_at_ms,completed_at_ms,updated_at_ordinal"
WHERE = "thread_id=? AND item_type IN (" + ','.join('?' for _ in TYPES) + ')'
# Revisions hold only metadata. Two views never consume each other's events.
history = OrderedDict()


def owner(meta):
    meta = meta if isinstance(meta,dict) else {}
    values = [meta[k] for k in ('codex/threadId','codex/thread_id','threadId','thread_id','openai/threadId')
              if k in meta and meta[k] is not None]
    if not values:
        values = [os.getenv('CODEX_THREAD_ID')]
    if not all(isinstance(v,str) and UUID.fullmatch(v) for v in values) or len(set(values))!=1:
        return None
    return values[0]


def room(thread):
    return hashlib.sha256(('counterflow/v1/'+thread).encode()).hexdigest()[:24] if thread else ''


def root_for(thread):
    try:
        with closing(sqlite3.connect((worklog.HOME/'state_5.sqlite').as_uri()+'?mode=ro',
                                     uri=True,timeout=.15)) as db:
            row = db.execute("SELECT cwd FROM threads WHERE id=?", (thread,)).fetchone()
        if row and isinstance(row[0],str):
            name = row[0]
            if name.startswith('\\\\?\\') and re.match(r'^[a-zA-Z]:[\\/]',name[4:]):
                name = name[4:]
            path = Path(name)
            if path.is_absolute() and not path.drive.startswith('\\') and path != path.parent:
                return path.resolve()
    except (OSError,sqlite3.Error,ValueError,RuntimeError):
        pass
    return None


def lines_for(e):
    kind, state = e['kind'], e.get('state','')
    if kind=='stream':
        rows=e['rows']
        if len(rows)>256:
            # Bound a single packet before sending it to the view.
            yield from rows[:8]
            yield ('wait','','共 '+str(len(rows))+' 行 · 选段','')
            yield from rows[-7:]
        else:
            yield from rows
        return
    tone = {'done':'ok','running':'run','error':'err','cancel':'err'}.get(state,'work')
    suffix = {'error':'失败','cancel':'取消','running':'执行中'}.get(state,'')
    if kind == 'file':
        for f in e['files']:
            head=('err' if tone=='err' else 'file', f["title"], f["name"], suffix,f.get('docId'))
            yield (*head,f['frame']) if f.get('frame') else head
            for op, no, text in f['rows']:
                yield ('add' if op=='+' else 'del', '',text,'',no)
        return
    if kind == 'search':
        yield ('find',e['title'],e.get('text') or '','')
        for name,domain in e.get('hits',[]):
            yield ('src','',name,domain)
        return
    if kind == 'plan':
        yield ('find',e['title'],f"{e['done']} / {e['total']}" if e['total'] else '','')
        return
    parts=[]
    if e.get('summary'):
        parts.append(e['summary'])
    if e.get('code') not in (None,0):
        parts.append('退出码 '+str(e['code']))
    elif suffix:
        parts.append(suffix)
    if e.get('lines'):
        parts.append(str(e['lines'])+' 行')
    if 'ms' in e:
        ms=e['ms']
        parts.append(f'{ms/1000:.1f} s' if ms>=1000 else f'{ms} ms')
    if kind=='image' and tone!='err':
        tone='file'
    yield (tone,e['title'],e.get('name') or '',' · '.join(parts))


def read(args,meta):
    # A new view must bind and recover its per-room selection BEFORE any work is sent.
    if isinstance(args,dict) and set(args)=={'probe'} and args['probe'] is True:
        tag=room(owner(meta))
        return dict(state='ok',binding=tag,lines=[],after=0,probe=True,**capture.preference(tag)) if tag else {'state':'unbound'}
    policy=None
    if isinstance(args,dict) and 'fields' in args:
        args=args.copy()
        policy=capture.Selection(args.pop('fields'))
    elif (tag:=room(owner(meta))):
        saved=capture.preference(tag)
        if 'selection' in saved:policy=capture.Selection(saved['selection'])
    result=_read(args,meta,policy)
    if policy and result.get('state')=='ok':
        result['capture']=policy.report
    return pictures.resolve(result)


def _read(args,meta,policy=None):
    thread = owner(meta)
    if not thread:
        return {'state':'unbound'}
    tag = room(thread)
    if (not isinstance(args,dict) or set(args)-{'binding','after'} or
            ('binding' in args and args['binding']!=tag) or
            ('after' in args and ('binding' not in args or type(args['after'])!=int))):
        return {'state':'mismatch'}
    rev = args.get('after',0)
    prev = history.get(rev)
    if prev and prev[0]!=tag:
        return {'state':'mismatch'}
    seen = prev[1] if prev else {}
    try:
        # Resume may rotate the journal long before the history index is updated.
        result=journal.read(thread,tag,rev,lines_for,root_for,policy)
        if result is not None:
            if policy:policy.report['source']='journal'
            return result
    except (sqlite3.Error,OSError,ValueError,TypeError,RuntimeError):
        return {'state':'busy'}
    if policy:policy.report['source']='history'
    try:
        with closing(worklog.connect()) as db:
            db.execute('BEGIN')
            if prev and seen:
                # Catch in-place completions as well as inserts. Limit each page, not the stream.
                old=list(db.execute(f"""SELECT {COLUMNS} FROM thread_items
                    WHERE {WHERE} AND rollout_ordinal BETWEEN ? AND ? ORDER BY rollout_ordinal""",
                    (thread,*TYPES,min(seen),max(seen))))
                new=list(db.execute(f"""SELECT {COLUMNS} FROM thread_items WHERE {WHERE}
                    AND rollout_ordinal>? ORDER BY rollout_ordinal LIMIT 33""",(thread,*TYPES,max(seen))))
                more=len(new)>32
                rows=old+new[:32]
            else:
                rows=list(db.execute(f"""SELECT {COLUMNS} FROM thread_items WHERE {WHERE}
                    ORDER BY rollout_ordinal DESC LIMIT 72""",(thread,*TYPES)))[::-1]
                more=False
            current = {item[0]:item for item in rows[-72:]}
            if prev and current==seen:
                history.move_to_end(rev)
                return dict(state='ok',binding=tag,after=rev,lines=[])
            _, project, _ = worklog.for_thread(thread,lambda:root_for(thread),rows[-7][0] if not prev and len(rows)>7 else 0,policy)
            out=deque(maxlen=150 if not prev else None)
            for row in rows:
                if seen.get(row[0])==row:
                    continue
                try:
                    event=project(db,row,lambda path:None)
                    if policy:
                        out.extend(policy.rows(row[1],event,lines_for))
                    elif event:
                        out.extend(lines_for(event))
                except (ValueError,TypeError,IndexError,KeyError,AttributeError):
                    continue
    except (sqlite3.Error,OSError,RuntimeError):
        return {'state':'busy'}
    stamp=secrets.randbits(50)+1
    while stamp in history:
        stamp=secrets.randbits(50)+1
    history[stamp]=(tag,current)
    while len(history)>48:
        history.popitem(last=False)
    return dict(state='ok',binding=tag,after=stamp,full=not prev,lines=list(out),more=more)
