from pathlib import Path
from tempfile import TemporaryDirectory
import json,sqlite3,subprocess,os,sys,uuid

HERE=Path(__file__).resolve().parent
root=(Path(sys.argv[1]).resolve() if len(sys.argv)>1 else
      HERE.parent/'plugins/gpt-counterflow')
srv=json.loads((root/'.mcp.json').read_text('utf8'))['mcpServers']['gpt_counterflow']
with TemporaryDirectory() as folder:
    home=Path(folder)
    env=dict(os.environ,CODEX_HOME=str(home),**srv['env'])
    env.pop('CODEX_THREAD_ID',None)
    db=sqlite3.connect(home/'thread_history_1.sqlite',isolation_level=None)
    state=sqlite3.connect(home/'state_5.sqlite',isolation_level=None)
    state.execute('CREATE TABLE threads(id TEXT PRIMARY KEY,cwd TEXT)')
    db.execute('CREATE TABLE thread_items(thread_id, rollout_ordinal, item_type,created_at_ms,completed_at_ms,updated_at_ordinal,item_json, PRIMARY KEY(thread_id,rollout_ordinal))')
    a,b,c=[str(uuid.uuid4()) for _ in range(3)]
    for owner in (a,b,c):
        state.execute('INSERT INTO threads VALUES(?,?)',(owner,str(home)))
    def put(t,n,kind,v,rev=0):
        db.execute("INSERT OR REPLACE INTO thread_items VALUES (?,?,?,?,?,?,?)",(t,n,kind,n*1000,None,n+rev,json.dumps(v)))
    for t,label in ((a,'blue'),(b,'jade')):
        put(t,1,'userMessage',dict(content=[dict(type='text',text='PRIVATE_PROMPT')]))
        put(t,2,'reasoning',dict(text='PRIVATE_THOUGHT'))
        put(t,3,'agentMessage',dict(phase='final_answer',text='PRIVATE_CHAT'))
        put(t,4,'commandExecution',dict(command='node --check '+label+'.js',status='inProgress'))
        put(t,5,'fileChange',dict(status='completed',changes=[
            dict(path='work.py',kind={'type':'update'},diff='@@ -1 +1 @@\n-before\n+'+label+'_after'),
            dict(path='.env',kind={'type':'add'},diff='PRIVATE_KEY')]))
        put(t,6,'mcpToolCall',dict(tool='counterflow_read',server='gpt_counterflow',status='completed'))
        put(t,7,'webSearch',dict(query=label+'_query'))
    proc=subprocess.Popen([srv['command'],*srv['args']],cwd=root,stdin=subprocess.PIPE,stdout=subprocess.PIPE,
                          creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),env=env)
    def rpc(method,**params):
        proc.stdin.write((json.dumps(dict(jsonrpc='2.0',method=method,params=params,id=142))+'\n').encode())
        proc.stdin.flush()
        msg=json.loads(proc.stdout.readline())
        assert 'result' in msg, msg
        return msg['result']
    def call(owner,method='counterflow_read',args=None,meta=None):
        return rpc('tools/call',name=method,arguments=args or {},_meta=meta if meta is not None else {'codex/threadId':owner})['structuredContent']
    def next_page(t,p):
        return call(t,args=dict(binding=p['binding'],after=p['after']))
    try:
        rpc('initialize',protocolVersion='2025-11-25',capabilities={})
        tools=rpc('tools/list')['tools']
        assert len(tools)==4 and all(x['_meta']['ui']['visibility']==['app'] for x in tools)
        assert tools[3]['name']=='counterflow_save_fields' and not tools[3]['annotations']['readOnlyHint']
        assert tools[2]['name']=='counterflow_assets'
        assert tools[0]['_meta']['openai/ui']['entrypoints']==[{'type':'thread'}]
        uri=tools[0]['_meta']['ui']['resourceUri']
        assert rpc('resources/list')['resources'][0]['uri']==uri
        page=rpc('resources/read',uri=uri)['contents'][0]
        assert page['mimeType']=='text/html;profile=mcp-app'
        assert not any(page['_meta']['ui']['csp'].values())
        html=page['text']
        assert all(k not in html for k in ('<summary','<header','<footer','<details','<textarea','contenteditable','fetch(','localhost','127.0.0.1'))
        assert html.count('<input')==html.count('type="range"')==4 and html.count('<button')==9
        assert html.index('</main>')<html.index('<button')<html.index('<input')
        assert call(None)=={'state':'unbound'}
        assert call(a,meta={'threadId':a,'thread_id':b})=={'state':'unbound'}
        assert call(c)['lines']==[]
        assert call(a,args={'threadId':b})=={'state':'mismatch'}
        x,y=call(a),call(b)
        assert call(a,'counterflow_open')['binding']==x['binding']!=y['binding']
        assert 'blue' in str(x) and 'jade' not in str(x) and 'jade' in str(y) and 'blue' not in str(y)
        assert 'PRIVATE' not in str([x,y])
        assert [e[0] for e in x['lines']]==['cmd','run','file','del','add','find']
        assert x['lines'][0][2]=='node --check blue.js'
        assert next_page(b,x)['state']=='mismatch'
        assert call(b,args={'binding':y['binding'],'after':x['after']})['state']=='mismatch'
        assert not next_page(a,x)['lines']
        print('OK app-only thread, isolated settings, no raw chat/keys, no forged identity, no idle duplicates')
        put(a,4,'commandExecution',dict(command='node --check blue.js',status='completed',aggregatedOutput='first\nsecond\n',exitCode=0,durationMs=34),rev=7)
        x0=next_page(a,x)
        assert [r[0] for r in x0['lines']]==['cmd','out','out','ok']
        assert [r[2] for r in x0['lines'][:-1]]==['node --check blue.js','first','second']
        assert next_page(a,x)['lines']==x0['lines']
        assert not next_page(b,y)['lines']
        for n in range(8,138):put(a,n,'webSearch',dict(query='message_'+str(n)))
        result=[];p=x0
        for _ in range(8):
            p=next_page(a,p);result+=p['lines']
            if not p.get('more'):break
        assert [e[2] for e in result]==['message_'+str(n) for n in range(8,138)]
        assert not next_page(a,p)['lines']
        assert not next_page(b,y)['lines']
        print('OK status, retry, 130 ordered lines, two isolated viewers')
        put(a,138,'mcpToolCall',dict(server='cua_repl',tool='js',status='completed',durationMs=85,
            arguments=dict(title='测量行数',code="const n=await rows.count(); nodeRepl.write(n)"),
            result=dict(content=[dict(type='text',text='27')])))
        put(a,139,'commandExecution',dict(command='Get-Content .env.local',aggregatedOutput='PRIVATE_COMMAND',
            exitCode=0,status='completed'))
        page=next_page(a,p)
        assert [e[0] for e in page['lines']]==['ui','js','js','out','ok','wait','ok']
        assert '测量行数' in str(page) and '27' in str(page) and 'PRIVATE' not in str(page)
        print('OK SQL: actual code, step results, privacy exclusions')
    finally:
        proc.stdin.close();proc.wait(timeout=5)
        state.close();db.close()
