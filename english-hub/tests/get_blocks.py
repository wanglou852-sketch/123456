import urllib.request as u,concurrent.futures,hashlib,time
from pathlib import Path
d=Path('data/blocks');d.mkdir(exist_ok=True)
name='Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
url='https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/'+name+'?download=true'
total=2497281120
chunk=8*1024*1024
def get(i):
 start=i*chunk
 end=min(start+chunk,total)-1
 dest=d/str(i)
 if dest.exists() and dest.stat().st_size==end-start+1:return
 for trial in range(5):
  try:
   r=u.urlopen(u.Request(url,headers={'Range':f'bytes={start}-{end}'}),timeout=45)
   if not r.headers.get('Content-Range','').startswith(f'bytes {start}-'):raise ValueError()
   data=r.read()
   if len(data)==end-start+1:
    dest.write_bytes(data)
    return
  except Exception as e:time.sleep(trial+1)
 raise ValueError(i)
N=(total+chunk-1)//chunk
with concurrent.futures.ThreadPoolExecutor(6) as pool:
 for i,_ in enumerate(pool.map(get,range(N))):
  if i%25==0:print(i,flush=True)
with (d/'combined').open('wb') as f:
 for i in range(N):f.write((d/str(i)).read_bytes())
with (d/'combined').open('rb') as f: assert hashlib.file_digest(f,'sha256').hexdigest()=='3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597'
(d/'combined').replace(d.parent/name)
