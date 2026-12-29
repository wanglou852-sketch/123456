"""Paper assembly, server-only solutions and scoring."""
import random,re,copy
from content import base as b, more as m
from content.lessons import lessons,topics
import coach
from store import *
ABC='ABCDEFGHIJ'
NAMES=['阅读理解','完形填空','阅读判断','英译汉','选词填空','汉译英','改错','写作']
def q(stem,options,key,why,pts=2,kind='pick',tag=''):
    return dict(stem=stem,opts=options,ans=key,why=why,pts=pts,type=kind,tag=tag)
def section(name,text,items,**kw):return dict(name=name,text=text,items=items,**kw)
def shuffle(item):
    key=item['opts'][ABC.index(item['ans'])]
    random.shuffle(item['opts'])
    item['ans']=ABC[item['opts'].index(key)]
    return item
def redact(paper):
    return [{**s,'items':[{k:v for k,v in x.items() if k not in ('ans','why','tag')} for x in s['items']]} for s in paper]
def practice(idx,kind):
    tag,rule,stem,choices,a,why,s,e,fix,cn,en=lessons[idx]
    if kind=='完形填空':return shuffle(q(stem,choices.split('|'),a,why,1,tag=tag))
    if kind=='改错':return q(s,[],e+' '+fix,rule,2,'fix',tag)
    return q(cn,[],en,rule,3,'translate',tag)
def number(p):
    i=0
    for s in p:
        for a in s['items']:
            i+=1;a['id']=str(i)
    return p

def paper(plan,extra=None):
    pool=b.readings+m.readings
    chosen=random.sample(pool,4)
    if extra:chosen[random.randrange(4)]=random.choice(extra)
    out=[]
    for i,(passage,qs) in enumerate(chosen):
        out.append(section('阅读理解',passage,[shuffle(q(stem,list(ops),a,why)) for stem,ops,a,why in qs],subtitle='Passage '+str(i+1)))
    cl=random.choice([b,m])
    out.append(section('完形填空',cl.cloze,[shuffle(q('选出最恰当的一项',opts.split('|'),a,why,1)) for opts,a,why in cl.cl]))
    tf=random.choice([b,m])
    out.append(section('阅读判断',tf.tf,[q(s,['True','False'],a,w) for s,a,w in tf.judge]))
    out.append(section('英译汉','选择最恰当的中文译文。',[shuffle(q(s,list(ops),a,why)) for s,ops,a,why in random.sample(b.zh+m.zh,5)]))
    gap=random.choice([b,m])
    bank=random.sample(gap.bank,10)
    out.append(section('选词填空',gap.source+'\n\n'+gap.gap,[q('每个词限用一次',bank,ABC[bank.index(w)],why,3) for _,w,why in gap.gb],bank=bank))
    focus=plan.get('focus','')
    for kind,n in [('汉译英',5),('改错',10)]:
        exercises=[practice(i,kind) for i in range(len(lessons))]
        if kind=='改错':exercises+=[q(s,[],a+' '+v,w,2,'fix',lessons[j][0]) for (s,a,v,w),j in zip(b.errors,[0,3,4,1,2,10,13,7,11,13])]
        else:exercises+=[q(x,[],a,w,3,'translate',lessons[j][0]) for (x,a,w),j in zip(b.cn,[12,1,8,4,7])]
        random.shuffle(exercises)
        exercises.sort(key=lambda x:x['tag']!=focus)
        chosen=exercises[:n];random.shuffle(chosen)
        out.append(section(kind,'写出错误位置的字母和正确形式。' if kind=='改错' else '将下列句子译成英文。',chosen))
    topic,prompt,_=random.choice(topics)
    out.append(section('写作','Write a composition of at least 120 words on the following topic.',[q(topic+'\n'+prompt,[],'','内容 8 分，结构 4 分，语言 6 分，书写 2 分。',20,'essay')]))
    assert sum(x['pts'] for s in out for x in s['items'])==150
    return number(out)
def check(item,value):
    a=item['ans'];v=str(value).strip()
    mark=0;comment=item['why']
    if item['type']=='pick':
        mark=item['pts'] if v.upper()==a else 0
    elif item['type']=='fix':
        v=re.sub(r'^[\s.、:：,，→\-]+','',v)
        if v[:1].upper()==a[0]:
            fix=re.sub(r'^[\s.、:：,，→\-]+','',v[1:]).strip().lower()
            accepted=a[2:].lower().split(' 或 ')
            if 'which' in accepted:accepted+=['删除','删去','省略','delete','/']
            mark=1+int(fix in accepted or fix==a[2:].lower())
    else:
        mark,comment=coach.score(item['stem']+(' 参考译文 '+a if a else ''),v,item['type']=='essay')
        if item['type']=='translate' and v.strip('. ').lower()==a.strip('. ').lower():
            mark=3;comment='与参考译文一致。'+item['why']
    return dict(**item,value=v,score=mark,comment=comment)
def grade(p,answers,progress=None):
    result=[];total=0;parts={}
    for s in p:
        vals=[]
        for x in s['items']:
            if progress and x['type'] in ('essay','translate'):progress('本机评分中 · 第 '+x['id']+' 题')
            checked=check(x,answers.get(x['id'],''))
            total+=checked['score'];vals.append(checked)
            t=parts.setdefault(s['name'],[0,0]);t[0]+=checked['score'];t[1]+=x['pts']
        result.append({**s,'items':vals})
    return dict(score=total,parts=parts,paper=result)
def savepaper(c,name,p):
    return c.execute('insert into papers(at,title,body) values(?,?,?)',(now(),name,dump(p))).lastrowid

def parse(text):
    # Accept a run of choice letters or numbered lines. Keep multi-line compositions intact.
    if text.lstrip().startswith('{'):
        data=json.loads(text)
        if not isinstance(data,dict):raise ValueError('需要题号与答案对应的 JSON 对象')
        return {str(k):str(v) for k,v in data.items() if str(k).isdigit() and 1<=int(k)<=71}
    out={};i=1;last=0
    for raw in text.strip().splitlines():
        s=raw.strip()
        if last==71:
            out['71']+='\n'+raw;continue
        if not s:continue
        m=re.match(r'^(?:第\s*)?(\d{1,2}|作文)\s*(?:题)?[.)）.、:：,\s-]*(.*)$',s)
        if m:
            n=71 if m[1]=='作文' else int(m[1])
            if n>71 or n<1:raise ValueError('题号应为 1 至 71')
            v=m[2]
            if n<=55 and re.fullmatch(r'[A-Ja-j](?:[\s,，;；]*\d{1,2}[.、:：\s]*[a-jA-J])+',v):
                out.update({str(int(k)):a.upper() for k,a in re.findall(r'(\d{1,2})[.、:：\s]*([a-jA-J])',s)})
                i=max(map(int,out))+1;continue
            if n<=55 and re.fullmatch(r'[a-jA-J\s,，]+',v) and len(re.sub('[^a-jA-J]','',v))>1:
                i=n;s=v
            else:
                out[str(n)]=v.upper() if n<=55 else v
                last=n;i=n+1;continue
        if i<=55 and re.fullmatch(r'[a-jA-J\s,，]+',s):
            for x in re.findall('[A-Ja-j]',s):
                if i>55:raise ValueError('选择题只有 55 题')
                out[str(i)]=x.upper();i+=1
        else:raise ValueError('请检查这一行的题号和格式　'+s[:32])
    if not out:raise ValueError('没有识别出答案')
    return out

