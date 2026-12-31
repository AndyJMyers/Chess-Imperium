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
let empire=window.location?.search!=='?classic';
let boardCount=8,setCount=empire?8:1;
// Prefer both outer boards when possible. Otherwise repeat a uniform
// block starting at level one, e.g. three sets on six boards use 1,3,5.
function deployment(boards,sets){
  if(!Number.isInteger(boards)||boards<1||boards>8||
     !Number.isInteger(sets)||sets<1||sets>boards)return null;
  if(sets===1)return [0];
  const stride=(boards-1)%(sets-1)===0?(boards-1)/(sets-1):boards/sets;
  if(!Number.isInteger(stride))return null;
  return Array.from({length:sets},(_,i)=>i*stride);
}
let solo=false,activeLevel=0;
const isolate=document.querySelector('#isolate');
const royals=document.querySelector('#royals');
const matchDialog=document.querySelector('#match-dialog');
const CELL = 1.05;
let LAYER_GAP = 1.35;
const pieceNames = { pawn: 'Pawn', rook: 'Rook', knight: 'Knight', bishop: 'Bishop', queen: 'Queen', king: 'King' };
const sideNames = { white: 'Ivory Legion', black: 'Obsidian Guard' };

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b100e, 0.018);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
const openingCamera=empire?new THREE.Vector3(-8,12,-20):new THREE.Vector3(-5,12,-13);
camera.position.copy(openingCamera);

const canvas=document.createElement('canvas');
function createRenderer(){
  for(const antialias of [true,false]){
    try{
      const context=canvas.getContext('webgl2',{antialias,alpha:true});
      if(!context||context.isContextLost?.())continue;
      const gl=new THREE.WebGLRenderer({canvas,context,antialias,alpha:true});
      gl.setPixelRatio(Math.min(window.devicePixelRatio,2));
      gl.shadowMap.enabled=!empire;
      gl.shadowMap.type=THREE.PCFSoftShadowMap;
      gl.outputColorSpace=THREE.SRGBColorSpace;
      gl.toneMapping=THREE.ACESFilmicToneMapping;
      gl.toneMappingExposure=1.15;
      return gl;
    }catch(error){console.warn(error)}
  }
  return null;
}
let renderer=createRenderer(),contextLost=false,software=null;
viewport.prepend(canvas);
function activeRenderer(){
  return renderer&&!contextLost?renderer:software;
}
function startSoftware(){
  if(software||!window.createSoftwareRenderer)return;
  software=window.createSoftwareRenderer(THREE);
  if(software)viewport.prepend(software.surface);
}
if(!renderer)startSoftware();

const controls = new OrbitControls(camera,canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 7;
controls.maxDistance = 65;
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
let occupancy = new Map();
let highlights = [];
let selected = null;
let turn = 'white';
let interactionLocked = false;
let gameOver = false;
let enPassant=null;
let checkNotice='';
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
function inside(c,boards) { return c.x >= 0 && c.x < SIZE && c.y >= 0 && c.y < SIZE && c.z >= 0 && c.z < boards; }
function inBounds(c) { return inside(c,boardCount); }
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
  equip(g,type,side);
  return g;
}

const houses={
  white:['Alaric','Edmund','Oswin','Leofric','Godfrey','Aldred','Baldwin','Theobald'],
  black:['Magnus','Conrad','Ulric','Roland','Sigurd','Roderic','Osmund','Wolfram']
};
const liveries=['#195b96','#af3829','#007563','#754589','#b06012','#334065','#9a3262','#386424'];
const emblems=['✠','◆','✦','☾','♜','⚔','⚜','✶'];
const royalName=p=>stage&&p.house===0?(p.side==='white'?dominion.profile.name:stage.foe.replace(/^(Dame|King|Lady|Marshal|Prince|Regent|Emperor) /,'')):houses[p.side][p.house]||'';
const heraldry=(side,house)=>stage&&house===0?(side==='white'?dominion.arms():stage):{colour:liveries[house],mark:emblems[house]};
function standard(group,house,side){
  const cloth=new THREE.MeshStandardMaterial({color:heraldry(side,house).colour});
  const trim=side==='white'?mats.ivory:mats.gold;
  function place(shape,mat,x,y,z){
    const part=mesh(shape,mat);part.position.set(x,y,z);group.add(part);return part;
  }
  place(new THREE.CylinderGeometry(.015,.015,1.12,6),mats.gold,-.28,.6,-.19);
  place(new THREE.BoxGeometry(.27,.34,.024),cloth,-.16,.94,-.19);
  for(const z of [-.207,-.173]){
    place(new THREE.BoxGeometry(.18,.034,.01),trim,-.16,.94,z).rotation.z=house*Math.PI/4;
    if(house<4)place(new THREE.BoxGeometry(.034,.18,.01),trim,-.16,.94,z).rotation.z=house*Math.PI/4;
  }
  const helm=stage&&side==='white'?dominion.profile.helm:0;
  const points=house+3+helm*2;
  for(let i=0;i<points;i++){
    const angle=i*2*Math.PI/points;
    place(new THREE.ConeGeometry(.041,.1+.03*(house%3)+helm*.057,5),helm===2?mats.gold:cloth,.175*Math.cos(angle),.98,.175*Math.sin(angle));
  }
}
// Saved positions preserve roster order, including after a pawn changes rank.
// Remove casualties in order to recover identities from earlier saves as well.
function muster(book,army,turns){
  const first=book.length?book[0].position.map(unpackPiece):army;
  const housesUsed={white:0,black:0};
  const all=first.map(p=>({side:p.side,type:p.type,origin:describe(p.coord),
    house:p.type==='king'?housesUsed[p.side]++:null,points:0,kills:0,reign:0}));
  let living=all.slice();
  for(let i=0;i<book.length;i++){
    const e=book[i],rank=e.position.map(unpackPiece);
    const at=c=>rank.findIndex(p=>coordKey(p.coord)===coordKey(c));
    const actor=living[at(e.from)];
    rank.forEach((p,j)=>{
      if(living[j]&&(p.emperor||p.type==='king'&&!empire))living[j].reign++;
    });
    if(!actor)continue;
    actor.lastTurn=turns-book.length+i+1;
    if(e.promotion){actor.type=e.promotion;actor.points+=prices[e.promotion]-1}
    if(!e.capture)continue;
    const victim=at(e.to);
    const lost=[victim<0&&e.ep?at(e.ep):victim];
    if(e.doubleFall){
      const heirs=rank.filter(p=>p.side!==e.side&&p.type==='king'&&!p.emperor).sort(byPrecedence);
      if(heirs.length)lost.push(at(heirs[0].coord));
    }
    for(const j of lost){
      const fallen=living[j];
      if(!fallen)continue;
      fallen.fell=turns-book.length+i+1;
      fallen.place=describe(rank[j].coord);
      fallen.fate=j!==lost[0]?'Surrendered':rank[j].emperor?'Emperor slain':'Fallen';
      actor.kills++;actor.points+=prices[fallen.type];
      fallen.by=actor;
    }
    living=living.filter((_,j)=>!lost.includes(j));
  }
  return {all,living};
}
const byPrecedence=(a,b)=>a.coord.z-b.coord.z||a.coord.x-b.coord.x||a.coord.y-b.coord.y;
function addPiece(type, side, coord,house) {
  const model = createPieceModel(type, side);
  limbs(model);
  model.position.copy(worldPos(coord));
  model.rotation.y = side === 'white' ? 0 : Math.PI;
  pieceGroup.add(model);
  const p = { type, side, coord: { ...coord }, group: model, alive: true, phase: Math.random() * Math.PI * 2 };
  if(type==='king'){
    p.house=house??court(side).length;
    standard(model,p.house,side);
  }
  model.traverse(o => { if (o.isMesh) { o.userData.piece = p; pickables.push(o); } });
  pieces.push(p); occupancy.set(coordKey(coord), p);
  return p;
}

function setupPieces() {
  const order = ['rook','knight','bishop','queen','king','bishop','knight','rook'];
  for(const z of deployment(boardCount,setCount)) for (let x=0;x<SIZE;x++) {
    addPiece(order[x], 'white', { x, y: 0, z });
    addPiece('pawn', 'white', { x, y: 1, z });
    addPiece('pawn', 'black', { x, y: 6, z });
    addPiece(order[x], 'black', { x, y: 7, z });
  }
  if(empire){
    royals.hidden=false;
    for(const side of ['white','black']) crown(court(side)[0]);
    report();
    statusCopy.textContent='Select an ivory piece. Use Solo to see one level at a time.';
  }
}
function court(side){
  return pieces.filter(p=>p.alive&&p.side===side&&p.type==='king')
    .sort(byPrecedence);
}
function title(p){
  if(stage&&p.type==='king'&&p.house===0){
    const name=p.side==='white'?dominion.profile.title+' '+royalName(p):stage.foe;
    return p.emperor&&!/^Emper(or|ess) /.test(name)?name+' (Emperor)':name;
  }
  return p.type==='king'?((p.emperor?'Emperor ':empire?'Vassal king ':'King ')+royalName(p)):pieceNames[p.type];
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
    return (side==='white'?'Ivory':'Obsidian')+' '+living.length+'/'+setCount+' · '+(ruler?'Emperor '+describe(ruler.coord):'Fallen');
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
  if(m.heir)board.delete(coordKey(m.heir.coord));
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

function legalMoves(p,legacySuccession=false){
  const kings=court(p.side);
  const moves=pseudoMoves(p).filter(m=>{
    if(m.capture?.type==='king'){
      const royals=court(m.capture.side);
      if(royals.length===1)return false;
      if(m.capture.emperor&&!legacySuccession){
        m.heir=royals.find(k=>k!==m.capture);
        m.endsEmpire=royals.length===2;
      }
    }
    return kings.length!==1||safeAfter(p,m,kings[0]);
  });
  if(p.type==='king')moves.push(...castles(p));
  if(p.type==='pawn')for(const m of moves)m.promotion=m.coord.y===(p.side==='white'?7:0);
  return moves;
}

function positionStatus(side){
  const kings=court(side);
  if(empire&&!kings.length)return {check:true,playable:false,king:null};
  const check=kings.length===1&&attacked(kings[0].coord,side);
  const playable=pieces.some(p=>p.alive&&p.side===side&&legalMoves(p).length);
  return {check,playable,king:kings[0]};
}

function moveLabel(m){
  if(m.castle)return ' · Castle '+m.castle;
  if(m.enPassant)return ' · En passant';
  const penalty=m.heir?' and heir at '+describe(m.heir.coord)+(m.endsEmpire?' · Last two royals':''):'';
  return (m.capture?' · Capture '+title(m.capture)+penalty:'')+(m.promotion?' · Promote':'');
}

function clearHighlights() {
  if(ghost){
    effectGroup.remove(ghost);
    ghost.traverse(o=>{if(o.isMesh)o.geometry.dispose()});
    ghost=null;
  }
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
  clearFolly();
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
  for(let z=0;z<boardCount;z++){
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
    focusBoard();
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
  info.textContent=moves.length?'Choose a highlighted square':'No moves · Pick another piece';
  drawMap();
  tone(480,.04,'sine',.04);
}

let skipScene=false;
const linear=t=>t;
const wave=t=>Math.sin(Math.PI*t);
const skipButton=document.querySelector('#skip');
function skip(){skipScene=true;silenceScene()}
skipButton.addEventListener('click',skip);
function tween(duration, update, ease=t=>1-Math.pow(1-t,3)) {
  if(skipScene){update(1);return Promise.resolve()}
  return new Promise((resolve,reject)=>tweens.push({start:performance.now(),duration:duration/(tempo()||1),update,ease,resolve,reject}));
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
    if(Math.round(t*steps)>beat){beat++;tone(85+beat%2*22,.105,'triangle',.06)}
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
  const {alternate,quip}=performanceChoice;
  if(!skipScene&&quip<.25&&!victim.emperor)play('appointment');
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
    if(!skipScene&&actor.type!=='bishop')play('steel');
    tone(freq,.28,'sawtooth',.075);
    bursts.push(splatter(spot));
  }
  function flinch(t){
    b.rotation.x=-.56*wave(t);
    b.rotation.z=.2*Math.sin(4*Math.PI*t);
    b.position.y=spot.y+.14*wave(t);
  }
  async function charge(rider,summoned){
    if(!skipScene)play('hooves');
    const origin=rider.position.clone();
    const line=spot.clone().add(new THREE.Vector3(-1.92,0,.24));
    const lance=add(rider,null,null,-.23,.56,0);
    const jockey=add(rider,null,null,0,.81,-.19);
    box(jockey,actor.side==='white'?blueSilk:redSilk,.22,.33,.2,0,.13,0);
    add(jockey,new THREE.SphereGeometry(.14,10,8),silver,0,.4,0);
    box(jockey,mats.obsidian,.19,.04,.05,0,.42,.12);
    add(jockey,new THREE.ConeGeometry(.055,.25,6),ruby,0,.61,0);
    for(const sign of [-1,1]){
      box(jockey,mail,.095,.25,.11,.14*sign,-.06,.04).rotation.x=.4;
      box(jockey,mats.wood,.095,.09,.19,.14*sign,-.18,.12);
      box(jockey,silver,.07,.07,.28,.13*sign,.2,.11).rotation.x=.37;
    }
    box(lance,mats.gold,.058,.058,1.52,0,0,.48);
    add(lance,new THREE.ConeGeometry(.095,.32,8),silver,0,0,1.39).rotation.x=Math.PI/2;
    box(lance,actor.side==='white'?blueSilk:redSilk,.03,.24,.31,0,-.12,1.02);
    add(lance,new THREE.ConeGeometry(.15,.26,10),silver,0,0,.2).rotation.x=Math.PI/2;
    await tween(680,t=>{
      rider.position.lerpVectors(origin,line,t);
      rider.rotation.x=-.25*wave(t);
      lance.rotation.x=-1.1*(1-t);
      stride(rider,t*4*Math.PI,1);
    },linear);
    tone(168,.14,'triangle',.065);
    if(alternate)cue(summoned?'By royal decree, once more!':'Over the top!');
    await tween(alternate?690:440,t=>{
      rider.position.x=line.x+1.66*t*t;
      rider.position.y=line.y+(alternate?.77*wave(t):.13*Math.abs(Math.sin(t*3*Math.PI)));
      lance.rotation.x=alternate?.55*wave(t):0;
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
    if(dominion.options.mischief&&quip<.32&&!skipScene){
      jest('The horse has completed the charge. The knight is arriving separately.');
      effectGroup.attach(jockey);
      const saddle=jockey.position.clone();
      await tween(1100,t=>{
        jockey.position.set(saddle.x+.76*t,saddle.y-.65*t+.65*wave(t),saddle.z+.21*t);
        jockey.rotation.z=-t*Math.PI*2.5;
      },linear);
      tone(65,.16,'triangle');
      await tween(980,t=>{
        jockey.position.set(saddle.x+.76*(1-t),saddle.y-.65*(1-t)+.38*wave(t),saddle.z+.21*(1-t));
        jockey.rotation.z=-Math.PI*.5*(1-t);
      });
      rider.attach(jockey);jockey.rotation.set(0,0,0);
    }
    if(alternate&&summoned){
      await tween(490,t=>{
        rider.rotation.y=Math.PI/2+Math.PI*t;
        lance.rotation.x=-1.4*(1-t);lance.visible=true;
        rider.position.x=end.x+.62*t;
      });
      await tween(550,t=>{
        rider.position.x=end.x+.62-1.6*t*t;
        stride(rider,t*5*Math.PI,1);
      },linear);
      hit(109);
      end.copy(rider.position);lance.visible=false;
    }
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
      add(sword,new THREE.ConeGeometry(.064,.16,4),silver,0,.86,0);
      add(shield,new THREE.SphereGeometry(.11,10,8),mats.gold,0,.055,0);
      if(alternate){
        cue('The spinning blade');
        await tween(780,t=>{
          a.position.x=start.x-.38*wave(t);
          sword.rotation.x=1.48*t;
          shield.position.y=.48+.31*t;
        });
        await tween(880,t=>{
          a.rotation.y=Math.PI/2+2*Math.PI*t;
          a.position.x=start.x+.24*t;
          a.position.y=start.y+.31*wave(t);
        });
        a.rotation.y=Math.PI/2;
        hit(220);
        cue('Shield bash!');
        await tween(620,t=>{flinch(t);sword.rotation.x=1.48*(1-t);shield.position.z=.36-.34*wave(t)},linear);
        await tween(260,t=>{shield.position.z=.36+.43*t;a.position.x=start.x+.24+.09*t},linear);
        break;
      }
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
      if(alternate){
        cue('A rain of stones!');
        for(const sign of [-1,1]){
          const stone=add(effectGroup,new THREE.DodecahedronGeometry(.15),mail);
          await tween(590,t=>{
            stone.position.lerpVectors(launch,landing,t);
            stone.position.z+=sign*.68*wave(t);
            stone.position.y+=1.24*wave(t);
            stone.rotation.x=t*11;beam.rotation.x=-.82-2*wave(t);
            rock.position.copy(launch);
          },linear);
          stone.visible=false;hit(61);
          await tween(270,flinch,linear);
        }
      }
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
      if(dominion.options.mischief){
        cue('Forgive me in advance…');
        await tween(1170,t=>{
          arms[1].rotation.x=-2.6*wave(t);
          arms[1].rotation.z=-.9*wave(t)+.65*Math.sin(4*Math.PI*t);
          a.rotation.x=.24*wave(t);
        },linear);
      }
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
      if(!skipScene)play('thunder');
      if(alternate){
        cue('The circle of penance');
        const ring=add(effectGroup,new THREE.TorusGeometry(.78,.035,6,36),flash,spot.x,spot.y+.04,spot.z);
        ring.rotation.x=Math.PI/2;
        await tween(1480,t=>{
          const r=.78*(1-t);
          ring.scale.setScalar(1-t);
          bolt.position.x=spot.x+r*Math.cos(t*16);
          bolt.position.z=spot.z+r*Math.sin(t*16);
          light.intensity=4+3*Math.sin(t*30);
          b.position.y=spot.y+.47*wave(t);b.rotation.y=-Math.PI/2+Math.PI*2*t;
        },linear);
      }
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
      add(mace,new THREE.ConeGeometry(.09,.22,6),silver,0,1.01,0);
      if(alternate){
        cue('The royal backswing');
        await tween(910,t=>{
          mace.rotation.x=1.55*t;mace.position.y=.49+.19*t;
          a.rotation.y=Math.PI/2-2*t;
        });
        await tween(430,t=>a.rotation.y=Math.PI/2-2+2.55*t*t,linear);
        hit(93);
        await tween(620,t=>{a.rotation.y=Math.PI/2+.55+1.34*t;flinch(t)},linear);
        await tween(390,t=>{a.rotation.y=Math.PI/2+1.89*(1-t*t);a.position.x=start.x+.17*t},linear);
        break;
      }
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
  if(victim.emperor){
    cue('The crown is struck from '+royalName(victim)+'!');
    const diadem=add(effectGroup,new THREE.TorusGeometry(.23,.05,8,16),mats.gold);
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3;
      add(diadem,new THREE.ConeGeometry(.05,.18,6),mats.gold,.21*Math.cos(angle),.21*Math.sin(angle),0).rotation.x=Math.PI/2;
    }
    b.children.filter(o=>o.geometry?.type==='TorusGeometry').forEach(o=>o.visible=false);
    await tween(1500,t=>{
      diadem.position.set(spot.x+.94*t,spot.y+1.02*(1-t)+1.4*wave(t)+.15*t,spot.z+.65*t);
      diadem.rotation.set(t*7.85,t*6.28,0);
      b.rotation.x=-.69*t;b.position.y=spot.y+.13*t;
    },linear);
    if(!skipScene)play('steel');
  }else if(quip>.73){
    cue('A tactical retreat!');
    await tween(1290,t=>{
      const run=wave(t);
      b.rotation.set(.32*run,Math.PI/2-Math.PI*t**4,0,'YXZ');
      b.position.set(spot.x+.88*run,spot.y+.09*Math.abs(Math.sin(t*7*Math.PI)),spot.z+.25*run);
      stride(b,t*7*Math.PI,run);
    },linear);
    cue('Too late!');
  }
  const last=a.position.clone(),lean=a.rotation.x,armAngles=arms.map(arm=>arm.rotation.x);
  await tween(860,t=>{
    a.position.lerpVectors(last,start,t);
    a.rotation.x=lean*(1-t);
    arms.forEach((arm,i)=>arm.rotation.x=armAngles[i]*(1-t));
    if(actor.type==='pawn'&&!alternate){
      boots[1].position.set(.13,.075+.51*(1-t),.14+.83*(1-t));
      boots[1].rotation.x=-1.2*(1-t);
    }
    b.position.x=spot.x+.63*t;
    b.position.y=spot.y+.21*t+.19*Math.abs(Math.sin(t*2*Math.PI))*(1-t);
    b.rotation.x=-Math.PI/2*Math.min(1,t*t*2);
    b.rotation.z=alternate?Math.PI*2*t:0;
    if(alternate){
      const arc=wave(t);
      switch(actor.type){
        case 'pawn': b.rotation.z=.55*arc;b.position.x+=.22*Math.sin(4*Math.PI*t)*arc;break;
        case 'rook': b.position.y+=1.17*arc;b.rotation.x-=Math.PI*2*t;break;
        case 'bishop': b.rotation.z=.31*Math.sin(t*45)*arc;b.position.y+=.36*arc;break;
        case 'knight': b.position.z=spot.z+.58*arc;b.rotation.y=-Math.PI/2+Math.PI*2*t;break;
        case 'queen': b.position.y+=.55*arc;b.rotation.z=-Math.PI*4*t;break;
        case 'king': b.position.y+=.37*Math.abs(Math.sin(t*Math.PI*3))*(1-t);b.rotation.z=.4*arc;break;
      }
    }
  },linear);
  await Promise.all(bursts);
  props.forEach(o=>{o.removeFromParent();o.geometry?.dispose()});
  silver.dispose();flash.dispose();
  stride(a,0,0);stride(b,0,0);
  if(quip<.38||victim.emperor){
    cue(victim.emperor?'The throne lies empty!':'Is that all you have?');
    await tween(1140,t=>{
      arms[1].rotation.x=-2.7*wave(t);
      a.rotation.z=.15*Math.sin(4*Math.PI*t);
      a.position.y=start.y+.15*Math.abs(Math.sin(t*2*Math.PI));
    },linear);
    stride(a,0,0);
  }
  cue('Marshals! Bring the litter!');
  if(!skipScene&&quip>.66)play('marshals');
  await bearers(victim,spot);
}

async function bearers(victim,spot){
  const fatigue=Math.min(1,Math.max(0,(setCount*32-occupancy.size-1)/(empire?24:10)));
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
    const sweat=mesh(new THREE.SphereGeometry(.042,6,6),blueSilk);
    sweat.scale.y=1.6;g.add(sweat);g.userData.sweat=sweat;
    limbs(g,.86);parade.add(g);return g;
  });
  effectGroup.add(parade);
  function run(t,leaving){
    const phase=t*Math.PI*(leaving?12:9);
    parade.position.copy(centre);
    parade.position.x+=leaving?t*(2.2+wide.distanceTo(pickup)*camera.aspect*.46):2.32*(1-t);
    parade.position.y=centre.y+.065*Math.abs(Math.sin(phase));
    bed.rotation.z=(.055+fatigue*.1)*Math.sin(phase);
    crew.forEach((g,i)=>{
      const step=phase+i*Math.PI;
      stride(g,step,1-.34*fatigue);
      g.rotation.x=fatigue*(.36+.14*Math.sin(step));
      const drop=g.userData.sweat;
      drop.visible=fatigue>.28;
      drop.position.set(.16,.78-.33*((t*5+i*.5)%1),.115);
    });
  }
  bed.position.y=.35;
  run(0,false);
  await tween(1650+740*fatigue,t=>run(t,false),linear);
  const old=body.position.clone();
  await tween(870,t=>{
    bed.position.y=.35-.26*t;
    crew.forEach(g=>{g.scale.y=1-.35*t;g.rotation.y=-Math.PI/2+Math.PI*t});
    body.position.lerpVectors(old,centre.clone().add(new THREE.Vector3(-.5,.36,0)),t);
    body.position.y+=.41*wave(t);
  },linear);
  bed.attach(body);
  if(performanceChoice.quip>.38&&performanceChoice.quip<.68){
    cue('Your other left!');
    await tween(920,t=>{
      const dip=wave(t);
      crew[0].rotation.x=.94*dip;crew[0].scale.y=.65-.28*dip;
      crew[1].rotation.z=-.29*dip;
      const drop=Math.max(0,(t-.58)/.42);
      bed.rotation.z=.31*dip;
      bed.position.y=.09+.35*(t<.58?t/.58:1-drop*drop);
    },linear);
    tone(72,.22,'triangle',.11);
    cue('I said lift, not tip!');
    await tween(900,t=>{
      bed.position.y=.09+.10*Math.abs(Math.sin(t*5*Math.PI))*(1-t)**3;
      crew.forEach((g,i)=>g.userData.gait.arms[i].rotation.x=-2.1*wave(t));
    },linear);
  }
  cue(fatigue>.6?'Who ordered the heavy armour?':'Steady, lads…');
  await tween(1100,t=>{
    bed.position.y=.09+.36*t;
    bed.rotation.z=.29*Math.sin(t*3*Math.PI)*(1-t);
    crew.forEach(g=>g.scale.y=.65+.35*t);
    body.rotation.z=.25*Math.sin(t*4*Math.PI);
  },linear);
  tone(330,.16,'triangle',.04);
  if(fatigue>.6){
    if(dominion.options.mischief)jest('The marshals demand double pay and a lighter class of nobility.');
    await tween(1360,t=>{
      bed.position.y=.45-.15*wave(t);
      bed.rotation.z=.14*Math.sin(t*4*Math.PI);
      crew.forEach((g,i)=>g.scale.y=1-wave(t)*(.23+.09*Math.sin(t*12+i*Math.PI)));
    },linear);
    cue('One more heave!');
  }
  await tween(2050+1160*fatigue,t=>run(t,true),linear);
  effectGroup.remove(parade);
  await tween(550,t=>widen(1-t));
  bed.remove(body);
  parade.traverse(o=>{if(o.isMesh&&o.geometry!==shoeShape)o.geometry.dispose()});
  cloth.dispose();
  retirePiece(victim);
}
function retirePiece(victim){
  victim.alive=false;
  pieceGroup.remove(victim.group);
  occupancy.delete(coordKey(victim.coord));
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
  const choice=replayPromotion||(computerTurn()?'queen':await new Promise(resolve=>{
    promotionDialog.addEventListener('close',()=>resolve(promotionDialog.returnValue),{once:true});
    promotionDialog.showModal();
  }));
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
  focusBoard();
}

// A menu request during a move finishes the scene first, so saves and
// the computer opponent always see a complete position.
let pendingAction=null;
function afterMove(action){
  if(!interactionLocked)return action();
  pendingAction=action;
  if(reviewing)endReview=true;
  skip();
}

async function executeMove(move) {
  if(!selected||interactionLocked) return;
  if(move.capture?.type==='king'&&court(move.capture.side).length===1)return;
  const before=snapshot();
  clearFolly();
  const actor=selected,from=actor.coord;
  performanceChoice={alternate:Math.random()<.5,quip:Math.random()};
  const reopenTools=!ui('tactics').hidden;
  interactionLocked=true; controls.enabled=false;
  ui('tactics').hidden=true;
  ui('tools').setAttribute('aria-expanded','false');
  let failed=false;
  try{
    await playMove(move);
  }catch(error){
    console.error('Move interrupted',error);
    failed=true;
  }finally{
    interactionLocked=false;
    controls.enabled=true;
    skipButton.hidden=true;
    ui('pageant').hidden=true;
    viewport.classList.toggle('ceremony',false);
    ui('tactics').hidden=!reopenTools;
    ui('tools').setAttribute('aria-expanded',String(reopenTools));
  }
  const action=pendingAction;
  pendingAction=null;
  if(failed){
    tweens.length=0;
    effectGroup.clear();effectGroup.add(marker);
    launch(before,stage);
    toolsPanel(reopenTools);
    info.textContent='Animation interrupted · Previous position restored';
    if(computerTurn())menu();
    else action?.();
    return;
  }
  ply++;
  logbook.push({
    position:before.army.map(packPiece),ep:before.ep,level:before.activeLevel,last:before.last,
    from,to:actor.coord,side:before.turn,description:lastAction.textContent,
    capture:move.capture?.type||null,doubleFall:!!move.heir,promotion:move.promotion?actor.type:null,...performanceChoice
  });
  battleMusic();
  syncView();
  applyOpacity();
  drawMap();
  info.textContent=gameOver?'Match concluded':'Use ‹ › or [ ] to browse pieces';
  if(gameOver)recordResult();
  else jestAfter(actor,move);
  save();
  if(action)action();
  else if(gameOver)openCourt();
  schedule();
}

async function playMove(move){
  clearFolly();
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
  skipScene=!activeRenderer()||tempo()===0;
  skipButton.hidden=skipScene;
  if(!skipScene)showMap(false);
  const tracking=!skipScene&&ui('follow').checked&&(reviewing||computerTurn());
  const eye=camera.position.clone(),focus=controls.target.clone();
  if(tracking)await trackMove(from,move.coord);
  const facing=actor.group.rotation.y;
  actor.group.rotation.order='YXZ';
  if(move.capture){
    if(!skipScene)music('siege',1800);
    if(move.enPassant){
      move.capture.group.visible=true;
      await march(move.capture.group,targetPos);
    }
    await captureScene(actor,move.capture,targetPos);
    if(move.heir){
      retirePiece(move.heir);
      if(!move.endsEmpire)await ceremony(move.heir,actor.side,true);
    }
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
  actor.hasMoved=true;
  actor.coord={...move.coord}; occupancy.set(coordKey(actor.coord),actor);
  enPassant=passRight(actor,from);
  const movingTitle=title(actor);
  if(move.promotion)await promote(actor);
  lastAction.textContent=sideNames[actor.side]+' '+movingTitle+' · '+describe(from)+' → '+describe(actor.coord)+moveLabel(move)+(move.promotion?' to '+title(actor):'');
  const fallen=move.capture?.type==='king'?move.capture:null;
  const survivors=fallen?court(fallen.side):[];
  let succession='';
  if(fallen?.emperor && survivors.length){
    crown(survivors[0]);
    succession=title(survivors[0])+' crowned at '+describe(survivors[0].coord);
    lastAction.textContent+=' · '+succession;
    await ceremony(survivors[0],null,false,fallen);
  }
  report();
  turn=actor.side==='white'?'black':'white';
  const {check,playable,king}=positionStatus(turn);
  checkNotice=check&&king?'Check · '+describe(king.coord):'';
  if(!playable) {
    gameOver=true;
    statusTitle.textContent=check?'Checkmate · '+sideNames[actor.side]+' wins':'Stalemate · Draw';
    statusCopy.textContent=sideNames[turn]+(king?' has no legal move.':' has lost its last two royals.');
    turnLabel.textContent=statusTitle.textContent;
    lastAction.textContent+=' · '+statusTitle.textContent;
    if(check)await ceremony(king||move.heir,actor.side);
    else play('draw');
  } else {
    updateTurnUI();
    statusTitle.textContent=checkNotice||succession||sideNames[turn]+' to move';
    statusCopy.textContent=check?'Move the royal, block the attack or capture the attacker.':'Choose a piece, then select one of its illuminated destinations.';
    if(check)lastAction.textContent+=' · '+checkNotice;
    if(!skipScene||!activeRenderer()){
      if(check)play('check');
      else if(move.promotion&&!succession)play('promotion');
    }
  }
  if(tracking){
    const end=camera.position.clone(),aim=controls.target.clone();
    await tween(650,t=>{
      camera.position.lerpVectors(end,eye,t);controls.target.lerpVectors(aim,focus,t);camera.lookAt(controls.target);
    });
  }
  if(gameOver&&check&&!skipScene)await procession(actor.side);
  if(gameOver&&check&&stage?.i===9&&actor.side==='white'&&!skipScene){
    const ruler=court('white').find(p=>p.emperor);
    if(ruler)await ceremony(ruler,null,false,null,true);
  }
  cursor={...actor.coord};
}

function updateTurnUI(){
  turnLabel.textContent=sideNames[turn]+(computerTurn()?' · '+opponent:'')+(checkNotice?' · '+checkNotice:'');
  turnCard.classList.toggle('obsidian',turn==='black');
}

function tone(freq,duration,type='sine',volume=.03){
  if(skipScene&&interactionLocked||!Number(ui('effects').value))return;
  volume*=Number(ui('effects').value)/55;
  try{
    audioContext ||= new (window.AudioContext||window.webkitAudioContext)();
    const osc=audioContext.createOscillator(),gain=audioContext.createGain();
    osc.type=type; osc.frequency.value=freq; gain.gain.setValueAtTime(volume,audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(.0001,audioContext.currentTime+duration);
    osc.connect(gain).connect(audioContext.destination); osc.start(); osc.stop(audioContext.currentTime+duration);
  }catch{}
}

function pointerCoords(event){
  const r=canvas.getBoundingClientRect();
  pointer.set(((event.clientX-r.left)/r.width)*2-1,-((event.clientY-r.top)/r.height)*2+1);
}
function onPick(event){
  if(computerTurn())return;
  if(interactionLocked||gameOver) return;
  if(mapOpen)return;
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
  statusCopy.textContent=message;
  info.textContent=selected?'Choose a highlighted square':sideNames[turn]+' to move';
}

canvas.tabIndex=0;
canvas.setAttribute('aria-label','Chess board. Use brackets to browse and Enter to select.');
canvas.addEventListener('pointerdown',e=>{ canvas.focus({preventScroll:true}); pointerStart=e.isPrimary?{x:e.clientX,y:e.clientY}:null; });
canvas.addEventListener('pointercancel',()=>pointerStart=null);
canvas.addEventListener('pointerup',e=>{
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
// Cinematics temporarily hide the map. Keep the requested view independent
// of the overlay so the player's last choice survives the animation.
let mapOpen=!activeRenderer();
const symbols={pawn:'♟',knight:'♞',bishop:'♝',rook:'♜',queen:'♛',king:'♚'};
function showMap(show){
  mapPanel.hidden=!show;
  canvas.hidden=show;
  if(software)software.surface.hidden=show||activeRenderer()!==software;
  ui('graphics-notice').hidden=!!activeRenderer();
}
function ensure3D(){
  if(activeRenderer())return true;
  if(!contextLost)renderer=createRenderer();
  if(!renderer||contextLost)startSoftware();
  if(activeRenderer()){resize();return true}
  ui('graphics-notice').textContent='The browser could not create a drawing surface. Try reopening the game in another browser.';
  return false;
}
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();
  contextLost=true;
  startSoftware();
  if(software){
    resize();showMap(!mapPanel.hidden);
    return;
  }
  if(interactionLocked)skip();
  mapOpen=true;
  syncView();drawMap();
});
canvas.addEventListener('webglcontextrestored',()=>{
  contextLost=false;
  resize();showMap(!mapPanel.hidden);
});
function syncView(){
  isolate.hidden=boardCount===1;
  flat.setAttribute('aria-pressed',String(mapOpen));
  flat.textContent=mapOpen?'3D':'Map';
  isolate.textContent=mapOpen||solo?'All':'Solo';
  isolate.title=mapOpen||solo?'Show all levels in 3D (F)':'Show this level alone (F)';
  if(interactionLocked)return;
  showMap(mapOpen);
  filterLevel();
}
function toggleMap(){
  if(mapOpen&&!ensure3D())return;
  mapOpen=!mapOpen;
  syncView();
  if(!interactionLocked)drawMap();
}
function drawMap(){
  drawAtlas();
  layers.forEach(b=>b.classList.toggle('reachable',highlights.some(h=>h.move.coord.z===Number(b.dataset.layer))));
  if(mapPanel.hidden)return;
  const grid=document.querySelector('#squares');
  document.querySelector('#map-title').textContent='Level '+(activeLevel+1)+' · '+(gameOver?'Match over':sideNames[turn]+(selected?' · '+title(selected):' to move'));
  grid.replaceChildren();
  for(let y=7;y>=0;y--)for(let x=0;x<8;x++){
    const c={x,y,z:activeLevel},key=coordKey(c),p=occupancy.get(key);
    const move=highlights.find(h=>coordKey(h.move.coord)===key)?.move;
    const b=document.createElement('button');
    b.className=[(x+y)%2?'':'dark',p?.side,p?.emperor?'ruler':'',p&&p===selected?'chosen':'',move?'available':'',move?.capture?'enemy':''].filter(Boolean).join(' ');
    if(ui('threats').checked&&attacked(c,turn))b.className+=' danger';
    if(recent(c))b.className+=' recent';
    if(move&&selected)b.setAttribute('data-preview',symbols[selected.type]);
    b.textContent=p?symbols[p.type]:move?'•':'';
    b.title=describe(c)+(p?' · '+sideNames[p.side]+' '+title(p):'')+(move?moveLabel(move):'');
    b.setAttribute('aria-label',b.title);
    bind(b,()=>{
      if(gameOver||interactionLocked||computerTurn())return;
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
  for(const p of pieces) p.group.visible=!solo||p.coord.z===activeLevel;
  for(const g of boardGroup.children){
    const z=g.userData.layer;
    g.visible=z===undefined?!solo&&boardCount>1:z<boardCount&&(!solo||z===activeLevel);
  }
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
  previewMove(move?.move);
  const ndc=marker.position.clone().project(camera);
  if(Math.abs(ndc.x)>.78 || Math.abs(ndc.y)>.68 || Math.abs(ndc.z)>1)
    translate(marker.position.clone().sub(controls.target));
}
function browse(step){
  if(computerTurn())return;
  if(interactionLocked||gameOver) return;
  const options=selected?highlights.map(h=>h.move.coord):pieces.filter(p=>p.alive&&p.side===turn).map(p=>p.coord);
  if(!options.length){info.textContent='No moves · Esc to cancel';return}
  const i=marker.visible?options.findIndex(c=>coordKey(c)===coordKey(cursor)):-1;
  showCursor(options[i<0?(step>0?0:options.length-1):(i+step+options.length)%options.length]);
}
function choose(){
  if(computerTurn())return;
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
  if(computerTurn())return;
  if(interactionLocked||gameOver)return;
  if(selected){cursor={...selected.coord};markLevel(cursor.z)}
  clearHighlights();
  marker.visible=false;
  confirmButton.textContent='Select';
  info.textContent='Use ‹ › or [ ] to browse pieces';
  statusTitle.textContent=sideNames[turn]+' to move';
  statusCopy.textContent='Selection cancelled. Choose another piece.';
}
canvas.addEventListener('contextmenu',e=>{e.preventDefault();cancel()});
function translate(delta){
  controls.target.add(delta);
  camera.position.add(delta);
  controls.update();
}
function level(z){
  if(interactionLocked)return;
  z=THREE.MathUtils.clamp(z,0,boardCount-1);
  translate(new THREE.Vector3(0,z*LAYER_GAP+.45,0).sub(controls.target));
  if(!gameOver) showCursor({...cursor,z});
  else markLevel(z);
}
function view(key){
  if(interactionLocked)return;
  if(key==='home'){
    camera.position.copy(openingCamera);
    controls.target.set(0,boardCount===8&&!empire?3.2:.575+(boardCount-1)*.675,0);
    if(LAYER_GAP!==1.35){
      const span=boardCount-1;
      camera.position.sub(controls.target).multiplyScalar((span*LAYER_GAP+8)/(span*1.35+8));
      controls.target.y+=(LAYER_GAP-1.35)*span/2;
      camera.position.add(controls.target);
    }
  }else{
    const s=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    if(key==='a'||key==='d')s.theta+=key==='a'?-.14:.14;
    if(key==='w'||key==='s')s.phi=THREE.MathUtils.clamp(s.phi+(key==='w'?-.12:.12),.05,controls.maxPolarAngle);
    if(key==='+'||key==='-')s.radius*=key==='+'?.88:1/.88;
    camera.position.setFromSpherical(s).add(controls.target);
  }
  controls.update();
}
function focusBoard(){
  (canvas.hidden?viewport:canvas).focus({preventScroll:true});
}
function bind(button,fn){
  button.addEventListener('click',e=>{fn();if(e.detail)focusBoard()});
}
layers.forEach(b=>bind(b,()=>level(Number(b.dataset.layer))));
function toggleSolo(){
  if(boardCount===1||!ensure3D())return;
  solo=!mapOpen&&!solo;
  mapOpen=false;
  syncView();
  if(!interactionLocked)drawMap();
}
bind(isolate,toggleSolo);
for(const [id,fn] of Object.entries({prev:()=>browse(-1),next:()=>browse(1),confirm:choose,cancel,
  'zoom-in':()=>view('+'),'zoom-out':()=>view('-'),home:()=>view('home')}))bind(document.querySelector('#'+id),fn);
const arrows={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,1],arrowdown:[0,-1]};
window.addEventListener('keydown',e=>{
  if(e.target!==ui('intro-music')&&!e.repeat)retryMusic();
  if(e.target===destinations||promotionDialog.open||e.target.tagName==='INPUT')return;
  if(ui('mixer').open||ui('chronicle').open||scroll.open||e.target.tagName==='BUTTON'&&e.key==='Enter')return;
  if(reviewing&&e.key==='Escape'){stopReview();return}
  if(interactionLocked&&e.key===' '&&!dialog.open&&!matchDialog.open){e.preventDefault();if(!e.repeat)skip();return}
  if(dialog.open||matchDialog.open||e.altKey||e.ctrlKey||e.metaKey)return;
  const k=e.key.toLowerCase();
  if(interactionLocked&&k!=='f'&&k!=='m')return;
  if(e.repeat&&(k==='f'||k==='m'))return;
  if((k==='enter'||k===' ')&&e.target.closest?.('button'))return;
  if(k in arrows){
    const [dx,dy]=arrows[k];
    if(e.shiftKey)translate(new THREE.Vector3(dx,dy,0).applyQuaternion(camera.quaternion).multiplyScalar(.45));
    else if(!gameOver)showCursor({x:THREE.MathUtils.clamp(cursor.x+dx,0,7),y:THREE.MathUtils.clamp(cursor.y+dy,0,7),z:cursor.z});
  }else if(k==='['||k===']')browse(k==='['?-1:1);
  else if(k==='enter'||k===' '){if(!e.repeat)choose()}
  else if(k==='escape')cancel();
  else if(k==='f')toggleSolo();
  else if(k==='m')toggleMap();
  else if(/^[1-8]$/.test(k)&&Number(k)<=boardCount)level(Number(k)-1);
  else if(k==='pageup'||k==='pagedown')level(cursor.z+(k==='pageup'?1:-1));
  else if(['w','a','s','d','+','=','-','home'].includes(k))view(k==='='?'+':k);
  else return;
  e.preventDefault();
  focusBoard();
});
const dialog=document.querySelector('#rules-dialog');
document.querySelector('#rules-button').addEventListener('click',()=>dialog.showModal());
document.querySelector('#rules-dialog .dialog-close').addEventListener('click',()=>dialog.close());

function resize(){
  const w=viewport.clientWidth,h=viewport.clientHeight;
  camera.aspect=w/h; camera.updateProjectionMatrix(); activeRenderer()?.setSize(w,h,false);
}
window.addEventListener('resize',resize);
if(window.ResizeObserver)new ResizeObserver(resize).observe(viewport);

// These actors are scenery only and never enter the chess occupancy map.
let folly=null,nextFolly=0,jestUntil=0;
function jest(words){
  if(!dominion.options.mischief||tempo()===0)return;
  const label=ui('jester');
  label.textContent='♢  '+words;label.hidden=false;
  jestUntil=performance.now()+3600;
}
function jestAfter(actor,move){
  if(skipScene||checkNotice)return;
  if(move.heir)return jest('Two crowns for the price of one. The treasurer will be delighted.');
  if(move.capture&&attacked(actor.coord,actor.side)&&prices[actor.type]>prices[move.capture.type]+3)
    return jest('An inspired exchange, if one happens to support the other side.');
  if(move.castle)return jest('His Majesty has moved house. Kindly redirect the siege.');
  if(move.promotion)return jest('Yesterday a foot soldier. Today demanding a private dining room.');
  if(move.capture&&ply%4===0)jest('The marshals have submitted another invoice. In triplicate.');
  else if(ply%9===0)jest('My liege, have you remembered to look '+(boardCount>1?'upstairs':'behind you')+'?');
}
function clearFolly(){
  ui('jester').hidden=true;
  nextFolly=performance.now()+8500;
  if(!folly)return;
  const {prop,p}=folly;
  if(folly.polly&&heraldVoice?.polly){window.speechSynthesis.cancel();heraldVoice=null;mix()}
  if(p){
    stride(p.group,0,0);
    p.group.rotation.x=0;
    p.group.userData.gait.arms.forEach(a=>a.rotation.z=0);
  }
  prop.removeFromParent();
  prop.traverse(o=>{if(o.isMesh)o.geometry.dispose()});
  folly=null;
}
// Polly never joins the board's pickable meshes or changes a position.
const feathers=[0x239737,0x93d62d,0x08593c,0x117fd1,0xffd12d,0xff4332,0xfff3cf,0x241d21]
  .map(color=>new THREE.MeshStandardMaterial({color,roughness:.65}));
let pollyVisits=0;
function parrotAdvice(){
  const sayings=['Pretty Polly! Polly wants a queen!','Unconditional surrender! And a sunflower seed.',
    'Eleven moves ahead. Still waiting for your first good one.','Eight times eight times eight. Plenty of room to blunder!',
    'My generals are budgerigars. What’s your excuse?'];
  const i=pollyVisits++;
  if(checkNotice)return 'Squawk! Your crown is in check!';
  const endangered=pieces.filter(p=>p.alive&&p.side===turn&&attacked(p.coord,turn))
    .sort((a,b)=>prices[b.type]-prices[a.type]);
  if(endangered.length&&i%2){
    const p=endangered[0];
    return 'Mind your '+pieceNames[p.type].toLowerCase()+' on '+describe(p.coord)+'!';
  }
  return sayings[i%sayings.length];
}
function pollySays(){
  const line=parrotAdvice();
  jest('Polly · “'+line+'”');
  if(!spoken&&!heraldVoice)announce(line,true);
}
function visitPolly(now){
  const rooks=pieces.filter(p=>p.alive&&p.type==='rook'&&p.group.visible);
  const perch=rooks.sort((a,b)=>b.coord.z-a.coord.z||
    a.group.position.distanceTo(camera.position)-b.group.position.distanceTo(camera.position))[0];
  const landing=perch?worldPos(perch.coord):worldPos({x:0,y:0,z:activeLevel});
  if(perch)landing.y+=1.065;
  const prop=new THREE.Group(),head=new THREE.Group(),wings=[];
  effectGroup.add(prop);
  function oval(parent,colour,x,y,z,w,h,d){
    const part=mesh(new THREE.SphereGeometry(1,12,8),feathers[colour]);
    part.position.set(x,y,z);part.scale.set(w,h,d);parent.add(part);return part;
  }
  oval(prop,0,0,.32,0,.195,.275,.185).rotation.x=.29;
  oval(prop,1,0,.295,.084,.162,.204,.128);
  prop.add(head);head.position.set(0,.544,.064);
  oval(head,0,0,0,0,.187,.18,.18);
  oval(head,4,0,.085,.082,.14,.095,.102);
  oval(head,5,0,.048,.155,.114,.068,.064);
  oval(head,4,0,-.021,.199,.09,.078,.093);
  oval(head,7,0,-.057,.256,.052,.065,.036).rotation.x=.37;
  const jaw=oval(head,7,0,-.098,.193,.069,.043,.05);
  for(const s of [-1,1]){
    oval(head,6,s*.134,.003,.104,.052,.069,.06);
    oval(head,7,s*.151,.009,.139,.032,.039,.037);
    oval(head,6,s*.162,.025,.166,.012,.013,.012);
    oval(prop,7,s*.08,.042,.026,.034,.036,.083);
    for(const delta of [-1,1])oval(prop,7,s*.08+delta*.022,.018,.089,.014,.017,.046);
    const wing=new THREE.Group();prop.add(wing);wings.push(wing);
    wing.position.set(s*.139,.445,-.022);
    oval(wing,2,s*.04,-.124,-.054,.074,.182,.123).rotation.x=.44;
    for(let i=0;i<4;i++)oval(wing,[4,5,3,2][i],s*.06,-.145-i*.036,-.1-i*.04,.043,.104,.059).rotation.x=.68;
  }
  for(let i=-1;i<=1;i++)oval(prop,i===0?3:2,i*.061,.16,-.285,.047,.05,.26).rotation.x=-.48;
  const yaw=Math.atan2(camera.position.x-landing.x,camera.position.z-landing.z);
  const across=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
  folly={prop,level:activeLevel,start:now,polly:true};
  let greeted=false;
  folly.fly=t=>{
    const inbound=t<.25,outbound=t>.77;
    const flight=inbound?(1-t/.25)**2:outbound?((t-.77)/.23)**2:0;
    const flap=Math.sin(t*185);
    prop.position.copy(landing).addScaledVector(across,(inbound?-1:1)*flight*6);
    prop.position.y+=flight*2.7+.12*Math.abs(flap)*Math.min(1,flight*20)+.012*Math.sin(30*t);
    prop.rotation.y=yaw+(inbound||outbound?1.39*Math.min(1,flight*15):.36*Math.sin(20*t));
    prop.rotation.x=flight*.49;
    head.rotation.z=.38*Math.sin(t*19);
    head.rotation.x=.14*Math.sin(t*34);
    jaw.position.y=-.098-(t>.27&&t<.69?.046*Math.abs(Math.sin(t*71)):0);
    wings.forEach((wing,i)=>wing.rotation.z=(i?1:-1)*(.08+(1.36+flap)*Math.min(1,flight*36)));
    if(!greeted&&t>=.25){greeted=true;pollySays()}
  };
}
const idleTypes=['parrot','chicken','pawn','queen','parrot','king','bishop'];
let antic=0;
function antics(now){
  if(now>jestUntil)ui('jester').hidden=true;
  if(!started||interactionLocked||gameOver||mapOpen||!dominion.options.mischief||!tempo()||selected||scroll.open||ui('chronicle').open||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
    if(folly)clearFolly();
    return;
  }
  if(!folly&&now>=nextFolly){
    const type=idleTypes[antic++%idleTypes.length];
    if(type==='parrot'){visitPolly(now);folly.fly(0);return}
    const volunteers=pieces.filter(p=>p.alive&&p.coord.z===activeLevel&&p.type===type);
    const p=volunteers[Math.floor(Math.random()*volunteers.length)];
    const prop=new THREE.Group();
    folly={p,prop,start:now,level:activeLevel};
    function part(shape,mat,x,y,z){
      const o=mesh(shape,mat);o.position.set(x,y,z);prop.add(o);return o;
    }
    if(!p){
      effectGroup.add(prop);
      part(new THREE.SphereGeometry(.145,10,8),mats.ivory,0,.2,0).scale.x=1.36;
      part(new THREE.SphereGeometry(.096,8,6),mats.ivory,.13,.34,0);
      part(new THREE.ConeGeometry(.05,.13,5),mats.gold,.24,.335,0).rotation.z=-Math.PI/2;
      for(const z of [-.08,.08]){
        part(new THREE.SphereGeometry(.019,6,5),mats.obsidian,.16,.37,z);
        part(new THREE.BoxGeometry(.028,.16,.026),mats.gold,0,.08,z);
      }
      for(const x of [.08,.14,.19])part(new THREE.SphereGeometry(.04,6,5),ruby,x,.44,0);
      part(new THREE.ConeGeometry(.08,.27,5),mats.wood,-.19,.28,0).rotation.z=.8;
      const rows=Array.from({length:8},(_,y)=>y).sort((a,b)=>[...occupancy.values()].reduce((v,q)=>v+(q.coord.z===activeLevel?Number(q.coord.y===a)-Number(q.coord.y===b):0),0));
      folly.row=rows[0];jest('By royal decree, that hen has right of way.');
    }else{
      p.group.add(prop);
      if(type==='king'){
        part(new THREE.BoxGeometry(.02,.3,.03),mats.ivory,0,.55,.36);
        for(const y of [.4,.7])part(new THREE.CylinderGeometry(.048,.048,1,10),mats.gold,0,y,.36).rotation.z=Math.PI/2;
        for(let i=0;i<4;i++)part(new THREE.BoxGeometry(.7-.09*i,.014,.01),mats.wood,0,.48+i*.05,.38);
      }else if(type==='pawn'){
        part(new THREE.BoxGeometry(.058,.66,.03),mail,.03,.62,.34).rotation.z=-1.24;
        part(new THREE.BoxGeometry(.024,.23,.04),mats.gold,-.21,.54,.34);
        part(new THREE.BoxGeometry(.11,.075,.05),blueSilk,.04,.62,.38);
      }
    }
  }
  if(!folly)return;
  const {prop,p,level,start,row}=folly,t=(now-start)/(folly.polly?7600:4300);
  if(t>=1||activeLevel!==level)return clearFolly();
  if(folly.polly)return folly.fly(t);
  if(!p){
    prop.position.copy(worldPos({x:-1+9*t,y:row,z:level}));
    prop.position.y+=.078*Math.abs(Math.sin(t*35));prop.rotation.z=.16*Math.sin(t*35);
    prop.children[3].position.x=.09*Math.sin(t*35);prop.children[5].position.x=-prop.children[3].position.x;
  }else{
    const {arms,boots}=p.group.userData.gait;
    if(p.type==='king'){
      const width=.06+.94*Math.min(1,6*t,6*(1-t));
      prop.children[0].scale.x=44*width;prop.children.slice(1).forEach(o=>o.visible=width>.8);
      arms.forEach(a=>a.rotation.x=-1.5*width);p.group.rotation.x=.25*width;
    }else if(p.type==='pawn'){
      const x=Math.sin(t*25)*.21;
      prop.children[2].position.set(x,.62+.35*x,.38);arms[0].rotation.x=-1.4;arms[1].rotation.x=-1.7+x;arms[1].rotation.z=x*2;
    }else if(p.type==='queen'){
      boots[0].position.y=.075+.15*Math.abs(Math.sin(t*18));arms[1].rotation.z=.77;
    }else{arms[1].rotation.x=-2*wave(t);arms[1].rotation.z=-.75*wave(t);p.group.rotation.x=.28*wave(t)}
  }
}
function animate(now){
  requestAnimationFrame(animate);
  if(transition)fadeMusic(now);
  if(matchDialog.open)return;
  antics(now);
  const dt=clock.getElapsedTime();
  for(const p of pieces) if(p.alive&&!interactionLocked&&p!==selected) {
    p.group.position.y=worldPos(p.coord).y+Math.sin(dt*1.55+p.phase)*.025;
    p.group.rotation.z=Math.sin(dt*.8+p.phase)*.012;
  }
  for(let i=tweens.length-1;i>=0;i--){
    const tw=tweens[i],raw=skipScene?1:THREE.MathUtils.clamp((now-tw.start)/tw.duration,0,1);
    try{tw.update(tw.ease(raw))}
    catch(error){tweens.splice(i,1);tw.reject(error);continue}
    if(raw>=1){tweens.splice(i,1);tw.resolve();}
  }
  highlights.forEach((h,i)=>{h.mesh.rotation.z=dt*(h.move.capture?-1.5:1)+(i*.2);h.mesh.material.opacity=.58+Math.sin(dt*3+i)*.22;});
  if(!interactionLocked)controls.update();
  if(!canvas.hidden)activeRenderer()?.render(scene,camera);
}

const ui=id=>document.querySelector('#'+id);
ui('polly').onclick=()=>{
  if(interactionLocked||gameOver||computerTurn())return;
  toolsPanel(false);clearFolly();
  if(mapOpen||selected||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
    pollySays();return;
  }
  visitPolly(performance.now());folly.fly(0);
};
const profiles={
  local:'Two players share this device. Ivory moves first.',
  Squire:'A beginner who often overlooks captures.',
  Knight:'Pursues material and looks for promotions.',
  General:'Checks for danger, protects valuable pieces and seeks checkmate.',
  Emperor:'Compares promising moves against the strongest immediate replies.'
};
let opponent='local',human='white',ply=0,started=false,thinking=false;
const computerTurn=()=>opponent!=='local'&&turn!==human;
const opposite=s=>s==='white'?'black':'white';
const prices={pawn:1,knight:3,bishop:4,rook:5,queen:10,king:18};
function candidates(side){
  const list=[];
  for(const p of pieces){
    if(!p.alive||p.side!==side)continue;
    for(const m of legalMoves(p)){
      const centre=({x,y,z})=>Math.abs(x-3.5)+Math.abs(y-3.5)+Math.abs(z-(boardCount-1)/2);
      const gain=m.endsEmpire?10000:(m.capture?prices[m.capture.type]:0)+(m.heir?prices.king:0)+(m.promotion?9:0);
      const position=(centre(p.coord)-centre(m.coord))*.09+(m.castle?.7:0)
        +(p.type==='pawn'?(m.coord.y-p.coord.y)*(side==='white'?1:-1)*.11:0);
      list.push({p,m,gain,score:gain+position+Math.random()*.16});
    }
  }
  return list;
}
// Apply only rule state while evaluating a hypothetical move, then undo it.
function examine({p,m},evaluate){
  const old=occupancy,oldEP=enPassant,from=p.coord,moved=p.hasMoved,type=p.type;
  const rookFrom=m.rook?.coord,rookMoved=m.rook?.hasMoved;
  let successor;
  occupancy=new Map(old);
  try{
    occupancy.delete(coordKey(from));
    if(m.capture){m.capture.alive=false;occupancy.delete(coordKey(m.capture.coord))}
    if(m.heir){
      m.heir.alive=false;occupancy.delete(coordKey(m.heir.coord));
      successor=court(m.capture.side)[0];
      if(successor)successor.emperor=true;
    }
    if(m.rook){
      occupancy.delete(coordKey(rookFrom));m.rook.coord=m.rookTo;m.rook.hasMoved=true;
      occupancy.set(coordKey(m.rookTo),m.rook);
    }
    p.coord=m.coord;p.hasMoved=true;
    if(m.promotion)p.type='queen';
    occupancy.set(coordKey(p.coord),p);
    enPassant=passRight(p,from);
    return evaluate();
  }finally{
    occupancy=old;enPassant=oldEP;p.coord=from;p.hasMoved=moved;p.type=type;
    if(m.capture)m.capture.alive=true;
    if(m.heir)m.heir.alive=true;
    if(successor)successor.emperor=false;
    if(m.rook){m.rook.coord=rookFrom;m.rook.hasMoved=rookMoved}
  }
}
function passRight(p,from){
  return p.type==='pawn'&&Math.abs(from.y-p.coord.y)===2?{pawn:p,square:{...from,y:(from.y+p.coord.y)/2}}:null;
}
function decide(){
  const list=candidates(turn);
  const victory=list.find(option=>option.m.endsEmpire);
  if(victory)return victory;
  const random=()=>list[Math.floor(Math.random()*list.length)];
  if(opponent==='Squire'&&Math.random()<.78)return random();
  const best=(a,b)=>b.score-a.score;
  list.sort(best);
  if(opponent==='Squire'||opponent==='Knight')return list[0];
  const enemy=opposite(turn),master=opponent==='Emperor';
  const ruler=court(enemy);
  for(const option of list){
    const {p,m}=option;
    const cost=prices[p.type];
    const danger=attacked(p.coord,turn);
    examine(option,()=>{
      if(danger)option.score+=cost*.33;
      if(attacked(m.coord,turn))option.score-=prices[p.type]*(master?.32:.83);
      const rivals=m.capture?.type==='king'?court(enemy):ruler;
      if(rivals.length===1&&attacked(rivals[0].coord,enemy)){
        option.score+=positionStatus(enemy).playable?1.2:10000;
      }
    });
  }
  list.sort(best);
  if(!master||list[0]?.score>9000)return list[0];
  const shortlist=list.slice(0,empire?8:16);
  for(const option of shortlist)examine(option,()=>{
    const replies=candidates(enemy);
    if(!replies.length){option.score=0;return}
    let loss=0;
    for(const reply of replies.sort(best).slice(0,12)){
      const value=examine(reply,()=>{
        const exposed=attacked(reply.p.coord,enemy);
        const ours=court(turn);
        const checked=ours.length===1&&attacked(ours[0].coord,turn);
        if(checked&&!positionStatus(turn).playable)return 10000;
        return reply.gain-(exposed?prices[reply.p.type]*.58:0)+(checked?1:0);
      });
      loss=Math.max(loss,value);
    }
    option.score-=loss;
  });
  return shortlist.sort(best)[0];
}
function schedule(){
  if(!started||interactionLocked||thinking||gameOver||!computerTurn()||matchDialog.open||scroll.open||ui('chronicle').open)return;
  thinking=true;
  statusTitle.textContent=opponent+' is thinking…';
  setTimeout(()=>{
    thinking=false;
    if(interactionLocked||matchDialog.open||scroll.open||ui('chronicle').open||ui('mixer').open||dialog.open||gameOver||!computerTurn())return;
    const option=decide();
    if(option){selectPiece(option.p);executeMove(option.m)}
  },550);
}

const saveKey='chess-imperium.v1';
let logbook=[],allowUndo=true,reviewing=false,endReview=false,replayPromotion=null,performanceChoice={};
// A position in the chronicle uses one integer per piece: nine bits for
// the square, then three for type, plus side, moved and emperor flags.
const kinds=['pawn','rook','knight','bishop','queen','king'];
function packPiece(p){
  const {x,y,z}=p.coord;
  return x|(y<<3)|(z<<6)|(kinds.indexOf(p.type)<<9)|(p.side==='black'?4096:0)|
    (p.hasMoved?8192:0)|(p.emperor?16384:0);
}
function unpackPiece(code){
  return {coord:{x:code&7,y:(code>>3)&7,z:(code>>6)&7},type:kinds[(code>>9)&7],
    side:code&4096?'black':'white',hasMoved:!!(code&8192),emperor:!!(code&16384)};
}
function pastPosition(s,index){
  const entry=s.logbook[index];
  return {...s,turn:entry.side,ply:s.ply-s.logbook.length+index,activeLevel:entry.level,
    army:entry.position.map(unpackPiece),ep:entry.ep,last:entry.last};
}
function validBook(s){
  if(typeof s.allowUndo!=='boolean'||!Array.isArray(s.logbook)||s.logbook.length>s.ply)return false;
  const onBoard=c=>c&&[c.x,c.y,c.z].every(Number.isInteger)&&inside(c,s.boardCount);
  return s.logbook.every((e,i)=>{
    if(!e||!onBoard(e.from)||!onBoard(e.to)||typeof e.description!=='string'||
      !Array.isArray(e.position)||e.position.length>32*s.setCount||
      !e.position.every(n=>Number.isInteger(n)&&n>=0&&n<32768)||
      (e.promotion!==null&&!['queen','rook','knight','bishop'].includes(e.promotion))||
      (e.capture!==null&&!kinds.includes(e.capture))||typeof e.alternate!=='boolean'||
      !Number.isFinite(e.quip)||e.side!==((s.logbook.length-i)%2?opposite(s.turn):s.turn))return false;
    const position=pastPosition(s,i);
    return valid({...position,version:2})&&position.army.some(p=>p.side===e.side&&coordKey(p.coord)===coordKey(e.from));
  });
}
function undoIndex(){
  if(stage&&gameOver)return -1;
  if(!allowUndo)return -1;
  for(let i=logbook.length-1;i>=0;i--)if(opponent==='local'||logbook[i].side===human)return i;
  return -1;
}
function undoMove(){
  const i=undoIndex();
  if(i<0||interactionLocked)return;
  const restored=pastPosition(snapshot(),i);
  if(gameOver)dominion.retract(battleId);
  restored.logbook=logbook.slice(0,i);
  ui('chronicle').close();
  silenceScene();
  logbook=restored.logbook;
  loadPosition(restored);report();describePosition(restored);
  syncView();markLevel(activeLevel);applyOpacity();
  save();focusBoard();battleMusic();schedule();
  info.textContent='Move undone · '+sideNames[turn]+' to move';
}
const scroll=ui('manuscript');
function ink(parent,tag,text,cls=''){
  const node=document.createElement(tag);
  node.className=cls;node.textContent=text;parent.append(node);return node;
}
function identity(p){
  return p.house!=null?royalName(p):pieceNames[p.type]+' of '+p.origin;
}
function openCourt(){
  const {all}=muster(logbook,snapshot().army,ply);
  const win=gameOver&&positionStatus(turn).check;
  const decisive=win&&all.find(p=>p.lastTurn===ply);
  if(decisive)decisive.points+=prices.king;
  const result=win?sideNames[opposite(turn)]+' victorious':gameOver?'Stalemate':'The Imperial Court';
  ui('scroll-title').textContent=result;
  ui('reward').hidden=!stage;
  ui('reward').textContent=stage?stage.name+' · '+(prize||stage.foe):'';
  ui('to-court').textContent=stage?'Campaign map':'War Room';
  ui('inscription').textContent=describeLayout(boardCount,setCount)+' · '+ply+(ply===1?' turn':' turns')+
    (ply>logbook.length?' · Record begins on turn '+(ply-logbook.length+1):'');
  const honours=ui('honours'),tree=ui('dynasties'),losses=ui('casualties');
  for(const node of [honours,tree,losses])node.replaceChildren();
  for(const [label,key,units] of [['Most valuable piece','points','points'],['Greatest executioner','kills','taken'],['Longest reign','reign','turns']]){
    const best=all.reduce((a,b)=>a[key]>=b[key]?a:b);
    const medal=ink(honours,'div','');
    ink(medal,'small',label);
    const ties=all.filter(p=>p[key]===best[key]);
    const unit=best[key]===1?units.replace(/s$/,''):units;
    const names=ties.slice(0,2).map(identity).join(' & ')+(ties.length>2?' +'+(ties.length-2):'');
    ink(medal,'strong',best[key]?names:'—');
    ink(medal,'span',best[key]?(ties.length>1?'Shared':sideNames[best.side])+' · '+best[key]+' '+unit:'Awaiting distinction');
  }
  for(const side of ['white','black']){
    const column=ink(tree,'section','');
    const order=court(side).sort((a,b)=>Number(!!b.emperor)-Number(!!a.emperor));
    ink(column,'h3',sideNames[side]+' · '+order.length+'/'+setCount);
    const kin=all.filter(p=>p.side===side&&p.house!=null);
    const herald=(parent,member)=>{
      const arms=heraldry(member.side,member.house);
      const seal=ink(parent,'span',arms.mark,'seal');
      seal.style.backgroundColor=arms.colour;
    };
    if(!order.length)ink(column,'p','The imperial line has fallen.');
    order.forEach((king,i)=>{
      const row=ink(column,'div','','claim');
      herald(row,king);
      const detail=ink(row,'div','');
      ink(detail,'strong',i===0?title(king):(i===1?'Heir · ':'No. '+i+' · ')+royalName(king));
      ink(detail,'span',describe(king.coord)+(win&&side===turn?' · Defeated':attacked(king.coord,side)?' · Under attack':''));
    });
    ink(column,'h4','Family tree');
    function branch(parent,i){
      const member=kin[i];if(!member)return;
      const node=ink(parent,'div','','branch');
      ink(node,'span',royalName(member)+(member.fell?' † '+member.fate+' · turn '+member.fell:''),member.fell?'fallen':'');
      branch(node,2*i+1);branch(node,2*i+2);
    }
    branch(column,0);
    const tally=ink(losses,'section','');
    const dead=all.filter(p=>p.side===side&&p.fell).sort((a,b)=>a.fell-b.fell);
    const total=setCount*16-pieces.filter(p=>p.side===side&&p.alive).length;
    ink(tally,'h3',sideNames[side]+' · '+total+' lost');
    if(!total)ink(tally,'p','No casualties');
    if(total>dead.length)ink(tally,'p',(total-dead.length)+' before the surviving record');
    for(const p of dead){
      const row=ink(tally,'div','','loss');
      ink(row,'strong',p.fell+' · '+identity(p));
      ink(row,'span',p.fate+' at '+p.place+' · '+identity(p.by));
    }
  }
  ui('rematch').hidden=!gameOver;
  ui('scroll-replay').disabled=!logbook.length||!activeRenderer();
  scroll.showModal();ui('parchment').scrollTop=0;
}
ui('lineage').onclick=()=>afterMove(openCourt);
ui('close-scroll').onclick=()=>scroll.close();
ui('scroll-book').onclick=()=>{scroll.close();openBook()};
ui('scroll-replay').onclick=()=>{scroll.close();review(logbook.map((_,i)=>i),true)};
ui('to-court').onclick=()=>{scroll.close();menu();if(stage)dominion.campaign()};
ui('rematch').onclick=()=>{
  if(!window.confirm('Replace this battle with a fresh match using the same settings?'))return;
  scroll.close();
  if(!stage){
    setupLayout(boardCount,setCount);ui('opponent').value=opponent;ui('army').value=human;
    ui('allow-undo').checked=allowUndo;
  }
  launch(null,stage);
};
scroll.addEventListener('close',schedule);
function displayBook(){
  const stats=ui('stats'),list=ui('moves');
  stats.replaceChildren();list.replaceChildren();
  const remaining=side=>pieces.filter(p=>p.alive&&p.side===side).length;
  const count=(side,field)=>logbook.filter(e=>e.side===side&&e[field]).length;
  const rows=[
    ['Moves',side=>side==='white'?Math.ceil(ply/2):Math.floor(ply/2)],
    ['Captures',side=>setCount*16-remaining(opposite(side))],
    ['Casualties',side=>setCount*16-remaining(side)],
    ['Promotions',side=>count(side,'promotion')],
    ['Surviving royals',side=>court(side).length+' / '+setCount],
    ['Pieces left',remaining]
  ];
  for(const [label,value] of rows){
    const row=document.createElement('tr');
    for(const text of [label,value('white'),value('black')]){
      const cell=document.createElement('td');cell.textContent=text;row.append(cell);
    }
    stats.append(row);
  }
  const filtered=ui('captures-only').checked;
  let visible=0;
  for(let i=logbook.length-1;i>=0;i--){
    const entry=logbook[i];
    if(filtered&&!entry.capture)continue;
    visible++;
    const row=document.createElement('li'),label=document.createElement('span'),button=document.createElement('button');
    label.textContent=(ply-logbook.length+i+1)+'. '+entry.description;
    if(entry.capture)row.className='taken';
    button.textContent='Replay';
    button.disabled=!activeRenderer();
    button.onclick=()=>review([i]);
    row.append(label,button);list.append(row);
  }
  const notes=[];
  if(stage&&gameOver)notes.push('This campaign result is recorded. Choose Rematch to fight again.');
  if(!visible)notes.push(filtered?'No recorded captures yet.':'No recorded moves yet.');
  if(ply>logbook.length)notes.push('Replay, undo and promotions cover moves since the older save was loaded.');
  if(!allowUndo)notes.push('Undo was disabled at setup.');
  ui('book-note').textContent=notes.join(' ');
  ui('undo').textContent=opponent==='local'?'Undo last move':'Undo my turn';
  ui('undo').disabled=undoIndex()<0;
  ui('replay-all').disabled=!visible||!activeRenderer();
  ui('replay-all').textContent=filtered?'Replay captures':'Replay all';
}
function openBook(){
  displayBook();
  ui('chronicle').showModal();
  ui('moves').scrollTop=0;
}
function stopReview(){endReview=true;skip()}
async function review(indices,fromCourt=false){
  if(reviewing||interactionLocked||!indices.length)return;
  const live=snapshot(),eye=camera.position.clone(),focus=controls.target.clone();
  const wasSolo=solo,wasMap=mapOpen,wasTools=!ui('tactics').hidden;
  reviewing=interactionLocked=true;endReview=false;controls.enabled=false;
  ui('chronicle').close();ui('tactics').hidden=true;
  ui('stop-replay').hidden=false;skipButton.hidden=false;
  solo=mapOpen=false;showMap(false);silenceScene();
  let lastIndex=-2,failed=false;
  try{
    for(const i of indices){
      if(endReview)break;
      const entry=logbook[i];
      if(i!==lastIndex+1){
        loadPosition({...pastPosition(live,i),logbook:logbook.slice(0,i)});
        report();filterLevel();applyOpacity();
      }
      const actor=occupancy.get(coordKey(entry.from));
      // Older records used single captures even when the Emperor fell.
      const move=actor&&legalMoves(actor,!entry.doubleFall).find(m=>coordKey(m.coord)===coordKey(entry.to));
      if(!move||actor.side!==entry.side||!!move.promotion!==!!entry.promotion)throw Error('Invalid recorded move');
      selected=actor;performanceChoice=entry;replayPromotion=entry.promotion;
      ui('stop-replay').textContent='End replay · '+(live.ply-logbook.length+i+1)+' / '+live.ply;
      turnLabel.textContent='Replay · '+sideNames[entry.side];
      lastAction.textContent=entry.description;
      await playMove(move);
      ply++;lastIndex=i;
      applyOpacity();battleMusic();
    }
  }catch(error){
    failed=true;
    console.error('Replay interrupted',error);
    tweens.length=0;effectGroup.clear();effectGroup.add(marker);
  }finally{
    silenceScene();replayPromotion=null;
    skipButton.hidden=ui('stop-replay').hidden=ui('pageant').hidden=true;
    viewport.classList.toggle('ceremony',false);
    solo=wasSolo;mapOpen=wasMap;
    loadPosition(live);report();describePosition(live);
    camera.position.copy(eye);controls.target.copy(focus);camera.lookAt(focus);
    reviewing=interactionLocked=false;controls.enabled=true;
    syncView();markLevel(activeLevel);applyOpacity();toolsPanel(wasTools);battleMusic();
    const action=pendingAction;pendingAction=null;
    if(action){action();schedule()}
    else{
      if(fromCourt&&!failed)openCourt();else openBook();
      if(failed)ui('book-note').textContent='Replay interrupted. Your match is unchanged.';
    }
  }
}
ui('history').onclick=()=>afterMove(openBook);
ui('close-book').onclick=()=>ui('chronicle').close();
ui('chronicle').addEventListener('close',schedule);
ui('captures-only').onchange=displayBook;
ui('undo').onclick=undoMove;
ui('stop-replay').onclick=stopReview;
ui('replay-all').onclick=()=>review(logbook.map((_,i)=>i).filter(i=>!ui('captures-only').checked||logbook[i].capture));
function snapshot(){
  return {version:3,battleId,chapter:stage?.i??null,finished:gameOver,boardCount,setCount,empire,opponent,human,turn,ply,activeLevel,allowUndo,logbook,
    army:pieces.filter(p=>p.alive).map(({type,side,coord,emperor,hasMoved})=>
      ({type,side,coord,emperor:!!emperor,hasMoved:!!hasMoved})),
    ep:enPassant?.pawn.coord||null,last:lastAction.textContent};
}
function savedLayout(s){
  return s.version===1?{boardCount:8,setCount:s.empire?8:1}:s;
}
function valid(s){
  if(!s||![1,2,3].includes(s.version))return false;
  const {boardCount:boards,setCount:sets}=savedLayout(s);
  if(!deployment(boards,sets)||s.empire!==(sets>1)||!Object.hasOwn(profiles,s.opponent)||
    !['white','black'].includes(s.human)||!['white','black'].includes(s.turn)||
    !Number.isSafeInteger(s.ply)||s.ply<0||!Number.isInteger(s.activeLevel)||s.activeLevel<0||s.activeLevel>=boards||
    !Array.isArray(s.army)||s.army.length>sets*32||typeof s.last!=='string')return false;
  const seen=new Set();
  for(const p of s.army){
    if(!p?.coord||![p.coord.x,p.coord.y,p.coord.z].every(Number.isInteger)||!inside(p.coord,boards)||
      !Object.hasOwn(prices,p.type)||!['white','black'].includes(p.side)||typeof p.hasMoved!=='boolean'||
      typeof p.emperor!=='boolean'||(p.emperor&&p.type!=='king')||seen.has(coordKey(p.coord)))return false;
    seen.add(coordKey(p.coord));
  }
  if(s.ep&&!s.army.some(p=>p.type==='pawn'&&p.side!==s.turn&&coordKey(p.coord)===coordKey(s.ep)))return false;
  if(s.version===3&&!validBook(s))return false;
  return ['white','black'].every(side=>{
    const royals=s.army.filter(p=>p.side===side&&p.type==='king');
    if(!royals.length&&s.empire&&side===s.turn&&s.version===3){
      const last=s.logbook.at(-1);
      if(last?.doubleFall!==true||last.capture!=='king')return false;
      const before=last.position.map(unpackPiece).filter(p=>p.side===side&&p.type==='king');
      return before.length===2&&before.some(p=>p.emperor&&coordKey(p.coord)===coordKey(last.to));
    }
    return royals.length>=1&&royals.length<=sets&&royals.filter(p=>p.emperor).length===Number(s.empire);
  });
}
let stage=null,battleId='',prize='';
const dominion=window.Dominion({
  ui,ink,readStage:stored,exportStage:downloadPosition,
  startStage:(chapter,s)=>launch(s,chapter),
  openRules:()=>dialog.showModal(),
  settings:options=>{
    if(renderer)renderer.shadowMap.enabled=options.shadows&&!empire;
    if(!options.mischief)clearFolly();
  }
});
function matchesStage(s,c){
  return !!c&&s.chapter===c.i&&s.boardCount===c.boards&&s.setCount===c.sets&&s.opponent===c.ai&&s.human==='white';
}
function recordResult(){
  const winner=positionStatus(turn).check?opposite(turn):null;
  const us=opponent==='local'?'white':human;
  const losses=side=>16*setCount-pieces.filter(p=>p.alive&&p.side===side).length;
  prize=dominion.finish({id:battleId,chapter:stage?.i??null,opponent,turns:ply,boards:boardCount,sets:setCount,
    perspective:sideNames[us],result:!winner?'Draw':opponent==='local'?sideNames[winner]+' wins':winner===us?'Victory':'Defeat',
    lost:losses(us),taken:losses(opposite(us)),pair:logbook.some(e=>e.side===us&&e.doubleFall)});
}
function slot(chapter){return chapter==null?saveKey:'imperium.campaign.'+chapter}
function stored(chapter=null){
  try{
    const s=JSON.parse(localStorage.getItem(slot(chapter)));
    if(!valid(s))return null;
    if(chapter!=null&&!matchesStage(s,dominion.chapters[chapter]))return null;
    return s;
  }catch{return null}
}
function save(){
  if(!started||interactionLocked)return false;
  try{localStorage.setItem(slot(stage?.i),JSON.stringify(snapshot()));return true}
  catch{info.textContent='Storage unavailable · Download save in Menu';return false}
}
function download(){
  const s=started&&!matchDialog.open?snapshot():stored();
  downloadPosition(s);
}
function downloadPosition(s){
  if(!s)return;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(s)],{type:'application/json'}));
  a.download='Chess-Imperium-'+(s.chapter==null?'':'Chapter-'+(s.chapter+1)+'-')+s.ply+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function describeLayout(boards,sets){
  return boards+(boards===1?' board':' boards')+' · '+sets+(sets===1?' set':' sets');
}
function previewLayout(){
  const boards=Number(ui('boards').value),sets=Number(ui('sets').value);
  const filled=deployment(boards,sets);
  const preview=ui('deployment');
  preview.replaceChildren();
  for(let z=0;z<boards;z++){
    const level=document.createElement('span');
    level.textContent=String(z+1);
    if(filled.includes(z))level.className='occupied';
    preview.append(level);
  }
  ui('formation-summary').textContent=(sets>1?'Empire':'Classic')+' · '+sets*16+' pieces per side\n'+
    (sets===1?'Starts on board 1':'Starting boards '+filled.map(z=>z+1).join(', '));
}
function setupLayout(boards,preferred){
  ui('boards').value=String(boards);
  const selector=ui('sets');
  selector.replaceChildren();
  let choice=1;
  for(let n=1;n<=boards;n++){
    if(!deployment(boards,n))continue;
    const option=document.createElement('option');
    option.value=option.textContent=String(n);
    selector.append(option);
    if(n<=preferred)choice=n;
  }
  selector.value=String(choice);
  previewLayout();
}
ui('boards').onchange=()=>setupLayout(Number(ui('boards').value),Number(ui('sets').value));
ui('sets').onchange=previewLayout;
function configure(){
  ui('army').disabled=ui('opponent').value==='local';
  ui('brief').textContent=profiles[ui('opponent').value];
}
function menu(){
  if(interactionLocked)return;
  clearFolly();
  const s=stored();
  ui('resume').hidden=!s;
  ui('back-game').hidden=!started;
  ui('export').hidden=!s;
  if(s){
    const layout=savedLayout(s);
    ui('resume').textContent='Resume '+describeLayout(layout.boardCount,layout.setCount)+' · '+(s.opponent==='local'?'Two players':s.opponent)+' · '+s.ply+(s.ply===1?' turn':' turns');
  }
  ui('storage').textContent=s?'Starting a skirmish replaces this skirmish save. Campaign progress is separate.':'Skirmishes and campaign encounters save separately in this browser.';
  configure();
  silenceScene();
  if(started)music('score');
  dominion.home();
  matchDialog.showModal();
  matchDialog.scrollTop=0;
}
function launch(s,chapter=null){
  if(interactionLocked)return;
  const layout=s?savedLayout(s):chapter?{boardCount:chapter.boards,setCount:chapter.sets}:{boardCount:Number(ui('boards').value),setCount:Number(ui('sets').value)};
  if(!deployment(layout.boardCount,layout.setCount))return;
  clearFolly();
  stage=chapter;prize='';
  battleId=typeof s?.battleId==='string'?s.battleId:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  ui('battle-name').textContent=stage?stage.name:'The Road to Dominion';
  ui('orders').hidden=!stage;
  ui('orders').textContent=stage?'House '+dominion.profile.house+' against '+stage.foe:'';
  blueSilk.color.set(stage?dominion.arms().colour:0x154591);
  redSilk.color.set(stage?stage.colour:0xad213a);
  boardCount=layout.boardCount;setCount=layout.setCount;
  empire=setCount>1;
  layers.forEach(b=>b.hidden=Number(b.dataset.layer)>=boardCount);
  ui('spacing').disabled=boardCount===1;
  opponent=stage?stage.ai:s?s.opponent:ui('opponent').value;
  human=stage?'white':s?s.human:ui('army').value;
  logbook=s?.version===3?s.logbook:[];
  ui('captures-only').checked=false;
  allowUndo=stage?true:s?s.allowUndo!==false:!!ui('allow-undo').checked;
  if(!stage)ui('allow-undo').checked=allowUndo;
  loadPosition(s);
  started=true;matchDialog.close();
  antic=0;nextFolly=performance.now()+3500;
  ui('mode').title=(empire?'Empire':'Classic')+' · '+describeLayout(boardCount,setCount);
  ui('tactics').hidden=true;ui('tools').setAttribute('aria-expanded','false');
  if(!stage){
    setupLayout(boardCount,setCount);
    ui('opponent').value=opponent;ui('army').value=human;
  }
  restoreView();report();markLevel(activeLevel);
  describePosition(s);
  drawMap();save();focusBoard();battleMusic();schedule();
}
function loadPosition(s){
  clearHighlights();marker.visible=false;
  for(const p of pieces)p.group.traverse(o=>{if(o.isMesh&&o.geometry!==shoeShape)o.geometry.dispose()});
  pieceGroup.clear();pieces.length=0;pickables.length=0;occupancy.clear();
  ui('confirm').textContent='Select';
  turn=s?.turn||'white';ply=s?.ply||0;
  activeLevel=s?.activeLevel||0;
  cursor={x:0,y:0,z:activeLevel};
  enPassant=null;gameOver=false;checkNotice='';
  royals.hidden=!empire;
  ensure3D();
  if(renderer)renderer.shadowMap.enabled=!empire&&dominion.options.shadows;
  if(empire)openingCamera.set(-5-(boardCount-1)*3/7,12,-12-boardCount);
  else openingCamera.set(-5,12,-13);
  if(opponent!=='local'&&human==='black'){
    openingCamera.x*=-1;openingCamera.z*=-1;
  }
  if(s){
    const roster=muster(s.logbook||[],s.army,s.ply);
    for(const [index,data] of s.army.entries()){
      const p=addPiece(data.type,data.side,data.coord,roster.living[index]?.house);
      p.hasMoved=data.hasMoved;
      if(data.emperor)crown(p);
    }
    if(s.ep){
      const p=occupancy.get(coordKey(s.ep));
      enPassant={pawn:p,square:{...p.coord,y:p.coord.y+(p.side==='white'?-1:1)}};
    }
  }else setupPieces();
}
function describePosition(s){
  const state=positionStatus(turn);
  gameOver=!state.playable;
  checkNotice=state.check&&state.king?'Check · '+describe(state.king.coord):'';
  updateTurnUI();
  if(gameOver)turnLabel.textContent=state.check?'Checkmate · '+sideNames[opposite(turn)]+' wins':'Stalemate · Draw';
  statusTitle.textContent=gameOver?turnLabel.textContent:checkNotice||sideNames[turn]+' to move';
  statusCopy.textContent=opponent==='local'?'Local match · Select a piece.':'You command the '+sideNames[human]+' against the '+opponent+'.';
  lastAction.textContent=s?.last||'Ivory moves first · Select a piece to begin.';
  info.textContent=gameOver?'Match concluded':'Use ‹ › or [ ] to browse pieces';
}
const opacity=Array(8).fill(100);
const overlays=new THREE.Group();
scene.add(overlays);
const warning=new THREE.MeshBasicMaterial({color:0xff3845,opacity:.42,transparent:true,depthWrite:false,side:THREE.DoubleSide});
const tile=new THREE.PlaneGeometry(.88,.88);
const trail=new THREE.LineBasicMaterial({color:0xffdb85,transparent:true,opacity:.85,depthTest:false});
const materials=new Map();
function fade(group,value){
  group.traverse(o=>{
    if(!o.material)return;
    const base=o.userData.originalMaterial??=o.material;
    if(value===100){o.material=base;return}
    const key=base.uuid+'-'+value;
    if(!materials.has(key)){
      const mat=base.clone();mat.transparent=true;mat.depthWrite=false;mat.opacity=base.opacity*value/100;
      materials.set(key,mat);
    }
    o.material=materials.get(key);
  });
}
function applyOpacity(){
  for(const g of boardGroup.children)if(g.userData.layer!==undefined)fade(g,opacity[g.userData.layer]);
  for(const p of pieces)if(p.alive)fade(p.group,opacity[p.coord.z]);
}
const recentInk=new THREE.MeshBasicMaterial({color:0x55caff,transparent:true,opacity:.78,side:THREE.DoubleSide,depthWrite:false});
const recentRing=new THREE.RingGeometry(.39,.46,28);
const ghostInk=new THREE.MeshBasicMaterial({color:0xa2ffed,transparent:true,opacity:.36,depthWrite:false});
let ghost=null;
function previewMove(move){
  if(ghost)ghost.visible=false;
  if(!move||!selected||interactionLocked||mapOpen)return;
  if(!ghost){
    ghost=createPieceModel(selected.type,selected.side);
    ghost.traverse(o=>{if(o.isMesh){o.material=ghostInk;o.castShadow=false}});
    ghost.scale.setScalar(.85);ghost.rotation.y=selected.group.rotation.y;
    effectGroup.add(ghost);
  }
  ghost.visible=true;ghost.position.copy(worldPos(move.coord));
  ghost.position.y+=move.capture ? .96 : .11;
}
canvas.addEventListener('pointermove',e=>{
  if(!selected||e.buttons||mapOpen||interactionLocked)return previewMove(null);
  pointerCoords(e);raycaster.setFromCamera(pointer,camera);
  const target=raycaster.intersectObjects(pickables,false).find(h=>h.object.visible&&
    (h.object.userData.move||h.object.userData.piece?.group.visible))?.object.userData;
  previewMove(target?.move||highlights.find(h=>h.move.capture&&h.move.capture===target?.piece)?.move);
});
canvas.addEventListener('pointerleave',()=>previewMove(null));
function recent(c){
  const last=logbook.at(-1);
  return last&&(coordKey(c)===coordKey(last.from)||coordKey(c)===coordKey(last.to));
}
function intelligence(){
  const alert=ui('peril'),signals=[];
  for(const side of ['white','black']){
    const royals=court(side),king=royals.find(p=>p.emperor),heir=royals.find(p=>!p.emperor);
    if(king&&heir&&attacked(king.coord,side))signals.push(royalName(king)+' at risk with heir '+royalName(heir));
  }
  alert.hidden=!signals.length||gameOver;alert.textContent=signals.join(' · ');
  ui('lineage').classList.toggle('danger',!alert.hidden);
  ui('lineage').title=alert.hidden?'Royal households and honours':alert.textContent;
  if(ui('tactics').hidden)return;
  const total=side=>pieces.reduce((v,p)=>v+(p.alive&&p.side===side?prices[p.type]:0),0);
  const w=total('white'),b=total('black');
  const balance=ui('balance');balance.replaceChildren();
  ink(balance,'strong',w===b?'Level on material':(w>b?'Ivory':'Obsidian')+' +'+Math.abs(w-b));
  const bar=ink(balance,'div','','strength');
  ink(bar,'div','').style.width=(100*w/(w+b||1))+'%';
  ink(balance,'span','Ivory '+w+'  /  Obsidian '+b);
  const danger=ui('endangered');danger.replaceChildren();
  for(const message of signals)ink(danger,'strong',message);
  const exposed=pieces.filter(p=>p.alive&&p.side===turn&&attacked(p.coord,turn))
    .sort((a,b)=>prices[b.type]-prices[a.type]);
  ink(danger,'p',sideNames[turn]+' under attack · '+exposed.length);
  for(const p of exposed){
    const button=ink(danger,'button',title(p)+' · '+describe(p.coord));
    button.onclick=()=>{if(!interactionLocked&&!gameOver&&!computerTurn())selectPiece(p)};
  }
}
function overlay(){
  for(const o of overlays.children)if(o.isLine)o.geometry.dispose();
  overlays.clear();
  if(interactionLocked)return;
  const last=logbook.at(-1);
  if(last)for(const c of [last.from,last.to]){
    if(solo&&c.z!==activeLevel)continue;
    const ring=new THREE.Mesh(recentRing,recentInk);
    ring.position.copy(worldPos(c));ring.position.y+=.045;ring.rotation.x=-Math.PI/2;
    overlays.add(ring);
  }
  if(ui('threats').checked)for(let x=0;x<8;x++)for(let y=0;y<8;y++){
    const c={x,y,z:activeLevel};
    if(!attacked(c,turn))continue;
    const square=new THREE.Mesh(tile,warning);
    square.rotation.x=-Math.PI/2;square.position.copy(worldPos(c));square.position.y+=.04;
    overlays.add(square);
  }
  if(selected&&ui('paths').checked){
    const focus=highlights.find(h=>marker.visible&&coordKey(cursor)===coordKey(h.move.coord));
    const points=[];
    for(const h of focus?[focus]:highlights){
      const a=worldPos(selected.coord),b=worldPos(h.move.coord);
      a.y+=.21;b.y+=.12;
      if(selected.type==='knight'){
        const mid=a.clone().lerp(b,.5);mid.y+=.7;
        points.push(a,mid,mid,b);
      }else points.push(a,b);
    }
    if(points.length){
      const line=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points),trail);
      line.renderOrder=9;overlays.add(line);
    }
  }
}
function drawAtlas(){
  ui('opacity-label').textContent='Level '+(activeLevel+1)+' opacity · '+opacity[activeLevel]+'%';
  ui('opacity').value=opacity[activeLevel];
  overlay();
  if(!interactionLocked)intelligence();
  if(ui('tactics').hidden||interactionLocked)return;
  const atlas=ui('atlas');atlas.replaceChildren();
  const targets=new Set(highlights.map(h=>coordKey(h.move.coord)));
  for(let z=0;z<boardCount;z++){
    const b=document.createElement('button'),grid=document.createElement('span');
    b.textContent='L'+(z+1);b.className=z===activeLevel?'current':'';
    b.title='Focus level '+(z+1);
    for(let y=7;y>=0;y--)for(let x=0;x<8;x++){
      const c={x,y,z},key=coordKey(c),p=occupancy.get(key),cell=document.createElement('i');
      cell.className=[p?.side,p?.emperor?'crowned':'',targets.has(key)?'move':'',ui('threats').checked&&attacked(c,turn)?'danger':''].join(' ');
      if(recent(c))cell.className+=' recent';
      grid.append(cell);
    }
    b.append(grid);bind(b,()=>level(z));atlas.append(b);
  }
}
function spaceLevels(gap){
  if(interactionLocked)return;
  const old=LAYER_GAP;LAYER_GAP=gap;
  for(const g of boardGroup.children){
    if(g.userData.layer!==undefined)g.position.y=(gap-1.35)*g.userData.layer;
    else{g.scale.y=((boardCount-1)*gap+.1)/9.55;g.position.y=(boardCount-1)*gap/2+.125}
  }
  for(const p of pieces)if(p.alive)p.group.position.copy(worldPos(p.coord));
  for(const h of highlights){h.mesh.position.copy(worldPos(h.move.coord));h.mesh.position.y+=.08}
  if(marker.visible){marker.position.copy(worldPos(cursor));marker.position.y+=.11}
  const span=boardCount-1;
  const offset=camera.position.clone().sub(controls.target).multiplyScalar((span*gap+8)/(span*old+8));
  controls.target.y+=(gap-old)*span/2;
  camera.position.copy(controls.target).add(offset);controls.update();overlay();
}
function restoreView(){
  if(interactionLocked)return;
  opacity.fill(100);applyOpacity();
  ui('threats').checked=false;ui('paths').checked=true;ui('spacing').value=135;
  solo=false;mapOpen=!activeRenderer();syncView();
  spaceLevels(1.35);view('home');drawMap();
}
function toolsPanel(show){
  ui('polly').hidden=!dominion.options.mischief||tempo()===0||gameOver;
  ui('tactics').hidden=!show;ui('tools').setAttribute('aria-expanded',String(show));drawAtlas();
}
ui('tools').onclick=()=>{
  const show=ui('tactics').hidden;
  afterMove(()=>toolsPanel(show));
};
ui('dismiss').onclick=()=>toolsPanel(false);
ui('normal-view').onclick=restoreView;
ui('spacing').oninput=e=>spaceLevels(Number(e.target.value)/100);
ui('opacity').oninput=e=>{
  if(interactionLocked)return;
  opacity[activeLevel]=Number(e.target.value);applyOpacity();
  ui('opacity-label').textContent='Level '+(activeLevel+1)+' opacity · '+opacity[activeLevel]+'%';
};
ui('paths').onchange=overlay;ui('threats').onchange=drawMap;
ui('opponent').onchange=configure;
ui('mode').onclick=()=>afterMove(menu);
ui('save').onclick=()=>afterMove(()=>{
  if(save())info.textContent='Match saved · '+ply+(ply===1?' turn':' turns');
  else download();
});
ui('reset-button').onclick=()=>afterMove(()=>{if(!save())download();menu()});
ui('back-game').onclick=()=>matchDialog.close();
ui('resume').onclick=()=>{const s=stored();if(s)launch(s)};
ui('enter').onclick=()=>launch(null);
ui('export').onclick=download;
ui('import').onclick=()=>ui('file').click();
ui('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value='';
  try{
    if(file.size>10000000)throw Error();
    const s=JSON.parse(await file.text());
    if(!valid(s))throw Error();
    const chapter=s.chapter==null?null:dominion.chapters[s.chapter];
    if(s.chapter!=null&&(!matchesStage(s,chapter)||chapter.i>dominion.progress()))throw Error();
    if(!stored(s.chapter)||window.confirm('Replace your autosave with this match?'))launch(s,chapter);
  }catch{ui('storage').textContent='Cannot load this file. Choose a Chess Imperium JSON save.'}
};
matchDialog.addEventListener('cancel',e=>{if(!started)e.preventDefault()});
matchDialog.addEventListener('close',()=>{if(started)battleMusic();schedule()});
ui('mixer').addEventListener('close',schedule);
dialog.addEventListener('close',schedule);

const calls={
  appointment:'A most unfortunate appointment.',
  marshals:'Marshals! Mind the carpet.',
  crown:'The crown passes. Long live the Emperor!',
  check:'Check. Do try to look concerned.',
  mate:'Checkmate! The realm is yours.',
  promotion:'A promotion! How terribly modern.',
  draw:'Stalemate. Tea, anyone?'
};
const channels=['music','effects','voice','subtitles'];
const sounds=new Map();
let spoken=null,captionTimer;
const levels={title:0,score:0,siege:0};
let currentMusic='',transition=null;
function music(name,duration=4000){
  if(!window.Audio||name===currentMusic)return;
  currentMusic=name;
  // Start the theme audibly, even before the first animation frame.
  if(name==='title')levels.title=1;
  else transition={from:{...levels},start:performance.now(),duration};
  play(name);
}
function fadeMusic(now){
  const {start,duration,from}=transition;
  const t=THREE.MathUtils.clamp((now-start)/duration,0,1);
  for(const name of Object.keys(levels)){
    levels[name]=from[name]*(1-t)+(name===currentMusic?t:0);
    if(t===1&&!levels[name])sounds.get(name)?.pause();
  }
  mix();
  if(t===1)transition=null;
}
function battleMusic(){
  const late=occupancy.size<=setCount*16||empire&&['white','black'].some(side=>court(side).length===1);
  music(!gameOver&&(checkNotice||late)?'siege':'score');
}
function mix(){
  for(const [name,clip] of sounds){
    const background=Object.hasOwn(levels,name);
    const channel=calls[name]?'voice':background||name==='triumph'?'music':'effects';
    const duck=background&&(((spoken||heraldVoice)&&Number(ui('voice').value))||sounds.get('triumph')?.paused===false);
    const gain=background?levels[name]*(duck?.18:1):name==='triumph'?.86:name==='cheer'?.52:1;
    clip.volume=Math.min(1,Number(ui(channel).value)/100*gain);
  }
  if(!ui('subtitles').checked)ui('proclamation').hidden=true;
}
function play(name){
  if(!window.Audio)return;
  if(!sounds.has(name)){
    const clip=new Audio('./audio/'+name+'.mp3');
    clip.loop=name==='score'||name==='siege';
    if(Object.hasOwn(levels,name)){
      clip.onplaying=()=>{if(currentMusic===name)updateIntroButton()};
      clip.onpause=()=>{if(currentMusic===name)updateIntroButton()};
      clip.ontimeupdate=()=>{if(currentMusic===name&&matchDialog.open)updateIntroButton()};
    }
    if(name==='title'){
      // The supplied recording ends with a spoken production tag.
      clip.ontimeupdate=()=>{
        if(currentMusic==='title')updateIntroButton();
        if(currentMusic==='title'&&clip.currentTime>=292.5)music('score');
        // A background tab can suspend animation frames during the fade.
        if(clip.currentTime>=296.5&&!clip.paused)clip.pause();
      };
      clip.onerror=()=>{if(currentMusic==='title')music('score')};
    }
    clip.onended=()=>{
      if(name==='title'&&currentMusic==='title')music('score');
      if(spoken===clip)spoken=null;
      mix();
    };
    sounds.set(name,clip);
  }
  const clip=sounds.get(name);
  if(!Object.hasOwn(levels,name))clip.currentTime=0;
  if(calls[name]){
    spoken?.pause();spoken=clip;
    const label=ui('proclamation');
    label.textContent='“'+calls[name]+'”';label.hidden=!ui('subtitles').checked;
    clearTimeout(captionTimer);captionTimer=setTimeout(()=>label.hidden=true,4700);
  }
  mix();
  clip.play().catch(()=>{
    if(spoken===clip)spoken=null;
    if(name===currentMusic)updateIntroButton();
    mix();
  });
  if(name==='triumph')mix();
}
let heraldVoice=null;
function announce(text,parrot=false){
  if(skipScene&&!parrot)return;
  const synth=window.speechSynthesis;
  const voice=synth?.getVoices().find(v=>v.localService&&/^en[-_]/i.test(v.lang));
  if(voice&&Number(ui('voice').value)){
    const line=new SpeechSynthesisUtterance(text);
    line.voice=voice;line.rate=parrot?1.26:.91;line.pitch=parrot?1.9:.85;line.volume=Number(ui('voice').value)/100;
    line.polly=parrot;
    line.onend=line.onerror=()=>{if(heraldVoice===line){heraldVoice=null;mix()}};
    heraldVoice=line;mix();synth.speak(line);
  }else if(!parrot)play('crown');
  if(parrot)return;
  const label=ui('proclamation');
  label.textContent='“'+text+'”';label.hidden=!ui('subtitles').checked;
  clearTimeout(captionTimer);captionTimer=setTimeout(()=>label.hidden=true,5100);
}
function silenceScene(){
  if(heraldVoice){window.speechSynthesis.cancel();heraldVoice=null}
  for(const [name,clip] of sounds)if(!Object.hasOwn(levels,name))clip.pause();
  spoken=null;ui('proclamation').hidden=true;mix();
}
const speeds=[.5,1,2,4,0];
const tempo=()=>speeds[Number(ui('tempo').value??1)]??1;
function theatreControls(){
  const dial=ui('tempo'),follow=ui('follow');
  try{
    dial.value=localStorage.getItem('imperium.tempo')??'1';
    follow.checked=localStorage.getItem('imperium.follow')!=='off';
  }catch{}
  dial.oninput=follow.onchange=()=>{
    ui('polly').hidden=!dominion.options.mischief||tempo()===0||gameOver;
    ui('tempo-label').textContent=tempo()?tempo()+'×':'Instant';
    try{
      localStorage.setItem('imperium.tempo',dial.value);
      localStorage.setItem('imperium.follow',follow.checked?'on':'off');
    }catch{}
  };
  dial.oninput();
}
async function trackMove(from,to){
  const a=worldPos(from),b=worldPos(to),aim=a.clone().lerp(b,.5);
  const start=camera.position.clone(),focus=controls.target.clone();
  const radius=Math.max(5,a.distanceTo(b)*1.6+3)/Math.min(1,camera.aspect);
  const end=start.clone().sub(focus).normalize().multiplyScalar(radius).add(aim);
  await tween(720,t=>{
    controls.target.lerpVectors(focus,aim,t);camera.position.lerpVectors(start,end,t);camera.lookAt(controls.target);
  });
}
function soundControls(){
  let prefs={};
  try{prefs=JSON.parse(localStorage.getItem('imperium.audio')||'{}')}catch{}
  for(const key of channels){
    const el=ui(key),attr=key==='subtitles'?'checked':'value';
    if(prefs?.[key]!=null)el[attr]=prefs[key];
    el.oninput=()=>{
      mix();
      if(key==='music')updateIntroButton();
      try{localStorage.setItem('imperium.audio',JSON.stringify(Object.fromEntries(channels.map(k=>[k,k==='subtitles'?ui(k).checked:ui(k).value]))))}catch{}
    };
  }
  ui('audio-settings').onclick=ui('menu-sound').onclick=()=>ui('mixer').showModal();
}
const blueSilk=new THREE.MeshStandardMaterial({color:0x154591,roughness:.65});
const redSilk=new THREE.MeshStandardMaterial({color:0xad213a,roughness:.64});
const mail=new THREE.MeshStandardMaterial({color:0x8798aa,metalness:.58,roughness:.32});
function equip(g,type,side){
  const cloth=side==='white'?blueSilk:redSilk;
  const metal=side==='white'?(stage?[mats.ivory,mail,mats.gold][dominion.profile.metal]:mats.ivory):mail;
  function fit(geo,mat,x,y,z){
    const o=mesh(geo,mat);o.position.set(x,y,z);g.add(o);return o;
  }
  const badge=new THREE.Shape();
  badge.moveTo(-.12,.13);badge.lineTo(.12,.13);badge.lineTo(.105,-.036);
  badge.lineTo(0,-.15);badge.lineTo(-.105,-.036);badge.closePath();
  fit(new THREE.ExtrudeGeometry(badge,{depth:.012,bevelSize:.009,bevelThickness:.006,bevelSegments:1}),cloth,0,.37,.17);
  if(stage&&side==='white'&&dominion.profile.mark>0){
    const shape=dominion.profile.mark;
    const bar=(w,h,x,y)=>fit(new THREE.BoxGeometry(w,h,.016),mats.gold,x,y,.20);
    if(shape===1)bar(.115,.115,0,.375).rotation.z=Math.PI/4;
    if(shape===2)for(let i=0;i<4;i++)bar(.022,.18,0,.38).rotation.z=i*Math.PI/4;
    if(shape===3)fit(new THREE.TorusGeometry(.064,.021,6,16,.22+Math.PI*1.35),mats.gold,0,.38,.20).rotation.z=.88;
    if(shape===4){
      bar(.11,.12,0,.37);
      for(const x of [-.055,0,.055])bar(.032,.05,x,.44);
    }
    if(shape===5)for(const d of [-1,0,1])bar(.03,.16,.032*d,.38).rotation.z=-.42*d;
  }else if(side==='white'){
    fit(new THREE.BoxGeometry(.035,.2,.018),mats.gold,0,.38,.2);
    fit(new THREE.BoxGeometry(.155,.035,.018),mats.gold,0,.405,.2);
  }else fit(new THREE.OctahedronGeometry(.087),mats.gold,0,.38,.2).scale.set(.8,1.15,.36);
  for(const sign of [-1,1]){
    fit(new THREE.SphereGeometry(.115,10,6,0,Math.PI*2,0,1.75),metal,sign*.205,.515,0);
  }
  fit(new THREE.TorusGeometry(.198,.019,6,16),mats.gold,0,.535,0).rotation.x=Math.PI/2;
  if(type==='king'||type==='queen'||type==='bishop'){
    const cloak=fit(new THREE.CylinderGeometry(.195,.32,.49,14,1,true,Math.PI*.57,Math.PI*.86),cloth,0,.32,-.02);
    cloak.rotation.x=.22;
    fit(new THREE.OctahedronGeometry(.061),cloth,0,.9,.188);
  }else{
    fit(new THREE.CylinderGeometry(.19,.21,.062,12),metal,0,.789,0);
    if(type==='knight'||type==='pawn'){
      const plume=fit(new THREE.SphereGeometry(.076,10,8),cloth,0,type==='pawn'?1.04:1.02,-.08);
      plume.scale.set(.66,1.6,2.1);plume.rotation.x=.51;
      fit(new THREE.BoxGeometry(.037,.135,.04),mail,0,.706,.176);
    }
  }
}

async function ceremony(royal,winningSide=null,surrender=false,fallen=null,dominionWon=false){
  const finale=!!winningSide;
  if(skipScene){
    if(!activeRenderer()&&!surrender)play(finale?'mate':'crown');
    return;
  }
  const origin=worldPos(royal.coord),eye=camera.position.clone(),focus=controls.target.clone();
  const panel=ui('pageant');
  ui('edict').textContent=surrender?'The heir surrenders':finale?'Checkmate':'Imperial succession';
  ui('honour').textContent=surrender?title(royal)+' · '+describe(royal.coord):finale?sideNames[winningSide]+' victorious':'Long live '+title(royal);
  if(dominionWon){
    ui('edict').textContent='The ten realms united';
    ui('honour').textContent='All hail '+royalName(royal)+' of House '+dominion.profile.house;
  }
  viewport.classList.toggle('ceremony',true);panel.hidden=false;
  const saved=pieces.filter(p=>p.group.visible);
  const planes=boardGroup.children.filter(g=>g.visible);
  saved.forEach(p=>p.group.visible=false);planes.forEach(g=>g.visible=false);
  const stage=new THREE.Group();stage.position.copy(origin);effectGroup.add(stage);
  function put(parent,geometry,mat,x,y,z){
    const o=mesh(geometry,mat);o.position.set(x,y,z);parent.add(o);return o;
  }
  const winner=winningSide||royal.side;
  const fabric=winner==='white'?blueSilk:redSilk;
  const dais=put(stage,new THREE.CylinderGeometry(1.7,1.86,.19,32),mats.obsidian,0,-.11,0);
  put(stage,new THREE.TorusGeometry(1.69,.035,6,48),mats.gold,0,0,0).rotation.x=Math.PI/2;
  const ruler=createPieceModel('king',royal.side);limbs(ruler);standard(ruler,royal.house,royal.side);stage.add(ruler);
  const guards=[];
  for(const sign of [-1,1]){
    const guard=createPieceModel('knight',winner);limbs(guard);
    guard.position.set(sign*.94,.01,-.23);guard.rotation.y=-sign*.48;
    stage.add(guard);guards.push(guard);
    put(stage,new THREE.CylinderGeometry(.025,.025,2.38,8),mats.gold,sign*1.35,1.18,-.69);
    put(stage,new THREE.OctahedronGeometry(.1),mats.gold,sign*1.35,2.41,-.69);
    put(stage,new THREE.BoxGeometry(.57,1.3,.04),fabric,sign*1.35,1.59,-.68);
    put(stage,new THREE.BoxGeometry(.47,.47,.055),mats.gold,sign*1.35,1.61,-.65).rotation.z=Math.PI/4;
    put(stage,new THREE.BoxGeometry(.31,.31,.06),fabric,sign*1.35,1.61,-.62).rotation.z=Math.PI/4;
  }
  const diadem=new THREE.Group();stage.add(diadem);
  put(diadem,new THREE.CylinderGeometry(.315,.245,.15,16),mats.gold,0,0,0);
  for(let i=0;i<8;i++){
    const x=Math.cos(i*Math.PI/4)*.26,z=Math.sin(i*Math.PI/4)*.26;
    put(diadem,new THREE.ConeGeometry(.096,.23,6),mats.gold,x,.16,z);
    put(diadem,new THREE.OctahedronGeometry(.047),fabric,x,.29,z);
  }
  const sparks=new THREE.InstancedMesh(new THREE.BoxGeometry(.045,.09,.015),mats.gold,128);
  const dummy=new THREE.Object3D();stage.add(sparks);sparks.frustumCulled=false;
  const lamp=new THREE.PointLight(0xffcb70,8,7);lamp.position.set(.5,2.6,1.1);stage.add(lamp);
  if(surrender)play('steel');
  else{play('triumph');if(dominionWon)announce(ui('honour').textContent+'!');else if(fallen)announce(title(fallen)+' has fallen! '+title(royal)+' takes the throne.');else play('mate')}
  let cheered=false;
  await tween(surrender?2900:finale?7200:5550,t=>{
    const a=Math.min(1,t*2.35),b=Math.max(0,Math.min(1,(t-.36)*3));
    const radius=Math.max(4.85,5.2/camera.aspect)+1.2*(1-a);
    const angle=(t-.5)*1.12;
    camera.position.copy(origin).add(new THREE.Vector3(Math.sin(angle)*radius,2.12+.55*wave(t),Math.cos(angle)*radius));
    controls.target.copy(origin);controls.target.y+=1.02;camera.lookAt(controls.target);
    ruler.rotation.x=finale?1.31*a*a:.42*wave(a);
    ruler.position.y=finale?.16*a:0;
    diadem.position.set(finale?.6*a:0,finale?1.03*(1-a)+.31*a+.42*wave(a):.99+1.9*(1-a)**2,finale?.91*a:0);
    diadem.rotation.set(finale?a*1.42:0,5*(1-a),0);
    for(const g of guards){
      g.rotation.x=finale?0:.45*wave(a);
      g.userData.gait.arms.forEach(arm=>arm.rotation.x=-b*(2.37+.24*Math.sin(t*35)));
    }
    if(!surrender&&!cheered&&a===1&&!skipScene){cheered=true;play('cheer')}
    sparks.visible=!surrender&&b>0;
    for(let i=0;i<128;i++){
      const u=(i*.618+t*1.38)%1;
      dummy.position.set(1.85*Math.cos(i*13.7+u),3.25-3.5*u,1.55*Math.sin(i*2.39+u));
      dummy.rotation.set(i+t*21,i*2+t*18,t*15);dummy.scale.setScalar(b*wave(u));
      dummy.updateMatrix();sparks.setMatrixAt(i,dummy.matrix);
    }
    sparks.instanceMatrix.needsUpdate=true;
  },linear);
  effectGroup.remove(stage);
  stage.traverse(o=>{if(o.geometry&&o.geometry!==shoeShape)o.geometry.dispose()});
  sparks.dispose();
  saved.forEach(p=>p.group.visible=true);planes.forEach(g=>g.visible=true);
  camera.position.copy(eye);controls.target.copy(focus);camera.lookAt(focus);
  panel.hidden=true;viewport.classList.toggle('ceremony',false);
}
async function procession(side){
  const eye=camera.position.clone(),focus=controls.target.clone();
  const saved=pieces.filter(p=>p.alive).map(p=>({p,g:p.group,position:p.group.position.clone(),
    rotation:p.group.rotation.clone(),visible:p.group.visible,scale:p.group.scale.clone()}));
  const victors=saved.filter(o=>o.p.side===side).sort((a,b)=>Number(b.p.type==='king')-Number(a.p.type==='king'));
  const vanquished=saved.filter(o=>o.p.side!==side);
  const files=Math.max(2,Math.ceil(Math.sqrt(victors.length)));
  const rows=Math.ceil(victors.length/files);
  const depth=Math.max(rows+3,Math.min(14,Math.ceil(vanquished.length/2)+1));
  const width=files+2+2*Math.ceil(vanquished.length/(2*depth));
  const stage=new THREE.Group();
  function slab(w,d,mat,y){
    const floor=mesh(new THREE.BoxGeometry(w,.08,d),mat,y);stage.add(floor);
  }
  slab(width,depth+5,mats.wood,-.14);slab(files+.4,depth+5,mats.gold,-.09);
  slab(files+.23,depth+5,side==='white'?blueSilk:redSilk,-.045);
  effectGroup.add(stage);boardGroup.visible=false;
  ui('pageant').hidden=false;viewport.classList.toggle('ceremony',true);
  ui('edict').textContent='The triumph';ui('honour').textContent=sideNames[side]+' return in glory';
  const distance=Math.max(8,depth*1.6,width*1.63/camera.aspect);
  saved.forEach(({g})=>{g.visible=true;g.rotation.set(0,0,0);fade(g,100)});
  play('triumph');
  try{
    await tween(8100,t=>{
      camera.position.set(distance*(.22-.38*t),distance*(.62+.19*t),distance*(1-.18*t));
      camera.lookAt(0,.35,0);
      victors.forEach(({g},i)=>{
        const advance=Math.min(1,t*1.32);
        const phase=advance*8*Math.PI+(i%2)*Math.PI;
        g.position.set(i%files-(files-1)/2,.05+.08*Math.abs(Math.sin(phase)),(rows-1)/2-Math.floor(i/files)-2.4+4*advance);
        stride(g,phase,1-advance**8);
        if(advance===1)g.userData.gait.arms[1].rotation.x=-2.6*Math.min(1,(t-.75)*9);
      });
      vanquished.forEach(({g},i)=>{
        const sign=i%2?1:-1,row=Math.floor(i/2)%depth;
        const bow=THREE.MathUtils.smoothstep(t,.12+.25*row/depth,.43+.25*row/depth);
        g.position.set(sign*(files/2+1+Math.floor(i/(depth*2))),.05+.1*bow,row-(depth-1)/2);
        g.rotation.set(1.02*bow,-sign*Math.PI/2,0,'YXZ');g.scale.y=1-.28*bow;
      });
    },linear);
  }finally{
    for(const {g,position,rotation,visible,scale} of saved){
      stride(g,0,0);g.position.copy(position);g.rotation.copy(rotation);g.scale.copy(scale);g.visible=visible;
    }
    effectGroup.remove(stage);stage.children.forEach(o=>o.geometry.dispose());
    boardGroup.visible=true;camera.position.copy(eye);camera.lookAt(focus);
    ui('pageant').hidden=true;viewport.classList.toggle('ceremony',false);
  }
}
let opening=true;
function musicPlaying(){
  const clip=sounds.get(currentMusic);
  return clip&&!clip.paused&&clip.currentTime>0&&clip.volume>0;
}
function updateIntroButton(){
  const button=ui('intro-music');
  const muted=Number(ui('music').value)===0;
  const playing=musicPlaying();
  ui('begin').hidden=!opening;
  ui('intro-controls').hidden=!opening&&!!playing;
  const label=muted?'Unmute music':playing?'Sound settings':'Play music';
  if(button.textContent!==label)button.textContent=label;
}
function retryMusic(){
  if(currentMusic&&Number(ui('music').value)>0&&!musicPlaying())play(currentMusic);
}
function revealSetup(){
  if(!opening)return;
  opening=false;
  matchDialog.classList.toggle('opening',false);
  updateIntroButton();
  ui('setup').hidden=false;
  ui('campaign').focus({preventScroll:true});
}
ui('begin').onclick=revealSetup;
ui('intro-music').onclick=()=>{
  if(musicPlaying())return ui('mixer').showModal();
  if(!Number(ui('music').value)){
    ui('music').value=ui('music').defaultValue||28;
    ui('music').oninput();
  }
  play(currentMusic);
};
window.addEventListener('click',e=>{if(e.target!==ui('intro-music'))retryMusic()});
soundControls();
theatreControls();
buildBoard();
syncView();
setupLayout(boardCount,setCount);
ui('opponent').value='local';
ui('army').value='white';
menu();
music('title');
updateIntroButton();
setTimeout(revealSetup,10000);
drawMap();
resize();
animate(performance.now());
loading.classList.add('hidden');
lastAction.textContent='Ivory moves first · Click an ivory piece or press ] to browse.';
})();
