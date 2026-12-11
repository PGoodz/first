"""
The MOTH BOY front print: headline, red panel with the moth, Straight Goodz wordmark under it.
Draws the moth as SVG, renders it with the headless Chromium that ships with Playwright, and writes

    assets/logos/moth-boy-on-black.png   white and red art, for dark garments
    assets/logos/moth-boy-on-white.png   black and red art, for light garments

    python3 tools/art/moth_boy.py
"""
import math, random, subprocess, os, sys, tempfile
from PIL import Image
ART = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(ART))
LOGOS = os.path.join(ROOT, "assets", "logos")
RENDER = os.path.join(ART, "render_svg.js")
random.seed(4)
RED="#d1261e"; BLACK="#0c0c0d"; CREAM="#f6f0dc"; WHITE="#f4f1ea"
W=2400
PX,PY,PS=450,430,1500          # panel
parts=[]
def bez(p0,p1,p2,t): return ((1-t)**2*p0[0]+2*(1-t)*t*p1[0]+t*t*p2[0], (1-t)**2*p0[1]+2*(1-t)*t*p1[1]+t*t*p2[1])

def antenna(sign):
    # feathered (bipectinate) antenna: a curved stem with tapering barbs on both sides
    p0=(500+sign*45,330); p1=(500+sign*230,150); p2=(500+sign*400,40)
    out=[]
    d=f"M{p0[0]},{p0[1]} Q{p1[0]},{p1[1]} {p2[0]},{p2[1]}"
    out.append(f'<path d="{d}" fill="none" stroke="{BLACK}" stroke-width="16" stroke-linecap="round"/>')
    n=26
    for i in range(1,n):
        t=i/n; x,y=bez(p0,p1,p2,t); x2,y2=bez(p0,p1,p2,min(1,t+0.02))
        tx,ty=x2-x,y2-y; L=math.hypot(tx,ty); tx,ty=tx/L,ty/L
        nx,ny=-ty,tx
        ln=(1-abs(t-0.45)*1.4)*105*(1-0.35*t)+10
        for s in (1,-1):
            k=ln*(1.0 if s==1 else 0.75)
            ex,ey=x+(nx*s*0.85+tx*0.55)*k, y+(ny*s*0.85+ty*0.55)*k
            out.append(f'<path d="M{x:.1f},{y:.1f} L{ex:.1f},{ey:.1f}" stroke="{BLACK}" stroke-width="{7-4*t:.1f}" stroke-linecap="round"/>')
    out.append(f'<path d="{d}" fill="none" stroke="{WHITE}" stroke-width="3" stroke-linecap="round" opacity=".7"/>')
    return "".join(out)

def jagged(cx,cy,rx,ry,n,amp,seed):
    r=random.Random(seed); pts=[]
    for i in range(n):
        a=i/n*math.tau; k=1+r.uniform(-amp,amp)*(1 if i%2 else -1)
        pts.append((cx+math.cos(a)*rx*k, cy+math.sin(a)*ry*k))
    return "M"+" L".join(f"{x:.1f},{y:.1f}" for x,y in pts)+" Z"

def wing(sign):
    s=sign
    d=(f"M{500+s*105},540 C{500+s*230},470 {500+s*380},500 {500+s*415},640 "
       f"C{500+s*425},720 {500+s*400},790 {500+s*375},860 "
       f"Q{500+s*330},835 {500+s*300},885 Q{500+s*262},845 {500+s*225},890 "
       f"Q{500+s*190},848 {500+s*150},880 Q{500+s*118},830 {500+s*100},760 Z")
    g=[f'<path d="{d}" fill="{BLACK}" stroke="{WHITE}" stroke-width="7" stroke-linejoin="round"/>']
    for (x1,y1,x2,y2) in [(120,590,400,560),(125,620,395,680),(125,650,330,790),(125,680,240,850)]:
        g.append(f'<path d="M{500+s*x1},{y1} Q{500+s*(x1+x2)/2},{(y1+y2)/2-25} {500+s*x2},{y2}" fill="none" stroke="{WHITE}" stroke-width="4" opacity=".5"/>')
    g.append(f'<circle cx="{500+s*300}" cy="690" r="44" fill="{WHITE}"/><circle cx="{500+s*300}" cy="690" r="29" fill="{RED}"/><circle cx="{500+s*300}" cy="690" r="11" fill="{BLACK}"/>')
    return "".join(g)

moth=[]
moth.append(wing(1)); moth.append(wing(-1))
# abdomen
moth.append(f'<path d="M440,600 Q500,560 560,600 L548,780 Q520,960 500,965 Q480,960 452,780 Z" fill="{BLACK}"/>')
for y in (700,760,820,880):
    hw=58-(y-700)*0.18
    moth.append(f'<path d="M{500-hw},{y} Q500,{y+14} {500+hw},{y}" fill="none" stroke="{WHITE}" stroke-width="7" stroke-linecap="round"/>')
# legs
for s in (1,-1):
    for (ax,ay,bx,by,cx_,cy_) in [(120,560,215,640,235,720),(135,520,250,560,300,650)]:
        moth.append(f'<path d="M{500+s*ax},{ay} L{500+s*bx},{by} L{500+s*cx_},{cy_}" fill="none" stroke="{BLACK}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>')
# fluffy thorax / collar
moth.append(f'<path d="{jagged(500,520,235,185,56,0.13,3)}" fill="{BLACK}"/>')
moth.append(f'<path d="{jagged(500,500,200,150,48,0.16,5)}" fill="none" stroke="{WHITE}" stroke-width="4" opacity=".35"/>')
# fur: white stipple, denser toward the collar edge, plus tufts
r=random.Random(9)
for i in range(900):
    a=r.uniform(0,math.tau); q=r.random()**0.5; rr=q
    x=500+math.cos(a)*rr*225; y=525+math.sin(a)*rr*175
    if y<430 and abs(x-500)<140: continue   # keep the head clean
    moth.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r.uniform(1.5,4.5):.1f}" fill="{WHITE}" opacity="{(0.25+0.6*q)*r.uniform(.5,1):.2f}"/>')
for i in range(44):
    a=r.uniform(0,math.tau); x=500+math.cos(a)*215; y=525+math.sin(a)*170
    L=r.uniform(16,38); ex=x+math.cos(a)*L; ey=y+math.sin(a)*L
    moth.append(f'<path d="M{x:.0f},{y:.0f} L{ex:.0f},{ey:.0f}" stroke="{WHITE}" stroke-width="{r.uniform(3,5):.1f}" stroke-linecap="round" opacity=".75"/>')
# head
moth.append(f'<path d="{jagged(500,395,135,120,40,0.08,11)}" fill="{BLACK}" stroke="{WHITE}" stroke-width="3" opacity="1"/>')
moth.append(antenna(1)); moth.append(antenna(-1))
# eyes with glow
for ex in (425,575):
    moth.append(f'<circle cx="{ex}" cy="400" r="92" fill="{CREAM}" filter="url(#glow)" opacity=".32"/>')
for ex in (425,575):
    moth.append(f'<circle cx="{ex}" cy="400" r="78" fill="{CREAM}"/><circle cx="{ex}" cy="400" r="78" fill="none" stroke="{RED}" stroke-width="10" opacity=".9"/>')
    moth.append(f'<circle cx="{ex+22}" cy="378" r="14" fill="#ffffff"/>')
# little mouth / proboscis
moth.append(f'<path d="M488,470 Q500,492 512,470" fill="none" stroke="{WHITE}" stroke-width="6" stroke-linecap="round"/>')
moth_svg="".join(moth)

# sparkle stars + speckle on the panel (panel-local 1500 box)
def spark(x,y,s,fill): return f'<path d="M{x},{y-s} Q{x},{y} {x+s},{y} Q{x},{y} {x},{y+s} Q{x},{y} {x-s},{y} Q{x},{y} {x},{y-s} Z" fill="{fill}"/>'
deco=[]
r=random.Random(21)
for (x,y,s) in [(140,180,34),(1300,160,42),(1360,470,26),(110,620,30),(1420,900,36),(90,1150,24),(1340,1300,40),(300,1400,28),(760,120,22),(1100,1380,20),(560,1440,18)]:
    deco.append(spark(x,y,s,WHITE))
for i in range(260):
    x=r.uniform(20,1480); y=r.uniform(20,1480); rr=r.uniform(1.5,5)
    deco.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rr:.1f}" fill="{WHITE if r.random()<.7 else BLACK}" opacity="{r.uniform(.25,.7):.2f}"/>')
deco_svg="".join(deco)

def build(wordmark_fill):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{W}" viewBox="0 0 {W} {W}">
<defs>
 <filter id="rough" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="9" xChannelSelector="R" yChannelSelector="G"/></filter>
 <filter id="rough2" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="14" xChannelSelector="R" yChannelSelector="G"/></filter>
 <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter>
 <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="5"/><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.16 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
</defs>
<text x="{W/2}" y="385" font-family="Barlow900" font-size="330" letter-spacing="8" fill="{RED}" text-anchor="middle" filter="url(#rough)">MOTH BOY</text>
<g filter="url(#rough2)"><rect x="{PX}" y="{PY}" width="{PS}" height="{PS}" fill="{RED}"/></g>
<rect x="{PX}" y="{PY}" width="{PS}" height="{PS}" fill="{RED}" filter="url(#grain)" opacity=".5"/>
<g transform="translate({PX},{PY})">{deco_svg}</g>
<g transform="translate({PX+45},{PY+25}) scale(1.41)" filter="url(#rough)">{moth_svg}</g>
</svg>'''

tmp = tempfile.mkdtemp()
for name,fill,wm in (("moth-boy-on-black",WHITE,"sg-stacked-white.png"),("moth-boy-on-white",BLACK,"sg-stacked-black.png")):
    svg=os.path.join(tmp,name+".svg"); raw=os.path.join(tmp,name+".png")
    open(svg,"w").write(build(fill))
    subprocess.run(["node",RENDER,svg,raw,str(W),str(W)],check=True)
    im=Image.open(raw).convert("RGBA")
    w=Image.open(os.path.join(LOGOS,wm)).convert("RGBA"); w=w.crop(w.getbbox())
    tw=560; w=w.resize((tw,int(tw*w.height/w.width)),Image.LANCZOS)
    im.alpha_composite(w,((W-tw)//2, PY+PS+70))
    im=im.crop(im.getbbox())
    im.save(os.path.join(LOGOS,name+".png"),optimize=True); print("wrote", name, im.size)
