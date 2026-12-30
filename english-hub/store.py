"""SQLite is the source of truth. Each mutation and its queue entries commit together."""
import json, os, sqlite3, time, random, re, math
from contextlib import contextmanager
from pathlib import Path
from datetime import date
from memory_rules import flow, schedule, STEPS, FAMILIARITY
ROOT=Path(__file__).resolve().parent
DATA=Path(os.environ.get('HUB_DATA',ROOT/'data')).resolve()
DATA.mkdir(exist_ok=True,parents=True)
DB=DATA/'study.sqlite'
WORDS=json.loads((ROOT/'content/words.json').read_text(encoding='utf8'))
INDEX={x['w']:x for x in WORDS}
VOCAB=[x for x in WORDS if not x['phrase']]
def dump(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def now():return int(time.time())

@contextmanager
def db(write=False):
    con=sqlite3.connect(DB,timeout=12)
    con.row_factory=sqlite3.Row
    try:
        if write: con.execute('BEGIN IMMEDIATE')
        yield con
        con.commit()
    except BaseException:
        con.rollback()
        raise
    finally:con.close()

def init():
    with db() as c:
        c.execute('pragma journal_mode=WAL')
        c.executescript("""
        create table if not exists settings(k text primary key,v text not null);
        create table if not exists events(id integer primary key,at integer,kind text,title text,body text);
        create index if not exists ek on events(kind,id);
        create table if not exists cards(w text primary key,learned integer default 0,
          misses integer default 0,streak integer default 0,due integer default 0,seen integer default 0,
          wrong integer default 0);
        create table if not exists papers(id integer primary key,at integer,title text,body text,draft text default '{}');
        create table if not exists jobs(id integer primary key,at integer,kind text,ref text unique,
          status text,payload text,msg text default '',tries integer default 0,due integer default 0);
        """)
        c.execute('insert or ignore into settings values(?,?)',('next',dump(now()+172800)))
        upgrade_words(c)

def rows(c,sql,*params):return [dict(x) for x in c.execute(sql,params)]
def one(c,sql,*params):
    row=c.execute(sql,params).fetchone()
    return dict(row) if row else {}
def get(c,k,default=None):
    r=one(c,'select v from settings where k=?',k)
    return json.loads(r['v']) if r else default
def put(c,k,v):c.execute('insert or replace into settings values(?,?)',(k,dump(v)))
def record(c,kind,title,body):
    return c.execute('insert into events(at,kind,title,body) values(?,?,?,?)',(now(),kind,title,dump(body))).lastrowid
def queue(c,kind,ref,payload):
    c.execute("insert or ignore into jobs(at,kind,ref,status,payload) values(?,?,?,'queued',?)",(now(),kind,ref,dump(payload)))
def analysis(c,eid):
    queue(c,'分析','feedback-'+str(eid),{'event':eid})
WORD_FLOW=('intro',)+STEPS
RETRY_GAP=5

def word_queue(c):
    return get(c,'wordQueue',{})

def expand_card(row):
    row.update(json.loads(row.pop('memory','{}')))
    return row

def upgrade_words(c):
    """Retain old credit and the verified five-word counts. Archive incompatible steps."""
    if 'memory' not in [r[1] for r in c.execute("pragma table_info(cards)")]:
        c.execute("alter table cards add column memory text not null default '{}'")
    version=get(c,'wordVersion',1)
    if version>=3:return
    pending=get(c,'wordSteps',{})
    held=word_queue(c)
    for w,steps in pending.items():
        if any(s.get('rating')=='forget' for s in steps):
            held.setdefault(w,dict(at=0,times=1))
        if w in held:held[w]['prior']=steps
        record(c,'背词',w,dict(training='legacy',steps=steps,zh=INDEX[w]['zh'],archived=True))
    for w,slot in held.items():
        if version<2:slot['seen']=[]
        slot['gap']=5
        c.execute('update cards set wrong=1,due=0,streak=0 where w=?',(w,))
    for row in rows(c,'select * from cards'):
        w=row['w']
        old=bool(row['learned'])
        state='待回炉' if w in held else '待复习' if old or row['wrong'] else '学习中'
        meta=dict(credited=row['learned'],strength=25 if old and not row['wrong'] else 0,days=0,
                  lastRound=row['seen'],lastPass=row['learned'],lastError=row['seen'] if row['wrong'] else 0,status=state)
        due=row['due'] or (now() if (old or row['wrong']) and w not in held else 0)
        c.execute('update cards set memory=?,due=? where w=?',(dump(meta),due,w))
    put(c,'wordSteps',{})
    put(c,'wordQueue',held)
    put(c,'wordVersion',3)

def retry_head(held):
    if not held:return None
    w=min(held,key=lambda k:held[k]['at'])
    slot=held[w]
    return w if len(slot['seen'])>=RETRY_GAP and not slot.get('interleave') else None

def advance_retry(held,w,returning,passed):
    """Count whole distinct successes. A retry always needs a normal card after it."""
    for other,slot in held.items():
        if other==w:continue
        if passed and len(slot['seen'])<RETRY_GAP and w not in slot['seen']:
            slot['seen'].append(w)
        if returning or passed:slot['interleave']=returning

def word_mix(c):
    """Old quizzes kept a label instead of an id. Accept only unique label matches."""
    mix=get(c,'wordMix',None)
    if mix is not None:return mix
    mix={}
    labels={}
    for x in WORDS:
        text=re.sub(r'（[a-zA-Z -]+）','',x['zh'])
        text=re.sub(r'\b[a-z]+\.\s*','',text,flags=re.ASCII|re.I)
        brief='；'.join([p.strip() for p in re.split(r'[,，；]',text) if p.strip()][:3])
        key=(x['phrase'],brief)
        labels[key]=None if key in labels else x['w']
    for w,raw in c.execute("select title,body from events where kind in ('背词','错词复习')"):
        if w not in INDEX:continue
        body=json.loads(raw)
        for step in body.get('steps',[body]):
            selected=step.get('selectedText')
            if step.get('rating')!='forget' or not selected or selected=='不认识':continue
            if step.get('training')=='pick':other=labels.get((INDEX[w]['phrase'],selected))
            elif step.get('training') in ('gap','reverse'):other=selected
            else:continue
            if other not in INDEX or w==other or INDEX[other]['phrase']!=INDEX[w]['phrase']:continue
            pairs=mix.setdefault(w,{})
            pairs[other]=pairs.get(other,0)+1
    return mix

def update_word_kit(c,a):
    kit=get(c,'wordKit',{})
    op=a['op']
    if op=='preferences':
        daily=a.get('daily',kit.get('daily',30))
        if type(daily)!=int or not 0<=daily<=200:raise ValueError('新词上限需在 0 到 200 之间')
        kit.update(daily=daily,gap=5,auto=a['auto'] is True,exam=a['exam'] is True)
    elif op in ('add','remove'):
        if not isinstance(a['words'],list) or not all(w in INDEX for w in a['words']):
            raise ValueError('词条不在本地词库内')
        words=kit.get('star',[])
        if op=='add':kit['star']=list(dict.fromkeys(words+a['words']))
        else:
            remove=set(a['words'])
            kit['star']=[w for w in words if w not in remove]
    elif op=='note' and a['w'] in INDEX:
        notes=kit.setdefault('notes',{})
        note=str(a['note']).strip()[:500]
        if note:notes[a['w']]=note
        else:notes.pop(a['w'],None)
    else:raise ValueError('无效的词本操作')
    put(c,'wordKit',kit)
    return kit

def card(c,w,mode,value,rating=None,training=None,selected='',confused=None,letter='',ms=0,feedback='',scene='',options=None):
    """Steps, trajectories, queue, reading credits and review state commit atomically."""
    word=INDEX[w]
    if mode not in ('learn','quick','review') or training not in ('intro','pick','reverse','gap','audio','context'):
        raise ValueError('训练方式已更新，请刷新页面')
    if mode!='learn' and training=='intro':raise ValueError('不支持此步骤')
    row=expand_card(one(c,'select * from cards where w=?',w))
    item=dict(w=w,learned=0,misses=0,streak=0,due=0,seen=0,wrong=0,strength=0,status='未学习')
    item.update(row)
    ts=now()
    cycle=mode=='learn'
    pending=get(c,'wordSteps',{})
    held=word_queue(c)
    prior=held.get(w)
    head=retry_head(held)
    steps=pending.get(w,[])
    if prior and (not cycle or head!=w):raise ValueError('待回炉词请按顺序完成')
    if head and head!=w and mode!='review':raise ValueError('已有错词到期，请刷新后先完成回炉')
    if cycle:
        path=flow(item,prior)
        if len(steps)>=len(path) or training!=path[len(steps)]:
            raise ValueError('词卡进度已变化，请刷新后继续')
    if feedback not in (*FAMILIARITY,''):raise ValueError('请重新选择熟悉度')
    if training=='intro' and not feedback:raise ValueError('请先选择熟悉度')
    skipped=cycle and feedback=='unknown' and not letter
    ok=not skipped and (training=='intro' or value is True)
    if skipped:
        selected,confused='不认识',None
    if options is not None:
        if not isinstance(options,list) or len(options)!=4 or len(set(options))!=4 or w not in options or any(k not in INDEX for k in options):
            raise ValueError('选项已变化，请刷新题目')
        if not skipped:
            if letter not in ('A','B','C','D'):raise ValueError('请选择 A 到 D')
            chosen=options['ABCD'.index(letter)]
            ok=chosen==w
            confused=None if ok else chosen
    step=dict(training=training,at=ts,ms=max(0,min(int(ms),3600000)),rating='know' if ok else 'forget',
              selectedText=str(selected)[:250],letter=letter if letter in ('A','B','C','D') else '',
              feedback=feedback,scene=str(scene)[:80],confused=confused if confused in INDEX else None)
    if options:step['options']=options
    item['seen']=ts
    path_steps=steps+[step] if cycle else [step]
    batch=get(c,'batch',[])
    def save():
        keys=('w','learned','misses','streak','due','seen','wrong')
        meta={k:v for k,v in item.items() if k not in keys}
        c.execute('insert or replace into cards(w,learned,misses,streak,due,seen,wrong,memory) values(?,?,?,?,?,?,?,?)',
                  tuple(item[k] for k in keys)+(dump(meta),))
        put(c,'wordSteps',pending)
        put(c,'wordQueue',held)
        current=item.copy()
        if w in pending:current['steps']=pending[w]
        return dict(ok=ok,wrong=item['wrong'],current=current,batch=batch,wordQueue=held)
    if cycle and ok and len(path_steps)<len(path):
        pending[w]=path_steps
        item['status']='待回炉' if prior else '学习中'
        return save()
    if cycle or not ok:pending.pop(w,None)
    first=cycle and not item.get('credited')
    if first:item['credited']=ts
    elif cycle:item['lastReview']=ts
    trace=schedule(item,ts,path_steps,ok,bool(prior),cycle)
    result=dict(**step,ok=ok,steps=path_steps,zh=word['zh'],due=item['due'],memory=trace,first=first,mode=mode)
    if not ok:
        advance_retry(held,w,bool(prior),False)
        order=max(time.time_ns()//1_000_000,1+max((s['at'] for s in held.values()),default=0))
        held[w]=dict(step,at=order,errorTime=ts,gap=RETRY_GAP,seen=[],times=(prior or {}).get('times',0)+1)
        result.update(retry='waiting',attempt=held[w]['times'],errorTime=ts)
        if steps and not cycle:result['interrupted']=steps
    elif cycle:
        item['learned']=item['learned'] or ts
        held.pop(w,None)
        advance_retry(held,w,bool(prior),True)
        result['training']='cycle'
        if prior:result.update(retry='passed',attempt=prior['times'],after=prior['seen'])
    elif mode=='quick' and w not in pending:
        advance_retry(held,w,False,True)
    pairs=None
    if not ok and confused in INDEX and confused!=w and INDEX[confused]['phrase']==word['phrase']:
        mix=word_mix(c)
        pairs=mix.setdefault(w,{})
        pairs[confused]=pairs.get(confused,0)+1
        put(c,'wordMix',mix)
    eid=record(c,{'learn':'背词','review':'词量错词','quick':'词本练习'}[mode],w,result)
    if first and not word['phrase'] and w not in batch:
        batch=batch+[w]
        if len(batch)==100:
            queue(c,'阅读','reading-'+str(eid),{'words':batch})
            batch=[]
        put(c,'batch',batch)
    response=save()
    if pairs:response['confused']=pairs
    return response

def quiz(c):
    # Ten words per 500-word band. Store the answer key on the server.
    questions=[]
    reserved=set(word_queue(c))|set(get(c,'wordSteps',{}))
    for i in range(8):
        band=[x for x in VOCAB[500*i:500*i+500] if x['w'] not in reserved]
        if len(band)<10:raise ValueError('请先完成待回炉词，再做词量测试')
        for w in random.sample(band,10):
            opts=[w['zh']]
            while len(opts)<4:
                d=random.choice(band)['zh']
                if d not in opts and d[:3]!=w['zh'][:3]:opts.append(d)
            random.shuffle(opts)
            questions.append(dict(w=w['w'],opts=opts,ans=opts.index(w['zh']),band=i))
    random.shuffle(questions)
    put(c,'quiz',questions)
    return [{k:v for k,v in q.items() if k in ['w','opts']} for q in questions]
def estimate(c,a):
    tests=get(c,'quiz')
    if not tests or len(a)!=80:raise ValueError('请完成本轮 80 题后再提交')
    correct=skips=0
    for t,x in zip(tests,a):
        t['value']=x
        if x==-1:
            skips+=1
            card(c,t['w'],'review',False,training='pick',selected='不认识')
        elif x==t['ans']:correct+=1
        else:card(c,t['w'],'review',False,training='pick',selected=t['opts'][x],letter='ABCD'[x])
    estimate=round(max(0,correct-(80-skips-correct)/3)*50)
    result=dict(estimate=estimate,correct=correct,skips=skips,items=tests)
    put(c,'quiz',None)
    eid=record(c,'词量测试',f'约 {estimate} / 4000 词形',result)
    analysis(c,eid)
    return result


