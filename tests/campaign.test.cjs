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
