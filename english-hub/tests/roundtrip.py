"""End-to-end with synthetic data only: archive -> CLI -> plan -> choices -> new plan."""
import os,sys,tempfile,zipfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    os.environ['HUB_DATA']=tmp
    from store import *
    import jobs,server
    with db(True) as c:
        put(c,'enabled',True)  # This explicit end-to-end test uses only temporary synthetic data.
        for word in VOCAB[:3]:card(c,word['w'],'quick',False,training='pick',selected='示例')
        put(c,'next',now()-2)
    jobs.tick();jobs.tick()
    assert jobs.run()
    with db() as c:
        plan=get(c,'plan')
        print(plan,rows(c,'select id,status,msg from jobs'),flush=True)
        assert len(get(c,'survey',[]))==3
        assert len(rows(c,'select id from jobs'))==1
        assert zipfile.is_zipfile(DATA/'exports/1.zip')
    r=server.app.test_client().post('/api/survey',headers={'X-Study':'local'},json={'choices':[0,1,2]})
    assert r.status_code==200
    assert jobs.run()
    with db() as c:
        print(get(c,'plan'),rows(c,'select id,status,msg from jobs'),flush=True)
        assert len(rows(c,"select id from jobs where status='done'"))==2
        assert get(c,'lastSurvey') and not get(c,'survey')
        assert get(c,'plan')['updated']>=plan['updated']
print('round trip passed')

