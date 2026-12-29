'use strict';
(() => {
  const $=s=>document.getElementById(s);
  const deck=questions.map(Tide.compile);
  // Legacy IDs are read only for pre-update history and unfinished games.
  const bank=legacyQuestions.map(Tide.compile).concat(deck);
  const offset=legacyQuestions.length;
  const key='rare-tide-save-v1';
  const modes={
    classic:{label:'Unlimited',icon:'infinity',text:'Seven prompts per dive. Play as often as you like.'},
    daily:{label:'Daily',icon:'calendar',text:'One set per day, based on your local date.'},
    free:{label:'Practice',icon:'heart',text:'No timer. Take as long as you like.'}
  };
  const esc=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const icon=name=>`<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const meter=points=>(points*10).toLocaleString('en-US')+' m';
  const day=()=>{const n=new Date();return [n.getFullYear(),String(n.getMonth()+1).padStart(2,'0'),String(n.getDate()).padStart(2,'0')].join('-')};
  const record=()=>({best:0,count:0,sum:0});
  const save={
    mode:'classic',sound:true,assist:true,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,
    seen:[],stats:{classic:record(),daily:record(),free:record()},recent:[],daily:null,active:{}
  };
  try{Object.assign(save,JSON.parse(localStorage.getItem(key))||{})}catch{}
  if(save.bankVersion!==2){
    save.seen=[];
    save.bankVersion=2;
  }
  if(!save.active||save.active.mode)save.active={};
  for(const stored of [...Object.values(save.active),save.daily,...save.recent]){
    stored?.entries?.forEach(Tide.restoreRank);
  }
  if(!Object.hasOwn(modes,save.mode))save.mode='classic';
  const dialog=$('dialog');
  let screen='home',run=null,phase='',interval,deadline=0,remaining=0,modal='',sound,toastTimer,volatile=false;
  const total=r=>r.entries.reduce((n,e)=>n+e.points,0);
  const done=r=>r.entries.filter(e=>e.points>0).length;
  function persist(){
    try{localStorage.setItem(key,JSON.stringify(save))}
    catch{volatile=true}
  }
  function toast(message){
    clearTimeout(toastTimer);
    $('toast').textContent=message;
    toastTimer=setTimeout(()=>$('toast').textContent='',2600);
  }
  // Short synthetic game effects. The program makes no network or audio requests.
  function blip(kind='tap'){
    if(!save.sound)return;
    try{
      sound ||= new (window.AudioContext||window.webkitAudioContext)();
      if(sound.state==='suspended')sound.resume();
      const [a,b,d,type]={
        tap:[520,800,.075,'square'],hit:[320,1180,.22,'sine'],rare:[440,1700,.36,'triangle'],
        miss:[230,86,.24,'triangle'],dive:[593,125,.45,'sine'],tick:[720,600,.05,'sine']
      }[kind];
      let o=sound.createOscillator(),g=sound.createGain(),t=sound.currentTime;
      o.type=type;o.frequency.setValueAtTime(a,t);o.frequency.exponentialRampToValueAtTime(b,t+d);
      g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(kind==='tap'?.035:.115,t+.009);g.gain.exponentialRampToValueAtTime(.001,t+d);
      o.connect(g).connect(sound.destination);o.start(t);o.stop(t+d+.02);
    }catch{}
  }
  function setSound(){
    const label=save.sound?'Mute sound':'Enable sound';
    $('audio').title=label;$('audio').setAttribute('aria-label',label);
    $('audio').innerHTML=icon(save.sound?'sound':'mute');
  }
  function view(name){
    screen=name;
    document.body.classList.remove('descending','revealed');
    for(const id of ['home','run','results'])$(id).hidden=id!==name;
    document.body.classList.toggle('playing',name==='run');
    $('instruments').hidden=name!=='run';
    $('metrics').hidden=name!=='results';$('mode').hidden=name!=='home';
    $('sub').hidden=name==='results';
    const action=name==='home'?'Settings':name==='run'?'Pause game':'Return to menu';
    $('options').innerHTML=icon(name==='home'?'gear':name==='run'?'menu':'close');
    $('options').setAttribute('aria-label',action);$('options').title=action;
    window.scrollTo(0,0);
  }
  function readout(metres){
    const score=String(Math.round(metres/10)), depth=Math.round(metres)+'m';
    if($('dive-depth').textContent!==depth)$('dive-depth').textContent=depth;
    if($('dive-score').textContent!==score)$('dive-score').textContent=score;
  }
  function stats(){
    $('depth').textContent=meter(total(run));
    $('points').textContent=total(run)+' pts';
    readout(total(run)*10);
    Sea.update(total(run)*10);
  }
  function home(){
    cancelAnimationFrame(interval);run=null;phase='';Sea.scene(false);view('home');
    const opt=modes[save.mode];
    $('mode').innerHTML=icon(opt.icon)+`<span>${opt.label}</span><i></i>`;
    $('mode').setAttribute('aria-label','Game mode, '+opt.label);
    const resume=!!save.active[save.mode];
    const daily=save.mode==='daily'&&save.daily?.date===day();
    $('play').innerHTML=icon(daily?'chart':'play')+`<span>${daily?'View result':resume?'Resume dive':'Start dive'}</span>`;
    $('rules').innerHTML=`7 prompts <b>•</b> ${save.mode==='free'?'No timer':'25s each'}`;
    $('record').textContent=meter(save.stats[save.mode].best);
    setSound();
  }
  function checkpoint(){
    save.active[run.mode]={...run,phase:phase==='diving'?'reveal':phase,draft:phase==='ask'?($('response')?.value||''):'',remaining:phase==='ask'?remaining:0};persist();
  }
  function begin(){
    const date=day(), mode=save.mode;
    if(mode==='daily'&&save.daily?.date===date){summary(save.daily);return}
    if(mode==='daily'&&save.active.daily?.date!==date)delete save.active.daily;
    if(save.active[mode]){
      run=save.active[mode];phase=run.phase;
      view('run');Sea.scene(true);stats();
      if(phase==='reveal')showAnswer();else ask(run.remaining,run.draft||'');
      return;
    }
    const first=mode==='classic'&&!save.introPlayed;
    const featured=first?[
      'Name a country with a coastline',
      'Name a species of great ape',
      'Name a body part people have exactly two of (like ears)'
    ]:[];
    const selection=mode==='daily'?Tide.daily(deck,date):Tide.deal(deck,save.seen,Math.random,featured);
    const ids=selection.map(id=>offset+id);
    if(first)save.introPlayed=true;
    if(mode!=='daily'){
      const history=save.seen.filter(id=>!selection.includes(id)).concat(selection);
      // On completing a rotation, retain the latest set to avoid immediate repeats.
      save.seen=history.length>=deck.length?selection:history;
    }
    run={mode,date,ids,entries:[],assist:save.assist};
    view('run');Sea.scene(true);stats();ask();
  }
  function track(){
    const current=run.entries.length+(phase==='ask'?1:0);
    $('counter').textContent=`Prompt ${current} of ${Tide.rounds}`;
    $('tracker').innerHTML=run.ids.map((_,i)=>{
      const e=run.entries[i];
      if(e)return `<span class="scored" style="--tone:${e.points?e.color:'#ffc96a'}"></span>`;
      return `<span class="${phase==='ask'&&i===run.entries.length?'active':''}"></span>`;
    }).join('');
    $('tracker').setAttribute('aria-label',run.entries.length+' of '+Tide.rounds+' prompts completed');
  }
  function tick(){
    if(phase!=='ask'||dialog.open)return;
    remaining=Math.max(0,deadline-performance.now());
    if(remaining<=0){answer('timeout');return}
    const s=Math.ceil(remaining/1000);
    if($('seconds').textContent!==String(s)){
      $('seconds').textContent=s;
      if(s<=5)blip('tick');
      checkpoint();
    }
    const fraction=remaining/(Tide.limit*1000);
    $('bar').style.transform=`scaleX(${fraction})`;
    $('sweep').style.strokeDashoffset=100*(1-fraction);
    $('answer-dock').classList.toggle('low',s<=5);
    interval=requestAnimationFrame(tick);
  }
  function startClock(){
    cancelAnimationFrame(interval);
    if(phase!=='ask'||run.mode==='free')return;
    deadline=performance.now()+remaining;
    tick();
  }
  function ask(ms=Tide.limit*1000,draft=''){
    phase='ask';remaining=ms;track();Sea.result(false);
    document.body.classList.remove('descending','revealed');
    const n=run.entries.length+1, timed=run.mode!=='free', item=bank[run.ids[n-1]];
    $('playfield').innerHTML=`
      <form id="guess" novalidate>
        <div class="prompt-area">
          <div class="prompt-card">
            <p class="prompt-number">Prompt ${n} of ${Tide.rounds}</p>
            <h2 id="question">${esc(item.question)}</h2>
            <p class="hint">rarer answers sink deeper</p>
          </div>
        </div>
        <div class="dock" id="answer-dock">
          <div class="answer-controls">
            <div class="dial" ${timed?'role="timer" aria-label="Seconds remaining"':'role="img" aria-label="Untimed"'}>
              <svg aria-hidden="true" viewBox="0 0 80 80">
                <circle cx="40" cy="40" r="37" class="ring"></circle>
                <circle cx="40" cy="40" r="36" class="ring" id="sweep" pathLength="100" transform="rotate(-90 40 40)"></circle>
                <circle cx="40" cy="40" r="26" class="ring inner-ring"></circle>
              </svg>
              <span id="seconds">${timed?Math.ceil(ms/1000):icon('infinity')}</span>
            </div>
            <div class="entry">
              <span id="retry" role="status"></span>
              <input id="response" type="text" aria-labelledby="question" autocomplete="off" autocapitalize="off" autocorrect="off" enterkeyhint="send" maxlength="120" spellcheck="false" placeholder="Type your answer…" required>
              <div class="countdown" ${timed?'':'hidden'}><div id="bar"></div></div>
            </div>
            <button id="dive" class="dive-button" type="submit">Dive</button>
          </div>
        </div>
      </form>`;
    const input=$('response');
    input.value=draft;
    input.oninput=()=>{
      input.removeAttribute('aria-invalid');
      $('retry').textContent='';$('answer-dock').classList.remove('retrying');
    };
    checkpoint();
    $('guess').onsubmit=event=>{
      event.preventDefault();
      answer('submit');
    };
    input.focus({preventScroll:true});window.scrollTo(0,0);startClock();
  }
  function retry(input){
    const dock=$('answer-dock');
    input.setAttribute('aria-invalid','true');
    input.focus({preventScroll:true});input.select();
    $('retry').textContent=input.value.trim()?'Try another answer':'Type an answer first';
    dock.classList.add('retrying');
    if(save.motion)input.animate([{transform:'translateX(0)'},{transform:'translateX(-4px)'},{transform:'translateX(4px)'},{transform:'translateX(-2px)'},{transform:'translateX(0)'}],{duration:210});
    blip('tick');
  }
  function answer(reason){
    if(phase!=='ask'||dialog.open)return;
    if(run.mode!=='free'&&performance.now()>=deadline)reason='timeout';
    const input=$('response'),typed=reason==='submit'?input.value.trim():'';
    const item=bank[run.ids[run.entries.length]];
    const match=typed?Tide.grade(item,typed,run.assist):null;
    if(!match&&reason!=='timeout'){retry(input);return}
    cancelAnimationFrame(interval);
    const e={typed,reason,name:match?.name||'Time up',rank:match?.rank??-1,
      points:match?.points||0,color:match?.color||'#ffac92',
      examples:match?[]:Tide.examples(item,null).map(a=>a.name)};
    run.entries.push(e);
    phase=match?'diving':'reveal';
    checkpoint();track();
    if(!match){blip('miss');showAnswer();return}
    $('guess').inert=true;input.blur();
    document.body.classList.add('descending');
    blip('dive');
    Sea.descend(total(run)*10,readout,()=>{
      if(phase!=='diving')return;
      blip(e.rank>=3?'rare':'hit');showAnswer();
    });
  }
  function showAnswer(){
    phase='reveal';track();readout(total(run)*10);Sea.result(true);
    document.body.classList.remove('descending');
    document.body.classList.add('revealed');
    const n=run.entries.length,e=run.entries[n-1],hit=e.rank>=0;
    const label=hit?Tide.levels[e.rank].name:e.reason==='timeout'?'Time’s up':'No catch';
    const answer=hit?e.name:e.examples?.[0];
    const desc=hit?Catch.notes[e.rank]:'Ready for the next one?';
    const last=n===Tide.rounds;
    $('playfield').innerHTML=`
      <div class="catch-area" style="--tone:${e.color}">
        <div class="catch-result" role="status" aria-atomic="true">
          <div class="catch-icon">${Catch.sprite(e.rank)}</div>
          <h2 class="catch-title ${e.rank===4?'krillion-title':''}">${label}</h2>
          <p class="catch-answer">${!hit&&answer?'One answer was ':''}${answer?'“'+esc(answer)+'”':''}</p>
          <p class="catch-points"><strong>+${e.points} PTS</strong> · sink ${e.points*10}m</p>
          <p class="catch-note">${last&&!hit?'Dive complete.':desc}</p>
        </div>
      </div>
      <div class="dock catch-dock">
        <button id="next" class="descend-button">${last?'View results':'Descend'}<i aria-hidden="true"></i></button>
      </div>`;
    $('next').onclick=()=>{
      if(phase!=='reveal'||dialog.open)return;
      blip();
      if(last)finish();else ask();
    };
    $('next').focus({preventScroll:true});window.scrollTo(0,0);
  }

  function finish(){
    phase='done';
    const points=total(run),record=save.stats[run.mode];
    run.high=points>record.best;
    record.count++;record.sum+=points;record.best=Math.max(record.best,points);
    delete save.active[run.mode];
    save.recent.unshift({...run,stamp:Date.now()});
    save.recent=save.recent.slice(0,15);
    if(run.mode==='daily')save.daily=run;
    persist();summary(run);
  }
  function summary(dive,old=false){
    run=dive;phase='done';view('results');Sea.scene(true);stats();
    const score=total(run);
    $('results').innerHTML=`<div class="summary window">
      <p class="label">${run.high&&!old?'New best depth!':modes[run.mode].label+' dive'}</p>
      <h2 class="total">${meter(score)}</h2>
      <p class="caption">${score} / 700 pts &nbsp;·&nbsp; ${done(run)} / 7 correct</p>
      <div class="recap">
      ${run.entries.map((e,i)=>`<div class="answer-row" style="--tone:${e.color}">
        <span>${i+1}.</span><span>${esc(e.name)}${e.rank>=0?` <span class="tier-name">${Tide.levels[e.rank].name}</span>`:''}<small>${esc(bank[run.ids[i]]?.question||'')}</small></span><strong>+${e.points}</strong>
      </div>`).join('')}
      </div>
      <button class="primary wide" id="again">${old?'Back to log':run.mode==='daily'?'Play unlimited':'Dive again'}</button>
      <div class="footlinks"><button class="link" id="copy">Copy score</button><button class="link" id="menu">Main menu</button></div>
    </div>`;
    $('menu').onclick=home;
    $('again').onclick=()=>{
      if(old){home();open('log');return}
      save.mode=run.mode==='daily'?'classic':run.mode;
      blip('dive');begin();
    };
    $('copy').onclick=async()=>{
      const text=`krillion · ${modes[run.mode].label} · ${run.date}\n${meter(score)} · ${score}/700 points\n${run.entries.map(e=>['⬛','🟦','🩵','🟧','🟥','🟨'][e.rank+1]).join('')}`;
      try{await navigator.clipboard.writeText(text);toast('Score copied!')}
      catch{
        const box=document.createElement('textarea');box.value=text;box.readOnly=true;box.style.width='100%';
        document.querySelector('.summary').append(box);box.select();
        try{if(document.execCommand('copy')){box.remove();toast('Score copied!');return}}catch{}
        toast('Select and copy your score.');
      }
    };
  }

  const heading=text=>`<h2 id="modal-title">${text}</h2>`;
  const toggle=(key,label)=>`<div class="row"><span>${label}</span><button class="secondary switch" data-pref="${key}" aria-label="${label}" aria-pressed="${save[key]}">${save[key]?'On':'Off'}</button></div>`;
  function open(name){
    if(phase==='diving')Sea.settle();
    if(!dialog.open&&phase==='ask'){
      cancelAnimationFrame(interval);
      if(run.mode!=='free')remaining=Math.max(0,deadline-performance.now());
      checkpoint();
    }
    modal=name;
    let html='';
    if(name==='mode'){
      html=heading('Game mode')+Object.entries(modes).map(([key,m])=>
        `<button class="mode-option ${key===save.mode?'selected':''}" data-mode="${key}">${icon(m.icon)}<span>${m.label}<small>${m.text}</small></span>${key===save.mode?icon('star'):''}</button>`).join('');
    }else if(name==='help'){
      html=heading('How to play')+`
        <p>Type one answer to each of <strong>seven prompts</strong>. Press Enter or tap <strong>Dive</strong>. When you get a match, watch your dive and press <strong>Descend</strong> to continue.</p>
        <p>You have <strong>25 seconds</strong> per prompt unless you choose Practice. Try as many answers as you like before time runs out. Only a timeout earns zero points.</p>
        <p>Less obvious answers take you deeper. If the prompt asks for a pasta shape, spaghetti earns 10 points and orecchiette earns 85.</p>
        <div class="rare-list">${Tide.levels.map(l=>`<div style="--tone:${l.color}">${l.name}<b>${l.points} pts</b></div>`).join('')}</div>
        <p>Each point takes you <strong>10 metres</strong> down. A 100-point answer takes you 1,000 m.</p>
        <p>There are ${deck.length.toLocaleString('en-US')} prompts. Some prompts have fewer than five tiers. If a guess misses, try another spelling or a different answer.</p>
        <button class="primary wide" data-act="close">Got it</button>`;
    }else if(name==='settings'||name==='pause'){
      html=heading(name==='pause'?'Dive paused':'Settings')+
        toggle('sound','Sound effects')+toggle('motion','Animations')+
        (name==='pause'?`<p>${modes[run.mode].label} · ${meter(total(run))} · ${total(run)} pts</p>
          <div class="modal-buttons"><button class="primary" data-act="close">Resume</button>
          <button class="secondary" data-act="save">Save and exit</button><button class="link" data-act="quit">End dive</button></div>`:
          toggle('assist','Typo correction')+`<p>Fixes close spelling mistakes when there’s one clear match, including up to two edits in longer answers.</p><button class="primary wide" data-act="close">Done</button>`);
    }else if(name==='quit'){
      html=heading('End this dive?')+`<p>This will discard the current run. Your completed dives will stay in the log.</p>
        <div class="modal-buttons"><button class="secondary" data-act="close">Keep playing</button><button class="link danger" data-act="discard">Discard dive</button></div>`;
    }else if(name==='log'){
      const s=save.stats[save.mode];
      html=heading('Dive log')+`<div class="label">${modes[save.mode].label}</div>
        <div class="row">Dives completed <strong>${s.count}</strong></div>
        <div class="row">Best depth <strong>${meter(s.best)}</strong></div>
        <div class="row">Average depth <strong>${meter(s.count?s.sum/s.count:0)}</strong></div>
        <p>${volatile?'Storage is unavailable. Scores last until you reload.':'Scores are saved on this device.'}</p>
        <div class="label">Recent dives</div>
        ${save.recent.map((r,i)=>`<button class="row" data-history="${i}"><span>${modes[r.mode].label}<small class="subtext"> · ${esc(r.date.slice(5))}</small></span><strong>${meter(total(r))}</strong></button>`).join('')||'<p>Finish a dive to see your answers here.</p>'}`;
    }
    $('modal').innerHTML=html;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  function close(){
    dialog.close();modal='';
    if(phase==='ask'){
      $('response').focus({preventScroll:true});
      startClock();
    }
  }
  dialog.oncancel=e=>{e.preventDefault();close()};
  $('close').onclick=close;
  dialog.onclick=event=>{
    if(event.target===dialog){close();return}
    const b=event.target.closest('button');
    if(!b)return;
    const d=b.dataset;
    if(d.mode){
      save.mode=d.mode;persist();close();blip();home();
    }else if(d.pref){
      const key=d.pref;save[key]=!save[key];persist();
      b.setAttribute('aria-pressed',save[key]);b.textContent=save[key]?'On':'Off';
      if(key==='motion')Sea.motion(save.motion);
      setSound();blip();
    }else if(d.history!==undefined){
      close();summary(save.recent[Number(d.history)],true);
    }else if(d.act==='save'||d.act==='discard'){
      if(d.act==='save')checkpoint();else{delete save.active[run.mode];persist()}
      phase='';close();home();
    }else if(d.act==='quit')open('quit');
    else if(d.act==='close')close();
  };
  $('audio').onclick=()=>{save.sound=!save.sound;persist();setSound();blip()};
  $('mode').onclick=()=>{blip();open('mode')};
  $('help').onclick=()=>{blip();open('help')};
  $('log').onclick=()=>{blip();open('log')};
  $('options').onclick=()=>{blip();if(screen==='results')home();else open(screen==='run'?'pause':'settings')};
  $('play').onclick=()=>{blip('dive');begin()};
  document.addEventListener('keydown',e=>{
    if(e.repeat&&e.key==='Enter')e.preventDefault();
    if(dialog.open||e.repeat||e.isComposing)return;
    if(e.key==='Escape'&&screen==='run'){e.preventDefault();open('pause')}
    if(e.key==='Enter'&&document.activeElement===document.body){
      if(screen==='home')$('play').click();
      else if(phase==='reveal')$('next').click();
    }
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&(phase==='ask'||phase==='diving')&&!dialog.open)open('pause');
  });
  for(const [mode,saved] of Object.entries(save.active)){
    if(!saved?.ids?.every(id=>bank[id])||(mode==='daily'&&saved.date!==day())) delete save.active[mode];
  }
  // Keep the answer dock above touch keyboards on browsers that resize only the visual viewport.
  function fitViewport(){
    const viewport=window.visualViewport;
    if(viewport&&viewport.scale===1){
      document.documentElement.style.setProperty('--play-height',viewport.height+'px');
      document.documentElement.style.setProperty('--play-top',viewport.offsetTop+'px');
    }
  }
  window.visualViewport?.addEventListener('resize',fitViewport);
  window.visualViewport?.addEventListener('scroll',fitViewport);
  fitViewport();
  Sea.motion(save.motion);home();
})();
