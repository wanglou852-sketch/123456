"""SQLite is the source of truth. Each mutation and its queue entries commit together."""
import json, os, sqlite3, time, random, re, math
from contextlib import contextmanager
from pathlib import Path
from datetime import date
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
WORD_FLOW=('pick','reverse','recall')

def word_queue(c,pending):
    queue=get(c,'wordQueue',None)
    if queue is not None:return queue
    # Read old, unfinished "不认识" cycles as deferred. Keep the original
    # answers until the learner actually attempts the new first step.
    return {w:dict(gap=3,seen=[],at=0,times=1) for w,steps in pending.items()
            if steps and steps[0].get('selectedText')=='不认识'}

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
        if a['gap'] not in (2,3,5):raise ValueError('请选择重问间隔')
        kit.update(gap=a['gap'],auto=a['auto'] is True,exam=a['exam'] is True)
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

def card(c,w,mode,value,rating=None,training=None,selected='',confused=None):
    """Save one response. Only a whole three-step cycle counts as studying a word."""
    word=INDEX[w]
    old=one(c,'select * from cards where w=?',w)
    if mode not in ('learn','spell','wrong','review','quick'):raise ValueError('请刷新词卡')
    if mode=='wrong' and (not old.get('wrong') or training!='pick'):
        raise ValueError('该词已移出错词本，请刷新')
    spelling=mode=='spell' or (mode=='quick' and training=='spell')
    cycle=mode=='learn' and not word['phrase']
    ok=(re.sub(r'\s+',' ',str(value).strip().lower())==w) if spelling else value is True
    rated='fuzzy' if mode=='learn' and training=='recall' and rating=='fuzzy' else 'know' if ok else 'forget'
    pending=get(c,'wordSteps',{})
    held=word_queue(c,pending)
    steps=pending.get(w,[])
    selected=str(selected)[:250]
    ts=now()
    misses=old.get('misses',0)
    learned=old.get('learned',0)
    def save(streak,due,wrong):
        c.execute('insert or replace into cards(w,learned,misses,streak,due,seen,wrong) values(?,?,?,?,?,?,?)',
                  (w,learned,misses,streak,due,ts,int(wrong)))
        current=one(c,'select * from cards where w=?',w)
        if w in pending:current['steps']=pending[w]
        response=dict(ok=rated=='know',wrong=int(wrong),current=current,batch=get(c,'batch',[]),wordQueue=held)
        # Remember only a real wrong option, never a skip, spelling error or self-rating.
        if (rated=='forget' and selected and selected!='不认识' and training in ('pick','reverse','audio','gap')
                and confused in INDEX and confused!=w and INDEX[confused]['phrase']==word['phrase']):
            mix=word_mix(c)
            pairs=mix.setdefault(w,{})
            pairs[confused]=pairs.get(confused,0)+1
            put(c,'wordMix',mix)
            response['confused']=pairs
        return response

    if cycle:
        defer=training=='defer' or (training=='pick' and selected=='不认识')
        if defer:training='pick'
        previous=held.get(w)
        if previous:steps=[]
        # This check is inside BEGIN IMMEDIATE so reloading or submitting a stale
        # second tab cannot replay a step or credit a word more than once.
        if training!=WORD_FLOW[len(steps)]:
            raise ValueError('这张词卡的进度已变化，请刷新后从未完成的步骤继续')
        if training=='pick':
            # Count distinct intervening words, never individual questions.
            for other,slot in held.items():
                if other!=w and w not in slot['seen'] and len(slot['seen'])<slot['gap']:
                    slot['seen'].append(w)
            if defer:
                if ok:raise ValueError('跳过不能计作答对')
                held[w]=dict(at=time.time_ns()//1_000_000,seen=[],gap=get(c,'wordKit',{}).get('gap',3),
                             times=(previous or {}).get('times',0)+1)
                put(c,'wordQueue',held)
                misses+=1
                return save(0,0,True)
            if previous:held.pop(w)
            if previous or held:put(c,'wordQueue',held)
        if rated=='forget' and not any(v['rating']=='forget' for v in steps):misses+=1
        response_step=dict(training=training,rating=rated,selectedText=selected)
        if previous:
            response_step['skips']=previous['times']
            if w in pending:response_step['prior']=pending[w]
        steps=steps+[response_step]
        if len(steps)<len(WORD_FLOW):
            pending[w]=steps
            put(c,'wordSteps',pending)
            # Flag mistakes immediately, without advancing the review date,
            # recording a study session, or granting new-word credit.
            return save(0 if rated=='forget' else old.get('streak',0),old.get('due',0),
                        bool(old.get('wrong')) or rated=='forget')
        pending.pop(w)
        put(c,'wordSteps',pending)
        rated='forget' if any(v['rating']=='forget' for v in steps) else rated
        training='cycle'
        value=rated=='know'
    elif rated=='forget':
        misses+=1

    ok=rated=='know'
    streak=old.get('streak',0)+1 if ok else 0
    first=not learned and ok and (cycle or word['phrase'] and mode in ('learn','spell'))
    if first:learned=ts
    plan=get(c,'plan',{})
    intervals=[1,2,4,7,15,30] if plan.get('method')!='间隔复习' else [1,2,4,8,16,32]
    days=intervals[0 if first else min(streak-1,5)]
    due=ts+(days*86400 if ok else 1800 if rated=='fuzzy' else 300)
    if ok and not learned:due=0  # Independent drills leave new words available for the three steps.
    if mode=='quick' and ok:
        due=old.get('due',0)
        streak=old.get('streak',0)
    wrong=bool(old.get('wrong'))
    if not ok and rated!='fuzzy':wrong=True
    if ok and mode!='quick' and (spelling or mode=='wrong') and streak>=2:wrong=False
    response=save(streak,due,wrong)
    result=dict(ok=ok,value=value,zh=word['zh'],due=due,method=plan.get('method','间隔复习'),rating=rated)
    if cycle:result.update(training='cycle',steps=steps)
    elif training in ('recall','pick','gap','reverse','spell','audio'):
        result.update(training=training,selectedText=selected)
    kind={'learn':'背词','spell':'拼写','wrong':'错词复习','review':'词量错词','quick':'词本练习'}[mode]
    eid=record(c,kind,w,result)
    if first and cycle:
        group=response['batch']+[w]
        if len(group)==100:
            queue(c,'阅读','reading-'+str(eid),{'words':group})
            group=[]
        put(c,'batch',group)
        response['batch']=group
    return response

def quiz(c):
    # Ten words per 500-word band. Store the answer key on the server.
    questions=[]
    for i in range(8):
        band=VOCAB[500*i:500*i+500]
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
            card(c,t['w'],'review',False)
        elif x==t['ans']:correct+=1
        else:card(c,t['w'],'review',False)
    estimate=round(max(0,correct-(80-skips-correct)/3)*50)
    result=dict(estimate=estimate,correct=correct,skips=skips,items=tests)
    put(c,'quiz',None)
    eid=record(c,'词量测试',f'约 {estimate} / 4000 词形',result)
    analysis(c,eid)
    return result


