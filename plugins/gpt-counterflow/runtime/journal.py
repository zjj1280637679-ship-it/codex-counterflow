"""Read only completed work items from the local journal belonging to this exact thread."""
from collections import OrderedDict, deque
from contextlib import closing
from pathlib import Path
import json
import os
import re
import secrets
import sqlite3
import worklog
import unfold

# Keep only file identity and byte offsets between requests, never session text.
cursors=OrderedDict()
LIMIT=4*1024*1024
BASE=1<<52
ITEM=re.compile(rb'"item"\s*:\s*\{\s*"type"\s*:\s*"([a-zA-Z]+)"')
KINDS={'CommandExecution','FileChange','McpToolCall','ImageView','ImageGeneration',
       'WebSearch','SubAgentActivity','CollabAgentToolCall','ContextCompaction','PlanUpdate'}


def path_for(thread):
    index=worklog.HOME/'state_5.sqlite'
    if not index.is_file():
        return None
    with closing(sqlite3.connect(index.as_uri()+'?mode=ro',uri=True,timeout=.15)) as db:
        if not any(col[1]=='rollout_path' for col in db.execute('PRAGMA table_info(threads)')):
            return None
        result=db.execute('SELECT rollout_path FROM threads WHERE id=?',(thread,)).fetchone()
    if not result or not result[0]:
        return None
    name=result[0]
    if name.startswith('\\\\?\\') and re.match(r'^[a-zA-Z]:[\\/]',name[4:]):
        name=name[4:]
    path=Path(name)
    if not path.is_absolute() or path.drive.startswith('\\') or path.suffix!='.jsonl':
        return None
    path=path.resolve()
    if path.is_relative_to((worklog.HOME/'sessions').resolve()):
        return path
    return None


def compact(item):
    """Translate whitelisted fields to the same schema as the history reader."""
    typ=item['type']
    data={'status':item.get('status','completed')}
    dur=item.get('duration')
    if isinstance(dur,dict):
        data['durationMs']=dur.get('secs',0)*1000+dur.get('nanos',0)//1000000
    if typ=='CommandExecution':
        args=item.get('command')
        cmd=args if isinstance(args,str) else ''
        if isinstance(args,list) and args and all(isinstance(s,str) for s in args):
            if len(args)>=3 and args[-2].lower() in ('-command','-lc','-c','/c'):
                cmd=args[-1]
            else:
                cmd=' '.join(args)
        output=item.get('aggregated_output') or ''
        code=item.get('exit_code')
        data.update(command=cmd,cwd=item.get('cwd'),exitCode=code if type(code)==int else None,
                    aggregatedOutput=output if isinstance(output,str) else '')
    elif typ=='FileChange':
        data['changes']=[]
        for path,change in (item.get('changes') or {}).items():
            if worklog.filtered_path(path) or not isinstance(change,dict):
                continue
            op=change.get('type')
            if op not in ('add','delete','update'):
                continue
            diff=change.get('unified_diff' if op=='update' else 'content') or ''
            if not isinstance(diff,str) or len(diff)>524288:
                diff=''
            data['changes'].append(dict(path=path,kind={'type':op},diff=diff))
            if len(data['changes'])>=64:break
    elif typ=='McpToolCall':
        data.update(server=item.get('server'),tool=item.get('tool'))
        if (data['server'],data['tool'])==('cua_repl','js'):
            data.update(unfold.inspection_fields(item))
        elif data['tool']=='github.fetch_file' and isinstance(item.get('arguments'),dict):
            data['arguments']={'path':item['arguments'].get('path')}
    elif typ=='WebSearch':
        action=(item.get('action') or {}).get('type')
        data['action']={'type':{'open_page':'openPage','find_in_page':'findInPage'}.get(action,action)}
    elif typ in ('ImageGeneration','ImageView'):
        refs=item.get('referenced_image_paths') or item.get('referencedImagePaths')
        src=item.get('source_path') or item.get('sourcePath')
        if not src and isinstance(refs,list) and len(refs)==1:src=refs[0]
        data.update(path=item.get('path'),savedPath=item.get('saved_path') or item.get('savedPath'),
                    sourcePath=src if isinstance(src,str) else None,
                    isEdit=bool(src or refs or item.get('action')=='edit'))
    elif typ=='SubAgentActivity':
        data['kind']=item.get('kind')
    elif typ=='PlanUpdate':
        data['plan']=[{'status':v.get('status')} for v in (item.get('plan') or []) if isinstance(v,dict)]
    return typ[0].lower()+typ[1:],data


def parse(line,thread):
    # Reject other events (including user, assistant and reasoning items) at the header.
    header=line[:512]
    if b'event_msg' not in header[:120] or b'item_completed' not in header[:180]:
        return None
    match=ITEM.search(header)
    if not match or match[1].decode('ascii') not in KINDS:
        return None
    event=json.loads(line)
    msg=event['payload']
    if event.get('type')!='event_msg' or msg.get('type')!='item_completed' or msg.get('thread_id')!=thread:
        return None
    item=msg['item']
    if item['type']!=match[1].decode('ascii'):
        return None
    return compact(item)


def extract(file,end,offset,thread):
    cold=offset is None
    if cold:
        offset=max(file.tell(),end-LIMIT)
        if offset>file.tell():
            file.seek(offset-1)
            file.readline(end-offset+1)
            offset=file.tell()
    else:
        file.seek(offset)
    items=deque(maxlen=72)
    start=offset
    while offset<end and (cold or (len(items)<32 and offset-start<LIMIT)):
        line=file.readline(min(end-offset,LIMIT+1))
        if not line.endswith(b'\n'):
            if len(line)<=LIMIT:break  # A writer will finish this record on the next poll.
            while file.tell()<end and not line.endswith(b'\n'):
                line=file.readline(min(65536,end-file.tell()))
            if not line.endswith(b'\n'):break
            offset=file.tell()
            continue
        offset=file.tell()
        try:
            got=parse(line,thread)
            if got:items.append(got)
        except (ValueError,TypeError,IndexError,KeyError,AttributeError,RecursionError):
            pass
    return items,offset,offset<end and (len(items)>=32 or offset-start>=LIMIT) and not cold


def project_items(items,thread,lines_for,root_for,cold,policy=None):
    if not items:return []
    # A new panel only stages the latest scene. Keep the bounded local-read
    # allowance for recent edits, not the oldest pages of the transcript.
    _,project,_=worklog.for_thread(thread,lambda:root_for(thread),max(0,len(items)-6) if cold else 0,policy)
    out=deque(maxlen=150 if cold else None)
    # Use exactly one redaction/formatting path for both event stores. Nothing is written to disk.
    with closing(sqlite3.connect(':memory:')) as db:
        db.execute('CREATE TABLE thread_items(thread_id TEXT,rollout_ordinal INTEGER PRIMARY KEY,item_type TEXT,item_json TEXT)')
        for n,(typ,fields) in enumerate(items,1):
            try:
                db.execute('INSERT INTO thread_items VALUES(?,?,?,?)',(thread,n,typ,json.dumps(fields)))
                event=project(db,(n,typ,0,0,n),lambda path:None)
                if policy:out.extend(policy.rows(typ,event,lines_for))
                elif event:out.extend(lines_for(event))
            except (ValueError,TypeError,IndexError,KeyError,AttributeError,sqlite3.Error):
                pass
    return list(out)


def read(thread,tag,rev,lines_for,root_for,policy=None):
    prev=cursors.get(rev)
    if prev and prev[0]!=tag:return {'state':'mismatch'}
    path=path_for(thread)
    if not path or not path.is_file():
        return {'state':'busy'} if rev>=BASE else None
    with path.open('rb') as f:
        stat=os.fstat(f.fileno())
        identity=(path,stat.st_dev,stat.st_ino)
        offset=prev[2] if prev and prev[1]==identity and prev[2]<=stat.st_size else None
        if offset==stat.st_size:
            cursors.move_to_end(rev)
            return dict(state='ok',binding=tag,after=rev,lines=[])
        if offset is None:
            header=f.readline(LIMIT)
            if not header.endswith(b'\n'):return {'state':'busy'}
            meta=json.loads(header)
            if meta.get('type')!='session_meta' or meta.get('payload',{}).get('id')!=thread:
                return {'state':'mismatch'}
        items,pos,more=extract(f,stat.st_size,offset,thread)
    lines=project_items(items,thread,lines_for,root_for,offset is None,policy)
    stamp=rev
    if offset!=pos:
        stamp=BASE+secrets.randbits(50)
        while stamp in cursors:stamp=BASE+secrets.randbits(50)
        cursors[stamp]=(tag,identity,pos)
        while len(cursors)>64:cursors.popitem(last=False)
    return dict(state='ok',binding=tag,after=stamp,lines=lines,full=offset is None,more=more)
