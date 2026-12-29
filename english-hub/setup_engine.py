from pathlib import Path
import urllib.request, hashlib, io, zipfile
base=Path(__file__).resolve().parent/'runtime'
base.mkdir(exist_ok=True)
url='https://github.com/ggml-org/llama.cpp/releases/download/b8400/llama-b8400-bin-win-vulkan-x64.zip'
with urllib.request.urlopen(url,timeout=100) as r:
    data=r.read()
if hashlib.sha256(data).hexdigest()!='7b416988a7f3a1668157c0b69ea697280e642ef59e68a90a14d2bb03950a940f':
    raise ValueError('SHA256 mismatch')
with zipfile.ZipFile(io.BytesIO(data)) as z:
    for member in z.infolist():
        path=Path(member.filename)
        if path.name=='llama-server.exe' or path.suffix.lower() in ('.dll','.txt') or 'license' in path.name.lower():
            (base/path.name).write_bytes(z.read(member))
print('Verified llama.cpp b8400', (base/'llama-server.exe').stat().st_size)
