(() => {
  'use strict';
  const YR = window.YR = window.YR || {};
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const sign = (n) => n < 0 ? -1 : 1;
  const moveToward = (n, target, step) => n + clamp(target - n, -step, step);

  YR.belts = [
    ['White', '#f4eedd'], ['Yellow', '#fbd24b'], ['Orange', '#fa853f'],
    ['Purple', '#ae76d9'], ['Brown', '#a86e47'], ['Black', '#24232b']
  ];
  const opponents = YR.foes;
  const moves = YR.moves;
  const packedRanks = (value, stage) => Number.isInteger(value) ? clamp(value, 0, stage) : 0;
  let nextId = 1;
  function actor(kind, x, z, hp) {
    return { id: nextId++, kind, x, z, y: 0, vy: 0, face: 1, hp, maxHp: hp, t: 0,
      action: 'idle', duration: 1, variant: 0, move: 0, invul: 0, cooldown: 0,
      activeHit: false, dead: false, knock: 0, revive: 0, attackCount: 0, homeZ: z };
  }
  function act(a, name, seconds) {
    a.action = name;
    a.t = 0;
    a.duration = seconds;
    a.activeHit = false;
    a.launcher = false;
  }
  function distance(a, b) { return Math.hypot(a.x - b.x, (a.z - b.z) * 1.2); }
  function liftable(e) {
    return !e.dead && !e.vanished && !e.flight && e.y < .08 && !opponents[e.kind].boss && e.kind !== 'brute';
  }

  class Match {
    constructor({ stage = 0, mode = 'solo', lead = 'preston', score = 0, difficulty = 'normal',
      ranks = {}, knockouts = {}, charges = {}, runId, practice = false } = {}) {
      this.practice = practice;
      this.drills = new Set();
      this.trickLabel = '';
      this.trickUntil = 0;
      this.stage = stage;
      this.data = YR.route[stage];
      this.mode = mode;
      this.difficulty = Object.hasOwn(YR.difficulties,difficulty) ? difficulty : 'normal';
      this.rules = YR.difficulties[this.difficulty];
      this.runId = runId || ('r'+Date.now().toString(36)+Math.random().toString(36).slice(2,8));
      this.lead = lead;
      this.startingScore = practice ? 0 : score;
      this.score = this.startingScore;
      this.time = 0;
      this.status = 'playing';
      this.gate = 0;
      this.inWave = false;
      this.progress = .8;
      this.left = -.8;
      this.tether = 5.8;
      this.combo = 0;
      this.comboTime = 0;
      this.dogPower = 0;
      this.dogCooldown = 0;
      this.enemies = [];
      this.queue = [];
      this.arrivals = 0;
      this.reinforcementIn = 0;
      this.assaultUntil = 0;
      this.arrivalInterval = .76;
      this.defeated = 0;
      this.sinceFruit = 0;
      this.fruitDropped = 0;
      this.fruit = [];
      this.shots = [];
      this.dogs = [];
      this.rings = [];
      this.luggage = [];
      this.turbulenceIn = 4.25;
      this.turbulenceAnnounced = false;
      this.events = [];
      this.team = [actor('preston', 1.05, -.36, 98 + 7 * stage), actor('yuki', .32, .48, 90 + 7 * stage)];
      for (const p of this.team) {
        p.rank = packedRanks(ranks?.[p.kind],stage);
        p.knockedOut = knockouts?.[p.kind] === true;
        p.hp=p.maxHp=(p.kind==='preston'?98:90)+p.rank*7;
        p.power=clamp(Number(charges?.[p.kind])||0,0,100);
        p.specialHeld=false;p.linkUntil=0;
        p.punches=0;p.chainUntil=0;p.bufferedStrike='';p.launcher=false;
      }
      if (lead === 'yuki' && mode === 'solo') {
        this.team[0].x = -.70;
        this.team[1].x = 1.05;
      } else if (mode==='solo') this.team[1].x=-.70;
      if (practice) this.enemies=[this.trainingPartner(1.88,-.36),this.trainingPartner(3.83,-.20)];
    }
    trainingPartner(x,z) {
      const e=actor('zombie',x,z,105);
      e.homeX=x;e.face=-1;e.swings=0;
      return e;
    }
    showTrick(label,drill) {
      this.trickLabel=label;this.trickUntil=this.time+1.15;
      if(this.practice && drill)this.drills.add(drill);
    }
    emit(type, data = {}) { this.events.push({ type, ...data }); }
    get leadIndex() { return this.lead === 'preston' ? 0 : 1; }
    get liveEnemies() { return this.enemies.filter(e => !e.dead); }
    get remainingEnemies() { return this.queue.length + this.liveEnemies.length; }
    get assaultRemaining() { return Math.max(0,this.assaultUntil-this.time); }
    get ranks() { return Object.fromEntries(this.team.map(p=>[p.kind,p.rank])); }
    get knockouts() { return Object.fromEntries(this.team.map(p=>[p.kind,p.knockedOut])); }
    get charges() { return Object.fromEntries(this.team.map(p=>[p.kind,p.power])); }
    get superReady() { return this.team.every(p=>p.hp>0 && p.power>=100); }
    get right() {
      if(this.practice)return 6.5;
      return this.inWave ? Math.min(this.data.length, this.data.gates[this.gate] + 4.4) : this.data.length + .25;
    }
    swap() {
      if (this.mode !== 'solo' || this.team.some(p => p.hp <= 0)) return;
      this.lead = this.lead === 'preston' ? 'yuki' : 'preston';
      this.emit('swap', { kind: this.lead });
    }
    join() {
      if (this.mode !== 'solo') return;
      this.mode = 'coop';
      this.lead = 'preston';
      this.emit('join');
    }
    step(dt, inputs = []) {
      if (this.status !== 'playing') return;
      dt = clamp(dt, 0, .05);
      this.time += dt;
      this.comboTime -= dt;
      if (this.comboTime <= 0) this.combo = 0;
      this.dogCooldown = Math.max(0, this.dogCooldown - dt);
      const controls=this.team.map((p,i)=>this.mode==='coop' ? inputs[i]||{} :
        i===this.leadIndex ? inputs[0]||{} : this.partnerInput(i,dt));
      this.specialInputs(controls);
      for (let i = 0; i < this.team.length; i++) {
        this.updateHero(this.team[i], controls[i], dt);
      }
      this.keepTeamTogether(dt);
      for (const enemy of this.enemies) this.updateEnemy(enemy, dt);
      if(this.practice){
        for(let i=0;i<this.enemies.length;i++){
          const e=this.enemies[i];
          if(e.dead && !e.flight && e.t>=.8)this.enemies[i]=this.trainingPartner(e.homeX,e.homeZ);
        }
        return;
      }
      this.updateDogs(dt);
      this.updateRings(dt);
      this.updateShots(dt);
      if (this.stage === 2) this.updateFlight(dt);
      this.updateFruit(dt);
      this.updateRevives(dt);
      this.enemies = this.enemies.filter(e => !e.dead || e.flight || e.t < .75);
      if (this.team.every(p => p.hp <= 0)) {
        this.status = 'lost';
        this.emit('lost');
        return;
      }
      const leaders = this.mode === 'solo' ? [this.team[this.leadIndex]] : this.team.filter(a => a.hp > 0);
      const front = Math.max(...leaders.map(a => a.x));
      this.progress = Math.max(this.progress, front);
      const downed = this.team.find(p => p.hp <= 0);
      this.left = Math.max(-.8, Math.min(this.progress - 7, downed ? downed.x - .8 : Infinity));
      if (!this.inWave && this.gate < this.data.gates.length && front >= this.data.gates[this.gate]) {
        this.spawnWave();
      } else if (this.inWave) {
        this.reinforcementIn -= dt;
        if (this.queue.length && this.reinforcementIn <= 0 && this.liveEnemies.length < this.crowdLimit()) {
          this.spawnNext();
          this.reinforcementIn = this.arrivalInterval;
        }
        if (this.remainingEnemies === 0) {
          this.inWave = false;
          this.gate++;
          if (this.gate === this.data.gates.length) this.clear();
          else this.emit('open');
        }
      }
    }
    clear() {
      if (this.status !== 'playing' || this.practice) return;
      this.score += 500 + this.stage * 100;
      this.status = 'clear';
      for (const hero of this.team) {
        hero.y = 0;
        if (!hero.knockedOut) hero.rank = Math.min(5, hero.rank+1);
        if (hero.hp > 0) act(hero, 'win', 1);
      }
      this.emit('clear');
    }
    crowdLimit() { return this.difficulty === 'easy' || this.gate === 0 ? 2 : 3; }
    spawnNext() {
      const kind=this.queue.shift(), spec=opponents[kind], index=this.arrivals++;
      const spot=this.data.gates[this.gate];
      const behind=!spec.boss && this.gate>0 && index%4===2;
      const x=behind ? Math.max(this.left,spot-3.9) : Math.min(this.right+.35,spot+3.45+(index%2)*.77);
      const endurance=spec.boss?(this.mode==='coop'?2.30:1.78):1.15;
      const hp=Math.round((spec.hp+(spec.boss?0:4*this.stage))*this.rules.health*endurance);
      const e=actor(kind,x,[-.63,.9,-1.04,.25][index%4],hp);
      e.face=behind?1:-1;
      e.cooldown=.58+(index%3)*.22;
      e.enraged=false;e.swings=0;
      this.enemies.push(e);
    }
    spawnWave() {
      this.inWave=true;
      this.arrivals=0;
      this.queue=this.data.waves[this.gate].slice();
      const isBoss=this.queue[0]===this.data.boss;
      const assault=!isBoss && this.gate%3===1;
      const rushTime=29+this.gate*.30+this.stage*.32+(this.mode==='coop'?3:0);
      this.assaultUntil=assault?this.time+rushTime:0;
      if(assault){
        const roster=this.data.waves[this.gate];
        for(let i=0;i<21+this.stage*2;i++)this.queue.push(roster[(i+this.gate+this.stage)%roster.length]);
      }
      const count=Math.min(this.queue.length,this.crowdLimit());
      for(let i=0;i<count;i++)this.spawnNext();
      this.arrivalInterval=assault?rushTime/this.queue.length:.76;
      this.reinforcementIn=this.arrivalInterval;
      this.emit(isBoss?'boss':'wave',{wave:this.gate+1,kind:isBoss?this.data.boss:null});
    }
    keepTeamTogether(dt) {
      const [a,b] = this.team;
      if (a.hp <= 0 || b.hp <= 0) return;
      const dx = Math.abs(a.x-b.x), dz = Math.abs(a.z-b.z);
      if (dx < .57 && dz < .52) {
        const side = a.z === b.z ? -1 : sign(a.z-b.z);
        const offset = (.52-dz) * (1-dx/.57) * Math.min(1,dt*11) * .5;
        a.z = clamp(a.z + side*offset,-1.5,1.65);
        b.z = clamp(b.z - side*offset,-1.5,1.65);
      }
      if (Math.abs(a.x - b.x) > this.tether) {
        const mid = (a.x + b.x) / 2;
        const half = this.tether * .5 * sign(b.x - a.x);
        a.x = mid - half; b.x = mid + half;
      }
    }
    closest(a, set) {
      let best, value = Infinity;
      for (const b of set) {
        if (b.dead || b.hp <= 0) continue;
        const d = distance(a, b);
        if (d < value) { best = b; value = d; }
      }
      return best;
    }
    partnerInput(index,dt=1/60) {
      const p=this.team[index], lead=this.team[1-index];
      if (p.hp<=0) return {};
      if (!p.follow) p.follow={direction:1,turnAt:lead.x,lane:p.z>=lead.z?1:-1,
        enemy:null,side:1,chooseAt:0,vx:0,vz:0,walking:false};
      const f=p.follow;
      if (lead.x>f.turnAt+.85) { f.direction=1;f.turnAt=lead.x; }
      else if (lead.x<f.turnAt-.85) { f.direction=-1;f.turnAt=lead.x; }
      if (lead.z>1.05) f.lane=-1;
      if (lead.z<-.97) f.lane=1;
      const rescue=lead.hp<=0;
      let tx=clamp(lead.x-f.direction*2.15,this.left+.12,this.right-.1);
      let tz=clamp(lead.z+f.lane*1.05,-1.44,1.56);
      let target=f.enemy;
      if (rescue) { target=f.enemy=null;tx=lead.x;tz=lead.z; }
      else if (this.practice) target=f.enemy=null;
      else if (!target || target.dead || this.time>=f.chooseAt || distance(target,lead)>6.1) {
        const focus=this.closest(lead,this.enemies);
        const second=this.closest(p,this.enemies.filter(e=>e!==focus));
        const candidate=second && distance(second,p)<4.25 && distance(second,lead)<5.65?second:focus;
        const next=candidate && distance(lead,candidate)<5.75?candidate:null;
        if (next && (next!==target || this.time>=f.chooseAt && Math.abs(lead.x-next.x)>.60 &&
          Math.abs(lead.x-p.x)<.95 && Math.abs(lead.z-p.z)<.55)) {
          f.side=next===focus?sign(next.x-lead.x):sign(p.x-next.x);
        }
        target=f.enemy=next;f.chooseAt=this.time+.72;
      }
      const snack=!rescue && p.hp<p.maxHp*.79 && this.fruit.find(item=>distance(p,item)<2.7 && distance(lead,item)>1);
      if (snack) { tx=snack.x;tz=snack.z; }
      else if (target) {
        tx=clamp(target.x+f.side*.99,this.left+.12,this.right-.06);
        tz=clamp(target.z+f.lane*.31,-1.40,1.55);
      }
      const dx=tx-p.x,dz=tz-p.z,gap=Math.hypot(dx,dz);
      // Separate start/stop radii keep an idle sibling planted between small player movements.
      const stop=(target || rescue || snack) ? .15 : .24;
      if (f.walking && gap<stop) f.walking=false;
      if (!f.walking && gap>((target || rescue || snack) ? .40 : .64)) f.walking=true;
      const scale=f.walking?Math.min(1,gap*1.6)/Math.max(.001,gap):0;
      const smoothing=1-Math.exp(-dt*12);
      f.vx+=(dx*scale-f.vx)*smoothing; f.vz+=(dz*scale-f.vz)*smoothing;
      const input={x:Math.abs(f.vx)>.065?f.vx:0,z:Math.abs(f.vz)>.065?f.vz:0};
      if (!rescue && !snack && target) {
        if (target.action==='windup' && distance(p,target)<1.8 && target.t>target.duration*.69) return {guard:true};
        if (this.rings.some(r=>r.time>=0 && Math.abs(distance(r,p)-r.radius)<.9)) input.jump=true;
        if (Math.abs(target.x-p.x)<1.31 && Math.abs(target.z-p.z)<.59 && p.cooldown<=0) {
          input.x=0;input.z=0;
          if(Math.abs(target.x-p.x)>.20 && !['punch','kick','throw','special','super','hurt'].includes(p.action))
            p.face=sign(target.x-p.x);
          if (p.attackCount%3===1) input.kick=true;else input.punch=true;
        }
      }
      return input;
    }
    commonTick(a, dt) {
      a.lastX=a.x;a.lastY=a.y;a.lastZ=a.z;
      a.t += dt;
      a.invul = Math.max(0, a.invul - dt);
      a.cooldown -= dt;
      a.move = 0;
      if (Math.abs(a.knock) > .02) {
        a.x = clamp(a.x + a.knock * dt, this.left - .4, this.right + .35);
        a.knock *= Math.exp(-dt*8);
      }
    }
    specialInputs(inputs) {
      for (const [i,p] of this.team.entries()) {
        const press=!!(inputs[i].special || inputs[i].super);
        const tap=press && !p.specialHeld;
        p.specialHeld=press;
        if (!tap || p.hp<=0 || p.power<100) continue;
        if (inputs[i].super && this.mode==='solo') {
          if(this.superReady)this.castSpecial(p,true);
          continue;
        }
        if (this.mode==='coop' && this.superReady) {
          p.linkUntil=this.time+.70;
          if (this.team[1-i].linkUntil>this.time) this.castSpecial(p,true);
        } else this.castSpecial(p,false);
      }
      for (const p of this.team) {
        if (p.linkUntil && (p.linkUntil<=this.time || !this.superReady)) {
          p.linkUntil=0;
          if (p.hp>0 && p.power>=100) this.castSpecial(p,false);
        }
      }
    }
    castSpecial(p,duo) {
      const partner=this.team.find(other=>other!==p);
      const x=duo?(p.x+partner.x)/2:p.x, z=duo?(p.z+partner.z)/2:p.z;
      const target=this.closest(p,this.enemies);
      if (target) p.face=sign(target.x-p.x);
      for (const fighter of duo?this.team:[p]) {
        fighter.power=0;fighter.linkUntil=0;fighter.vy=0;fighter.y=0;
        fighter.punches=0;fighter.bufferedStrike='';
        fighter.invul=duo?1.05:.76;
        fighter.burstHits=new Set();fighter.burstCenter={x,z};fighter.burstLead=fighter===p;
        if (duo && fighter!==p) fighter.face=sign(x-fighter.x);
        act(fighter,duo?'super':'special',duo?1.02:fighter.kind==='preston'?.64:.77);
      }
      this.emit(duo?'super':'special',{a:p,partner:duo?partner:null,x,z,face:p.face});
    }
    performSpecial(p,dt) {
      const duo=p.action==='super', thunder=p.kind==='preston', phase=p.t/p.duration;
      if (!duo && thunder && phase>.17 && phase<.68)
        p.x=clamp(p.x+p.face*7.4*dt,this.left,this.right);
      if (p.burstLead && phase> (duo?.30:.20) && phase<.90) {
        const center=duo?p.burstCenter:p, reach=duo?6.8:thunder?1.65:2.9;
        const pulse=duo||thunder?0:phase>.57?1:0;
        for (const e of this.enemies) {
          const key=e.id*2+pulse, dx=(e.x-p.x)*p.face;
          if (e.dead || e.vanished || p.burstHits.has(key)) continue;
          if (thunder && !duo ? dx<-.60||dx>reach||Math.abs(e.z-p.z)>1.21 : distance(e,center)>reach) continue;
          p.burstHits.add(key);
          const damage=(duo?145:thunder?64:31)+(duo?this.team[0].rank+this.team[1].rank:p.rank)*3;
          this.hurtEnemy(e,damage,sign(e.x-center.x),true,p);
        }
        this.shots=this.shots.filter(s=>distance(s,center)>(duo?7:thunder?1.5:2.6));
      }
      if (phase>=1) act(p,'idle',1);
    }
    readStrike(a,input) {
      const tap=input.throw && !a.throwHeld ? 'throw' : input.kick && !a.kickHeld ? 'kick' :
        input.punch && !a.punchHeld ? 'punch' : '';
      a.throwHeld=!!input.throw;a.kickHeld=!!input.kick;a.punchHeld=!!input.punch;
      if(input.guard || a.hp<=0 || a.action==='hurt' || a.action==='special' || a.action==='super'){
        a.bufferedStrike='';a.punches=0;
        return;
      }
      if(tap){
        a.bufferedStrike=tap;a.bufferedUntil=this.time+.24;
        if(tap==='throw')a.throwAim=Math.abs(input.x)>.2 ? sign(input.x) : 0;
      }else if(this.time>a.bufferedUntil)a.bufferedStrike='';
    }
    startStrike(a,strike,dx) {
      a.bufferedStrike='';
      const aerial=a.y>.02;
      if(strike==='throw'){
        if(aerial)return;
        a.punches=0;
        const nearby=this.enemies.filter(e=>!e.vanished && Math.abs(e.x-a.x)<=1.16 && Math.abs(e.z-a.z)<=.66);
        const target=this.closest(a,nearby.filter(liftable));
        act(a,'throw',target ? .39 : .25);
        if(target){
          a.face=a.throwAim || sign(target.x-a.x);
          this.sendAirborne(target,a,true);
          this.hurtEnemy(target,15+a.rank*2,a.face,true,a);
          this.emit('toss',{a,target,dir:a.face});
          this.showTrick('TOSS!','throw');
        }else if(nearby.some(e=>!e.dead && (opponents[e.kind].boss || e.kind==='brute'))){
          this.showTrick('TOO HEAVY');
        }
        return;
      }
      const target=this.closest(a,this.enemies);
      if(target && distance(a,target)<1.9 && Math.abs(dx)<.15)a.face=sign(target.x-a.x);
      const kick=strike==='kick', chain=this.time<=a.chainUntil ? a.punches : 0;
      a.attackCount++;
      a.variant=(a.attackCount-1)%3;
      a.aerial=aerial;
      act(a,strike,(kick ? .48 : .32)*(a.kind==='yuki' ? .82 : 1));
      a.launcher=kick && !aerial && chain===2;
      a.punches=!kick && !aerial ? Math.min(chain+1,2) : 0;
      a.chainUntil=this.time+.92;
      this.emit('swing',{a,attack:strike});
    }
    sendAirborne(e,hero,thrown) {
      e.flight={owner:hero,lastHitter:hero,swats:0,vx:hero.face*(thrown?5.7:.72),thrown,collides:thrown};
      e.knock=0;e.y=.095;e.vy=thrown?5.45:6.15;e.face=-hero.face;
      act(e,'airborne',thrown ? .73 : .83);
    }
    hitWithStrike(a,e,kick) {
      const inFlight=e.flight;
      if(inFlight && inFlight.swats>=2)return;
      const launch=a.launcher && liftable(e);
      const big=kick || a.variant===2;
      // The launcher puts part of the finisher's damage into the follow-up.
      const base=launch?8:kick?20:13;
      const strength=base+a.rank*2+(a.kind==='preston'?2:0)+(a.aerial?6:0);
      if(launch)this.sendAirborne(e,a,false);
      this.hurtEnemy(e,strength,a.face,big,a);
      if(launch){
        this.showTrick('LAUNCH!','launch');
      }else if(inFlight){
        this.showTrick(inFlight.lastHitter!==a?'TEAM JUGGLE!':'AIR JUGGLE!','air');
        inFlight.lastHitter=a;
        inFlight.swats++;
        inFlight.vx=a.face*(kick?1.7:.9);
        e.vy=Math.max(e.vy,4.25-inFlight.swats*.65);
      }
    }
    updateHero(a, input, dt) {
      this.commonTick(a, dt);
      this.readStrike(a,input);
      if (a.hp <= 0) return;
      if (a.action==='special'||a.action==='super') { this.performSpecial(a,dt);return; }
      a.vy -= 16.5 * dt;
      a.y = Math.max(0, a.y + a.vy * dt);
      if (a.y === 0) a.vy = 0;
      const jumping = a.y > .015;
      const mobile = !['punch','kick','throw','hurt'].includes(a.action);
      if (mobile) {
        if (input.jump && !a.jumpHeld && !jumping && !input.guard) {
          a.vy = 5.8; a.y = .03;
          this.emit('jump', { a });
        }
        const guarding = input.guard && a.y <= .02;
        const dx = Number(input.x) || 0, dz = Number(input.z) || 0;
        const mag = Math.hypot(dx, dz);
        if (Math.abs(dx) > .12) a.face = sign(dx);
        if (mag > .05) {
          const catchup=this.mode==='solo' && a.kind!==this.lead && !this.inWave ?
            1+clamp((distance(a,this.team[this.leadIndex])-2.65)*.15,0,.30):1;
          const speed = (a.kind === 'yuki' ? 4.25 : 3.88) * (guarding ? .27 : 1)*catchup;
          a.x += dx / Math.max(1,mag) * speed * dt;
          a.z += dz / Math.max(1,mag) * speed * .83 * dt;
          a.move = Math.min(1,mag);
        }
        a.action = guarding ? 'guard' : a.y > .02 ? 'jump' : a.move ? 'walk' : 'idle';
        const strike=a.bufferedStrike || (input.kick?'kick':input.punch?'punch':'');
        if(!guarding && strike)this.startStrike(a,strike,dx);
      } else if (a.action === 'hurt' || a.action==='throw') {
        if (a.t >= a.duration) act(a,'idle',1);
      } else {
        const kick = a.action === 'kick';
        if (a.t < a.duration * .4) a.x += a.face * (kick ? .88 : .66) * dt;
        if (a.t >= a.duration * (kick ? .39 : .31) && !a.activeHit) {
          a.activeHit = true;
          const range = (kick ? 1.55 : 1.24) + (a.kind === 'preston' ? .14 : 0) + (a.aerial ? .18 : 0);
          for (const e of this.enemies) {
            const dx = (e.x-a.x) * a.face;
            if (e.dead || e.vanished || Math.abs(e.y-a.y)>(e.flight?1.65:1.12) || dx < -.49 || dx > range || Math.abs(e.z-a.z) > (kick ? .83 : .73)) continue;
            this.hitWithStrike(a,e,kick);
          }
        }
        if (a.t >= a.duration) {
          act(a,'idle',1);
          a.cooldown = this.mode === 'solo' && a.kind !== this.lead ? .17 : 0;
        }
      }
      a.jumpHeld = !!input.jump;
      a.x = clamp(a.x, this.left, this.right);
      a.z = clamp(a.z, -1.5, 1.65);
    }
    hurtEnemy(e, damage, direction, big, source, dog = false) {
      if (e.dead || e.vanished) return;
      const spec=opponents[e.kind];
      e.hp=Math.max(0,e.hp-damage);
      if(!e.flight)e.knock=direction*(spec.boss?.65:big?3.65:1.90);
      this.combo++;this.comboTime=1.6;
      if(this.practice)e.returnAt=this.time+.85;
      else{
        this.score+=10+Math.min(10,this.combo)*2;
        if(!dog)this.dogPower=Math.min(100,this.dogPower+(big?15:12));
      }
      if(this.team.includes(source) && source.action!=='special' && source.action!=='super') {
        source.power=Math.min(100,source.power+(big?12:9));
        const partner=this.team.find(p=>p!==source);
        if(partner.hp>0)partner.power=Math.min(100,partner.power+3);
      }
      if(e.hp===0){
        e.dead=true;e.vanished=false;
        if(!e.flight){e.y=0;act(e,'down',.7);}
        if(!this.practice){
          this.score+=spec.points;this.defeated++;
          if(!spec.boss)this.dropFruit(e);
        }
      }else if(spec.boss){
        if(!e.enraged && e.hp<=e.maxHp*.5){
          e.enraged=true;
          this.emit('enrage',{a:e});
        }
      }else if(!e.flight && e.action!=='attack' && (e.action!=='windup' || (big && e.t>e.duration*.28))){
        e.y=0;e.vanished=false;
        act(e,'hurt',big?.23:.16);
        e.cooldown=Math.max(e.cooldown,.22);
      }
      this.emit('hit',{a:e,source,big,dir:direction,ko:e.dead,dog});
    }
    dropFruit(e) {
      this.sinceFruit++;
      const critical=this.team.some(p=>p.hp>0 && p.hp<p.maxHp*.35);
      if(this.sinceFruit < (critical?Math.min(2,this.rules.fruitEvery):this.rules.fruitEvery)) return;
      const kind=['apple','orange','apple','peach'][(this.fruitDropped+this.stage)%4];
      this.sinceFruit=0;this.fruitDropped++;
      this.fruit.push({id:nextId++,kind,x:clamp(e.x,this.left+.10,this.right-.10),z:clamp(e.z+.10,-1.42,1.5),age:0});
    }
    updateFruit(dt) {
      for(const f of this.fruit){
        f.age+=dt;
        if(f.age<.28)continue;
        let recipient,need=-1;
        for(const p of this.team){
          if(p.hp<=0 || p.hp>=p.maxHp || p.y>.52 || distance(f,p)>.76)continue;
          const priority=1-p.hp/p.maxHp-distance(f,p)*.025;
          if(priority>need){recipient=p;need=priority;}
        }
        if(recipient){
          const amount=Math.min(recipient.maxHp-recipient.hp,YR.fruitTypes[f.kind].heal);
          recipient.hp+=amount;f.taken=true;
          this.emit('heal',{a:recipient,amount,kind:f.kind});
        }
      }
      this.fruit=this.fruit.filter(f=>!f.taken && f.age<28 && f.x>=this.left-1);
    }
    beginEnemyMove(e,target,moveId) {
      const move=moves[moveId];
      e.technique=moveId;e.swings++;e.variant=e.swings%3;
      e.face=sign(target.x-e.x);
      const offset=move.type==='blink' ? e.face*.54 : 0;
      e.aimX=clamp(target.x+offset,this.left-.15,this.right+.2);
      e.aimZ=clamp(target.z,-1.45,1.55);
      e.startX=e.x;e.startZ=e.z;e.strikes=0;
      act(e,'windup',move.tell*this.rules.tells*(e.enraged?.83:1));
      if(opponents[e.kind].boss)this.emit('warning',{a:e,move:moveId});
    }
    melee(e,move,power,reach=move.range+.24) {
      for(const p of this.team){
        const dx=(p.x-e.x)*e.face;
        if(p.hp>0 && p.y<.89 && dx>-.45 && dx<reach && Math.abs(p.z-e.z)<.76)this.hurtHero(p,power,e);
      }
    }
    launch(e,move,power) {
      const rail=move.type==='rail';
      const lanes=rail && e.enraged ? [e.aimZ,clamp(e.aimZ>0?e.aimZ-1.4:e.aimZ+1.4,-1.5,1.65)] : [rail?e.aimZ:e.z];
      for(const z of lanes)for(const angle of move.spread||[0]){
        const startX=rail?e.aimX-e.face*4.9:e.x+e.face*.40;
        this.shots.push({id:nextId++,kind:move.item,x:startX,z,y:move.ground?.23:.82,
          vx:Math.cos(angle)*move.speed*e.face,vz:Math.sin(angle)*move.speed,age:0,
          life:move.returns?2.7:rail?1.62:2.05,turnAt:move.returns?1.06:0,
          width:rail?.54:move.ground?.38:.28,ground:!!move.ground,power,source:e,caught:new Set()});
      }
      this.emit('cast',{a:e});
    }
    pulse(e,move,power,delay=0) {
      this.rings.push({id:nextId++,x:e.x,z:e.z,time:-delay,radius:0,limit:move.radius,speed:move.speed,
        power,source:e,caught:new Set()});
    }
    performEnemyMove(e,dt) {
      const spec=opponents[e.kind],move=moves[e.technique],p=e.t/e.duration;
      const power=spec.damage;
      if(move.type==='dash'){
        if(p>.10 && p<.83){
          e.x=clamp(e.x+e.face*move.speed*dt,this.left-.25,this.right+.35);
          this.melee(e,move,power,.76);
        }
      }else if(move.type==='leap' || move.type==='blink'){
        const blink=move.type==='blink';
        const travel=clamp((p-.06)/.63,0,1);
        e.x=e.startX+(e.aimX-e.startX)*travel;
        e.z=e.startZ+(e.aimZ-e.startZ)*travel;
        e.vanished=blink && p>.13 && p<.49;
        e.y=blink?0:Math.sin(travel*Math.PI)*(e.kind==='tengu'?1.68:1.13);
        if(!e.activeHit && p>=.68){
          e.activeHit=true;
          for(const hero of this.team)if(hero.y<.65 && distance(e,hero)<move.radius)this.hurtHero(hero,power,e);
          this.emit('impact',{a:e});
        }
      }else if(move.type==='flurry'){
        const due=p>=.69?2:p>=.23?1:0;
        if(due>e.strikes){e.strikes=due;this.melee(e,move,power);this.emit('enemySwing',{a:e});}
      }else if(!e.activeHit && p>=.24){
        e.activeHit=true;
        if(move.type==='melee'){this.melee(e,move,power);this.emit('enemySwing',{a:e});}
        else if(move.type==='ring'){
          this.pulse(e,move,power);
          if(move.repeat)this.pulse(e,move,power,.72);
          this.emit('shock',{a:e});
        }else this.launch(e,move,power);
      }
      if(p>=1){
        e.cooldown=move.recovery*this.rules.recovery*(e.enraged?.74:1);
        e.y=0;e.vanished=false;
        act(e,'idle',1);
      }
    }
    updateAirborne(e,dt) {
      const flight=e.flight;
      e.x=clamp(e.x+flight.vx*dt,this.left-.25,this.right+.35);
      flight.vx*=Math.exp(-.46*dt);
      e.vy-=16*dt;e.y+=e.vy*dt;
      if(flight.collides && e.y>.12){
        const direction=sign(flight.vx);
        for(const other of this.enemies){
          if(other===e || other.dead || other.vanished || (other.x-e.lastX)*direction<-.15)continue;
          if(Math.abs(other.x-e.x)>.67 || Math.abs(other.z-e.z)>.71 || Math.abs(other.y-e.y)>1.45)continue;
          flight.collides=false;
          this.hurtEnemy(other,14+flight.owner.rank*2,direction,true,flight.owner);
          this.showTrick('CROWD HIT!');
          break;
        }
      }
      if(e.y<=0){
        e.flight=null;e.y=0;e.vy=0;e.cooldown=.45;
        act(e,e.dead?'down':'hurt',e.dead ? .7 : .24);
      }
    }
    updateEnemy(e,dt) {
      this.commonTick(e,dt);
      if(e.flight){this.updateAirborne(e,dt);return;}
      if(e.dead)return;
      if(e.action==='hurt'){if(e.t>=e.duration)act(e,'idle',1);return;}
      if(this.practice){
        const returning=this.time>=(e.returnAt||0) && Math.hypot(e.x-e.homeX,e.z-e.homeZ)>.035;
        e.move=returning ? .65 : 0;e.action=returning?'walk':'idle';
        if(returning){
          if(Math.abs(e.homeX-e.x)>.04)e.face=sign(e.homeX-e.x);
          e.x=moveToward(e.x,e.homeX,1.9*dt);e.z=moveToward(e.z,e.homeZ,1.4*dt);
        }else e.face=sign(this.team[this.leadIndex].x-e.x);
        return;
      }
      if(e.action==='windup'){
        if(e.t>=e.duration){
          e.startX=e.x;e.startZ=e.z;
          act(e,'attack',moves[e.technique].duration);
        }
        return;
      }
      if(e.action==='attack'){this.performEnemyMove(e,dt);return;}
      const target=this.closest(e,this.team);
      if(!target)return;
      const spec=opponents[e.kind];
      const next=spec.moves[e.swings%spec.moves.length],move=moves[next];
      const dx=target.x-e.x,dz=target.z-e.z;
      if(Math.abs(dx)>.04)e.face=sign(dx);
      if(Math.abs(dx)<=move.range && Math.abs(dz)<.56 && e.cooldown<=0){
        const busy=this.enemies.filter(o=>!o.dead && (o.action==='attack'||o.action==='windup')).length;
        if(busy<this.rules.attackers){this.beginEnemyMove(e,target,next);return;}
      }
      const speed=spec.speed*(e.enraged?1.20:1);
      const advance=Math.max(0,Math.abs(dx)-move.range*.73);
      e.x+=sign(dx)*Math.min(advance,speed*dt);
      e.z=moveToward(e.z,target.z,speed*.78*dt);
      for(const other of this.enemies){
        if(other===e || other.dead)continue;
        const az=e.z-other.z;
        if(Math.abs(e.x-other.x)<.68 && Math.abs(az)<.47)e.z+=(az===0?(e.id%2?1:-1):sign(az))*.56*dt;
      }
      e.x=clamp(e.x,this.left-.25,this.right+.35);e.z=clamp(e.z,-1.5,1.65);
      e.move=advance>.08 || Math.abs(dz)>.12?1:0;
      e.action=e.move?'walk':'idle';
    }
    updateShots(dt) {
      for(const s of this.shots){
        s.age+=dt;
        if(s.turnAt && s.age>=s.turnAt){s.turnAt=0;s.vx*=-1;s.vz*=-1;s.caught.clear();}
        s.x+=s.vx*dt;s.z+=s.vz*dt;
        for(const p of this.team){
          if(p.hp<=0 || s.caught.has(p.id) || p.y>(s.ground?.36:.79))continue;
          if(Math.abs(p.x-s.x)<s.width+.23 && Math.abs(p.z-s.z)<s.width+.24){
            s.caught.add(p.id);this.hurtHero(p,s.power,{x:s.x-s.vx*.08});
          }
        }
      }
      this.shots=this.shots.filter(s=>s.age<s.life && s.x>this.left-5 && s.x<this.right+7 && Math.abs(s.z)<4.4);
    }
    hurtHero(p, damage, e) {
      if (this.practice || p.hp <= 0 || p.invul > 0) return;
      if (p.action === 'guard') {
        p.invul = .35;
        this.emit('block',{ a:p, dir:sign(p.x-e.x) });
        return;
      }
      p.hp = Math.max(0,p.hp-Math.max(1,Math.round(damage*this.rules.damage)));
      p.knock = sign(p.x-e.x)*2.6;
      p.invul = this.difficulty==='hard'?.76:.89;
      p.revive = 0;
      p.bufferedStrike='';p.punches=0;
      act(p,p.hp > 0 ? 'hurt' : 'down',p.hp > 0 ? .25 : 1);
      if (!p.hp) { p.y=0;p.vy=0;p.knockedOut=true; }
      this.emit('hurt',{ a:p, dir:sign(p.x-e.x) });
      if (!p.hp) {
        const other=this.team.find(hero=>hero!==p);
        if(this.mode==='solo' && this.lead===p.kind && other.hp>0)this.lead=other.kind;
        this.emit('down',{a:p});
      }
    }
    updateRevives(dt) {
      for (let i=0;i<2;i++) {
        const p = this.team[i], helper = this.team[1-i];
        if (p.hp > 0 || helper.hp <= 0) continue;
        p.revive = distance(p,helper) < 1.28 && helper.y<.30 ? p.revive+dt : Math.max(0,p.revive-dt*.70);
        if (p.revive >= 1.0) {
          p.hp = Math.round(p.maxHp*.46);
          p.invul = 1.8; p.revive=0;
          act(p,'idle',1);
          this.emit('revive',{ a:p });
        }
      }
    }
    updateDogs(dt) {
      const targets = this.liveEnemies;
      if (this.dogPower >= 100 && this.dogCooldown <= 0 && targets.length && !this.dogs.length) {
        this.dogPower = 0; this.dogCooldown = 6;
        const front = Math.max(...this.team.map(p=>p.x));
        ['shuki','taco'].forEach((kind,index) => {
          const d = actor(kind, front - 5.6 - index*1.45, index ? .9 : -.7, 1);
          d.hit = new Set();
          this.dogs.push(d);
        });
        this.emit('dogs');
      }
      for (const d of this.dogs) {
        d.t += dt; d.move = 1; d.action = 'walk';
        const e = d.t < 2.8 ? this.closest(d, targets.filter(t => !d.hit.has(t.id))) : null;
        d.face = e ? sign(e.x-d.x) : 1;
        d.x += (e ? clamp((e.x-d.x)*8,-6.5,6.5) : 7.2)*dt;
        if (e) {
          d.z = moveToward(d.z,e.z,3.3*dt);
          if (distance(e,d) < .85 && !e.dead) {
            d.hit.add(e.id);
            this.hurtEnemy(e,11 + this.stage, d.face,true,d,true);
          }
        }
      }
      this.dogs = this.dogs.filter(d => d.t < 3.8);
    }
    updateRings(dt) {
      for (const ring of this.rings) {
        ring.time+=dt;
        if(ring.time<0)continue;
        ring.radius=ring.time*ring.speed;
        for (const p of this.team) {
          if (ring.caught.has(p.id) || Math.abs(Math.hypot(p.x-ring.x,p.z-ring.z)-ring.radius) > .36) continue;
          ring.caught.add(p.id);
          if (p.y < .38) this.hurtHero(p,ring.power,ring.source);
        }
      }
      this.rings = this.rings.filter(r=>r.radius<r.limit);
    }
    updateFlight(dt) {
      this.turbulenceIn -= dt;
      if (!this.turbulenceAnnounced && this.turbulenceIn < 1.15) {
        this.turbulenceAnnounced = true;
        this.emit('turbulence');
      }
      if (this.turbulenceIn <= 0) {
        const lead = this.team[this.leadIndex];
        this.luggage.push({id:nextId++, x:Math.max(...this.team.map(p=>p.x))+5.6, z:lead.z,
          kind:'luggage', age:0, speed:-4.7, caught:new Set(), returned:false});
        this.turbulenceIn = 7.2;
        this.turbulenceAnnounced = false;
      }
      for (const bag of this.luggage) {
        bag.age += dt;
        bag.x += bag.speed*dt;
        if (!bag.returned) for (const hero of this.team) {
          if (hero.hp<=0 || bag.caught.has(hero.id) || Math.abs(hero.z-bag.z)>.62 || hero.y>.49) continue;
          const gap = Math.abs(bag.x-hero.x);
          if (gap<1.2 && hero.action==='kick' && hero.t > hero.duration*.18) {
            bag.returned=true;bag.speed=6.1;bag.age=2.7;
            this.emit('deflect',{a:hero});
            break;
          }
          if (gap<.5) {bag.caught.add(hero.id);this.hurtHero(hero,6,bag);}
        }
        if (bag.returned) for (const enemy of this.enemies) {
          if (enemy.dead || bag.caught.has(enemy.id) || Math.abs(enemy.x-bag.x)>.57 || Math.abs(enemy.z-bag.z)>.72) continue;
          bag.caught.add(enemy.id);this.hurtEnemy(enemy,18,1,true,bag);
        }
      }
      this.luggage=this.luggage.filter(bag=>bag.age<4.8);
    }
  }
  YR.Match = Match;
})();
