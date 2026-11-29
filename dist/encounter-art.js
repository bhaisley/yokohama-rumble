/* Pickups, projectiles, attack telegraphs and the siblings' special techniques. */
(() => {
  'use strict';
  const YR=window.YR=window.YR||{}, T=window.THREE;
  const tau=Math.PI*2, ink='#242135', ivory='#fff5ce';
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const ease=x=>1-(1-clamp(x))**3;
  const atlasKinds=['apple','orange','peach','glob','orb','reel'];
  const shots={
    glob:{height:.45,trail:0x99ed57}, orb:{height:.47,trail:0x85aaff},
    reel:{height:.58,trail:0xffc353}, star:{height:.46,trail:0x80e2ee},
    case:{height:.53,trail:0xf89a52}, feather:{height:.38,trail:0x70d9e6},
    signal:{height:.70,trail:0x65f7cb}, ember:{height:.51,trail:0xff7b47}
  };

  function makeCanvas(w=160,h=w){
    const c=document.createElement('canvas');c.width=w;c.height=h;return c;
  }
  function makeTexture(canvas,name){
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.name=name;return tex;
  }
  function path(c,shape,fill,stroke=null,width=3){
    const p=new Path2D(shape);
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.stroke(p);}
  }
  function ellipse(c,x,y,rx,ry,fill,stroke=null,width=2){
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  }
  function fruit(c,kind){
    const peach=kind==='peach', orange=kind==='orange';
    const colors=peach?['#ff9278','#e56969','#ffd9a2']:orange?['#ffa935','#df642d','#ffd868']:['#f55244','#aa3143','#ffad77'];
    const body=orange?'M67 39 C92 33 116 55 112 81 C111 107 93 119 63 117 C35 117 15 101 17 77 C17 54 35 36 57 36 Z':
      'M64 44 C78 27 105 35 113 54 C125 80 100 116 80 118 Q69 119 62 114 Q45 124 32 110 C14 93 8 68 18 50 C27 34 43 32 64 44 Z';
    path(c,body,colors[0],ink,5);
    path(c,'M23 76 Q29 103 52 109 Q64 109 74 105 Q93 107 107 82 Q99 113 81 115 Q70 118 62 112 Q47 120 34 108 Q20 93 23 76Z',colors[1]);
    path(c,'M26 65 Q29 47 45 45 Q49 44 49 49 Q37 51 33 63 Q28 70 26 65Z',colors[2]);
    path(c,'M62 44 Q64 34 67 22 L73 18 Q74 33 66 45 Z','#83533c',ink,2);
    path(c,'M67 32 Q78 7 104 15 Q96 34 69 35 Z','#52b783',ink,3);
    path(c,'M72 31 Q85 22 95 19',null,'#cae98d',2);
    if(peach)path(c,'M66 48 Q82 74 66 103',null,'#d86e66',3);
    if(orange)for(const [x,y]of [[76,81],[86,90],[77,98],[94,72],[86,79]])ellipse(c,x,y,1.4,2,'#d27e30');
  }
  function projectile(c,kind){
    if(kind==='glob'){
      path(c,'M19 80 Q10 69 26 57 Q25 44 42 42 Q47 20 72 28 Q92 30 101 49 Q117 49 117 67 Q116 87 97 94 Q68 109 40 94 Q21 99 19 80Z','#8dd239',ink,5);
      path(c,'M28 77 Q48 96 68 87 Q90 91 108 68 Q104 96 80 98 Q46 105 28 83Z','#498e42');
      ellipse(c,50,49,12,7,'#d9fc86');ellipse(c,74,40,5,3,'#e8ffae');
    }else if(kind==='orb'){
      path(c,'M60 9 L74 28 L98 18 L95 38 L118 48 L103 63 L119 81 L94 86 L91 110 L70 100 L54 121 L44 99 L21 106 L26 83 L8 71 L25 57 L18 35 L42 40Z','#a18bff',ink,4);
      ellipse(c,64,65,32,32,'#638cf2','#dedaff',4);
      path(c,'M75 35 L47 66 L59 68 L50 96 L85 56 L69 57Z','#fff5cf');
    }else if(kind==='reel'){
      ellipse(c,64,64,47,45,'#d29a4c',ink,5);ellipse(c,64,61,42,39,'#f9cd6d','#fff0a8',3);
      for(let i=0;i<5;i++){const a=i*tau/5-.3;ellipse(c,64+Math.cos(a)*24,60+Math.sin(a)*22,9,10,'#534441','#b68041',2);}
      ellipse(c,64,60,6,6,'#8a6657',ink,2);
    }else if(kind==='star'){
      path(c,'M63 6 Q68 37 83 45 L116 30 Q105 51 85 64 Q92 83 120 97 Q83 96 65 82 L32 119 Q39 86 44 75 L8 52 Q41 55 50 45Z','#92b6cf',ink,5);
      path(c,'M63 12 L62 57 L80 47Z M110 36 L68 65 L85 64Z M111 94 L67 72 L69 81Z M35 110 L59 75 L47 74Z','#eafaff');
      ellipse(c,65,65,10,10,'#32556e','#74e0ef',3);
    }else if(kind==='case'){
      path(c,'M35 35 L35 27 Q36 16 48 16 L70 16 Q80 16 81 27 L81 35',null,ink,9);
      path(c,'M38 34 L39 26 Q40 21 49 21 L70 21 Q76 21 77 29 L77 34',null,'#e6ba65',4);
      for(const x of [31,95])ellipse(c,x,104,9,10,'#29313f','#7e8c92',2);
      path(c,'M17 34 L100 28 Q110 28 112 39 L117 86 Q118 97 108 99 L25 106 Q15 107 14 96 L9 49 Q9 37 17 34Z','#a64f39',ink,5);
      path(c,'M16 45 L106 38 L106 47 L17 54Z','#dd8660');
      path(c,'M30 35 L42 34 L49 101 L36 102Z M81 31 L92 30 L100 97 L87 98Z','#e9b55b',ink,2);
      path(c,'M42 61 L50 61 L52 74 L44 75Z M86 57 L95 56 L97 69 L88 70Z','#f8d984',ink,2);
    }else if(kind==='feather'){
      path(c,'M9 96 Q42 58 64 43 Q88 22 119 26 Q112 51 98 66 L88 64 L85 76 L74 74 L68 83 L54 81 L49 89 L32 88 L19 103Z','#315684',ink,4);
      path(c,'M23 89 Q76 45 115 30 Q111 46 99 54 L97 48 L74 68 L76 60 L54 74 L57 67Z','#57b6c4');
      path(c,'M86 43 Q107 27 118 28 L110 42 L102 42 L102 47 L92 49Z','#fc8c74');
      path(c,'M10 101 Q60 61 112 34',null,'#f4d9a2',3);
    }else if(kind==='signal'){
      path(c,'M4 45 L56 44 Q68 30 89 33 L110 38 Q123 51 126 75 L118 85 L24 91 L29 82 L4 79 L27 73 L9 67 L29 62 L3 59 L31 54Z','#3ba998',ink,4);
      path(c,'M39 50 L62 48 L59 61 L38 64Z M67 47 L81 43 L86 57 L65 60Z M86 42 L104 44 L114 56 L92 57Z','#c2ffdc',ink,2.6);
      path(c,'M43 76 Q78 75 115 62 L123 65 L120 70 Q83 83 39 84Z','#ffe4a1');
      path(c,'M25 90 L116 82 L109 91 L42 97 L18 95Z','#496574');ellipse(c,120,65,4,3,'#fff9ce');
    }else{
      path(c,'M6 91 Q15 62 37 59 L21 50 L51 44 Q42 32 48 24 Q60 37 80 32 Q98 28 111 42 Q126 60 112 79 Q99 98 75 96 Q51 94 31 106 L37 91 Q20 96 6 91Z','#ee663d',ink,4);
      path(c,'M27 84 Q45 62 64 64 L54 53 Q69 54 81 45 Q107 36 110 58 Q112 77 91 83 Q75 88 64 83 L45 92 L50 81Z','#ffac45');
      ellipse(c,88,64,15,12,'#fff1a8');
    }
  }
  function ring(c,x,y,r,color,width,dashes){
    c.setLineDash(dashes||[]);c.beginPath();c.strokeStyle=color;c.lineWidth=width;c.arc(x,y,r,0,tau);c.stroke();c.setLineDash([]);
  }
  function reticle(c,kind){
    const blink=kind==='blink', quake=kind==='ring', color=blink?'#d5adff':'#ffc271';
    ellipse(c,64,64,59,59,blink?'rgba(114,38,166,.20)':quake?'rgba(210,59,46,.10)':'rgba(223,66,38,.23)');
    ring(c,64,64,58,'#4c293e',7);ring(c,64,64,58,color,4,blink?[15,5]:undefined);
    ring(c,64,64,50,blink?'#f2dcff':'#fff0c2',1.9,[6,5]);
    if(quake){
      ring(c,64,64,32,'rgba(255,143,70,.66)',1.7,[8,5]);
      for(let i=0;i<8;i++){
        c.save();c.translate(64,64);c.rotate(i*tau/8);path(c,'M42 -5 L50 0 L42 5 L45 0Z',color);c.restore();
      }
    }else{
      for(let i=0;i<4;i++){
        c.save();c.translate(64,64);c.rotate(i*Math.PI/2);path(c,'M21 -2 L42 -2 L46 0 L42 2 L21 2Z',color);c.restore();
      }
      if(blink)path(c,'M65 44 L53 66 L62 68 L61 83 L77 59 L67 59Z','#f7e5ff');
      else{ring(c,64,64,7,color,2.7);ellipse(c,64,64,2,2,ivory);}
    }
  }
  function lane(c,rail){
    const hot=rail?'#9affd6':'#ffcb70';
    path(c,'M2 10 L126 10 L126 118 L2 118Z',rail?'rgba(32,83,84,.37)':'rgba(169,54,43,.33)');
    if(rail)for(let x=4;x<125;x+=12){path(c,`M${x} 22 L${x+3} 22 L${x+3} 106 L${x} 106Z`,'rgba(212,153,99,.66)');}
    for(const y of [11,117]){path(c,`M2 ${y} H126`,null,'#4b2c39',8);path(c,`M2 ${y} H126`,null,hot,4);}
    for(let x=12;x<120;x+=25)path(c,`M${x-5} 43 L${x+7} 64 L${x-5} 85 L${x} 64Z`,hot);
    if(rail){path(c,'M0 26 H128 M0 102 H128',null,'#f9e4bc',3);}
  }
  function blossom(c,x,y,r,color){
    c.save();c.translate(x,y);c.scale(r/15,r/15);
    for(let i=0;i<5;i++){
      c.rotate(tau/5);path(c,'M0 0 Q-10 -6 -6 -15 Q-3 -16 -1 -12 Q2 -18 6 -14 Q10 -6 0 0Z',color);
    }
    ellipse(c,0,0,3.2,3.2,'#fff4c7');c.restore();
  }
  function effectArt(c,kind){
    if(kind==='pickup'){
      ellipse(c,64,64,55,55,'rgba(23,43,45,.48)');ring(c,64,64,52,'#b9ffba',4,[22,8]);
      ring(c,64,64,44,'#65c7a0',2);path(c,'M57 48 H71 V57 H80 V71 H71 V80 H57 V71 H48 V57 H57Z','#ffd991');
    }else if(kind==='tracer'){
      path(c,'M2 66 Q57 51 120 53 L123 65 Q74 69 32 74 L62 66Z','#fff5ca');
      path(c,'M25 80 Q71 65 108 71 L82 75Z','#fff5ca');
    }else if(kind==='shadow'){
      const fade=c.createRadialGradient(64,64,8,64,64,58);fade.addColorStop(0,'rgba(32,23,41,.56)');fade.addColorStop(1,'rgba(32,23,41,0)');ellipse(c,64,64,58,58,fade);
    }else if(kind==='thunder'){
      path(c,'M1 76 L36 53 L50 60 L69 35 L68 53 L93 43 L89 52 L127 44 L92 70 L75 62 L54 88 L56 74 L31 84 L36 73Z','#60e6ff','#276889',3);
      path(c,'M18 73 L39 60 L52 66 L65 49 L62 63 L84 56 L80 60 L114 50 L89 65 L72 59 L59 74 L61 66 L36 76 L41 69Z','#e9ffff');
      path(c,'M19 53 L42 40 L52 42 L68 26 M69 88 L88 77 L101 79 L118 66',null,'#77dffc',2.3);
    }else if(kind==='petals'){
      for(let i=0;i<3;i++){
        c.save();c.translate(64,64);c.rotate(i*tau/3);
        path(c,'M-45 30 Q-63 -7 -26 -42 Q-5 -58 16 -51 Q-20 -47 -40 -19 Q-48 -4 -45 9 L-41 4Z','#fc8cad','#883c68',1.1);
        c.restore();
      }
      blossom(c,22,40,9,'#ffadcc');blossom(c,105,85,7,'#ffbcbd');
    }else if(kind==='flower'){
      blossom(c,64,64,49,'#ff96bd');
    }else if(kind==='duo'||kind==='electricRing'){
      ring(c,64,64,52,'rgba(255,233,197,.61)',1.9,[9,5]);
      for(let i=0;i<4;i++){
        const color=kind==='duo' && i%2?'#ff9fbd':'#65e9ff';
        c.save();c.translate(64,64);c.rotate(i*Math.PI/2);path(c,'M-3 -57 Q29 -56 46 -34 L40 -40 L51 -19 L44 -25 L39 -34 Q22 -48 -3 -50Z',color);c.restore();
      }
    }
  }
  function makeArt(kind){
    const wide=kind==='signal'||kind==='feather'||kind==='thunder'||kind==='tracer';
    const canvas=makeCanvas(wide?208:152,152),c=canvas.getContext('2d');
    c.scale(canvas.width/128,canvas.height/128);
    if(['apple','orange','peach'].includes(kind))fruit(c,kind);
    else if(shots[kind])projectile(c,kind);
    else if(['leap','blink','ring'].includes(kind))reticle(c,kind);
    else if(kind==='dash'||kind==='rail')lane(c,kind==='rail');
    else effectArt(c,kind);
    return makeTexture(canvas,kind);
  }

  class EncounterArt {
    constructor(scene){
      this.scene=scene;this.root=new T.Group();this.root.name='Encounter art';scene.add(this.root);
      this.plane=new T.PlaneGeometry(1,1);this.views=new Map();this.bursts=[];
      this.maps=new Map();this.atlasMaps=new Map();this.atlas=null;
      this.reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
      this.readAtlas();
    }
    readAtlas(){
      const record=YR.itemAtlases?.items;
      if(!record?.image||this.atlas===record)return;
      this.atlas=record;
      const image=new Image();
      image.onload=()=>{
        if(this.atlas!==record)return;
        for(const kind of atlasKinds){
          const f=record.frames[kind];if(!f)continue;
          const canvas=makeCanvas(f.w,f.h);
          canvas.getContext('2d').drawImage(image,f.x,f.y,f.w,f.h,0,0,f.w,f.h);
          const old=this.atlasMaps.get(kind);if(old)old.dispose();
          this.atlasMaps.set(kind,makeTexture(canvas,kind+' illustrated cel'));
        }
      };
      // The embedded atlas works from both file URLs and hosted pages.
      image.src=record.image;
    }
    map(kind){
      if(this.atlasMaps.has(kind))return this.atlasMaps.get(kind);
      if(!this.maps.has(kind))this.maps.set(kind,makeArt(kind));
      return this.maps.get(kind);
    }
    card(kind,ground=false,order=3){
      const material=new T.MeshBasicMaterial({map:this.map(kind),transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,fog:false});
      const mesh=new T.Mesh(this.plane,material);mesh.rotation.x=ground?-Math.PI/2:-.23;
      mesh.renderOrder=order;return mesh;
    }
    syncCard(card,kind,height,face=1){
      const tex=this.map(kind);card.material.map=tex;
      const ratio=tex.image.width/tex.image.height;
      card.scale.set(height*ratio*face,height,1);
    }
    view(key,build){
      let view=this.views.get(key);
      if(!view){view=build();view.group.name=key;this.root.add(view.group);this.views.set(key,view);}
      view.used=true;return view;
    }
    release(group){
      group.removeFromParent();group.traverse(part=>{if(part.material)part.material.dispose();});
    }
    itemView(kind,pickup){
      const group=new T.Group(),base=this.card(pickup?'pickup':'shadow',true,2);
      const item=this.card(kind,false,4);const trail=pickup?null:this.card('tracer',false,3);
      base.position.y=.048;group.add(base,item);if(trail)group.add(trail);
      return{group,base,item,trail};
    }
    drawFruit(f,time){
      const v=this.view('fruit'+f.id,()=>this.itemView(f.kind,true)),age=f.age||0;
      const motion=this.reduced?.matches?0:1;
      const bob=Math.sin(time*3+f.id)*.045*motion, size=(f.kind==='peach'?.48:.44)*(.7+.3*ease(age/.24));
      const fade=clamp((28-age)/1.3,.1,1);
      v.group.position.set(f.x,0,f.z);this.syncCard(v.item,f.kind,size);
      v.item.position.y=.30+bob+.24*Math.sin(clamp(age/.34)*Math.PI)*motion;
      v.item.rotation.z=Math.sin(time*2+f.id)*.045*motion;v.item.material.opacity=fade;
      v.base.scale.set(.66,.62,1);v.base.material.opacity=(.82+.10*Math.sin(time*2.4)*motion)*fade;
    }
    drawShot(s){
      const spec=shots[s.kind];if(!spec)return;
      const v=this.view('shot'+s.id,()=>this.itemView(s.kind,false)),age=s.age||0;
      const face=s.vx<0?-1:1, motion=this.reduced?.matches?0:1;
      const spin=s.kind==='star'?8.1:s.kind==='reel'?4.0:0;
      const y=s.y??(s.ground?.23:.82);
      v.group.position.set(s.x,0,s.z);v.item.position.set(0,y,0);
      this.syncCard(v.item,s.kind,spec.height,face);
      v.item.rotation.z=spin?age*spin*face*motion:s.kind==='case'?Math.sin(age*9)*.12*motion:0;
      const aspect=v.item.scale.x*face, tail=s.kind==='signal'?1.01:s.kind==='case'?.43:.65;
      v.trail.scale.set(tail*face,spec.height*(s.ground?.50:.62),1);
      v.trail.position.set(-face*(aspect*.36+tail*.28),y-.012,-.022);
      v.trail.material.color.setHex(spec.trail);v.trail.material.opacity=.64;
      v.base.scale.set(s.ground?.85:.47,s.ground?.54:.30,1);v.base.material.opacity=s.ground?.80:.60;
    }
    markerView(type){
      const group=new T.Group(),first=this.card(type,true,3);group.add(first);
      let second=null;
      if(type==='rail'||type==='blink'||type==='leap'){second=this.card(type,true,3);group.add(second);}
      return{group,first,second};
    }
    tell(e,match){
      const m=YR.moves?.[e.technique];if(e.dead||!m)return;
      const type=m.type;
      if(!['leap','blink','dash','ring','rail'].includes(type))return;
      const phase=clamp(e.t/(e.duration||1));
      const charging=e.action==='windup';
      const active=e.action==='attack'&&(type==='dash'?phase<.83:type==='leap'||type==='blink'?phase<.68:phase<.24);
      if(!charging&&!active)return;
      const p=charging?phase:1,v=this.view('tell'+e.id+':'+type,()=>this.markerView(type));
      v.first.material.opacity=.55+.39*p;
      const ax=Number.isFinite(e.aimX)?e.aimX:e.x,az=Number.isFinite(e.aimZ)?e.aimZ:e.z;
      if(type==='dash'||type==='rail'){
        const start=type==='rail'?ax-e.face*4.9:(charging?e.x:e.startX)-e.face*.45;
        const end=type==='rail'?start+e.face*m.speed*1.62:
          clamp((charging?e.x:e.startX)+e.face*m.speed*m.duration*.73,match.left-.25,match.right+.35)+e.face*.76;
        const z=type==='rail'?az:e.z;
        const width=type==='rail'?1.56:1.52;
        // The transparent margin in the artwork sits beyond the collision-lane outline.
        v.first.position.set((start+end)*.5,.056,z);v.first.scale.set((end-start)*1.015,width*1.2,1);
        if(v.second){
          v.second.visible=!!e.enraged;
          v.second.position.copy(v.first.position);v.second.position.z=clamp(az>0?az-1.4:az+1.4,-1.5,1.65);
          v.second.scale.copy(v.first.scale);v.second.material.opacity=v.first.material.opacity;
        }
      }else{
        const landing=type==='leap'||type==='blink',radius=m.radius||1;
        v.first.position.set(landing?ax:e.x,.058,landing?az:e.z);v.first.scale.setScalar(2*radius*64/58);
        if(v.second){
          v.second.position.copy(v.first.position);v.second.position.y=.061;
          v.second.scale.setScalar((1.54-.54*p)*v.first.scale.x);v.second.material.opacity=.19+.14*p;
        }
      }
    }
    event(e){
      if(!e?.a || (e.type!=='special' && e.type!=='super'))return;
      const duo=e.type==='super',thunder=!duo&&e.a.kind==='preston';
      const kind=duo?'duo':thunder?'thunder':'petals';
      const group=new T.Group();group.name=kind+' technique';this.root.add(group);
      const b={group,kind,actor:e.a,partner:e.partner,face:e.face||e.a.face||1,
        x:e.x??e.a.x,z:e.z??e.a.z,t:0,life:duo?1.02:thunder?.64:.77,
        floor:this.card(duo?'duo':thunder?'electricRing':'petals',true,5),
        sweep:this.card(thunder?'thunder':duo?'duo':'petals',false,7),particles:[]};
      group.add(b.floor,b.sweep);
      const count=duo?10:thunder?3:7;
      for(let i=0;i<count;i++){
        const spark=thunder||(duo&&i%2===0),part=this.card(spark?'thunder':'flower',false,6);
        group.add(part);b.particles.push(part);
      }
      this.bursts.push(b);this.animateBurst(b);
    }
    animateBurst(b){
      const p=clamp(b.t/b.life),duo=b.kind==='duo',thunder=b.kind==='thunder',motion=this.reduced?.matches?0:1;
      const cast=thunder?.17:duo?.30:.20, q=clamp((p-cast)/(1-cast));
      const power=Math.sin(Math.PI*clamp((p+.08)/1.08)), fade=clamp((1-p)/.24);
      const x=thunder?b.actor.x:b.x,z=thunder?b.actor.z:b.z;
      b.group.position.set(x,0,z);
      if(thunder){
        const line=b.sweep;
        line.position.set(b.face*(.45+.50*ease(q)),.89,.10);
        line.scale.set(b.face*(.48+2.05*ease(q)),.58+.32*power,1);line.material.opacity=fade*(.46+.54*power);
        b.floor.position.set(.15*b.face,.062,0);b.floor.scale.set(1.05+q*.86,.80+q*.75,1);
        b.floor.material.color.setHex(0x73eaff);b.floor.material.opacity=.55*fade;
        b.particles.forEach((part,i)=>{
          const gap=x-b.x;
          part.position.set(-gap*(i+1)/4-.18*b.face,.30+.32*i,.075);
          part.scale.set(b.face*(.61+.49*power),.24,1);part.rotation.z=(i-1)*.11;
          part.material.opacity=(.27+.35*power)*fade;
        });
      }else{
        const radial=duo?6.8:2.9;
        const pulse=duo?ease(q):q<.52?ease(q/.52):ease((q-.52)/.48);
        const radius=q===0?.45+.48*(p/cast):.44+(radial-.44)*pulse;
        b.floor.position.set(0,.069,0);b.floor.scale.setScalar(radius*2.14);
        b.floor.rotation.z=(duo?-.33:.24)*p*motion;b.floor.material.opacity=(.85-.24*pulse)*fade;
        b.sweep.position.set(0,duo?.94:.66,.18);b.sweep.rotation.z=(duo?-.58:1.18)*p*motion;
        const size=(duo?1.04:.89)+(duo?2.58:1.35)*power;
        b.sweep.scale.set(size,size*(duo?.80:.77),1);b.sweep.material.opacity=(.35+.48*power)*fade;
        b.particles.forEach((part,i)=>{
          const angle=tau*i/b.particles.length+(duo?-.34:.60)*p*motion;
          const reach=.36+radius*(.65+.25*(i%3)/2);
          let px=Math.cos(angle)*reach,pz=Math.sin(angle)*reach;
          if(duo && q===0 && b.partner){
            const from=i%2?b.actor:b.partner, into=ease(p/cast);
            px+=(from.x-b.x)*(1-into);pz+=(from.z-b.z)*(1-into);
          }
          part.position.set(px,.40+.37*power+.14*Math.sin(angle*2+p*5)*motion,pz);
          const spark=duo&&i%2===0;
          const scale=(spark?.85:.25)*(.72+.50*power);
          part.scale.set(scale*(spark?1.4:1),scale*(spark?.52:1),1);
          part.rotation.z=spark?Math.atan2(Math.sin(angle)*.35,Math.cos(angle)):angle;
          part.material.opacity=(.72+.24*power)*fade;
        });
      }
    }
    draw(match,dt=0){
      this.readAtlas();for(const v of this.views.values())v.used=false;
      for(const f of match.fruit||[])if(!f.taken)this.drawFruit(f,match.time||0);
      for(const s of match.shots||[])this.drawShot(s);
      for(const e of match.enemies||[])this.tell(e,match);
      for(const [key,v]of this.views)if(!v.used){this.release(v.group);this.views.delete(key);}
      for(let i=this.bursts.length-1;i>=0;i--){
        const b=this.bursts[i];b.t+=Math.max(0,dt);
        if(b.t>=b.life){this.release(b.group);this.bursts.splice(i,1);}else this.animateBurst(b);
      }
    }
    reset(){
      for(const view of this.views.values())this.release(view.group);
      for(const b of this.bursts)this.release(b.group);
      this.views.clear();this.bursts.length=0;
    }
    dispose(){
      this.reset();this.atlas=null;this.root.removeFromParent();this.plane.dispose();
      this.maps.forEach(map=>map.dispose());this.atlasMaps.forEach(map=>map.dispose());
      this.maps.clear();this.atlasMaps.clear();
    }
  }
  YR.EncounterArt=EncounterArt;
})();
