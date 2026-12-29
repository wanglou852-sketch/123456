"""Non-network regression tests; never touch a real study database."""
from pathlib import Path
import sys,tempfile,os,io,zipfile
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
temporary=tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ['HUB_DATA']=temporary.name
from store import *
import exam,server,jobs,sync
from content.lessons import lessons
from docx import Document
c=server.app.test_client()
def post(path,payload):
    res=c.post('/api/'+path,headers={'X-Study':'local'},json=payload)
    assert res.status_code==200,(path,res.data)
    return res.json
def get(path):return c.get('/api/'+path).json
def upload(f,name):
    r=c.post('/api/import',data={'file':(f,name)},headers={'X-Study':'local'})
    assert r.status_code==200,r.data
    return r.json
assert len(VOCAB)==4000 and len(INDEX)==4386
assert c.post('/api/word',json={}).status_code==403
assert c.get('/data/study.sqlite').status_code==404
assert c.get('/api/state',headers={'Host':'not.local'}).status_code==400
assert get('state')['cards']==[]
assert c.get('/api/pronounce?w=not-a-bank-entry').status_code==404
assert c.get('/api/pronounce?w=time',headers={'Sec-Fetch-Site':'cross-site'}).status_code==403
def complete(con,w):
    for step in WORD_FLOW:result=card(con,w,'learn',True,'know',step)
    return result
with db(True) as con:
    put(con,'enabled',False)
    for w in VOCAB[:99]:
        complete(con,w['w'])
    for _ in range(3):complete(con,VOCAB[0]['w'])
    card(con,'according to','learn',True)
    assert len(getattr(jobs,'get')(con,'batch'))==99
    target=VOCAB[99]['w']
    for step in ('pick','reverse'):
        partial=card(con,target,'learn',True,'know',step)
        assert len(partial['batch'])==99 and not partial['current']['learned']
        assert not one(con,"select * from jobs where kind='阅读'")
        assert not one(con,"select * from events where kind='背词' and title=?",target)
        try:card(con,target,'learn',True,'know',step)
        except ValueError:pass
        else:raise AssertionError('Replayed step accepted')
    card(con,target,'learn',True,'know','recall')
    assert one(con,'select streak from cards where w=?',target)['streak']==1
    assert len(rows(con,"select * from events where kind='背词' and title=?",target))==1
    assert not jobs.get(con,'batch')
    assert len(rows(con,"select * from jobs where kind='阅读'"))==1
    assert len(set(json.loads(one(con,"select payload from jobs where kind='阅读'")['payload'])['words']))==100
    for mode in ['learn','spell']:
        if mode=='learn':complete(con,target)
        else:card(con,VOCAB[100]['w'],mode,VOCAB[100]['w'])
        assert not jobs.get(con,'batch')
    assert not one(con,'select * from cards where w=?',VOCAB[100]['w'])['learned']
    other=VOCAB[101]['w']
    for step in ('pick','reverse'):card(con,other,'learn',False,'forget',step)
    failed=card(con,other,'learn',True,'know','recall')['current']
    assert failed['wrong'] and failed['misses']==1 and failed['learned']==0
    for expected in [1,0]:
        result=card(con,other,'wrong',True,'know','pick')['current']
        assert result['wrong']==expected and not result['learned']
    assert not jobs.get(con,'batch')
    # The legacy first-step failure must not silently advance to the English choice.
    w=VOCAB[102]['w']
    old_steps=[dict(training='pick',rating='forget',selectedText='不认识'),dict(training='reverse',rating='know',selectedText=w)]
    put(con,'wordSteps',{w:old_steps})
    assert word_queue(con,{w:old_steps})[w]['gap']==3
    first=card(con,w,'learn',False,'forget','defer')
    assert not first['current']['learned'] and first['wrong'] and first['current']['misses']==1
    assert not one(con,"select * from events where kind='背词' and title=?",w)
    for v in ['people','people','time','because']:
        complete(con,v)
    assert jobs.get(con,'wordQueue')[w]['seen']==['people','time','because']
    assert not card(con,w,'quick',w,'know','spell')['current']['learned']
    assert not jobs.get(con,'batch') and w in jobs.get(con,'wordQueue')
    partial=card(con,w,'learn',True,'know','pick')
    step=partial['current']['steps'][0]
    assert step['prior']==old_steps and step['skips']==2 and w not in partial['wordQueue']
    assert len(partial['current']['steps'])==1
    for phase in ('reverse','recall'):card(con,w,'learn',True,'know',phase)
    assert jobs.get(con,'batch')==[w]
    assert len(rows(con,"select * from events where kind='背词' and title=?",w))==1
    update_word_kit(con,dict(op='preferences',gap=5,auto=False,exam=True))
    assert card(con,VOCAB[103]['w'],'learn',False,'forget','pick','不认识')['wordQueue'][VOCAB[103]['w']]['gap']==5
for word in ['people','according to']:
    for text,wrong in [('oops',1),(word,1),(word,0)]:
        assert post('word',dict(mode='spell',value=text,w=word))['wrong']==wrong
assert len(post('quiz',{}))==80
assert post('estimate',dict(answers=[-1]*80))['estimate']==0
assert len([x for x in get('state')['cards'] if x['wrong']])>=80
for i in range(len(lessons)):
    r=post('task',{'idx':i})
    assert len(r['paper'])==3
    assert all('ans' not in s['items'][0] for s in r['paper'])
    eid=post('practiceSubmit',dict(key=r['key'],answers={}))['id']
    assert get('log/'+str(eid))['body']['score']==0
for _ in range(100):
    paper=exam.paper({'focus':'时态'})
    items=[x for s in paper for x in s['items']]
    assert [int(x['id']) for x in items]==list(range(1,72))
    for x in items:
        if x['type']=='pick':
            assert len(set(x['opts']))==len(x['opts']) and exam.ABC.index(x['ans'])<len(x['opts'])
        if x['type']=='fix':assert x['stem'].count('[')==4
    assert sum(x['pts'] for x in items)==150
    assert exam.grade(paper,{x['id']:x['ans'] for x in items if x['type'] in ('fix','pick')})['score']==115
assert exam.parse('1A 2B 3C\n56. I work.\n61 B makes\n71. I try.\nWe study.')=={'1':'A','2':'B','3':'C','56':'I work.','61':'B makes','71':'I try.\nWe study.'}
assert exam.parse('ABCD\nBCD')['7']=='D'
assert upload(io.BytesIO(b'1 A\n2 B'),'answers.txt')=={'1':'A','2':'B'}
assert upload(io.BytesIO(b'1,A\n2,B\n61,C have'),'answer.csv')['61']=='C have'
assert upload(io.BytesIO(b'{"1":"D"}'),'answer.json')=={'1':'D'}
f=io.BytesIO();d=Document();d.add_paragraph('1 A');d.add_paragraph('56 A short sentence.');d.save(f);f.seek(0)
assert upload(f,'answer.docx')=={'1':'A','56':'A short sentence.'}
pid=post('new',{})['id']
r=post('submit',dict(id=pid,answers={'1':'A'}))
assert r==post('submit',dict(id=pid,answers={'1':'A'}))
assert jobs.run(True) and not jobs.run(False)
assert get('state')['scores'][0]['score'] in (0,2)
assert get('paper/'+str(pid))['draft']=={'1':'A'}
with db() as con:
    stats=sync.summary(con,'分析',{'event':eid})
    assert 'A short sentence' not in dump(stats)
    assert stats['易错点次数']
assert zipfile.is_zipfile(io.BytesIO(c.get('/api/backup').data))
print('passed: isolation, 100 word trigger, wrong words, 14 lessons, 100 exams, scoring, uploads, idempotency, archive and backup')

