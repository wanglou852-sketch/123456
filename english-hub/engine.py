"""A private, demand-started llama.cpp instance. No external requests."""
from pathlib import Path
import http.client, json, re, secrets, socket, subprocess, threading, time, os, atexit

ROOT = Path(__file__).resolve().parent / 'runtime'
MODEL = ROOT.parent.parent / 'training-lab' / 'runtime' / 'Qwen3-1.7B-Q8_0.gguf'
BETTER = Path(__file__).resolve().parent / 'data' / 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
if BETTER.exists(): MODEL = BETTER
BIN = ROOT / 'llama-server.exe'
SECRET = secrets.token_hex(24)
lock = threading.Lock()
proc = None
port = 0
active = 0
device = ''
def status():
    return dict(model=MODEL.stem, installed=MODEL.is_file() and BIN.is_file(), running=bool(proc and proc.poll() is None), device=device)

def stop():
    global proc
    if proc and proc.poll() is None:
        proc.terminate()
        try: proc.wait(4)
        except subprocess.TimeoutExpired: proc.kill()
    proc=None
atexit.register(stop)

def idle():
    while True:
        time.sleep(30)
        with lock:
            if proc and time.monotonic()-active>300: stop()

def request(path, obj=None, timeout=80):
    con=http.client.HTTPConnection('127.0.0.1',port,timeout=timeout)
    try:
        con.request('POST' if obj else 'GET',path,json.dumps(obj,ensure_ascii=False).encode() if obj else None,
                    {'Content-Type':'application/json','Authorization':'Bearer '+SECRET})
        resp=con.getresponse()
        data=resp.read()
        if resp.status!=200: raise RuntimeError('Local inference HTTP '+str(resp.status))
        return json.loads(data)
    finally: con.close()

def start():
    global proc,port,device
    if proc and proc.poll() is None: return
    if not status()['installed']: raise RuntimeError('未找到本地模型文件')
    for gpu in [True,False]:
        with socket.socket() as s:
            s.bind(('127.0.0.1',0))
            port=s.getsockname()[1]
        args=[str(BIN),'-m',os.path.relpath(MODEL,ROOT),'--host','127.0.0.1','--port',str(port),
              '-c','8192','-np','1','-ngl','99' if gpu else '0','--threads','5',
              '--no-webui','--no-slots','--jinja','--reasoning','off','--api-key',SECRET]
        proc=subprocess.Popen(args,cwd=ROOT,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        for i in range(160):
            if proc.poll() is not None: break
            try:
                if request('/health',timeout=2).get('status')=='ok':
                    device='Vulkan' if gpu else 'CPU'
                    return
            except (OSError,RuntimeError,http.client.HTTPException): pass
            time.sleep(.25)
        stop()
    raise RuntimeError('本地引擎未启动，请检查 runtime 文件和内存占用。')

def schema(fields):
    return {'type':'object','properties':fields,'required':list(fields),'additionalProperties':False}
def arr(item): return {'type':'array','items':item}
def one(*names): return {'type':'string','enum':list(names)}
st={'type':'string'}
num={'type':'number'}

