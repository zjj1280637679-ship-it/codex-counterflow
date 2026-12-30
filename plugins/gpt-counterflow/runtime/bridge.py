"""Counterflow · minimal stdio MCP app for the local Codex thread pane."""
from pathlib import Path
import base64
import json
import sys
import feed
import capture
import packs
import selection_policy

BASE=Path(__file__).resolve().parent
NAME='counterflow_open'
READ='counterflow_read'
ASSETS='counterflow_assets'
SAVE='counterflow_save_fields'
FIELD_SCHEMA={'type':'array','items':{'type':'string','enum':list(capture.FIELDS)},
              'maxItems':len(capture.FIELDS),'uniqueItems':True}
TITLE='GPT · 逆流画布'
URI='ui://gpt-counterflow/terminal-v1.html'
MIME='text/html;profile=mcp-app'
ICON='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#12212b"/><path d="M11 12v24M19 23l9-9 9 9M19 34l9-9 9 9" stroke="#82ddc2" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/></svg>'
VIEW={'uri':URI,'mimeType':MIME,'name':NAME,'title':TITLE}
TOOLS=[
    {'name':NAME,'title':TITLE,'description':'本对话独立的只读卷轴。文档、源码和图片从下方进入。',
     'icons':[{'src':'data:image/svg+xml;base64,'+base64.b64encode(ICON.encode()).decode(),'mimeType':'image/svg+xml','sizes':['any']}],
     'inputSchema':{'type':'object','properties':{},'additionalProperties':False},
     'annotations':{'title':TITLE,'readOnlyHint':True,'destructiveHint':False,'openWorldHint':False},
     '_meta':{'ui':{'resourceUri':URI,'visibility':['app']},'openai/ui':{'entrypoints':[{'type':'thread'}]}}},
    {'name':READ,'title':'读取本对话新行','description':'仅供逆流画布读取本对话的工作记录。',
     'inputSchema':{'type':'object','properties':{'binding':{'type':'string','pattern':'^[a-f0-9]{24}$'},
                         'after':{'type':'integer','minimum':0,'maximum':9007199254740991},
                         'probe':{'type':'boolean'},
                         'fields':FIELD_SCHEMA},'additionalProperties':False},
     'annotations':{'readOnlyHint':True,'destructiveHint':False,'openWorldHint':False},
     '_meta':{'ui':{'visibility':['app']}}},
    {'name':ASSETS,'title':'读取画布模块贴图','description':'按已登记的本机模块编号取用贴图。',
     'inputSchema':{'type':'object','properties':{'id':{'type':'string','pattern':'^[a-z][a-z0-9-]{0,35}$'}},'required':['id'],'additionalProperties':False},
     'annotations':{'readOnlyHint':True,'destructiveHint':False,'openWorldHint':False},
     '_meta':{'ui':{'visibility':['app']}}},
    {'name':SAVE,'title':'保存本对话取材选项','description':'仅在手动调整取材时，将本对话选中的字段编号写入本机偏好。',
     'inputSchema':{'type':'object','properties':{'binding':{'type':'string','pattern':'^[a-f0-9]{24}$'},
                    'fields':FIELD_SCHEMA},'required':['binding','fields'],'additionalProperties':False},
     'annotations':{'readOnlyHint':False,'idempotentHint':True,'destructiveHint':False,'openWorldHint':False},
     '_meta':{'ui':{'visibility':['app']}}}
]


def page(root=packs.ROOT,offline=False):
    policy=packs.performance(root)
    if root==packs.ROOT and not offline:
        selection_policy.configure(policy)
    source=(BASE/'panel.html').read_text(encoding='utf8')
    source=source.replace('/* LOCAL_ATMOSPHERE */',packs.atmosphere(root))
    source=source.replace('/* CAPTURE_BOOK */',packs.literal(capture.BOOK))
    for name in ('terminal','connection'):
        source=source.replace('/* '+name.upper()+'_SCRIPT */',(BASE/(name+'.js')).read_text(encoding='utf8'))
    source=source.replace('<!-- OPTIONAL_MODULES -->',packs.registrations(root,offline))
    return source.replace('/* LOCAL_PERFORMANCE */',packs.literal(policy),1)


def dispatch(method,p):
    if method=='initialize':
        return {'protocolVersion':p.get('protocolVersion','2025-11-25'),
                'capabilities':{'tools':{},'resources':{}},'serverInfo':{'name':'gpt-counterflow','version':'0.12.0-preview.1'}}
    if method=='ping':return {}
    if method=='tools/list':return {'tools':TOOLS}
    if method=='resources/list':return {'resources':[VIEW]}
    if method=='resources/templates/list':return {'resourceTemplates':[]}
    if method=='resources/read':
        if p.get('uri')!=URI:raise ValueError('uri')
        return {'contents':[{'uri':URI,'mimeType':MIME,'text':page(),
                 '_meta':{'ui':{'prefersBorder':False,'csp':{'connectDomains':[],'resourceDomains':[],'frameDomains':[]}}}}]}
    if method=='tools/call':
        args=p.get('arguments',{})
        meta=p.get('_meta')
        if p.get('name')==NAME and args=={}:
            data={'opened':True,'binding':feed.room(feed.owner(meta))}
        elif p.get('name')==READ:
            data=feed.read(args,meta)
        elif p.get('name')==ASSETS and isinstance(args,dict) and set(args)=={'id'}:
            data={'assets':packs.assets(args['id'])}
        elif p.get('name')==SAVE and isinstance(args,dict) and set(args)=={'binding','fields'}:
            tag=feed.room(feed.owner(meta))
            if not tag or tag!=args['binding']:raise ValueError('binding')
            capture.save(tag,args['fields'])
            data={'saved':True,'binding':tag}
        else:
            raise ValueError('tool')
        return {'content':[],'structuredContent':data}
    raise NotImplementedError()


def main():
    for raw in sys.stdin:
        answer={'jsonrpc':'2.0','id':None}
        try:
            msg=json.loads(raw)
            if not isinstance(msg,dict) or 'id' not in msg:continue
            answer['id']=msg['id']
            answer['result']=dispatch(msg.get('method'),msg.get('params') or {})
        except NotImplementedError:
            answer['error']={'code':-32601,'message':'Method not found'}
        except (ValueError,TypeError):
            answer['error']={'code':-32602,'message':'Invalid parameters'}
        except Exception:
            answer['error']={'code':-32603,'message':'Read unavailable'}
        print(json.dumps(answer,ensure_ascii=False,separators=(',',':')),flush=True)


if __name__=='__main__':
    main()
