"""Generate original Stage 10 particle sheets (R=opacity, G=emission, B=unused).
The rendering module embeds the equivalent formulas so the demo runs offline."""
import math
from pathlib import Path
from PIL import Image

N = 128
image = Image.new('RGBA', (N,N))
for y in range(N):
    for x in range(N):
        kind = (x >> 6) + 2 * (y >> 6)
        u, v = ((x & 63)+.5)/32-1, ((y & 63)+.5)/32-1
        r, d = math.hypot(u,v), math.atan2(v,u)
        if kind == 0:
            l,w = abs(v), .035+.19*max(0.,1-abs(u))
            a=math.exp(-(l/w)**1.5*3)*max(0.,1-abs(u))**.55
            c=math.exp(-(l/(w*.47))**2*1.8)*.94
        elif kind == 1:
            a=max(0.,1-r+math.sin(d*9)*.055+math.sin(d*17+r*8)*.036)**.92*max(0.,1-r*r)*(.74+.16*math.sin(u*12+v*18)+.10*math.sin(v*27-u*13))
            c=.05*(1-min(1,r))
        elif kind == 2:
            a=math.exp(-r*r*5.1)*max(0.,1-r)
            c=math.exp(-r*r*24)
        else:
            q=abs(u+.14*math.sin(v*5))
            a=math.exp(-q*q*8)*max(0.,1-abs(v))**1.23*(.46+.54*max(0.,1-r))
            c=math.exp(-q*q*36-(v+.22)**2*9)
        image.putpixel((x, N-1-y),(round(255*min(1,max(0,a))),round(255*min(1,max(0,c))),0,255))
path=Path(__file__).with_name('textures')
path.mkdir(exist_ok=True)
image.save(path/'Rift-Clash-Combat-Particle-Masks.png',optimize=True)
# Alpha-view sprite sheet for visual editing, avoids packed mask color confusion.
preview=Image.new('RGBA',image.size)
for y in range(N):
    for x in range(N):
        a,c,_,_=image.getpixel((x,y))
        shade=round(180+c/255*75)
        preview.putpixel((x,y),(shade,shade,shade,a))
preview.save(path/'Rift-Clash-Combat-Particles-Alpha.png',optimize=True)
