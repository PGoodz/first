"""
Bats & Subs all-over pattern for the yoga shorts: bats, headphones on skulls, skulls, plates, chains,
CN Towers, bass clefs, pentagrams, moons, sparkles, the Goodz raccoon and subwoofers. Bone white and red on black.
Each motif is drawn as SVG and rendered with the headless Chromium that ships with Playwright, then
scattered with Pillow at Printful's print-file sizes:

    assets/logos/bats-subs.png        7050 x 2700, the legs (printfile 131 of the all-over yoga shorts)
    assets/logos/bats-subs-belt.png   3000 x 1050, the waistband
    assets/logos/bats-subs-trunks.png 7650 x 4050, the men's swim trunks (front and back panels)
    assets/logos/bats-subs-pocket.png 600 x 1725, the trunks' pocket

    python3 tools/art/bats_subs_pattern.py
"""
import math, random, subprocess, os, sys, tempfile
from PIL import Image, ImageDraw
ART = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(ART))
LOGOS = os.path.join(ROOT, "assets", "logos")
RENDER = os.path.join(ART, "render_svg.js")
BONE="#ebe4d1"; RED="#d1261e"; BLACK="#0c0c0d"; DARK="#1a1a1c"
S=1000  # render size for each symbol (viewBox 400)

def svg(body, extra_defs=""):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 400 400"><defs>{extra_defs}</defs>{body}</svg>'

def star5(cx,cy,r):
    pts=[(cx+r*math.cos(-math.pi/2+i*4*math.pi/5), cy+r*math.sin(-math.pi/2+i*4*math.pi/5)) for i in range(5)]
    return "M"+" L".join(f"{x:.1f},{y:.1f}" for x,y in pts)+" Z"
def pentagram(cx,cy,r,col,w): return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{col}" stroke-width="{w}"/><path d="{star5(cx,cy,r*0.93)}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linejoin="miter"/>'
def wing(s, up=False):
    # one bat wing, s=±1; up=True raises it (lifting)
    d=(f"M{200+s*26},205 C{200+s*70},150 {200+s*140},150 {200+s*190},185 "
       f"C{200+s*165},200 {200+s*160},222 {200+s*180},245 C{200+s*145},232 {200+s*120},250 {200+s*110},278 "
       f"C{200+s*95},255 {200+s*70},262 {200+s*60},290 C{200+s*50},262 {200+s*36},250 {200+s*22},248 Z")
    t='transform="translate(0,410) scale(1,-1)"' if up else ''
    return f'<path d="{d}" fill="{BONE}" {t}/>'
def bat(up=False):
    b=[wing(1,up),wing(-1,up)]
    b.append(f'<ellipse cx="200" cy="222" rx="30" ry="52" fill="{BONE}"/>')
    b.append(f'<circle cx="200" cy="168" r="28" fill="{BONE}"/>')
    b.append(f'<path d="M182,152 L170,110 L198,142 Z M218,152 L230,110 L202,142 Z" fill="{BONE}"/>')
    b.append(f'<circle cx="189" cy="165" r="5.5" fill="{RED}"/><circle cx="211" cy="165" r="5.5" fill="{RED}"/>')
    b.append(f'<path d="M190,183 L194,194 L198,183 M202,183 L206,194 L210,183" fill="none" stroke="{BLACK}" stroke-width="3"/>')
    b.append(f'<path d="M186,181 Q200,190 214,181" fill="none" stroke="{BLACK}" stroke-width="3"/>')
    # fur lines on body
    for y in (200,215,230,245): b.append(f'<path d="M{200-20+ (y-200)//4},{y} L{200+20-(y-200)//4},{y}" stroke="{BLACK}" stroke-width="2" opacity=".5"/>')
    return "".join(b)
def skull(cx=200, cy=200, k=1.0, col=BONE):
    g=f'<g transform="translate({cx},{cy}) scale({k}) translate(-200,-200)">'
    g+=f'<circle cx="200" cy="170" r="92" fill="{col}"/>'
    g+=f'<path d="M150,215 L150,282 Q150,296 164,296 L236,296 Q250,296 250,282 L250,215 Z" fill="{col}"/>'
    g+=f'<ellipse cx="166" cy="168" rx="27" ry="31" fill="{BLACK}"/><ellipse cx="234" cy="168" rx="27" ry="31" fill="{BLACK}"/>'
    g+=f'<path d="M200,196 L187,224 L213,224 Z" fill="{BLACK}"/>'
    for x in (170,185,200,215,230): g+=f'<path d="M{x},250 L{x},292" stroke="{BLACK}" stroke-width="4"/>'
    g+=f'<path d="M150,250 L250,250" stroke="{BLACK}" stroke-width="4"/>'
    g+=f'<path d="M170,95 L182,122 L172,140" fill="none" stroke="{BLACK}" stroke-width="3"/>'   # crack
    return g+'</g>'
SYM={}
def bass_clef(col=RED, dots=None):
    """The F clef: a head, a curl up and over, a long tail, and the two dots."""
    dots = dots or col
    return (f'<path d="M108,122 C125,85 165,68 205,68 C270,68 305,112 305,170 C305,262 220,330 98,374 L90,356 '
            f'C195,312 252,250 252,172 C252,124 232,96 200,96 C172,96 150,110 142,128 Z" fill="{col}"/>'
            f'<circle cx="128" cy="150" r="40" fill="{col}"/><circle cx="342" cy="125" r="20" fill="{dots}"/><circle cx="342" cy="215" r="20" fill="{dots}"/>')
def cn_tower(body=BONE, band=RED):
    """Toronto's CN Tower: antenna with its red light, the SkyPod, the main pod with its window band, the tapering shaft."""
    return (f'<polygon points="197,14 203,14 205,112 195,112" fill="{body}"/><circle cx="200" cy="12" r="6" fill="{RED}"/>'
            f'<ellipse cx="200" cy="118" rx="15" ry="7" fill="{body}"/><polygon points="194,118 206,118 205,152 195,152" fill="{body}"/>'
            f'<ellipse cx="200" cy="158" rx="34" ry="9" fill="{body}"/><rect x="150" y="160" width="100" height="24" rx="11" fill="{body}"/>'
            f'<rect x="156" y="167" width="88" height="8" rx="4" fill="{band}"/><polygon points="152,182 248,182 222,202 178,202" fill="{body}"/>'
            f'<polygon points="190,202 210,202 228,378 172,378" fill="{body}"/><line x1="200" y1="210" x2="200" y2="376" stroke="{BLACK}" stroke-width="3" opacity=".55"/>'
            f'<rect x="160" y="377" width="80" height="11" rx="3" fill="{body}"/>')
SYM["bat"]=bat()
SYM["bat_lift"]=bat(up=True)+f'<g transform="translate(140,-8) scale(0.3)">{bass_clef(BONE, RED)}</g>'   # a bat holding up a bass clef
SYM["bassclef"]=bass_clef(RED)
SYM["bassclef_bone"]=bass_clef(BONE, RED)
SYM["cntower"]=cn_tower(BONE, RED)
SYM["cntower_red"]=cn_tower(RED, BONE)
SYM["skull"]=skull()
def cup(x):
    return (f'<rect x="{x}" y="186" width="86" height="118" rx="30" fill="{RED}" stroke="{BONE}" stroke-width="8"/>'
            f'<rect x="{x + 14}" y="200" width="58" height="90" rx="20" fill="none" stroke="{BLACK}" stroke-width="4" opacity=".35"/>'
            + pentagram(x + 43, 245, 26, BONE, 4))
SYM["headphones"]=(f'<path d="M100,214 C96,66 304,66 300,214" fill="none" stroke="{BONE}" stroke-width="28" stroke-linecap="round"/>'
    f'<path d="M100,214 C96,66 304,66 300,214" fill="none" stroke="{BLACK}" stroke-width="8" stroke-linecap="round" opacity=".45"/>'
    f'<rect x="84" y="166" width="32" height="40" rx="8" fill="{BONE}"/><rect x="284" y="166" width="32" height="40" rx="8" fill="{BONE}"/>'
    + cup(56) + cup(258)
    + f'<path d="M99,304 C110,340 150,330 160,352" fill="none" stroke="{BONE}" stroke-width="6" stroke-linecap="round"/>'   # the cable, coiling into the skulls
    + skull(118,352,.4)+skull(200,372,.44)+skull(284,352,.4)+skull(158,394,.32)+skull(244,396,.32))   # DJ headphones resting on a pile of skulls
SYM["plate"]=(f'<circle cx="200" cy="200" r="150" fill="{BONE}"/><circle cx="200" cy="200" r="122" fill="none" stroke="{BLACK}" stroke-width="6"/>'
    f'<circle cx="200" cy="200" r="58" fill="{RED}" stroke="{BLACK}" stroke-width="6"/><circle cx="200" cy="200" r="26" fill="{BLACK}"/>'
    + "".join(f'<circle cx="{200+math.cos(a)*92:.1f}" cy="{200+math.sin(a)*92:.1f}" r="6" fill="{BLACK}"/>' for a in [i*math.tau/6 for i in range(6)]))
SYM["chain"]="".join(f'<ellipse cx="{70+i*65}" cy="200" rx="44" ry="26" fill="none" stroke="{BONE}" stroke-width="15" transform="rotate({90 if i%2 else 0} {70+i*65} 200)"/>' for i in range(5))
SYM["pentagram"]=pentagram(200,200,150,RED,11)
SYM["moon"]=f'<mask id="mm"><rect width="400" height="400" fill="white"/><circle cx="268" cy="200" r="122" fill="black"/></mask><circle cx="200" cy="200" r="140" fill="{RED}" mask="url(#mm)"/>'
SYM["sparkle"]=f'<path d="M200,40 Q200,200 360,200 Q200,200 200,360 Q200,200 40,200 Q200,200 200,40 Z" fill="{RED}"/>'
SYM["sparkle_bone"]=SYM["sparkle"].replace(RED,BONE)
SYM["sub"]=(f'<rect x="40" y="40" width="320" height="320" rx="22" fill="{DARK}" stroke="{BONE}" stroke-width="11"/>'
    f'<circle cx="200" cy="200" r="128" fill="{BLACK}" stroke="{BONE}" stroke-width="11"/>'
    f'<circle cx="200" cy="200" r="104" fill="none" stroke="{BONE}" stroke-width="6"/><circle cx="200" cy="200" r="82" fill="none" stroke="{BONE}" stroke-width="5"/><circle cx="200" cy="200" r="62" fill="none" stroke="{BONE}" stroke-width="4"/>'
    f'<circle cx="200" cy="200" r="40" fill="{RED}" stroke="{BONE}" stroke-width="6"/>'
    + "".join(f'<circle cx="{x}" cy="{y}" r="8" fill="{BONE}"/>' for x in (66,334) for y in (66,334))
    + "".join(f'<path d="M{200+s*150},{150+i*22} L{200+s*162},{150+i*22}" stroke="{BONE}" stroke-width="4" opacity=".7"/>' for s in (1,-1) for i in range(5)))
SYM["sub_stack"]=f'<g transform="translate(84,-14) scale(0.58)">{SYM["sub"]}</g><g transform="translate(84,186) scale(0.58)">{SYM["sub"]}</g>'
SYM["bat_sub"]=bat(up=True)+f'<g transform="translate(120,-14) scale(0.4)">{SYM["sub"]}</g>'

SYMDIR = tempfile.mkdtemp()
for k,v in SYM.items():
    open(os.path.join(SYMDIR,k+".svg"),"w").write(svg(v))
    subprocess.run(["node",RENDER,os.path.join(SYMDIR,k+".svg"),os.path.join(SYMDIR,k+".png"),str(S),str(S)],check=True)
print("symbols rendered")

# ---------------------------------------------------------------- scatter
def load(n):
    im=Image.open(os.path.join(SYMDIR,n+".png")).convert("RGBA"); return im.crop(im.getbbox())
IM={k:load(k) for k in SYM}
rac=Image.open(os.path.join(LOGOS,"raccoon.png")).convert("RGBA"); rac=rac.crop(rac.getbbox())
def tint(im,hexcol):
    r,g,b=tuple(int(hexcol[i:i+2],16) for i in (1,3,5)); out=Image.new("RGBA",im.size,(r,g,b,0)); out.putalpha(im.split()[3]); return out
IM["raccoon"]=tint(rac,BONE); IM["raccoon_red"]=tint(rac,RED)

def scatter(size, seed, scale=1.0):
    W,H=size; rng=random.Random(seed)
    out=Image.new("RGBA",(W,H),(12,12,13,255))
    placed=[]
    def fits(box, shrink):
        x0,y0,x1,y1=box; w,h=x1-x0,y1-y0
        b=(x0+w*shrink,y0+h*shrink,x1-w*shrink,y1-h*shrink)
        return all(b[2]<p[0] or b[0]>p[2] or b[3]<p[1] or b[1]>p[3] for p in placed), b
    def put(name, w, rot, shrink=0.08, tries=300, margin=0.25):
        im=IM[name]; h=int(w*im.height/im.width); im=im.resize((max(1,int(w)),max(1,h)),Image.LANCZOS).rotate(rot,expand=True,resample=Image.BICUBIC)
        for _ in range(tries):
            x=rng.uniform(-im.width*margin, W-im.width*(1-margin)); y=rng.uniform(-im.height*margin, H-im.height*(1-margin))
            ok,b=fits((x,y,x+im.width,y+im.height),shrink)
            if ok:
                placed.append(b); out.alpha_composite(im,(int(x),int(y))); return True
        return False
    area=W*H/(7050*2700)
    hero=["headphones","sub","raccoon","bat_lift","plate","sub_stack","bat_sub","raccoon","headphones","sub","raccoon_red","bat_lift","plate","raccoon","sub","headphones","bat_sub","sub_stack","raccoon","bat_lift","plate","raccoon_red"]
    mid=["bat","skull","cntower","chain","pentagram","bat","raccoon","sub","skull","chain","bat","bassclef","pentagram","bat","raccoon","skull","chain","bat","cntower_red","sub","bat","pentagram","skull","raccoon","chain","bat","bassclef_bone","bat","skull","raccoon_red"]
    small=["sparkle","moon","sparkle","pentagram","sparkle","moon","sparkle","bat","sparkle_bone","sparkle","moon","sparkle","pentagram","sparkle","skull","sparkle","moon","sparkle","sparkle_bone"]
    n_hero=round(len(hero)*area); n_mid=round(len(mid)*2*area); n_small=round(len(small)*9*area)
    sizes={"headphones":(560,660),"sub":(430,520),"sub_stack":(380,440),"raccoon":(520,680),"raccoon_red":(480,600),"bat_lift":(560,680),"plate":(380,440),"bat_sub":(520,600)}
    for i in range(n_hero):
        n=hero[i%len(hero)]; lo,hi=sizes[n]
        put(n, rng.uniform(lo,hi)*scale, rng.uniform(-22,22), shrink=0.1)
    msizes={"bat":(300,400),"skull":(230,300),"cntower":(130,165),"cntower_red":(120,150),"bassclef":(240,300),"bassclef_bone":(220,280),"chain":(380,520),"pentagram":(200,280),"raccoon":(260,360),"sub":(220,290),"raccoon_red":(240,320)}
    for i in range(n_mid):
        n=mid[i%len(mid)]; lo,hi=msizes[n]
        rot = rng.uniform(-70,70) if n=="chain" else rng.uniform(-9,9) if n.startswith("cntower") else rng.uniform(-30,30)   # towers stay nearly upright
        put(n, rng.uniform(lo,hi)*scale, rot, shrink=0.06)
    ssizes={"sparkle":(60,130),"sparkle_bone":(50,90),"moon":(110,170),"pentagram":(90,150),"bat":(120,180),"skull":(100,140)}
    for i in range(n_small):
        n=small[i%len(small)]; lo,hi=ssizes[n]
        put(n, rng.uniform(lo,hi)*scale, rng.uniform(-40,40), shrink=0.0, tries=120)
    return out

if __name__=="__main__":
    # a palette PNG is a quarter of the size and the print is flat colour anyway
    q=lambda im: im.convert("RGB").quantize(colors=64, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    q(scatter((7050,2700),7)).save(os.path.join(LOGOS,"bats-subs.png"),optimize=True); print("wrote bats-subs.png")
    q(scatter((3000,1050),11,scale=0.62)).save(os.path.join(LOGOS,"bats-subs-belt.png"),optimize=True); print("wrote bats-subs-belt.png")
    # men's swim trunks (Printful 571): one print file for the front and back panels, one for the pocket
    q(scatter((7650,4050),15,scale=1.1)).save(os.path.join(LOGOS,"bats-subs-trunks.png"),optimize=True); print("wrote bats-subs-trunks.png")
    q(scatter((600,1725),19,scale=0.55)).save(os.path.join(LOGOS,"bats-subs-pocket.png"),optimize=True); print("wrote bats-subs-pocket.png")
