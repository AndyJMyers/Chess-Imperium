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
const empire=!new URLSearchParams(window.location.search).has('classic');
document.querySelector('#mode').textContent=(empire?'Empire':'Classic')+' · New match';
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
let enPassant=null;
let checkNotice='';
let pointerStart = null;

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
  limbs(model);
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
    halo.userData.piece=p;halo.userData.coronation=true;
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

function pseudoMoves(piece) {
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
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const c={x:piece.coord.x+dx,y:piece.coord.y,z:piece.coord.z+dz};
      if(inBounds(c)&&!occupancy.has(coordKey(c)))candidates.push(c);
    }
    const one={x:piece.coord.x,y:piece.coord.y+f,z:piece.coord.z};
    const start=piece.side==='white'?1:6;
    if(inBounds(one)&&!occupancy.has(coordKey(one))) {
      candidates.push(one);
      const two={x:piece.coord.x,y:piece.coord.y+f*2,z:piece.coord.z};
      if(!piece.hasMoved&&piece.coord.y===start&&!occupancy.has(coordKey(two))) candidates.push(two);
    }
    const attacks=[];
    for(let dx=-1;dx<=1;dx++) for(let dz=-1;dz<=1;dz++) {
      if(dx===0&&dz===0) continue;
      const c={x:piece.coord.x+dx,y:piece.coord.y+f,z:piece.coord.z+dz};
      const target=inBounds(c)&&occupancy.get(coordKey(c));
      if(target&&target.side!==piece.side) attacks.push({coord:c,capture:target});
      if(!target&&enPassant&&enPassant.pawn.side!==piece.side&&coordKey(c)===coordKey(enPassant.square))
        attacks.push({coord:c,capture:enPassant.pawn,enPassant:true});
    }
    return [...candidates.map(coord=>({coord,capture:null})),...attacks];
  }
  return candidates.filter(inBounds).flatMap(coord=>{
    const target=occupancy.get(coordKey(coord));
    return target?.side===piece.side?[]:[{coord,capture:target||null}];
  });
}

// Attack geometry is independent of whether the attacker is pinned.
function attacked(c,side,board=occupancy){
  for(const p of board.values()){
    if(p.side===side)continue;
    const dx=c.x-p.coord.x,dy=c.y-p.coord.y,dz=c.z-p.coord.z;
    const lengths=[Math.abs(dx),Math.abs(dy),Math.abs(dz)].filter(Boolean);
    const n=Math.max(...lengths);
    if(p.type==='pawn'){
      if(dy===(p.side==='white'?1:-1)&&n===1&&(dx||dz))return true;
      continue;
    }
    if(p.type==='king'){if(n===1)return true;continue}
    if(p.type==='knight'){if(lengths.length===2&&n===2&&lengths.includes(1))return true;continue}
    if(!lengths.length||lengths.some(v=>v!==n))continue;
    if(p.type==='rook'&&lengths.length!==1)continue;
    if(p.type==='bishop'&&lengths.length===1)continue;
    let blocked=false;
    for(let i=1;i<n;i++){
      if(board.has(coordKey({x:c.x-i*dx/n,y:c.y-i*dy/n,z:c.z-i*dz/n}))){blocked=true;break}
    }
    if(!blocked)return true;
  }
  return false;
}

function safeAfter(p,m,king){
  const board=new Map(occupancy);
  board.delete(coordKey(p.coord));
  if(m.capture)board.delete(coordKey(m.capture.coord));
  if(m.rook){
    board.delete(coordKey(m.rook.coord));
    board.set(coordKey(m.rookTo),m.rook);
  }
  board.set(coordKey(m.coord),p);
  return !attacked(p===king?m.coord:king.coord,p.side,board);
}

function castles(p){
  const {x,y,z}=p.coord;
  if(p.hasMoved||x!==4||y!==(p.side==='white'?0:7)||attacked(p.coord,p.side))return [];
  const result=[];
  for(const dir of [-1,1]){
    const rook=occupancy.get(coordKey({x:dir<0?0:7,y,z}));
    if(!rook||rook.type!=='rook'||rook.side!==p.side||rook.hasMoved)continue;
    const rookTo={x:x+dir,y,z};
    const move={coord:{x:x+dir*2,y,z},rook,rookTo,castle:dir<0?'O-O-O':'O-O'};
    if([rookTo,move.coord,...(dir<0?[{x:1,y,z}]:[])].some(c=>occupancy.has(coordKey(c))))continue;
    if(safeAfter(p,{coord:rookTo},p)&&safeAfter(p,move,p))result.push(move);
  }
  return result;
}

function legalMoves(p){
  const kings=court(p.side);
  const moves=pseudoMoves(p).filter(m=>{
    if(m.capture?.type==='king'&&court(m.capture.side).length===1)return false;
    return kings.length!==1||safeAfter(p,m,kings[0]);
  });
  if(p.type==='king')moves.push(...castles(p));
  if(p.type==='pawn')for(const m of moves)m.promotion=m.coord.y===(p.side==='white'?7:0);
  return moves;
}

function positionStatus(side){
  const kings=court(side);
  const check=kings.length===1&&attacked(kings[0].coord,side);
  const playable=pieces.some(p=>p.alive&&p.side===side&&legalMoves(p).length);
  return {check,playable,king:kings[0]};
}

function moveLabel(m){
  if(m.castle)return ' · Castle '+m.castle;
  if(m.enPassant)return ' · En passant';
  return (m.capture?' · Capture '+title(m.capture):'')+(m.promotion?' · Promote':'');
}

function clearHighlights() {
  highlights.forEach(h=>{ effectGroup.remove(h.mesh); const i=pickables.indexOf(h.mesh); if(i>=0) pickables.splice(i,1); h.mesh.geometry.dispose(); h.mesh.material.dispose(); });
  highlights=[];
  if(selected) selected.group.scale.setScalar(1);
  selected=null;
  document.querySelector('#vertical').hidden=true;
  destinations.hidden=true;
  destinations.onchange=null;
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
  destinations.replaceChildren();
  destinations.hidden=!moves.length;
  const prompt=document.createElement('option');
  prompt.textContent='Move by level · '+moves.length+' destinations';
  prompt.value='';
  destinations.append(prompt);
  for(let z=0;z<SIZE;z++){
    const group=document.createElement('optgroup');
    group.label='Level '+(z+1)+(z===piece.coord.z?' · current':'');
    let count=0;
    moves.forEach((move,index)=>{
      if(move.coord.z!==z)return;
      const option=document.createElement('option');
      option.value=String(index);
      option.textContent=describe(move.coord)+moveLabel(move);
      group.append(option);
      count++;
    });
    if(count)destinations.append(group);
  }
  destinations.onchange=()=>{
    if(destinations.value===''||selected!==piece)return;
    const move=moves[Number(destinations.value)];
    canvas.focus({preventScroll:true});
    executeMove(move);
  };
  const vertical=document.querySelector('#vertical');
  vertical.replaceChildren();
  vertical.hidden=true;
  for(const delta of [-1,1]){
    const option=moves.find(({coord:c})=>c.x===piece.coord.x&&c.y===piece.coord.y&&c.z===piece.coord.z+delta);
    if(!option)continue;
    const button=document.createElement('button');
    button.textContent=(delta>0?'↑ ':'↓ ')+(option.capture?'Capture on ':'Move to ')+'L'+(option.coord.z+1);
    bind(button,()=>{if(selected===piece)executeMove(option)});
    vertical.append(button);
    vertical.hidden=false;
  }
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

let skipScene=false;
const linear=t=>t;
const wave=t=>Math.sin(Math.PI*t);
const skipButton=document.querySelector('#skip');
skipButton.addEventListener('click',()=>skipScene=true);
function tween(duration, update, ease=t=>1-Math.pow(1-t,3)) {
  if(mapOnly||skipScene){update(1);return Promise.resolve()}
  return new Promise(resolve=>tweens.push({start:performance.now(),duration,update,ease,resolve}));
}
function cue(text){
  info.textContent=text;
  statusTitle.textContent=text;
}
const shoeShape=new THREE.BoxGeometry(.145,.13,.255);
function limbs(g,scale=1){
  const boots=[],arms=[];
  for(const sign of [-1,1]){
    const boot=mesh(shoeShape,mats.wood);
    boot.scale.setScalar(scale);
    boot.position.set(sign*.125*scale,.075,.14*scale);
    boots.push(boot);
    const arm=new THREE.Group();
    arm.position.set(sign*.22*scale,.53*scale,0);
    arm.add(mesh(new THREE.CylinderGeometry(.062*scale,.08*scale,.25*scale,8),mats.gold,-.1*scale));
    arm.add(mesh(new THREE.SphereGeometry(.084*scale,10,8),mats.wood,-.23*scale));
    arms.push(arm);
    g.add(boot,arm);
  }
  g.userData.gait={boots,arms,scale};
}
function stride(g,phase,amount){
  const {boots,arms,scale}=g.userData.gait;
  boots.forEach((b,i)=>{
    const step=Math.sin(phase+i*Math.PI)*amount;
    b.position.z=(.14+.24*step)*scale;
    b.position.y=.075+Math.max(0,step)*.13;
    b.rotation.x=-step*.42;
    arms[i].rotation.x=step*.93;
  });
}
async function march(g,to,horse=false){
  const from=g.position.clone(),d=to.clone().sub(from);
  const steps=Math.max(2,Math.ceil(d.length()*1.45));
  const yaw=g.rotation.y;
  const turn=Math.atan2(d.x,d.z)-yaw;
  await tween(320,t=>{
    if(d.x||d.z)g.rotation.y=yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*t;
    g.rotation.x=-.19*wave(t);
  });
  let beat=0;
  await tween(1100+Math.min(2200,steps*185),t=>{
    const phase=t*steps*Math.PI;
    const bounce=Math.abs(Math.sin(phase));
    g.position.lerpVectors(from,to,t);
    g.position.y+=bounce*.075+(horse?.68:.075)*wave(t);
    g.rotation.z=.085*Math.sin(phase);
    g.rotation.x=.12*wave(t);
    stride(g,phase,1);
    if(!skipScene&&Math.round(t*steps)>beat){beat++;tone(85+beat%2*22,.105,'triangle',.06)}
  },linear);
  stride(g,0,0);
  g.position.copy(to);
  g.rotation.x=g.rotation.z=0;
}
const ruby=new THREE.MeshBasicMaterial({color:0xc31631});
const dropShape=new THREE.IcosahedronGeometry(.048,0);
async function splatter(origin){
  const drops=Array.from({length:26},(_,i)=>{
    const m=mesh(dropShape,ruby);
    effectGroup.add(m);
    return {m,x:.2+Math.random()*1.1,z:Math.sin(i*2.4)*.69,h:.5+Math.random()*2.2};
  });
  await tween(1150,t=>{
    for(const {m,x,z,h} of drops){
      const u=Math.min(t,.75);
      const y=Math.max(.045,.65+h*u-5*u*u);
      m.position.copy(origin).add(new THREE.Vector3(x*u,y,z*u));
      const size=Math.min(1,(1-t)*4);
      m.scale.set(size,y<.05?.2:size*1.6,size);
    }
  },linear);
  drops.forEach(({m})=>effectGroup.remove(m));
}
function nearestKnight(side,c){
  const distance=p=>Math.hypot(p.coord.x-c.x,p.coord.y-c.y,p.coord.z-c.z);
  return pieces.filter(p=>p.alive&&p.side===side&&p.type==='knight')
    .sort((a,b)=>distance(a)-distance(b))[0];
}

async function duel(actor,victim,spot){
  const a=actor.group,b=victim.group,start=a.position.clone();
  const {arms,boots}=a.userData.gait;
  a.rotation.set(0,Math.PI/2,0,'YXZ');
  b.rotation.set(0,-Math.PI/2,0,'YXZ');
  b.position.copy(spot);
  const props=[],bursts=[];
  const silver=new THREE.MeshStandardMaterial({color:0xe6f3ff,metalness:.4,roughness:.27});
  const flash=new THREE.MeshBasicMaterial({color:0xd9ffff});
  function add(parent,shape,mat,x=0,y=0,z=0){
    const o=shape?mesh(shape,mat):new THREE.Group();
    o.position.set(x,y,z);parent.add(o);props.push(o);return o;
  }
  function box(parent,mat,w,h,d,x,y,z){
    return add(parent,new THREE.BoxGeometry(w,h,d),mat,x,y,z);
  }
  function hit(freq){
    if(!skipScene)tone(freq,.28,'sawtooth',.075);
    bursts.push(splatter(spot));
  }
  function flinch(t){
    b.rotation.x=-.56*wave(t);
    b.rotation.z=.2*Math.sin(4*Math.PI*t);
    b.position.y=spot.y+.14*wave(t);
  }
  async function charge(rider,summoned){
    const origin=rider.position.clone();
    const line=spot.clone().add(new THREE.Vector3(-1.92,0,.24));
    const lance=add(rider,null,null,-.23,.56,0);
    box(lance,mats.gold,.058,.058,1.52,0,0,.48);
    add(lance,new THREE.ConeGeometry(.095,.32,8),silver,0,0,1.39).rotation.x=Math.PI/2;
    box(lance,mats.obsidianRed,.03,.24,.31,0,-.12,1.02);
    await tween(680,t=>{
      rider.position.lerpVectors(origin,line,t);
      rider.rotation.x=-.25*wave(t);
      lance.rotation.x=-1.1*(1-t);
      stride(rider,t*4*Math.PI,1);
    },linear);
    tone(168,.14,'triangle',.065);
    await tween(440,t=>{
      rider.position.x=line.x+1.66*t*t;
      rider.position.y=line.y+.13*Math.abs(Math.sin(t*3*Math.PI));
      rider.rotation.x=.16*t;
      stride(rider,t*5*Math.PI,1);
    },linear);
    hit(87);
    await tween(520,t=>{
      rider.position.x=line.x+1.66+1.56*t;
      rider.position.y=line.y+.34*wave(t);
      lance.rotation.x=-1.4*t;
      rider.rotation.x=.16*(1-t);
      stride(rider,t*4*Math.PI,1);flinch(t);
    },linear);
    lance.visible=false;
    const end=rider.position.clone();
    await tween(900,t=>{
      rider.rotation.y=Math.PI/2+Math.PI*Math.min(1,t*4);
      rider.position.lerpVectors(end,origin,t);
      rider.position.z-=.78*wave(t);
      rider.position.y+=.32*wave(t);
      stride(rider,t*6*Math.PI,1);
    },linear);
    stride(rider,0,0);
    rider.rotation.y=Math.PI/2;
    if(summoned)cue('Back to your post!');
  }
  switch(actor.type){
    case 'pawn':{
      cue('Shield up!');
      const shield=add(a,new THREE.CylinderGeometry(.31,.31,.08,12),mats.obsidianRed,.13,.48,.36);
      shield.rotation.x=Math.PI/2;
      add(shield,new THREE.TorusGeometry(.29,.025,8,24),mats.gold,0,.05,0).rotation.x=Math.PI/2;
      const sword=add(a,null,null,-.28,.46,.14);
      box(sword,silver,.07,.78,.095,0,.4,0);
      box(sword,mats.gold,.08,.07,.37,0,.05,0);
      await tween(850,t=>{
        shield.position.z=.36+.42*wave(t);
        a.position.x=start.x+.25*wave(t);
        sword.rotation.x=-.93*t;flinch(t);
      },linear);
      tone(470,.18,'triangle',.08);
      cue('A cut above');
      await tween(330,t=>{
        shield.position.y=.48-.25*t;
        sword.rotation.x=-.93+2.67*t;
        a.position.x=start.x+.26*t;
      },linear);
      hit(210);
      await tween(500,t=>{sword.rotation.x=1.74*(1-t);a.position.x=start.x+.26*(1-t);flinch(t)},linear);
      cue('One for the road');
      const foot=boots[1];
      await tween(480,t=>{
        foot.position.set(.13,.075+.51*t,.14+.28*t);
        a.rotation.x=-.3*t;
      });
      await tween(220,t=>{a.position.x=start.x+.49*t;foot.position.z=.42+.55*t;foot.rotation.x=-1.2*t},linear);
      break;
    }
    case 'rook':{
      cue('The siege begins');
      await tween(650,t=>a.position.x=start.x-.83*t);
      const rig=add(a,null,null,0,1.06,0);
      box(rig,mats.wood,.62,.12,.68,0,0,0);
      const beam=add(rig,null,null,0,.18,0);
      box(beam,mats.wood,.095,.1,1.04,0,0,.2);
      const rock=add(beam,new THREE.DodecahedronGeometry(.2),mats.obsidian,0,.18,.68);
      await tween(810,t=>{beam.rotation.x=-Math.PI*.98*t;rig.scale.setScalar(Math.min(1,t*4))},linear);
      tone(98,.22,'square',.045);
      await tween(260,t=>beam.rotation.x=-3.08+2.26*t*t,linear);
      effectGroup.attach(rock);
      const launch=rock.position.clone();
      const landing=spot.clone().add(new THREE.Vector3(0,.92,0));
      await tween(940,t=>{
        rock.position.lerpVectors(launch,landing,t);
        rock.position.y+=.58*wave(t);
        rock.rotation.z=t*9;
        b.rotation.x=-.29*t;
        beam.rotation.x=-.82+.64*wave(t);
      },linear);
      rock.visible=false;
      break;
    }
    case 'knight':
      cue('Make way for the cavalry!');
      await charge(a,false);
      break;
    case 'bishop':{
      cue('The mitre of judgement');
      await tween(740,t=>a.rotation.x=-.43*t);
      await tween(290,t=>a.rotation.x=-.43+1.57*t,linear);
      hit(132);
      await tween(700,t=>{
        a.rotation.x=1.14*(1-t);
        arms.forEach(arm=>arm.rotation.x=-2.7*t);flinch(t);
      },linear);
      cue('Heaven has spoken');
      const light=new THREE.PointLight(0x9bdcff,0,5);
      light.position.copy(spot);light.position.y+=1.55;effectGroup.add(light);
      const bolt=add(effectGroup,null,null,spot.x,spot.y,spot.z);
      let prev=new THREE.Vector3(0,.72,0);
      for(let i=1;i<=12;i++){
        const next=new THREE.Vector3((i%2?1:-1)*(.06+Math.random()*.15),.72+i*.26,0);
        const segment=box(bolt,flash,.065,prev.distanceTo(next)+.045,.065,0,0,0);
        segment.position.lerpVectors(prev,next,.5);
        segment.rotation.z=-Math.atan2(next.x-prev.x,next.y-prev.y);
        prev=next;
      }
      tone(55,.84,'sawtooth',.075);
      await tween(810,t=>{
        bolt.visible=t<.44||t>.62;
        light.intensity=bolt.visible?12:0;
        b.rotation.z=.15*Math.sin(t*64);
      },linear);
      effectGroup.remove(light);
      break;
    }
    case 'queen':{
      const ally=nearestKnight(actor.side,victim.coord);
      cue(ally?'Knight from '+describe(ally.coord):'Summon the royal guard');
      const rider=ally?.group||createPieceModel('knight',actor.side);
      const home=ally?worldPos(ally.coord):spot.clone().add(new THREE.Vector3(-4,1,-1));
      const original=rider.position.clone(),rotation=rider.rotation.clone(),visible=rider.visible;
      if(!ally){limbs(rider);effectGroup.add(rider)}
      const eye=camera.position.clone(),focus=controls.target.clone();
      const midpoint=home.clone().lerp(spot,.5);
      const distant=midpoint.clone().add(new THREE.Vector3(0,2,Math.max(5,(home.distanceTo(spot)+3)*1.48/Math.min(1,camera.aspect))));
      function follow(t){
        camera.position.lerpVectors(eye,distant,t);
        controls.target.lerpVectors(focus,midpoint,t);
        camera.lookAt(controls.target);
      }
      rider.position.copy(home);
      rider.visible=true;
      await tween(780,t=>{
        follow(t);
        a.position.z=start.z-.66*t;arms[0].rotation.x=-2.42*t;
        a.position.x=start.x-.46*t;
      });
      rider.rotation.set(0,Math.PI/2,0,'YXZ');
      const post=spot.clone().add(new THREE.Vector3(-1.24,0,.27));
      const flight=t=>{
        follow(1-t);
        rider.position.lerpVectors(home,post,t);
        rider.position.y+=.71*wave(t);
        stride(rider,Math.PI*t*8,1);
      };
      await tween(1200,flight,linear);
      await charge(rider,true);
      await tween(1250,t=>{
        rider.rotation.y=-Math.PI/2;
        flight(1-t);
        arms[0].rotation.x=-2.42*(1-t);
        a.position.lerpVectors(start.clone().add(new THREE.Vector3(-.46,0,-.66)),start,t);
      },linear);
      await tween(680,t=>follow(1-t));
      stride(rider,0,0);
      rider.position.copy(original);rider.rotation.copy(rotation);rider.visible=visible;
      if(!ally){
        effectGroup.remove(rider);
        rider.traverse(o=>{if(o.isMesh&&o.geometry!==shoeShape)o.geometry.dispose()});
      }
      break;
    }
    case 'king':{
      cue('The mace of state');
      const mace=add(a,null,null,-.24,.49,.15);
      box(mace,mats.wood,.075,.82,.075,0,.32,0);
      add(mace,new THREE.DodecahedronGeometry(.21),mats.gold,0,.76,0);
      for(let i=0;i<4;i++)box(mace,silver,.05,.27,.46,0,.76,0).rotation.y=i*Math.PI/4;
      await tween(1260,t=>{
        mace.rotation.x=-1.25*t;
        mace.position.y=.49+.46*t;
        arms[0].rotation.x=-2.5*t;
        b.rotation.x=-.28*t;
      },linear);
      await tween(380,t=>{
        mace.rotation.x=-1.25+3.03*t*t;
        a.position.x=start.x+.18*t;
        mace.position.y=.95-.17*t;
      },linear);
      break;
    }
  }
  if(!['queen','knight'].includes(actor.type))hit(actor.type==='rook'?48:75);
  const last=a.position.clone(),lean=a.rotation.x,armAngles=arms.map(arm=>arm.rotation.x);
  await tween(860,t=>{
    a.position.lerpVectors(last,start,t);
    a.rotation.x=lean*(1-t);
    arms.forEach((arm,i)=>arm.rotation.x=armAngles[i]*(1-t));
    if(actor.type==='pawn'){
      boots[1].position.set(.13,.075+.51*(1-t),.14+.83*(1-t));
      boots[1].rotation.x=-1.2*(1-t);
    }
    b.position.x=spot.x+.63*t;
    b.position.y=spot.y+.21*t+.19*Math.abs(Math.sin(t*2*Math.PI))*(1-t);
    b.rotation.x=-Math.PI/2*Math.min(1,t*t*2);
    b.rotation.z=0;
  },linear);
  await Promise.all(bursts);
  props.forEach(o=>{o.removeFromParent();o.geometry?.dispose()});
  silver.dispose();flash.dispose();
  stride(a,0,0);stride(b,0,0);
  if(!skipScene){
    if(victim.type!=='pawn')royalCourt.strike(victim.type,true);
    await royalCourt.farewell(victim.type,sideNames[victim.side]+'  /  '+title(victim),
      describe(victim.coord),court(victim.side).length-1,victim.emperor);
  }
  cue('Marshals! Bring the litter!');
  await bearers(victim,spot);
}

async function bearers(victim,spot){
  const eye=camera.position.clone(),focus=controls.target.clone();
  const wide=spot.clone().add(new THREE.Vector3(1.48,2.1,Math.max(5,10.6/camera.aspect)));
  const pickup=spot.clone().add(new THREE.Vector3(1.48,.5,0));
  function widen(t){
    camera.position.lerpVectors(eye,wide,t);
    controls.target.lerpVectors(focus,pickup,t);
    camera.lookAt(controls.target);
  }
  await tween(650,widen);
  const parade=new THREE.Group(),bed=new THREE.Group(),body=victim.group;
  const centre=spot.clone().add(new THREE.Vector3(1.13,0,0));
  const cloth=new THREE.MeshStandardMaterial({color:0x9b262a});
  bed.add(mesh(new THREE.BoxGeometry(1.44,.07,.63),mats.ivory));
  for(const z of [-.32,.32]){
    const pole=mesh(new THREE.BoxGeometry(2.12,.08,.08),mats.wood);
    pole.position.z=z;bed.add(pole);
  }
  parade.add(bed);
  const crew=[-1,1].map(sign=>{
    const g=new THREE.Group();
    g.position.x=sign*.99;
    g.rotation.y=-Math.PI/2;
    g.add(mesh(new THREE.CylinderGeometry(.15,.21,.39,10),cloth,.32),
      mesh(new THREE.SphereGeometry(.17,12,10),mats.ivory,.65),
      mesh(new THREE.CylinderGeometry(.2,.22,.11,12),mats.gold,.8),
      mesh(new THREE.SphereGeometry(.066,8,6),cloth,.91));
    for(const x of [-.065,.065]){
      const eye=mesh(new THREE.SphereGeometry(.026,8,6),mats.obsidian);
      eye.position.set(x,.67,.155);g.add(eye);
    }
    limbs(g,.86);parade.add(g);return g;
  });
  effectGroup.add(parade);
  function run(t,leaving){
    const phase=t*Math.PI*(leaving?12:9);
    parade.position.copy(centre);
    parade.position.x+=leaving?t*(2.2+wide.distanceTo(pickup)*camera.aspect*.46):2.32*(1-t);
    parade.position.y=centre.y+.065*Math.abs(Math.sin(phase));
    bed.rotation.z=.055*Math.sin(phase);
    crew.forEach((g,i)=>stride(g,phase+i*Math.PI,1));
  }
  bed.position.y=.35;
  run(0,false);
  await tween(1650,t=>run(t,false),linear);
  const old=body.position.clone();
  await tween(870,t=>{
    bed.position.y=.35-.26*t;
    crew.forEach(g=>{g.scale.y=1-.35*t;g.rotation.y=-Math.PI/2+Math.PI*t});
    body.position.lerpVectors(old,centre.clone().add(new THREE.Vector3(-.5,.36,0)),t);
    body.position.y+=.41*wave(t);
  },linear);
  bed.attach(body);
  cue('Steady, lads…');
  await tween(1100,t=>{
    bed.position.y=.09+.36*t;
    bed.rotation.z=.29*Math.sin(t*3*Math.PI)*(1-t);
    crew.forEach(g=>g.scale.y=.65+.35*t);
    body.rotation.z=.25*Math.sin(t*4*Math.PI);
  },linear);
  tone(330,.16,'triangle',.04);
  await tween(2050,t=>run(t,true),linear);
  effectGroup.remove(parade);
  await tween(550,t=>widen(1-t));
  bed.remove(body);
  parade.traverse(o=>{if(o.isMesh&&o.geometry!==shoeShape)o.geometry.dispose()});
  cloth.dispose();
}
function retire(victim){
  occupancy.delete(coordKey(victim.coord));
  victim.group.removeFromParent();
  victim.group.traverse(o=>{
    if(!o.isMesh)return;
    if(o.geometry!==shoeShape)o.geometry.dispose();
    if(o.userData.coronation)o.material.dispose();
  });
  victim.alive=false;
  for(let i=pickables.length-1;i>=0;i--)if(pickables[i].userData.piece===victim)pickables.splice(i,1);
}

async function captureScene(actor,victim,spot){
  const eye=camera.position.clone(),focus=controls.target.clone();
  const saved=pieces.filter(p=>p.group.visible&&p!==actor&&p!==victim);
  const stage=spot.clone().add(new THREE.Vector3(-1.04,0,0));
  const close=spot.clone().add(new THREE.Vector3(.26,1.68,Math.max(4.5,5.2/camera.aspect)));
  const aim=spot.clone().add(new THREE.Vector3(0,.84,0));
  function frame(t){
    camera.position.lerpVectors(eye,close,t);
    controls.target.lerpVectors(focus,aim,t);
    camera.lookAt(controls.target);
  }
  await march(actor.group,stage,actor.type==='knight');
  saved.forEach(p=>p.group.visible=false);
  const planes=boardGroup.children.filter(g=>g.visible&&g.userData.layer!==victim.coord.z);
  planes.forEach(g=>g.visible=false);
  statusCopy.textContent=title(actor)+' against '+title(victim);
  await tween(750,frame);
  await duel(actor,victim,spot);
  cue('The field is yours');
  await Promise.all([march(actor.group,spot),tween(1250,t=>frame(1-t),linear)]);
  saved.forEach(p=>p.group.visible=true);
  planes.forEach(g=>g.visible=true);
}

const promotionDialog=document.querySelector('#promotion');
promotionDialog.addEventListener('cancel',e=>e.preventDefault());
async function promote(p){
  const choice=await new Promise(resolve=>{
    promotionDialog.addEventListener('close',()=>resolve(promotionDialog.returnValue),{once:true});
    promotionDialog.showModal();
  });
  const old=p.group;
  for(let i=pickables.length-1;i>=0;i--)if(pickables[i].userData.piece===p)pickables.splice(i,1);
  pieceGroup.remove(old);
  old.traverse(o=>{if(o.isMesh&&o.geometry!==shoeShape)o.geometry.dispose()});
  p.type=choice;
  p.group=createPieceModel(choice,p.side);
  limbs(p.group);
  p.group.position.copy(worldPos(p.coord));
  p.group.rotation.y=p.side==='white'?0:Math.PI;
  pieceGroup.add(p.group);
  p.group.traverse(o=>{if(o.isMesh){o.userData.piece=p;pickables.push(o)}});
  canvas.focus({preventScroll:true});
}

async function executeMove(move) {
  if(!selected||interactionLocked) return;
  if(move.capture?.type==='king'&&court(move.capture.side).length===1)return;
  interactionLocked=true; controls.enabled=false;
  clearIntel();hintLabel();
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
  skipScene=mapOnly||!royalCourt.show();
  if(!move.capture)royalCourt.strike(actor.type);
  skipButton.hidden=skipScene;
  const restoreMap=!mapPanel.hidden&&!mapOnly;
  if(restoreMap)mapPanel.hidden=true;
  const facing=actor.group.rotation.y;
  actor.group.rotation.order='YXZ';
  if(move.capture){
    if(move.enPassant&&!skipScene){
      move.capture.group.visible=true;
      await march(move.capture.group,targetPos);
    }
    if(skipScene){
      if(move.capture.type==='pawn')tone(75,.28,'sawtooth',.075);
      else royalCourt.strike(move.capture.type,true);
      actor.group.position.copy(targetPos);
    }else{
      await captureScene(actor,move.capture,targetPos);
    }
    retire(move.capture);
  }
  else await march(actor.group,targetPos,actor.type==='knight');
  actor.group.rotation.set(0,facing,0,'YXZ');
  if(move.rook){
    const r=move.rook;
    occupancy.delete(coordKey(r.coord));
    const angle=r.group.rotation.y;
    await march(r.group,worldPos(move.rookTo),true);
    r.group.rotation.set(0,angle,0,'YXZ');
    r.coord={...move.rookTo};r.hasMoved=true;
    occupancy.set(coordKey(r.coord),r);
  }
  skipButton.hidden=true;
  if(restoreMap)mapPanel.hidden=false;
  actor.hasMoved=true;
  actor.coord={...move.coord}; occupancy.set(coordKey(actor.coord),actor);
  enPassant=actor.type==='pawn'&&Math.abs(from.y-actor.coord.y)===2
    ?{pawn:actor,square:{...from,y:(from.y+actor.coord.y)/2}}:null;
  const movingTitle=title(actor);
  if(move.promotion)await promote(actor);
  lastAction.textContent=sideNames[actor.side]+' '+movingTitle+' · '+describe(from)+' → '+describe(actor.coord)+moveLabel(move)+(move.promotion?' to '+title(actor):'');
  const fallen=move.capture?.type==='king'?move.capture:null;
  const survivors=fallen?court(fallen.side):[];
  let succession='';
  if(fallen?.emperor && survivors.length){
    crown(survivors[0]);
    succession='New emperor at '+describe(survivors[0].coord);
    lastAction.textContent+=' · '+succession;
  }
  report();
  turn=actor.side==='white'?'black':'white';
  const {check,playable,king}=positionStatus(turn);
  checkNotice=check?'Check · '+describe(king.coord):'';
  if(!playable) {
    gameOver=true;
    statusTitle.textContent=check?'Checkmate · '+sideNames[actor.side]+' wins':'Stalemate · Draw';
    statusCopy.textContent=sideNames[turn]+' has no legal move.';
    turnLabel.textContent=statusTitle.textContent;
    lastAction.textContent+=' · '+statusTitle.textContent;
    if(check){
      fanfare();
      if(!skipScene&&royalCourt.show()){
        skipButton.hidden=false;
        await royalCourt.farewell('king',sideNames[actor.side]+' wins',describe(king.coord),0,false);
        skipButton.hidden=true;
      }
    }
  } else {
    if(succession&&!skipScene&&royalCourt.show()){
      await coronation(fallen.side,describe(survivors[0].coord));
    }
    updateTurnUI();
    statusTitle.textContent=checkNotice||succession||sideNames[turn]+' to move';
    statusCopy.textContent=check?'Move the royal, block the attack or capture the attacker.':'Choose a piece, then select one of its illuminated destinations.';
    if(check)lastAction.textContent+=' · '+checkNotice;
  }
  controls.enabled=true; interactionLocked=false;
  reserve.moved(actor.side);plies++;
  updateLedger();filterLevel();
  drawMap();
  cursor={...actor.coord};
  info.textContent=gameOver?'Match concluded':'Use ‹ › or [ ] to browse pieces';
}

function updateTurnUI(){
  turnLabel.textContent=sideNames[turn]+(checkNotice?' · '+checkNotice:'');
  turnCard.classList.toggle('obsidian',turn==='black');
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
const destinations=document.querySelector('#destinations');
const mapPanel=document.querySelector('#map'),flat=document.querySelector('#flat');
mapPanel.hidden=!mapOnly;
flat.hidden=mapOnly;
const royalCourt = createImperialCourt(tween);
const tone = royalCourt.tone;
const coronation = createCoronation(tone);
const {weights,tally,scout,charges} = window.ImperialPosition;
const reserve = charges();
const scoutButton=document.querySelector('#scout');
const balance=document.querySelector('#balance');
const intel=document.querySelector('#intel');
const lines=document.querySelector('#lines');
const rays=new THREE.Group();
effectGroup.add(rays);
let plies=0, advice=null;
function updateLedger(){
  const {white,black,lead}=tally(pieces);
  const score=lead===0?'Material even':(lead>0?'Ivory':'Obsidian')+' +'+Math.abs(lead);
  document.querySelector('#move-no').textContent='Move '+(1+Math.floor(Math.max(0,plies-(gameOver?1:0))/2));
  document.querySelector('#lead').textContent=score;
  document.querySelector('#crowns').textContent=empire?'♚ '+white.counts.king+' / '+black.counts.king:'';
  document.querySelector('#summary').textContent=score;
  const body=balance.querySelector('tbody');
  body.replaceChildren();
  function row(values){
    const tr=body.insertRow();
    for(const v of values)tr.insertCell().textContent=v;
  }
  for(const [kind,value] of Object.entries(weights))
    row([kind==='king'?'Royals':pieceNames[kind],value||'—',white.counts[kind],black.counts[kind]]);
  row(['Material','',white.total,black.total]);
  hintLabel();
}
function hintLabel(){
  const wait=reserve.wait(turn);
  scoutButton.disabled=gameOver||interactionLocked||(!advice&&wait>0);
  scoutButton.textContent=gameOver?'Game over':advice?(intel.hidden?'Show · H':'Hide · H'):
    wait?'Hint in '+wait:'Hint · H';
}
function clearIntel(){
  advice=null;
  intel.hidden=true;
  lines.replaceChildren();
  for(const item of [...rays.children]){
    item.geometry.dispose();item.material.dispose();rays.remove(item);
  }
  layers.forEach(b=>b.classList.remove('lit'));
}
function pointRay(a,b,color){
  const origin=worldPos(a),end=worldPos(b);
  origin.y+=.51;end.y+=.51;
  const axis=end.clone().sub(origin),length=axis.length();
  axis.normalize();
  for(const tip of [false,true]){
    const shape=tip?new THREE.ConeGeometry(.145,.36,12):new THREE.CylinderGeometry(.032,.032,length-.3,8);
    const obj=new THREE.Mesh(shape,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.93,depthTest:false,depthWrite:false}));
    obj.position.copy(origin).addScaledVector(axis,tip?length-.22:(length-.3)/2);
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
    obj.renderOrder=23;
    rays.add(obj);
  }
}
function refreshIntel(){
  rays.visible=!intel.hidden&&mapPanel.hidden;
  for(const [i,button] of layers.entries())button.classList.toggle('lit',!intel.hidden&&
    !!advice?.some(({p,m})=>[p.coord.z,m.coord.z,m.capture.coord.z].includes(i)));
}
function reveal(){
  if(gameOver||interactionLocked)return;
  if(advice){
    intel.hidden=!intel.hidden;
    hintLabel();drawMap();return;
  }
  if(reserve.wait(turn))return;
  const found=scout(pieces,turn,legalMoves,pseudoMoves,court);
  lines.replaceChildren();
  intel.hidden=false;
  if(!found.length){
    lines.textContent='No immediate captures or checks against you. Hint retained.';
    drawMap();return;
  }
  advice=found;
  reserve.spend(turn);
  for(const {p,m,check} of advice){
    const danger=p.side!==turn;
    const row=document.createElement('div');
    row.className=danger?'danger':'chance';
    const label=document.createElement('b');
    label.textContent=check?'Check':danger?'Danger':'Capture';
    row.append(label);
    function link(piece,c){
      const button=document.createElement('button');
      button.textContent=piece+' '+describe(c).replace(' · level ',' / L');
      bind(button,()=>{if(!interactionLocked)showCursor({...c})});
      row.append(button);
    }
    link(title(p),p.coord);
    row.append(' → ');
    link(title(m.capture),m.capture.coord);
    if(m.enPassant){row.append(' via ');link('',m.coord)}
    lines.append(row);
    pointRay(p.coord,m.coord,danger?0xff5264:0xffce56);
  }
  hintLabel();drawMap();
}
bind(scoutButton,reveal);
bind(document.querySelector('#dismiss'),()=>{intel.hidden=true;hintLabel();drawMap()});
bind(document.querySelector('#ledger'),()=>balance.showModal());
balance.querySelector('button').onclick=()=>balance.close();

function toggleMap(){
  if(mapOnly||interactionLocked)return;
  mapPanel.hidden=!mapPanel.hidden;
  flat.setAttribute('aria-pressed',String(!mapPanel.hidden));
  flat.textContent=mapPanel.hidden?'Map':'3D';
  drawMap();
}
function drawMap(){
  refreshIntel();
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
    if(!intel.hidden)for(const {p:source,m} of advice||[]){
      if([source.coord,m.coord,m.capture.coord].some(v=>coordKey(v)===key))
        b.classList.add(source.side===turn?'chance':'danger');
    }
    b.textContent=p?symbols[p.type]:move?'•':'';
    b.title=describe(c)+(p?' · '+sideNames[p.side]+' '+title(p):'')+(move?moveLabel(move):'');
    b.setAttribute('aria-label',b.title);
    bind(b,()=>{
      if(gameOver||interactionLocked)return;
      if(move)return executeMove(move);
      if(p?.side===turn)return selectPiece(p);
      hint();
    });
    grid.append(b);
  }
  if(!intel.hidden)for(const {p,m} of advice||[]){
    if(p.coord.z!==activeLevel||m.coord.z!==activeLevel)continue;
    const dx=m.coord.x-p.coord.x, dy=p.coord.y-m.coord.y;
    const bar=document.createElement('span');
    bar.setAttribute('aria-hidden','true');
    bar.className='attack-line '+(p.side===turn?'chance':'danger');
    bar.style.left=(p.coord.x+.5)*12.5+'%';
    bar.style.top=(7.5-p.coord.y)*12.5+'%';
    bar.style.width=Math.hypot(dx,dy)*12.5+'%';
    bar.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
    grid.append(bar);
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
  for(const p of pieces) p.group.visible=p.alive&&(!solo||p.coord.z===activeLevel);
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
  else location.search='?'+id;
});
for(const [id,fn] of Object.entries({prev:()=>browse(-1),next:()=>browse(1),confirm:choose,cancel,
  'zoom-in':()=>view('+'),'zoom-out':()=>view('-'),home:()=>view('home')}))bind(document.querySelector('#'+id),fn);
const arrows={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,1],arrowdown:[0,-1]};
window.addEventListener('keydown',e=>{
  if(e.target===destinations||promotionDialog.open||balance.open)return;
  if(interactionLocked&&e.key===' '&&!dialog.open&&!matchDialog.open){e.preventDefault();if(!e.repeat)skipScene=true;return}
  if(dialog.open||matchDialog.open||e.altKey||e.ctrlKey||e.metaKey||interactionLocked)return;
  const k=e.key.toLowerCase();
  if((k==='enter'||k===' ')&&e.target.closest?.('button'))return;
  if(k==='h'){if(!e.repeat)reveal()}
  else if(k in arrows){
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
document.querySelector('#rules-button').addEventListener('click',()=>{
  if(!interactionLocked)dialog.showModal();
});
for(const [id,side] of [['ivory-rite','white'],['obsidian-rite','black']]){
  document.querySelector('#'+id).addEventListener('click',()=>{
    if(!interactionLocked)coronation(side,'Preview');
  });
}
document.querySelector('#rules-dialog .dialog-close').addEventListener('click',()=>dialog.close());

function resize(){
  const w=viewport.clientWidth,h=viewport.clientHeight;
  camera.aspect=w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h,false);
}
window.addEventListener('resize',resize);

function animate(now){
  if(mapOnly)return;
  requestAnimationFrame(animate);
  const dt=clock.getElapsedTime();
  for(const p of pieces) if(p.alive&&!interactionLocked&&p!==selected) {
    p.group.position.y=worldPos(p.coord).y+Math.sin(dt*1.55+p.phase)*.025;
    p.group.rotation.z=Math.sin(dt*.8+p.phase)*.012;
  }
  for(let i=tweens.length-1;i>=0;i--){
    const tw=tweens[i],raw=skipScene?1:THREE.MathUtils.clamp((now-tw.start)/tw.duration,0,1);
    tw.update(tw.ease(raw));
    if(raw>=1){tweens.splice(i,1);tw.resolve();}
  }
  highlights.forEach((h,i)=>{h.mesh.rotation.z=dt*(h.move.capture?-1.5:1)+(i*.2);h.mesh.material.opacity=.58+Math.sin(dt*3+i)*.22;});
  if(!interactionLocked)controls.update();
  renderer.render(scene,camera);
}

buildBoard();
setupPieces();
updateLedger();
drawMap();
resize();
animate(performance.now());
loading.classList.add('hidden');
lastAction.textContent=mapOnly?'3D unavailable · Select an ivory piece on the map.':'Ivory moves first · Click an ivory piece or press ] to browse.';
})();
