/* Illustrated scenery for the five stages. Static solids and printed details are batched. */
(() => {
  'use strict';

  const T = window.THREE;
  const ink = '#182c3a';
  const cream = '#f7e7bd';
  const orange = '#f16d47';
  const tau = Math.PI * 2;
  const sans = '"Arial Narrow", "Bahnschrift Condensed", Arial, sans-serif';
  const jp = '"Yu Gothic", Meiryo, sans-serif';
  const cube = new T.BoxGeometry(1, 1, 1);
  const cylinder = new T.CylinderGeometry(1, 1, 1, 12);
  const globe = new T.SphereGeometry(1, 12, 8);
  const up = new T.Vector3(0, 1, 0);

  function seeded(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function canvas(width, height) {
    const surface = document.createElement('canvas');
    surface.width = width;
    surface.height = height;
    return surface;
  }

  function texture(surface) {
    const map = new T.CanvasTexture(surface);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }

  function polygon(ctx, color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) {
      if (i) ctx.lineTo(points[i], points[i + 1]);
      else ctx.moveTo(points[i], points[i + 1]);
    }
    ctx.closePath();
    ctx.fill();
  }

  function rect(ctx, color, x, y, width, height) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  }

  function line(ctx, color, width, x1, y1, x2, y2) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function oval(ctx, color, x, y, rx, ry) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, tau);
    ctx.fill();
  }

  function lettering(ctx, label, x, y, size, color, align = 'left', font = sans, weight = 800) {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillText(label, x, y);
  }

  // A single draw call for solid architecture and props, another for the sign atlas.
  class ScenicSet {
    constructor(index, length) {
      this.group = new T.Group();
      this.group.name = `Stage scenery ${index + 1}`;
      this.length = length;
      this.index = index;
      this.vertices = [];
      this.colors = [];
      this.printVertices = [];
      this.uvs = [];
      this.hues = new Map();
      this.labels = new Map();
      this.atlas = canvas(2048, 2048);
      this.ctx = this.atlas.getContext('2d');
      this.packing = {x: 2, y: 2, height: 0};
      this.maps = new Set();
      this.bulbs = [];
      this.paint = new T.Object3D();
      this.point = new T.Vector3();
      this.normal = new T.Vector3();
      this.normals = new T.Matrix3();
      this.motions = [];
    }

    geometry(shape, tint) {
      let color = this.hues.get(tint);
      if (!color) this.hues.set(tint, color = new T.Color(tint));
      const pos = shape.attributes.position;
      const nor = shape.attributes.normal;
      const indices = shape.index;
      this.paint.updateMatrix();
      this.normals.getNormalMatrix(this.paint.matrix);
      for (let j = 0, count = indices ? indices.count : pos.count; j < count; j++) {
        const i = indices ? indices.getX(j) : j;
        this.point.fromBufferAttribute(pos, i).applyMatrix4(this.paint.matrix);
        this.normal.fromBufferAttribute(nor, i).applyNormalMatrix(this.normals);
        const {x, y, z} = this.normal;
        const light = 0.54 + 0.49 * Math.max(0, 0.8 * y - 0.35 * x + 0.67 * z);
        this.vertices.push(this.point.x, this.point.y, this.point.z);
        this.colors.push(color.r * light, color.g * light, color.b * light);
      }
    }

    solid(shape, x, y, z, w, h, d, tint, rx = 0, ry = 0, rz = 0) {
      this.paint.position.set(x, y, z);
      this.paint.rotation.set(rx, ry, rz);
      this.paint.scale.set(w, h, d);
      this.geometry(shape, tint);
    }

    box(x, y, z, w, h, d, tint, rx = 0, ry = 0, rz = 0) {
      this.solid(cube, x, y, z, w, h, d, tint, rx, ry, rz);
    }

    sphere(x, y, z, rx, ry, rz, tint) {
      this.solid(globe, x, y, z, rx, ry, rz, tint);
    }

    tube(x, y, z, radius, height, tint, rx = 0, rz = 0) {
      this.solid(cylinder, x, y, z, radius, height, radius, tint, rx, 0, rz);
    }

    beam(ax, ay, az, bx, by, bz, radius, tint, round = false) {
      this.point.set(bx - ax, by - ay, bz - az);
      const distance = this.point.length();
      if (distance < 0.001) return;
      this.paint.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
      this.paint.quaternion.setFromUnitVectors(up, this.point.normalize());
      this.paint.scale.set(round ? radius : 2 * radius, distance, round ? radius : 2 * radius);
      this.geometry(round ? cylinder : cube, tint);
    }

    tile(key, width, height, draw) {
      if (this.labels.has(key)) return this.labels.get(key);
      const zone = this.packing;
      if (zone.x + width + 2 >= this.atlas.width) {
        zone.x = 2;
        zone.y += zone.height + 4;
        zone.height = 0;
      }
      if (zone.y + height >= this.atlas.height) throw new Error(`Scenery print atlas is full (${key})`);
      const {x, y} = zone;
      this.ctx.save();
      this.ctx.translate(x, y);
      this.ctx.beginPath();
      this.ctx.rect(0, 0, width, height);
      this.ctx.clip();
      draw(this.ctx, width, height);
      this.ctx.restore();
      const tile = [(x + 0.5) / 2048, 1 - (y + height - 0.5) / 2048,
        (x + width - 0.5) / 2048, 1 - (y + 0.5) / 2048];
      this.labels.set(key, tile);
      zone.x += width + 4;
      zone.height = Math.max(zone.height, height);
      return tile;
    }

    print(tile, x, y, z, w, h) {
      const [u0, v0, u1, v1] = tile;
      const l = x - w / 2, r = x + w / 2, b = y - h / 2, t = y + h / 2;
      this.printVertices.push(l,b,z, r,b,z, r,t,z, l,b,z, r,t,z, l,t,z);
      this.uvs.push(u0,v0, u1,v0, u1,v1, u0,v0, u1,v1, u0,v1);
    }

    sign(key, title, sub, base, light = cream, accent = orange) {
      return this.tile(key, 512, 116, (c, w, h) => {
        rect(c, base, 0, 0, w, h);
        rect(c, accent, 0, 0, 12, h);
        rect(c, accent, 24, h - 11, w - 48, 2);
        const labelSize = Math.min(52, 660 / Math.max(12, title.length));
        lettering(c, title, 29, sub ? 47 : h / 2, labelSize, light);
        if (sub) lettering(c, sub, 32, 84, 17, light, 'left', 'monospace', 600);
      });
    }

    floor(surface, z, width, depth, tileWidth, tileDepth, elevation = 0) {
      const map = texture(surface);
      this.maps.add(map);
      map.wrapS = map.wrapT = T.RepeatWrapping;
      // A tall screen sees more foreground. Add whole tiles to preserve the pattern on the fighting lane.
      const foreground = 12 * tileDepth;
      const fullDepth = depth + foreground;
      map.repeat.set(width / tileWidth, fullDepth / tileDepth);
      const mat = new T.MeshBasicMaterial({map});
      const mesh = new T.Mesh(new T.PlaneGeometry(width, fullDepth), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(this.length / 2, elevation, z + foreground / 2);
      this.group.add(mesh);
    }

    finish() {
      const solids = new T.BufferGeometry();
      solids.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3));
      solids.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
      const set = new T.Mesh(solids, new T.MeshBasicMaterial({vertexColors: true}));
      set.name = 'Painted architecture';
      this.group.add(set);
      const printed = new T.BufferGeometry();
      printed.setAttribute('position', new T.Float32BufferAttribute(this.printVertices, 3));
      printed.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2));
      const map = texture(this.atlas);
      this.maps.add(map);
      const signage = new T.Mesh(printed, new T.MeshBasicMaterial({map, alphaTest: 0.34}));
      signage.name = 'Painted details and signs';
      this.group.add(signage);
      this.vertices = this.colors = this.printVertices = this.uvs = null;
    }

    dispose() {
      const geometries=new Set(), materials=new Set();
      this.group.traverse(object => {
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) materials.add(object.material);
      });
      geometries.forEach(geometry=>geometry.dispose());
      materials.forEach(material=>material.dispose());
      this.maps.forEach(map => map.dispose());
      this.maps.clear();
      this.motions.length = 0;
      this.group.clear();
    }
  }

  function highland(c, r, w, h, base, amplitude, color, peaks = 21) {
    const points = [0, h, 0, base];
    for (let i = 0; i <= peaks; i++) {
      points.push(w * i / peaks, base - (0.16 + r() * 0.84) * amplitude);
    }
    points.push(w, base, w, h);
    polygon(c, color, points);
  }

  function fir(c, x, base, height, color) {
    const w = height * 0.19;
    polygon(c, color, [x, base-height, x+w*.58, base-height*.58, x+w*.32, base-height*.6,
      x+w*.86, base-height*.29, x+w*.52, base-height*.35, x+w, base-height*.07,
      x+height*.035,base-height*.08, x+height*.035,base, x-height*.035,base,
      x-height*.035,base-height*.08, x-w,base-height*.07, x-w*.5,base-height*.35,
      x-w*.86,base-height*.29, x-w*.34,base-height*.6, x-w*.57,base-height*.58]);
  }

  const skyColors = [
    ['#777c9c','#e4a090','#f6c687','#606e87','#424f65'],
    ['#4c91a4','#b7d1c7','#f2ce9e','#788e98','#657f86'],
    ['#243957','#666991','#f4a587','#807589','#69677f'],
    ['#578b9c','#a8bebb','#ebcba2','#799599','#536e77'],
    ['#4a6386','#c18991','#f3bc8c','#738294','#4d6d7c']
  ];

  function panorama(s) {
    const kind = s.index;
    const surface = canvas(2048, 576), c = surface.getContext('2d');
    const w = surface.width, h = surface.height, colors = skyColors[kind], r = seeded(942 + kind);
    const gradient = c.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, colors[0]);
    gradient.addColorStop(.5, colors[1]);
    gradient.addColorStop(.78, colors[2]);
    gradient.addColorStop(1, colors[3]);
    rect(c, gradient, 0, 0, w, h);
    if (kind === 2) {
      for (let i = 0; i < 105; i++) {
        const x = r() * w, y = r() * 225;
        oval(c, `rgba(255,239,207,${(1-y/260)*(.25+r()*.48)})`, x, y, r()*1.15+.3, 1);
      }
    }
    const sunX = [1490, 1190, 1310, 520, 790][kind];
    const sunY = [275, 250, 266, 214, 268][kind];
    const radius = kind === 2 ? 15 : 34;
    const glow = c.createRadialGradient(sunX,sunY,0,sunX,sunY,100);
    glow.addColorStop(0,'rgba(255,231,166,.65)');
    glow.addColorStop(1,'rgba(255,221,162,0)');
    rect(c,glow,sunX-100,sunY-100,200,200);
    oval(c, '#ffe4b2', sunX, sunY, radius, radius);
    for (let i = 0; i < 48; i++) {
      const x = r()*w, y = 68+r()*220, width = 18+r()*170;
      polygon(c, 'rgba(255,229,199,.24)', [x,y, x+width*.25,y-4, x+width*.44,y-4, x+width*.60,y-8, x+width*.68,y-5, x+width,y-2, x+width*.8,y+1, x+width*.19,y+2]);
    }
    if (kind === 0 || kind === 1) {
      highland(c,r,w,h,376,95,colors[3],31);
      c.save();c.translate(kind===0?450:310,16);
      polygon(c, '#8f91a1', [270,366, 371,314, 440,305, 493,270, 558,228, 580,256, 608,264, 661,312, 780,366]);
      polygon(c, '#e8c2ab', [437,309, 492,269, 558,228, 577,254, 591,260, 573,259, 548,246, 537,264, 518,268, 505,285, 487,284]);
      c.restore();
      highland(c,r,w,h,391,63,colors[4],44);
      if (kind === 0) {
        for (let i = 0; i < 230; i++) fir(c,r()*w,395+r()*35,10+r()*43,'#485866');
        for (let i = 0; i < 120; i++) fir(c,r()*w,415+r()*70,26+r()*72,'#344856');
      } else {
        rect(c,'#82999d',0,373,w,203);
        for (let i=0; i<27; i++) {
          const x=r()*w, y=348+r()*21, width=45+r()*150;
          rect(c,'#789199',x,y,width,380-y);
          rect(c,'#a1aba4',x-4,y,width+8,3);
          for(let j=0;j<width-4;j+=9) rect(c,'#536f7d',x+j,y+6,6,4);
        }
        for (const x of [438,1470]) {
          rect(c,'#677f87',x,312,14,62);
          polygon(c,'#5c7581',[x-9,307,x+24,307,x+20,323,x-5,323]);
          rect(c,'#c0c8b9',x-10,304,34,4);
          line(c,'#536e78',2,x+7,303,x+7,282);
        }
        for(let i=0;i<35;i++) rect(c,'#e9cbab',r()*w,388+r()*100,12+r()*74,1+r()*2);
      }
    } else if (kind === 2) {
      for (let layer=0;layer<4;layer++) {
        const base=341+layer*36, cloud=['#e6b6aa','#cda6a8','#a18b9c','#74849a'][layer];
        rect(c,cloud,0,base,w,h-base);
        for (let j=-60;j<w+60;) {
          const size=18+r()*56;
          oval(c,cloud,j,base+2,size,size*(.15+r()*.38));
          j+=size*.64;
        }
      }
      for (let i=0;i<135;i++) rect(c,'rgba(248,211,187,.32)',r()*w,336+r()*190,9+r()*75,1+r()*2);
    } else {
      if (kind === 3) highland(c,r,w,h,358,51,colors[3],31);
      for (let layer = 0; layer < 2; layer++) {
        const baseline = 375+layer*14;
        for(let x=-6; x<w;) {
          const width=10+r()*47, height=14+r()*(layer ? 54 : 78);
          const y=baseline-height, shade=layer?colors[4]:colors[3];
          rect(c,shade,x,y,width,height);
          if (r()>.49) rect(c,shade,x+2,y-4,width*.56,4);
          for(let row=y+7;row<baseline-5;row+=9) for(let dx=4;dx<width-3;dx+=7) {
            if (r()>.63) rect(c,layer?'#b2ada1':'#a2a4a3',x+dx,row,3,3);
          }
          x+=width+2+r()*10;
        }
      }
      if (kind === 4) {
        const tower=876;
        polygon(c,'#546a7c',[tower-26,380,tower-19,244,tower-12,240,tower-12,225,tower+10,222,tower+11,240,tower+18,244,tower+26,380]);
        for(let j=251;j<375;j+=5) line(c,'#9ba6a4',1,tower-14,j,tower+16,j-2);
        rect(c,'#7a8e99',0,386,w,h-386);
        const water = c.createLinearGradient(0,386,0,h);
        water.addColorStop(0,'#c3a09b');water.addColorStop(.35,'#7e8c98');water.addColorStop(1,'#526e82');
        rect(c,water,0,389,w,h-389);
        for(let i=0;i<400;i++) rect(c, i%5?'rgba(225,170,145,.38)':'rgba(255,223,161,.65)',r()*w,389+r()*166,3+r()*58,.7+r()*2);
      } else {
        rect(c,'#668389',0,389,w,h-389);
        for(let x=30;x<w;x+=115) {
          line(c,'#47636b',3,x,319,x,410);
          line(c,'#47636b',3,x-10,326,x+12,326);
          c.beginPath(); c.moveTo(x,328); c.quadraticCurveTo(x+58,338,x+115,328); c.strokeStyle='#57727b'; c.lineWidth=1.3; c.stroke();
        }
      }
    }
    const map = texture(surface);
    s.maps.add(map);
    const mesh = new T.Mesh(new T.PlaneGeometry(65,18.3),new T.MeshBasicMaterial({map,fog:false}));
    mesh.name = 'Painted horizon';
    mesh.position.set(Math.min(5,s.length*.06),[1.80,2.55,2.85,2.65,2.75][kind],-15.5);
    s.group.add(mesh);
    s.motions.push((time,x) => { mesh.position.x=x+Math.max(-5,Math.min(5,(s.length*.5-x)*.12)); });
    if (kind === 2) {
      map.wrapS=T.RepeatWrapping;
      s.motions.push(time=>{map.offset.x=(time*.0065)%1;});
    }
  }

  function paving(kind) {
    const surf=canvas(512,256), c=surf.getContext('2d'), r=seeded(683+kind);
    const base=['#546070','#9ba9a5','#394f65','#899694','#8eac93'][kind];
    rect(c,base,0,0,512,256);
    const total=kind===2 || kind===4?650:1250;
    for(let i=0;i<total;i++) {
      rect(c,i%3?'rgba(243,224,189,.15)':'rgba(23,41,53,.21)',r()*512,r()*256,1+r()*2.5,1);
    }
    if(kind===0) {
      for(let i=0;i<14;i++) {
        const x=r()*512,y=r()*256;
        line(c,'#4c5866',1.1,x,y,x+10,y+2); line(c,'#4c5866',1.1,x+10,y+2,x+21,y-4);
      }
      for(let i=0;i<6;i++) {
        const x=r()*450,y=r()*240;
        polygon(c,'rgba(149,166,172,.17)',[x,y,x+22,y-2,x+50,y,x+45,y+2,x+12,y+3]);
      }
    } else if(kind===1 || kind===3) {
      for(let x=0;x<512;x+=128) {
        rect(c,'rgba(37,63,70,.28)',x,0,2,256);
        rect(c,'rgba(235,228,203,.29)',x+2,0,1,256);
      }
      for(let y=0;y<256;y+=128) {
        rect(c,'rgba(37,63,70,.23)',0,y,512,2);
        rect(c,'rgba(240,233,212,.31)',0,y+2,512,1);
      }
    } else if(kind===2) {
      for(let x=0;x<512;x+=16) for(let y=0;y<256;y+=16) {
        line(c,x%32?'#435c70':'#4e6573',1,x,y,x+3,y+3);
        line(c,'#2b4056',1,x+4,y+2,x+6,y);
      }
    } else {
      for(let i=0;i<512;i+=3) {
        for(let j=0;j<2;j++) {
          const y=j*128, vertical=Math.floor(i/256)===j;
          if(vertical) rect(c,'rgba(40,76,66,.12)',i,y,1,128);
          else if(i%2===0) rect(c,'rgba(49,82,73,.16)',Math.floor(i/256)*256,y+Math.floor(i%256/2),256,1);
        }
      }
      rect(c,'#637f70',0,0,512,3);rect(c,'#637f70',0,128,512,3);
      rect(c,'#647c6e',0,0,3,256);rect(c,'#647c6e',256,0,3,256);
    }
    return surf;
  }

  function floorLight(s) {
    const surface=canvas(1024,512),c=surface.getContext('2d'),r=seeded(433+s.index);
    const edge=c.createLinearGradient(0,0,0,512);
    edge.addColorStop(0,'rgba(23,41,49,.30)');edge.addColorStop(.24,'rgba(28,42,51,.02)');
    edge.addColorStop(.62,'rgba(28,42,51,0)');edge.addColorStop(1,'rgba(29,41,54,.22)');
    rect(c,edge,0,0,1024,512);
    if(s.index===0){
      for(let j=0;j<4;j++){
        const x=109+j*255, y=106+r()*110;
        for(let k=0;k<62;k++){
          const dy=(r()-.5)*125,spread=(1-Math.min(1,Math.abs(dy/62)))*86+7;
          const px=x+(r()-.5)*spread*2+dy*.44;
          const shade=j%2===0?'rgba(231,170,129,.30)':'rgba(132,172,179,.33)';
          rect(c,shade,px,y+dy,3+r()*23,.9+r()*2.1);
        }
      }
      for(let i=0;i<15;i++){
        const x=r()*1024,y=80+r()*336,w=14+r()*60;
        polygon(c,'rgba(36,55,72,.34)',[x,y,x+w*.4,y-3,x+w,y,x+w*.75,y+2,x+w*.3,y+3]);
        line(c,'rgba(171,181,176,.44)',1.2,x+3,y+2,x+w*.70,y+2);
      }
    }else if(s.index===1 || s.index===3){
      const light=s.index===1?'rgba(243,220,170,.24)':'rgba(236,210,164,.18)';
      const shadow=s.index===1?'rgba(56,93,103,.26)':'rgba(54,79,89,.24)';
      for(let x=-512;x<1200;x+=256){
        polygon(c,light,[x,36,x+163,36,x+412,420,x+272,408]);
        polygon(c,shadow,[x+172,35,x+182,36,x+445,427,x+425,421]);
        polygon(c,'rgba(105,147,145,.12)',[x+187,38,x+222,39,x+479,431,x+446,426]);
      }
      if(s.index===3){
        c.save();c.translate(590,367);c.scale(1,.77);
        lettering(c,'2   →',0,0,36,'rgba(230,212,170,.69)','center','monospace');
        c.restore();
      }
    } else if(s.index===2){
      for(let x=-110;x<1024;x+=256){
        const light=c.createLinearGradient(x,47,x+117,265);
        light.addColorStop(0,'rgba(247,196,148,.27)');light.addColorStop(1,'rgba(206,171,152,0)');
        polygon(c,light,[x,26,x+101,26,x+250,276,x+122,262]);
      }
    } else {
      for(let x=-102;x<1024;x+=256){
        const light=c.createRadialGradient(x+113,111,2,x+113,111,155);
        light.addColorStop(0,'rgba(255,209,142,.22)');light.addColorStop(1,'rgba(255,210,138,0)');
        rect(c,light,x-42,0,310,266);
        polygon(c,'rgba(58,80,71,.13)',[x,55,x+10,55,x+91,203,x+75,201]);
      }
    }
    const map=texture(surface);s.maps.add(map);map.wrapS=T.RepeatWrapping;
    map.repeat.x=(s.length+32)/12;
    const paint=new T.Mesh(new T.PlaneGeometry(s.length+32,6.4),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
    paint.rotation.x=-Math.PI/2;paint.position.set(s.length/2,.005,.52);s.group.add(paint);
  }

  function atmosphere(s) {
    if(s.bulbs.length){
      const img=canvas(64,64),c=img.getContext('2d');
      const halo=c.createRadialGradient(32,32,1,32,32,32);
      halo.addColorStop(0,'rgba(255,236,166,.96)');halo.addColorStop(.2,'rgba(255,195,123,.72)');
      halo.addColorStop(.55,'rgba(255,163,100,.23)');halo.addColorStop(1,'rgba(255,155,95,0)');
      rect(c,halo,0,0,64,64);
      const map=texture(img);s.maps.add(map);
      const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(s.bulbs,3));
      const sizes=[.62,.56,.39,.60,1.62];
      const mat=new T.PointsMaterial({map,size:sizes[s.index],transparent:true,opacity:.57,depthWrite:false,blending:T.AdditiveBlending});
      s.group.add(new T.Points(geom,mat));
      s.motions.push(time=>{mat.opacity=.55+Math.sin(time*2.1)*.045;});
    }
    if(s.index!==0 && s.index!==4)return;
    const random=seeded(241+s.index), leaves=Array.from({length:36},()=>({
      x:-4+random()*(s.length+8),y:random()*3.0,z:-4.4+random()*1.65,
      drift:random()*tau,speed:.14+random()*.20
    }));
    const img=canvas(32,32),c=img.getContext('2d');
    polygon(c,s.index===0?'#e2aa76':'#f4b49d',[5,23,9,14,20,8,27,7,22,16,13,23]);
    line(c,'#bd857c',1,6,24,22,12);
    const map=texture(img);s.maps.add(map);
    const geom=new T.BufferGeometry();const points=new T.BufferAttribute(new Float32Array(leaves.length*3),3);
    geom.setAttribute('position',points);
    const particles=new T.Points(geom,new T.PointsMaterial({map,size:.22,alphaTest:.17,transparent:true,depthWrite:false}));
    particles.frustumCulled=false;s.group.add(particles);
    s.motions.push(time=>{
      leaves.forEach((leaf,i)=>{
        const drop=((leaf.y-time*leaf.speed)%3+3)%3;
        points.setXYZ(i,leaf.x+.33*Math.sin(time*.68+leaf.drift)+(.8-drop)*.18,.33+drop,leaf.z);
      });
      points.needsUpdate=true;
    });
  }

  function luggage(s,x,z,color) {
    s.box(x,.31,z,.41,.52,.27,color);
    for(const v of [-.125,0,.125]) s.box(x+v,.3,z+.143,.014,.42,.013,'#536575');
    s.beam(x-.09,.55,z,x-.09,.72,z,.015,ink);
    s.beam(x+.09,.55,z,x+.09,.72,z,.015,ink);
    s.box(x,.72,z,.2,.027,.038,ink);
    for(const dx of [-.15,.15]) s.box(x+dx,.045,z,.065,.09,.13,ink);
  }

  function seat(s,x,z,upholstery) {
    s.box(x,.44,z,.65,.115,.55,upholstery);
    s.box(x,.7,z-.25,.66,.55,.10,upholstery,-.12);
    for(const dx of [-.27,.27]) {
      s.beam(x+dx,.10,z+.19,x+dx,.48,z-.16,.028,'#516371');
      s.box(x+dx,.08,z,.075,.065,.48,'#75838a');
    }
  }

  function facade(s,style) {
    const palettes=[['#8c5351','#614147','#dcc298','#315e66'],['#58716d','#3c5a5c','#e7cca1','#274f5a'],['#a06a51','#6c4b47','#edbf83','#38545c'],['#597080','#3d5667','#c9b898','#345364']];
    const [wall,shade,stone,glass]=palettes[style];
    return s.tile(`store${style}`,640,344,(c,w,h)=>{
      const r=seeded(31+style);
      const low=style===1||style===2;
      rect(c,wall,0,0,w,h);
      for(let y=7;y<h;y+=12) for(let x=-22+(y%24?0:21);x<w;x+=42){
        rect(c,'rgba(46,47,52,.18)',x,y,40,1);
        rect(c,'rgba(52,45,51,.17)',x,y+1,1,11);
        if(r()>.43) rect(c,'rgba(255,211,161,.10)',x+2,y+2,32,1);
      }
      rect(c,shade,0,3,w,11);rect(c,stone,0,17,w,7);rect(c,shade,0,25,w,4);
      c.save();if(low){c.translate(0,10);c.scale(1,.45);}
      for(let i=0;i<5;i++) {
        const x=24+i*124;
        rect(c,shade,x-4,39,98,80);rect(c,stone,x-1,39,94,70);
        rect(c,glass,x+4,44,83,61);
        polygon(c,'rgba(223,190,156,.26)',[x+4,44,x+68,44,x+27,105,x+4,105]);
        for(let j=0;j<3;j++) rect(c,'rgba(239,216,178,.46)',x+12+j%2*12,51+j*8,35+r()*22,2);
        rect(c,shade,x+42,43,4,64);rect(c,stone,x-5,109,101,6);
      }
      c.restore();c.save();if(low){c.translate(0,-140);c.scale(1,1.44);}
      rect(c,shade,0,177,w,151);rect(c,stone,9,187,w-18,132);
      for(let i=0;i<5;i++){
        const x=14+i*124, y=194, ww=113, hh=119;
        const grad=c.createLinearGradient(0,y,0,y+hh);
        grad.addColorStop(0,glass);grad.addColorStop(.76,i===2?'#ab7965':(style%2?'#997f68':'#c19a72'));grad.addColorStop(1,'#4b5256');
        rect(c,grad,x,y,ww,hh);
        polygon(c,'rgba(179,210,208,.23)',[x+12,y,x+44,y,x+18,y+56,x,y+72,x,y+45]);
        polygon(c,'rgba(203,223,211,.12)',[x+67,y,x+80,y,x+29,y+92,x+19,y+97]);
        if(i===2){
          rect(c,shade,x+7,y+7,4,hh-10);rect(c,shade,x+ww-10,y+7,4,hh-10);
          rect(c,'#ddc69b',x+ww-17,y+54,3,16);
          rect(c,'#efce97',x+40,y+33,29,16);lettering(c,'OPEN',x+54,y+41,9,ink,'center');
        }else{
          for(let a=0;a<6;a++) {
            const sh=7+r()*25, xx=x+4+a*18;
            rect(c,['#44616a','#9b624e','#e1bc84','#586d67'][a%4],xx,y+92-sh,10,sh);
          }
          rect(c,'#414c53',x+1,y+92,ww-2,4);
          rect(c,'#d1af7f',x,y+95,ww,2);
          if(style===0){
            const px=x+26,py=y+13;
            rect(c,'#e9bd87',px-2,py-2,52,72);rect(c,i%2?'#4a6973':'#9c564f',px,py,48,68);
            oval(c,i%2?'#abc3b4':'#e7a270',px+28,py+21,13,13);
            polygon(c,'#3e5963',[px,py+57,px+17,py+31,px+29,py+45,px+36,py+38,px+48,py+55]);
            rect(c,'#edd5a8',px+6,py+59,36,2);rect(c,'#dfbd92',px+12,py+64,24,1);
          } else if(style===3){
            oval(c,'#33444e',x+48,y+42,22,22);oval(c,'#d99c72',x+48,y+42,7,7);oval(c,glass,x+48,y+42,1.5,1.5);
          }
        }
      }
      c.restore();
      rect(c,shade,0,321,w,23);rect(c,stone,0,320,w,4);
      const titles=['CASCADE  •  CINEMA','CEDAR & CUP','RIVER DINER','SOUND RECORDS'];
      const sub=['D O U B L E    F E A T U R E','C O F F E E    R O A S T E R S','P I E    •    C O F F E E','V I N Y L    &    T A P E'];
      const bg=style===0?'#efd7a6':(style===2?'#8c4845':glass);
      c.save();if(low)c.translate(0,-59);
      rect(c,shade,1,124,w-2,54);rect(c,bg,5,123,w-10,50);
      lettering(c,titles[style],320,143,31,style===0?'#884744':cream,'center',style===1?'Georgia':sans);
      lettering(c,sub[style],320,163,9,style===0?ink:cream,'center','monospace');
      c.restore();
    });
  }

  function car(s,x,z) {
    s.box(x,.34,z,2.32,.42,.81,'#537f7d');
    s.box(x-.10,.63,z,1.33,.42,.72,'#4c6e75');
    s.box(x-.10,.86,z,1.37,.08,.75,'#b3bc98');
    for(const dx of [-.41,.19]) s.box(x+dx,.66,z+.365,.50,.26,.015,'#92a7a5');
    s.box(x,.47,z+.413,2.22,.044,.026,'#ccc4a4');
    for(const dx of [-.74,.71]) {
      s.tube(x+dx,.22,z+.377,.215,.13,ink,Math.PI/2);
      s.tube(x+dx,.22,z+.45,.104,.025,'#a8ada3',Math.PI/2);
    }
    s.box(x+1.14,.38,z+.39,.12,.12,.05,'#ffe0a4');
    s.box(x-1.12,.40,z+.40,.09,.15,.048,'#dd6853');
  }

  function monroe(s) {
    const width=s.length+32, middle=s.length/2, r=seeded(81);
    s.floor(paving(0),.05,width,11.8,6,3);
    s.box(middle,.10,-3.28,width,.20,2.75,'#9a9992');
    s.box(middle,.13,-1.91,width,.20,.12,'#c8b89f');
    s.box(middle,.03,-1.75,width,.026,.036,'#e9be75');
    for(let x=-12;x<s.length+14;x+=3.3) s.box(x,.015,2.48,1.85,.016,.055,'#d9b67c');
    for(let x=-9;x<s.length+12;x+=14){
      for(let z=-1.45;z<2.9;z+=.54) s.box(x,.017,z,1.2,.02,.26,'#b7bbad');
    }
    const facades=[0,1,2,3].map(k=>facade(s,k));
    const blade=s.tile('blade',100,330,c=>{
      rect(c,'#a64847',0,0,100,330);rect(c,'#f2c28c',8,3,4,324);rect(c,'#edbe7f',88,3,4,324);
      'REX'.split('').forEach((ch,i)=>lettering(c,ch,50,63+i*102,78,'#fae5b8','center'));
    });
    const grove=s.tile('cedars',256,330,(c)=>{
      fir(c,55,330,206,'#445d63');fir(c,128,330,311,'#344f55');fir(c,200,333,195,'#4e6467');
      fir(c,75,332,234,'#3c565b');fir(c,171,333,265,'#3c565a');
    });
    for(let k=-2;k<Math.ceil(s.length/7.8)+2;k++){
      const x=k*7.8, style=((k%4)+4)%4, height=[3.16,2.63,2.83,3.43][style];
      const startSolid=s.vertices.length,startPrint=s.printVertices.length;
      s.box(x,height/2+.20,-5.26,7.67,height,1.9,['#916157','#597670','#a5755c','#5d7480'][style]);
      s.print(facades[style],x,height/2+.20,-4.298,7.64,height);
      s.box(x,height+.20,-5.19,7.84,.15,2.14,'#565a61');
      s.box(x,height+.28,-4.22,7.82,.065,.28,'#d1b59c');
      for(const dx of [-3.78,3.78]) s.box(x+dx,height/2+.2,-4.25,.10,height,.19,'#b69b87');
      const canopy=style===0?'#ecd1a4':['','#516c66','#a3534e','#4a6471'][style];
      const y=height*((style===1 || style===2) ? .665 : .495)+.25;
      s.box(x,y,-4.01,7.65,.10,.63,canopy,.06);
      s.box(x,y-.075,-3.68,7.58,.12,.065,style===0?'#9c504b':canopy);
      for(let j=0;j<12;j++) {
        if(style===0) s.sphere(x-3.44+j*.625,y-.08,-3.635,.028,.032,.018,'#ffe0a2');
        else if(j%2===0) s.box(x-3.47+j*.63,y-.08,-3.64,.46,.10,.025,'#b9ab86');
      }
      if(style===0){
        s.box(x-3.15,height-.52,-3.93,.65,1.60,.37,'#774746');
        s.print(blade,x-3.15,height-.515,-3.73,.59,1.53);
        s.box(x-3.15,height+.31,-3.92,.79,.105,.42,'#dfb183');
      }
      const hv=x+(r()-.5)*3;
      s.box(hv,height+.55,-5.33,1.19,.52,.74,'#727b78');
      s.box(hv,height+.83,-5.32,1.32,.07,.82,'#9a9f8d');
      for(let a=0;a<6;a++) s.box(hv-.42+a*.17,height+.55,-4.95,.045,.29,.02,'#536465');
      const frontage=[.78,.69,.86,.89][style];
      for(let a=startSolid;a<s.vertices.length;a+=3)s.vertices[a]=x+(s.vertices[a]-x)*frontage;
      for(let a=startPrint;a<s.printVertices.length;a+=3)s.printVertices[a]=x+(s.printVertices[a]-x)*frontage;
      s.print(grove,x+3.95,1.31,-8.0,2.46,2.92);
      s.box(x+3.92,.32,-3.60,.75,.26,.39,'#805d50');
      s.sphere(x+3.92,.59,-3.60,.34,.23,.15,'#596f62');
      if(style===0){
        for(let j=0;j<12;j++)s.bulbs.push(x+(-3.44+j*.625)*frontage,y-.076,-3.606);
      }
      if(style===1){
        const first=s.vertices.length;
        car(s,x-.74,-2.88);
        for(let a=first+1;a<s.vertices.length;a+=3)s.vertices[a]+=.19;
      }
      if(style===3) {
        s.box(x+.3,.63,-3.10,.47,.80,.42,'#b36c58');
        s.box(x+.3,1.06,-3.10,.51,.105,.45,'#dec193');
        s.box(x+.3,.81,-2.881,.28,.055,.035,ink);
      }
    }
    for(let x=-7;x<s.length+13;x+=12.5){
      s.tube(x,2.45,-3.42,.066,4.5,'#40545b');
      s.tube(x,.40,-3.42,.121,.52,'#394954');
      s.beam(x,4.47,-3.42,x+.49,4.68,-3.30,.043,'#5b6767');
      s.box(x+.55,4.62,-3.28,.40,.08,.28,'#394c55');
      s.box(x+.55,4.565,-3.28,.34,.034,.22,'#ffe5ab');
      for(const dy of [0,.10]) {
        const start=4.72+dy;
        for(let a=0;a<6;a++){
          const u=a/6, v=(a+1)/6;
          s.beam(x+12.5*u,start-.49*Math.sin(Math.PI*u),-4.0,x+12.5*v,start-.49*Math.sin(Math.PI*v),-4.0,.012,'#505463',true);
        }
      }
    }
    const sign=s.sign('welcome','MONROE','WASHINGTON   /   CASCADE FOOTHILLS','#346066','#f4d9a2','#eeaa70');
    for(const x of [4.23,s.length-3]){
      s.box(x,1.03,-3.37,.088,1.66,.09,'#566768');
      s.print(sign,x,1.84,-3.29,2.04,.46);
    }
  }

  function aircraft(s,x,z,scale=1) {
    const py=1.13, hull='#d8d9c9', accent='#627e8a';
    function box(dx,dy,dz,w,h,d,tint,rx=0,ry=0,rz=0) {
      s.box(x+dx*scale,(py+dy)*scale,z+dz*scale,w*scale,h*scale,d*scale,tint,rx,ry,rz);
    }
    function sphere(dx,dy,dz,w,h,d,tint) {
      s.sphere(x+dx*scale,(py+dy)*scale,z+dz*scale,w*scale,h*scale,d*scale,tint);
    }
    sphere(0,0,0,3.72,.45,.51,hull);
    sphere(1.73,.12,.03,1.47,.32,.47,hull);
    box(-2.53,.61,0,.59,1.29,.15,'#5c818c',0,0,.34);
    box(-2.56,.82,.085,.28,.35,.035,'#e7b784',0,0,.35);
    box(-2.62,.15,0,1.13,.07,1.48,accent,0,-.19);
    box(-.28,-.19,0,1.50,.095,3.04,'#aabbba',0,-.32);
    for(const dz of [-1.03,1.03]){
      sphere(.44,-.29,dz,.67,.20,.22,'#a6bbb9');
      sphere(.83,-.29,dz,.25,.13,.15,'#586f7c');
    }
    for(let i=0;i<12;i++) {
      const dx=-2.36+i*.38;
      sphere(dx,.127,.49*Math.sqrt(1-dx*dx/15),.076,.083,.035,'#566d7b');
    }
    box(2.74,.17,.30,.42,.135,.07,'#536e7b',0,.42,.09);
    for(const dx of [-1.09,2.30]) {
      box(dx,-.64,.15,.08,.47,.08,'#5d717a');
      sphere(dx,-.82,.17,.15,.15,.10,'#394c5c');
    }
  }

  function flightboard(s) {
    return s.tile('departures',576,250,(c,w,h)=>{
      rect(c,'#152d40',0,0,w,h);rect(c,'#efba67',0,0,w,6);
      lettering(c,'INTERNATIONAL DEPARTURES',17,31,25,cream);
      const data=[['18:40','NARITA','BOARDING'],['19:10','SEOUL','ON TIME'],['19:25','VANCOUVER','ON TIME'],['20:05','HONOLULU','ON TIME']];
      for(let i=0;i<data.length;i++){
        const y=65+i*43;
        rect(c,i%2?'#293e4b':'#203745',9,y-13,w-18,37);
        lettering(c,data[i][0],20,y+5,20,'#d1cfb4','left','monospace');
        lettering(c,data[i][1],138,y+5,22,cream,'left','monospace');
        lettering(c,data[i][2],w-18,y+5,16,i?'#8abbaa':'#ffca78','right','monospace');
      }
    });
  }

  function terminal(s) {
    const mid=s.length/2,w=s.length+32;
    s.floor(paving(1),-.05,w,13,6.4,3.2);
    s.box(mid,.05,-4.15,w,.125,.54,'#6e868a');
    s.box(mid,.005,-8.93,w,.1,9.0,'#91a5a6');
    s.box(mid,.071,-8.22,w,.03,.065,'#e3bd86');
    for(let x=-8;x<s.length+10;x+=1.84)s.bulbs.push(x,.15,-7.55);
    for(let x=-6;x<s.length+12;x+=20)aircraft(s,x+4,-8.86,1.16);
    for(let x=-13;x<s.length+12;x+=3.8){
      s.box(x,2.47,-4.34,.10,4.9,.14,'#466774');
      s.box(x+.048,2.47,-4.26,.016,4.88,.025,'#b2c3ba');
      s.box(x+1.90,3.24,-4.33,3.77,.065,.12,'#66848c');
      s.box(x+1.90,1.04,-4.33,3.77,.048,.10,'#789299');
    }
    s.box(mid,4.92,-4.10,w,.19,.56,'#476674');
    s.box(mid,4.77,-3.75,w,.054,.09,'#c9d2c0');
    s.box(mid,5.12,-1.40,w,.22,1.0,'#748b8e');
    s.box(mid,4.995,-.99,w,.03,.065,'#ffe5b3');
    const board=flightboard(s);
    const gate=s.sign('sea-gate','N 12    →','GATE   /   TOKYO–NARITA',ink,cream,'#edaf65');
    const sea=s.sign('airport','SEA  /  SEATTLE–TACOMA','INTERNATIONAL AIRPORT','#27596a','#e9dec1','#e2ac73');
    for(let k=-1;k<Math.ceil(s.length/10)+2;k++){
      const x=k*10+2;
      s.box(x,2.31,-3.88,.22,4.54,.40,'#a3b4af');
      s.box(x,1.25,-3.65,.24,.065,.05,'#d09e6b');
      s.beam(x,3.4,-3.82,x,5.0,-1.40,.076,'#8a9d9c');
      s.beam(x,4.45,-3.82,x,5.0,-2.34,.05,'#b3bfaf');
      s.box(x,2.99,-3.70,.28,.72,.08,'#64818a');
      if(k%2===0){
        s.box(x+1.46,2.71,-3.46,2.90,.70,.11,ink);
        for(const dx of [.39,2.46])s.tube(x+dx,3.76,-3.5,.026,1.48,'#56717b');
        s.print(sea,x+1.46,2.72,-3.39,2.83,.64);
        s.box(x-1.10,1.53,-3.44,1.83,.94,.12,'#324b5b');
        s.print(board,x-1.10,1.54,-3.369,1.75,.85);
        s.box(x-1.1,.56,-3.45,.13,1.03,.15,'#688087');
      }else {
        s.box(x+1.04,3.05,-3.27,2.02,.62,.15,ink);
        s.print(gate,x+1.04,3.06,-3.185,1.95,.56);
        for(const dx of [.24,1.72]) s.beam(x+dx,3.31,-3.27,x+dx,4.89,-3.27,.027,'#69828a');
        s.box(x+1.30,.49,-3.25,1.67,.94,.48,'#c0bba1');
        s.box(x+1.30,.93,-3.25,1.82,.10,.66,'#617982');
        s.box(x+1.30,.49,-2.996,1.45,.18,.016,'#658e91');
        s.box(x+1.39,1.14,-3.24,.41,.28,.06,'#3d5260',-.16);
      }
      for(let seatIndex=0;seatIndex<3;seatIndex++)seat(s,x-3.1-seatIndex*.71,-2.72,k%2?'#527783':'#527f83');
      luggage(s,x-1.43,-2.48,k%2?'#c6765b':'#759b94');
    }
    for(let x=-10;x<s.length+12;x+=3.2){
      s.box(x,.011,2.32,2.72,.014,.085,'#ccaf7e');
      s.box(x,.014,-1.81,2.82,.014,.032,'#d3bd91');
    }
  }

  function cabinPanel(s) {
    return s.tile('cabin',288,498,(c,w,h)=>{
      const grad=c.createLinearGradient(0,0,0,h);
      grad.addColorStop(0,'#8eabb3');grad.addColorStop(.27,'#d1d0bc');grad.addColorStop(.55,'#b8c3b9');grad.addColorStop(1,'#617b88');
      rect(c,grad,0,0,w,h);
      rect(c,'#728a94',0,0,2,h);rect(c,'#d7dac9',3,0,2,h);
      rect(c,'#8aa0a2',0,300,w,3);rect(c,'#c7c9b6',0,304,w,2);
      const x=69,y=94,ww=150,hh=185;
      function rounded(bx,by,bw,bh,r,fill) {
        c.fillStyle=fill;
        c.beginPath();c.moveTo(bx+r,by);c.arcTo(bx+bw,by,bx+bw,by+bh,r);c.arcTo(bx+bw,by+bh,bx,by+bh,r);
        c.arcTo(bx,by+bh,bx,by,r);c.arcTo(bx,by,bx+bw,by,r);c.closePath();c.fill();
      }
      rounded(x-7,y-7,ww+14,hh+14,48,'#e2dabf');
      rounded(x-4,y-5,ww+8,hh+8,45,'#657e8b');
      rounded(x,y-1,ww,hh+1,42,'#99a4a3');
      rounded(x+5,y+4,ww-10,hh-12,37,'#485f75');
      c.save();c.globalCompositeOperation='destination-out';rounded(x+10,y+9,ww-20,hh-24,31,'#000');c.restore();
      rect(c,'#718b95',127,y-7,34,3);
      rect(c,'#c7c7b4',0,337,w,4);
      for(let yy=399;yy<459;yy+=6) rect(c,'rgba(40,68,83,.22)',28,yy,63,2);
    });
  }

  function cabin(s) {
    const w=s.length+32,mid=s.length/2;
    s.floor(paving(2),-.08,w,12.6,4.2,2.1);
    const panel=cabinPanel(s);
    const route=s.sign('air-route','SEA   →   NRT','PACIFIC FLIGHT   /   IN THE AIR','#2e4e61','#e3d9bb','#f1a375');
    const belt=s.sign('seatbelts','FASTEN SEAT BELT','       •   •   •','#564f56','#ffe0a2','#e59a68');
    const galley=s.tile('cabin-screen',324,204,(c,w,h)=>{
      rect(c,'#324a59',0,0,w,h);rect(c,'#668887',9,8,w-18,h-16);
      for(let y=22;y<h-8;y+=26)line(c,'#739b97',1,10,y,w-10,y);
      for(let x=18;x<w-9;x+=33)line(c,'#739b97',1,x,10,x,h-10);
      polygon(c,'#b0bd9e',[10,20,48,12,93,14,83,29,97,32,68,47,86,56,62,65,55,91,40,102,34,120,11,127]);
      polygon(c,'#bbc7a8',[314,35,287,40,280,53,290,60,276,75,284,78,269,91,273,105,262,114,278,128,296,140,315,145]);
      c.beginPath();c.moveTo(57,89);c.bezierCurveTo(108,21,208,22,277,99);c.strokeStyle='#ffe09f';c.lineWidth=4;c.stroke();
      oval(c,'#f3bf84',57,89,5,5);oval(c,'#f3bf84',277,99,5,5);
      lettering(c,'NRT',51,106,11,cream,'center','monospace');lettering(c,'SEA',276,118,11,cream,'center','monospace');
      polygon(c,'#fff0c8',[162,43,172,47,189,46,194,51,176,52,171,58,166,58,167,51,157,51,153,48,165,47]);
      rect(c,'#2d5361',10,159,w-20,33);lettering(c,'PACIFIC FLIGHT',23,176,16,'#ecdfbd');
    });
    s.box(mid,.17,-3.91,w,.34,.27,'#516c7b');
    s.box(mid,3.56,-3.15,w,.34,.76,'#708794',.10);
    s.box(mid,3.39,-2.72,w,.06,.095,'#e8c5a7');
    s.box(mid,3.81,-2.80,w,.18,1.09,'#90a0a7',.08);
    s.box(mid,4.1,-1.46,w,.12,1.52,'#78929e',.15);
    s.box(mid,4.02,-.75,w,.042,.11,'#eac79d');
    for(let x=-12;x<s.length+13;x+=2.25){
      s.print(panel,x,1.86,-3.49,2.253,3.72);
      s.box(x,3.25,-3.00,2.225,.36,.66,'#acb6b3',.16);
      s.box(x,3.08,-2.675,.41,.037,.055,'#465f72');
      s.box(x,3.11,-2.64,.38,.033,.025,'#d4cdbb');
      s.box(x,3.66,-2.63,2.12,.025,.041,'#f8cd9d');
      const cx=x-.29,cz=-2.88;
      for(const sx of [cx-.32,cx+.32]){
        s.box(sx,.30,cz,.42,.32,.46,'#465d71');
        s.box(sx,.47,cz,.58,.14,.55,'#4a697a');
        s.box(sx,.77,cz-.24,.58,.67,.16,'#486779',-.11);
        s.box(sx,1.10,cz-.28,.42,.22,.105,'#e2d3ae',-.11);
        s.box(sx,.61,cz-.13,.34,.036,.02,'#779698');
        for(const dx of [-.26,.26]) s.box(sx+dx,.63,cz+.02,.07,.075,.36,'#a3adab');
      }
      s.box(cx,.12,cz,.80,.10,.38,'#334b61');
    }
    for(let i=0;i<Math.ceil((s.length+16)/12);i++){
      const x=i*12-1.3;
      s.print(i%2?belt:route,x,2.91,-2.625,i%2?1.18:2.12,i%2?.27:.43);
      const sx=x+3.55;
      s.box(sx,1.70,-3.15,1.14,3.38,.31,'#90a3a8');
      s.box(sx,1.59,-2.976,.94,2.73,.055,'#bac2b7');
      s.box(sx,2.13,-2.922,.85,.59,.065,ink);
      s.print(galley,sx,2.14,-2.88,.79,.53);
      s.box(sx,1.11,-2.916,.74,.34,.076,'#708794');
      for(let a=0;a<4;a++)s.box(sx,1.01+a*.065,-2.87,.59,.017,.016,'#566e80');
      s.bulbs.push(sx+.44,2.76,-2.90);
    }
    for(const z of [-1.78,2.23]){
      s.box(mid,.013,z,w,.016,.14,'#526877');
      for(let x=-12; x<s.length+14;x+=.90) s.box(x,.024,z,.44,.015,.032,'#e8c18a');
    }
    // Glimpses of the wing pass across several open windows during the flight.
    for(let x=2;x<s.length+6;x+=25){
      s.box(x,1.50,-7.1,.82,.085,4.0,'#788997',.04,-.74);
      s.box(x-1.35,1.75,-8.4,.23,.47,.15,'#cd8276',.15,0,.43);
    }
  }

  function trainCar(s) {
    return s.tile('express-car',924,266,(c,w,h)=>{
      const grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#c7cec5');grad.addColorStop(.50,'#ecdfc4');grad.addColorStop(1,'#adb7b1');
      rect(c,grad,0,0,w,h);rect(c,'#8e9b98',0,7,w,6);
      rect(c,'#414e5a',0,47,w,94);
      for(const door of [21,797]){
        rect(c,'#b1b9b2',door,22,94,216);rect(c,'#54616c',door+3,30,88,200);
        rect(c,'#bbc3b9',door+6,34,81,193);rect(c,'#3f5362',door+20,54,53,80);
        polygon(c,'#788f95',[door+22,56,door+68,56,door+23,113]);
        rect(c,'#657b83',door+43,34,2,191);
        rect(c,'#d5cebc',door+7,209,79,3);
      }
      for(let x=136;x<775;x+=95){
        rect(c,'#182e3c',x,59,79,70);
        const gloss=c.createLinearGradient(0,63,0,125);gloss.addColorStop(0,'#76939c');gloss.addColorStop(.57,'#4c6b7c');gloss.addColorStop(1,'#8b938b');
        rect(c,gloss,x+3,63,73,62);
        polygon(c,'rgba(190,221,212,.30)',[x+4,64,x+43,64,x+5,107]);
        rect(c,'#9faea8',x+41,76,2,45);rect(c,'#3b5260',x+5,116,62,7);
      }
      rect(c,'#ad433f',0,151,w,16);rect(c,'#d05d4b',0,167,w,6);rect(c,'#707f82',0,222,w,3);
      lettering(c,'NARITA  EXPRESS',166,196,19,'#465d67');
      lettering(c,'成 田 エ ク ス プ レ ス',742,194,15,'#596e72','right',jp);
      for(let x=0;x<w;x+=184)rect(c,'rgba(67,82,87,.2)',x,177,1,39);
    });
  }

  function railNose(s) {
    return s.tile('express-nose',454,246,(c,w,h)=>{
      const shape=[0,231,11,186,69,116,183,40,245,22,w,22,w,237,18,237];
      polygon(c,'#d15648',shape);
      polygon(c,'#a64241',[0,231,28,192,152,176,270,207,w,201,w,237,18,237]);
      polygon(c,'#e7d9bd',[21,182,75,120,186,45,239,31,396,28,394,45,191,65,87,130]);
      polygon(c,'#2d4655',[58,160,90,113,187,52,260,41,365,41,355,122,279,139,129,144]);
      polygon(c,'#69848d',[87,134,119,101,195,61,244,53,191,103,155,122]);
      polygon(c,'#a1b6b2',[149,103,193,71,207,71,173,100]);
      rect(c,'#cbd0bf',371,43,67,92);rect(c,'#49606a',381,52,47,69);
      polygon(c,'#f5dfa2',[23,184,82,163,98,166,71,183,20,194]);
      lettering(c,'NRT',346,172,35,'#ffe7c7','center');
      line(c,'#873f3e',3,358,75,355,203);
    });
  }

  function narita(s) {
    const w=s.length+32,mid=s.length/2;
    s.floor(paving(3),1.92,w,8.5,5.1,2.55);
    s.box(mid,-.20,-2.48,w,.42,.76,'#5b6d74');
    s.box(mid,-.47,-4.46,w,.14,3.6,'#465562');
    for(const z of [-3.97,-4.96])s.box(mid,-.31,z,w,.10,.075,'#899397');
    for(let x=-12;x<s.length+12;x+=.64)s.box(x,-.37,-4.43,.12,.13,1.62,'#6a706e');
    s.box(mid,.013,-1.88,w,.024,.27,'#d6b266');
    for(let x=-12;x<s.length+13;x+=.23)s.box(x,.029,-1.88,.06,.013,.18,'#b2945d');
    s.box(mid,.015,-2.11,w,.018,.066,cream);
    const body=trainCar(s),nose=railNose(s);
    const trainStart=-1.95;
    s.sphere(trainStart+.74,1.08,-4.30,1.14,.89,.56,'#a74a43');
    s.sphere(trainStart-.24,.83,-4.28,1.01,.64,.47,'#b14e44');
    s.sphere(trainStart-1.00,.48,-4.21,.68,.38,.36,'#bb5345');
    s.print(nose,trainStart,1.1,-3.72,3.66,2.04);
    s.bulbs.push(trainStart-1.48,.61,-3.68);
    for(let x=trainStart+1.83+3.66;x<s.length+12;x+=7.48){
      s.box(x,1.10,-4.345,7.32,1.98,1.2,'#c8ceb8');
      s.print(body,x,1.11,-3.732,7.32,1.97);
      s.box(x,2.13,-4.31,7.24,.13,1.10,'#aab8b3');
      s.box(x,.25,-4.35,7.27,.23,1.19,'#4b5c65');
      s.box(x-3.72,1.02,-4.32,.18,1.7,.94,'#535e65');
      for(const dx of [-2.64,2.64]){
        s.tube(x+dx,.045,-3.96,.255,.23,'#364956',Math.PI/2);
        s.tube(x+dx,.045,-3.83,.132,.044,'#718088',Math.PI/2);
      }
      s.box(x+.48,2.27,-4.36,1.03,.18,.66,'#839499');
    }
    s.box(mid,4.44,-3.28,w,.13,2.66,'#596f7d',.045);
    s.box(mid,4.42,-1.92,w,.20,.12,'#74908f');
    s.box(mid,4.57,-1.90,w,.06,.19,'#bec1a9');
    const station=s.tile('narita-sign',504,136,(c,ww,hh)=>{
      rect(c,'#f0e2be',0,0,ww,hh);rect(c,'#b95049',0,hh-20,ww,11);
      oval(c,'#b94844',46,55,31,31);lettering(c,'NRT',46,56,19,'#fff2cf','center');
      lettering(c,'成田空港',96,42,35,'#263e4a','left',jp);
      lettering(c,'NARITA AIRPORT',97,86,25,ink);
      lettering(c,'→',ww-32,59,52,'#2b5159','right');
    });
    const connections=s.sign('platform','YOKOHAMA   →','NARITA EXPRESS    /    PLATFORM  2','#235661',cream,'#e2a569');
    for(let k=-1;k<Math.ceil(s.length/8.4)+2;k++){
      const x=k*8.4+1.62;
      s.box(x,2.12,-2.85,.15,4.25,.22,'#697e81');
      s.box(x,.55,-2.85,.19,1.05,.25,'#929c8d');
      s.box(x,1.37,-2.72,.17,.12,.028,'#d6a46a');
      s.beam(x,3.28,-2.97,x,4.36,-4.25,.055,'#80928d');
      s.beam(x,3.62,-2.85,x,4.28,-1.97,.052,'#889a94');
      s.box(x+2.89,4.26,-2.19,2.42,.055,.15,'#f4dcac');
      for(const dx of [.40,1.98])s.beam(x+dx,3.12,-2.47,x+dx,4.33,-2.47,.023,'#72858a');
      s.box(x+1.16,2.88,-2.49,2.33,.67,.105,'#384f59');
      s.print(k%2?connections:station,x+1.16,2.88,-2.425,2.26,.60);
      if(k%2===0){
        luggage(s,x-1.48,-2.40,'#ac6752');
        luggage(s,x-2.0,-2.45,'#677f8a');
      }else{
        s.box(x-1.72,.42,-2.54,1.57,.10,.46,'#a29075');
        for(const dx of [-2.26,-1.18])s.box(x+dx,.22,-2.54,.09,.43,.36,'#586971');
      }
    }
    for(let x=-9;x<s.length+10;x+=4.35){
      s.box(x,.016,2.30,.6,.022,.07,'#c8c2a7');
      s.box(x+.28,.017,2.26,.08,.02,.16,'#c8c2a7',0,.50);
    }
  }

  function harborWheel(s) {
    const surface=canvas(384,384),c=surface.getContext('2d'),ox=192,oy=192,rad=164;
    for(let i=0;i<36;i++){
      const a=tau*i/36, ax=ox+Math.cos(a)*rad, ay=oy+Math.sin(a)*rad;
      line(c,'#a2a09a',1.8,ox,oy,ax,ay);
      const b=a+tau/36*2;
      line(c,'#9d8986',1.5,ox+Math.cos(a)*(rad-20),oy+Math.sin(a)*(rad-20),ox+Math.cos(b)*rad,oy+Math.sin(b)*rad);
      if(i%2===0){
        oval(c,'#965f65',ax,ay,5,5);
        oval(c,'#e9b28a',ax-1,ay-1,2.7,2.7);
      }
    }
    for(const rr of [rad,rad-14,rad-24,24]){
      c.strokeStyle=rr===rad?'#b47879':'#ac8f8d';c.lineWidth=rr===rad?4:2.6;
      c.beginPath();c.arc(ox,oy,rr,0,tau);c.stroke();
    }
    oval(c,'#d7ac90',ox,oy,13,13);oval(c,'#6d7f88',ox,oy,7,7);
    const map=texture(surface);
    s.maps.add(map);
    const wheel=new T.Mesh(new T.PlaneGeometry(3.04,3.04),new T.MeshBasicMaterial({map,alphaTest:.2,fog:false}));
    wheel.position.set(7.60,1.70,-10.6);
    const base=new T.Group();base.name='Harbor observation wheel';
    const supportGeom=new T.BoxGeometry(.075,1.64,.10);
    const supports=new T.MeshBasicMaterial({color:'#8b8587',fog:false});
    for(const direction of [-1,1]){
      const leg=new T.Mesh(supportGeom,supports);
      leg.position.set(7.60+direction*.29,.94,-10.56);
      leg.rotation.z=direction*.35;
      base.add(leg);
    }
    base.add(wheel);s.group.add(base);
    s.motions.push((time,x)=>{base.position.x=x*.84;wheel.rotation.z=time*.025;});
  }

  function lantern(s,x,y,z) {
    s.beam(x,y+.27,z,x,4.40,z,.014,'#483f47',true);
    s.sphere(x,y,z,.205,.268,.19,'#ef6547');
    for(const dy of [-.124,0,.124]){
      const radius=.205*Math.sqrt(1-(dy/.268)**2);
      s.tube(x,y+dy,z,radius,.014,'#bf5848');
    }
    s.tube(x,y+.238,z,.095,.063,'#474750');
    s.tube(x,y-.239,z,.095,.062,'#49454b');
    s.tube(x,y-.307,z,.02,.083,'#deac70');
    s.bulbs.push(x,y,z+.21);
  }

  function drum(s,x,z) {
    s.beam(x-.45,.10,z+.16,x+.23,.73,z+.16,.050,'#774d42');
    s.beam(x+.45,.10,z+.16,x-.23,.73,z+.16,.050,'#774d42');
    s.sphere(x,.89,z,.54,.51,.48,'#9b5644');
    s.tube(x,.89,z+.22,.49,.51,'#b46a4d',Math.PI/2);
    s.tube(x,.89,z+.49,.47,.042,'#5c4947',Math.PI/2);
    s.tube(x,.89,z+.52,.41,.028,'#e7c38d',Math.PI/2);
    for(let i=0;i<14;i++){
      const a=tau*i/14;
      s.tube(x+Math.cos(a)*.442,.89+Math.sin(a)*.442,z+.52,.019,.027,'#e2bb84',Math.PI/2);
    }
  }

  function banner(s,word,light,base) {
    return s.tile(`flag${word}`,144,330,(c,w,h)=>{
      rect(c,base,0,0,w,h);rect(c,light,9,8,3,h-16);rect(c,light,w-12,8,3,h-16);
      rect(c,light,8,9,w-16,2);rect(c,light,8,h-13,w-16,2);
      oval(c,light,w/2,48,20,20);oval(c,base,w/2,48,15,15);
      polygon(c,light,[w/2-11,54,w/2,34,w/2+11,54,w/2,48]);
      [...word].forEach((ch,i)=>lettering(c,ch,w/2,111+i*67,48,light,'center',jp));
      rect(c,light,49,h-26,46,2);
    });
  }

  function spectators(s) {
    return s.tile('gallery',700,135,(c,w,h)=>{
      const r=seeded(173), jackets=['#718184','#9b7066','#526d76','#876f6b','#858e84','#b18b75'];
      for(let i=0;i<26;i++){
        const x=i*29+r()*8-12, y=36+r()*21, tone=['#6c6460','#987e68','#b3987e','#8d8172'][i%4];
        oval(c,'#485761',x,y,9+r()*2,13);
        oval(c,tone,x+1,y+2,8,10);
        polygon(c,'#485661',[x-9,y-1,x-6,y-12,x+3,y-15,x+10,y-6,x+9,y-1,x+5,y-6,x-5,y-4]);
        polygon(c,jackets[i%6],[x-8,y+12,x+9,y+12,x+19,y+20,x+24,y+61,x+22,h,x-19,h,x-23,y+40,x-18,y+20]);
        line(c,'rgba(219,200,163,.42)',2,x-7,y+14,x+2,y+26);
      }
    });
  }

  function tournamentSeal(s, x, z) {
    const img=canvas(512,512), c=img.getContext('2d'),cx=256,cy=256;
    c.strokeStyle='rgba(57,91,78,.72)';c.lineWidth=9;
    c.beginPath();c.arc(cx,cy,205,0,tau);c.stroke();
    c.strokeStyle='rgba(67,96,80,.65)';c.lineWidth=3;
    c.beginPath();c.arc(cx,cy,190,0,tau);c.stroke();
    for(let i=0;i<12;i++){
      const a=tau*i/12;
      line(c,'rgba(62,91,78,.66)',4,cx+Math.cos(a)*173,cy+Math.sin(a)*173,cx+Math.cos(a)*183,cy+Math.sin(a)*183);
    }
    lettering(c,'横 浜',cx,225,75,'rgba(53,83,70,.58)','center',jp);
    lettering(c,'K A R A T E',cx,296,23,'rgba(53,83,70,.61)','center');
    const map=texture(img);s.maps.add(map);
    const mark=new T.Mesh(new T.PlaneGeometry(3.6,3.6),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
    mark.rotation.x=-Math.PI/2;mark.position.set(x,.018,z);s.group.add(mark);
  }

  function dojo(s) {
    const w=s.length+32,mid=s.length/2;
    harborWheel(s);
    s.floor(paving(4),.05,w,10.1,5.2,2.6);
    for(const z of [-1.76,1.96]){
      s.box(mid,.012,z,w,.015,.11,'#436f67');
      s.box(mid,.014,z+(z<0?-.075:.075),w,.018,.028,'#d2ad78');
    }
    s.box(mid,.05,-3.85,w,.13,3.0,'#9a7a60');
    s.box(mid,.18,-3.70,w,.19,1.59,'#90725c');
    s.box(mid,.66,-4.90,w,.12,.13,'#a56450');
    s.box(mid,.98,-4.90,w,.13,.17,'#a2624e');
    s.box(mid,1.061,-4.90,w,.032,.20,'#d79c6d');
    s.box(mid,4.64,-3.57,w,.25,1.82,'#5b5154',.09);
    s.box(mid,4.51,-2.57,w,.13,.23,'#a56953');
    s.box(mid,4.40,-2.49,w,.13,.12,'#d19c70');
    s.box(mid,4.08,-4.18,w,.17,.22,'#a56651');
    const flags=[banner(s,'空手道','#f5d6a1','#95504b'),banner(s,'糸東流','#e5cfa3','#34616a')];
    const crowd=spectators(s);
    for(let k=-2;k<Math.ceil(s.length/6)+3;k++){
      const x=k*6+1.6;
      s.box(x,2.3,-4.2,.28,4.45,.31,'#925b49');
      s.box(x-.11,2.3,-4.026,.046,4.17,.034,'#bb8561');
      s.box(x,.24,-4.2,.40,.32,.41,'#565b60');
      s.box(x,3.76,-4.19,.58,.19,.45,'#ae7456');
      s.box(x,3.96,-4.19,.87,.18,.49,'#b78059');
      for(const dx of [-.56,.56])s.beam(x,3.39,-4.2,x+dx,4.03,-4.2,.073,'#92604e');
      s.beam(x,3.58,-4.16,x,4.39,-2.91,.081,'#8f624f');
      for(let j=0;j<3;j++){
        const px=x+j*2;
        s.box(px,.73,-4.91,.11,.88,.13,'#9d6952');
        s.box(px,4.53,-3.31,.09,.10,1.48,'#c08a63');
      }
      for(let j=0;j<2;j++)lantern(s,x+1.52+j*2.86,2.89,-3.86);
      if(k%2===0){
        s.print(flags[Math.abs(k/2)%2],x-.45,2.37,-4.03,.67,1.61);
        s.beam(x-.87,3.20,-4.02,x-.04,3.20,-4.02,.027,'#ceb28a',true);
      }
      if(k%3===1){
        s.print(crowd,x+2.77,.91,-4.54,3.99,.88);
        s.box(x+2.77,.52,-4.47,4.07,.16,.21,'#795d50');
      }
    }
    const open=s.tile('tournament',680,130,(c,ww,hh)=>{
      rect(c,'#244953',0,0,ww,hh);rect(c,'#d7af74',5,5,ww-10,3);rect(c,'#d7af74',5,hh-8,ww-10,3);
      for(const x of [29,ww-29]){
        oval(c,'#d78967',x,hh/2,13,13);polygon(c,'#f1d3a1',[x-7,hh/2+4,x,hh/2-9,x+7,hh/2+4,x,hh/2]);
      }
      lettering(c,'YOKOHAMA RUMBLE',ww/2,55,48,'#ffe3ad','center');
      lettering(c,'横 浜   •   SHITO-RYU KARATE TOURNAMENT',ww/2,96,17,'#e4bc87','center',jp);
    });
    const spots=[1.4,s.length-4.4];
    for(const x of spots){
      s.box(x,2.86,-3.72,4.31,.79,.19,'#6c5149');
      s.print(open,x,2.86,-3.611,4.18,.73);
      s.box(x,3.30,-3.72,4.55,.11,.29,'#b98a62');
      for(const dx of [-1.86,1.86])s.beam(x+dx,3.23,-3.72,x+dx,4.51,-3.72,.03,'#c49f78');
      tournamentSeal(s,x-.25,.04);
    }
    drum(s,5.2,-3.19);drum(s,s.length-8.25,-3.25);
    for(let x=-9;x<s.length+12;x+=4.5){
      s.box(x,.025,2.28,.43,.020,.09,'#638072');
      s.box(x,.025,-2.18,.43,.020,.07,'#638072');
    }
  }

  const builders=[monroe,terminal,cabin,narita,dojo];
  const backgrounds=[0xe6ad9e,0xb3c9c6,0x7c7992,0xa1b7b6,0xc68e8e];
  const fogs=[0xa79593,0xa1b4b4,0x7f8396,0x91a8aa,0xa28d94];

  function create(index,length=40) {
    const id=Math.max(0,Math.min(builders.length-1,Math.floor(Number(index)||0)));
    const s=new ScenicSet(id,Math.max(10,Number(length)||40));
    panorama(s);
    builders[id](s);
    floorLight(s);
    atmosphere(s);
    s.finish();
    return {
      group:s.group,background:backgrounds[id],fog:fogs[id],
      update(time,cameraX,dt){for(const animate of s.motions)animate(time,cameraX,dt);},
      dispose(){s.dispose();}
    };
  }

  window.YR=window.YR||{};
  window.YR.Stages={create};
})();
