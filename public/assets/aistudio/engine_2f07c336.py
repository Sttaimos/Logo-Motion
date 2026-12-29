"""Frame renderer. Phase is normalized; all animated values are periodic."""
from __future__ import annotations
import math, os, shutil, subprocess
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageColor, ImageOps

ROOT = Path(__file__).parent
TAU = math.tau
FONT_CANDIDATES = {
    "bold": ["DejaVuSans-Bold.ttf", "Arial Bold.ttf", "arialbd.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"],
    "condensed": ["DejaVuSansCondensed-Bold.ttf", "DejaVuSans-Bold.ttf", "arialbd.ttf"],
    "serif": ["DejaVuSerif-Bold.ttf", "Georgia Bold.ttf", "georgiab.ttf"],
    "mono": ["DejaVuSansMono-Bold.ttf", "Courier New Bold.ttf", "courbd.ttf"],
}
DEFAULT = dict(text="NACHO\nQUIRARTE", source="text", font="bold", font_id="", logo_id="",
    width=1920, height=1080, fps=30, duration=6, scale=78, tracking=0, line_gap=-8,
    x=50, y=50, tilt=0, thickness=3, color="#f4e8d5", outline_color="#fff3db",
    fill_min=0, fill_max=94, fill_cycles=1, drift=12, pulse=1.5, cycles=1, glow=35,
    depth=0, bg_a="#171013", bg_b="#a54e23", bg_c="#47606e",
    background="tornasol", shimmer=65, light_speed=1, light=30, grain=9, particles=12,
    vignette=48, logo_remove_bg=False, logo_threshold=35, logo_tint=False, seed=19)
RANGES = dict(width=(320,3840),height=(320,3840),fps=(10,60),duration=(1,15),
    scale=(10,95),tracking=(-12,40),line_gap=(-30,60),x=(10,90),y=(10,90),tilt=(-12,12),
    thickness=(0,12),fill_min=(0,100),fill_max=(0,100),fill_cycles=(1,4),drift=(0,50),
    pulse=(0,6),cycles=(1,4),glow=(0,100),depth=(0,24),shimmer=(0,100),
    light_speed=(1,4),light=(0,100),grain=(0,40),particles=(0,80),vignette=(0,100),
    logo_threshold=(0,180),seed=(0,999999))
INTS = {"width","height","fps","duration","fill_cycles","cycles","light_speed","particles","seed"}
COLORS = ("color","outline_color","bg_a","bg_b","bg_c")

def normalize(raw: dict) -> dict:
    o = DEFAULT.copy()
    for k,(lo,hi) in RANGES.items():
        v = float(raw.get(k,o[k]))
        if not math.isfinite(v) or not lo<=v<=hi: raise ValueError(f"{k}: rango {lo}–{hi}")
        if k in INTS:
            if v != int(v): raise ValueError(f"{k}: debe ser entero")
            v = int(v)
        o[k]=v
    if o["width"]%2 or o["height"]%2 or o["width"]*o["height"]>3840*2160:
        raise ValueError("Resolución par; máximo 8,294,400 píxeles.")
    if o["fill_min"]>o["fill_max"]: raise ValueError("Relleno mínimo mayor al máximo.")
    for k in COLORS:
        v=str(raw.get(k,o[k]))
        if len(v)!=7 or not v.startswith("#"): raise ValueError(f"{k}: color inválido")
        ImageColor.getrgb(v); o[k]=v
    for k,values in {"source":["text","logo"],"background":["tornasol","gradient","solid","black"],"font":list(FONT_CANDIDATES)}.items():
        v=raw.get(k,o[k])
        if v not in values: raise ValueError(f"{k}: valor inválido")
        o[k]=v
    for k in ("logo_id","font_id"):
        v=raw.get(k,"")
        if not isinstance(v,str) or len(v)>64 or any(c not in "0123456789abcdef" for c in v): raise ValueError("ID de archivo inválido")
        o[k]=v
    o["text"]=str(raw.get("text",o["text"]))
    if len(o["text"])>160 or o["text"].count("\n")>5: raise ValueError("Máximo 160 caracteres y 6 líneas.")
    if o["source"]=="text" and not o["text"].strip(): raise ValueError("Escribe un texto.")
    for k in ("logo_remove_bg","logo_tint"): o[k]=raw.get(k,o[k]) is True
    return o

def system_font(name,size,uploaded=None):
    if uploaded: return ImageFont.truetype(str(uploaded),size)
    # Optional bundled, freely licensed DejaVu family, otherwise OS discovery.
    for candidate in FONT_CANDIDATES[name]:
        for p in (ROOT/"fonts"/candidate, candidate):
            try: return ImageFont.truetype(str(p),size)
            except OSError: pass
    return ImageFont.load_default(size=size)

def tracked_line(draw, line, font, tracking):
    return sum(draw.textlength(c,font=font) for c in line)+max(0,len(line)-1)*tracking

def text_shape(cfg,w,h,uploaded):
    # Render high quality native resolution alpha; size based on available box.
    scratch=Image.new("L",(1,1)); d=ImageDraw.Draw(scratch)
    lines=cfg["text"].split("\n")
    maxw=int(w*cfg["scale"]/100); maxh=int(h*cfg["scale"]/100)
    for size in range(max(12,min(w,h)), 5, -max(1,h//90)):
        font=system_font(cfg["font"],size,uploaded)
        asc,desc=font.getmetrics()
        track=cfg["tracking"]*size/100
        step=max(size*.35,asc+desc+cfg["line_gap"]*size/100)
        # bbox with guards for overhanging glyphs
        widths=[tracked_line(d,line,font,track) for line in lines]
        if max(widths, default=0)+size*.15<=maxw and asc+desc+(len(lines)-1)*step<=maxh: break
    padding=max(8,int(size*.18))
    tw=max(1,int(math.ceil(max(widths,default=0)))+padding*2)
    th=max(1,int(math.ceil(asc+desc+(len(lines)-1)*step))+padding*2)
    mask=Image.new("L",(tw,th)); d=ImageDraw.Draw(mask)
    for j,line in enumerate(lines):
        x=(tw-widths[j])/2
        for c in line:
            d.text((x,padding+asc+j*step),c,font=font,fill=255,anchor="ls")
            x+=d.textlength(c,font=font)+track
    box=mask.getbbox()
    if not box: raise ValueError("La fuente no contiene glifos visibles.")
    return mask.crop(box), None

def logo_shape(cfg,w,h,path):
    if not path: raise ValueError("Importa un logotipo PNG, JPEG o WebP.")
    with Image.open(path) as src:
        im=ImageOps.exif_transpose(src).convert("RGBA")
    if cfg["logo_remove_bg"]:
        a=np.array(im,dtype=np.int16); rgb=a[:,:,:3]
        corners=np.array([rgb[0,0],rgb[-1,0],rgb[0,-1],rgb[-1,-1]])
        key=np.median(corners,axis=0)
        dist=np.max(np.abs(rgb-key),axis=2)
        alpha=np.clip((dist-cfg["logo_threshold"])/16,0,1)*a[:,:,3]
        a[:,:,3]=alpha.astype(np.int16)
        im=Image.fromarray(np.uint8(a),"RGBA")
    box=im.getchannel("A").getbbox()
    if not box: raise ValueError("El logotipo quedó transparente. Reduce el umbral.")
    im=im.crop(box)
    im.thumbnail((round(w*cfg["scale"]/100),round(h*cfg["scale"]/100)),Image.Resampling.LANCZOS)
    # Upscale small logos when needed, with LANCZOS, without aspect distortion.
    factor=min(w*cfg["scale"]/100/im.width,h*cfg["scale"]/100/im.height)
    if factor>1.01: im=im.resize((max(1,round(im.width*factor)),max(1,round(im.height*factor))),Image.Resampling.LANCZOS)
    return im.getchannel("A"), im

class Renderer:
    def __init__(self,cfg:dict,assets:Path,width=None,height=None):
        self.c=normalize(cfg); self.w=width or self.c["width"]; self.h=height or self.c["height"]
        c=self.c; w,h=self.w,self.h
        font_path=assets/(c["font_id"]+".ttf") if c["font_id"] else None
        if font_path and not font_path.is_file(): raise ValueError("Fuente no disponible: vuelve a importarla.")
        logo_path=assets/(c["logo_id"]+".png") if c["logo_id"] else None
        if logo_path and not logo_path.is_file(): raise ValueError("Logotipo no disponible: vuelve a importarlo.")
        m,original=(logo_shape(c,w,h,logo_path) if c["source"]=="logo" else text_shape(c,w,h,font_path))
        px=max(1,round(h*c["thickness"]/1080)); pad=max(12,round(h*(.035+c["glow"]*.001)))
        self.mask=Image.new("L",(m.width+pad*2,m.height+pad*2)); self.mask.paste(m,(pad,pad))
        # Thick outer + inner edge to produce a hollow silhouette.
        if c["thickness"]>0:
            dil=self.mask.filter(ImageFilter.MaxFilter(2*px+1))
            ero=self.mask.filter(ImageFilter.MinFilter(2*px+1))
            self.edge=ImageChops.subtract(dil,ero)
        else: self.edge=Image.new("L",self.mask.size)
        self.halo=self.mask.filter(ImageFilter.GaussianBlur(max(1,h*.012)))
        self.original=None
        if original is not None and not c["logo_tint"]:
            rgb=Image.new("RGB",self.mask.size); rgb.paste(original.convert("RGB"),(pad,pad))
            self.original=rgb
        self.fg=ImageColor.getrgb(c["color"]); self.stroke=ImageColor.getrgb(c["outline_color"])
        # Small linear-light field at capped resolution avoids HD-sized float intermediates.
        bw=min(520,w); bh=max(1,round(bw*h/w))
        self.bgsize=(bw,bh)
        yy,xx=np.mgrid[0:bh,0:bw].astype(np.float32)
        self.x=xx/max(1,bw-1); self.y=yy/max(1,bh-1)
        self.rad=np.clip(((self.x-.5)**2+(self.y-.5)**2)*1.8,0,1)
        self.cols=[np.array(ImageColor.getrgb(c[k]),dtype=np.float32) for k in ("bg_a","bg_b","bg_c")]
        rng=np.random.default_rng(c["seed"])
        self.particles=rng.random((int(c["particles"]),6))
        self.noise=[rng.normal(0,1.0,(bh,bw)).astype(np.float32) for _ in range(3)]

    def background(self,p):
        c=self.c; x,y=self.x,self.y; a,b,d=self.cols
        if c["background"]=="black": return Image.new("RGB",(self.w,self.h))
        if c["background"]=="solid": return Image.new("RGB",(self.w,self.h),tuple(a.astype(int)))
        t=TAU*p*c["light_speed"]
        dx=x-(.5+.15*math.cos(t)); dy=y-(.53+.13*math.sin(t))
        g=np.exp(-(dx*dx*6+dy*dy*8))
        if c["background"]=="tornasol":
            tide=(np.sin(x*5.7+y*3.1+np.sin(t)*1.8)+np.cos(y*7-x*4+math.cos(t)*1.4))*0.25+.5
            mix=np.clip(tide*c["shimmer"]/65,0,1)
            hue=b[None,None,:]*(1-mix[:,:,None])+d[None,None,:]*mix[:,:,None]
        else: hue=b
        strength=np.clip(.15+g*.85,0,1)
        rgb=a[None,None,:]*(1-strength[:,:,None])+hue*strength[:,:,None]
        beam=np.exp(-((x+.42*y-(.63+.27*math.sin(t)))**2)*75)*c["light"]/100
        rgb=rgb+beam[:,:,None]*np.array([60,43,29],dtype=np.float32)
        rgb*=1-self.rad[:,:,None]*c["vignette"]/115
        # Coherent noise phases, not random frame-to-frame flicker.
        noise=(self.noise[0]*math.cos(TAU*p)+self.noise[1]*math.sin(TAU*p)+self.noise[2])*.45*c["grain"]
        rgb+=noise[:,:,None]
        bg=Image.fromarray(np.clip(rgb,0,255).astype(np.uint8)).resize((self.w,self.h),Image.Resampling.BICUBIC)
        if len(self.particles):
            layer=Image.new("RGBA",bg.size); dr=ImageDraw.Draw(layer)
            for x0,y0,ph,r,orb,op in self.particles:
                q=TAU*(p+ph)
                xx=(x0+.025*math.cos(q))*self.w
                yy=(y0+.035*math.sin(q))*self.h
                radius=max(.6,(.5+r*1.6)*self.h/540)
                al=int((.5+.5*math.sin(q))*op*90)
                dr.ellipse((xx-radius,yy-radius,xx+radius,yy+radius),fill=(255,214,167,al))
            bg=Image.alpha_composite(bg.convert("RGBA"),layer).convert("RGB")
        return bg

    def frame(self,phase):
        # Exact periodic endpoint even when phase=1 (not encoded twice).
        p=float(phase)%1.0; c=self.c; h,w=self.h,self.w
        bg=self.background(p)
        q=TAU*p*c["cycles"]
        mix=(1-math.cos(TAU*p*c["fill_cycles"]))/2
        fill=(c["fill_min"]+(c["fill_max"]-c["fill_min"])*mix)/100
        zoom=1+c["pulse"]/100*math.sin(q)
        ang=c["tilt"]*math.sin(q)
        x=int(w*c["x"]/100+math.sin(q)*c["drift"]*h/1800)
        y=int(h*c["y"]/100+math.cos(q)*c["drift"]*h/1080)
        def transform(im):
            if abs(zoom-1)>1e-5:
                im=im.resize((max(1,round(im.width*zoom)),max(1,round(im.height*zoom))),Image.Resampling.BICUBIC)
            if abs(ang)>1e-5: im=im.rotate(ang,Image.Resampling.BICUBIC,expand=True)
            return im
        def paste(color,mask,offset=(0,0)):
            p0=(x-mask.width//2+offset[0],y-mask.height//2+offset[1])
            bg.paste(color,p0 if isinstance(color,Image.Image) else (p0[0],p0[1],p0[0]+mask.width,p0[1]+mask.height),mask)
        m=transform(self.mask); edge=transform(self.edge)
        if c["glow"]:
            halo=transform(self.halo).point(lambda v:round(v*c["glow"]/165))
            paste(self.stroke,halo)
        if c["depth"]:
            depth=max(1,int(c["depth"]*h/1080))
            shadow=m.point(lambda v:int(v*.5))
            for i in range(depth,0,-max(1,depth//6)): paste((25,14,20),shadow,(i,i))
        paste(transform(self.original) if self.original is not None else self.fg,m.point(lambda v:round(v*fill)))
        if c["thickness"]>0:
            # At full fill preserve a gentle contour; at empty fill it defines the logo.
            paste(self.stroke,edge.point(lambda v:round(v*(1-.28*fill))))
        return bg

def render_video(renderer,path,fmt,frames,fps,progress,cancel):
    exe=shutil.which("ffmpeg")
    if not exe: raise RuntimeError("Instala FFmpeg y comprueba que esté en PATH.")
    path=Path(path); w,h=renderer.w,renderer.h
    temp=path.with_suffix(".lossless.mkv")
    palette=path.with_suffix(".palette.png")
    log=path.with_suffix(".log")
    dest=temp if fmt=="gif" else path
    base=[exe,"-hide_banner","-loglevel","error","-y","-f","rawvideo","-pixel_format","rgb24","-video_size",f"{w}x{h}","-framerate",str(fps),"-i","pipe:0","-an"]
    enc=["-c:v","ffv1","-level","3"] if fmt=="gif" else ["-c:v","libx264","-preset","fast","-crf","17","-pix_fmt","yuv420p","-movflags","+faststart"]
    proc=None
    def run_checked(cmd):
        nonlocal proc
        with log.open("ab") as err:
            proc=subprocess.Popen(cmd,stdout=subprocess.DEVNULL,stderr=err)
            while proc.poll() is None:
                if cancel.wait(.15): proc.kill(); proc.wait(); raise InterruptedError("Cancelado")
            if proc.returncode: raise RuntimeError("FFmpeg no pudo codificar el archivo.")
    try:
        with log.open("wb") as err:
            proc=subprocess.Popen(base+enc+[str(dest)],stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,stderr=err)
            for i in range(frames):
                if cancel.is_set(): raise InterruptedError("Cancelado")
                proc.stdin.write(renderer.frame(i/frames).tobytes())
                progress(round((i+1)/frames*(75 if fmt=="gif" else 96)))
            proc.stdin.close()
            while proc.poll() is None:
                if cancel.wait(.15): proc.kill(); proc.wait(); raise InterruptedError("Cancelado")
            if proc.returncode: raise RuntimeError("FFmpeg no pudo codificar el archivo.")
        if fmt=="gif":
            run_checked([exe,"-hide_banner","-loglevel","error","-y","-i",str(temp),"-vf","palettegen=stats_mode=full","-frames:v","1","-threads","1",str(palette)])
            progress(86)
            run_checked([exe,"-hide_banner","-loglevel","error","-y","-i",str(temp),"-i",str(palette),"-lavfi","paletteuse=dither=bayer:bayer_scale=3","-loop","0",str(path)])
        progress(100)
    except BaseException:
        if proc and proc.poll() is None: proc.kill(); proc.wait()
        if proc and proc.stdin and not proc.stdin.closed:
            try: proc.stdin.close()
            except BrokenPipeError: pass
        path.unlink(missing_ok=True)
        raise
    finally:
        for f in (temp,palette,log): f.unlink(missing_ok=True)
