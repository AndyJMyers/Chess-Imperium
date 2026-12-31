// Campaign menus and dynasty records. All play uses the normal chess engine.
window.Dominion=({ui,ink,readStage,exportStage,startStage,openRules,settings})=>{
  const chapters=[
    [1,1,'Squire','The Village Tournament','Hob the Miller','The harvest fair has one prize worth winning. Take the village green and the levy will march under your colours.','I have ground finer armies than yours before breakfast.',19,82,'✠','#94382c'],
    [2,1,'Squire','The Border Rebellion','Dame Pippa','The watch has deserted the ford. Cross the river and take the empty high ground before the rebels do.','My toll is two pennies or one crown.',31,62,'◆','#234886'],
    [2,2,'Knight','The Twin Kingdoms','King Bertram','Two brothers guard the valley. Capture their Emperor and the heir must surrender with him.','We share a throne. You may have the footstool.',18,40,'✦','#5d4288'],
    [3,2,'Knight','The Siege of Blackwater','Lady Isolde','Two garrisons hold the towers at Blackwater. The middle board is empty. A knight could make a fine mess of their supply lines.','How thoughtful. You brought your own stretcher.',35,24,'☾','#265e55'],
    [3,3,'Knight','The War of Three Crowns','King Osric','Three kings dispute the grain road. Take the imperial pair and the last king must answer to check.','I have three crowns and only one headache. You.',52,40,'♜','#803427'],
    [4,2,'General','The Northern Crusade','Marshal Agnes','The northern host commands both ends of a deep pass. Two vacant levels separate the garrisons. Watch the long diagonals.','The pass is closed for the winter. So is your reign.',48,60,'⚔','#283f69'],
    [5,3,'General','The Five Realms','Prince Florian','Three courts claim five river provinces. A rook on an open file can threaten the entire valley.','My steward has already measured you for a tapestry.',55,81,'⚜','#64478a'],
    [6,3,'General',"The Emperor’s Gambit",'Regent Sabine','Sabine has baited the eastern road with an exposed frontier. Check the line of succession before committing your queen.','I have left you a perfectly good trap. Do come in.',76,68,'✶','#933751'],
    [7,7,'Emperor','The Seven Kingdoms','Emperor Casimir','Seven banners fly over the last foothills. Break the alliance before its armies can reinforce one another.','Six kings have sworn loyalty to me. The seventh is me.',80,44,'♞','#275543'],
    [8,8,'Emperor','The Imperial Conquest','Emperor Magnus','The mountain citadel stands above every road you have taken. Win the final battle to unite the realm and claim the imperial crown.','Eight kingdoms have bent the knee. I see no reason why yours should prove particularly troublesome.',67,23,'♛','#812222']
  ].map(([boards,sets,ai,name,foe,story,taunt,x,y,mark,colour],i)=>({boards,sets,ai,name,foe,story,taunt,x,y,mark,colour,i}));
  const ranks=['Squire','Knight','Baron','Earl','Duke','King','Emperor'];
  const thresholds=[0,100,200,400,600,800,1000];
  const colours=['#195b96','#8e2924','#0f6b51','#69398c','#923754','#193547'];
  const marks=['✠','◆','✦','☾','♜','⚜'];
  const key='imperium.dominion.v1';
  const base={name:'Alaric',title:'King',house:'Ashford',colour:0,mark:0,helm:0,metal:0};
  let profile={...base},ledger=[],unavailable=false;
  try{
    const data=JSON.parse(localStorage.getItem(key)||'{}');
    if(Array.isArray(data.ledger))ledger=data.ledger;
    if(data.profile)profile={...base,...data.profile};
  }catch{unavailable=true}
  function persist(){
    try{localStorage.setItem(key,JSON.stringify({profile,ledger}));unavailable=false}
    catch{unavailable=true}
    storageNotice();
  }
  function storageNotice(){
    ui('memory-note').hidden=!unavailable;
    ui('memory-note').textContent='Browser storage unavailable or full. New progress may only last this session.';
  }
  function progress(){
    const cleared=new Set(ledger.filter(r=>r.result==='Victory'&&Number.isInteger(r.chapter)).map(r=>r.chapter));
    let n=0;while(n<chapters.length&&cleared.has(n))n++;
    return n;
  }
  function rank(n){return ranks.filter((_,i)=>thresholds[i]<=n*100).at(-1)}
  const arms=()=>({mark:marks[profile.mark],colour:colours[profile.colour]});
  function stamp(){
    const n=progress();
    ui('arms').textContent=arms().mark;ui('arms').style.background=arms().colour;
    ui('dynasty').textContent=profile.title+' '+profile.name+'\nHouse '+profile.house;
    ui('renown').textContent=rank(n)+'   ·   '+n*100+' XP   ·   '+n+' / 10 territories'+(n===10?'   ·   The realm is united':'   ·   '+(thresholds[ranks.indexOf(rank(n))+1]-n*100)+' XP to '+ranks[ranks.indexOf(rank(n))+1]);
    ui('campaign').textContent=n===10?'Campaign · Dominion':n?'Campaign · '+n+'/10':'Campaign';
    storageNotice();
  }
  let selected=0;
  const cabinet=ui('cabinet');
  function page(view,title){
    stamp();
    const map=view==='home'||view==='campaign';
    ui('war-home').hidden=view==='home';
    ui('room-name').textContent=title;
    ui('war-table').hidden=!map;
    ui('war-menu').hidden=view!=='home';
    ui('challenge').hidden=view!=='campaign';
    ui('free-play').hidden=view!=='skirmish';
    cabinet.hidden=map||view==='skirmish';cabinet.replaceChildren();
    ui('match-dialog').scrollTop=0;
    if(map)drawMap();
  }
  function home(){
    selected=Math.min(progress(),9);
    page('home','The Road to Dominion');
  }
  function drawMap(){
    const n=progress(),forts=ui('forts'),route=ui('route');
    forts.replaceChildren();
    const points=chapters.map(c=>[c.x*10,c.y*6.67]);
    const d='M'+points.map(p=>p.join(' ')).join(' L');
    const [x,y]=points[Math.min(n,9)],start=n?points[Math.min(n,9)-1]:[120,890*.667];
    // Paths contain only fixed geographical coordinates.
    route.innerHTML='<path d="'+d+'" stroke="#fae5a5" stroke-width="8" fill="none"/><path d="'+d+'" stroke="#693411" stroke-dasharray="6 7" stroke-width="4" fill="none"/>'+
      '<g class="levy"><animateMotion dur="8s" repeatCount="indefinite" path="M'+start.join(' ')+' L'+x+' '+y+'"/>'+
      [0,1,2].map(i=>'<text x="'+(-15*i)+'" y="'+(i%2*9)+'" font-size="29" stroke="#fff1bc" stroke-width="3" paint-order="stroke">♟</text>').join('')+'</g>';
    for(const c of chapters){
      const conquered=c.i<n,locked=c.i>n;
      const button=ink(forts,'button','', 'keep'+(conquered?' held':'')+(locked?' locked':'')+(c.i===selected?' chosen':''));
      button.style.left=c.x+'%';button.style.top=c.y+'%';
      button.style.backgroundColor=conquered?arms().colour:c.colour;
      button.title=(c.i+1)+'. '+c.name+' · '+(conquered?'Conquered':locked?'Locked':'Ready');
      button.setAttribute('aria-label',button.title);
      ink(button,'span','♜');ink(button,'b',String(c.i+1));ink(button,'i',conquered?arms().mark:c.mark);
      if(conquered){
        const territory=ink(forts,'div','','territory');
        Object.assign(territory.style,{left:c.x+'%',top:c.y+'%',background:arms().colour});
      }
      button.onclick=()=>campaign(c.i);
    }
  }
  function campaign(i=Math.min(progress(),9)){
    selected=i;page('campaign','Campaign');
    const c=chapters[i],n=progress(),locked=i>n;
    const save=locked?null:readStage(i);
    const ongoing=save&&!save.finished;
    ui('province').textContent='Chapter '+(i+1)+' · '+(i<n?'Conquered':locked?'Locked':'Contested');
    ui('encounter').textContent=c.name;
    ui('formation').textContent=c.boards+' board'+(c.boards===1?'':'s')+' · '+c.sets+' set'+(c.sets===1?'':'s')+' · '+c.ai;
    ui('story').textContent=c.story;
    ui('challenger').textContent=c.mark+'  '+c.foe;
    ui('taunt').textContent='“'+c.taunt+'”';
    const button=ui('march');button.disabled=locked;
    button.textContent=locked?'Win chapter '+i+' first':ongoing?'Resume · turn '+(save.ply+1):i<n?'Fight again':'Lead the Ivory Legion';
    button.onclick=()=>{if(i<=progress())startStage(c,ongoing?save:null)};
    ui('restart-stage').hidden=!ongoing;
    ui('chapter-file').hidden=!save;
    ui('chapter-file').onclick=()=>exportStage(save);
    ui('restart-stage').onclick=()=>{if(window.confirm('Restart this encounter from the opening position?'))startStage(c,null)};
    if(window.matchMedia?.('(max-width: 700px)').matches)ui('challenge').scrollIntoView({block:'nearest'});
  }
  function action(parent,label,fn,cls=''){
    const b=ink(parent,'button',label,cls);b.type='button';b.onclick=fn;return b;
  }
  function armoury(){
    page('armoury','Royal Armoury');
    const n=progress(),draft={...profile};
    const form=ink(cabinet,'form','','armour');
    const preview=ink(form,'section','','preview');
    const shield=ink(preview,'div','','shield');
    const ruler=ink(preview,'h3',''),line=ink(preview,'p','');
    function display(){
      shield.style.backgroundColor=colours[draft.colour];shield.textContent=marks[draft.mark];
      ruler.textContent=draft.title+' '+draft.name;line.textContent='House '+draft.house;
    }
    const fields=ink(form,'section','','regalia');
    for(const [field,label,choices] of [
      ['title','Royal title',['King','Queen','Prince','Princess','Lord','Lady','Emperor','Empress']],
      ['name','Monarch'],['house','House'],
      ['colour','Standard',['Azure','Crimson','Emerald','Amethyst','Mulberry','Midnight']],
      ['mark','Arms',['✠ Cross','◆ Diamond','✦ Star','☾ Crescent','♜ Tower','⚜ Lily']],
      ['helm','Crown',['Coronet','Spires','Sunburst']],
      ['metal','Armour',['Ivory','Steel','Gilt']]
    ]){
      const wrapper=ink(fields,'label',label);
      const input=ink(wrapper,choices?'select':'input','');
      if(choices)choices.forEach((value,i)=>{
        const need=field==='title'?0:field==='helm'?[0,2,8][i]:field==='metal'?[0,3,6][i]:[0,0,0,1,4,7][i];
        const o=ink(input,'option',value+(need>n?' · '+need+' wins':''));
        o.disabled=need>n;o.value=field==='title'?value:String(i);
      });
      else{input.maxLength=18;input.required=true;input.pattern='.*\\S.*'}
      input.value=String(draft[field]);
      input.oninput=()=>{draft[field]=choices&&field!=='title'?Number(input.value):input.value.trim();display()};
    }
    display();
    ink(preview,'p','Your colours fly over conquered lands and outfit your campaign army. Win new territories to unlock regalia.');
    ink(fields,'button','Save dynasty','brass').type='submit';
    form.onsubmit=e=>{e.preventDefault();profile=draft;persist();home()};
  }
  function records(){
    page('records','Hall of Records');
    const n=progress(),wars=ledger.filter(r=>r.chapter!=null);
    const count=result=>wars.filter(r=>r.result===result).length;
    const tally=field=>wars.reduce((a,r)=>a+r[field],0);
    ink(cabinet,'h3',rank(n)+' of House '+profile.house);
    ink(cabinet,'p','Campaign · '+count('Victory')+' victories · '+count('Defeat')+' defeats · '+count('Draw')+' draws · '+tally('lost')+' lost · '+tally('taken')+' taken');
    const medals=ink(cabinet,'div','','medals');
    for(const [name,condition,reason] of [
      ['First standard',n>0,'Take the village'],
      ['Kingmaker',n>=3,'Conquer the Twin Kingdoms'],
      ['Unbroken',wars.some(r=>r.result==='Victory'&&!r.lost),'Win without a casualty'],
      ['Crown breaker',wars.some(r=>r.pair),'Capture an Emperor and heir'],
      ['Five Realms',n>=5,'Win the war for the rivers'],
      ['High marshal',n>=6,'Complete the Northern Crusade'],
      ['Dominion',n===10,'Unite the realm']
    ]){
      const medal=ink(medals,'div','',condition?'earned':'');
      ink(medal,'strong',(condition?'✪ ':'○ ')+name);ink(medal,'small',reason);
    }
    if(!ledger.length)ink(cabinet,'p','Completed campaign battles and skirmishes will appear here.');
    for(const r of ledger.slice().reverse()){
      const row=ink(cabinet,'div','','record');
      ink(row,'strong',r.chapter==null?'Skirmish · '+r.opponent:chapters[r.chapter].name);
      ink(row,'span',r.result+' · '+r.turns+' turns · '+r.lost+' lost · '+r.taken+' taken');
      ink(row,'small',r.date+' · '+r.boards+' boards · '+r.sets+' sets · '+r.player);
    }
  }
  function academy(){
    page('academy','The Imperial Academy');
    const lessons=[
      ['The upper hand','A rook on D4, level 1, has an empty column above it. Which square can it reach?',['D4 on level 3','E4 on level 3'],0,'A rook changes one coordinate at a time.'],
      ['Through the rafters','A bishop leaves C3 on level 1. Which diagonal is possible on an empty field?',['D4 on level 3','E5 on level 3'],1,'Every coordinate that changes must change by the same amount.'],
      ['The flying knight','From E4 on level 1, which leap is legal?',['F4 on level 3','F5 on level 2'],0,'A knight changes two coordinates by 2 and 1, leaving the third alone.'],
      ['Two crowns','Your enemy has an Emperor and one heir. What wins immediately?',['Capture the heir','Capture the Emperor'],1,'The heir surrenders when the Emperor falls. Alone, the last Emperor is protected by check.']
    ];
    let i=0;
    function ask(){
      cabinet.replaceChildren();
      const [name,question,answers,right,why]=lessons[i];
      ink(cabinet,'small','Lesson '+(i+1)+' of '+lessons.length);
      ink(cabinet,'h3',name);ink(cabinet,'p',question);
      const choices=ink(cabinet,'div','','answers');
      const feedback=ink(cabinet,'p','');
      const next=action(cabinet,i===lessons.length-1?'Campaign':'Next lesson',()=>{if(++i===lessons.length)campaign();else ask()},'brass');
      next.hidden=true;
      answers.forEach((answer,j)=>action(choices,answer,()=>{
        feedback.textContent=(j===right?'Well played! ':'Try again, my liege. ')+why;
        next.hidden=j!==right;
      }));
      action(cabinet,'Controls & rules',openRules);
    }
    ask();
  }
  function preferences(){
    page('preferences','Settings');
    ink(cabinet,'h3','Theatre of battle');
    const controls=ink(cabinet,'div','','preferences');
    const speed=ink(controls,'label','Animation speed');
    const select=ink(speed,'select','');
    ['Half speed','Normal','2×','4×','Instant'].forEach((value,i)=>ink(select,'option',value).value=i);
    select.value=ui('tempo').value;
    select.onchange=()=>{ui('tempo').value=select.value;ui('tempo').oninput()};
    for(const [field,label] of [['follow','Follow computer moves'],['mischief','Polly, court jester and idle antics'],['shadows','Shadows on single-army boards']]){
      const input=ink(ink(controls,'label',label),'input','');input.type='checkbox';
      input.checked=field==='follow'?ui('follow').checked:options[field];
      input.onchange=()=>{
        if(field==='follow'){ui('follow').checked=input.checked;ui('follow').onchange()}
        else{options[field]=input.checked;try{localStorage.setItem('dominion.'+field,String(input.checked))}catch{} settings(options)}
      };
    }
    action(cabinet,'Sound settings',()=>ui('mixer').showModal(),'brass');
  }
  const options={mischief:true,shadows:true};
  try{for(const k of Object.keys(options))options[k]=localStorage.getItem('dominion.'+k)!=='false'}catch{}
  ui('war-home').onclick=home;
  ui('profile').onclick=ui('armoury').onclick=armoury;
  ui('skirmish').onclick=()=>page('skirmish','Skirmish');
  ui('campaign').onclick=()=>campaign();
  ui('academy').onclick=academy;
  ui('records').onclick=records;
  ui('preferences').onclick=preferences;
  function finish(data){
    const old=progress();
    if(ledger.some(r=>r.id===data.id))return '';
    ledger.push({...data,date:new Date().toLocaleDateString(),player:data.chapter==null?data.perspective:profile.name});
    persist();
    const n=progress();
    if(n===old)return data.chapter==null?'':data.result==='Victory'?'Territory held':'Regroup and try again';
    const rewards=['Amethyst banner','Spires crown','Steel armour','Mulberry banner','Five Realms medal','Gilt armour','Midnight banner','Sunburst crown','The imperial citadel','Imperial coronation'];
    return '+100 XP · '+rank(n)+' · '+rewards[n-1]+' · '+(n===10?'All ten territories united!':chapters[n].name+' unlocked');
  }
  function retract(id){
    const index=ledger.findIndex(r=>r.id===id&&r.chapter==null);
    if(index>=0){ledger.splice(index,1);persist()}
  }
  return {home,campaign,finish,retract,options,chapters,progress,arms,get profile(){return profile}};
};
