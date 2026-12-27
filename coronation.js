// The same clock drives the shadow theatre in the game and the film export.
(function(root) {
  const duration=7.5;
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
  const ramp=(t,a,b)=>smooth((t-a)/(b-a));
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const rites={
    black:{art:'obsidian',title:'By my own hand',line:'“I owe this crown to no man.”'},
    white:{art:'ivory',title:'By the grace of Heaven',line:'“Before the throne, I kneel.”'}
  };
  const path=(d,fill='none',stroke='#efc071',w=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
  const disk=(x,y,r,fill,stroke='none')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'"/>';
  const group=(tx,body)=>'<g transform="'+tx+'">'+body+'</g>';
  const gold='url(#gold)', ink='#0b0a15';
  function diadem(x,y){
    return group('translate('+x+' '+y+')',
      path('M-54 0 L-66 -56 Q-29 -11 -27 -67 Q-12 -37 0 -81 Q12 -37 27 -67 Q29 -11 66 -56 L54 0Z',gold,'#8e4a18',2)+
      path('M-54 -19H54V-4H-54Z','#5d1121')+
      repeat(7,i=>disk(i*15-45,-11,4,i===3?'#fb233b':'#fcdf88','#ffeec0'))+
      repeat(5,i=>disk([-66,-27,0,27,66][i],[-56,-67,-81,-67,-56][i],5,'#fff4c1'))+
      path('M0 -76V-105M-10 -96H10','none','#ffedb5',5));
  }
  function arm(x,y,handX,handY,sign,length,colour){
    const dx=handX-x,dy=handY-y,d=Math.hypot(dx,dy);
    const bend=Math.sqrt(Math.max(0,length*length-d*d/4))/Math.max(d,1);
    const elbow=[(x+handX)/2-sign*dy*bend,(y+handY)/2+sign*dx*bend];
    const shape='M'+x+' '+y+' L'+elbow.join(' ')+' '+handX+' '+handY;
    return '<g stroke-linejoin="round" stroke-linecap="round">'+path(shape,'none','#cb9958',37)+path(shape,'none',colour,33)+
      disk(...elbow,16,colour,'#c38d51')+disk(...elbow,5,gold)+disk(handX,handY,14,gold,'#ffecb7')+'</g>';
  }
  function pawn(i,t){
    const dir=i<5?1:-1,k=i<5?i:9-i;
    const kneel=ramp(t,2.85+k*.125,3.8+k*.125);
    return group('translate('+(640-dir*(270+k*84))+' '+(543+k*24)+') scale('+dir*(.76+k*.13)+' '+(.76+k*.13)+')',
      path('M-57 14L-43 -34L23 -42L60 14Z',ink)+
      group('translate(0 '+(43*kneel)+') rotate('+kneel*32+')',
        path('M-56 4Q-38 -99 -20 -121L19 -121L42 -24L35 2Z',ink)+
        disk(0,-153,38,ink,'#cd9952')+disk(0,-199,10,gold)+
        path('M-48 -146H46L35 -160H-37Z',gold)+path('M-24 -106L27 -106L28 -94L-26 -97Z',gold)));
  }
  function stage(holy,t){
    const jewel=holy?'#145489':'#871e21';
    const sun=holy?'#a0eaff':'#ffc568';
    return '<defs><linearGradient id="gold" x2="1" y2=".3"><stop stop-color="#ab6a24"/><stop offset=".32" stop-color="#ffce68"/><stop offset=".62" stop-color="#d69630"/><stop offset="1" stop-color="#ffeba4"/></linearGradient>'+
      '<radialGradient id="sky"><stop stop-color="#fff5c3"/><stop offset=".26" stop-color="'+sun+'"/><stop offset=".65" stop-color="'+jewel+'"/><stop offset="1" stop-color="#070914"/></radialGradient></defs>'+
      '<rect width="1280" height="720" fill="#060911"/>'+
      disk(640,296,611,'url(#sky)')+
      group('rotate('+((holy?-1:1)*t*2)+' 640 280)',repeat(48,i=>group('rotate('+i*7.5+' 640 280)',path('M640 178L625 -235L655 -235Z','#fff2c220','none'))))+
      repeat(5,i=>disk(640,280,[192,204,290,300,308][i],'none','#ffd286'))+
      repeat(24,i=>group('rotate('+i*15+' 640 280)',path('M640 76 Q590 25 640 -8 Q690 25 640 76Z','none','#ffe3a2',1.8)+disk(640,14,5,'#ffdf95')))+
      [1,-1].map(s=>group('translate(640 0) scale('+s+' 1)',
        path('M320 -10H650V615H320L306 538H348V85Z',ink)+
        repeat(3,i=>group('translate('+(350+113*i)+' 0)',path('M-12 0H82V405L35 466L-12 405Z',jewel)+
          path('M-3 0V395L35 448L73 395V0M-3 383H73','none','#ffda86',2)+
          group('translate(35 260) scale(.43)',diadem(0,0))+
          path('M-31 0V510M-24 0V510','none','#d6a467',2))))).join('')+
      repeat(6,i=>path('M'+(431-53*i)+' '+(525+30*i)+'h'+(418+106*i)+'v31H'+(431-53*i)+'Z',ink))+
      '<rect y="690" width="1280" height="30" fill="'+ink+'"/>';
  }
  function figure(holy,t){
    const bow=ramp(t,.34,1.96);
    const lift=ramp(t,.38,2.28), settle=ramp(t,2.36,3.28), release=ramp(t,3.42,4.35);
    const x=holy?760:640;
    const y=holy?203+122*bow:208;
    const cx=holy?590+170*ramp(t,.42,2.56):640;
    const cy=holy?266-60*lift+119*settle:300-140*lift+48*settle;
    const red=holy?'#0c2148':'#590d22',face=holy?'#ffdda0':'#281729';
    const mantle=path('M'+x+' '+(y+59)+' Q'+(x-103)+' '+(y+59)+' '+(x-117)+' '+(y+135)+' L'+(x-168)+' 526H'+(x+165)+'L'+(x+94)+' '+(y+122)+'Q'+(x+80)+' '+(y+60)+' '+x+' '+(y+59),red,'#f8cb79',3);
    const head=group('translate('+x+' '+y+') rotate('+(holy?-29*bow*(1-ramp(t,2.4,3.35)):0)+' 0 42)',
      path('M-47 6Q0 -30 47 6L43 62L0 100L-43 62Z',face,'#ffdf95',2)+
      path('M-51 -6Q0 -22 51 -6L49 38L29 12L0 6L-27 12L-48 38Z',ink)+
      path('M-42 47L-16 67L0 58L16 67L42 47L36 85L0 115L-36 85Z',ink)+
      path('M-33 33L-10 38M10 38L33 33M0 39L-4 52H4M-10 74H10','none',holy?'#ad7224':'#eec37a',3));
    const collar=group('translate('+x+' '+(y+90)+')',path('M-86 2Q0 90 86 2M-84 15Q0 104 84 15','none','#edc576',5)+disk(0,50,13,gold)+disk(0,50,7,'#ad1632'));
    if(!holy)return mantle+head+collar+diadem(cx,cy)+[-1,1].map(s=>arm(x+s*80,y+128,x+s*(56+58*release),cy-25+148*release,s,111,red)).join('');
    const robe='#e9cd93';
    return mantle+head+collar+
      path('M337 525L373 249Q404 193 501 218L608 525Z',robe,'#fff0bb',3)+
      path('M384 522L421 219H469L522 522Z','#14254d')+
      path('M456 280L470 418M408 335L514 325','none',gold,12)+
      path('M399 135L485 135L491 177L507 195L489 198L482 227L417 241Z','#d4a467')+
      path('M411 185Q462 230 492 197Q503 256 470 284L422 243Z','#fff7d4')+
      path('M391 150L375 97L429 15L491 88L488 150Z',gold)+
      path('M426 50L437 134M404 92L460 87','none','#933021',8)+
      arm(466,261,cx+52-release*194,cy-26+release*55,1,182,robe)+
      diadem(cx,cy)+arm(402,264,cx-52-release*110,cy-25+release*70,1,164,robe);
  }
  function frame(side,t) {
    const holy=side==='white',hit=ramp(t,3.18,3.28)*(1-ramp(t,3.3,4.2));
    return '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">'+
      stage(holy,t)+figure(holy,t)+repeat(10,i=>pawn(i,t))+
      repeat(85,i=>disk((i*521+Math.sin(t+i)*29+1280)%1280,(i*139+800-t*(12+i%21))%720,1+i%3*.55,'#ffdc90'))+
      '<rect width="1280" height="720" fill="#ffefae" opacity="'+hit*.26+'"/></svg>';
  }
  // Inharmonic metal resonances, played through the game's existing audio bus.
  function gong(side,tone){
    const base=side==='white'?139:83;
    for(const [ratio,decay,gain] of [[1,3.6,.18],[1.53,2.8,.091],[2.12,3,.057],[2.87,2.4,.069],[4.15,1.2,.053],[5.41,.7,.047],[8.65,.32,.034],[12.68,.22,.02]]){
      tone(base*ratio,decay,'sine',gain,0,base*ratio*.988);
      tone(base*ratio+2.2,decay*.88,'sine',gain*.42,0,base*ratio*.988+2.2);
    }
    tone(126,.48,'triangle',.24,0,32);
  }
  root.ImperialRites={duration,rites,frame,ramp,gong};
})(typeof window==='undefined'?module.exports:window);

// A modal keeps the board and promotion controls out of the tab order during the rite.
if(typeof window!=="undefined")window.createCoronation = function(tone) {
  const {duration,frame,ramp,rites,gong}=window.ImperialRites;
  const dialog=document.querySelector('#coronation');
  const stage=dialog.querySelector('.shadow-stage');
  const portrait=dialog.querySelector('img');
  const caption=dialog.querySelector('header');
  let stop=null;
  dialog.querySelector('button').addEventListener('click',()=>stop?.());
  dialog.addEventListener('cancel',e=>{ e.preventDefault(); stop?.(); });
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key===' '){e.preventDefault();stop?.();}
  });
  return function playRite(side,place){
    if(stop)return Promise.resolve();
    const rite=rites[side];
    portrait.src='./portraits/'+rite.art+'.webp';
    portrait.alt=side==='white'?'The Patriarch crowns the kneeling heir':'The heir raises the crown himself';
    caption.querySelector('small').textContent=(side==='white'?'Ivory':'Obsidian')+'   /   '+place;
    caption.querySelector('strong').textContent=rite.title;
    caption.querySelector('em').textContent=rite.line;
    caption.style.opacity=portrait.style.opacity=0;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    return new Promise(resolve=>{
      let start=null,last=-1,ring=false,request;
      function finish(){
        if(!stop)return;
        stop=null;
        if(request!==undefined)cancelAnimationFrame(request);
        dialog.close();
        stage.replaceChildren();
        resolve();
      }
      function tick(now){
        if(!stop)return;
        try{
          if(start===null)start=now;
          const time=(now-start)/1000;
          if(time>=duration)return finish();
          const index=Math.floor(time*24);
          if(time<4.9&&index!==last&&(!reduced||last<0)){
            // SVG contains only internally computed coordinates and fixed paths.
            stage.innerHTML=frame(side,reduced?4.4:index/24);
            last=index;
          }
          if(time>=3.28&&!ring){ring=true;gong(side,tone);}
          portrait.style.opacity=ramp(time,4.35,4.9);
          caption.style.opacity=ramp(time,4.65,5.1);
          dialog.querySelector('.proscenium').style.opacity=reduced?1:ramp(time,0,.32)*(1-ramp(time,7.12,duration));
          request=requestAnimationFrame(tick);
        }catch(error){console.warn('Court animation ended early',error);finish();}
      }
      stop=finish;
      try{
        dialog.showModal();
        tick(performance.now());
      }catch(error){console.warn('Court unavailable',error);finish();}
    });
  };
};
