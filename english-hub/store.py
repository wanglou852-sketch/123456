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
WORD_FLOW=('pick','reverse','recall','spell')
RETRY_GAP=5

def word_queue(c,pending=None):
    return get(c,'wordQueue',{})

def upgrade_words(c):
    """Older builds counted starts, so their counters cannot prove completion."""
    pending=get(c,'wordSteps',{})
    held=word_queue(c)
    if get(c,'wordVersion')==2:return
    for w,steps in list(pending.items()):
        miss=next((s for s in steps if s.get('rating')=='forget' or s.get('selectedText')=='不认识'),None)
        if miss:
            held.setdefault(w,dict(at=0,times=1))
            held[w].update(training=miss['training'],selectedText=miss.get('selectedText',''))
    for w,slot in held.items():
        slot.update(seen=[],gap=RETRY_GAP)
        if w in pending:slot['prior']=pending.pop(w)
        c.execute('update cards set wrong=1,due=0,streak=0 where w=?',(w,))
    put(c,'wordSteps',pending)
    put(c,'wordQueue',held)
    put(c,'wordVersion',2)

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
        kit.update(gap=5,auto=a['auto'] is True,exam=a['exam'] is True)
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

def card(c,w,mode,value,rating=None,training=None,selected='',confused=None,letter=''):
    """One transactional response, shared by vocabulary, phrases and independent drills."""
    word=INDEX[w]
    old=one(c,'select * from cards where w=?',w)
    if mode not in ('learn','spell','wrong','review','quick'):raise ValueError('请刷新词卡')
    if mode=='wrong' and (not old.get('wrong') or training!='pick'):
        raise ValueError('该词已移出错词本，请刷新')
    cycle=mode=='learn'
    if mode=='spell':training='spell'
    if mode=='review':training='pick'
    if training=='defer':training,selected='pick','不认识'
    spelling=training=='spell'
    ok=(re.sub(r'\s+',' ',str(value).strip().lower())==w) if spelling else value is True
    rated='fuzzy' if cycle and training=='recall' and rating=='fuzzy' else 'know' if ok else 'forget'
    pending=get(c,'wordSteps',{})
    held=word_queue(c)
    prior=held.get(w)
    head=retry_head(held)
    steps=pending.get(w,[])
    if prior and (not cycle or head!=w):
        raise ValueError('待回炉词还不能单独练习，请按队列继续背诵')
    if head and head!=w and mode!='review':
        raise ValueError('已有错词到期，请刷新后先完成回炉')
    if cycle:
        expected=WORD_FLOW[len(steps)]
        if ('reverse' if training=='gap' else training)!=expected:
            raise ValueError('这张词卡的进度已变化，请刷新后继续')
    selected=str(value if spelling else selected)[:250]
    ts=now()
    misses=old.get('misses',0)
    learned=old.get('learned',0)
    def save(streak,due,wrong):
        c.execute('insert or replace into cards(w,learned,misses,streak,due,seen,wrong) values(?,?,?,?,?,?,?)',
                  (w,learned,misses,streak,due,ts,int(wrong)))
        current=one(c,'select * from cards where w=?',w)
        if w in pending:current['steps']=pending[w]
        put(c,'wordSteps',pending)
        put(c,'wordQueue',held)
        return dict(ok=rated=='know',wrong=int(wrong),current=current,batch=get(c,'batch',[]),wordQueue=held)
    step=dict(training=training,rating=rated,selectedText=selected,letter=letter if letter in ('A','B','C','D') else '')
    kind={'learn':'背词','spell':'拼写','wrong':'错词复习','review':'词量错词','quick':'词本练习'}[mode]
    if rated!='know':
        # Drop the unfinished path, even for an error in a separate drill.
        pending.pop(w,None)
        misses+=1
        advance_retry(held,w,bool(prior),False)
        order=max(time.time_ns()//1_000_000,1+max((s['at'] for s in held.values()),default=0))
        slot=dict(**step,at=order,errorTime=ts,gap=RETRY_GAP,seen=[],times=(prior or {}).get('times',0)+1)
        held[w]=slot
        response=save(0,0,True)
        if (training in ('pick','reverse','audio','gap') and confused in INDEX and confused!=w
                and INDEX[confused]['phrase']==word['phrase']):
            mix=word_mix(c)
            pairs=mix.setdefault(w,{})
            pairs[confused]=pairs.get(confused,0)+1
            put(c,'wordMix',mix)
            response['confused']=pairs
        record(c,kind,w,dict(**step,ok=False,zh=word['zh'],retry='waiting',attempt=slot['times'],
                             errorTime=ts,steps=(steps if cycle else [])+[step],due=0))
        return response

    if cycle:
        steps=steps+[step]
        if len(steps)<len(WORD_FLOW):
            pending[w]=steps
            return save(old.get('streak',0),old.get('due',0),bool(old.get('wrong')))
        pending.pop(w,None)
        held.pop(w,None)
        advance_retry(held,w,bool(prior),True)
    first=not learned and cycle
    if first:learned=ts
    streak=1 if first or prior else old.get('streak',0)+1
    days=[1,2,4,7,15,30][min(streak-1,5)]
    due=ts+days*86400 if learned else 0
    if mode=='quick' or w in pending:
        due=old.get('due',0)
        streak=old.get('streak',0)
    wrong=bool(old.get('wrong')) and not cycle and (mode=='quick' or streak<2)
    response=save(streak,due,wrong)
    result=dict(**step,ok=True,zh=word['zh'],due=due,method=get(c,'plan',{}).get('method','间隔复习'))
    if cycle:result.update(training='cycle',steps=steps)
    if prior:result.update(retry='passed',attempt=prior['times'],after=prior['seen'])
    eid=record(c,kind,w,result)
    if first and not word['phrase']:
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
            card(c,t['w'],'review',False,selected='不认识')
        elif x==t['ans']:correct+=1
        else:card(c,t['w'],'review',False,selected=t['opts'][x],letter='ABCD'[x])
    estimate=round(max(0,correct-(80-skips-correct)/3)*50)
    result=dict(estimate=estimate,correct=correct,skips=skips,items=tests)
    put(c,'quiz',None)
    eid=record(c,'词量测试',f'约 {estimate} / 4000 词形',result)
    analysis(c,eid)
    return result


