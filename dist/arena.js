(() => {
  'use strict';
  const YR = window.YR = window.YR || {};
  const THREE = window.THREE;
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const omitMotion = () => motionPreference.matches;

  function paintedTexture(kind) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const g = canvas.getContext('2d');
    if (kind === 'shadow') {
      const grad = g.createRadialGradient(64,64,2,64,64,62);
      grad.addColorStop(0,'rgba(10,9,20,.88)'); grad.addColorStop(.57,'rgba(10,9,20,.51)'); grad.addColorStop(1,'rgba(10,9,20,0)');
      g.fillStyle=grad; g.fillRect(0,0,128,128);
    } else if (kind === 'slash') {
      g.fillStyle='#fff3c9'; g.beginPath(); g.moveTo(5,103);
      g.bezierCurveTo(61,97,100,63,123,14); g.bezierCurveTo(114,66,86,99,42,108);
      g.lineTo(56,99); g.closePath(); g.fill();
      g.strokeStyle='#ffad4d'; g.lineWidth=2; g.beginPath(); g.moveTo(32,117); g.quadraticCurveTo(102,101,123,45); g.stroke();
    } else {
      const star = (r,small,color,turn) => {
        g.fillStyle=color; g.beginPath();
        for (let i=0;i<24;i++) {
          const a=i*Math.PI/12+turn, radius=i%2?small:r*(.73+((i*7)%9)/30);
          const x=64+Math.cos(a)*radius,y=64+Math.sin(a)*radius;
          if(i===0) g.moveTo(x,y); else g.lineTo(x,y);
        }
        g.closePath();g.fill();
      };
      star(59,16,'#ff6735',.11);star(50,12,'#ffd151',.16);star(31,7,'#fff8dd',.1);
    }
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace=THREE.SRGBColorSpace;
    return t;
  }

  function makeCarryOn() {
    const bag=new THREE.Group();
    const shell=new THREE.Shape();
    shell.moveTo(-.21,0);shell.quadraticCurveTo(-.28,0,-.28,.07);
    shell.lineTo(-.28,.49);shell.quadraticCurveTo(-.28,.55,-.20,.55);
    shell.lineTo(.20,.55);shell.quadraticCurveTo(.28,.55,.28,.49);
    shell.lineTo(.28,.07);shell.quadraticCurveTo(.28,0,.21,0);shell.closePath();
    const colored=color=>new THREE.MeshStandardMaterial({color,roughness:.72});
    const blue=colored(0x358b9e), orange=colored(0xff883e), rubber=colored(0x292732), gold=colored(0xf8d9a0);
    const body=new THREE.Mesh(new THREE.ExtrudeGeometry(shell,{depth:.22,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.016,bevelThickness:.016}),blue);
    body.position.set(0,.085,-.11);bag.add(body);
    const bar=(x,y,z,w,h,d,m)=>{
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
      mesh.position.set(x,y,z);bag.add(mesh);return mesh;
    };
    for(const x of [-.16,.16]){
      bar(x,.36,.014,.054,.59,.268,orange);
      const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.064,.064,.08,10),rubber);
      wheel.rotation.x=Math.PI/2;wheel.position.set(x,.063,.03);bag.add(wheel);
    }
    bar(-.089,.685,0,.027,.125,.035,rubber);bar(.089,.685,0,.027,.125,.035,rubber);
    bar(0,.747,0,.20,.039,.05,rubber);
    bar(-.072,.49,.144,.093,.126,.011,gold).rotation.z=-.25;
    return bag;
  }

  class Arena {
    constructor(host, labels) {
      this.host=host; this.labels=labels;
      this.renderer=new THREE.WebGLRenderer({antialias:true, alpha:false, powerPreference:'high-performance'});
      this.renderer.outputColorSpace=THREE.SRGBColorSpace;
      this.renderer.domElement.setAttribute('aria-label','Three-dimensional side-scrolling karate arena');
      this.host.prepend(this.renderer.domElement);
      this.scene=new THREE.Scene();
      this.camera=new THREE.PerspectiveCamera(29,1,.1,160);
      this.scene.add(new THREE.HemisphereLight(0xffedc9,0x9694ba,1.44));
      const key=new THREE.DirectionalLight(0xffe1bb,1.78);
      key.position.set(-3,7,5);this.scene.add(key);
      const rim=new THREE.DirectionalLight(0xa0e5ec,.72);
      rim.position.set(3,4,-5);this.scene.add(rim);
      this.objects=new Map();this.effects=[];this.ringObjects=new Map();this.bags=new Map();
      this.heals=[];
      this.encounters=new YR.EncounterArt(this.scene);
      this.textures={shadow:paintedTexture('shadow'),spark:paintedTexture('spark'),slash:paintedTexture('slash')};
      this.plane=new THREE.PlaneGeometry(1,1);
      this.shadowMat=new THREE.MeshBasicMaterial({map:this.textures.shadow,transparent:true,depthWrite:false,opacity:.82});
      this.ringGeometry=new THREE.RingGeometry(.92,1,52);
      this.point=new THREE.Vector3();this.cx=3;this.shake=0;
      this.resizeObserver=new ResizeObserver(()=>this.resize());
      this.resizeObserver.observe(host);
      this.resize();
    }
    resize() {
      this.w=Math.max(1,this.host.clientWidth);
      this.h=Math.max(1,this.host.clientHeight);
      const density=Math.max(1,Math.min(window.devicePixelRatio||1,2.5,Math.sqrt(3200000/(this.w*this.h))));
      if(this.renderer.getPixelRatio()!==density)this.renderer.setPixelRatio(density);
      this.renderer.setSize(this.w,this.h,false);
      this.camera.aspect=this.w/this.h;
      this.camera.updateProjectionMatrix();
    }
    load(match) {
      this.reset();
      this.stage=YR.Stages.create(match.stage, match.data.length);
      this.scene.add(this.stage.group);
      this.scene.background=new THREE.Color(this.stage.background);
      this.scene.fog=new THREE.FogExp2(this.stage.fog,.018);
      this.cx=2.7;
      this.draw(match,0);
    }
    removeActor(view) {
      this.scene.remove(view.root);
      view.label?.remove();
      if (view.model.userData.dispose) view.model.userData.dispose();
    }
    reset() {
      this.encounters.reset();
      for(const h of this.heals)h.label.remove();
      this.heals.length=0;
      for(const view of this.objects.values()) this.removeActor(view);
      this.objects.clear();
      for(const effect of this.effects) this.endEffect(effect);
      this.effects=[];
      for(const ring of this.ringObjects.values()) {this.scene.remove(ring);ring.material.dispose();}
      this.ringObjects.clear();
      for(const bag of this.bags.values())this.scene.remove(bag);
      this.bags.clear();
      if(this.stage) {this.scene.remove(this.stage.group);this.stage.dispose();this.stage=null;}
      this.shake=0;
    }
    viewFor(actor,match) {
      let view=this.objects.get(actor.id);
      if(view) return view;
      const root=new THREE.Group();
      const model=YR.Fighters.create(actor.kind);
      const homeScale=model.scale.x;
      const shadow=new THREE.Mesh(this.plane,this.shadowMat);
      shadow.rotation.x=-Math.PI/2;shadow.position.y=.026;
      shadow.renderOrder=2;
      const dog=['shuki','taco'].includes(actor.kind), hero=match.team.includes(actor);
      const label=document.createElement('div');
      label.className=hero?'actor-label hero-label':'actor-label foe-label';
      if(hero) {label.dataset.hero=actor.kind;YR.Fighters.setBelt(model,YR.belts[actor.rank][1]);}
      this.labels.append(label);
      root.add(shadow,model);this.scene.add(root);
      view={root,model,homeScale,shadow,label,hero,dog};
      this.objects.set(actor.id,view);
      return view;
    }
    endEffect(e) {this.scene.remove(e.obj);e.obj.material.dispose();}
    sprite(map,x,y,z,size,life,options={}) {
      const material=new THREE.SpriteMaterial({map:this.textures[map],transparent:true,depthWrite:false,depthTest:false,
        color:options.color||0xffffff,rotation:options.turn||0});
      const obj=new THREE.Sprite(material);obj.position.set(x,y,z);
      obj.scale.set(size*(options.face||1),size,1);obj.renderOrder=10;this.scene.add(obj);
      this.effects.push({obj,size,life,age:0,face:options.face||1,drift:options.drift||0,spin:options.spin||0});
    }
    event(e) {
      this.encounters.event(e);
      if(e.type==='heal'){
        const label=document.createElement('div');label.className='heal-number';label.textContent='+'+e.amount;
        this.labels.append(label);this.heals.push({a:e.a,label,age:0});
      }
      if (e.type === 'hit' || e.type === 'hurt' || e.type === 'block') {
        const p=e.a, big=e.big||e.ko;
        const height=YR.foes[p.kind]?.height ?? (p.kind==='yuki'?1.30:1.62);
        this.sprite('spark',p.x-e.dir*.17,p.y+height*.60,p.z+.29,big?1.36:.91,big?.23:.16,
          {turn:(Math.random()-.5)*.8,drift:.3,color:e.type==='block'?0x9cf9ff:0xffffff});
        if(!omitMotion() && (e.type==='hurt'||e.ko||big)) this.shake=Math.max(this.shake,e.ko?.042:.022);
      }
      if(e.type==='toss' && !omitMotion()){
        const p=e.target;
        this.sprite('slash',p.x+e.dir*.20,p.y+YR.foes[p.kind].height*.43,p.z+.25,1.22,.20,
          {face:e.dir,turn:e.dir*.46,drift:1.8});
      }
      if(e.type==='swing' && e.attack!=='throw'){
        const p=e.a, kick=e.attack==='kick';
        const rising=kick && p.launcher;
        const size=rising ? 1.25 : kick ? 1.02 : .7;
        const turn=rising ? p.face*.62 : kick ? .25 : -.5;
        this.sprite('slash',p.x+p.face*(kick?.79:.58),p.y+(p.kind==='yuki'?.73:.93),p.z+.22,size,kick?.21:.14,
          {face:p.face,turn,spin:omitMotion()?0:p.face*.4,
            drift:rising && !omitMotion()?1.6:0});
      }
      if(e.type==='shock' && !omitMotion()) this.shake=.075;
      if(e.type==='turbulence' && !omitMotion()) this.shake=.045;
      if(e.type==='deflect')this.sprite('spark',e.a.x+.75,.51,e.a.z+.1,.93,.21);
    }
    draw(match,dt,alpha=1) {
      const visual=(a,key,previous)=>a[previous]==null?a[key]:a[previous]+(a[key]-a[previous])*alpha;
      const alive=match.team.filter(p=>p.hp>0);
      const center=match.mode==='solo' && match.team[match.leadIndex].hp>0 ? visual(match.team[match.leadIndex],'x','lastX') :
        (alive.length ? alive.reduce((s,p)=>s+visual(p,'x','lastX'),0)/alive.length : match.team[0].x);
      const aspect=this.camera.aspect;
      const lookAhead=Math.min(1,aspect);
      const goal=Math.max(2.3*lookAhead,Math.min(match.data.length-.6, center+(match.inWave?1.37:1.74)*lookAhead));
      this.cx+= (goal-this.cx)*(dt===0?1:1-Math.exp(-6*dt));
      const width=Math.max(aspect<1.25?7.25:9,Math.min(19,aspect*5.13));
      match.tether=Math.min(6.3,width*.59);
      const distance=Math.max(9.3, width/(2*Math.tan(29*Math.PI/360)*aspect));
      this.shake=Math.max(0,this.shake-dt*.66);
      this.cameraTime=(this.cameraTime||0)+dt;
      const sx=this.shake*Math.sin(this.cameraTime*32), sy=this.shake*.48*Math.sin(this.cameraTime*29);
      this.camera.position.set(this.cx+sx,1.06+distance*.299+sy,distance);
      this.camera.lookAt(this.cx+.18+sx,1.06+sy,0);
      this.camera.updateMatrixWorld();
      this.stage?.update(match.time,this.cx,dt);
      const present=new Set();
      for(const a of [...match.team,...match.enemies,...match.dogs]){
        present.add(a.id);
        const v=this.viewFor(a,match);
        const x=visual(a,'x','lastX'),y=visual(a,'y','lastY'),z=visual(a,'z','lastZ');
        v.root.position.set(x,0,z);v.model.position.y=y;
        v.model.scale.x=v.homeScale*a.face;
        if (!v.hero && !v.dog) {
          const tilt=a.flight?.thrown ? .57 : .28;
          v.model.rotation.z=a.flight && !omitMotion() ? -Math.sign(a.flight.vx)*tilt*Math.min(1,y*1.5) : 0;
        }
        const blink=v.hero && a.hp>0 && a.invul>.15 && !['hurt','special','super'].includes(a.action) && !omitMotion();
        v.model.visible=!a.vanished && (!blink || Math.floor(a.invul*12)%3!==0);
        v.shadow.scale.set((v.dog?.83:YR.foes[a.kind]?.boss?1.44:1.03)/(1+a.y*.24),v.dog?.46:.63,1);
        YR.Fighters.pose(v.model,{action:a.action,phase:Math.min(1,a.t/(a.duration||1)),time:match.time-(1-alpha)/60+a.id*.137,
          moving:a.move,variant:a.variant,technique:a.technique,airHeight:y,verticalSpeed:a.vy,aerial:a.aerial,launcher:a.launcher});
        const tell=a.action==='windup';
        const show=v.hero || (!v.dog && !a.dead && !a.vanished && (tell || (a.hp<a.maxHp && !YR.foes[a.kind]?.boss)));
        v.label.hidden=!show;
        if(show) {
          const high=v.model.userData.labelHeight ?? ({brute:2.23,boss:2.55}[a.kind]||1.98);
          this.point.set(x,y+high,z).project(this.camera);
          const text=v.hero?(a.hp<=0?(a.revive>0?'REVIVE '+Math.floor(a.revive*100)+'%':'HELP!'):match.mode==='coop'?(a.kind==='preston'?'1P':'2P'):a.kind===match.lead?'1P':'CPU'):tell?'!':'';
          if(v.label.textContent!==text) v.label.textContent=text;
          v.label.classList.toggle('warning',tell);
          v.label.classList.toggle('enemy-health',!v.hero&&!tell);
          v.label.style.setProperty('--health',(a.hp/a.maxHp*100)+'%');
          v.label.style.transform='translate('+Math.round((this.point.x*.5+.5)*this.w)+'px,'+Math.round((-.5*this.point.y+.5)*this.h)+'px) translate(-50%,-100%)';
        }
      }
      for(const [id,v] of this.objects) if(!present.has(id)) {this.removeActor(v);this.objects.delete(id);}
      for(let i=this.heals.length-1;i>=0;i--){
        const h=this.heals[i];h.age+=dt;
        if(h.age>=.88){h.label.remove();this.heals.splice(i,1);continue;}
        this.point.set(h.a.x+.38,(h.a.kind==='yuki'?1.40:1.72)+h.age*.30,h.a.z).project(this.camera);
        h.label.style.transform='translate('+Math.round((this.point.x*.5+.5)*this.w)+'px,'+Math.round((-.5*this.point.y+.5)*this.h)+'px) translate(-50%,-100%)';
        h.label.style.opacity=Math.min(1,(.88-h.age)*5);
      }
      const current=new Set();
      for(const r of match.rings){
        current.add(r.id);
        let obj=this.ringObjects.get(r.id);
        if(!obj){
          obj=new THREE.Mesh(this.ringGeometry,new THREE.MeshBasicMaterial({color:0xff673d,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
          obj.rotation.x=-Math.PI/2;obj.renderOrder=4;this.scene.add(obj);this.ringObjects.set(r.id,obj);
        }
        obj.visible=r.time>=0;obj.position.set(r.x,.06,r.z);obj.scale.setScalar(Math.max(.01,r.radius));obj.material.opacity=Math.min(1,Math.max(0,r.limit-r.radius)*2);
      }
      for(const [id,ring] of this.ringObjects) if(!current.has(id)){this.scene.remove(ring);ring.material.dispose();this.ringObjects.delete(id);}
      const visibleBags=new Set();
      for(const item of match.luggage) {
        visibleBags.add(item.id);
        let bag=this.bags.get(item.id);
        if(!bag) {
          this.carryOn=this.carryOn||makeCarryOn();
          bag=this.carryOn.clone();this.bags.set(item.id,bag);this.scene.add(bag);
        }
        bag.position.set(item.x,.035+Math.abs(Math.sin(item.age*14))*.025,item.z);
        bag.rotation.set(0,.28,Math.sin(item.age*9)*.073+(item.returned?-.23:.14));
      }
      for(const [id,bag] of this.bags)if(!visibleBags.has(id)){this.scene.remove(bag);this.bags.delete(id);}
      for(let i=this.effects.length-1;i>=0;i--){
        const e=this.effects[i];e.age+=dt;
        if(e.age>=e.life){this.endEffect(e);this.effects.splice(i,1);continue;}
        const phase=e.age/e.life,s=e.size*(.87+phase*.28);
        e.obj.scale.set(s*e.face,s,1);e.obj.position.y+=e.drift*dt;e.obj.material.rotation+=e.spin*dt;
        e.obj.material.opacity=Math.min(1,2.6*(1-phase));
      }
      this.encounters.draw(match,dt);
      this.renderer.render(this.scene,this.camera);
    }
  }
  YR.Arena=Arena;
})();
