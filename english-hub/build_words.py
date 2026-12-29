"""Rebuild the curated word bank from the local exam frequency table and ECDICT."""
import csv, json, re
from pathlib import Path
root=Path(__file__).resolve().parent
def rows(file):
    with file.open(encoding='utf-8-sig',newline='') as fp:
        yield from csv.DictReader(fp)
d={}
for v in rows(root.parent/'.work_vocab'/'ecdict.csv'):
    w=v['word']
    if not re.fullmatch('[a-z]+',w) or not re.search('[一-龥]',v['translation']):continue
    if not set(v['tag'].split()) & {'gk','cet4'}:continue
    d[w]=v
words={}
for x in rows(root.parent/'河南专升本公共英语高频词汇.csv'):
    w=x['单词']
    if '专名' in x['词性'] or '存疑' in str(x) or not re.fullmatch("[a-z]+(?:[- '][a-z]+)*",w):continue
    phrase=' ' in w
    if not phrase and (w in ['a','i'] or len(w)<2):continue
    words[w]=dict(w=w,en=d.get(w,{}).get('phonetic',''),zh=x['释义'],pos=x['词性'],freq=int(x['考频']),years=x['出现年份'],level=x['档位'],phrase=phrase)
def rank(w):
    x=d[w]
    return (int(x['frq'] or 0) or 100000,int(x['bnc'] or 0) or 100000,w)
n=sum(not x['phrase'] for x in words.values())
for w in sorted(d,key=rank):
    if n==4000:break
    if w in words or len(w)<3:continue
    x=d[w]
    tr=[s for s in x['translation'].split('\\n') if not s.startswith('[') and re.search('[一-龥]',s)]
    if not tr:continue
    words[w]=dict(w=w,en=x['phonetic'],zh='；'.join(tr[:3]),pos='',freq=0,years='',level='拓展',phrase=False)
    n+=1
assert n==4000
# Prioritize common exam content words. Keep form variants distinct in line with the source table.
def order(x):
    return (x['phrase'], {'必背':0,'高频':1,'拓展':2}[x['level']],-x['freq'])
data=sorted(words.values(),key=order)
(root/'content'/'words.json').write_text(json.dumps(data,ensure_ascii=False),encoding='utf8')
print(n,len(data)-n,sum(x['freq']>0 and not x['phrase'] for x in data))

