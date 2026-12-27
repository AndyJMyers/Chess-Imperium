// Pure scoring and tactical ordering. Legality comes from the live game.
(function(root) {
  const weights = {pawn:1,knight:3,bishop:3,rook:5,queen:9,king:0};
  function tally(pieces) {
    const side = () => ({total:0,counts:Object.fromEntries(Object.keys(weights).map(k=>[k,0]))});
    const result = {white:side(),black:side()};
    for(const p of pieces) if(p.alive) {
      result[p.side].counts[p.type]++;
      result[p.side].total += weights[p.type];
    }
    result.lead = result.white.total-result.black.total;
    return result;
  }
  function scout(pieces,turn,legalMoves,pseudoMoves,court) {
    const threats=[], chances=[];
    const royals = {white:court('white'),black:court('black')};
    for(const p of pieces) {
      if(!p.alive) continue;
      const ours=p.side===turn;
      // The protected king cannot be captured, so include checking rays explicitly.
      if(!ours && royals[turn].length===1) {
        for(const m of pseudoMoves(p)) if(m.capture===royals[turn][0])
          threats.push({p,m,priority:100,check:true});
      }
      for(const m of legalMoves(p)) {
        if(!m.capture) continue;
        const victim=m.capture;
        const priority = victim.type==='king' ? (victim.emperor?40:30) : weights[victim.type];
        (ours?chances:threats).push({p,m,priority});
      }
    }
    const best = list => list.sort((a,b)=>b.priority-a.priority || weights[a.p.type]-weights[b.p.type])[0];
    return [best(threats),best(chances)].filter(Boolean);
  }
  function charges() {
    const remaining = {white:0,black:0};
    return {
      wait:side=>remaining[side],
      spend(side) {if(remaining[side])return false;remaining[side]=3;return true;},
      moved(side) {remaining[side]=Math.max(0,remaining[side]-1);}
    };
  }
  root.ImperialPosition={weights,tally,scout,charges};
})(typeof window==='undefined'?module.exports:window);
