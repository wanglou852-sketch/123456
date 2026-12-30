"""Local-only HTTP API. Submitted text remains in SQLite; Codex sees summaries from sync.py."""
import io, zipfile, tempfile, traceback, webbrowser, hashlib, sys, subprocess
from functools import lru_cache
from flask import Flask, jsonify, request, send_file, abort
from waitress import serve
from store import *
from content.lessons import lessons,topics,guides
import jobs,engine,exam,coach,sync,pdf_export
from datetime import datetime
app=Flask(__name__)
app.config.update(MAX_CONTENT_LENGTH=2_000_000,TRUSTED_HOSTS=['localhost','127.0.0.1'])
app.json.ensure_ascii=False
port=int(os.environ.get('HUB_PORT','8791'))
init()
@app.before_request
def guard():
    if request.method=='POST':
        if request.headers.get('X-Study')!='local' or request.headers.get('Origin',request.host_url.rstrip('/'))!=request.host_url.rstrip('/'):abort(403)
@app.after_request
def protect(r):
    r.headers['Cache-Control']='no-store'
    r.headers['X-Content-Type-Options']='nosniff'
    r.headers['Content-Security-Policy']="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    return r
@app.errorhandler(Exception)
def error(ex):
    if hasattr(ex,'code'):return jsonify(error='请求无效或文件过大'),ex.code
    if isinstance(ex,(ValueError,RuntimeError)):return jsonify(error=str(ex)[:180]),400
    if isinstance(ex,(KeyError,IndexError,TypeError)):return jsonify(error='数据不完整，请刷新后重试'),400
    traceback.print_exc()
    return jsonify(error='处理未完成，请稍后重试。原始记录仍在本机。'),500
@app.get('/')
def home():return app.send_static_file('index.html')
@app.get('/api/health')
def health():
    # A launcher must not mistake an unrelated localhost service for this app.
    return jsonify(app='english-hub',pid=os.getpid(),managed='--managed' in sys.argv)
# Use installed Windows voices when Chromium does not expose them through Web Speech.
# Only a local dictionary entry is passed as data. The script never evaluates user text.
_VOICE_SCRIPT=r"""
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$speaker=New-Object System.Speech.Synthesis.SpeechSynthesizer
$stream=New-Object System.IO.MemoryStream
try {
    $voice=$speaker.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq 'en' } | Select-Object -First 1
    if(!$voice){throw 'Missing local English voice'}
    $speaker.SelectVoice($voice.VoiceInfo.Name)
    $speaker.Rate=-1
    $speaker.SetOutputToWaveStream($stream)
    $speaker.Speak($env:ZHUFEN_WORD)
    $speaker.SetOutputToNull()
    $stream.WriteTo([Console]::OpenStandardOutput())
} finally {
    $speaker.Dispose()
    $stream.Dispose()
}
"""
@lru_cache(maxsize=48)
def pronounce_word(w):
    if os.name!='nt':raise RuntimeError('需要本地英语语音')
    shell=Path(os.environ['SystemRoot'])/'System32'/'WindowsPowerShell'/'v1.0'/'powershell.exe'
    try:
        out=subprocess.run([str(shell),'-NoProfile','-NonInteractive','-Command',_VOICE_SCRIPT],
            env={**os.environ,'ZHUFEN_WORD':w},capture_output=True,timeout=9,check=True,
            creationflags=subprocess.CREATE_NO_WINDOW).stdout
    except (OSError,subprocess.SubprocessError) as ex:
        raise RuntimeError('请在 Windows 语音设置中添加英语语音') from ex
    if not out.startswith(b'RIFF') or out[8:12]!=b'WAVE':raise RuntimeError('无法生成本机发音')
    return out

@app.get('/api/pronounce')
def pronounce():
    if request.headers.get('Sec-Fetch-Site') not in (None,'same-origin','none'):abort(403)
    w=request.args.get('w','')
    if w not in INDEX:abort(404)
    return send_file(io.BytesIO(pronounce_word(w)),mimetype='audio/wav',conditional=True)

@app.get('/api/info')
def info():
    return jsonify(lessons=[x[:2] for x in lessons],topics=topics,guides=guides,notes=(ROOT/'content/notes.md').read_text(encoding='utf8'),words=WORDS)
@app.get('/api/state')
def state():
    midnight=int(time.mktime(date.today().timetuple()))
    with db() as c:
        done=rows(c,'select * from cards order by seen desc')
        pending=get(c,'wordSteps',{})
        for item in done:
            expand_card(item)
            if item['w'] in pending:item['steps']=pending[item['w']]
        scores=rows(c,"select at,id,json_extract(body,'$.score') score from events where kind='成绩' order by id desc limit 12")
        today=one(c,"select count(*) n from events where at>=? and kind='逐句写作'",midnight)['n']
        return jsonify(wrote=today,cards=done,wordVersion=3,wordQueue=word_queue(c),wordKit=get(c,'wordKit',{}),wordMix=word_mix(c),
          batch=get(c,'batch',[]),plan=get(c,'plan',{}),survey=get(c,'survey',[]),enabled=get(c,'enabled',False),
          next=get(c,'next'),essay=get(c,'writing',{}),model=engine.status(),codex=bool(sync.cli()),scores=scores,
          jobs=rows(c,"select id,kind,at,status,msg,due,tries from jobs where status!='done' or at>? order by id desc limit 60",now()-86400),
          recent=rows(c,'select at,kind,title,id from events order by id desc limit 7'),
          practice=one(c,"select count(*) as n from events where at>=? and kind='专项'",midnight)['n'],
          articles=rows(c,"select id,at,title from events where kind='百词阅读' order by id desc"),
          papers=rows(c,"select id,at,title from papers order by id desc"),
          drills=get(c,'drills',{}),daily=rows(c,"select date(at,'unixepoch','localtime') day,count(*) n from events where at>=? group by day",midnight-6*86400))
@app.get('/api/log')
def log():
    k=request.args.get('kind','');page=max(0,int(request.args.get('page',0)))
    with db() as c:
        return jsonify(items=rows(c,'select id,kind,title,at from events where (?="" or kind=?) order by id desc limit 31 offset ?',k,k,page*30),
                       kinds=[r['kind'] for r in rows(c,'select distinct kind from events')])
def event(c,i):
    r=one(c,'select * from events where id=?',i)
    if not r:abort(404)
    r['body']=json.loads(r['body'])
    return r
@app.get('/api/log/<int:i>')
def detail(i):
    with db() as c:return jsonify(event(c,i))
@app.get('/api/backup')
def backup():
    with db() as c, tempfile.TemporaryDirectory() as d:
        filename=Path(d)/'copy.db'
        target=sqlite3.connect(filename)
        try:c.backup(target)
        finally:target.close()
        buf=io.BytesIO()
        with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as z:z.write(filename,'study.sqlite')
        buf.seek(0)
        return send_file(buf,mimetype='application/zip',as_attachment=True,download_name='study-'+str(date.today())+'.zip')
@app.get('/api/export/<int:i>')
def export(i):
    return send_file(DATA/'exports'/f'{i}.zip',as_attachment=True)
@app.get('/api/paper/<int:i>')
@app.get('/api/paper/<int:i>/pdf')
def sheet(i):
    with db() as c:r=one(c,'select * from papers where id=?',i)
    if not r:abort(404)
    p=exam.redact(json.loads(r['body']))
    if request.path.endswith('/pdf'):
        return send_file(io.BytesIO(pdf_export.render(p,r['title'])),mimetype='application/pdf',as_attachment=True,download_name=f'Henan-2027-{i}.pdf')
    return jsonify(paper=p,draft=json.loads(r['draft']),title=r['title'],id=i)
@app.post('/api/import')
def upload():
    f=request.files.get('file')
    text=request.form.get('text','')
    if f:
        if f.filename.lower().endswith('.docx'):
            from docx import Document
            with zipfile.ZipFile(f.stream) as z:
                if sum(x.file_size for x in z.infolist())>12_000_000:raise ValueError('文档解压后过大')
            f.stream.seek(0)
            text='\n'.join(p.text for p in Document(f.stream).paragraphs)
        else:text=f.read().decode('utf-8-sig')
    values=exam.parse(text)
    for n,v in values.items():
        if int(n)<=55 and (len(v)!=1 or v.upper() not in ('AB' if 41<=int(n)<=45 else 'ABCDEFGHIJ' if 51<=int(n)<=55 else 'ABCD')):
            raise ValueError(f'第 {n} 题选项无效')
    return jsonify(values)
@app.post('/api/<action>')
def post(action):
    a=request.get_json()
    if action=='practiceSubmit':
        with db() as c:task=get(c,'task'+a['key'])
        if not task:raise ValueError('本轮已交卷，请重新出题')
        result=exam.grade(task,a['answers'])
        vals=[x for s in result['paper'] for x in s['items']]
        reading=task[0]['name']=='阅读理解'
        with db(True) as c:
            if not get(c,'task'+a['key']):raise ValueError('本轮已经提交')
            put(c,'task'+a['key'],None)
            drills=get(c,'drills',{})
            for x in vals:
                if x['tag']:
                    d=drills.setdefault(x['tag'],[0,0]);d[0]+=int(x['score']==x['pts']);d[1]+=1
            put(c,'drills',drills)
            result.update(total=sum(x['pts'] for x in vals),items=vals)
            eid=record(c,'阅读练习' if reading else '专项',' · '.join(dict.fromkeys(s['name'] for s in task))+'　'+str(result['score'])+'/'+str(result['total']),result)
            analysis(c,eid)
        return jsonify(id=eid)
    if action in ('sentence','finishEssay'):
        with db() as c:writing=get(c,'writing')
        if not writing or writing.get('done'):raise ValueError('请先开始一个新题目')
        topic=topics[writing['idx']];history=' '.join(t['text'] for t in writing['turns'])
        if action=='sentence':
            text=a['text'].strip()
            if not re.search('[a-zA-Z]',text) or len(text)>550 or len(re.split(r'(?<=[.!?。！？])\s*(?=[a-zA-Z一-龥])',text))>2:raise ValueError('每次请写一到两句英语，最多 550 字符')
            feedback=coach.feedback(topic,history,text)
        else:
            if not history:raise ValueError('先写下开头吧')
            score,comment=coach.score(' '.join(topic[:2]),history,True)
        with db(True) as c:
            if get(c,'writing')!=writing:raise ValueError('作文已在另一窗口修改，请刷新')
            if action=='sentence':
                turn=dict(text=text,**feedback)
                writing['turns'].append(turn)
                record(c,'逐句写作',topic[0],turn)
            else:
                writing.update(done=True,score=score,comment=comment,words=len(history.split()))
                eid=record(c,'作文估分',topic[0],writing)
                analysis(c,eid)
            put(c,'writing',writing)
            return jsonify(writing)
    if action=='context':
        w=INDEX[a['w']]
        with db() as c:ctx=get(c,'context-'+w['w'])
        if not ctx:
            ctx=coach.ask('给英语学习者写一个自然的英文例句，必须包含输入词或词组的原形，并给中文译文。另给一个构词记忆提示，仅说明确定的词根或词缀，无法拆分用常见搭配代替。',dict(word=w['w'],meaning=w['zh']),dict(example=coach.st,translation=coach.st,hint=coach.st),260)
            with db(True) as c:put(c,'context-'+w['w'],ctx)
        return jsonify(ctx)
    with db(True) as c:
        if action=='wordKit':return jsonify(update_word_kit(c,a))
        if action=='word':
            return jsonify(card(c,a['w'],a['mode'],a['value'],a.get('rating'),a.get('training'),a.get('selectedText',''),a.get('confused'),a.get('letter',''),
                                a.get('ms',0),a.get('feedback',''),a.get('scene',''),a.get('options')))
        if action=='quiz':return jsonify(quiz(c))
        if action=='estimate':return jsonify(estimate(c,a['answers']))
        if action=='task':
            if 'reading' in a:
                data=event(c,a['reading'])['body']
                text,items=data['articles'][a['idx']]
                p=[exam.section('阅读理解',text,[exam.q(*x) for x in items],targets=list(data['coverage']))]
            elif a.get('kind') in ('完整完形','阅读理解','英译汉','选词填空','阅读判断'):
                name='完形填空' if a['kind']=='完整完形' else a['kind']
                p=[random.choice([s for s in exam.paper({}) if s['name']==name])]
            else:
                idx=a.get('idx')
                if idx is not None:
                    p=[exam.section(k,'',[exam.practice(idx,k)]) for k in ['完形填空','改错','汉译英']]
                else:
                    k=a['kind'];focus=get(c,'plan',{}).get('focus')
                    indices=random.sample(range(len(lessons)),len(lessons))
                    indices.sort(key=lambda i:lessons[i][0]!=focus)
                    p=[exam.section(k,'',[exam.practice(i,k) for i in indices[:5]])]
            key=os.urandom(8).hex()
            if not p[0]['items'][0].get('id'):exam.number(p)
            put(c,'task'+key,p)
            return jsonify(key=key,paper=exam.redact(p))
        if action=='essay':
            if not 0<=a['idx']<len(topics):abort(400)
            put(c,'writing',dict(idx=a['idx'],turns=[],done=False))
        elif action=='new':
            last=one(c,"select body from events where kind='百词阅读' order by id desc limit 1")
            extra=json.loads(last['body'])['articles'] if last and a.get('extra') else None
            n=one(c,'select count(*) n from papers')['n']+1
            pid=exam.savepaper(c,f'2027 预测模拟卷 {n:02d}',exam.paper(get(c,'plan',{}),extra))
            return jsonify(id=pid)
        elif action in ('draft','submit'):
            pid=int(a['id']);answers=a['answers']
            if not isinstance(answers,dict) or any(not isinstance(v,str) or len(v)>5000 for v in answers.values()):raise ValueError('请检查作答长度')
            if not c.execute('update papers set draft=? where id=?',(dump(answers),pid)).rowcount:abort(404)
            if action=='submit':
                ref='paper-'+str(pid)+'-'+hashlib.sha256(dump(sorted(answers.items())).encode()).hexdigest()
                queue(c,'批卷',ref,dict(paper=pid,answers=answers))
                return jsonify(id=one(c,'select id from jobs where ref=?',ref)['id'])
        elif action=='survey':
            survey=get(c,'survey',[])
            if len(survey)!=3 or len(a['choices'])!=3:raise ValueError('请完成全部问卷')
            results=[dict(question=x['question'],response=x['options'][y]) for x,y in zip(survey,a['choices'])]
            put(c,'survey',[]);put(c,'lastSurvey',results)
            eid=record(c,'方法问卷','学习方法反馈',results)
            queue(c,'方法评估','survey-'+str(eid),{'event':eid})
        elif action=='enabled':put(c,'enabled',a['enabled'] is True)
        elif action=='review':
            if not one(c,"select id from jobs where kind='两日复盘' and status!='done'"):
                queue(c,'两日复盘','manual-'+str(now()),{})
        elif action=='retry':c.execute("update jobs set due=0,status='queued' where id=? and status='retry'",(a['id'],))
        else:abort(404)
    return jsonify(ok=True)
if __name__=='__main__':
    import urllib.request
    from waitress import create_server
    url=f'http://127.0.0.1:{port}'
    try: service=create_server(app,host='127.0.0.1',port=port,threads=10,max_request_body_size=2_000_000)
    except OSError:
        with urllib.request.urlopen(url+'/api/state',timeout=4) as f:
            if 'wrote' not in json.load(f):raise RuntimeError('端口已被其他程序占用')
        if '--open' in sys.argv:webbrowser.open(url)
        sys.exit(0)
    jobs.start()
    print('逐分英语　'+url+'　服务已启动',flush=True)
    if '--open' in sys.argv:webbrowser.open(url)
    try:
        if '--managed' in sys.argv:
            import threading
            # Only the local stop script writes this file. No HTTP shutdown route.
            marker=DATA/f'.stop-{os.getpid()}'
            marker.unlink(missing_ok=True)
            worker=threading.Thread(target=service.run,daemon=True)
            worker.start()
            while worker.is_alive() and not marker.exists():
                worker.join(1)
            service.close()
            marker.unlink(missing_ok=True)
        else:
            service.run()
    finally:engine.stop()

