// Run from repository root with node tests/match.cjs. Real Three.js, mock DOM and no GPU.
const vm=require('vm'), fs=require('fs'), assert=require('node:assert/strict');
class El {
 constructor(){this.dataset={}; this.style={};this.classList={toggle(){},add(){},remove(){}};this.events={};this.children=[];this.clientWidth=1280;this.clientHeight=700;}
 append(...o){this.children.push(...o)}
 prepend(...o){this.children.unshift(...o)}
 replaceChildren(...o){this.children=o}
 insertRow(){return new El()}
 insertCell(){return new El()}
 setAttribute(k,v){this[k]=v}
 addEventListener(k,f){(this.events[k]??=[]).push(f)}
 removeEventListener(){}
 fire(k,e={}){for(const f of this.events[k]||[])f(e)}
 getRootNode(){return this}
 showModal(){this.open=true;this.shown=(this.shown||0)+1}
 close(){this.open=false}
 focus(){}
 closest(){return null}
 querySelector(k){return this[k]??=new El()}
 querySelectorAll(){return Array.from({length:8},(_,layer)=>Object.assign(new El(),{dataset:{layer}}))}
 createElement(){return new El()}
 getContext(){return null}
}
function start(empire,gl){
 let now=0, frame;
 const doc=new El();doc['#intel']=Object.assign(new El(),{hidden:true});
 const ctx=vm.createContext(Object.assign(new El(),{console,URLSearchParams,document:doc,performance:{now:()=>now},cancelAnimationFrame:()=>{},requestAnimationFrame:f=>frame=f,location:{search:empire?'':'?classic'},matchMedia:()=>({matches:false}),devicePixelRatio:1, Image:El,setTimeout,clearTimeout}));
 ctx.window=ctx;
 for(const file of ['engine.js','position.js','court.js','coronation.js','app.js']){
 let src=fs.readFileSync(file,'utf8');
 if(file==='app.js'){
 if(gl)src=src.replace('const mapOnly=!renderer;','const mapOnly=false;').replace('if(mapOnly)renderer=', 'if(!renderer)renderer=');
 src=src.replace(/\}\)\(\);\s*$/,'window.api={pieces,occupancy,reveal,scoutButton,reserve,legalMoves,selectPiece,executeMove,rays,royalCourt,positionStatus,markLevel,court, get advice(){return advice},get turn(){return turn},get done(){return gameOver}};})();');
 }
 vm.runInContext(src,ctx,{filename:file});
 }
 const api=ctx.api;
 async function wait(p){
 let done=false,error;p.then(()=>done=true,e=>{done=true;error=e});
 for(let i=0;i<350&&!done;i++){now+=500;frame?.(now);await new Promise(r=>setImmediate(r));}
 if(error)throw error;assert.ok(done);
 }
 async function move(from,to){
 let a=api.occupancy.get(from); assert.ok(a,from);assert.equal(a.side,api.turn);
 const m=api.legalMoves(a).find(m=>Object.values(m.coord).join(',')===to);assert.ok(m,from+' to '+to);
 api.selectPiece(a);await wait(api.executeMove(m));assert.equal(api.occupancy.get(to),a);
 }
 return {doc,api,move,ctx,wait};
}
(async()=>{
 for(const empire of [false,true])for(const gl of [false,true]){
 let {doc,api:a,move,ctx,wait}=start(empire,gl);
 const press=()=>ctx.fire('keydown',{target:new El(),key:'h',preventDefault(){}});
 assert.equal(a.pieces.length,empire?256:32);
 assert.equal(doc['#lead'].textContent,'Material even');
 press();assert.equal(a.reserve.wait('white'),0);
 await move('4,1,0','4,3,0');await move('3,6,0','3,4,0');
 press();assert.ok(a.advice);assert.ok(a.rays.children.length>=2);
 assert.equal(a.reserve.wait('white'),3);
 press();press();assert.equal(a.reserve.wait('white'),3);
 await move('4,3,0','3,4,0');
 assert.equal(a.rays.children.length,0);assert.equal(doc['#lead'].textContent,'Ivory +1');
 assert.equal(a.reserve.wait('white'),2);assert.equal(a.reserve.wait('black'),0);
 assert.equal(a.occupancy.size,a.pieces.length-1);
 await move('0,6,0','0,5,0');await move('0,1,0','0,2,0');
 assert.equal(a.reserve.wait('white'),1);
 await move('1,6,0','1,5,0');await move('1,1,0','1,2,0');
 assert.equal(a.reserve.wait('white'),0);
 if(gl)for(const type of ['king','queen','rook','knight','bishop','pawn']){
 await wait(a.royalCourt.farewell(type,type,'A1',1,false));assert.equal(doc['#tableau'].hidden,true);
 }
 console.log('passed',empire?'Empire':'Classic',gl?'3D scene logic':'Map');
 }
 // Exercise every attacker and victim with real geometry and accelerated tweens.
 for(const type of ['king','queen','rook','knight','bishop','pawn']){
   const {api:a,wait,doc}=start(true,true);
   const actor=a.pieces.find(p=>p.type===type&&p.side==='white');
   const victim=a.pieces.find(p=>p.type===type&&p.side==='black');
   a.selectPiece(actor);
   // Inject a capture to exercise the presentation independent of board arrangement.
   await wait(a.executeMove({coord:{...victim.coord},capture:victim}));
   assert.equal(victim.alive,false);
   assert.equal(victim.group.parent,null);
   assert.equal(a.occupancy.size,255);
   assert.equal(doc['#tableau'].hidden,true);
   if(type==='king'){
     assert.equal(doc['#coronation'].shown,1);
     assert.equal(doc['#coronation'].open,false);
     assert.equal(doc['#coronation'].header.strong.textContent,'By my own hand');
     assert.equal(a.court('black').length,7);
     assert.equal(a.court('black').filter(p=>p.emperor).length,1);
     assert.equal(doc['#lead'].textContent,'Material even');
   }
 }
 // Replays in map mode can be interrupted without affecting the match.
 {
   const {api:a,doc}=start(true,false);
   const before=[...a.occupancy.entries()];
   const rite=doc['#coronation'];
   doc['#ivory-rite'].fire('click');
   assert.equal(rite.header.strong.textContent,'By the grace of Heaven');
   assert.equal(rite.open,true);
   rite.fire('keydown',{key:' ',preventDefault(){},stopPropagation(){}});
   assert.equal(rite.open,false);
   doc['#obsidian-rite'].fire('click');
   assert.equal(rite.shown,2);
   rite.button.fire('click');
   assert.equal(rite.open,false);
   assert.deepEqual([...a.occupancy.entries()],before);
   assert.equal(a.turn,'white');
 }
 // Genuine cross-level check from a rook. A last royal can never be taken.
 {
   const {api:a,doc}=start(false,false);
   const rook=a.pieces.find(p=>p.type==='rook'&&p.side==='black');
   const king=a.court('white')[0];
   a.occupancy.delete(Object.values(rook.coord).join(','));
   rook.coord={...king.coord,z:5};
   a.occupancy.set('4,0,5',rook);
   assert.equal(a.positionStatus('white').check,true);
   a.reveal();
   assert.equal(a.advice[0].check,true);
   assert.equal(a.advice[0].p,rook);
   assert.ok(!a.legalMoves(rook).some(m=>m.capture===king));
   assert.ok(doc['#squares'].children.some(b=>b.textContent==='♚'));
 }
 {
   const {move,api:a,doc}=start(false,false);
   await move('4,1,0','4,3,0');await move('0,6,0','0,5,0');
   await move('4,3,0','4,4,0');await move('3,6,0','3,4,0');
   await move('4,4,0','3,5,0');
   assert.equal(a.occupancy.has('3,4,0'),false);
   assert.equal(doc['#lead'].textContent,'Ivory +1');
 }
 {
   const {api:a,move,doc,ctx}=start(false,true);
   const oscillators=[];
   const param={setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
   ctx.AudioContext=class{
     currentTime=0;
     createGain(){return {gain:{...param},connect(v){return v}}}
     createOscillator(){
       return {frequency:param,connect(v){return v},start(t){oscillators.push(t)},stop(){}};
     }
   };
   ctx.fire('pointerdown');
   for(const kind of ['rook','pawn','queen','king','bishop','knight']){
     const n=oscillators.length;
     a.royalCourt.strike(kind);
     assert.ok(oscillators.length>n);
   }
   doc['#audio'].fire('click');
   const n=oscillators.length;
   a.royalCourt.strike('king');assert.equal(oscillators.length,n);
   doc['#theatre'].fire('click');
   await move('4,1,0','4,3,0');await move('3,6,0','3,4,0');
   await move('4,3,0','3,4,0');
   assert.equal(doc['#lead'].textContent,'Ivory +1');
   assert.equal(a.occupancy.size,31);
 }
 {
   const {api:a,doc,move}=start(false,true);
   // Queen to b2 on level 2 mates a royal in the corner.
   a.occupancy.clear();
   for(const p of a.pieces)p.alive=false;
   for(const [side,type,x,y,z] of [['black','king',0,0,0],['white','king',2,2,2],['white','queen',1,3,1]]){
     const piece=a.pieces.find(p=>p.type===type&&p.side===side);
     piece.coord={x,y,z};piece.alive=true;a.occupancy.set([x,y,z].join(','),piece);
   }
   await move('1,3,1','1,1,1');
   assert.ok(a.done);assert.match(doc['#turn-label'].textContent,/Checkmate/);
   assert.equal(doc['#tableau'].strong.textContent,'Checkmate');
 }
 console.log('passed quick play, audio scheduling, mute and checkmate');
 console.log('passed six duels, succession, cross-level check, en passant');
})().catch(e=>{console.error(e.stack.slice(-1000));process.exit(1)});
