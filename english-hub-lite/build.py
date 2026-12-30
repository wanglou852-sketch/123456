"""Build the no-server 0.5 edition from the original site's public teaching materials."""
from pathlib import Path
import base64, json, runpy, zipfile, re
root=Path(__file__).resolve().parent
source=root.parent/'english-hub'
def text(p):return p.read_text(encoding='utf-8-sig')
def public(f):return text(source/'static'/f)
def course(name):return runpy.run_path(str(source/'content'/(name+'.py')))
def stringify(obj):return json.dumps(obj,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
a,b,l=map(course,['base','more','lessons'])
bank={k:[s[k] for s in (a,b)] for k in ['cloze','cl','tf','judge','source','gap','bank','gb']}
bank.update(readings=a['readings']+b['readings'],zh=a['zh']+b['zh'],cn=a['cn'],errors=a['errors'],
    lessons=l['lessons'],topics=l['topics'],notes=text(source/'content/notes.md'),
    words=json.loads(text(source/'content/words.json')))
assert len(bank['words'])==4386 and len(bank['readings'])==8
js=public('ui.js')
ui=js[:js.index('export async function api')]+js[js.index('export const tabs='):js.index('export const state=')]+js[js.index('export const jump='):js.index('export const logline=')]
ui=ui.replace('export ','')
# A single inline script also works when opened directly from file:// with no HTTP server.
shared=[re.sub(r'^export ', '', re.sub(r'^import .*$', '', public(f),flags=re.M),flags=re.M) for f in ('usage.js','lexicon.js','retry.js','wordkit.js','recall.js')]
parts=shared+[text(root/f) for f in ('data.js','words.js','exam.js','main.js')]
script="'use strict';\nconst B="+stringify(bank)+";\n"+ui+'\n'+'\n'.join(parts)
script="(()=>{\n"+script+"\n})();"
assert not re.search(r'</script|fetch\s*\(|XMLHttpRequest|WebSocket|Codex|gguf|localhost|127\.0\.0\.1|[a-z]:\\Users\\',script,re.I)
css=public('style.css').replace('url(track.svg)','url(data:image/svg+xml;base64,'+base64.b64encode((source/'static/track.svg').read_bytes()).decode()+')')
css+='\n'+public('recall.css')
html=public('index.html')
html=html[:html.index('<link')]+"""<title>逐分英语 0.5 · 离线轻量版</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
<style>"""+css+'\n'+text(root/'extra.css')+'</style>'+html[html.index('</head>'):]
html=html.replace('本机存储 · SQLite','本地保存 · 离线使用').replace('2027 备考季　体育类','逐分英语　0.5 轻量版').replace('data-go="plan"','data-go="data"').replace('class="avatar">豫','class="avatar">0.5')
html=html.replace('</body>', '<div id="printout"></div><script>'+script+'</script></body>')
copyright=text(source/'content/ECDICT-LICENSE.txt')
html+='\n<!-- Vocabulary includes ECDICT (https://github.com/skywind3000/ECDICT)\n'+copyright+'-->\n'
out=root/'dist'
out.mkdir(exist_ok=True)
title='逐分英语 0.5 轻量版'
file=out/(title+'.html')
file.write_text(html,encoding='utf-8')
archive=out/(title+'.zip')
with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    z.write(file,file.name)
    z.writestr("使用说明.txt",text(root/'guide.txt').replace('\n','\r\n').encode('utf-8-sig'))
with zipfile.ZipFile(archive) as z:assert not z.testzip() and z.read(file.name)==file.read_bytes()
print('HTML',file.stat().st_size,'ZIP',archive.stat().st_size)

