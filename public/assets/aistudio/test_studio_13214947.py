"""Runnable validation: python -m unittest -v test_studio.py"""
import io, json, shutil, tempfile, time, unittest, subprocess
from pathlib import Path
from PIL import Image,ImageDraw
from fontTools.ttLib import TTFont
import numpy as np
from fastapi.testclient import TestClient
from app import app, ASSETS
from engine import Renderer,DEFAULT,normalize
from font_builder import starter,make_font

class StudioTests(unittest.TestCase):
    def setUp(self):
        self.client=TestClient(app)
        self.cfg={**DEFAULT,"width":640,"height":360,"duration":2,"fps":10}
    def test_exact_period(self):
        r=Renderer(self.cfg,ASSETS)
        self.assertTrue(np.array_equal(r.frame(0),r.frame(1)))
        self.assertFalse(np.array_equal(r.frame(0),r.frame(.5)))
        # seam step is not a duplicated frame (it is a normal sample).
        d=lambda a,b:np.mean(np.abs(np.asarray(a).astype('int16')-np.asarray(b).astype('int16')))
        self.assertLess(d(r.frame(.95),r.frame(0)),max(10,d(r.frame(.9),r.frame(.95))*3))
    def test_http_frame_and_validation(self):
        self.assertEqual(self.client.get("/").status_code,200)
        r=self.client.post("/api/frame",json={"config":self.cfg,"phase":.25})
        self.assertEqual(r.status_code,200,r.text if r.status_code!=200 else "")
        self.assertEqual(Image.open(io.BytesIO(r.content)).size,(640,360))
        self.assertEqual(self.client.post("/api/frame",json={"config":{**self.cfg,"width":641}}).status_code,400)
        self.assertEqual(self.client.get("/",headers={"host":"evil.example"}).status_code,403)
        self.assertEqual(self.client.post("/api/project/validate",json={"config":self.cfg}).json()["config"],self.cfg)
    def test_logo_and_font(self):
        im=Image.new("RGBA",(192,96),(20,30,40,0));ImageDraw.Draw(im).rounded_rectangle((15,15,175,80),radius=15,fill="#fe9540")
        buf=io.BytesIO();im.save(buf,"PNG")
        u=self.client.post("/api/asset/logo",content=buf.getvalue());self.assertEqual(u.status_code,200)
        cfg={**self.cfg,"source":"logo","logo_id":u.json()["id"]}
        self.assertEqual(self.client.post("/api/frame",json={"config":cfg}).status_code,200)
        g=self.client.get("/api/font/starter").json()["glyphs"]
        # Change one glyph, build and verify actual TrueType cmap.
        g["A"]="1"*320
        f=self.client.post("/api/font/build",json={"name":"Test Stage","spacing":50,"glyphs":g})
        self.assertEqual(f.status_code,200,f.text)
        data=self.client.get(f.json()["download"]).content
        with TTFont(io.BytesIO(data)) as tf:self.assertIn(ord("A"),tf.getBestCmap())
        r=self.client.post("/api/frame",json={"config":{**self.cfg,"text":"ART","font_id":f.json()["id"]}})
        self.assertEqual(r.status_code,200,r.text if r.status_code!=200 else "")
    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"),"FFmpeg unavailable")
    def test_mp4_and_gif(self):
        for fmt in ("mp4","gif"):
            j=self.client.post("/api/render",json={"config":self.cfg,"format":fmt})
            self.assertEqual(j.status_code,200,j.text);jid=j.json()["id"]
            deadline=time.monotonic()+120
            while time.monotonic()<deadline:
                v=self.client.get("/api/jobs/"+jid).json()
                if v["status"] in ("done","error","cancelled"):break
                time.sleep(.2)
            self.assertEqual(v["status"],"done",v)
            data=self.client.get("/api/jobs/"+jid+"/file").content
            if fmt=="gif":
                with Image.open(io.BytesIO(data)) as im:
                    self.assertEqual(im.n_frames,20);self.assertEqual(im.info.get("loop"),0);self.assertEqual(im.size,(640,360))
            else:
                with tempfile.NamedTemporaryFile(suffix=".mp4") as f:
                    f.write(data);f.flush()
                    p=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-of","json",f.name]))
                    streams=p["streams"];self.assertEqual(len(streams),1);self.assertEqual(streams[0]["codec_name"],"h264");self.assertEqual(int(streams[0]["nb_frames"]),20)
    def test_cancel(self):
        j=self.client.post("/api/render",json={"config":{**self.cfg,"duration":6,"fps":25},"format":"mp4"})
        jid=j.json()["id"];self.client.post("/api/jobs/"+jid+"/cancel")
        for _ in range(80):
            v=self.client.get("/api/jobs/"+jid).json()
            if v["status"]=="cancelled":break
            time.sleep(.1)
        self.assertEqual(v["status"],"cancelled")
if __name__=="__main__":unittest.main()
