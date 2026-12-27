// Offline court portraits and procedural sound. The match owns the clock and skip control.
window.createImperialCourt = function (tween) {
  const panel = document.querySelector('#tableau');
  const audioButton = document.querySelector('#audio');
  const theatreButton = document.querySelector('#theatre');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const read = (key, fallback) => {
    try { return localStorage.getItem('imperium.' + key) ?? fallback; }
    catch { return fallback; }
  };
  function preference(button, key, initial, labels) {
    let value = read(key, initial);
    if (!Object.hasOwn(labels, value)) value = initial;
    function paint() {
      button.textContent = labels[value];
      button.setAttribute('aria-pressed', String(value === 'on'));
    }
    button.addEventListener('click', () => {
      value = value === 'on' ? 'off' : 'on';
      try { localStorage.setItem('imperium.' + key, value); } catch {}
      paint();
    });
    paint();
    return () => value === 'on';
  }
  const enabled = preference(audioButton,'sound','on',{on:'Sound on',off:'Muted'});
  const show = preference(theatreButton,'theatre',reduced ? 'off' : 'on',{on:'Theatre',off:'Quick play'});
  let ctx, master;
  function unlock() {
    if (!enabled()) return;
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.gain.value = .62;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(()=>{});
    } catch { ctx = null; }
  }
  for (const event of ['pointerdown','keydown']) window.addEventListener(event,unlock,true);
  audioButton.addEventListener('click',()=>{
    unlock();
    if (master) master.gain.value = enabled() ? .62 : 0;
    tone(580,.12);
  });
  function tone(hz, duration, type='sine', volume=.03, delay=0, end=hz) {
    if (!enabled() || !ctx) return;
    const voice = ctx.createOscillator(), gain = ctx.createGain();
    const t = ctx.currentTime + delay;
    voice.type = type;
    voice.frequency.setValueAtTime(hz,t);
    voice.frequency.exponentialRampToValueAtTime(end,t+duration);
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(volume,t+.005);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    voice.connect(gain).connect(master);
    voice.start(t); voice.stop(t+duration+.01);
  }
  function strike(type, fall=false) {
    const bell = (hz,d,v,offset=0) => {
      for (const ratio of [1,2.71,4.14]) tone(hz*ratio,d/ratio,'sine',v/ratio,offset);
    };
    switch(type) {
      case 'pawn': tone(240,.12,'triangle',.09,0,85); break;
      case 'knight':
        for(const offset of [0,.088,.29,.38]) tone(175,.15,'triangle',.14,offset,52);
        break;
      case 'bishop': bell(fall?247:622,fall?2.3:1.05,.095); break;
      case 'rook':
        tone(135,.6,'triangle',.28,0,34);
        tone(82,.4,'sine',.22,.085,30); break;
      case 'queen':
        for(let i=0;i<5;i++) bell(610+(fall?4-i:i)*157,.86,.046,i*.066);
        break;
      case 'king':
        bell(116,2.1,.14);
        tone(94,1.3,'triangle',.16,.11,fall?42:106); break;
    }
  }
  const stories = {
    pawn:['A fair exchange','“My brother had a name.”'],
    knight:['The last charge','“I was trying to look terrifying.”'],
    bishop:['A little mercy','“Two sugars, same as last battle?”'],
    rook:['Hold the line','“I promised your mum I’d bring you both home.”'],
    queen:['Her last command','“Leave him. Take me instead.”'],
    king:['The price of the crown','“Forty years, and we still have to meet like this.”']
  };
  const art = {};
  for (const type of Object.keys(stories)) {
    const img = new Image();
    img.alt = '';
    img.src = './portraits/'+type+'.webp';
    art[type] = img;
  }
  async function farewell(type, name, square, count, isEmperor) {
    const [heading,line] = stories[type];
    const short = type === 'pawn';
    const mate = type === 'king' && count === 0;
    panel.classList.toggle('royal',type==='king' || type==='queen');
    panel.querySelector('.portrait').replaceChildren(art[type]);
    panel.querySelector('small').textContent = name+'  ·  '+square;
    panel.querySelector('strong').textContent = mate ? 'Checkmate' : isEmperor ? 'The emperor falls' : heading;
    panel.querySelector('em').textContent = mate ? '“Best of three, darling?”' : line;
    panel.querySelector('output').textContent = type==='king' && !mate ?
      count===1 ? 'One crown remains   /   The last emperor' : count+' crowns remain' : '';
    panel.hidden = false;
    try {
      await tween(short?1650:type==='king'||type==='queen'?3200:2400,t=>{
        panel.style.opacity = Math.min(1,t*9,(1-t)*7);
      },t=>t);
    } finally { panel.hidden = true; }
  }
  return {tone,strike,show,farewell};
};
