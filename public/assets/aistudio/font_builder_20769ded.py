"""Grid-based original TrueType display font design (16×20 cells per glyph)."""
import re
from pathlib import Path
from PIL import Image, ImageDraw
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from engine import system_font

COLS,ROWS=16,20
CHARS="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÁÉÍÓÚÜÑáéíóúüñ .,:;!?¡¿-+&/@#()"
def starter():
    # An editable initial grid sampled from a locally available font.
    font=system_font("bold",100)
    result={}
    for ch in CHARS:
        im=Image.new("L",(COLS*8,ROWS*8))
        if ch!=" ":
            draw=ImageDraw.Draw(im); box=draw.textbbox((0,0),ch,font=font)
            draw.text(((im.width-(box[2]-box[0]))/2-box[0], (im.height-(box[3]-box[1]))/2-box[1]),ch,font=font,fill=255)
        small=im.resize((COLS,ROWS),Image.Resampling.LANCZOS)
        result[ch]="".join("1" if p>105 else "0" for p in small.tobytes())
    return result

def make_font(grids:dict,name:str,spacing:int,path:Path):
    name=re.sub(r"[^a-zA-Z0-9 _-]","",name).strip()[:40] or "Stage Custom"
    if not isinstance(spacing,int) or not 0<=spacing<=200: raise ValueError("Espaciado inválido.")
    if not isinstance(grids,dict) or len(grids)>len(CHARS): raise ValueError("Mapa de glifos inválido.")
    for ch,bits in grids.items():
        if ch not in CHARS or not isinstance(bits,str) or len(bits)!=COLS*ROWS or set(bits)-set("01"): raise ValueError("Glifo inválido.")
    # Every designed glyph is kept; undefined symbols are intentionally mapped to .notdef.
    cell=40; glyphs={}; metrics={}; cmap={}
    glyphs[".notdef"]=TTGlyphPen(None).glyph(); metrics[".notdef"]=(640,0)
    for ch in CHARS:
        bits=grids.get(ch,"0"*(COLS*ROWS)); pen=TTGlyphPen(None); gname=f"uni{ord(ch):04X}"
        for r in range(ROWS):
            col=0
            while col<COLS:
                if bits[r*COLS+col]=="0": col+=1; continue
                start=col
                while col<COLS and bits[r*COLS+col]=="1": col+=1
                x0=start*cell; x1=col*cell; y0=(ROWS-1-r)*cell; y1=y0+cell
                pen.moveTo((x0,y0));pen.lineTo((x0,y1));pen.lineTo((x1,y1));pen.lineTo((x1,y0));pen.closePath()
        glyphs[gname]=pen.glyph()
        # fixed width for stage display, actual xMin as LSB
        occupied=[i%COLS for i,v in enumerate(bits) if v=="1"]
        metrics[gname]=(640+spacing,min(occupied)*cell if occupied else 0)
        if ch==" ": metrics[gname]=(320+spacing,0)
        cmap[ord(ch)]=gname
    fb=FontBuilder(1000,isTTF=True); fb.setupGlyphOrder(list(glyphs));fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs);fb.setupHorizontalMetrics(metrics);fb.setupHorizontalHeader(ascent=850,descent=-150)
    fb.setupNameTable({"familyName":name,"styleName":"Regular","uniqueFontIdentifier":name+" Regular",
        "fullName":name+" Regular","psName":name.replace(" ","")+"-Regular","version":"Version 1.0"})
    fb.setupOS2(sTypoAscender=850,sTypoDescender=-150,usWinAscent=850,usWinDescent=150)
    fb.setupPost();fb.setupMaxp();fb.save(str(path))
