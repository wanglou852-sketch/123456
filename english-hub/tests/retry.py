"""Run entirely in temporary storage. Check transitions across transactions and restarts."""
import os,sys,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
scratch=tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ['HUB_DATA']=scratch.name
import store as s, sync
s.init()
def answer(w,stage,ok=True,ms=2600,feedback='',scene='sentence'):
    with s.db(True) as c:
        return s.card(c,w,'learn',ok,training=stage,selected='choice' if not ok else '',
                      letter='C' if not ok else '',ms=ms,feedback=feedback,scene=scene)
def complete(w,ms=2600,feedback='known',scene='sentence'):
    with s.db() as c:
        old=s.one(c,'select * from cards where w=?',w)
        path=s.flow(old,w in s.word_queue(c))
    for phase in path:r=answer(w,phase,True,ms,feedback,scene)
    return r
def blocked(w,mode='learn',stage='reverse'):
    try:
        with s.db(True) as c:s.card(c,w,mode,True,training=stage)
    except ValueError:return
    raise AssertionError((w,mode))
a,b='several','according to'
fill=['people','time','because','truck','variety']
for phase in ('intro','pick','reverse'):answer(a,phase,feedback='known')
bad=answer(a,'gap',False)
assert bad['wordQueue'][a]['training']=='gap' and not bad['current']['learned']
assert 'steps' not in bad['current'] and bad['current']['status']=='待回炉' and bad['batch']==[a]
answer(b,'intro',feedback='unsure')
answer(b,'pick',False)
blocked(a)
blocked(b,'quick')
answer(fill[0],'intro',feedback='known')
s.init()
with s.db() as c:
    assert not s.word_queue(c)[a]['seen']
    assert s.get(c,'wordSteps')[fill[0]]
for stage in s.STEPS:answer(fill[0],stage)
complete(fill[0])
for w in fill[1:-1]:complete(w)
blocked(a)
q=complete(fill[-1])['wordQueue']
assert q[a]['seen']==q[b]['seen']==fill
blocked(b)
blocked(a,'learn','pick')
answer(a,'reverse')
s.init()
assert answer(a,'pick')['current']['steps'][1]['training']=='pick'
q=answer(a,'gap',False)['wordQueue']
assert q[a]['times']==2 and not q[a]['seen'] and q[b]['interleave']
blocked(b)
complete(fill[0])
assert complete(b)['current']['wrong']==0
for w in fill[1:3]:complete(w)
blocked(a)
complete(fill[3])
answer(a,'reverse',False)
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
    assert first['ms']==2600 and len(first['steps'])==4
    assert s.json.loads(log[-1]['body'])['after']==fill
# An explicit "unknown" ends the round even if an older intro client sent True.
skip=answer('help','intro',feedback='unknown')
assert not skip['ok'] and not skip['current']['learned'] and 'steps' not in skip['current']
assert skip['wordQueue']['help']['selectedText']=='不认识' and skip['batch'].count('help')==1
for w in fill:complete(w)
assert complete('help')['current']['status']=='待复习'
with s.db(True) as c:
    r=s.card(c,'help','learn',False,training='pick',selected='不认识',
             feedback='unknown',options=['help','time','people','truck'])
    slot=r['wordQueue']['help']
    assert not slot['letter'] and not slot['confused'] and slot['seen']==[]
    assert r['current']['status']=='待回炉' and r['batch'].count('help')==1
for w in fill:complete(w)
assert not complete('help')['wordQueue']
clock=s.now()
s.now=lambda:clock
fast=complete('decision')['current']
slow=complete('conduct',15000,'unsure')['current']
assert fast['interval']>slow['interval'] and fast['status']=='待复习'
for _ in range(8):assert complete('decision')['current']['status']=='待复习'
for i in range(5):
    clock+=86400
    fast=complete('decision',scene='usage' if i%2 else 'sentence')['current']
assert fast['status']=='已掌握' and fast['interval']<=30*86400 and fast['due']>clock
clock+=3*86400
drop=answer('decision','pick',False)['current']
assert drop['status']=='待回炉' and drop['strength']<fast['strength'] and not drop['days']
with s.db(True) as c:
    s.put(c,'wordVersion',1)
    s.put(c,'wordQueue',{a:dict(at=1,gap=3,seen=fill[:3],times=2)})
    s.put(c,'wordSteps',{a:[dict(training='pick',rating='forget',selectedText='不认识')]})
s.init()
with s.db() as c:
    slot=s.word_queue(c)[a]
    assert slot['gap']==5 and not slot['seen'] and slot['prior'] and not s.get(c,'wordSteps')
print('Passed: 5 distinct completions, FIFO, no bypass, interleave, repeated errors, adaptive timing, migration, local summary.')
