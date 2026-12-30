"""Transparent per-word scheduler. All times are Unix seconds, latency is in ms."""
from datetime import date

DAY=86400
STEPS=('pick','reverse','gap')
FAMILIARITY=('known','unsure','unknown')
STATES=('未学习','学习中','待回炉','待复习','较熟悉','已掌握')

def flow(card,returning):
    if returning:return ('reverse','pick','gap')
    return STEPS if card.get('learned') else ('intro',)+STEPS

def graduated(card,ts):
    # A calendar change at midnight alone is insufficient for cross-day credit.
    prev=card.get('lastPass',0)
    return not prev or (ts-prev>=43200 and date.fromtimestamp(ts)!=date.fromtimestamp(prev))

def schedule(card,ts,steps,passed,retry=False,full=True):
    last=card.get('lastRound',0)
    gap=max(0,ts-last) if last else 0
    last_error=card.get('lastError',0)
    recent=last_error>0 and ts-last_error<2*DAY
    votes=[s.get('feedback') for s in steps if s.get('feedback') in FAMILIARITY]
    feedback=votes[-1] if votes else ''
    times=[s.get('ms',0) for s in steps if s['training']!='intro']
    mean=sum(times)//max(1,len(times))
    speed=1 if 0<mean<=4000 else -1 if mean>=10000 else 0
    prior=card.get('strength',0)
    misses=card.get('misses',0)
    lag=card.get('interval',0)
    elapsed=gap//DAY
    trace=dict(elapsed=gap,priorInterval=lag,ms=mean,feedback=feedback,before=prior)
    card['lastRound']=ts
    if not passed:
        card.update(strength=max(0,prior-32-min(15,elapsed)),days=0,contexts=[],streak=0,
                    lastError=ts,wrong=1,misses=misses+1,interval=0,due=0,status='待回炉')
    elif full:
        separate=graduated(card,ts)
        days=card.get('days',0)
        if days==0 or separate:days+=1
        contexts=list(dict.fromkeys(card.get('contexts',[])+[steps[-1].get('scene') or 'cloze']))
        streak=card.get('streak',0)+1
        vote={'known':1,'unsure':-2,'unknown':-3}.get(feedback,0)
        gain=(23 if separate or not prior else 2)+min(4,streak)+speed*3+vote
        penalty=min(6,misses)+int(recent)*4+min(10,max(0,elapsed-lag//DAY))
        strength=min(100,max(5,prior+max(1,gain-penalty)))
        if days==1:strength=min(45,strength)
        stable=days>=4 and len(contexts)>=2 and strength>=78 and not recent and speed>=0 and vote>=0
        status='已掌握' if stable else '较熟悉' if days>=2 and strength>=42 and not retry else '待复习'
        # Whole hours avoid floating-point differences between the two clients.
        pace=100+speed*16+vote*5-min(20,misses*3)-int(recent)*25+min(10,streak*2)
        hours=max(6,min(30*24,([1,2,4,7,15,30][min(5,days-1)]*24*pace)//100))
        if days==1:hours=min(hours,24)
        if retry:hours=min(hours,12)
        if not separate and not retry and lag:hours=min(hours,max(6,lag//3600))
        card.update(strength=strength,days=days,contexts=contexts,streak=streak,
                    lastPass=ts if separate or retry else card.get('lastPass',ts),
                    interval=hours*3600,due=ts+hours*3600,wrong=0,status=status)
    else:
        # An optional one-question drill cannot promote a card or defer its due date.
        card['strength']=min(100,prior+1) if card.get('learned') else prior
    trace.update(after=card['strength'],status=card.get('status','未学习'),days=card.get('days',0),
                 nextInterval=card.get('interval',0),misses=card.get('misses',0))
    return trace
