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
    row=one(con,'select * from cards where w=?',w)
    for step in flow(row,w in word_queue(con)):result=card(con,w,'learn',True,'know',step,feedback='known' if step=='intro' else '')
    return result
with db(True) as con:
    put(con,'enabled',False)
    for w in VOCAB[:99]:
        complete(con,w['w'])
    for _ in range(3):complete(con,VOCAB[0]['w'])
    complete(con,'according to')
    assert len(getattr(jobs,'get')(con,'batch'))==99
    target=VOCAB[99]['w']
    for step in ('intro','pick','reverse'):
        partial=card(con,target,'learn',True,'know',step,feedback='known' if step=='intro' else '')
        assert len(partial['batch'])==99 and not partial['current']['learned']
        assert not one(con,"select * from jobs where kind='阅读'")
        assert not one(con,"select * from events where kind='背词' and title=?",target)
        try:card(con,target,'learn',True,'know',step,feedback='known' if step=='intro' else '')
        except ValueError:pass
        else:raise AssertionError('Replayed step accepted')
    card(con,target,'learn',True,'know','gap')
    assert one(con,'select streak from cards where w=?',target)['streak']==1
    assert len(rows(con,"select * from events where kind='背词' and title=?",target))==1
    assert not jobs.get(con,'batch')
    assert len(rows(con,"select * from jobs where kind='阅读'"))==1
    assert len(set(json.loads(one(con,"select payload from jobs where kind='阅读'")['payload'])['words']))==100
    complete(con,target)
    assert not jobs.get(con,'batch')
    other=VOCAB[101]['w']
    card(con,other,'learn',True,training='intro',feedback='unsure')
    failed=card(con,other,'learn',False,'forget','pick','wrong',letter='B')['current']
    assert failed['wrong'] and failed['misses']==1 and failed['learned']==0 and 'steps' not in failed
    assert jobs.get(con,'batch')==[other]
    for w in VOCAB[:5]:complete(con,w['w'])
    result=complete(con,other)['current']
    assert not result['wrong'] and result['learned'] and jobs.get(con,'batch')==[other]
    update_word_kit(con,dict(op='preferences',gap=2,auto=False,exam=True,daily=17))
    assert jobs.get(con,'wordKit')['gap']==5 and jobs.get(con,'wordKit')['daily']==17
    for item in VOCAB[102:200]:complete(con,item['w'])
    w=VOCAB[200]['w']
    card(con,w,'learn',True,training='intro',feedback='known')
    card(con,w,'learn',False,training='pick')
    assert not jobs.get(con,'batch') and w in word_queue(con)
    assert len(rows(con,"select * from jobs where kind='阅读'"))==2
assert c.post('/api/word',headers={'X-Study':'local'},json=dict(mode='spell',value=other,w=other)).status_code==400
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

