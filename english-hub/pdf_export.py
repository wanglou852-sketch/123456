"""Offline A4 typesetting with local Chromium. No website or remote font requests."""
import subprocess,tempfile,re,os
from pathlib import Path
from html import escape as esc
CSS="""
@page{size:A4;margin:17mm 17mm 19mm;@bottom-center{content:"河南专升本公共英语　　模拟训练　　　 " counter(page) " / " counter(pages);font:9pt 'Microsoft YaHei';color:#666}}
body{font:11pt/1.34 'Times New Roman',SimSun;margin:0;color:#111}
h1,h2,header{font-family:'Microsoft YaHei';text-align:center}h1{font-size:17pt;margin:3mm 0}
header{font-size:10pt;padding-bottom:3mm}h2{font-size:12pt;border-top:1.5pt solid;border-bottom:.5pt solid;padding:2mm 0;margin:0 0 3mm;text-align:left;break-after:avoid}span{float:right;font-size:10pt}
p{margin:0 0 2.2mm;text-indent:2em;text-align:justify;orphans:2;widows:2}
article+article{break-before:page}.q{margin:2mm 0;break-inside:avoid}.o,.cl{display:grid;grid-template-columns:1fr 1fr;gap:1mm 4mm;padding-left:6mm}.long{display:block}
.cl{grid-template-columns:8mm repeat(4,1fr);padding:0;margin:0 0 1.3mm;gap:0 2mm;break-inside:avoid}
aside{height:9mm;border-bottom:.5pt solid #999}.bank{display:grid;grid-template-columns:repeat(5,1fr);border:1px solid;padding:2mm;gap:2mm}
small{font:8pt Arial;margin-right:1mm}.compact{font-size:10.5pt}.sub{margin-top:6mm}b{font-weight:700}
"""
def html(p,title):
    out=['<!doctype html><meta charset="utf-8"><style>'+CSS+'</style>']
    for i,s in enumerate(p):
        name=s['name'];items=s['items'];opts='ABCDEFGHIJ'
        join=name in ['汉译英']
        if not join:out.append('<article>')
        if i==0:out+=['<h1>河南省专升本公共英语模拟试卷</h1>',f'<header>{esc(title)}　　　考试时间 120 分钟　　　满分 150 分　　　姓名 __________</header>']
        text=s['text']
        h=esc(name+'　'+s.get('subtitle',''))
        out.append(f'<h2 class="{"sub" if join else ""}"><span>{len(items)} × {items[0]["pts"]} 分</span>{h}</h2>')
        out.append('<div class="'+('compact' if len(text)>1600 or name=='完形填空' else '')+'">')
        out.extend('<p>'+esc(t)+'</p>' for t in text.splitlines() if t)
        if 'bank' in s:
            out.append('<div class="bank">'+''.join(f'<div>{opts[j]}. {esc(w)}</div>' for j,w in enumerate(s['bank']))+'</div>')
        for x in items:
            no=x['id'];o=x['opts']
            if name=='完形填空':
                out.append(f'<div class="cl"><b>{no}.</b>'+''.join(f'<div>{opts[j]}. {esc(a)}</div>' for j,a in enumerate(o))+'</div>');continue
            if name=='选词填空':
                if no=='51':out.append('<h3>51. ______　52. ______　53. ______　54. ______　55. ______</h3>')
                continue
            labels=iter('ABCD')
            stem=re.sub(r'\[([^\]]+)\]',lambda m:'<u>'+m[1]+'</u><small>('+next(labels)+')</small>',esc(x['stem'])).replace('\n','<br>')
            out.append(f'<div class="q"><b>{no}. </b>{stem}')
            if o:
                out.append('<div class="o '+('long' if name=='英译汉' or max(map(len,o))>50 else '')+'">'+''.join(f'<div>{opts[j]}. {esc(a)}</div>' for j,a in enumerate(o))+'</div>')
            if x['type']=='essay':out.append('<aside></aside>'*21)
            if x['type']=='translate':out.append('<aside></aside>'*2)
            if x['type']=='fix':out.append('<aside></aside>')
            out.append('</div>')
        out.append('</div>')
        if name!='选词填空':out.append('</article>')
    return ''.join(out)
def render(p,title):
    exe=next((x for x in [Path('C:/Program Files/Google/Chrome/Application/chrome.exe'),Path('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'),Path.home()/'AppData/Local/Google/Chrome/Application/chrome.exe'] if x.exists()),None)
    if not exe:raise ValueError('请安装 Chrome 或 Edge 浏览器')
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        f=Path(d)/'paper.html';f.write_text(html(p,title),encoding='utf8')
        dest=f.with_suffix('.pdf')
        subprocess.run([str(exe),'--headless','--disable-gpu','--no-first-run','--disable-background-networking','--no-pdf-header-footer','--user-data-dir='+str(Path(d)/'profile'),'--print-to-pdf='+str(dest),f.as_uri()],timeout=60,capture_output=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        if not dest.exists():raise RuntimeError('PDF 排版失败，请关闭多余浏览器窗口后重试')
        return dest.read_bytes()

