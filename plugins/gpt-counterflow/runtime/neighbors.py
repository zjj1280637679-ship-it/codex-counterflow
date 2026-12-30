"""Bounded, unchanged neighbours of one completed, workspace-validated edit."""
import re
import stat
import unfold

HEADER=re.compile(r'^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@')
SOURCE=frozenset(('.'+x) for x in (
    'py pyw js ts cjs mjs tsx jsx vue svelte css scss sass less html htm '
    'java kt kts swift c cc h cpp hpp cs go rs rb php lua sh ps1 sql r dart '
    'ex exs zig m mm scala jl pl toml xml json ini yaml yml md mdx markdown txt rst adoc tex').split())
LIMIT=512*1024
BEFORE,AFTER=8,16

def disk_lines(path,root,hidden,pem,budget):
    # Only an explicit edit can reach this function, never a shell command or UI argument.
    if budget[0]<=0 or not root or path.suffix.lower() not in SOURCE:return
    try:
        local=path.relative_to(root)
        if hidden(str(local)) or any(':' in p or p.startswith('.') for p in local.parts):return
        info=path.stat()
        if not stat.S_ISREG(info.st_mode) or info.st_size>LIMIT or info.st_nlink!=1:return
        budget[0]-=1
        with path.open('rb') as stream:
            data=stream.read(LIMIT+1)
        if len(data)>LIMIT or b'\0' in data or len(data)!=info.st_size:return
        source=data.decode('utf-8-sig')
        if pem.search(source):return
        return source.splitlines()
    except (OSError,ValueError,RuntimeError):
        return

def frame(raw,selected,path,root,clean,hidden,pem,budget):
    if not selected or not all(isinstance(q[1],int) and q[1]>0 for q in selected):return
    # Read all hunk boundaries so omitted edits cannot become "unchanged" context.
    wanted={(sign,n) for sign,n,_ in selected}
    blocks={};block=0;hunks=[];hunk=None;near={};anchors=[]
    for line in raw.splitlines():
        if line.startswith('@@'):
            m=HEADER.match(line)
            if not m or len(hunks)>=512:return
            old,a,new,b=[int(v) if v is not None else 1 for v in m.groups()]
            if max(old,a,new,b)>10000000:return
            old+=int(a==0);new+=int(b==0)
            hunk=[old,new,a,b,[],0]
            hunks.append(hunk);block+=1
            continue
        if not hunk or not line or line[0] not in ' +-':continue
        sign,s=line[0],line[1:]
        if sign==' ':
            near[old]=[new,s]
            block+=1
        elif (sign,new if sign=='+' else old) in wanted:
            blocks[(sign,new if sign=='+' else old)]=block
            anchors.append(old)
        if sign!='-':
            hunk[4].append(s);new+=1
        if sign!='+':
            hunk[5]+=1;old+=1
    if not anchors or len(blocks)!=len(wanted):return
    # A complete, matching postimage is required before augmenting a patch with local rows.
    valid=True;end_old=end_new=1
    for o,n,a,b,post,used in hunks:
        if a!=used or len(post)!=b or o-end_old!=n-end_new or o<end_old:valid=False
        end_old,end_new=o+a,n+b
    has_anchor=any(s.strip() for _,s in near.values())
    key=next((s for *_,post,_ in hunks for s in post if len(s.strip())>=8),None)
    if valid and (has_anchor or key) and len(near)<24:
        disk=disk_lines(path,root,hidden,pem,budget)
        if disk is not None and (has_anchor or disk.count(key)==1) and all(
                disk[n-1:n-1+b]==post for o,n,a,b,post,_ in hunks):
            # Fill only gaps between hunks, keeping the pre- and post-edit coordinates.
            lo=hi=1
            for o,n,a,b,_,_ in hunks+[(end_old+len(disk)+1,len(disk)+1,0,0,[],0)]:
                for anchor in anchors:
                    for i in range(max(lo,anchor-BEFORE),min(o,anchor+AFTER+1)):
                        j=hi+i-lo
                        if 1<=j<=len(disk):near[i]=[j,disk[j-1]]
                lo,hi=o+a,n+b
    def distance(i):
        return min((i-a)/AFTER if i>=a else (a-i)/BEFORE for a in anchors)
    chosen=sorted(i for i in sorted(near,key=distance)[:24] if distance(i)<=1)
    lines=[]
    for i in chosen:
        j,s=near[i]
        if unfold.PRIVATE.search(s) or unfold.ARG_SECRET.search(s) or unfold.INTERNAL.search(s):s='••••'
        lines.append([i,j,clean(s,87 if len(s)>88 else 88)])
    return dict(around=lines,blocks=[blocks[(sign,n)] for sign,n,_ in selected])
