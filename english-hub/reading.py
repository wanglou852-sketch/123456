"""A batch is published only after a literal coverage check on passage text alone."""
import re,random,collections
from coach import ask,e,st

def tokens(text):return re.findall(r"[a-z]+(?:['-][a-z]+)*",text.lower())
def counts(text,words):
    c=collections.Counter(tokens(text))
    return {w:c[w] for w in words}
def clean(s):
    return re.sub(r'\s+',' ',s.replace('*','').replace('#','')).strip().strip('"')
from content.outlines import stories

def contextual(topic,anchor,words,limit=46):
    """Generate a specific detail around a vetted sentence, then keep novel sentences only."""
    prompt='You write B1 English school exam passages. Write two natural English sentences after the provided sentence. Use ALL required words literally in context. One concrete detail, no list, no invented numbers. Do not repeat the provided sentence or restate the task. Return only the new prose, at most '+str(limit)+' words.'
    best='';rank=-1000
    for trial in range(3):
        text=clean(ask(prompt,dict(subject=topic,sentence=anchor,required=words),limit=135,temp=.58+trial*.1))
        lines=[]
        for part in re.split(r'(?<=[.!?])\s+',text):
            s=part.strip()
            if s.lower().startswith(anchor.lower()):s=s[len(anchor):].strip()
            if len(tokens(s))<4 or not s.endswith(('.','!','?')):continue
            if re.search(r'[一-龥]|required words|target words|^[\d\-\*]|here are|^note:',s,re.I):continue
            if len(tokens(' '.join(lines+[s])))>limit+8:break
            if s not in lines:lines.append(s)
        text=' '.join(lines)
        freq=counts(text,words)
        score=sum(3*min(n,1)+min(n,2) for n in freq.values())-.06*len(tokens(text))
        if text and score>rank:best,rank=text,score
        if min(freq.values())>=1:break
    return best

def make_article(story,target,progress,index):
    topic,anchors,raw,positions=stories[story]
    pieces=anchors.copy()
    prior=set(anchors)
    def extend(k,s):
        for line in re.split(r'(?<=[.?!])\s+',s):
            if not line or line in prior:continue
            prior.add(line)
            pieces[k]+=' '+line
    for k,anchor in enumerate(anchors):
        progress(f'第 {index+1} 篇 · 正文 {k+1}/5')
        extend(k,contextual(topic,anchor,target[k*5:k*5+5],36))
    for level in [1,2]:
        freq=counts(' '.join(pieces),target)
        pending=[w for w in target if freq[w]<level]
        if level==2 and sum(min(n,2) for n in freq.values())>=40:break
        for j in range(0,len(pending),5):
            if level==2 and len(tokens(' '.join(pieces)))>345:break
            k=target.index(pending[j])//5
            extend(k,contextual(topic,anchors[k],pending[j:j+5],32))
    freq=counts(' '.join(pieces),target)
    for w,n in freq.items():
        if n:continue
        pos=target.index(w)//5
        for _ in range(3):
            sent=clean(ask('Use the exact word "'+w+'" in ONE short English sentence of under 16 words, linked to the scene. Output the sentence only.',anchors[pos],limit=55,temp=.6))
            if w in tokens(sent) and 4<=len(tokens(sent))<=25 and sent.endswith('.') and not re.search('[一-龥]',sent):
                extend(pos,sent)
                break
    text='\n\n'.join(pieces)
    missing=[w for w,n in counts(text,target).items() if not n]
    if missing:raise ValueError('仍有未覆盖的词，将重新生成本篇　'+', '.join(missing))
    items=[]
    for line,k in zip(raw,positions):
        stem,key,*others=line.split('|')
        opts=[key]+others
        random.shuffle(opts)
        items.append([stem,opts,'ABCD'[opts.index(key)],f'第 {k+1} 段　'+anchors[k]])
    return [text,items]

def generate(words,progress,partial,checkpoint):
    if not partial or 'story' not in partial:
        random.shuffle(words)
        partial={'story':random.sample(range(len(stories)),4),'words':words,'articles':[]}
        checkpoint(partial)
    words=partial['words']
    for i in range(len(partial['articles']),4):
        for attempt in range(3):
            try:
                article=make_article(partial['story'][i],words[i*25:i*25+25],progress,i)
                break
            except ValueError:
                if attempt==2:raise
        partial['articles'].append(article)
        checkpoint(partial)
    coverage=counts(' '.join(x[0] for x in partial['articles']),words)
    if len(coverage)!=100 or min(coverage.values())<1 or sum(coverage.values())<160:
        checkpoint({})
        raise ValueError('正文复现未达标，重新安排词组')
    return dict(articles=partial['articles'],coverage=coverage)
