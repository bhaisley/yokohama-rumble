const test=require('node:test');
const assert=require('node:assert/strict');
global.window=global;
require('../dist/campaign-data.js');
require('../dist/campaign.js');
const ticks=(match,n,controls=[])=>{for(let i=0;i<n;i++)match.step(1/60,controls);};
const down=(m,p)=>{p.invul=0;p.action='idle';m.hurtHero(p,1000,{x:p.x+.1});};

test('a knockout persists through a revive, healing, a checkpoint and an individual promotion',()=>{
  const m=new YR.Match({mode:'coop'}),[p,y]=m.team;
  down(m,p);p.x=y.x;p.z=y.z;ticks(m,62);
  assert.ok(p.hp>0&&p.hp<p.maxHp);assert.equal(p.knockedOut,true);
  m.fruit=[{id:99,kind:'peach',x:p.x,z:p.z,age:1}];
  const hp=p.hp;ticks(m,1);assert.equal(p.hp,Math.min(p.maxHp,hp+34));
  const reload=new YR.Match({mode:'coop',ranks:m.ranks,knockouts:m.knockouts});
  reload.clear();assert.deepEqual(reload.ranks,{preston:0,yuki:1});
  let ranks=reload.ranks;
  for(let stage=1;stage<5;stage++){
    const next=new YR.Match({stage,ranks});next.hurtHero(next.team[1],1,{x:3});
    next.clear();ranks=next.ranks;
  }
  assert.deepEqual(ranks,{preston:4,yuki:5});
});
test('simultaneous knockouts end the run even when the final enemy falls',()=>{
  const m=new YR.Match();m.gate=m.data.gates.length-1;m.inWave=true;
  for(const p of m.team)down(m,p);
  ticks(m,1);assert.equal(m.status,'lost');assert.deepEqual(m.ranks,{preston:0,yuki:0});
});
test('each stage has a different boss, nine encounters and more enemies',()=>{
  let prev=0;const bosses=new Set();
  for(let stage=0;stage<5;stage++){
    const m=new YR.Match({stage});let count=0;
    for(;m.gate<m.data.waves.length;m.gate++){
      m.spawnWave();count+=m.remainingEnemies;
      if(m.gate===8){assert.equal(m.liveEnemies.length,1);bosses.add(m.liveEnemies[0].kind);}
      m.enemies.length=0;m.queue.length=0;
    }
    assert.ok(count>prev);prev=count;
  }
  assert.equal(bosses.size,5);
  assert.equal(Object.values(YR.foes).filter(f=>!f.boss).length,9);
});
test('special meter builds on hits and an individual spends only their own meter',()=>{
  const m=new YR.Match({mode:'coop'});m.spawnWave();
  const [p,y]=m.team,e=m.enemies[0];e.hp=e.maxHp=1000;
  for(let n=0;n<9;n++)m.hurtEnemy(e,1,1,true,p);
  assert.equal(p.power,100);assert.equal(y.power,27);
  e.x=p.x+1.0;e.z=p.z;const hp=e.hp;
  ticks(m,32,[{special:true},{}]);assert.ok(e.hp<=hp-64);assert.equal(y.power,27);assert.equal(p.power,0);
  const spin=new YR.Match({mode:'coop',charges:{yuki:100}});spin.spawnWave();
  for(const [i,foe] of spin.enemies.entries()){foe.x=spin.team[1].x+(i?1:-1);foe.z=spin.team[1].z;foe.hp=200;}
  ticks(spin,42,[{},{special:true}]);assert.ok(spin.enemies.every(o=>o.hp<=138));
});
test('co-op links two separate special presses inside the window; solo can call the CPU explicitly',()=>{
  const m=new YR.Match({mode:'coop',charges:{preston:100,yuki:100}});
  ticks(m,1,[{special:true},{}]); ticks(m,15);
  ticks(m,1,[{},{special:true}]);assert.equal(m.events.filter(e=>e.type==='super').length,1);
  assert.deepEqual(m.charges,{preston:0,yuki:0});
  const solo=new YR.Match({charges:{preston:100,yuki:100}});
  ticks(solo,15,[{super:true}]);assert.equal(solo.events.filter(e=>e.type==='super').length,1);
  const late=new YR.Match({mode:'coop',charges:{preston:100,yuki:100}});
  ticks(late,50,[{special:true},{}]);assert.equal(late.events.filter(e=>e.type==='special').length,1);assert.equal(late.team[1].power,100);
  const empty=new YR.Match({charges:{preston:100}});ticks(empty,1,[{super:true}]);assert.equal(empty.team[0].power,100);
});
test('solo partner settles at a distinct position and holds it through tiny lead reversals',()=>{
  for(const lead of ['preston','yuki']){
    const m=new YR.Match({lead}),hero=m.team[m.leadIndex],cpu=m.team[1-m.leadIndex];
    hero.x=8;cpu.x=5;m.gate=m.data.gates.length;
    ticks(m,180);assert.ok(Math.abs(hero.x-cpu.x)>1.65);assert.ok(Math.abs(hero.z-cpu.z)>.63);
    const initial=[cpu.x,cpu.z];
    for(let i=0;i<120;i++){m.step(1/60,[{x:i%24<12?.16:-.16}]);assert.equal(cpu.action,'idle');}
    assert.equal(cpu.x,initial[0]);assert.equal(cpu.z,initial[1]);
  }
});

function until(match,predicate,steps=100,inputs=[]) {
  for(let i=0;i<steps;i++){
    if(predicate())return;
    ticks(match,1,inputs);
  }
  assert.ok(predicate(),'expected combat state within '+steps+' ticks');
}
function bufferedLauncher(match,slot=0) {
  const tap=move=>ticks(match,1,slot===0?[{[move]:true},{}]:[{},{[move]:true}]);
  tap('punch');ticks(match,12);tap('punch');
  ticks(match,17);tap('kick');
}

test('a directional toss carries a defeated foe into one enemy while a held button never throws twice',()=>{
  const m=new YR.Match({mode:'coop'});m.spawnWave();m.queue=[];
  const [hero]=m.team,[victim,other]=m.enemies;
  hero.x=2;victim.x=1.42;other.x=3.85;victim.z=other.z=hero.z;
  victim.hp=1;other.hp=200;other.cooldown=5;
  m.sinceFruit=m.rules.fruitEvery-1;
  ticks(m,1,[{throw:true,x:1}]);
  assert.equal(hero.action,'throw');assert.ok(victim.dead && victim.flight.thrown && victim.flight.vx>0);
  assert.equal(m.trickLabel,'TOSS!');assert.equal(m.defeated,1);assert.equal(m.fruitDropped,1);
  ticks(m,98,[{throw:true}]);
  assert.equal(m.events.filter(e=>e.type==='toss').length,1);
  assert.equal(m.events.filter(e=>e.type==='hit' && e.a===other).length,1);
  assert.equal(other.hp,186);assert.equal(m.defeated,1);assert.equal(m.fruitDropped,1);
  assert.ok(!m.enemies.includes(victim));assert.ok(m.score>YR.foes[victim.kind].points);
});

test('the launcher accepts early follow-up taps for both siblings and a partner can juggle at most twice',()=>{
  for(const slot of [0,1]){
    const m=new YR.Match({practice:true,stage:4,mode:'coop'});
    const hero=m.team[slot],partner=m.team[1-slot],target=m.enemies[0];
    hero.x=1.05;hero.z=target.z;partner.x=4;partner.z=1.05;
    bufferedLauncher(m,slot);
    until(m,()=>!!target.flight);
    assert.equal(hero.action,'kick');assert.equal(hero.launcher,true);
    assert.equal(m.trickLabel,'LAUNCH!');assert.ok(m.drills.has('launch'));
    partner.x=target.x+.38;partner.z=target.z;
    const swats=slot===0?[{},{punch:true}]:[{punch:true},{}];
    until(m,()=>target.flight?.swats===1,25,swats);
    assert.equal(m.trickLabel,'TEAM JUGGLE!');assert.ok(m.drills.has('air'));
    until(m,()=>target.flight?.swats===2,35,swats);
    const hp=target.hp;
    until(m,()=>!target.flight,100,swats);
    assert.equal(target.hp,hp);
    assert.equal(target.y,0);assert.equal(m.score,0);
  }
});

test('late punches, distant targets, brutes and bosses do not grant a launcher or grab',()=>{
  const empty=new YR.Match({practice:true,stage:4});
  empty.team[0].z=1.65;
  ticks(empty,1,[{throw:true}]);ticks(empty,22);
  bufferedLauncher(empty);ticks(empty,42);
  assert.equal(empty.drills.size,0);
  const late=new YR.Match({practice:true,stage:4});
  ticks(late,1,[{punch:true}]);ticks(late,72);
  ticks(late,1,[{punch:true}]);ticks(late,24);ticks(late,1,[{kick:true}]);ticks(late,25);
  assert.ok(!late.drills.has('launch'));
  for(const kind of ['brute',...Object.keys(YR.foes).filter(id=>YR.foes[id].boss)]){
    const m=new YR.Match({mode:'coop'});m.spawnWave();m.enemies.length=1;
    const foe=m.enemies[0],p=m.team[0];foe.kind=kind;foe.hp=foe.maxHp=1000;
    foe.x=p.x+.65;foe.z=p.z;foe.cooldown=10;
    ticks(m,1,[{throw:true}]);assert.equal(m.trickLabel,'TOO HEAVY');assert.equal(foe.hp,1000);
    ticks(m,18);bufferedLauncher(m);ticks(m,35);
    assert.ok(foe.hp<970);assert.equal(foe.y,0);
    assert.ok(!foe.flight && m.events.every(e=>e.type!=='toss'));
  }
});

test('dojo partners return or respawn, never attack, and leave the score, belts and campaign route untouched',()=>{
  const m=new YR.Match({practice:true,stage:4,score:1000});
  const [p]=m.team,[target,other]=m.enemies;const ranks=m.ranks;
  ticks(m,1,[{throw:true}]);assert.ok(m.drills.has('throw'));
  ticks(m,180);assert.ok(Math.abs(target.x-target.homeX)<.05);
  assert.ok(m.enemies.every(e=>e.swings===0));
  target.hp=1;p.x=target.x-.45;p.z=target.z;
  ticks(m,1,[{punch:true}]);until(m,()=>target.dead);
  until(m,()=>m.enemies[0]!==target);
  const replacement=m.enemies[0];
  assert.equal(replacement.hp,replacement.maxHp);assert.equal(replacement.x,target.homeX);
  assert.equal(m.enemies.length,2);assert.ok(m.enemies.includes(other));
  ticks(m,180,[{x:1}]);m.clear();m.hurtHero(p,999,{x:0});
  assert.equal(p.hp,p.maxHp);assert.equal(m.status,'playing');assert.equal(m.inWave,false);
  assert.equal(m.gate,0);assert.equal(m.score,0);assert.equal(m.fruit.length,0);
  assert.equal(m.defeated,0);assert.deepEqual(m.ranks,ranks);
  assert.ok(!m.events.some(e=>e.type==='swing' && e.a===m.team[1]));
});
