import sys,subprocess,time,math,random,bisect
from pathlib import Path
from functools import lru_cache
from math import sin,cos,pi
import numpy as np
from PIL import Image,ImageFont,ImageDraw
D=Path(__file__).resolve().parent

import moderngl as gl
P='portrait' in sys.argv
W,H=(1080,1920) if P else (1920,1080)
src=D/'Check Mate Parrot'
output=D/('Check-Mate-Parrot-'+('Portrait' if P else 'Landscape')+'.mp4')
ctx=gl.create_standalone_context()
print(ctx.info['GL_RENDERER'],flush=True)
fb=ctx.simple_framebuffer((W,H));fb.use()
ctx.enable(gl.BLEND);ctx.blend_func=gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA
program=ctx.program(vertex_shader="""#version 330
in vec2 p;
uniform vec2 a,b,c,d;
out vec2 uv;
void main(){
uv=p;
gl_Position=vec4(mix(mix(a,b,p.x),mix(c,d,p.x),p.y)*2.-1.,0.,1.);
}""",fragment_shader="""#version 330
in vec2 uv;
uniform sampler2D tex;
uniform vec4 crop;
uniform float alpha,blink,shade,wipe,night,flash;
uniform int mode;
out vec4 col;
void main(){
if(mode==0){
vec2 v=crop.xy+uv*crop.zw;
float ink=0.;
if(blink>0.){
vec2 pt=v*vec2(1672,941);
float q=(pt.x-831.)/111.,h=max(0.,1.-q*q),y=pt.y;
float top=437.+5.*q-67.*h, bot=437.+5.*q+44.*h;
float line=mix(top,bot-10.*h,blink);
float base=bot-10.*h*blink;
if(y<line)pt.y-=(line-top)*smoothstep(top-68.,line-3.,y);
else if(y>base)pt.y+=10.*h*blink*(1.-smoothstep(base,bot+34.,y));
ink=(1.-smoothstep(3.,7.,abs(y-line)))*smoothstep(0.,.20,h)*blink;
v=pt/vec2(1672,941);
}
vec3 r=mix(texture(tex,v).rgb,vec3(.055,.032,.012),ink);
r*=1.-.44*dot(uv-.5,uv-.5);
r=mix(r,vec3(.011,.074,.105),night);
r=mix(r,vec3(.003,.04,.055),shade*smoothstep(.43,.92,uv.y));
col=vec4(r,alpha);
}else{
col=texture(tex,uv);
if(wipe>-.2){
float f=uv.x+.026*sin(uv.y*26.+uv.x*30.)-wipe;
col.a*=smoothstep(-.018,.012,f);
col.rgb+=vec3(.99,.88,.36)*(1.-smoothstep(.0,.068,abs(f)));
}
col.rgb+=flash;
col.a*=alpha;
}
}""")
vao=ctx.simple_vertex_array(program,ctx.buffer(np.array([0,0,1,0,0,1,1,1],dtype='f4').tobytes()),'p')
def tex(i):
 t=ctx.texture(i.size,len(i.getbands()),i.tobytes(),alignment=1)
 t.build_mipmaps();t.repeat_x=t.repeat_y=False
 return t
arts=[tex(Image.open(f).convert('RGB')) for f in [src.with_suffix('.png'),D/'Check Mate Parrot wink.png']]
def quad(o,points,alpha=1,wipe=-1,flash=0):
 if alpha<=0:return
 o.use()
 for k,(x,y) in zip('abcd',points):program[k].value=(x/W,y/H)
 program['alpha'].value=min(alpha,1);program['wipe'].value=wipe;program['flash'].value=flash
 vao.render(gl.TRIANGLE_STRIP)
def sprite(o,x,y,w,alpha=1,wipe=-1,flash=0,h=None):
 if h==None:h=abs(w)*o.height/o.width
 quad(o,[(x-w/2,y-h/2),(x+w/2,y-h/2),(x-w/2,y+h/2),(x+w/2,y+h/2)],alpha,wipe,flash)
def smooth(x):
 x=min(1,max(0,x));return x*x*(3-2*x)
def window(t,a,b,f=.4):return smooth((t-a)/f)*smooth((b-t)/f)
@lru_cache(None)
def label(s,size,color='#ffefd2',face='georgiaz',stroke=3):
 font=ImageFont.truetype('C:/Windows/Fonts/'+face+'.ttf',size)
 l,t,r,b=font.getbbox(s)
 im=Image.new('RGBA',(r-l+40,b-t+44));dr=ImageDraw.Draw(im)
 for off,fill in [(max(2,size//24),'#071a21'),(0,color)]:
  dr.text((20-l,20-t+off),s,font=font,fill=fill,stroke_width=stroke,stroke_fill='#061d24')
 return tex(im)
def write(s,y,size,opacity=1,maxw=.89,color='#fff0cc',face='georgiaz',wipe=-1,scale=1,stroke=3):
 o=label(s,size,color,face,stroke)
 sprite(o,W*.5,y*H,min(o.width,maxw*W)*scale,opacity,wipe)
def sparkle():
 y,x=np.mgrid[-64:64,-64:64]/64
 r=x*x+y*y
 z=np.exp(-r*8)*.45+np.exp(-r*60)+np.exp(-abs(x*y)*140)*(1-r)**3
 a=np.zeros((128,128,4),np.uint8);a[:,:,:3]=[255,236,152]
 a[:,:,3]=(255*np.clip(z,0,1)).astype('u1')
 return tex(Image.fromarray(a))
star=sparkle()
@lru_cache(None)
def bird(i,j):
 im=Image.new('RGBA',(248,208));d=ImageDraw.Draw(im)
 dark,mid,light=[('#044736','#19c875','#d5ff54'),('#073969','#00ced1','#9dfff3'),('#205927','#88d62d','#fff68a')][j]
 f=cos(i*pi/12)
 def wing(x,y,m,l):
  d.polygon([(117,99),(x-28,y),(x+18,y+13*f),(145,96)],m)
  for n in range(5):
   u=x-50+n*15;v=y+3*n*f
   d.polygon([(119+n*5,98),(u,v),(u+14,v+16*f),(137+n*4,98)],l if n%2==0 else m)
 wing(139,91-73*f,dark,mid)
 d.polygon([(141,87),(9,155),(104,126),(39,161),(151,111)],dark)
 d.polygon([(121,104),(1,151),(113,120)],light)
 d.ellipse((87,79,185,126),mid);d.ellipse((145,60,197,114),light)
 d.polygon([(192,75),(210,82),(202,99),(200,89),(190,88)],'#ff7333')
 d.ellipse((171,69,188,86),'#fffacf');d.ellipse((174,71,186,84),'#052539')
 d.ellipse((179,72,183,76),'white')
 d.arc((143,75,193,110),72,169,'#062d32',5)
 wing(99,101-94*f,dark,light)
 d.ellipse((99,84,151,108),mid)
 return tex(im)
def flock(t,x,y,width,count,span,sign,seed):
 for i in range(count):
  k=seed*24+i;u=(i+.5)/count
  age=t-u*span
  if not -.1<age<3.8:continue
  pos=x+width*(u-.5)
  def path(a):
   return pos+sign*W*(a*(.085+.045*sin(k))+.072*a*a)+55*(sin(a*4+k)-sin(k)),y-H*(a*.052+a*a*(.08+.039*cos(k)))+56*(cos(k+4*a)-cos(k))
  X,Y=path(age)
  if Y< -180 or X< -230 or X>W+230:continue
  for n in range(1,7):
   v,w=path(max(0,age-.067*n))
   sprite(star,v+10*sin(k+n),w+11*cos(k*n),12+26*sin(t*8+k+n)**2,.75-n*.08)
  s=smooth(age/.29)*(103+30*sin(k))*(1+.27*age)
  if s>0:sprite(bird(int(age*78+k)%24,k%3),X,Y,s*sign,1,-1,.42*max(0,sin(age*12+k))**5)
  sprite(star,X,Y,150*(1-smooth(age/.42))+43,.86)

def boardtex():
 im=Image.new('RGBA',(800,800));d=ImageDraw.Draw(im)
 for i in range(8):
  for j in range(8):
   d.rectangle((100*i,100*j,100*i+99,100*j+99),[(7,94,101,224),(250,212,126,205)][(i+j)%2],outline='#e9cd81',width=2)
 d.rectangle((1,1,798,798),outline='#ffeca7',width=9)
 return tex(im)
board=boardtex()
def chess(t,start,stop,op):
 ang=t*.42;unit=min(W*.71,H*.76)
 def pt(x,y,z):
  return W*.5+unit*(x*cos(ang)-y*sin(ang)),H*.46+unit*(.31*(x*sin(ang)+y*cos(ang))-z*.212)
 bridge=start==119
 for z in range(-1,2):
  quad(board,[pt(x,y,z) for y in [-.5,.5] for x in [-.5,.5]],op*.89)
  for n in range(3):
   a=(n*3+z+3)%8;b=(n*5+z+5)%8
   X,Y=pt((a-3.5)/8,(b-3.5)/8,z)
   o=label('♟♜♝♚♛♞'[(n+z+2)%6],135,['#38daa1','#fff1ce'][n%2],'seguisym',4)
   if not bridge:sprite(o,X,Y-unit*.049,unit*.138,op)
 if bridge or start==72:
  j=bisect.bisect_right([123.55,126.85],t) if bridge else 2
  f=smooth((t-([120.5,123.6,126.92][j] if bridge else 73.3))/2.4)
  x,y=pt(.65*(f-.5),0 if j==0 else .65*(f-.5),(-1+2*f if j==2 else 1))
  y-=unit*(.093+(.2*sin(pi*f) if j==2 else 0))
  sprite(label('♜♝♞'[j],270,'#ffecab','seguisym',7),x,y,.245*unit,op)
  sprite(star,x+unit*.035,y-unit*.08,101,op)
shots=[
(0,510,290,1.18),(13.5,520,240,1.75),(21.9,940,630,1.92),(28,600,355,1.78),(33.8,466,222,1.64),(36.7,608,390,2.1),(40.35,1250,335,1.44),(43.5,920,650,1.35),(53.6,474,247,1.9),(57,884,609,1.72),(60,585,401,1.74),(65.8,876,497,2.14),(69.85,589,196,2.1),(72,798,710,1.68),(77,608,372,2.06),(81,1010,570,1.62),(86.75,859,411,1.26,1),(93.55,1300,360,1.54),(96.7,960,638,1.68),(99.3,423,239,1.97),(106.7,188,690,2.15),(110,1057,194,1.75),(113.8,411,361,2),(119,951,502,1.23),(130.1,862,400,1.42,1),(137,976,640,1.35),(143,514,251,1.67),(150,212,677,1.83),(157,609,183,2.1),(160,198,735,2.09),(164,903,550,1.23),(177,1267,268,1.94),(183.7,201,712,2.14),(190.5,1105,560,1.56),(193.6,578,405,1.99),(196.8,483,220,1.99),(200,612,372,1.64),(204,558,303,1.15),(207.3,1145,187,1.69),(213.2,204,700,1.95),(216.8,479,219,1.77),(220.9,800,312,1.26,1),(226,487,281,1.63),(230,1277,300,1.65),(234,947,618,1.78),(237.6,600,201,2.13),(244,520,320,1.1),(247.4,501,191,2.1),(250,615,381,1.96),(253.3,770,417,1.08),(264.3,856,443,1,1),(270,)]
cues=[(float(a),b) for a,b in (s.split(' ',1) for s in (D/'parrot_cues.txt').read_text(encoding='utf8').splitlines() if s.strip())]+[(275,'-')]
def frame(t):
 i=bisect.bisect_right(shots,(t,9999))-1
 start,x,y,z,*eye=shots[i];dur=shots[i+1][0]-start
 u=(t-start)/dur
 m=(u+smooth(u))*.5
 z=1+(z-1)*(.78+.22*(m if i%2 else 1-m))
 if i==0:z=1+.18*m
 if P:z=1+(z-1)*.52
 if start==264.3:z=1+(.28 if P else 1.18)*smooth((t-start)/3.35)-.035*smooth((t-268.55)/.65)
 w=941*W/H/z;h=941/z
 X=min(1672-w,max(0,x-w*.5+(m-.5)*(45 if eye else 99)))
 Y=min(941-h,max(0,y-h*.45+(m-.5)*42))
 intro=window(t,.35,13.44,1)
 credits=window(t,253.25,264.95,.85)
 op=0
 for a,b in [(43.5,53.6),(72,77),(96.7,100),(119,130.1),(164,177),(234,237.6)]:
  if a<=t<b:op=window(t,a,b,.56);break
 j=bisect.bisect_right(cues,(t,'\uffff'))-1
 s=cues[j][1] if j>=0 else '-'
 program['mode'].value=0
 program['crop'].value=(X/1672,Y/941,w/1672,h/941)
 program['blink'].value=window(t,267.42,268.39,.24)
 program['night'].value=max(.92*credits,.89*op,1-smooth(t/.65))
 program['shade'].value=max(intro*.98,.87 if s!='-' else .24)
 sprite(arts[int(bool(eye))],W/2,H/2,W,h=H)
 program['mode'].value=1
 gems=[(421,91),(475,74),(389,138),(1378,327),(918,861),(755,578),(500,717),(130,781),(1126,152),(1186,83),(1161,488),(738,467),(1488,533),(820,496),(1601,568),(264,784),(949,380),(604,187)] if not eye else [(495,62),(739,26),(841,44),(620,207),(334,232),(807,174),(541,314),(1406,442)]
 for k,(gx,gy) in enumerate(gems):
  v=max(0,cos(2.6*t+k*2.35))**12
  if v>.01:sprite(star,(gx-X)*W/w,(gy-Y)*H/h,40+v*88,v*(1-max(op,credits)))
 if op or credits:
  for k in range(80):
   sprite(star,((.61803*k+.004*t)%1)*W,((k*.3221-.012*t)%1)*H,8+27*sin(k*33)**2,(op+credits)*(.47+.4*cos(2*t+k)))
 if op:chess(t,a,b,op)
 if intro:
  if P:
   write('Check Mate',.555,158,intro,.87)
   write('Parrot',.644,194,intro,.8,'#ffce57')
   write('A Chess Imperium /',.743,53,intro,.85,'#fff2c9','georgiab')
   write('32 Visualisations Production',.783,53,intro,.87,'#fff2c9','georgiab')
  else:
   write('Check Mate Parrot',.716,158,intro,.87,'#ffdb75')
   write('A Chess Imperium / 32 Visualisations Production',.858,48,intro,.86,'#fff2c9','georgiab')
 if s!='-':
  dt=t-cues[j][0];power=s.startswith('*')
  s=s.lstrip('*');lines=[s]
  if P and len(s)>19:
   q=min([k for k,c in enumerate(s) if c==' '],key=lambda k:abs(k-len(s)*.5))
   lines=[s[:q],s[q+1:]]
  for n,line in enumerate(lines):
   write(line,(.783 if P else .853)+(n-(len(lines)-1)/2)*.054+.013*(1-smooth(dt/.21)),(99 if power else 77) if P else (93 if power else 70),smooth(dt/.108)*smooth((cues[j+1][0]-t)/.095),.85,'#ffdc69' if power else '#fff3d4',scale=1+.043*sin(pi*min(1,dt/.38)),stroke=4)
 if 149<t<155 or 165<t<177 or 182<t<190 or 225<t<230:
  ts=next(q for q in [225,182,165,149] if t>q)
  flock(t-ts,W*.42,H*.64,W*.65,12,2.7,1,8)
 if 170<t<177:flock(t-170,W*.67,H*.71,W*.4,10,2.6,-1,9)
 if credits:
  for k,(role,name) in enumerate([('ARTISTIC DIRECTION','Andy J Myers'),('LYRICS','ChatGPT'),('MUSIC & VOCALS','Suno'),('VIDEO & ANIMATION','Codex')]):
   y=(.245+k*.162 if P else .178+k*.217)
   age=t-258.45-.83*k
   strength=credits*smooth((t-253.42-.2*k)/.55)
   title=label(name,107 if P else 97,'#fff2c8','georgiaz',2)
   width=min(W*.85,title.width)
   sprite(title,W/2,H*y,width,strength,age/1.26)
   write(' '.join(role),y-(.056 if P else .076),30 if P else 25,strength,.85,'#ffc554','arialbd',age/1.26,stroke=1)
   flock(age,W/2,H*y,width,int(width/59)+2,1.26,1 if k%2==0 else -1,k)
 if t>268.15:
  f=window(t,268.26,269.52,.46)
  sprite(star,(821-X)*W/w,(406-Y)*H/h,270*f+.1,f)
 return fb.read(components=4,alignment=1)

if 'test' in sys.argv:
 for t in (6,34.8,124.5,255,260,267.9,269):
  Image.frombytes('RGBA',(W,H),frame(t)).save(D/f'shot{P}{t}.png')
else:
 proc=subprocess.Popen(['ffmpeg','-nostdin','-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',f'{W}x{H}','-r','25','-i','pipe:0','-i',str(src.with_suffix('.wav')),'-map','0:v','-map','1:a','-c:v','h264_nvenc','-preset','p4','-rc','vbr','-cq','18','-b:v','8M','-maxrate','19M','-bufsize','30M','-pix_fmt','yuv420p','-c:a','aac','-b:a','288k','-movflags','+faststart',str(output)],stdin=subprocess.PIPE)
 then=time.time()
 for n in range(6749):
  proc.stdin.write(frame(n/25))
  if n%500==100:print(n,round(time.time()-then,2),flush=True)
 proc.stdin.close()
 sys.exit(proc.wait())
