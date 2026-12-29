"""Logo Motion Studio. Local HTML app backed by a deterministic Python renderer."""
import hashlib, io, os, re, secrets, shutil, tempfile, threading, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps
from fontTools.ttLib import TTFont
from engine import DEFAULT, Renderer, normalize, render_video
from font_builder import starter, make_font, CHARS, COLS, ROWS

ROOT=Path(__file__).parent
DATA=Path(os.environ.get("STAGE_DATA",str(ROOT/".stage-data")))
ASSETS=DATA/"assets"; OUTPUT=DATA/"renders"
for directory in (ASSETS,OUTPUT): directory.mkdir(parents=True,exist_ok=True)
Image.MAX_IMAGE_PIXELS=24_000_000
app=FastAPI(title="Logo Motion Studio",docs_url=None,redoc_url=None)
app.mount("/static",StaticFiles(directory=ROOT/"static"),name="static")
pool=ThreadPoolExecutor(max_workers=1)
jobs={}; lock=threading.Lock()
MAX_UPLOAD=20*1024*1024
MAX_JSON=2*1024*1024

@app.middleware("http")
async def local_origin(request:Request,call_next):
    # Local-first, no CORS, reject cross-site forms/fetches and DNS rebinding.
    host=request.headers.get("host","").partition(":")[0]
    if host not in ("localhost","127.0.0.1","testserver"):
        return Response("Localhost only",status_code=403)
    if request.headers.get("sec-fetch-site")=="cross-site":
        return Response("Cross-site request blocked",status_code=403)
    origin=request.headers.get("origin")
    if origin and origin not in ("http://"+request.headers.get("host",""),"https://"+request.headers.get("host","")):
        return Response("Origin not allowed",status_code=403)
    return await call_next(request)

@app.get("/")
def index(): return FileResponse(ROOT/"static"/"index.html",headers={"Cache-Control":"no-store"})

@app.get("/api/defaults")
def defaults(): return {"config":DEFAULT,"ffmpeg":bool(shutil.which("ffmpeg"))}

async def bounded(request,limit):
    chunks=[]; total=0
    async for b in request.stream():
        total+=len(b)
        if total>limit: raise HTTPException(413,"Archivo demasiado grande.")
        chunks.append(b)
    return b"".join(chunks)

async def read_json(request):
    import json
    try:
        body=json.loads(await bounded(request,MAX_JSON))
        if not isinstance(body,dict): raise ValueError()
        return body
    except HTTPException: raise
    except Exception: raise HTTPException(400,"JSON inválido.")

def error(exc): return HTTPException(400,str(exc))

@app.post("/api/asset/{kind}")
async def upload(kind:str,request:Request):
    data=await bounded(request,MAX_UPLOAD)
    if kind not in ("logo","font"): raise HTTPException(400,"Tipo de archivo inválido.")
    if not data: raise HTTPException(400,"Archivo vacío.")
    aid=hashlib.sha256(data).hexdigest()[:40]
    try:
        if kind=="logo":
            with Image.open(io.BytesIO(data)) as im:
                if im.format not in ("PNG","JPEG","WEBP"): raise ValueError("Solo PNG, JPEG o WebP.")
                if im.width*im.height>24_000_000: raise ValueError("Máximo 24 megapíxeles.")
                im=ImageOps.exif_transpose(im).convert("RGBA"); im.thumbnail((4096,4096),Image.Resampling.LANCZOS)
                im.save(ASSETS/(aid+".png"))
        else:
            ft=TTFont(io.BytesIO(data))
            if "glyf" not in ft and "CFF " not in ft and "CFF2" not in ft: raise ValueError("Se requiere fuente OpenType/TrueType.")
            ft.close()
            (ASSETS/(aid+".ttf")).write_bytes(data)
        return {"id":aid,"kind":kind}
    except Exception as e: raise HTTPException(400,f"No se pudo importar: {e}")

@app.get("/api/font/starter")
def font_starter(): return {"glyphs":starter(),"chars":CHARS,"cols":COLS,"rows":ROWS}

@app.post("/api/font/build")
async def font_build(request:Request):
    body=await read_json(request)
    try:
        aid=secrets.token_hex(20); path=ASSETS/(aid+".ttf")
        make_font(body.get("glyphs",{}),str(body.get("name","Stage Custom")),int(body.get("spacing",50)),path)
        with TTFont(path) as tt: assert tt.getBestCmap()
        return {"id":aid,"download":"/api/font/"+aid}
    except Exception as e: raise error(e)

@app.get("/api/font/{aid}")
def font_download(aid:str):
    if not re.fullmatch(r"[a-f0-9]{40}",aid): raise HTTPException(404)
    path=ASSETS/(aid+".ttf")
    if not path.exists(): raise HTTPException(404)
    return FileResponse(path,media_type="font/ttf",filename="stage-custom.ttf")

def scaled(cfg,max_width,max_height):
    ratio=min(1,max_width/cfg["width"],max_height/cfg["height"])
    return max(2,int(cfg["width"]*ratio)//2*2),max(2,int(cfg["height"]*ratio)//2*2)

@app.post("/api/project/validate")
async def validate_project(request:Request):
    body=await read_json(request)
    try: return {"config":normalize(body.get("config",{}))}
    except Exception as e: raise error(e)

@app.post("/api/frame")
async def frame(request:Request):
    body=await read_json(request)
    try: cfg=normalize(body.get("config",{})); phase=float(body.get("phase",.25))
    except Exception as e: raise error(e)
    from starlette.concurrency import run_in_threadpool
    def make():
        w,h=scaled(cfg,960,640)
        r=Renderer(cfg,ASSETS,w,h); buf=io.BytesIO()
        r.frame(phase).save(buf,"JPEG",quality=88)
        return buf.getvalue()
    try: return Response(await run_in_threadpool(make),media_type="image/jpeg",headers={"Cache-Control":"no-store"})
    except Exception as e: raise error(e)

def snapshot(j): return {k:v for k,v in j.items() if k not in ("cancel","path")}
def update(jid,**kw):
    with lock: jobs[jid].update(kw)

def worker(jid,cfg,fmt,preview):
    job=jobs[jid]; cancel=job["cancel"]; path=job["path"]
    try:
        if cancel.is_set(): raise InterruptedError()
        update(jid,status="rendering")
        w,h=scaled(cfg,640,480) if preview else (cfg["width"],cfg["height"])
        fps=15 if preview else cfg["fps"]
        r=Renderer(cfg,ASSETS,w,h)
        render_video(r,path,fmt,cfg["duration"]*fps,fps,lambda n:update(jid,progress=n),cancel)
        update(jid,status="done",progress=100,bytes=path.stat().st_size)
    except InterruptedError: update(jid,status="cancelled")
    except Exception as e: update(jid,status="error",error=str(e))

@app.post("/api/render")
async def start(request:Request):
    body=await read_json(request)
    try:
        cfg=normalize(body.get("config",{})); fmt=body.get("format","mp4"); preview=body.get("preview") is True
        if fmt not in ("gif","mp4"): raise ValueError("Formato inválido.")
        if not shutil.which("ffmpeg"): raise ValueError("FFmpeg no está disponible.")
        if preview: fmt="mp4"
        else:
            pixels=cfg["width"]*cfg["height"]; frames=cfg["duration"]*cfg["fps"]
            if fmt=="gif" and (pixels>1280*720 or cfg["fps"]>30): raise ValueError("GIF: máximo 921,600 píxeles y 30 FPS. Reduce la resolución o elige MP4.")
            if pixels*frames>10_000_000_000: raise ValueError("Render demasiado grande; reduce duración, FPS o resolución.")
        with lock:
            # Preview jobs are disposable; newer preview replaces queued/running ones.
            if preview:
                for j in jobs.values():
                    if j["preview"] and j["status"] in ("queued","rendering"): j["cancel"].set()
            pending=sum(j["status"] in ("queued","rendering") and not j["cancel"].is_set() for j in jobs.values())
            if pending>=3: raise ValueError("Hay demasiados renders pendientes.")
            jid=secrets.token_hex(12); path=OUTPUT/(jid+"."+fmt)
            jobs[jid]={"id":jid,"status":"queued","progress":0,"format":fmt,"preview":preview,"path":path,"cancel":threading.Event()}
        pool.submit(worker,jid,cfg,fmt,preview)
        return {"id":jid}
    except Exception as e: raise error(e)

@app.get("/api/jobs/{jid}")
def status(jid:str):
    with lock:
        if jid not in jobs: raise HTTPException(404,"Render inexistente.")
        return snapshot(jobs[jid])

@app.post("/api/jobs/{jid}/cancel")
def cancel_job(jid:str):
    with lock:
        if jid not in jobs: raise HTTPException(404)
        jobs[jid]["cancel"].set()
    return {"ok":True}

@app.get("/api/jobs/{jid}/file")
def download(jid:str,inline:bool=False):
    with lock: j=jobs.get(jid)
    if not j or j["status"]!="done": raise HTTPException(404,"El render no está listo.")
    media="video/mp4" if j["format"]=="mp4" else "image/gif"
    return FileResponse(j["path"],media_type=media,filename=None if inline else "logo-motion."+j["format"])

if __name__=="__main__":
    import uvicorn
    uvicorn.run(app,host="127.0.0.1",port=8765)
