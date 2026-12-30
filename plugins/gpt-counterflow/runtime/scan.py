"""Parse file listing, grep and diff output that the shell has already returned."""
import re
from pathlib import Path
import unfold
import selection_policy

PATH_LINE=re.compile(r'^(?:>\s*)?((?:[a-zA-Z]:[\\/])?[^:\r\n]+?):(\d{1,8}):\s?(.*)$')
REGEX=re.compile(r'(?i)^(?:rg(?:\.exe)?|(?:git\s+)?grep|Select-String|sls)\s+')
LISTING=re.compile(r'(?i)^(?:rg(?:\.exe)?\s+(?:[\w-]+\s+)*--files(?:\s|$)|git\s+ls-files(?:\s|$)|(?:Get-ChildItem|gci)\s+.*-Name\b)')
DIFF=re.compile(r'(?i)^git\s+(?:diff|show)\b')
CLEAN_PREFIX=re.compile(r'(?i)^\[console\]::outputencoding\s*=\s*\[text.encoding\]::utf8\s*;\s*')
def command_line(cmd):
    cmd=unfold.text(cmd).strip()
    wrapper=unfold.SHELL.fullmatch(cmd)
    return CLEAN_PREFIX.sub('',wrapper[2] if wrapper else cmd).strip()

def project(ev,cmd,out,cwd,clean,identify,selection=None):
    if not cmd or len(cmd)>4096 or not isinstance(out,str) or not out.strip():return
    if len(out)>unfold.LIMIT or len(out.encode('utf8'))>unfold.LIMIT or '\x00' in out:return
    if any(rx.search(cmd) for rx in (unfold.ARG_SECRET,unfold.PRIVATE,unfold.INTERNAL,unfold.NOISE)):return
    if unfold.INTERNAL.search(out) or '-----BEGIN ' in out or '-----END ' in out:return
    cmd=re.sub(r'(?i)\s*\|\s*(?:Select-Object\s+-First\s+\d+|head(?:\s+-n\s+\d+)?)\s*$','',cmd)
    plain=re.sub(r'''"(?:[^"\\]|\\.)*"|'[^']*' ''','',cmd,flags=re.X)
    if re.search(r'[\r\n;|&><]',plain):return
    listing=bool(LISTING.search(cmd))
    diff=bool(DIFF.search(cmd))
    if not listing and not diff and not REGEX.search(cmd):return
    if selection is None:
        selection=selection_policy.current()
    file_limit=selection['listedFiles'] if listing else selection['scanFiles']
    per_file=selection['diffPerFile'] if diff else selection['scanPerFile']
    row_limit=selection['scanRows']
    candidate_limit=max(selection['scanCandidates'],row_limit,file_limit)
    width=selection['scanChars']
    def source(name):
        name=name.strip()
        if not name or len(name)>512 or unfold.PRIVATE.search(name) or unfold.NOISE.search(name):return
        return identify(name,cwd)
    def safe(value):
        if unfold.PRIVATE.search(value) or unfold.NOISE.search(value):return '••••'
        s=unfold.sanitize(value,clean)
        return s[:width]+('…' if len(s)>width else '')
    files={}
    total=emitted=0
    def add(file,n,value,mode='hit'):
        nonlocal total,emitted
        if not file:return
        total+=1
        key,label=file
        if key not in files:
            if len(files)>=file_limit:return
            files[key]=dict(name=label,doc=key,lines=[])
        bundle=files[key]['lines']
        if not listing and len(bundle)<per_file and emitted<row_limit:
            bundle.append([n,safe(value),mode])
            emitted+=1
    lines=unfold.ANSI.sub('',out).splitlines()
    if listing:
        for line in lines:
            if not line.strip():continue
            add(source(line),None,'')
            if len(files)>=file_limit:break
    elif diff:
        file=None;left=right=None;old=None
        for line in lines:
            if line.startswith('diff --git '):
                file=None;old=None;left=right=None
            elif line.startswith('--- ') and left is None:
                old=line[4:].removeprefix('a/').split('\t')[0]
            elif line.startswith('+++ ') and left is None:
                path=line[4:].removeprefix('b/').split('\t')[0]
                file=source((old or '') if path=='/dev/null' else path)
            elif line.startswith('@@'):
                m=re.match(r'^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@',line)
                left,right=map(int,m.groups()) if m else (None,None)
            elif left is not None:
                if line.startswith('-'):
                    add(file,left,line[1:],'minus');left+=1
                elif line.startswith('+'):
                    add(file,right,line[1:],'plus');right+=1
                elif line.startswith(' '):
                    left+=1;right+=1
            if total>=candidate_limit:break
    else:
        # Default ripgrep omits the filename when given exactly one file.
        end=cmd.split()[-1].strip('"\'')
        single=source(end) if Path(end).suffix and re.search(r'(?:^|\s)(?:-\w*n\w*|--line-number)(?:\s|$)',cmd) else None
        for line in lines:
            m=PATH_LINE.match(line)
            if m:
                name,n,s=m.groups()
                add(source(name),int(n),s)
            elif single and (m:=re.match(r'^(\d{1,8}):(.*)$',line)):
                add(single,int(m[1]),m[2])
            if total>=candidate_limit:break
    if not files:return
    title='浏览文件' if listing else '检查改动' if diff else '检索代码库'
    return dict(ev,kind='stream',rows=[('scan',title,'','',dict(docs=list(files.values()),listing=listing,diff=diff))])

def document_command(command):
    """Named text extractors. Only their actual output is used. Do not open Office or PDF files."""
    pdf=re.fullmatch(r'''(?i)pdftotext(?:\.exe)?\s+(?:-layout\s+)?(?:"([^"]+\.pdf)"|'([^']+\.pdf)'|([^\s]+\.pdf))\s+-''',command)
    if pdf:return next(s for s in pdf.groups() if s)
    if re.match(r'(?i)^(?:py|python(?:3)?)(?:\.exe)?\s+(?:-[BIu]+\s+)*-c\s+',command) and ('.paragraphs' in command or '.extract_text(' in command):
        names=re.findall(r'''(?:Document|PdfReader)\(\s*r?["']([^'"\r\n]+\.(?:docx|pdf))["']\s*\)''',command,re.I)
        if len(names)==1:return names[0]
