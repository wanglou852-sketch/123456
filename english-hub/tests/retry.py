"""Run entirely in temporary storage. Check transitions across transactions and restarts."""
import os,sys,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
scratch=tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ['HUB_DATA']=scratch.name
import store as s, sync
s.init()
def answer(w,stage='pick',ok=True):
    with s.db(True) as c:
        typed=w if ok else 'bad'
        return s.card(c,w,'learn',typed if stage=='spell' else ok,'know' if ok else 'forget',
                      stage,'choice' if not ok else '',letter='C' if not ok else '')
def complete(w):
    for phase in s.WORD_FLOW:r=answer(w,phase)
    return r
def blocked(w,mode='learn'):
    try:
        with s.db(True) as c:s.card(c,w,mode,True,training='pick')
    except ValueError:return
    raise AssertionError((w,mode))
a,b='several','according to'
fill=['people','time','because','truck','variety']
answer(a)
bad=answer(a,'gap',False)
assert bad['wordQueue'][a]['training']=='gap' and not bad['current']['learned']
assert 'steps' not in bad['current']
answer(b,'pick',False)
blocked(a)
blocked(b,'quick')
answer(fill[0])
s.init()
with s.db() as c:
    assert not s.word_queue(c)[a]['seen']
    assert s.get(c,'wordSteps')[fill[0]]
for stage in s.WORD_FLOW[1:]:answer(fill[0],stage)
complete(fill[0])
for w in fill[1:-1]:complete(w)
blocked(a)
q=complete(fill[-1])['wordQueue']
assert q[a]['seen']==q[b]['seen']==fill
blocked(b)
blocked(a,'wrong')
answer(a)
s.init()
assert answer(a,'reverse')['current']['steps'][1]['training']=='reverse'
answer(a,'recall')
q=answer(a,'spell',False)['wordQueue']
assert q[a]['times']==2 and not q[a]['seen'] and q[b]['interleave']
blocked(b)
complete(fill[0])
assert complete(b)['current']['wrong']==0
for w in fill[1:3]:complete(w)
blocked(a)
complete(fill[3])
answer(a,'pick',False)
for w in fill:complete(w)
assert not complete(a)['wordQueue']
with s.db() as c:
    report=sync.summary(c,'分析',{})
    assert report['近48小时']['高频错词'][0]==dict(word=a,failures=3)
    assert report['近48小时']['回炉通过次数']==2
    assert 'choice' not in s.dump(report)
    assert s.get(c,'batch').count(a)==1 and b not in s.get(c,'batch')
    log=s.rows(c,'select * from events where title=? order by id',a)
    first=s.json.loads(log[0]['body'])
    assert first['letter']=='C' and first['errorTime'] and first['selectedText']=='choice'
    assert s.json.loads(log[-1]['body'])['after']==fill
with s.db(True) as c:
    s.put(c,'wordVersion',1)
    s.put(c,'wordQueue',{a:dict(at=1,gap=3,seen=fill[:3],times=2)})
    s.put(c,'wordSteps',{a:[dict(training='pick',rating='forget',selectedText='不认识')]})
s.init()
with s.db() as c:
    slot=s.word_queue(c)[a]
    assert slot['gap']==5 and not slot['seen'] and slot['prior'] and not s.get(c,'wordSteps')
print('Passed: 5 distinct completions, FIFO, no bypass, interleave, repeated errors, spelling, migration, local summary.')
