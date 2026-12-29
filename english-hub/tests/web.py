"""Run browser checks on isolated local data only. No Codex submissions."""
import os,sys,time,subprocess,urllib.request,tempfile
from pathlib import Path
root=Path(__file__).resolve().parent.parent
os.chdir(root)
sys.path.insert(0,str(root))
scratch=tempfile.TemporaryDirectory(prefix='zhufen-test-',ignore_cleanup_errors=True)
os.environ.update(HUB_PORT='8792',HUB_DATA=scratch.name)
import store
store.init()
with store.db(True) as c:store.put(c,'enabled',False)
with subprocess.Popen([sys.executable,'server.py']) as child:
    try:
        for _ in range(20):
            if child.poll()!=None:raise RuntimeError('server failed')
            try:
                urllib.request.urlopen('http://127.0.0.1:8792/api/state',timeout=1);break
            except OSError:time.sleep(.3)
        suite='tests/recall.mjs' if 'vocab' in sys.argv else 'tests/check.mjs'
        subprocess.run(['node',suite,*sys.argv[1:]],check=True)
    finally:child.terminate()

