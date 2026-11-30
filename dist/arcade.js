(() => {
  'use strict';
  const YR=window.YR, audio=YR.Audio, $=id=>document.getElementById(id);
  const panel=$('panel'), body=$('panel-body');
  const icon=name=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  const stageNumber=n=>String(n+1).padStart(2,'0');
  const scoreText=n=>Math.round(n).toString().padStart(6,'0');
  const names={preston:'Preston',yuki:'Yuki'};
  const pressed=new Set(), touch=new Map(), padPrevious=new Map();
  const fullscreenMedia=window.matchMedia('(display-mode: fullscreen)');
  let expandedInWindow=false, switchingScreen=false;
  const boundKeys=new Set(['KeyW','KeyA','KeyS','KeyD','KeyF','KeyG','KeyT','KeyR','KeyH','ShiftLeft','ShiftRight','Space','KeyQ','Digit2','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','KeyJ','KeyK','KeyO','KeyL','KeyU','KeyI','Escape','KeyP']);
  const touchDevice=window.matchMedia('(pointer: coarse)');
  let match, arena, modal='', modePick='solo', returnToGuide='menu', wantedMode='solo';
  let lastFrame=performance.now(), accumulator=0, hitStop=0, introTime=0, noticeTime=0, noticePriority=0, resultTime=0, stepsSound=0;
  let hudCache={}, hudRefs={}, muted=read('muted',false)===true;
  let browserStorage;try{browserStorage=window.localStorage;}catch{}
  const scores=YR.Leaderboard.open(browserStorage);
  let earlierBest=read('leaderboard-earlier-best',null);
  if(earlierBest===null){
    earlierBest=Number(read('best',0))||0;write('leaderboard-earlier-best',earlierBest);
  }
  let boardMode='solo',boardDifficulty='normal',boardFrom='title';
  const sound=(name,pan=0)=>audio?.sfx(name,pan);
  function read(key,fallback) {
    try {
      const item=localStorage.getItem('yokohama-rumble-v1-'+key);
      return item===null?fallback:JSON.parse(item);
    } catch {return fallback;}
  }
  function write(key,value) {
    try{
      const id='yokohama-rumble-v1-'+key;
      if(value===null) localStorage.removeItem(id); else localStorage.setItem(id,JSON.stringify(value));
    }catch{/* Play also works when the browser disables local storage. */}
  }
  const slotKey=(mode,difficulty)=>'run-'+mode+'-'+difficulty;
  const clockText=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
  const specialNames={preston:'Thunder Dash',yuki:'Cherry Blossom Spin'};
  const superName='Sakura Thunderstorm';
  let difficultyPick=Object.hasOwn(YR.difficulties,read('difficulty','normal'))?read('difficulty','normal'):'normal';
  function checkpoint(mode,difficulty) {
    const key=slotKey(mode,difficulty);
    let s=read(key,null);
    if (!s && difficulty==='normal') {
      const old=read('run-'+mode,null);
      if (old && Number.isInteger(old.stage) && YR.route[old.stage] && Number.isFinite(old.score)) {
        s={stage:old.stage,score:old.score,lead:old.lead,legacy:true};
        write(key,s);write('run-'+mode,null);
      }
    }
    if(!s || !Number.isInteger(s.stage) || !YR.route[s.stage] || !Number.isFinite(s.score) || s.score<0) return null;
    return {...s,score:Math.floor(s.score),lead:s.lead==='yuki'?'yuki':'preston',mode,difficulty};
  }
  function saveStage(next=false) {
    if(match.practice)return;
    const stage=match.stage+(next?1:0);
    if(!YR.route[stage]) return;
    write(slotKey(match.mode,match.difficulty),{stage,score:next?match.score:match.startingScore,
      lead:match.lead,ranks:match.ranks,knockouts:next?{}:match.knockouts,
      charges:next?match.charges:match.entryCharges,runId:match.runId});
  }
  function finishRun(){
    for(const mode of ['solo','coop']){
      const key=slotKey(mode,match.difficulty);
      if(read(key,null)?.runId===match.runId)write(key,null);
    }
  }
  function volumeUI(){
    const btn=$('volume');
    btn.innerHTML=icon(muted?'mute':'volume')+'<span>Sound '+(muted?'off':'on')+'</span>';
    btn.setAttribute('aria-label',muted?'Turn sound on':'Mute audio');
    btn.setAttribute('aria-pressed',String(muted));
    const pauseSound=body.querySelector('[data-do="sound"]');
    if(pauseSound)pauseSound.textContent=btn.getAttribute('aria-label');
    audio?.setMuted(muted);
  }
  function nativeFullscreen(){
    return document.fullscreenElement || document.webkitFullscreenElement;
  }
  function canRequestFullscreen(){
    return document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? false;
  }
  function syncFullscreen(){
    const native=!!nativeFullscreen();
    const managedByBrowser=fullscreenMedia.matches && !native && !expandedInWindow;
    const active=native || expandedInWindow || managedByBrowser;
    document.documentElement.classList.toggle('fullscreen-layout',active);
    const button=$('fullscreen');
    const label=expandedInWindow?'Exit expanded view':active?'Exit full screen':canRequestFullscreen()?'Enter full screen':'Expand game';
    button.hidden=managedByBrowser;
    button.title=label;
    button.setAttribute('aria-label',label);
    button.querySelector('use').setAttribute('href',active?'#i-collapse':'#i-expand');
    const pauseButton=body.querySelector('[data-do="fullscreen"]');
    if(pauseButton){pauseButton.textContent=label;pauseButton.hidden=managedByBrowser;}
  }
  async function toggleFullscreen(){
    if(switchingScreen)return;
    switchingScreen=true;
    try{
      if(nativeFullscreen()){
        const exit=document.exitFullscreen || document.webkitExitFullscreen;
        await exit.call(document);
      }else if(expandedInWindow){
        expandedInWindow=false;
      }else{
        const root=document.documentElement;
        try{
          if(!canRequestFullscreen())expandedInWindow=true;
          else if(root.requestFullscreen)await root.requestFullscreen({navigationUI:'hide'});
          else await root.webkitRequestFullscreen();
        }catch{expandedInWindow=true;}
        if(expandedInWindow)$('live-status').textContent='Game expanded to fit this browser window.';
      }
    }catch{$('live-status').textContent='Use your browser’s fullscreen control to exit.';}
    finally{switchingScreen=false;syncFullscreen();}
  }
  function activateAudio(){audio?.unlock();}
  function clearInput(){
    pressed.clear();touch.clear();
    document.querySelectorAll('.held').forEach(b=>b.classList.remove('held'));
    accumulator=0;
  }
  function closePanel() {
    if(panel.open) panel.close();
    modal='';clearInput();
  }
  function showPanel(id,kicker,title,content,closable=true) {
    clearInput();modal=id;
    panel.dataset.view=id;
    body.innerHTML=(closable?'<button class="close-panel" aria-label="Close dialog" data-do="back">'+icon('close')+'</button>':'')+
      '<div class="dialog-top">'+kicker+'</div><h2 id="panel-title">'+title+'</h2>'+content+
      (id==='loading'?'':'<div class="pad-hint" data-closable="'+closable+'"></div>');
    syncPadHints();
    if(!panel.open) panel.showModal();
    panel.scrollTop=0;
    const first=body.querySelector('[data-main]')||body.querySelector('.button,.fighter-pick,button');
    first?.focus({preventScroll:true});
  }
  function action(label,id,primary=false) {
    return '<button class="button '+(primary?'primary':'secondary')+'" data-do="'+id+'" '+(primary?'data-main':'')+'>'+label+'</button>';
  }
  function home(){
    closePanel();arena?.reset();match=null;
    document.body.classList.remove('in-match');
    $('game-screen').hidden=true;$('title-screen').hidden=false;
    audio?.setScene('menu');audio?.setPaused(false);
    const checkpoints=['solo','coop'].flatMap(m=>Object.keys(YR.difficulties).map(d=>checkpoint(m,d))).filter(Boolean);
    const high=checkpoints.length?Math.max(...checkpoints.map(s=>s.stage)):0;
    const won=read('best',0)>0;
    const icons=['town','tower','plane','train','dojo'];
    $('route-list').innerHTML=YR.route.map((stage,i)=>
      '<li class="route-stop '+(won&&!checkpoints.length?'done':i===high?'active':i<high?'done':'')+'"><span class="stop-icon">'+icon(icons[i])+'</span>'+
      '<span><small>STAGE '+stageNumber(i)+'</small><strong>'+stage.name+'</strong></span><i class="route-connector" aria-hidden="true"></i></li>').join('');
    const best=Math.max(scores.best(),Number(read('best',0))||0);
    $('route-note').textContent=best?'BEST '+scoreText(best):'5 STAGES';
    $('live-status').textContent='Yokohama Rumble title screen.';
    if(document.body.classList.contains('pad-mode'))$('solo').focus({preventScroll:true});
  }
  function selectMode(mode){
    activateAudio();sound('select');wantedMode=mode;
    const choices=Object.entries(YR.difficulties).map(([id,d])=>
      '<button class="difficulty-choice" data-do="difficulty-'+id+'" '+(difficultyPick===id?'data-main':'')+'><b>'+d.name+'</b><span>'+d.description+'</span></button>').join('');
    showPanel('difficulty',mode==='coop'?'LOCAL CO-OP':'SOLO RUN','Choose difficulty',
      '<div class="difficulty-choices">'+choices+'</div>');
  }
  function chooseDifficulty(level){
    difficultyPick=level;write('difficulty',level);
    const s=checkpoint(wantedMode,level);
    if(s){
      showPanel('continue',YR.difficulties[level].name.toUpperCase(),'Back on the road',
        '<p>Your checkpoint is at stage '+stageNumber(s.stage)+', <strong>'+YR.route[s.stage].name+'</strong>.</p>'+
        (s.legacy?'<p>This older save keeps your stage and score. Verified belt promotions start at white.</p>':'')+
        '<div class="dialog-actions">'+action('Continue run','continue',true)+action('Start from Monroe','fresh')+'</div>');
    }else freshMode(wantedMode);
  }
  function freshMode(mode){
    modePick=mode;
    if(mode==='coop'){
      showPanel('coop','LOCAL CO-OP','Team up',
        '<p>Player one is <strong>Preston</strong>. Player two is <strong>Yuki</strong>. Use two controllers or share a keyboard. With one controller, start with it to play Preston, or start on the keyboard to give the controller to Yuki.</p>'+
        '<div class="dialog-actions">'+action('Start co-op','go-coop',true)+'</div>'+
        controlTable(document.body.classList.contains('pad-mode')?'gamepads':'keyboard'));
      return;
    }
    showPanel('select','SOLO RUN','Choose your fighter',
      '<p>Your sibling fights beside you. Swap with <kbd>Q</kbd> or click the left stick.</p>'+
      '<div class="fighter-picks">'+
      '<button class="fighter-pick" style="--accent:#799caf" data-do="preston" data-main><span class="portrait preston"></span><span class="pick-caption"><b>Preston</b><small>Age 8 · Stronger strikes</small></span></button>'+
      '<button class="fighter-pick" style="--accent:#ff8760" data-do="yuki"><span class="portrait yuki"></span><span class="pick-caption"><b>Yuki</b><small>Age 4 · Faster combos</small></span></button></div>');
  }
  const bindings=[
    ['Move','Left stick / D-pad','Left stick / D-pad','W A S D','Arrow keys'],
    ['Punch','X','□ Square','F','J'],['Kick','Y','△ Triangle','G','K'],
    ['Jump','A','× Cross','Space','L'],['Throw','B','○ Circle','T','O'],
    ['Guard','LB','L1','R','U'],['Special','RB','R1','H','I'],
    ['Team super · solo','RT','R2','Shift + H','—'],
    ['Swap · solo','View / L3','Create, Share / L3','Q','—'],
    ['Pause','Menu','Options','P / Esc','P / Esc']
  ];
  function controlTable(tab){
    const pad=tab==='gamepads',offset=pad?1:3;
    return '<table class="controls-table"><thead><tr><th scope="col">Action</th><th scope="col">'+(pad?'Xbox':'Player 1')+
      '</th><th scope="col">'+(pad?'PlayStation':'Player 2')+'</th></tr></thead><tbody>'+
      bindings.map(row=>'<tr><th scope="row">'+row[0]+'</th><td>'+row[offset]+'</td><td>'+row[offset+1]+'</td></tr>').join('')+'</tbody></table>';
  }
  function guide(tab){
    activateAudio();sound('select');
    returnToGuide=match?'pause':'menu';
    if(match) audio?.setPaused(true);
    const tabs={gamepads:'Gamepads',keyboard:'Keyboard',moves:'Moves'};
    if(!Object.hasOwn(tabs,tab))tab=document.body.classList.contains('pad-mode')?'gamepads':'moves';
    const selectors=Object.entries(tabs).map(([key,label])=>'<button class="score-filter" data-do="guide-'+key+
      '" aria-pressed="'+(tab===key)+'" '+(tab===key?'data-main':'')+'>'+label+'</button>').join('');
    const moves='<dl class="move-list"><dt>Throw</dt><dd>Get close to a light enemy. Hold left or right and tap Throw to send them into the crowd. Stone Ogres and bosses stay planted.</dd>'+
      '<dt>Launcher</dt><dd>Punch, punch, then kick to pop a light enemy into the air. Either sibling can land up to two follow-up hits before it lands.</dd>'+
      '<dt>Specials</dt><dd>Fill your meter to use Preston’s Thunder Dash or Yuki’s Cherry Blossom Spin. With both meters full, use Team super in solo or press Special together in co-op.</dd>'+
      '<dt>Survival &amp; belts</dt><dd>Grab fruit to heal. Stand beside a fallen sibling for a second to revive them. Each sibling earns black belt by clearing all five stages without a knockout.</dd></dl>';
    const joining=tab==='gamepads'?'Use the D-pad or left stick in menus. A / Cross selects. B / Circle goes back. A second controller can join a solo run with Menu / Options.':
      'Press 2 to bring a second player into a solo run. In co-op, press both Special buttons together for the team super.';
    showPanel('guide','CONTROLS','How to play','<div class="guide-tabs" role="group" aria-label="Control guide">'+selectors+'</div>'+
      (tab==='moves'?moves:controlTable(tab)+'<p class="guide-tip">'+joining+'</p>')+
      '<div class="dialog-actions">'+(!match?action('Practice dojo','practice',true):'')+action('Done','back')+'</div>');
  }
  function pause(reason){
    if(!match || match.status!=='playing')return;
    audio?.setPaused(true);
    const stats=match.practice?match.drills.size+' of 3 practice drills complete':match.rules.name+' · '+clockText(match.playSeconds)+' · '+match.defeated+' enemies defeated';
    showPanel('pause',match.practice?'PRACTICE DOJO':'STAGE '+stageNumber(match.stage)+' · '+match.data.name.toUpperCase(),'Game paused',
      '<p class="pause-summary"></p><div class="dialog-actions">'+action('Resume','resume',true)+action('Controls','guide')+
      (match.practice?action('Reset drills','practice'):action('Leaderboard','scores'))+
      (match.mode==='solo' && match.team.every(p=>p.hp>0)?action('Swap sibling','swap'):'')+action($('volume').getAttribute('aria-label'),'sound')+
      action($('fullscreen').title,'fullscreen')+action(match.practice?'Leave dojo':'Title screen','home')+'</div>');
    body.querySelector('.pause-summary').textContent=typeof reason==='string' && reason?reason:stats;
    syncFullscreen();
  }
  function back(){
    sound('select');
    if(modal==='initials')return results();
    if(modal==='scores'){
      if(boardFrom==='result')return results();
      if(boardFrom==='pause')return pause();
      home();$('leaderboard').focus({preventScroll:true});return;
    }
    if(modal==='guide' && returnToGuide==='pause')return pause();
    if(modal==='pause')return resume();
    if(modal==='result'||modal==='victory'||modal==='lost')return;
    if(modal==='error')return home();
    if(modal==='loading')return;
    if(modal==='continue')return selectMode(wantedMode);
    if(modal==='select'||modal==='coop')return checkpoint(wantedMode,difficultyPick)?chooseDifficulty(difficultyPick):selectMode(wantedMode);
    closePanel();if(!match)$('solo').focus({preventScroll:true});
  }
  function resume(){closePanel();audio?.setPaused(false);lastFrame=performance.now();}
  function healthMarkup(kind){
    return '<span class="portrait '+kind+'" aria-hidden="true"></span><div class="vitals"><div class="fighter-name">'+
      names[kind].toUpperCase()+'<em></em></div><div class="life-rail" role="progressbar" aria-label="'+names[kind]+' health" aria-valuemin="0" aria-valuemax="100"><i></i></div>'+
      '<div class="power-rail" role="progressbar" aria-label="'+names[kind]+' special power" aria-valuemin="0" aria-valuemax="100"><i></i></div>'+
      '<div class="fighter-detail"><span class="fighter-belt"><i></i><span></span></span><span class="power-state"></span></div></div>';
  }
  async function start(options) {
    activateAudio();
    const foes=options.practice?['zombie']:YR.route[options.stage||0].waves.flat();
    const roster=[...new Set(['preston','yuki',...foes])];
    if (!YR.IllustratedFighters.isReady(roster)) {
      showPanel('loading','YOKOHAMA RUMBLE','Entering the arena','<p>Loading the fighters for '+YR.route[options.stage||0].name+'…</p>',false);
      const request=body.firstElementChild;
      try {
        await YR.IllustratedFighters.prepare(roster);
      } catch (error) {
        if (modal!=='loading'||body.firstElementChild!==request) return;
        console.error('Could not load the fighters',error);
        showPanel('error','FIGHTERS','Couldn’t load the artwork','<p>Return to the title screen to try again.</p><div class="dialog-actions">'+action('Title screen','home',true)+'</div>',false);
        return;
      }
      if (modal!=='loading'||body.firstElementChild!==request) return;
    }
    closePanel();clearInput();
    $('title-screen').hidden=true;$('game-screen').hidden=false;document.body.classList.add('in-match');
    try{
      arena=arena||new YR.Arena($('arena'),$('world-labels'));
      match=new YR.Match(options);
      assignPadsForRun();
      match.entryCharges=match.charges;
      match.playSeconds=0;
      arena.resize();arena.load(match);
    }catch(error){
      console.error('Could not open the arena',error);
      match=null;
      showPanel('error','GRAPHICS','Arena unavailable','<p>The 3D arena needs WebGL. Enable graphics acceleration in your browser or try a WebGL-compatible browser.</p><div class="dialog-actions">'+action('Title screen','home',true)+'</div>',false);
      return;
    }
    hitStop=0;accumulator=0;introTime=2.9;noticeTime=0;resultTime=0;stepsSound=0;hudCache={};
    $('combo').hidden=true;$('event-note').hidden=true;$('boss-bar').hidden=true;
    for(const p of match.team){
      const el=$('hud-'+p.kind);
      el.innerHTML=healthMarkup(p.kind);
      hudRefs[p.kind]={hp:el.querySelector('.life-rail i'),bar:el.querySelector('.life-rail'),slot:el.querySelector('em'),belt:el.querySelector('.fighter-belt'),
        power:el.querySelector('.power-rail'),state:el.querySelector('.power-state')};
    }
    $('viewport').classList.toggle('practice',match.practice);
    $('dojo-drill').hidden=!match.practice;
    $('hud-stage').textContent=match.practice?'DOJO DRILLS':match.rules.name.toUpperCase()+' · '+stageNumber(match.stage)+'/05';
    $('place-line').textContent=match.practice?'PRACTICE DOJO':match.data.place.toUpperCase();
    const intro=$('stage-intro');intro.hidden=match.practice;
    intro.querySelector('span').textContent='STAGE '+stageNumber(match.stage)+' · '+match.data.name.toUpperCase();
    intro.querySelector('strong').textContent=match.data.title;intro.querySelector('small').textContent=match.data.story;
    $('live-status').textContent=match.practice?'Practice dojo. Move next to a training partner to try a throw.':match.data.title+'. '+match.data.story;
    saveStage();
    audio?.setScene(match.stage,false);audio?.setPaused(false);sound('join');
    updateHUD();
    window.scrollTo(0,0);lastFrame=performance.now();
  }
  function practiceDojo(){
    const previous=match?.practice?match:null;
    return start({practice:true,stage:4,mode:previous?.mode||'solo',lead:previous?.lead||'preston'});
  }
  $('practice').onclick=practiceDojo;
  function updateDrill(pad){
    const keys=pad || (touchDevice.matches?{throw:'Throw',punch:'Punch',kick:'Kick'}:{throw:'T',punch:'F',kick:'G'});
    let title,tip;
    if(!match.drills.has('throw')){
      title='Directional throw';tip='Step close. Hold left or right and tap '+keys.throw+'.';
    }else if(!match.drills.has('launch')){
      title='Launcher';tip='Tap '+keys.punch+' → '+keys.punch+' → '+keys.kick+' near a training partner.';
    }else if(!match.drills.has('air')){
      title='Air follow-up';tip='Launch or toss a partner, then hit them before they land.';
    }else{
      title='Drills complete';tip='Keep experimenting, or open Pause to leave the dojo.';
    }
    if(hudCache.drill===tip)return;
    const drill=$('dojo-drill');
    drill.firstElementChild.textContent=title;drill.lastElementChild.textContent=tip;
    hudCache.drill=tip;
  }
  function updateHUD(){
    for(const p of match.team){
      const refs=hudRefs[p.kind], value=Math.ceil(100*p.hp/p.maxHp), power=Math.floor(p.power);
      const slot=match.mode==='coop'?(p.kind==='preston'?'1P':'2P'):(p.kind===match.lead?'1P':'CPU');
      const token=[value,slot,p.rank,p.knockedOut,power,!!p.linkUntil].join('/');
      if(hudCache[p.kind]===token)continue;
      hudCache[p.kind]=token;
      refs.hp.style.width=value+'%';refs.bar.setAttribute('aria-valuenow',String(value));refs.slot.textContent=slot;
      refs.belt.style.setProperty('--belt',YR.belts[p.rank][1]);
      refs.belt.lastElementChild.textContent=YR.belts[p.rank][0]+(p.knockedOut?' · held':' belt');
      refs.power.firstElementChild.style.width=power+'%';refs.power.setAttribute('aria-valuenow',String(power));
      refs.power.classList.toggle('ready',power===100);
      refs.state.textContent=p.linkUntil?'LINK!':power===100?'READY':'PWR '+power+'%';
    }
    const score=match.practice?match.drills.size+' / 3':scoreText(match.score);
    if(hudCache.score!==score){$('hud-score').textContent=score;hudCache.score=score;}
    const meter=match.dogs.length?100:Math.round(match.dogPower);
    if(hudCache.meter!==meter){$('dog-meter').querySelector('b').style.width=meter+'%';hudCache.meter=meter;}
    const trick=match.time<match.trickUntil?match.trickLabel:'';
    if(hudCache.combo!==match.combo || hudCache.trick!==trick){
      const combo=$('combo');
      combo.hidden=match.combo<3 && !trick;
      combo.querySelector('strong').textContent=match.combo;
      combo.querySelector('strong').hidden=combo.querySelector('span').hidden=match.combo<3;
      $('move-callout').textContent=trick;$('move-callout').hidden=!trick;
      hudCache.combo=match.combo;hudCache.trick=trick;
    }
    const boss=match.enemies.find(e=>YR.foes[e.kind].boss && !e.dead);
    $('boss-bar').hidden=!boss;
    if(boss && hudCache.boss!==boss.hp){$('boss-bar').querySelector('span').textContent=YR.foes[boss.kind].name.toUpperCase();$('boss-bar').querySelector('b').style.width=(boss.hp/boss.maxHp*100)+'%';hudCache.boss=boss.hp;}
    const help=match.team.find(p=>p.hp<=0);
    const obj=help?'STAND BY '+names[help.kind].toUpperCase()+' TO REVIVE':match.status==='clear'?'STAGE CLEAR':
      match.inWave?(boss?'BOSS BOUT':match.assaultRemaining>0?'HOLD OUT · '+Math.ceil(match.assaultRemaining)+'s':'ROUND '+(match.gate+1)+' / '+match.data.waves.length+' · '+match.remainingEnemies+' LEFT'):
      'GO  →  '+match.data.exit.toUpperCase();
    if(hudCache.objective!==obj){$('objective').textContent=obj;hudCache.objective=obj;}
    const pad=document.body.classList.contains('pad-mode')?padLabels():null;
    if(match.practice)updateDrill(pad);
    const hint=match.superReady?(match.mode==='coop'?'BOTH PRESS SPECIAL · TEAM SUPER':(pad?pad.super:'SHIFT + H')+' · TEAM SUPER'):
      pad?[pad.punch+' Punch',pad.kick+' Kick',pad.jump+' Jump',pad.throw+' Throw',pad.special+' Special',pad.pause+' Pause'].join(' · '):
      'F Punch · G Kick · Space Jump · T Throw · H Special · Esc Pause';
    if(hudCache.hint!==hint){$('playing-controls').textContent=hint;hudCache.hint=hint;}
    $('viewport').classList.toggle('super-ready',match.superReady);
  }
  function note(message,seconds=1.45,priority=1){
    if(noticeTime>0 && priority<noticePriority)return;
    noticePriority=priority;
    $('stage-intro').hidden=true;introTime=0;
    $('event-note').textContent=message;$('event-note').hidden=false;noticeTime=seconds;
    $('live-status').textContent=message;
  }
  function receive(e) {
    arena.event(e);
    const pan=e.a?Math.max(-.8,Math.min(.8,(e.a.x-arena.cx)/4)):0;
    switch(e.type){
      case 'swing':sound(e.attack,pan);break;
      case 'hit':
        sound(e.big?'heavy':'hit',pan);
        if(match.team.includes(e.source) && (match.mode==='coop' || e.source.kind===match.lead))
          hitStop=Math.max(hitStop,e.ko?.052:e.big?.034:.019);
        break;
      case 'hurt':sound('hurt',pan);hitStop=Math.max(.033,hitStop);break;
      case 'jump':sound('jump',pan);break;
      case 'block':sound('guard',pan);break;
      case 'wave':note('ROUND '+e.wave+'  /  '+match.data.waves.length,.83);break;
      case 'open':if(match.status!=='clear')note('PATH CLEAR   →',.98);break;
      case 'dogs':sound('bark',-.36);note('SHUKI + TACO  ·  CORGI RUSH!',1.65);break;
      case 'boss':audio?.setScene(match.stage,true);sound('boss');note('BOSS  ·  '+YR.foes[e.kind].name.toUpperCase(),1.85,2);break;
      case 'warning':note(YR.moves[e.move].label.toUpperCase(),.92);break;
      case 'enrage':note(YR.foes[e.a.kind].name.toUpperCase()+'  ·  SECOND WIND',1.1);break;
      case 'cast':sound('cast',pan);break;
      case 'shock':case 'impact':sound('heavy',pan);break;
      case 'heal':sound('heal',pan);break;
      case 'special':sound(e.a.kind==='preston'?'thunder':'blossom',pan);note(specialNames[e.a.kind].toUpperCase(),.85,2);break;
      case 'super':sound('super');note(superName.toUpperCase()+'  ·  TEAM SUPER',1.35,3);break;
      case 'turbulence':note('TURBULENCE  ·  WATCH THE LUGGAGE!',1.3);break;
      case 'deflect':sound('heavy',pan);note('LUGGAGE RETURN!',.75);break;
      case 'down':saveStage();note('HELP '+names[e.a.kind].toUpperCase()+' UP!',1.5,4);break;
      case 'revive':sound('join',pan);note(names[e.a.kind].toUpperCase()+' IS BACK!',1.15);break;
      case 'swap':sound('select');note('YOU ARE '+names[e.kind].toUpperCase(),.8);break;
      case 'join':{
        const old=slotKey('solo',match.difficulty);
        if(!match.practice && read(old,null)?.runId===match.runId)write(old,null);
        sound('join');saveStage();note('PLAYER 2 JOINED  ·  YUKI',1.2);break;
      }
      case 'clear':{
        const last=match.stage===YR.route.length-1;
        $('event-note').hidden=true;$('stage-intro').hidden=true;$('combo').hidden=true;
        resultTime=last?1.25:.78;
        if(last){
          saveScore();
          finishRun();write('best',Math.max(Number(read('best',0))||0,match.score));
          audio?.setScene('win');sound('win');
        }else{saveStage(true);sound('belt');}
        for(const p of match.team){const v=arena.objects.get(p.id);if(v)YR.Fighters.setBelt(v.model,YR.belts[p.rank][1]);}
        break;
      }
      case 'lost':saveScore();finishRun();audio?.setScene('lose');sound('lose');resultTime=.65;break;
    }
  }
  function saveScore(){
    match.scoreEntry=scores.record(match,read('initials-'+match.mode,''));
  }
  function scoreResult(){
    const entry=match.scoreEntry;
    if(!entry)return '';
    const rank=scores.list(entry.mode,entry.difficulty).findIndex(e=>e.id===entry.id)+1;
    return '<div class="score-result">'+icon('trophy')+'<div><small>'+ (scores.persistent?'DEVICE LEADERBOARD':'SESSION LEADERBOARD')+
      '</small><strong>'+ (rank?'#'+rank+' · '+entry.tag:'Team score')+' · '+scoreText(entry.score)+'</strong></div>'+
      (rank?'<button class="text-button" data-do="initials">Edit initials</button>':'')+'</div>';
  }
  function openBoard(){
    activateAudio();sound('select');
    boardFrom=!match?'title':match.status==='playing'?'pause':'result';
    boardMode=match?.mode||read('leaderboard-mode','solo');
    boardDifficulty=match?.difficulty||difficultyPick;
    if(!['solo','coop'].includes(boardMode))boardMode='solo';
    if(boardFrom==='pause')audio?.setPaused(true);
    showBoard();
  }
  function showBoard(focusCommand){
    const modes={solo:'Solo',coop:'Co-op'};
    const filter=(key,options,value)=>Object.entries(options).map(([id,label])=>
      '<button class="score-filter" data-do="board-'+key+'-'+id+'" aria-pressed="'+(id===value)+'">'+label+'</button>').join('');
    const rows=scores.list(boardMode,boardDifficulty);
    const table=rows.length?'<table class="score-table"><thead><tr><th scope="col">Rank</th><th scope="col">Initials</th><th scope="col">Score</th><th scope="col">Cleared</th></tr></thead><tbody>'+
      rows.map((r,i)=>'<tr class="'+(r.id===match?.scoreEntry?.id?'current-score':'')+'"><td>'+String(i+1).padStart(2,'0')+'</td><th scope="row">'+r.tag+
        (r.blackBelts?'<span class="record-belts" aria-label="'+r.blackBelts+' black belts" title="'+r.blackBelts+' black belts">'+icon('belt')+(r.blackBelts===2?icon('belt'):'')+'</span>':'')+
        '</th><td>'+scoreText(r.score)+'</td><td>'+r.cleared+' / 5</td></tr>').join('')+'</tbody></table>':
      '<p class="score-empty">Finish a '+modes[boardMode].toLowerCase()+' run on '+YR.difficulties[boardDifficulty].name+' to set the first score.</p>';
    showPanel('scores',scores.persistent?'TOP 10 · THIS DEVICE':'TOP 10 · THIS SESSION','Leaderboard',
      '<div class="score-filters"><div role="group" aria-label="Play mode">'+filter('mode',modes,boardMode)+'</div><div role="group" aria-label="Difficulty">'+
      filter('difficulty',Object.fromEntries(Object.entries(YR.difficulties).map(([id,d])=>[id,d.name])),boardDifficulty)+'</div></div>'+table+
      (earlierBest>0?'<p class="earlier-best">Earlier campaign best · '+scoreText(earlierBest)+'</p>':'')+
      '<div class="dialog-actions">'+action('Back','back',true)+'</div>');
    if(focusCommand)body.querySelector('[data-do="'+focusCommand+'"]')?.focus({preventScroll:true});
  }
  function editInitials(){
    const e=match?.scoreEntry;if(!e)return;
    const fields=Array.from(e.tag.padEnd(3,' '),(c,i)=>'<input data-letter="'+i+'" '+(!i?'data-main':'')+
      ' aria-label="Initial '+(i+1)+'" maxlength="1" autocomplete="off" autocapitalize="characters" spellcheck="false" value="'+c.trim()+'">').join('');
    showPanel('initials','SCORE '+scoreText(e.score),'Enter initials','<div class="initial-fields">'+fields+
      '</div><p class="initial-help">Use up to three letters or numbers.</p><p class="initial-pad">Left and right pick a letter. Up and down change it. A advances.</p>'+
      '<div class="dialog-actions">'+action('Save initials','save-initials')+action('Cancel','back')+'</div>');
  }
  function saveInitials(){
    const name=[...body.querySelectorAll('[data-letter]')].map(el=>el.value).join('');
    const entry=scores.rename(match.scoreEntry.id,name);
    if(!entry)return;
    match.scoreEntry=entry;write('initials-'+entry.mode,entry.tag);openBoard();
  }
  function results(){
    if(match.status==='lost'){
      showPanel('lost',match.rules.name.toUpperCase()+' · STAGE '+stageNumber(match.stage),'Game over',
        '<p>Both siblings are down. A new run begins in Monroe with white belts.</p>'+scoreResult()+'<div class="dialog-actions">'+action('New run','new-run',true)+action('Leaderboard','scores')+action('Title screen','home')+'</div>',false);
      return;
    }
    const final=match.stage===YR.route.length-1, champions=final && match.team.every(p=>p.rank===5);
    const awards=match.team.map(p=>{const b=YR.belts[p.rank];return '<div class="result-belt" style="--belt:'+b[1]+'">'+icon('belt')+
      '<div><strong>'+names[p.kind]+' · '+b[0]+' belt</strong><small>'+(p.knockedOut?'Rank held · knocked down this stage':'Promoted · cleared without a knockout')+'</small></div></div>';}).join('');
    const picture=champions?'<img class="award-picture" src="art/champions.webp" width="1672" height="941" alt="Preston and Yuki wearing black belts with Shuki and Taco.">':'';
    const title=final?(champions?'Black belt champions!':'Yokohama cleared!'):'Stage clear!';
    showPanel(final?'victory':'result',match.rules.name.toUpperCase()+' · STAGE '+stageNumber(match.stage),title,picture+awards+(final?scoreResult():'')+
      '<div class="result-stats"><div><small>TEAM SCORE</small><strong>'+scoreText(match.score)+'</strong></div><div><small>STAGE TIME</small><strong>'+clockText(match.playSeconds)+'</strong></div><div><small>DEFEATED</small><strong>'+match.defeated+'</strong></div></div>'+
      '<div class="dialog-actions">'+(final?action('Return to title','home',true)+action('Leaderboard','scores'):action('Next · '+YR.route[match.stage+1].name+' '+icon('arrow'),'next',true)+action('Title screen','home'))+'</div>',false);
  }
  function buttonHandler(command){
    if(command.startsWith('guide-')){guide(command.slice(6));return;}
    if(command.startsWith('difficulty-')){chooseDifficulty(command.slice(11));return;}
    if(command.startsWith('board-mode-')){boardMode=command.slice(11);write('leaderboard-mode',boardMode);showBoard(command);return;}
    if(command.startsWith('board-difficulty-')){boardDifficulty=command.slice(17);showBoard(command);return;}
    switch(command){
      case 'scores':openBoard();break;
      case 'initials':editInitials();break;
      case 'save-initials':saveInitials();break;
      case 'back':back();break;
      case 'resume':resume();break;
      case 'fullscreen':toggleFullscreen();break;
      case 'sound':$('volume').click();break;
      case 'guide':guide();break;
      case 'practice':practiceDojo();break;
      case 'swap':match.swap();resume();break;
      case 'home':home();$('solo').focus({preventScroll:true});break;
      case 'continue':{const s=checkpoint(wantedMode,difficultyPick);if(s)start(s);else freshMode(wantedMode);break;}
      case 'fresh':freshMode(wantedMode);break;
      case 'preston':case 'yuki':start({mode:modePick,lead:command,difficulty:difficultyPick});break;
      case 'go-coop':start({mode:'coop',lead:'preston',difficulty:difficultyPick});break;
      case 'next':start({stage:match.stage+1,lead:match.lead,mode:match.mode,score:match.score,
        difficulty:match.difficulty,ranks:match.ranks,charges:match.charges,runId:match.runId});break;
      case 'new-run':{const mode=match.mode;home();selectMode(mode);break;}
    }
  }
  const controllers=YR.Controllers, buttons=controllers.buttons, seats=new controllers.Seats();
  const padMotion=new Map(), menuHeld=new Map();
  let activePadId='', lastMenuConfirmIndex=null, connectedPads=[];
  const keySets=[
    {left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS',punch:'KeyF',kick:'KeyG',jump:'Space',guard:'KeyR',throw:'KeyT',special:'KeyH'},
    {left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown',punch:'KeyJ',kick:'KeyK',jump:'KeyL',guard:'KeyU',throw:'KeyO',special:'KeyI'}
  ];
  function touchHeld(action){
    for(const held of touch.values())if(held===action)return true;
    return false;
  }
  function inputFor(slot,pad){
    const input=controllers.combat(pad,menuHeld.get(pad?.index));
    const keys=keySets[slot], down=action=>pressed.has(keys[action]) || (slot===0 && touchHeld(action));
    const left=down('left'),right=down('right'),up=down('up'),back=down('down');
    if(left||right)input.x=Number(right)-Number(left);
    if(up||back)input.z=Number(back)-Number(up);
    for(const action of ['jump','punch','kick','throw','guard','special'])input[action] ||= down(action);
    const keyboardSuper=slot===0 && pressed.has(keys.special) && (pressed.has('ShiftLeft')||pressed.has('ShiftRight'));
    input.super=match.mode==='solo' && (input.super || keyboardSuper || (slot===0 && touchHeld('super')));
    return input;
  }
  function gamepads(){
    try{return Array.from(navigator.getGamepads?.()||[]).filter(p=>p?.connected);}catch{return [];}
  }
  function assignPadsForRun(){
    seats.start(match.runId,match.mode,gamepads(),lastMenuConfirmIndex);
  }
  function padLabels(){
    const host=match&&!modal&&seats.slots[0]?.connected?seats.slots[0].id:'';
    return controllers.labels(host || activePadId || connectedPads[0]?.id);
  }
  function syncPadHints(){
    const labels=padLabels();
    const hint=body.querySelector('.pad-hint');
    if(hint)hint.textContent='Stick / D-pad to move · '+labels.confirm+' to select'+(hint.dataset.closable==='true'?' · '+labels.back+' to go back':'');
    const initials=body.querySelector('.initial-pad');
    if(initials)initials.textContent='Left and right pick a letter. Up and down change it. '+labels.confirm+' advances.';
    for(const el of body.querySelectorAll('[data-pad]')){
      const label=labels[el.dataset.pad];
      if(label)el.textContent=label;
    }
  }
  function menuChoices(){
    return modal?[...body.querySelectorAll('button[data-do]:not(.close-panel):not(:disabled):not([hidden]),input[data-letter]')]:
      [$('solo'),$('coop'),$('practice'),$('leaderboard'),$('guide'),$('volume'),$('fullscreen')].filter(b=>b&&!b.hidden);
  }
  function moveMenu(choices,dir,vertical){
    const el=document.activeElement;
    if(modal==='initials' && vertical && el?.matches('input[data-letter]')){
      const alphabet=' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
      const index=Math.max(0,alphabet.indexOf(el.value||' '));
      el.value=alphabet[(index-dir+alphabet.length)%alphabet.length].trim();checkInitials();return;
    }
    focusMenu(choices,dir);
  }
  function checkInitials(){
    const save=body.querySelector('[data-do="save-initials"]');
    if(save)save.disabled=![...body.querySelectorAll('[data-letter]')].some(el=>el.value);
  }
  function focusMenu(choices,step){
    if(!choices.length)return;
    const i=choices.indexOf(document.activeElement);
    const next=i<0?(step<0?choices.length-1:0):(i+step+choices.length)%choices.length;
    choices[next].focus({preventScroll:true});
    choices[next].scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function padCommands(pads,now){
    connectedPads=pads;
    if(!match)seats.runId=null;
    const lost=match?seats.refresh(pads):[];
    const disconnected=lost.length>0 && match?.status==='playing' && !modal;
    if(disconnected)pause('Player '+(lost[0]+1)+'’s controller disconnected. Reconnect it or resume with the keyboard.');
    if(activePadId && !pads.some(p=>p.id===activePadId)){
      activePadId='';
      if(!pads.length)document.body.classList.remove('pad-mode');
      syncPadHints();
    }
    const inMenu=!match||!!modal;
    let menuActionTaken=disconnected;
    for(const pad of pads){
      const current=Array.from(pad.buttons,controllers.isDown);
      const previous=padPrevious.get(pad.index);
      const before=previous && previous.id===pad.id?previous.down:[];
      const edge=n=>current[n]&&!before[n];
      if(!previous || previous.id!==pad.id){
        menuHeld.set(pad.index,new controllers.MenuLatch());
        padMotion.delete(pad.index);
      }
      padPrevious.set(pad.index,{id:pad.id,down:current});
      const held=menuHeld.get(pad.index);
      held.update(pad,current,inMenu||!!modal);
      const x=pad.axes[0]||0,y=pad.axes[1]||0;
      const axis=Math.abs(x)>Math.abs(y)?x:y;
      const nav=padMotion.get(pad.index)||{direction:0,repeatAt:0};
      const analog=Math.abs(axis)>(nav.direction ? .34 : .55)?Math.sign(axis):0;
      const dir=current[12]||current[14]?-1:current[13]||current[15]?1:analog;
      const vertical=current[12]||current[13]||(!current[14]&&!current[15]&&Math.abs(y)>=Math.abs(x));
      const direction=vertical?dir*2:dir;
      const steering=!inMenu && !held.stick && Math.hypot(x,y)>.2;
      const activity=(direction && direction!==nav.direction) || (steering && !nav.steering) || current.some((v,n)=>v&&!before[n]);
      if(activity){
        const first=!document.body.classList.contains('pad-mode');
        const changed=activePadId!==pad.id;
        activePadId=pad.id;
        document.body.classList.add('pad-mode');
        if(inMenu && (first||changed))syncPadHints();
        if(first && inMenu){
          const choices=menuChoices();
          if(!choices.includes(document.activeElement))
            (choices.find(el=>el.hasAttribute('data-main'))||choices[0])?.focus({preventScroll:true});
        }
      }
      if(inMenu && !menuActionTaken){
        const choices=menuChoices();
        if(dir && (direction!==nav.direction || now>=nav.repeatAt)){
          if(choices.length){moveMenu(choices,dir,vertical);menuActionTaken=true;}
          nav.repeatAt=now+(direction===nav.direction?185:380);
        }
        if(modal && edge(buttons.throw)){back();menuActionTaken=true;}
        else if(modal==='pause' && edge(buttons.pause)){
          seats.claim(pad,match.mode);resume();menuActionTaken=true;
        }
        else if((edge(buttons.jump)||edge(buttons.pause)) && choices.length){
          lastMenuConfirmIndex=pad.index;menuActionTaken=true;
          if(modal==='pause')seats.claim(pad,match.mode);
          if(modal==='initials' && document.activeElement?.matches('[data-letter]'))focusMenu(choices,1);
          else (choices.includes(document.activeElement)?document.activeElement:choices[0]).click();
        }
      }else if(!inMenu && !modal && match.status==='playing'){
        if(edge(buttons.pause) && match.mode==='solo' && seats.slotOf(pad)!==0){
          seats.bind(1,pad);match.join();
        }else if(activity){
          const slot=seats.claim(pad,match.mode);
          if(slot>=0 && edge(buttons.pause))pause();
          else if(slot===0 && (edge(buttons.swap)||edge(buttons.stickClick)))match.swap();
        }
      }
      nav.direction=direction;nav.steering=steering;padMotion.set(pad.index,nav);
    }
    for(const id of padPrevious.keys())if(!pads.some(p=>p.index===id)){
      padPrevious.delete(id);padMotion.delete(id);menuHeld.delete(id);
    }
  }
  function frame(now){
    requestAnimationFrame(frame);
    const dt=Math.min(.105,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
    const pads=gamepads();padCommands(pads,now);
    if(!match||modal||document.hidden)return;
    if(match.status==='playing'){
      match.playSeconds+=dt;
      if(introTime>0){introTime-=dt;if(introTime<=0)$('stage-intro').hidden=true;}
      if(noticeTime>0){noticeTime-=dt;if(noticeTime<=0)$('event-note').hidden=true;}
      hitStop=Math.max(0,hitStop-dt);
      if(hitStop===0){
        const inputs=[inputFor(0,seats.get(0,pads)),inputFor(1,seats.get(1,pads))];
        accumulator=Math.min(.11,accumulator+dt);
        while(accumulator>=1/60 && match.status==='playing' && hitStop===0){
          match.step(1/60,inputs);accumulator-=1/60;
          for(const event of match.events)receive(event);
          match.events.length=0;
        }
        stepsSound-=dt;
        if(stepsSound<=0 && match.team[match.leadIndex].action==='walk'){
          sound('step');stepsSound=.34;
        }
      }
    }else{
      resultTime-=dt;match.time+=dt;
      for(const p of match.team)p.t+=dt;
      if(resultTime<=0){results();return;}
    }
    const alpha=hitStop>0 || match.status!=='playing'?1:Math.min(1,Math.max(0,accumulator*60));
    arena.draw(match,dt,alpha);updateHUD();
  }
  $('solo').onclick=()=>selectMode('solo');$('coop').onclick=()=>selectMode('coop');
  $('guide').onclick=guide;$('pause').onclick=pause;
  $('leaderboard').onclick=openBoard;
  $('brand').onclick=()=>{if(match?.status==='playing')pause();else if(!match)home();};
  $('volume').onclick=()=>{muted=!muted;write('muted',muted);volumeUI();activateAudio();if(!muted)sound('select');};
  $('fullscreen').onclick=toggleFullscreen;
  document.addEventListener('fullscreenchange',syncFullscreen);
  document.addEventListener('webkitfullscreenchange',syncFullscreen);
  fullscreenMedia.addEventListener?.('change',syncFullscreen);
  syncFullscreen();
  body.addEventListener('click',event=>{const btn=event.target.closest('button[data-do]');if(btn)buttonHandler(btn.dataset.do);});
  body.addEventListener('focusin',event=>{if(event.target.matches('input[data-letter]'))event.target.select();});
  body.addEventListener('input',event=>{
    const el=event.target;if(!el.matches('input[data-letter]'))return;
    el.value=YR.Leaderboard.tag(el.value);checkInitials();if(el.value)focusMenu(menuChoices(),1);
  });
  window.addEventListener('storage',event=>{
    if(modal==='scores' && (event.key===null||event.key.startsWith('yokohama-rumble-score-v1/')))showBoard(document.activeElement?.dataset.do);
  });
  panel.addEventListener('cancel',event=>{event.preventDefault();back();});
  window.addEventListener('keydown',event=>{
    lastMenuConfirmIndex=null;
    document.body.classList.remove('pad-mode');
    if(expandedInWindow && !modal && event.code==='Escape'){
      event.preventDefault();toggleFullscreen();return;
    }
    if((!match || modal) && event.code.startsWith('Arrow')){
      event.preventDefault();moveMenu(menuChoices(),['ArrowUp','ArrowLeft'].includes(event.code)?-1:1,['ArrowUp','ArrowDown'].includes(event.code));return;
    }
    if(modal==='initials' && event.code==='Enter' && document.activeElement?.matches('[data-letter]')){
      event.preventDefault();focusMenu(menuChoices(),1);return;
    }
    if(!match||modal||match.status!=='playing'||!boundKeys.has(event.code))return;
    event.preventDefault();
    if(event.code==='Escape'||event.code==='KeyP'){if(!event.repeat)pause();return;}
    if(event.code==='KeyQ'){if(!event.repeat)match.swap();return;}
    if(event.code==='Digit2'){if(!event.repeat)match.join();return;}
    if(event.repeat && !pressed.has(event.code))return;
    pressed.add(event.code);
  });
  window.addEventListener('keyup',event=>pressed.delete(event.code));
  window.addEventListener('pointerdown',()=>{lastMenuConfirmIndex=null;document.body.classList.remove('pad-mode');},{passive:true});
  window.addEventListener('blur',clearInput);
  document.addEventListener('visibilitychange',()=>{if(document.hidden && match && !modal && match.status==='playing')pause();});
  for(const btn of $('touch-controls').querySelectorAll('button')){
    btn.addEventListener('pointerdown',e=>{e.preventDefault();btn.setPointerCapture(e.pointerId);touch.set(e.pointerId,btn.dataset.input);btn.classList.add('held');});
    const release=e=>{touch.delete(e.pointerId);if(!touchHeld(btn.dataset.input))btn.classList.remove('held');};
    btn.addEventListener('pointerup',release);btn.addEventListener('pointercancel',release);btn.addEventListener('lostpointercapture',release);
  }
  volumeUI();home();requestAnimationFrame(frame);
})();
