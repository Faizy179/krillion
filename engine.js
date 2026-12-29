/* Standalone game rules. The browser and Node tests use exactly this code. */
const Tide = (() => {
  const levels = [
    ['Plankton',10,'#83aeff'],
    ['Schooler',30,'#61ebff'],
    ['Rare',60,'#ffa657'],
    ['Deep Cut',85,'#ff759c'],
    ['One in a krillion',100,'#ffda42']
  ].map(([name,points,color])=>({name,points,color}));
  const limit=25, rounds=7;
  // Rebuild the display tier for previous saves without changing their earned points.
  function restoreRank(entry){
    const score=({20:30,35:60,50:60,75:85})[entry.points]??entry.points;
    const rank=levels.findIndex(l=>l.points===score);
    entry.rank=rank;
    entry.color=levels[rank]?.color||'#ffac92';
  }
  function normalize(value) {
    return value.toLowerCase().trim().normalize('NFD').replace(/ı/g,'i').replace(/[\u0300-\u036f]/g,'')
      // Preserve language names and musical notes before stripping punctuation.
      .replace(/^c\+\+$/, 'cplusplus').replace(/^([a-g])#$/, '$1sharp')
      .replace(/^(the|an|a)\s+/,'').replace(/&/g,'and').replace(/[^a-z0-9]/g,'');
  }
  function compile(item){
    let [topic,question,...raw]=item;
    if(raw.length!==levels.length) throw Error('Expected '+levels.length+' tiers for '+question);
    const answers=[], index=new Map();
    raw.forEach((line,rank)=>{
      for(const pair of line.split('|')){
        if(!pair.trim()) continue;
        const [name,...aliases]=pair.trim().split('~');
        const answer={...levels[rank],name,rank};
        answers.push(answer);
        for(const alias of [name,...aliases]){
          const key=normalize(alias);
          if(!key) throw Error('Empty key for '+name);
          if(index.has(key)&&index.get(key)!==answer)
            throw Error('Duplicate '+key+' in '+question);
          index.set(key,answer);
        }
      }
    });
    return {topic,question,answers,index};
  }
  // Fast one-edit check including adjacent transpositions.
  function oneEdit(a,b){
    if(Math.abs(a.length-b.length)>1) return false;
    if(a.length>b.length) return oneEdit(b,a);
    let i=0;
    while(i<a.length&&a[i]===b[i]) i++;
    if(b.length!==a.length) return a.slice(i)===b.slice(i+1);
    return a.slice(i+1)===b.slice(i+1) ||
      (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
  }
  // A second edit is allowed on long answers. Limit work to the diagonal band.
  function withinTwo(a,b){
    if(Math.abs(a.length-b.length)>2)return false;
    let prev2,prev=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){
      const next=[i];
      let best=3;
      for(let j=Math.max(1,i-2);j<=Math.min(b.length,i+2);j++){
        let cost=Math.min((next[j-1]??3)+1,(prev[j]??3)+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
        if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])cost=Math.min(cost,prev2[j-2]+1);
        next[j]=cost;best=Math.min(best,cost);
      }
      if(best>2)return false;
      prev2=prev;prev=next;
    }
    return prev[b.length]<=2;
  }
  function grade(prompt,input,assist=true){
    let key=normalize(input);
    if((!key||input.trim()==="&")&&prompt.question.includes('punctuation mark')){
      const symbols={'&':'ampersand','.':'period',',':'comma','?':'questionmark','!':'exclamationmark',';':'semicolon',':':'colon','-':'hyphen','/':'slash','…':'ellipsis','...':'ellipsis','(':'parenthesis',')':'parenthesis','()':'parentheses','*':'asterisk','"':'quotationmark',"'":'apostrophe','_':'underscore','[':'bracket',']':'bracket','—':'emdash','–':'endash','{':'brace','}':'brace'};
      key=symbols[input.trim()]||'';
    }
    if(prompt.index.has(key)) return prompt.index.get(key);
    if(!key||/\d/.test(key)) return null;
    for(const singular of [key.replace(/s$/,''),key.replace(/es$/,''),key.replace(/ies$/,'y')]){
      if(singular.length>=3&&prompt.index.has(singular)) return prompt.index.get(singular);
    }
    // A typo must never defeat an explicit spelling constraint.
    if(!assist||key.length<4||/English word|compound word|starts with|ends in|beginning with|letter[s]? (?:in|long)/i.test(prompt.question))return null;
    // Don't turn a generic item into a branded one by adding or removing a
    // two-letter prefix (e.g. "chicken nuggets" vs "Chicken McNuggets").
    const maxLengthGap=prompt.question.includes('branded fast-food') ? 1 : 2;
    let match=null,best=3,tie=false;
    for(const [word,answer] of prompt.index){
      if(word.length<4||Math.abs(word.length-key.length)>maxLengthGap||/\d/.test(word))continue;
      let distance;
      if(oneEdit(word,key)){
        // Short words carry more ambiguity. Allow transpositions and dropped letters.
        if(Math.min(word.length,key.length)===4&&word.length===key.length&&
          word.split('').sort().join('')!==key.split('').sort().join(''))continue;
        distance=1;
      }else if(best>1&&Math.min(word.length,key.length)>=9&&withinTwo(word,key)){
        distance=2;
      }else continue;
      if(distance<best){best=distance;match=answer;tie=false}
      else if(answer!==match)tie=true;
    }
    return tie?null:match;
  }
  function seeded(number){
    let value=number>>>0;
    return ()=>{ value=(Math.imul(1664525,value)+1013904223)>>>0;return value/4294967296; };
  }
  function shuffle(items,rng=Math.random){
    let copy=[...items];
    for(let i=copy.length-1;i>0;i--){
      const j=Math.floor(rng()*(i+1));
      [copy[i],copy[j]]=[copy[j],copy[i]];
    }
    return copy;
  }
  // Select unseen questions before revisiting old ones. Vary topics wherever possible.
  function deal(bank,seen=[],rng=Math.random,featured=[]){
    const recent=new Map(seen.map((id,i)=>[id,i]));
    const pending=shuffle(bank.map((_,id)=>id),rng)
      .sort((a,b)=>(recent.get(a)??-1)-(recent.get(b)??-1));
    const selected=[], subjects=new Set();
    function take(id){
      if(!bank[id]||selected.includes(id)||selected.length>=rounds)return;
      selected.push(id);subjects.add(bank[id].topic);
    }
    for(const q of featured){
      const id=bank.findIndex(c=>c.question===q);
      if(!recent.has(id))take(id);
    }
    const fixed=selected.length;
    for(const repeat of [false,true]){
      for(const id of pending){
        if(selected.length>=rounds)break;
        if(recent.has(id)===repeat&&!subjects.has(bank[id].topic))take(id);
      }
      for(const id of pending){
        if(selected.length>=rounds)break;
        if(recent.has(id)===repeat)take(id);
      }
    }
    return selected.slice(0,fixed).concat(shuffle(selected.slice(fixed),rng));
  }
  function daily(bank,day){
    return deal(bank,[],seeded(Number(day.replaceAll('-',''))));
  }
  function examples(prompt,except){
    // Prefer the first examples in each group for dictionary-sized lists.
    const candidates=prompt.answers.length>200
      ? levels.flatMap((_,rank)=>prompt.answers.filter(a=>a.rank===rank).slice(0,20))
      : prompt.answers;
    const all=shuffle(candidates.filter(a=>a!==except));
    const used=new Set();
    return [4,2,0].map(rank=>{
      const choice=all.filter(a=>!used.has(a)).sort((a,b)=>Math.abs(a.rank-rank)-Math.abs(b.rank-rank))[0];
      used.add(choice);
      return choice;
    }).filter(Boolean);
  }
  return {levels,rounds,limit,restoreRank,normalize,compile,grade,deal,daily,examples,seeded};
})();
if(typeof module!=='undefined') module.exports=Tide;
