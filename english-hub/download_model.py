"""Optional higher-quality GGUF. Resume completed blocks, verify before use."""
import hashlib,time,requests
from pathlib import Path
file=Path(__file__).parent/'data'/'Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
file.parent.mkdir(parents=True,exist_ok=True)
part=file.with_suffix('.part')
expected='3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597'
for i in range(5):
    if file.exists():break
    start=part.stat().st_size if part.exists() else 0
    if start<2497281120:
        try:
            with requests.get('https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/'+file.name,stream=True,headers={'Range':f'bytes={start}-'},timeout=(15,60)) as res:
                res.raise_for_status()
                with part.open('ab' if res.status_code==206 else 'wb') as out:
                    for block in res.iter_content(1024*1024):out.write(block)
        except Exception as e:
            print(type(e).__name__,flush=True);time.sleep(3);continue
    with part.open('rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==expected
    part.replace(file)
if not file.is_file():raise RuntimeError('下载中断，可重试')
print('ready')
