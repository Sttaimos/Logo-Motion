"""CLI: render the same project without opening the HTML editor."""
import argparse,base64,json,hashlib,threading,tempfile
from pathlib import Path
from PIL import Image,ImageOps
from engine import DEFAULT,normalize,Renderer,render_video

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--project",type=Path,help="JSON exported from the editor")
    p.add_argument("--text",help="Text (use literal \\n for line breaks)")
    p.add_argument("--logo",type=Path,help="PNG, JPEG or WebP")
    p.add_argument("--font",type=Path,help="TTF or OTF")
    p.add_argument("--width",type=int);p.add_argument("--height",type=int)
    p.add_argument("--fps",type=int);p.add_argument("--duration",type=int)
    p.add_argument("--output",type=Path,required=True,help="Output .mp4, .gif or .png")
    p.add_argument("--phase",type=float,default=.25,help="Phase for PNG (0..1)")
    a=p.parse_args()
    with tempfile.TemporaryDirectory() as d:
        assets=Path(d);cfg=DEFAULT.copy(); embedded={}
        if a.project:
            obj=json.loads(a.project.read_text(encoding="utf-8"))
            if obj.get("schema")!=1: raise ValueError("Unsupported project schema.")
            cfg.update(obj["config"]);embedded=obj.get("assets",{})
        cfg.update(font_id="",logo_id="")
        for key in ("width","height","fps","duration"):
            if getattr(a,key) is not None:cfg[key]=getattr(a,key)
        if a.text is not None:cfg.update(source="text",text=a.text.replace("\\n","\n"))
        for k,arg,suffix in (("logo",a.logo,".png"),("font",a.font,".ttf")):
            b=arg.read_bytes() if arg else base64.b64decode(embedded[k].split(",",1)[1],validate=True) if embedded.get(k) else None
            if b is None:continue
            aid=hashlib.sha256(b).hexdigest()[:40]
            if k=="logo":
                import io
                with Image.open(io.BytesIO(b)) as im:
                    ImageOps.exif_transpose(im).convert("RGBA").save(assets/(aid+suffix))
                if arg:cfg["source"]="logo"
            else:(assets/(aid+suffix)).write_bytes(b)
            cfg[k+"_id"]=aid
        cfg=normalize(cfg);r=Renderer(cfg,assets)
        fmt=a.output.suffix.lower().lstrip(".")
        a.output.parent.mkdir(parents=True,exist_ok=True)
        if fmt=="png":r.frame(a.phase).save(a.output)
        elif fmt in ("gif","mp4"):
            if fmt=="gif" and (r.w*r.h>1280*720 or cfg["fps"]>30):raise ValueError("GIF: max 921600 pixels and 30fps")
            if r.w*r.h*cfg["fps"]*cfg["duration"]>10_000_000_000:raise ValueError("Render exceeds workload limit.")
            render_video(r,a.output,fmt,cfg["fps"]*cfg["duration"],cfg["fps"],lambda n:print(f"\r{n:3d}%",end="",flush=True),threading.Event())
            print()
        else:raise ValueError("Output must be MP4, GIF or PNG.")
        print(a.output.resolve())
if __name__=="__main__":main()
