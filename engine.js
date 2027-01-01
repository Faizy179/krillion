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
        const key=normalize(name);
        if(!key) throw Error('Empty key for '+name);
        // A repeated name in THIS prompt is the same accepted guess. Keep
        // its first assigned score; accept only previously unclaimed aliases.
        let answer=index.get(key);
        if(!answer){answer={...levels[rank],name,rank};answers.push(answer);index.set(key,answer)}
        for(const alias of aliases){
          const k=normalize(alias);
          if(k&&!index.has(k))index.set(k,answer);
        }
      }
    });
    return {topic,question,answers,index};
  }
  // Exact duplicates in wording/intent are retired from new rotations, not
  // deleted. Their old IDs and scoring still work in saved runs.
  const retiredIds=Object.freeze([602,1170,1174,1175]);
  function lazyDeck(rows,{retired=[],maxCached=12,maxEntries=120000}={}){
    const inactive=new Set(retired), cache=new Map();
    let weight=0;
    const get=(row,id)=>{
      let item=cache.get(id);
      if(item){cache.delete(id);cache.set(id,item);return item}
      item=compile(row); cache.set(id,item);weight+=item.answers.length;
      // Keep at most one very large prompt if it exceeds the entry budget.
      while(cache.size>1&&(cache.size>maxCached||weight>maxEntries)){
        const older=cache.keys().next().value;weight-=cache.get(older).answers.length;cache.delete(older);
      }
      return item;
    };
    return rows.map((row,id)=>({
      topic:row[0],question:row[1],retired:inactive.has(id),
      warm(){get(row,id)},
      get answers(){return get(row,id).answers},
      get index(){return get(row,id).index}
    }));
  }
  // One-edit candidates are generated and looked up directly. Unlike a
  // whole-bank scan, the work depends on guess length, not catalog size.
  const alphabet='abcdefghijklmnopqrstuvwxyz';
  function oneEditMatches(index,key,maxGap){
    const result=new Set(), seen=new Set();
    function check(word){if(word.length>=4&&!seen.has(word)){
      seen.add(word);const answer=index.get(word);if(answer)result.add(answer);
    }}
    for(let i=0;i<key.length;i++){
      const left=key.slice(0,i),right=key.slice(i+1);
      if(maxGap>=1)check(left+right);
      if(i+1<key.length)check(left+key[i+1]+key[i]+key.slice(i+2));
      // Four-letter substitutions were intentionally disallowed in the
      // previous matcher; retain that rule.
      if(key.length>4)for(const c of alphabet)if(c!==key[i])check(left+c+right);
    }
    if(maxGap>=1)for(let i=0;i<=key.length;i++){
      const left=key.slice(0,i),right=key.slice(i);
      for(const c of alphabet)check(left+c+right);
    }
    return result;
  }
  const lengthBuckets=new WeakMap();
  function bucket(index){
    let groups=lengthBuckets.get(index);
    if(!groups){
      groups=new Map();
      for(const pair of index){
        const word=pair[0];if(word.length<9||/\d/.test(word))continue;
        let list=groups.get(word.length);if(!list){list=[];groups.set(word.length,list)}
        list.push(pair);
      }
      lengthBuckets.set(index,groups);
    }
    return groups;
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
    const index=prompt.index;
    if(index.has(key)) return index.get(key);
    if(!key||/\d/.test(key)) return null;
    // A near match can break the requested length, prefix or spelling.
    // Curated alternatives and exact matches have already been checked.
    if(/English word|compound word|Wordle|palindrome|starts with|starting with|ends (?:in|with)|ending (?:in|with)|beginning with|letters? (?:in|long|is)|double letter|spell with the letters|without the letter|with the letter|has a[n]? [A-Z] in its name|name is exactly|name has [0-9]+ or fewer letters|name is [0-9]+ or more letters|one-word|syllable|four-letter/i.test(prompt.question))return null;
    for(const singular of [key.replace(/s$/,''),key.replace(/es$/,''),key.replace(/ies$/,'y')]){
      if(singular.length>=3&&index.has(singular)) return index.get(singular);
    }
    if(!assist||key.length<4)return null;
    // Don't turn a generic item into a branded one by adding or removing a
    // two-letter prefix (e.g. "chicken nuggets" vs "Chicken McNuggets").
    const maxLengthGap=prompt.question.includes('branded fast-food') ? 1 : 2;
    const near=oneEditMatches(index,key,maxLengthGap);
    if(near.size)return near.size===1?near.values().next().value:null;
    // Large title catalogs contain many genuine titles only two edits
    // apart. Keep one-edit autocorrection, but avoid converting a different
    // film or show into an eligible title just because it is similar.
    if(key.length<9 || (prompt.answers.length>=1000 &&
      /\b(?:TV show|TV sitcom|Netflix original|HBO show|Disney Channel|movie|film|book that has been adapted)\b/i.test(prompt.question)))return null;
    // Two edits (including adjacent swaps) can disrupt at most four of
    // five disjoint blocks. At least one block must appear unchanged.
    const blocks=Array.from({length:5},(_,i)=>key.slice(Math.floor(i*key.length/5),Math.floor((i+1)*key.length/5)));
    const groups=bucket(index);let match=null;
    for(let len=Math.max(9,key.length-maxLengthGap);len<=key.length+maxLengthGap;len++){
      for(const [word,answer] of groups.get(len)||[]){
        if(!blocks.some(block=>word.includes(block))||!withinTwo(word,key))continue;
        if(match&&match!==answer)return null;
        match=answer;
      }
    }
    return match;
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
  function deal(bank,seen=[],rng=Math.random){
    const recent=new Map(seen.map((id,i)=>[id,i]));
    const pending=shuffle(bank.map((_,id)=>id).filter(id=>!bank[id].retired),rng)
      .sort((a,b)=>(recent.get(a)??-1)-(recent.get(b)??-1));
    const selected=[], subjects=new Set();
    function take(id){
      if(!bank[id]||selected.includes(id)||selected.length>=rounds)return;
      selected.push(id);subjects.add(bank[id].topic);
    }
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
    return shuffle(selected,rng);
  }
  function daily(bank,day){
    return deal(bank,[],seeded(Number(day.replaceAll('-',''))));
  }
  function examples(prompt,except){
    // Prefer the first examples in each group for dictionary-sized lists.
    const answers=prompt.answers;
    const groups=levels.map(()=>[]);
    if(answers.length>200){
      for(const a of answers){
        const g=groups[a.rank];if(g.length<20)g.push(a);
        if(groups.every(x=>x.length===20))break;
      }
    }
    const candidates=answers.length>200?groups.flat():answers;
    const all=shuffle(candidates.filter(a=>a!==except));
    const used=new Set();
    return [4,2,0].map(rank=>{
      const choice=all.filter(a=>!used.has(a)).sort((a,b)=>Math.abs(a.rank-rank)-Math.abs(b.rank-rank))[0];
      used.add(choice);
      return choice;
    }).filter(Boolean);
  }
  return {levels,rounds,limit,retiredIds,restoreRank,normalize,compile,lazyDeck,grade,deal,daily,examples,seeded};
})();
if(typeof module!=='undefined') module.exports=Tide;
