(() => {
  'use strict';
  const YR = window.YR = window.YR || {};
  YR.difficulties = {
    easy:   { name:'Easy', description:'Lighter hits, longer warnings, more fruit.', health:.88, damage:.67, tells:1.23, recovery:1.24, attackers:1, fruitEvery:2 },
    normal: { name:'Normal', description:'Balanced fights and regular fruit drops.', health:1, damage:1, tells:1, recovery:1, attackers:2, fruitEvery:3 },
    hard:   { name:'Hard', description:'Faster attacks, heavier hits, scarcer fruit.', health:1.14, damage:1.38, tells:.83, recovery:.83, attackers:3, fruitEvery:4 }
  };
  YR.moves = {
    swipe: { label:'Claw', type:'melee', range:1.17, tell:.61, duration:.47, recovery:.84 },
    rush: { label:'Rush', type:'dash', range:3.65, tell:.71, duration:.50, recovery:.93, speed:6.0 },
    spit: { label:'Soda glob', type:'shot', range:4.65, tell:.87, duration:.53, recovery:1.36, item:'glob', speed:3.55 },
    quake: { label:'Ground slam', type:'ring', range:2.45, tell:.95, duration:.70, recovery:1.48, radius:2.85, speed:3.55 },
    pounce: { label:'Pounce', type:'leap', range:3.45, tell:.74, duration:.76, recovery:1.15, radius:1.03 },
    volt: { label:'Twin sparks', type:'shot', range:4.55, tell:.79, duration:.56, recovery:1.11, item:'orb', speed:4.0, spread:[-.17,.17] },
    twin: { label:'Double strike', type:'flurry', range:1.28, tell:.45, duration:.67, recovery:.84 },
    blink: { label:'Smoke step', type:'blink', range:3.92, tell:.82, duration:.72, recovery:1.18, radius:1.04 },
    stars: { label:'Star fan', type:'shot', range:4.95, tell:.69, duration:.47, recovery:1.18, item:'star', speed:5.05, spread:[-.24,0,.24] },
    reel: { label:'Reel return', type:'shot', range:5.10, tell:.86, duration:.61, recovery:.96, item:'reel', speed:4.75, returns:true },
    parade: { label:'Marquee rush', type:'dash', range:4.25, tell:.84, duration:.66, recovery:1.10, speed:6.8 },
    cases: { label:'Rolling cases', type:'shot', range:5.20, tell:.94, duration:.72, recovery:1.18, item:'case', speed:4.30, spread:[-.12,.12], ground:true },
    crush: { label:'Baggage drop', type:'leap', range:3.35, tell:.96, duration:.86, recovery:1.24, radius:1.32 },
    gust: { label:'Gale feathers', type:'shot', range:5.40, tell:.82, duration:.71, recovery:1.09, item:'feather', speed:4.75, spread:[-.33,0,.33] },
    dive: { label:'Sky dive', type:'leap', range:4.75, tell:.90, duration:.78, recovery:1.04, radius:1.20 },
    express: { label:'Ghost express', type:'rail', range:6.0, tell:1.25, duration:.62, recovery:1.32, item:'signal', speed:7.10, ground:true },
    whistle: { label:'Signal sweep', type:'flurry', range:1.62, tell:.71, duration:.77, recovery:1.02 },
    drums: { label:'Lantern quake', type:'ring', range:3.65, tell:1.08, duration:.92, recovery:1.35, radius:4.20, speed:4.04, repeat:true },
    embers: { label:'Lantern fire', type:'shot', range:5.25, tell:.83, duration:.66, recovery:1.03, item:'ember', speed:4.60, spread:[-.22,0,.22] }
  };
  function foe(name, family, height, hp, speed, damage, points, moves, color, boss=false) {
    return {name,family,height,hp,speed,damage,points,moves,color,boss};
  }
  YR.foes = {
    zombie: foe('Night Walker','zombie',1.65,44,1.53,8,120,['swipe'],'#8ac7a6'),
    runner: foe('Track Ghoul','zombie',1.62,38,2.37,8,150,['rush','swipe'],'#e9a45c'),
    spitter: foe('Soda Slimer','zombie',1.63,48,1.38,9,175,['spit','swipe','spit'],'#91c968'),
    brute: foe('Stone Ogre','monster',1.94,78,1.38,12,225,['quake','swipe'],'#efad64'),
    hopper: foe('Spring Kappa','monster',1.36,53,2.04,9,190,['pounce','swipe'],'#61ccae'),
    wisp: foe('Storm Lynx','monster',1.40,47,2.32,10,205,['volt','rush'],'#9fa5ff'),
    ninja: foe('Crimson Fist','ninja',1.66,53,2.14,9,195,['twin','swipe'],'#f08174'),
    smoke: foe('Violet Veil','ninja',1.69,50,2.13,10,215,['blink','twin'],'#c890ec'),
    star: foe('Indigo Star','ninja',1.67,46,2.02,9,210,['stars','swipe'],'#6bd1dc'),
    marquee: foe('Marquee Wraith','boss',2.20,420,1.98,14,1150,['reel','parade','swipe'],'#ffd178',true),
    baron: foe('Baggage Baron','boss',2.22,475,1.63,15,1350,['cases','crush','quake'],'#e6af67',true),
    tengu: foe('Tempest Tengu','boss',2.28,505,2.22,15,1500,['gust','dive','twin'],'#8ed6ed',true),
    conductor: foe('Midnight Conductor','boss',2.22,540,2.02,16,1650,['express','whistle','blink'],'#7cd9c5',true),
    boss: foe('Lantern Oni','boss',2.34,600,2.10,17,2000,['drums','twin','embers','parade'],'#ff9a68',true)
  };
  YR.fruitTypes = {apple:{name:'Apple',heal:20},orange:{name:'Orange',heal:26},peach:{name:'Peach',heal:34}};
  function stage(name,place,title,short,story,exit,length,encounters,boss) {
    const waves=encounters.map(list=>list.split(' '));
    waves.push([boss]);
    const gates=waves.map((_,i)=>Math.round(3+(length-7)*i/(waves.length-1)));
    return {name,place,title,short,story,exit,length,gates,waves,boss};
  }
  YR.route = [
    stage('Monroe','Monroe, Washington','Main Street Mayhem','Main Street',
      'Follow the cinema lights. The Marquee Wraith has taken over the last block out of town.','Cinema marquee',144,[
      'zombie zombie runner zombie','runner zombie spitter zombie','zombie hopper runner zombie',
      'spitter zombie runner hopper','zombie runner ninja zombie','hopper spitter zombie runner',
      'ninja zombie spitter runner','runner hopper zombie spitter ninja'],'marquee'),
    stage('SeaTac','Seattle–Tacoma International Airport','Last Call at SeaTac','Departure gate',
      'Cross the concourse and take back the boarding gate from the Baggage Baron.','Boarding gate',148,[
      'zombie runner ninja zombie','hopper spitter ninja runner','brute zombie runner spitter',
      'star runner zombie ninja','brute hopper ninja spitter zombie','star zombie runner hopper',
      'ninja spitter brute runner star','hopper ninja zombie star brute'],'baron'),
    stage('Pacific Flight','Somewhere over the Pacific','Cabin Fever','Over the Pacific',
      'Work through the cabin while loose luggage slides down the aisle. Tempest Tengu rides the storm.','Forward cabin',150,[
      'runner ninja spitter hopper','wisp zombie runner ninja','hopper wisp spitter ninja runner',
      'brute star zombie hopper','wisp runner ninja spitter hopper','star hopper brute zombie wisp',
      'smoke ninja hopper runner star','wisp brute spitter smoke runner'],'tengu'),
    stage('Narita','Narita Airport Station, Japan','Express to Yokohama','Express platform',
      'Fight down the platform. Watch the Midnight Conductor’s signal and get out of the marked lane.','Last platform',154,[
      'runner star ninja hopper spitter','smoke zombie star runner','brute wisp hopper ninja spitter',
      'star smoke zombie hopper runner','wisp spitter ninja brute star','smoke star runner ninja hopper',
      'brute zombie spitter wisp smoke','ninja star hopper runner smoke'],'conductor'),
    stage('Yokohama','Yokohama Tournament Dojo','The Lantern Final','Tournament dojo',
      'Reach the end of the lantern hall and face the Lantern Oni for your final promotion.','Tournament circle',157,[
      'ninja runner star hopper zombie','brute smoke spitter ninja wisp','hopper star runner brute ninja',
      'wisp spitter ninja smoke hopper','smoke zombie star runner brute','ninja hopper wisp spitter star',
      'brute star smoke ninja runner hopper','smoke spitter wisp star ninja brute'],'boss')
  ];
})();
