"""Select sanitized projections, never arbitrary JSON paths. One policy per read."""
import json
import os
import tempfile
from copy import copy
from pathlib import Path

BOOK=json.loads(Path(__file__).with_name('capture.json').read_text('utf-8'))
GROUPS={g['id']:tuple(f['id'] for f in g['fields']) for g in BOOK['groups']}
FIELDS={f['id']:f for g in BOOK['groups'] for f in g['fields']}
ACTIVITY={'mcpToolCall':'tool','plan':'plan','planUpdate':'plan','subAgentActivity':'agent',
          'collabAgentToolCall':'agent','contextCompaction':'compact'}
SAVED=Path(os.environ.get('LOCALAPPDATA', Path.home()/'.local/share'))/'Counterflow-Preview'/'choices'
STATUS=('ok','run','err')


def category(typ,event):
    """Classify once. A blocked specialized command must never fall back to a shell dump."""
    if typ=='fileChange':return 'edit'
    if typ=='webSearch':return 'web'
    if typ in ('imageView','imageGeneration'):return 'image'
    if event.get('kind')=='stream':
        tone=event['rows'][0][0]
        return {'scan':'scan','media':'image','ui':'ui','file':'read'}.get(tone,'shell')
    if typ in ACTIVITY:return 'activity'


def allowed(ids):
    if not isinstance(ids,list) or len(ids)>len(FIELDS) or not all(type(k)==str and k in FIELDS for k in ids):
        raise ValueError('field')
    selected=frozenset(ids)
    if len(selected)!=len(ids):raise ValueError('duplicate')
    return frozenset(k for k in selected if not FIELDS[k].get('requires') or FIELDS[k]['requires'] in selected)


def preference(tag):
    # The tag comes exclusively from the verified MCP thread, never a supplied path.
    path=SAVED/(tag+'.json')
    try:
        if path.resolve()!=path:raise ValueError('scope')
        if path.stat().st_size>2048:raise ValueError('size')
        data=json.loads(path.read_text(encoding='utf8'))
        allowed(data)
        return dict(selection=data)
    except FileNotFoundError:
        return {}
    except (OSError,ValueError,RuntimeError,TypeError,RecursionError):
        return dict(selection=[],storageIssue=True)


def save(tag,ids):
    allowed(ids)
    SAVED.mkdir(parents=True,exist_ok=True)
    path=SAVED/(tag+'.json')
    if path.resolve()!=path:raise ValueError('scope')
    with tempfile.NamedTemporaryFile('w',encoding='utf8',dir=SAVED,delete=False) as tmp:
        json.dump([k for k in FIELDS if k in ids],tmp,separators=(',',':'))
    try:
        os.replace(tmp.name,path)
    finally:
        Path(tmp.name).unlink(missing_ok=True)


class Selection:
    def __init__(self,ids):
        self.keys=allowed(ids)
        self.report={'sent':{},'skipped':{},'filtered':0,'partial':0}

    def rows(self,typ,event,format_rows):
        if not event:
            # Ignore rejected self-polls and background MCP chatter even in the counters.
            if typ!='mcpToolCall':self.report['filtered']+=1
            return ()
        group=category(typ,event)
        if not group:return ()
        chosen=self.keys.intersection(GROUPS[group])
        projected=list(self.project(group,chosen,typ,event,format_rows)) if chosen else []
        bucket=self.report['sent' if projected else 'skipped']
        bucket[group]=bucket.get(group,0)+1
        if projected and len(chosen)<len(GROUPS[group]):self.report['partial']+=1
        if any(r[0]=='wait' and '过滤' in r[2] for r in event.get('rows',())):self.report['filtered']+=1
        return projected

    def project(self,group,keys,typ,ev,format_rows):
        rows=ev.get('rows',())
        if group=='activity':
            if ACTIVITY.get(typ) in keys:yield from format_rows(ev)
        elif group=='web':
            title=ev['title'] if 'webAction' in keys else ''
            query=ev.get('text') if 'query' in keys else ''
            if title or query:yield ('find',title,query or '','')
            if 'sources' in keys:
                for name,domain in ev.get('hits',[]):yield ('src','',name,domain)
        elif group=='edit':
            files=[]
            for f in ev['files']:
                keep='patch' in keys and bool(f['rows'])
                if not keep and 'editName' not in keys:continue
                item=dict(f)
                if 'editName' not in keys:item.update(title='',name='文件改动')
                if not keep:item['rows']=[]
                if not keep or 'around' not in keys:item.pop('frame',None)
                files.append(item)
            yield from format_rows(dict(ev,files=files))
        elif group=='read':
            header=rows[0]
            yield header if 'readName' in keys else ('file','','阅读片段','',header[4])
            if 'readBody' in keys:yield from rows[1:]
        elif group=='scan':
            head=rows[0]
            bundle=head[4]
            docs=[]
            for file in bundle['docs']:
                if 'scanName' not in keys and (not file['lines'] or 'hits' not in keys):continue
                docs.append(dict(file,name=file['name'] if 'scanName' in keys else '匹配文件',
                                 lines=file['lines'] if 'hits' in keys else []))
            if docs:
                info=dict(bundle,docs=docs)
                if 'hits' not in keys and not bundle['listing']:info['namesOnly']=True
                yield (*head[:4],info)
        elif group=='image':
            if not rows or rows[0][0]!='media':
                if 'imageName' in keys:yield from format_rows(ev)
                return
            head=rows[0]
            if 'preview' not in keys:
                yield ('work',head[1],head[2],'')
                return
            if 'imageName' in keys:
                yield head
                return
            # Keep the local Source handle for decoding, remove nested labels too.
            info=dict(head[4])
            for slot in ('result','original'):
                if info.get(slot):
                    info[slot]=copy(info[slot])
                    info[slot]['name']=''
            yield ('media','图片','','',info)
        elif group in ('ui','shell'):
            ui=group=='ui'
            columns={'ui':'uiTitle','js':'uiScript','out':'uiResult'} if ui else {'cmd':'command','out':'stdout'}
            status='uiExit' if ui else 'exit'
            selected=[]
            for row in rows:
                tone=row[0]
                if tone in STATUS:
                    if status in keys:selected.append(row if ui or 'duration' in keys else (*row[:3],''))
                elif tone=='wait':
                    if status in keys:selected.append(row)
                elif columns.get(tone) in keys:selected.append(row)
            if selected:yield from format_rows(dict(ev,rows=selected))
