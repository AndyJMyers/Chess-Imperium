(() => {
if (!window.ChessEngine) return startupError('Missing engine.js. Keep all game files together and reopen index.html.');
const { THREE, OrbitControls } = window.ChessEngine;

const viewport = document.querySelector('#viewport');
const loading = document.querySelector('#loading');
const statusTitle = document.querySelector('#status-title');
const statusCopy = document.querySelector('#status-copy');
const turnLabel = document.querySelector('#turn-label');
const turnCard = document.querySelector('#turn-card');
const lastAction = document.querySelector('#last-action');

const SIZE = 8;
const empire=window.location?.search==='?empire';
let solo=false,activeLevel=0;
const isolate=document.querySelector('#isolate');
const royals=document.querySelector('#royals');
const matchDialog=document.querySelector('#match-dialog');
const CELL = 1.05;
const LAYER_GAP = 1.35;
const pieceNames = { pawn: 'Pawn', rook: 'Rook', knight: 'Knight', bishop: 'Bishop', queen: 'Queen', king: 'King' };
const sideNames = { white: 'Ivory Legion', black: 'Obsidian Guard' };

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b100e, 0.018);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
const openingCamera=empire?new THREE.Vector3(-8,12,-20):new THREE.Vector3(-5,12,-13);
camera.position.copy(openingCamera);

const canvas = document.createElement('canvas');
const context = canvas.getContext('webgl2', { antialias:true, alpha:true });
let renderer;
if(context){
  try {renderer=new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true });}
  catch(error){console.warn(error)}
}
const mapOnly=!renderer;
if(mapOnly)renderer={domElement:canvas,shadowMap:{},setPixelRatio(){},setSize(){},render(){}};
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = !empire;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
viewport.prepend(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 7;
controls.maxDistance = 30;
controls.target.set(0, empire?5.3:3.2, 0);
controls.maxPolarAngle = Math.PI * 0.92;

scene.add(new THREE.HemisphereLight(0xdce9d9, 0x18251e, 1.7));
const keyLight = new THREE.DirectionalLight(0xffe6b6, 3.2);
keyLight.position.set(-7, 14, 9);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -12;
keyLight.shadow.camera.right = 12;
keyLight.shadow.camera.top = 15;
keyLight.shadow.camera.bottom = -8;
scene.add(keyLight);
const rimLight = new THREE.PointLight(0x4ad8aa, 45, 28, 2);
rimLight.position.set(7, 7, -7);
scene.add(rimLight);

const boardGroup = new THREE.Group();
const pieceGroup = new THREE.Group();
const effectGroup = new THREE.Group();
scene.add(boardGroup, pieceGroup, effectGroup);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const clock = new THREE.Clock();
const pickables = [];
const pieces = [];
const occupancy = new Map();
let highlights = [];
let selected = null;
let turn = 'white';
let interactionLocked = false;
let gameOver = false;
let pointerStart = null;
let audioContext = null;
const tweens = [];

const mats = {
  ivory: new THREE.MeshStandardMaterial({ color: 0xe9e3d3, roughness: .48, metalness: .08 }),
  ivoryDark: new THREE.MeshStandardMaterial({ color: 0xb9a98c, roughness: .55 }),
  obsidian: new THREE.MeshStandardMaterial({ color: 0x252a28, roughness: .34, metalness: .3 }),
  obsidianRed: new THREE.MeshStandardMaterial({ color: 0x8e3934, roughness: .48, metalness: .08 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xcda757, roughness: .33, metalness: .6 }),
  eye: new THREE.MeshBasicMaterial({ color: 0x67e6bd }),
  eyeRed: new THREE.MeshBasicMaterial({ color: 0xff6a5e }),
  wood: new THREE.MeshStandardMaterial({ color: 0x704b2f, roughness: .7 }),
};

function coordKey(c) { return `${c.x},${c.y},${c.z}`; }
function inBounds(c) { return c.x >= 0 && c.x < SIZE && c.y >= 0 && c.y < SIZE && c.z >= 0 && c.z < SIZE; }
function worldPos(c) { return new THREE.Vector3((c.x - 3.5) * CELL, c.z * LAYER_GAP + .09, (c.y - 3.5) * CELL); }
function describe(c) { return `${String.fromCharCode(65 + c.x)}${c.y + 1} · level ${c.z + 1}`; }

function mesh(geometry, material, y = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.y = y;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildBoard() {
  const light = new THREE.MeshStandardMaterial({ color: 0xb9b99b, transparent: true, opacity: .14, roughness: .8, depthWrite: false });
  const dark = new THREE.MeshStandardMaterial({ color: 0x254539, transparent: true, opacity: .18, roughness: .8, depthWrite: false });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x806f4e, transparent: true, opacity: .28 });
  const tileGeo = new THREE.BoxGeometry(CELL * .94, .035, CELL * .94);
  for (let z = 0; z < SIZE; z++) {
    const level = new THREE.Group();
    level.userData.layer = z;
    for (let x = 0; x < SIZE; x++) {
      for (let y = 0; y < SIZE; y++) {
        const tile = new THREE.Mesh(tileGeo, (x + y) % 2 ? dark : light);
        tile.position.copy(worldPos({ x, y, z }));
        tile.receiveShadow = true;
        level.add(tile);
      }
    }
    const frameGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-4.2, z * LAYER_GAP + .12, -4.2), new THREE.Vector3(4.2, z * LAYER_GAP + .12, -4.2),
      new THREE.Vector3(4.2, z * LAYER_GAP + .12, 4.2), new THREE.Vector3(-4.2, z * LAYER_GAP + .12, 4.2),
      new THREE.Vector3(-4.2, z * LAYER_GAP + .12, -4.2),
    ]);
    level.add(new THREE.Line(frameGeo, edgeMat));
    boardGroup.add(level);
  }
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x8c784d, metalness: .55, roughness: .4, transparent: true, opacity: .5 });
  [[-4.2,-4.2],[4.2,-4.2],[4.2,4.2],[-4.2,4.2]].forEach(([x,z]) => {
    const p = mesh(new THREE.CylinderGeometry(.035,.035,9.55,8), pillarMat);
    p.position.set(x, 4.85, z);
    boardGroup.add(p);
  });
}

function createPieceModel(type, side) {
  const g = new THREE.Group();
  const main = side === 'white' ? mats.ivory : mats.obsidian;
  const accent = side === 'white' ? mats.ivoryDark : mats.obsidianRed;
  const eye = side === 'white' ? mats.eye : mats.eyeRed;
  g.add(mesh(new THREE.CylinderGeometry(.27, .33, .13, 16), main, .07));
  const body = mesh(new THREE.CapsuleGeometry(.18, .24, 5, 10), main, .34);
  body.scale.set(1, 1, .9);
  g.add(body);
  const head = mesh(new THREE.SphereGeometry(.19, 16, 10), main, .69);
  head.scale.y = .9;
  g.add(head);
  const eyeGeo = new THREE.SphereGeometry(.027, 8, 6);
  [-.07,.07].forEach(x => {
    const e = mesh(eyeGeo, eye);
    e.position.set(x, .71, .17);
    g.add(e);
  });

  if (type === 'pawn') {
    g.add(mesh(new THREE.SphereGeometry(.13, 14, 8), accent, .91));
    const spear = mesh(new THREE.CylinderGeometry(.018,.018,.58,8), mats.gold, .5);
    spear.position.x = .27; spear.rotation.z = -.1; g.add(spear);
  }
  if (type === 'rook') {
    const tower = mesh(new THREE.CylinderGeometry(.22,.25,.28,8), accent, .85); g.add(tower);
    for (let i=0;i<4;i++) { const b=mesh(new THREE.BoxGeometry(.12,.12,.12),accent,.99); b.position.x=Math.cos(i*Math.PI/2)*.16; b.position.z=Math.sin(i*Math.PI/2)*.16; g.add(b); }
  }
  if (type === 'knight') {
    const snout = mesh(new THREE.BoxGeometry(.18,.15,.3), accent, .81); snout.position.z=.14; snout.rotation.x=-.25; g.add(snout);
    [-.1,.1].forEach(x => { const ear=mesh(new THREE.ConeGeometry(.055,.2,6),main,.95); ear.position.x=x; ear.rotation.x=-.2; g.add(ear); });
  }
  if (type === 'bishop') {
    const mitre = mesh(new THREE.ConeGeometry(.25,.5,4), accent, .99); mitre.rotation.y=Math.PI/4; mitre.userData.mitre=true; g.add(mitre);
    const band = mesh(new THREE.TorusGeometry(.2,.025,6,16), mats.gold, .81); band.rotation.x=Math.PI/2; g.add(band);
  }
  if (type === 'queen') {
    const crown = mesh(new THREE.CylinderGeometry(.2,.24,.14,10), accent, .87); g.add(crown);
    for(let i=0;i<5;i++){ const tip=mesh(new THREE.ConeGeometry(.055,.22,6),mats.gold,1.04); tip.position.x=Math.cos(i*Math.PI*2/5)*.16; tip.position.z=Math.sin(i*Math.PI*2/5)*.16; g.add(tip); }
  }
  if (type === 'king') {
    const crown = mesh(new THREE.CylinderGeometry(.2,.24,.16,8), accent, .86); g.add(crown);
    const crossV=mesh(new THREE.BoxGeometry(.055,.34,.055),mats.gold,1.12); const crossH=mesh(new THREE.BoxGeometry(.24,.055,.055),mats.gold,1.14); g.add(crossV,crossH);
  }
  return g;
}

function addPiece(type, side, coord) {
  const model = createPieceModel(type, side);
  model.position.copy(worldPos(coord));
  model.rotation.y = side === 'white' ? 0 : Math.PI;
  pieceGroup.add(model);
  const p = { type, side, coord: { ...coord }, group: model, alive: true, phase: Math.random() * Math.PI * 2 };
  model.traverse(o => { if (o.isMesh) { o.userData.piece = p; pickables.push(o); } });
  pieces.push(p); occupancy.set(coordKey(coord), p);
  return p;
}

function setupPieces() {
  const order = ['rook','knight','bishop','queen','king','bishop','knight','rook'];
  for(let z=0;z<(empire?SIZE:1);z++) for (let x=0;x<SIZE;x++) {
    addPiece(order[x], 'white', { x, y: 0, z });
    addPiece('pawn', 'white', { x, y: 1, z });
    addPiece('pawn', 'black', { x, y: 6, z });
    addPiece(order[x], 'black', { x, y: 7, z });
  }
  if(empire){
    isolate.hidden=royals.hidden=false;
    for(const side of ['white','black']) crown(court(side)[0]);
    report();
    statusCopy.textContent='Select an ivory piece. Use Solo to see one level at a time.';
  }
}
function court(side){
  return pieces.filter(p=>p.alive&&p.side===side&&p.type==='king')
    .sort((a,b)=>a.coord.z-b.coord.z||a.coord.x-b.coord.x||a.coord.y-b.coord.y);
}
function title(p){
  return empire&&p.type==='king'?(p.emperor?'Emperor':'Vassal king'):pieceNames[p.type];
}
function crown(p){
  p.emperor=true;
  const gold=new THREE.MeshBasicMaterial({color:0xffcf48});
  for(const [height,radius] of [[.17,.35],[1.02,.29]]){
    const halo=mesh(new THREE.TorusGeometry(radius,.038,8,32),gold,height);
    halo.rotation.x=Math.PI/2;
    halo.userData.piece=p;
    p.group.add(halo);
    pickables.push(halo);
  }
}
function report(){
  if(!empire)return;
  royals.textContent=['white','black'].map(side=>{
    const living=court(side), ruler=living.find(p=>p.emperor);
    return (side==='white'?'Ivory':'Obsidian')+' '+living.length+'/8 · '+(ruler?'Emperor '+describe(ruler.coord):'Fallen');
  }).join('\n');
}

function uniqueDirs(filter) {
  const dirs=[];
  for(let x=-1;x<=1;x++) for(let y=-1;y<=1;y++) for(let z=-1;z<=1;z++) {
    if(x===0&&y===0&&z===0) continue;
    if(filter(x,y,z)) dirs.push({x,y,z});
  }
  return dirs;
}
const rookDirs = uniqueDirs((x,y,z) => Math.abs(x)+Math.abs(y)+Math.abs(z)===1);
const bishopDirs = uniqueDirs((x,y,z) => [x,y,z].filter(Boolean).length>=2 && new Set([x,y,z].filter(Boolean).map(Math.abs)).size===1);
const kingDirs = uniqueDirs(() => true);

function slideMoves(piece, dirs) {
  const moves=[];
  for (const d of dirs) {
    for(let n=1;n<SIZE;n++) {
      const c={x:piece.coord.x+d.x*n,y:piece.coord.y+d.y*n,z:piece.coord.z+d.z*n};
      if(!inBounds(c)) break;
      const target=occupancy.get(coordKey(c));
      if(target){ if(target.side!==piece.side) moves.push({coord:c,capture:target}); break; }
      moves.push({coord:c,capture:null});
    }
  }
  return moves;
}

function legalMoves(piece) {
  if (piece.type==='rook') return slideMoves(piece,rookDirs);
  if (piece.type==='bishop') return slideMoves(piece,bishopDirs);
  if (piece.type==='queen') return slideMoves(piece,[...rookDirs,...bishopDirs]);
  let candidates=[];
  if(piece.type==='king') candidates=kingDirs.map(d=>({x:piece.coord.x+d.x,y:piece.coord.y+d.y,z:piece.coord.z+d.z}));
  if(piece.type==='knight') {
    for(let x=-2;x<=2;x++) for(let y=-2;y<=2;y++) for(let z=-2;z<=2;z++) {
      if([Math.abs(x),Math.abs(y),Math.abs(z)].sort().join('')==='012') candidates.push({x:piece.coord.x+x,y:piece.coord.y+y,z:piece.coord.z+z});
    }
  }
  if(piece.type==='pawn') {
    const f=piece.side==='white'?1:-1;
    const one={x:piece.coord.x,y:piece.coord.y+f,z:piece.coord.z};
    const start=piece.side==='white'?1:6;
    if(inBounds(one)&&!occupancy.has(coordKey(one))) {
      candidates.push(one);
      const two={x:piece.coord.x,y:piece.coord.y+f*2,z:piece.coord.z};
      if(piece.coord.y===start&&!occupancy.has(coordKey(two))) candidates.push(two);
    }
    const attacks=[];
    for(let dx=-1;dx<=1;dx++) for(let dz=-1;dz<=1;dz++) {
      if(dx===0&&dz===0) continue;
      const c={x:piece.coord.x+dx,y:piece.coord.y+f,z:piece.coord.z+dz};
      const target=inBounds(c)&&occupancy.get(coordKey(c));
      if(target&&target.side!==piece.side) attacks.push({coord:c,capture:target});
    }
    return [...candidates.map(coord=>({coord,capture:null})),...attacks];
  }
  return candidates.filter(inBounds).flatMap(coord=>{
    const target=occupancy.get(coordKey(coord));
    return target?.side===piece.side?[]:[{coord,capture:target||null}];
  });
}

function clearHighlights() {
  highlights.forEach(h=>{ effectGroup.remove(h.mesh); const i=pickables.indexOf(h.mesh); if(i>=0) pickables.splice(i,1); h.mesh.geometry.dispose(); h.mesh.material.dispose(); });
  highlights=[];
  if(selected) selected.group.scale.setScalar(1);
  selected=null;
  drawMap();
}

function selectPiece(piece) {
  clearHighlights();
  selected=piece;
  cursor={...piece.coord};
  markLevel(cursor.z);
  marker.visible=false;
  confirmButton.textContent='Move';
  info.textContent='Use ‹ › or [ ] to browse moves';
  piece.group.scale.setScalar(1.11);
  const moves=legalMoves(piece);
  for(const move of moves) {
    const color=move.capture?0xd85b51:0x61d9aa;
    const mat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.8,depthTest:false});
    const ring=new THREE.Mesh(new THREE.RingGeometry(.22,.34,32),mat);
    mat.side=THREE.DoubleSide;
    ring.raycast=function(ray,hits){
      const point=ray.ray.intersectSphere(new THREE.Sphere(this.position,.37),new THREE.Vector3());
      if(point) hits.push({object:this,point,distance:ray.ray.origin.distanceTo(point)});
    };
    ring.rotation.x=Math.PI/2;
    ring.position.copy(worldPos(move.coord)); ring.position.y+=.08;
    ring.renderOrder=10;
    ring.userData.move=move;
    effectGroup.add(ring); pickables.push(ring); highlights.push({mesh:ring,move});
  }
  filterLevel();
  statusTitle.textContent=sideNames[piece.side]+' '+title(piece);
  statusCopy.textContent=`${moves.length} legal ${moves.length===1?'destination':'destinations'} from ${describe(piece.coord)}.`;
  lastAction.textContent=title(piece)+' on '+describe(piece.coord)+(moves.length?' · Choose a highlighted square':' · No moves available. Pick another piece.');
  drawMap();
  tone(480,.04,'sine',.04);
}

function tween(duration, update, ease=t=>1-Math.pow(1-t,3)) {
  if(mapOnly){update(1);return Promise.resolve()}
  return new Promise(resolve=>tweens.push({start:performance.now(),duration,update,ease,resolve}));
}
async function animatePosition(object,to,duration=700,arc=.45) {
  const from=object.position.clone();
  await tween(duration,t=>{ object.position.lerpVectors(from,to,t); object.position.y+=Math.sin(t*Math.PI)*arc; });
  object.position.copy(to);
}

async function attackAnimation(piece,target) {
  const baseRot=piece.group.rotation.clone();
  const baseScale=piece.group.scale.clone();
  if(piece.type==='bishop') {
    await tween(270,t=>{piece.group.rotation.x=-Math.sin(t*Math.PI)*.52; piece.group.position.y+=Math.sin(t*Math.PI)*.002;},t=>t);
    tone(140,.12,'square',.07);
  } else if(piece.type==='knight') {
    await tween(300,t=>{piece.group.position.y+=Math.sin(t*Math.PI)*.018;piece.group.rotation.z=Math.sin(t*Math.PI)*.25;},t=>t);
    tone(90,.15,'sawtooth',.06);
  } else if(piece.type==='rook') {
    await tween(220,t=>{piece.group.scale.set(baseScale.x*(1+Math.sin(t*Math.PI)*.18),baseScale.y*(1-Math.sin(t*Math.PI)*.08),baseScale.z);},t=>t);
    tone(110,.12,'square',.06);
  } else {
    await tween(260,t=>{piece.group.rotation.z=Math.sin(t*Math.PI)*-.5;},t=>t);
    tone(piece.type==='queen'?260:180,.12,'triangle',.06);
  }
  piece.group.rotation.copy(baseRot); piece.group.scale.copy(baseScale);
  await tween(430,t=>{ target.group.rotation.z=t*Math.PI*.48; target.group.position.y-=t*.15; },t=>t*t);
}

function createMarshalParade(side) {
  const parade=new THREE.Group();
  const stretcher=mesh(new THREE.BoxGeometry(1.25,.06,.42),mats.wood,.34); parade.add(stretcher);
  [-.74,.74].forEach(x=>{
    const marshal=new THREE.Group();
    marshal.position.x=x;
    marshal.add(mesh(new THREE.CylinderGeometry(.11,.14,.42,8),side==='white'?mats.ivoryDark:mats.obsidianRed,.28));
    marshal.add(mesh(new THREE.SphereGeometry(.12,10,8),side==='white'?mats.ivory:mats.obsidian,.56));
    const hat=mesh(new THREE.CylinderGeometry(.12,.15,.08,8),mats.gold,.69); marshal.add(hat);
    parade.add(marshal);
  });
  return parade;
}

async function removeByMarshals(victim) {
  const destination=worldPos(victim.coord);
  const parade=createMarshalParade(victim.side);
  parade.position.copy(destination).add(new THREE.Vector3(-6,0,0));
  effectGroup.add(parade);
  await tween(650,t=>{parade.position.x=destination.x-6+6*t; parade.position.y=destination.y+Math.abs(Math.sin(t*Math.PI*4))*.06;},t=>t);
  pieceGroup.remove(victim.group);
  victim.group.position.set(0,.35,0); victim.group.rotation.set(Math.PI/2,0,0); victim.group.scale.setScalar(.78);
  parade.add(victim.group);
  await tween(850,t=>{parade.position.x=destination.x+7*t; parade.position.y=destination.y+Math.abs(Math.sin(t*Math.PI*5))*.06;},t=>t*t);
  effectGroup.remove(parade);
  victim.alive=false;
}

async function executeMove(move) {
  if(!selected||interactionLocked) return;
  interactionLocked=true; controls.enabled=false;
  const actor=selected;
  markLevel(move.coord.z);
  actor.group.visible=true;
  marker.visible=false;
  info.textContent='Moving…';
  confirmButton.textContent='Select';
  const from={...actor.coord};
  clearHighlights();
  const targetPos=worldPos(move.coord);
  occupancy.delete(coordKey(from));
  if(move.capture) {
    const approach=targetPos.clone().lerp(actor.group.position,.28);
    await animatePosition(actor.group,approach,560,.3);
    await attackAnimation(actor,move.capture);
    occupancy.delete(coordKey(move.capture.coord));
    tone(65,.3,'sine',.08);
    const removal=removeByMarshals(move.capture);
    await animatePosition(actor.group,targetPos,380,.16);
    await removal;
  } else {
    await animatePosition(actor.group,targetPos,720,actor.type==='knight'?.9:.38);
  }
  actor.coord={...move.coord}; occupancy.set(coordKey(actor.coord),actor);
  drawMap();
  lastAction.textContent=sideNames[actor.side]+' '+title(actor)+' · '+describe(from)+' → '+describe(actor.coord)+(move.capture?' · '+title(move.capture)+' captured':'');
  const fallen=move.capture?.type==='king'?move.capture:null;
  const survivors=fallen?court(fallen.side):[];
  let succession='';
  if(fallen?.emperor && survivors.length){
    crown(survivors[0]);
    succession='New emperor at '+describe(survivors[0].coord);
    lastAction.textContent+=' · '+succession;
  }
  report();
  if(fallen && !survivors.length) {
    gameOver=true;
    statusTitle.textContent=`${sideNames[actor.side]} triumphs`;
    statusCopy.textContent='The enemy sovereign has fallen. Reset the match to play again.';
    turnLabel.textContent='Match concluded';
    fanfare();
  } else {
    turn=turn==='white'?'black':'white';
    updateTurnUI();
    statusTitle.textContent=succession || sideNames[turn]+' to move';
    statusCopy.textContent='Choose a piece, then select one of its illuminated destinations.';
  }
  controls.enabled=true; interactionLocked=false;
  drawMap();
  cursor={...actor.coord};
  info.textContent=gameOver?'Match concluded':'Use ‹ › or [ ] to browse pieces';
}

function updateTurnUI(){
  turnLabel.textContent=sideNames[turn];
  turnCard.classList.toggle('obsidian',turn==='black');
}

function tone(freq,duration,type='sine',volume=.03){
  try{
    audioContext ||= new (window.AudioContext||window.webkitAudioContext)();
    const osc=audioContext.createOscillator(),gain=audioContext.createGain();
    osc.type=type; osc.frequency.value=freq; gain.gain.setValueAtTime(volume,audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+duration);
    osc.connect(gain).connect(audioContext.destination); osc.start(); osc.stop(audioContext.currentTime+duration);
  }catch{}
}
function fanfare(){ [0,140,280,430].forEach((d,i)=>setTimeout(()=>tone([262,330,392,523][i],.35,'triangle',.05),d)); }

function pointerCoords(event){
  const r=renderer.domElement.getBoundingClientRect();
  pointer.set(((event.clientX-r.left)/r.width)*2-1,-((event.clientY-r.top)/r.height)*2+1);
}
function onPick(event){
  if(interactionLocked||gameOver) return;
  pointerCoords(event); raycaster.setFromCamera(pointer,camera);
  const hits=raycaster.intersectObjects(pickables,false);
  const hit=hits.find(h=>h.object.visible && h.object.userData.piece?.alive!==false && h.object.userData.piece?.group.visible!==false);
  if(!hit) {
    const near=pieces.filter(p=>p.alive&&p.group.visible&&p.side===turn).map(p=>{
      const v=p.group.position.clone();v.y+=.49;v.project(camera);
      return {p,d:v.z>1||v.z< -1?Infinity:Math.hypot((v.x-pointer.x)*viewport.clientWidth/2,(v.y-pointer.y)*viewport.clientHeight/2)};
    }).sort((a,b)=>a.d-b.d)[0];
    if(!selected&&near?.d<16)return selectPiece(near.p);
    return hint();
  }
  if(hit.object.userData.move){ executeMove(hit.object.userData.move); return; }
  const piece=hit.object.userData.piece;
  const capture=highlights.find(h=>h.move.capture===piece);
  if(capture) return executeMove(capture.move);
  if(piece?.alive&&piece.side===turn) selectPiece(piece);
  else hint();
}

function hint(){
  const message=selected?'Choose a highlighted destination or another friendly piece.':'Choose an '+(turn==='white'?'ivory':'obsidian')+' piece. Tap Map for an overhead view.';
  lastAction.textContent=message;
  info.textContent=selected?'Choose a highlighted square':sideNames[turn]+' to move';
}

canvas.tabIndex=0;
canvas.setAttribute('aria-label','Chess board. Use brackets to browse and Enter to select.');
renderer.domElement.addEventListener('pointerdown',e=>{ canvas.focus({preventScroll:true}); pointerStart=e.isPrimary?{x:e.clientX,y:e.clientY}:null; });
canvas.addEventListener('pointercancel',()=>pointerStart=null);
renderer.domElement.addEventListener('pointerup',e=>{
  if(!pointerStart) return;
  const moved=Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y);
  pointerStart=null;
  if(e.button===0&&moved<5) onPick(e);
});
const info=document.querySelector('#cursor-info'), confirmButton=document.querySelector('#confirm');
const marker=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(.92,.12,.92)),
  new THREE.LineBasicMaterial({color:0xffdc77,depthTest:false,transparent:true}));
marker.renderOrder=20;
marker.visible=false;
effectGroup.add(marker);
let cursor={x:0,y:0,z:0};
const layers=[...document.querySelectorAll('.layer-button')];
const mapPanel=document.querySelector('#map'),flat=document.querySelector('#flat');
mapPanel.hidden=!mapOnly;
flat.hidden=mapOnly;
function toggleMap(){
  if(mapOnly||interactionLocked)return;
  mapPanel.hidden=!mapPanel.hidden;
  flat.setAttribute('aria-pressed',String(!mapPanel.hidden));
  flat.textContent=mapPanel.hidden?'Map':'3D';
  drawMap();
}
function drawMap(){
  layers.forEach(b=>b.classList.toggle('reachable',highlights.some(h=>h.move.coord.z===Number(b.dataset.layer))));
  if(mapPanel.hidden)return;
  const grid=document.querySelector('#squares');
  document.querySelector('#map-title').textContent='Level '+(activeLevel+1)+' · '+(gameOver?'Match over':sideNames[turn]+(selected?' · '+title(selected):' to move'));
  const symbols={pawn:'♟',knight:'♞',bishop:'♝',rook:'♜',queen:'♛',king:'♚'};
  grid.replaceChildren();
  for(let y=7;y>=0;y--)for(let x=0;x<8;x++){
    const c={x,y,z:activeLevel},key=coordKey(c),p=occupancy.get(key);
    const move=highlights.find(h=>coordKey(h.move.coord)===key)?.move;
    const b=document.createElement('button');
    b.className=[(x+y)%2?'':'dark',p?.side,p?.emperor?'ruler':'',p&&p===selected?'chosen':'',move?'available':'',move?.capture?'enemy':''].filter(Boolean).join(' ');
    b.textContent=p?symbols[p.type]:move?'•':'';
    b.title=describe(c)+(p?' · '+sideNames[p.side]+' '+title(p):'');
    b.setAttribute('aria-label',b.title);
    bind(b,()=>{
      if(gameOver||interactionLocked)return;
      if(move)return executeMove(move);
      if(p?.side===turn)return selectPiece(p);
      hint();
    });
    grid.append(b);
  }
}
bind(flat,toggleMap);
function markLevel(z){
  activeLevel=z;
  layers.forEach(b=>b.classList.toggle('active',Number(b.dataset.layer)===z));
  filterLevel();
  drawMap();
}
function filterLevel(){
  if(!empire)return;
  for(const p of pieces) p.group.visible=!solo||p.coord.z===activeLevel;
  for(const g of boardGroup.children)g.visible=!solo||g.userData.layer===activeLevel;
  for(const h of highlights)h.mesh.visible=!solo||h.move.coord.z===activeLevel;
}
function showCursor(c){
  cursor={...c};
  marker.visible=true;
  marker.position.copy(worldPos(c));
  marker.position.y+=.11;
  const p=occupancy.get(coordKey(c));
  const move=highlights.find(h=>coordKey(h.move.coord)===coordKey(c));
  const label=p?(move?'Capture ':p.side==='white'?'Ivory ':'Obsidian ')+title(p):move?'Move':selected?'Unavailable':'Empty';
  info.textContent=describe(c)+' · '+label;
  markLevel(c.z);
  const ndc=marker.position.clone().project(camera);
  if(Math.abs(ndc.x)>.78 || Math.abs(ndc.y)>.68 || Math.abs(ndc.z)>1)
    translate(marker.position.clone().sub(controls.target));
}
function browse(step){
  if(interactionLocked||gameOver) return;
  const options=selected?highlights.map(h=>h.move.coord):pieces.filter(p=>p.alive&&p.side===turn).map(p=>p.coord);
  if(!options.length){info.textContent='No moves · Esc to cancel';return}
  const i=marker.visible?options.findIndex(c=>coordKey(c)===coordKey(cursor)):-1;
  showCursor(options[i<0?(step>0?0:options.length-1):(i+step+options.length)%options.length]);
}
function choose(){
  if(interactionLocked||gameOver) return;
  if(!marker.visible){
    browse(1);
    if(selected||!marker.visible)return;
  }
  const move=highlights.find(h=>coordKey(h.move.coord)===coordKey(cursor));
  if(move) return executeMove(move.move);
  const p=occupancy.get(coordKey(cursor));
  if(p?.side===turn) selectPiece(p);
}
function cancel(){
  if(interactionLocked||gameOver)return;
  if(selected){cursor={...selected.coord};markLevel(cursor.z)}
  clearHighlights();
  marker.visible=false;
  confirmButton.textContent='Select';
  info.textContent='Use ‹ › or [ ] to browse pieces';
  statusTitle.textContent=sideNames[turn]+' to move';
  statusCopy.textContent='Selection cancelled. Choose another piece.';
  lastAction.textContent=sideNames[turn]+' to move';
}
canvas.addEventListener('contextmenu',e=>{e.preventDefault();cancel()});
function translate(delta){
  controls.target.add(delta);
  camera.position.add(delta);
  controls.update();
}
function level(z){
  if(interactionLocked)return;
  z=THREE.MathUtils.clamp(z,0,7);
  translate(new THREE.Vector3(0,z*LAYER_GAP+.45,0).sub(controls.target));
  if(!gameOver) showCursor({...cursor,z});
  else markLevel(z);
}
function view(key){
  if(interactionLocked)return;
  if(key==='home'){
    camera.position.copy(openingCamera);
    controls.target.set(0,empire?5.3:3.2,0);
  }else{
    const s=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    if(key==='a'||key==='d')s.theta+=key==='a'?-.14:.14;
    if(key==='w'||key==='s')s.phi=THREE.MathUtils.clamp(s.phi+(key==='w'?-.12:.12),.05,controls.maxPolarAngle);
    if(key==='+'||key==='-')s.radius*=key==='+'?.88:1/.88;
    camera.position.setFromSpherical(s).add(controls.target);
  }
  controls.update();
}
function bind(button,fn){
  button.addEventListener('click',e=>{fn();if(e.detail)canvas.focus({preventScroll:true})});
}
layers.forEach(b=>bind(b,()=>level(Number(b.dataset.layer))));
function toggleSolo(){
  if(!empire||interactionLocked)return;
  solo=!solo;
  isolate.textContent=solo?'All':'Solo';
  filterLevel();
}
bind(isolate,toggleSolo);
document.querySelector('#mode').addEventListener('click',()=>matchDialog.showModal());
for(const id of ['classic','empire'])document.querySelector('#'+id).addEventListener('click',()=>{
  if((id==='empire')===empire)location.reload();
  else location.search=id==='empire'?'?empire':'';
});
for(const [id,fn] of Object.entries({prev:()=>browse(-1),next:()=>browse(1),confirm:choose,cancel,
  'zoom-in':()=>view('+'),'zoom-out':()=>view('-'),home:()=>view('home')}))bind(document.querySelector('#'+id),fn);
const arrows={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,1],arrowdown:[0,-1]};
window.addEventListener('keydown',e=>{
  if(dialog.open||matchDialog.open||e.altKey||e.ctrlKey||e.metaKey||interactionLocked)return;
  const k=e.key.toLowerCase();
  if((k==='enter'||k===' ')&&e.target.closest?.('button'))return;
  if(k in arrows){
    const [dx,dy]=arrows[k];
    if(e.shiftKey)translate(new THREE.Vector3(dx,dy,0).applyQuaternion(camera.quaternion).multiplyScalar(.45));
    else if(!gameOver)showCursor({x:THREE.MathUtils.clamp(cursor.x+dx,0,7),y:THREE.MathUtils.clamp(cursor.y+dy,0,7),z:cursor.z});
  }else if(k==='['||k===']')browse(k==='['?-1:1);
  else if(k==='enter'||k===' '){if(!e.repeat)choose()}
  else if(k==='escape')cancel();
  else if(k==='f'&&empire)toggleSolo();
  else if(k==='m')toggleMap();
  else if(/^[1-8]$/.test(k))level(Number(k)-1);
  else if(k==='pageup'||k==='pagedown')level(cursor.z+(k==='pageup'?1:-1));
  else if(['w','a','s','d','+','=','-','home'].includes(k))view(k==='='?'+':k);
  else return;
  e.preventDefault();
  canvas.focus({preventScroll:true});
});
document.querySelector('#reset-button').addEventListener('click',()=>location.reload());
const dialog=document.querySelector('#rules-dialog');
document.querySelector('#rules-button').addEventListener('click',()=>dialog.showModal());
document.querySelector('#rules-dialog .dialog-close').addEventListener('click',()=>dialog.close());

function resize(){
  const w=viewport.clientWidth,h=viewport.clientHeight;
  camera.aspect=w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h,false);
}
window.addEventListener('resize',resize);

function animate(now){
  requestAnimationFrame(animate);
  const dt=clock.getElapsedTime();
  for(const p of pieces) if(p.alive&&!interactionLocked&&p!==selected) {
    p.group.position.y=worldPos(p.coord).y+Math.sin(dt*1.55+p.phase)*.025;
    p.group.rotation.z=Math.sin(dt*.8+p.phase)*.012;
  }
  for(let i=tweens.length-1;i>=0;i--){
    const tw=tweens[i],raw=Math.min(1,(now-tw.start)/tw.duration);
    tw.update(tw.ease(raw));
    if(raw>=1){tweens.splice(i,1);tw.resolve();}
  }
  highlights.forEach((h,i)=>{h.mesh.rotation.z=dt*(h.move.capture?-1.5:1)+(i*.2);h.mesh.material.opacity=.58+Math.sin(dt*3+i)*.22;});
  controls.update(); renderer.render(scene,camera);
}

buildBoard();
setupPieces();
drawMap();
resize();
animate(performance.now());
loading.classList.add('hidden');
lastAction.textContent=mapOnly?'3D unavailable · Select an ivory piece on the map.':'Ivory moves first · Click an ivory piece or press ] to browse.';
})();
