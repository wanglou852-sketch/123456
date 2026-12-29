"""Durable background work. Both the site and scheduled process use the same lease."""
import json,traceback,threading,subprocess
import exam,sync,reading
from store import *
def tick():
    with db(True) as c:
        t=now()
        due=get(c,'next',t+172800)
        if due<=t:
            queue(c,'两日复盘','period-'+str(due),{})
            put(c,'next',due+((t-due)//172800+1)*172800)
        c.execute("update jobs set status='queued' where status='running' and due<?",(t,))
def run(ai=False):
    kinds=('阅读','批卷') if ai else ('分析','两日复盘','方法评估')
    with db(True) as c:
        if not ai and not get(c,'enabled',False):return False
        clause='kind in ('+','.join('?' for _ in kinds)+')'
        if one(c,"select id from jobs where status='running' and "+clause,*kinds):return False
        j=one(c,"select * from jobs where status in ('queued','retry') and due<=? and "+clause+" order by (kind='阅读'),id limit 1",now(),*kinds)
        if not j:return False
        jid=j['id'];kind=j['kind'];p=json.loads(j['payload'])
        c.execute("update jobs set status='running',msg=?,due=?,tries=tries+1 where id=?",('处理中',now()+900,jid))
    def progress(msg):
        with db(True) as c:c.execute("update jobs set msg=?,due=? where id=?",(msg,now()+900,jid))
    def checkpoint(x):
        with db(True) as c:put(c,'partial'+str(jid),x)
    try:
        if kind=='阅读':
            with db() as c:partial=get(c,'partial'+str(jid),{})
            out=reading.generate(p['words'],progress,partial,checkpoint)
            with db(True) as c:
                eid=record(c,'百词阅读','百词阅读 · 4 篇',out)
                put(c,'partial'+str(jid),{})
                finish(c,jid,eid)
        elif kind=='批卷':
            with db() as c:paper=one(c,'select * from papers where id=?',p['paper'])
            result=exam.grade(json.loads(paper['body']),p['answers'],progress)
            with db(True) as c:
                eid=record(c,'成绩',paper['title']+' · '+str(result['score'])+' / 150',result|{'paperId':paper['id']})
                analysis(c,eid)
                finish(c,jid,eid)
        else:
            with db() as c:stats=sync.bundle(c,j)
            progress('学习摘要已打包 · 等待 Codex')
            plan,survey=sync.analyze(stats,kind=='两日复盘')
            with db(True) as c:
                put(c,'plan',plan)
                if survey:put(c,'survey',survey)
                eid=record(c,'学习计划',kind+' · '+plan['focus'],dict(plan=plan,survey=survey,export=jid))
                finish(c,jid,eid)
    except Exception as e:
        traceback.print_exc()
        with db(True) as c:
            msg=(str(e)[:120] if isinstance(e,(ValueError,RuntimeError)) else '暂时无法完成，稍后自动重试')
            c.execute("update jobs set status='retry',msg=?,due=? where id=?",(msg,now()+min(18000,300*2**min(6,j['tries'])),jid))
    return True
def finish(c,jid,eid):
    c.execute("update jobs set status='done',msg=?,due=0 where id=?",(str(eid),jid))
def loop(ai):
    while True:
        try:
            if not ai:tick()
            if run(ai):continue
        except Exception:traceback.print_exc()
        time.sleep(3)
def start():
    for ai in (True,False):threading.Thread(target=loop,args=(ai,),daemon=True).start()
if __name__=='__main__':
    init();tick()
    while run(False):pass

