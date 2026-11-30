/* Ground-anchored, hand-inked animation cels for the fighters and their opponents. */
(() => {
  'use strict';
  const YR = window.YR, T = window.THREE;
  const standingHeight = { preston: 1.62, yuki: 1.30 };
  const walk = ['strideA', 'passA', 'strideB', 'passB'];
  const textures = new Map(), actors = new WeakMap();
  const paper = new T.PlaneGeometry(1, 1, 6, 10);
  const loader = new T.ImageLoader();
  const tau = Math.PI * 2;
  const pending = new Map();
  const atlasFor = kind => YR.celAtlases?.[kind] || YR.foeAtlases?.[kind];
  const heightFor = kind => standingHeight[kind] || YR.foes[kind].height;

  function prepare(kinds=Object.keys(standingHeight)) {
    return Promise.all(kinds.map(kind => {
      if (!pending.has(kind)) pending.set(kind, Promise.resolve().then(async () => {
        const texture = new T.Texture(await loader.loadAsync(atlasFor(kind).image));
        texture.name = kind + ' animation cels';
        texture.colorSpace = T.SRGBColorSpace;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        textures.set(kind,texture);
      }).catch(error => {pending.delete(kind);throw error;}));
      return pending.get(kind);
    }));
  }

  const vertexShader = `
    uniform vec4 uvRect;
    uniform vec4 bodyRect;
    uniform float height;
    uniform vec3 motion;
    uniform vec4 faceFix;
    uniform float faceScale;
    varying vec2 celUv;
    #include <fog_pars_vertex>
    void main() {
      celUv = uvRect.xy + uv * uvRect.zw;
      vec2 body = bodyRect.xy + uv * bodyRect.zw;
      float headWeight = smoothstep(faceFix.w - 0.27, faceFix.w - 0.06, body.y);
      body += headWeight * (faceFix.xy + (body - faceFix.zw) * (faceScale - 1.0));
      float aboveFeet = smoothstep(0.02, 0.82, body.y);
      body.x += motion.x * aboveFeet;
      body.x += motion.z * max(0.0, body.x) * aboveFeet;
      body.y *= 1.0 + motion.y * aboveFeet;
      vec4 mvPosition = modelViewMatrix * vec4(body * height, 0.0, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }
  `;
  const fragmentShader = `
    uniform sampler2D ink;
    uniform vec3 rankColor;
    uniform float dyeBelt;
    varying vec2 celUv;
    #include <fog_pars_fragment>
    void main() {
      vec4 cel = texture2D(ink, celUv, -0.38*dyeBelt);
      if (cel.a < 0.10) discard;
      // The atlas reserves saturated magenta for the belt, including both loose ends.
      float value = max(cel.r, cel.b);
      float chroma = min(cel.r, cel.b) - cel.g;
      float belt = smoothstep(0.37, 0.74, chroma / max(value, 0.006))
                 * smoothstep(0.0008, 0.006, chroma);
      vec3 dyed = rankColor * (0.12 + 0.95 * value) + vec3(0.009 * value * value);
      gl_FragColor = vec4(mix(cel.rgb, dyed, belt*dyeBelt), smoothstep(0.03, 0.98, cel.a));
      #include <colorspace_fragment>
      #include <fog_fragment>
    }
  `;

  function create(kind) {
    const group = new T.Group();
    const uniforms = {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      ink: { value: textures.get(kind) },
      rankColor: { value: new T.Color(YR.belts[0][1]) },
      height: { value: heightFor(kind) }, dyeBelt: { value: standingHeight[kind] ? 1 : 0 },
      uvRect: { value: new T.Vector4() }, bodyRect: { value: new T.Vector4() },
      motion: { value: new T.Vector3() }, faceFix:{value:new T.Vector4()}, faceScale:{value:1}
    };
    const material = new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader,
      fog: true, transparent: true, depthWrite: true, toneMapped: false });
    const cel = new T.Mesh(paper, material);
    cel.rotation.x = -0.16;
    cel.position.y = 0.012;
    // Each drawing has its own bounds and is anchored at the fighter's feet in the shader.
    cel.frustumCulled = false;
    group.add(cel);
    group.name = kind;
    group.userData.kind = kind;
    group.userData.height = heightFor(kind);
    group.userData.illustrated = true;
    const actor = { kind, uniforms, atlas: atlasFor(kind), frame: null, lastTime: null,
      step: 0, airborne: false, landedAt: -Infinity };
    const anchors=YR.heroFaceAnchors?.[kind];
    if (anchors) {
      actor.faceAnchors=anchors;
      actor.gaitBlend=0;
      actor.walkEyes={x:0,y:0,headWidth:0};
      for(const key of walk)for(const field of ['x','y','headWidth'])
        actor.walkEyes[field]+=anchors[key][field]/walk.length;
    }
    actors.set(group, actor);
    group.userData.dispose = () => { material.dispose(); actors.delete(group); };
    pose(group);
    return group;
  }

  function showCel(actor, name) {
    if (actor.frame === name) return;
    const atlas = actor.atlas, f = atlas.frames[name];
    actor.frame = name;
    actor.uniforms.uvRect.value.set(f.x / atlas.width, 1 - (f.y + f.h) / atlas.height,
      f.w / atlas.width, f.h / atlas.height);
    actor.uniforms.bodyRect.value.set(-f.pivotX / f.unit, (f.pivotY - f.h) / f.unit,
      f.w / f.unit, f.h / f.unit);
  }

  function registerFace(actor,frame,walking,dt) {
    if(!actor.faceAnchors)return;
    const eyes=actor.faceAnchors[frame],idle=actor.faceAnchors.idle;
    actor.gaitBlend+=((walking?1:0)-actor.gaitBlend)*(1-Math.exp(-dt*13));
    if(eyes){
      const blend=field=>idle[field]+(actor.walkEyes[field]-idle[field])*actor.gaitBlend;
      actor.uniforms.faceFix.value.set(blend('x')-eyes.x,blend('y')-eyes.y,eyes.x,eyes.y);
      actor.uniforms.faceScale.value=Math.max(.94,Math.min(1.06,blend('headWidth')/eyes.headWidth));
    }else{
      actor.uniforms.faceFix.value.set(0,0,0,0);actor.uniforms.faceScale.value=1;
    }
  }

  function pose(group, state = {}) {
    const actor = actors.get(group);
    if (!actor) return;
    const action = state.action || 'idle', time = state.time || 0;
    const p = Math.max(0, Math.min(1, state.phase || 0));
    const dt = actor.lastTime === null ? 0 : Math.min(0.12, Math.max(0, time - actor.lastTime));
    actor.lastTime = time;
    const airborne = (state.airHeight || 0) > 0.018;
    if (actor.airborne && !airborne) actor.landedAt = time;
    actor.airborne = airborne;
    const little = actor.kind === 'yuki';
    const breath = Math.sin(time * (little ? 4.8 : 3.5));
    let frame = 'idle', lean = breath * 0.007, stretch = breath * 0.009, reach = 0;

    if (!standingHeight[actor.kind]) {
      const move=YR.moves[state.technique], cadence=YR.foes[actor.kind].speed;
      if (action==='walk') {
        actor.step=(actor.step+dt*(1.05+cadence*.49))%1;
        frame=actor.step<.50?'stepA':'stepB';
        lean=.019+Math.sin(actor.step*tau)*.014; stretch=Math.cos(actor.step*tau*2)*.016;
      } else if (action==='windup') {
        frame='windup';lean=-.045*p;stretch=-.038*p;
      } else if (action==='attack') {
        const strike=move?.type==='flurry'&&p>.49?'special':
          ['shot','rail','blink','ring','leap'].includes(move?.type)?'special':'attack';
        frame=p<.13?'windup':p>.84?'idle':strike;reach=Math.sin(p*Math.PI)*.055;
        lean=.048*Math.sin(p*Math.PI);stretch=.022*Math.sin(p*tau);
      } else if (action==='airborne') {
        frame='hurt'; lean=-.035;
      } else if (action==='hurt'||action==='down') {frame=action;lean=-.045*(1-p);}
    } else switch (action) {
      case 'walk': {
        const speed = state.moving ?? 1;
        actor.step = (actor.step + dt * (little ? 2.48 : 2.04) * (0.22 + 0.78 * speed)) % 1;
        frame = walk[Math.floor(actor.step * 4)];
        const transfer = Math.sin(actor.step * tau * 2);
        lean = 0.006 + 0.004 * transfer;
        stretch = -0.005 * Math.cos(actor.step * tau * 2);
        break;
      }
      case 'punch': {
        const cross = (state.variant || 0) % 3 !== 0;
        if (p < 0.23) frame = 'windup';
        else if (p < (cross ? 0.68 : 0.59)) frame = cross ? 'cross' : 'jab';
        else if (p < 0.86) frame = 'windup';
        const snap = Math.sin(Math.PI * Math.min(1, Math.max(0, (p - 0.2) / 0.54)));
        lean = -0.012 * (1 - snap) + snap * (cross ? 0.051 : 0.034);
        stretch = -0.018 * (1 - snap); reach = 0.10 * snap;
        break;
      }
      case 'kick': {
        if (state.launcher) {
          frame=p<.30?'chamber':p<.72?(little?'airkick':'frontkick'):'land';
          const lift=Math.sin(p*Math.PI);
          lean=-.042*lift; stretch=.036*lift; reach=.065*lift;
          break;
        }
        if (p < 0.29 || (p > 0.67 && p < 0.90)) frame = 'chamber';
        else if (p <= 0.67) frame = state.aerial ? 'airkick' : state.variant % 2 ? 'frontkick' : 'sidekick';
        else frame = state.aerial && airborne ? 'jump' : 'land';
        const snap = Math.sin(Math.PI * Math.min(1, Math.max(0, (p - 0.20) / 0.58)));
        lean = -0.022 * snap;
        stretch = 0.012 * snap; reach = 0.11 * snap;
        break;
      }
      case 'throw': {
        frame=p<.22?'guard':p<.40?'windup':p<.72?'cross':'land';
        const release=Math.sin(Math.PI*Math.min(1,Math.max(0,(p-.24)/.62)));
        lean=-.043+.10*release; stretch=-.032+.052*release; reach=.13*release;
        break;
      }
      case 'jump':
        frame = state.verticalSpeed < 0 && state.airHeight < 0.22 ? 'land' : 'jump';
        lean = Math.max(-0.023, Math.min(0.025, (state.verticalSpeed || 0) * 0.004));
        stretch = Math.min(0.025, Math.abs(state.verticalSpeed || 0) * 0.004);
        break;
      case 'guard':
        frame = 'guard'; lean = 0.006 * breath; stretch = -0.012 + 0.006 * breath;
        break;
      case 'special':
      case 'super': {
        const forms=little?['chamber','sidekick','airkick','frontkick','land']:['windup','cross','jab','cross','guard'];
        frame=forms[Math.min(4,Math.floor(p*5))];
        lean=(little?-.036:.067)*Math.sin(p*Math.PI);
        reach=.15*Math.sin(p*Math.PI);
        break;
      }
      case 'hurt':
        frame = p < 0.79 ? 'hurt' : 'guard';
        lean = -0.046 * (1 - p); stretch = -0.025 * (1 - p);
        break;
      case 'down':
        frame = p < 0.10 ? 'hurt' : p < 0.25 ? 'land' : 'down';
        lean = 0.006 * breath; stretch = 0.008 * breath;
        break;
      case 'win':
        frame = p < 0.12 ? 'chamber' : 'win';
        lean = 0.012 * breath; stretch = 0.018 * Math.sin(time * 6.5);
        break;
    }
    if (standingHeight[actor.kind] && (action === 'walk' || action === 'idle') && time - actor.landedAt < 0.095) {
      frame = 'land';
      stretch = -0.032 * (1 - (time - actor.landedAt) / 0.095);
    }
    showCel(actor, frame);
    registerFace(actor,frame,action==='walk',dt);
    actor.uniforms.motion.value.set(lean, stretch, reach);
    const f = actor.atlas.frames[frame];
    group.userData.labelHeight = f.pivotY / f.unit * heightFor(actor.kind) + 0.09;
  }

  function setBelt(group, color) {
    actors.get(group)?.uniforms.rankColor.value.set(color);
  }

  YR.IllustratedFighters = { create, pose, setBelt, prepare,
    isReady: (kinds=Object.keys(standingHeight)) => kinds.every(kind => textures.has(kind)) };
  // Decode from embedded WebP so local files and the hosted game use the same artwork.
  prepare().catch(() => {});
})();
