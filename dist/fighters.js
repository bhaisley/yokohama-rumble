/* Articulated, vertex-painted arcade figures for Yokohama Rumble. */
(() => {
  'use strict';

  const T = window.THREE;
  const TAU = Math.PI * 2;
  const white = '#ffffff';
  const solid = new T.MeshStandardMaterial({
    color: white, vertexColors: true, roughness: 0.84, metalness: 0.025, side: T.DoubleSide
  });
  // A narrow ink-colored rim follows each silhouette without duplicating the model.
  solid.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', [
      'float rimAngle = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));',
      'float inkRim = smoothstep(0.58, 0.96, rimAngle);',
      'outgoingLight = mix(outgoingLight, vec3(0.024, 0.014, 0.030), inkRim * 0.63);',
      '#include <opaque_fragment>'
    ].join('\n'));
  };
  const sphere = new T.SphereGeometry(1, 14, 10);
  const cube = new T.BoxGeometry(1, 1, 1);
  const rigs = new WeakMap();
  const templates = new Map();
  const colors = new Map();
  const supportPoints = new WeakMap();
  const kinds = ['preston', 'yuki', 'zombie', 'ninja', 'brute', 'boss', 'shuki', 'taco'];
  const heights = { preston: 1.58, yuki: 1.17, zombie: 1.69, ninja: 1.68, brute: 2.04, boss: 2.1, shuki: 0.49, taco: 0.47 };

  // Bake the little painted details of each rigid joint into a single draw.
  // Clones of the same character subsequently share all their geometry.
  function paintColor(value) {
    if (!colors.has(value)) colors.set(value, new T.Color(value));
    return colors.get(value);
  }

  function joint(parent, name, x = 0, y = 0, z = 0) {
    const group = new T.Group();
    group.name = name;
    group.position.set(x, y, z);
    if (parent) parent.add(group);
    return group;
  }

  class Paint {
    constructor(node) {
      this.node = node;
      this.positions = [];
      this.normals = [];
      this.colors = [];
      this.indices = [];
    }

    add(geometry, tint, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) {
      const rotation = r.isQuaternion ? r : new T.Quaternion().setFromEuler(new T.Euler(...r));
      const matrix = new T.Matrix4().compose(new T.Vector3(...p), rotation, new T.Vector3(...s));
      const normalMatrix = new T.Matrix3().getNormalMatrix(matrix);
      const c = paintColor(tint);
      const positions = geometry.attributes.position;
      const normals = geometry.attributes.normal;
      const v = new T.Vector3();
      const first = this.positions.length / 3;
      for (let i = 0; i < positions.count; i++) {
        v.fromBufferAttribute(positions, i).applyMatrix4(matrix);
        this.positions.push(v.x, v.y, v.z);
        v.fromBufferAttribute(normals, i).applyNormalMatrix(normalMatrix);
        this.normals.push(v.x, v.y, v.z);
        this.colors.push(c.r, c.g, c.b);
      }
      if (geometry.index) {
        for (const i of geometry.index.array) this.indices.push(first + i);
      } else {
        for (let i = 0; i < positions.count; i++) this.indices.push(first + i);
      }
    }

    ball(x, y, z, rx, ry, rz, color, r) {
      this.add(sphere, color, [x, y, z], [rx, ry, rz], r);
    }

    box(x, y, z, w, h, d, color, r) {
      this.add(cube, color, [x, y, z], [w, h, d], r);
    }

    rod(from, to, lower, upper, color, sides = 10) {
      const a = new T.Vector3(...from);
      const b = new T.Vector3(...to);
      const direction = b.clone().sub(a);
      const shape = new T.CylinderGeometry(upper, lower, direction.length(), sides);
      const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
      this.add(shape, color, a.lerp(b, 0.5).toArray(), [1, 1, 1], rotation);
      shape.dispose();
    }

    finish(name = '') {
      if (!this.indices.length) return;
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
      geometry.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
      geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
      geometry.setIndex(this.indices);
      geometry.computeBoundingSphere();
      const mesh = new T.Mesh(geometry, solid);
      mesh.name = name;
      mesh.castShadow = true;
      this.node.add(mesh);
      return mesh;
    }
  }

  function surface(positions, indices) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  // Horizontal elliptical cross sections: height, radii X/Z, and optional offsets X/Z.
  function loft(paint, rings, color, sides = 18) {
    const points = [];
    const faces = [];
    rings.forEach(([y, rx, rz, x = 0, z = 0], row) => {
      for (let i = 0; i < sides; i++) {
        const a = TAU * i / sides;
        points.push(x + rx * Math.sin(a), y, z + rz * Math.cos(a));
        if (!row) continue;
        const n = (i + 1) % sides;
        const bottom = (row - 1) * sides;
        const top = row * sides;
        faces.push(bottom + i, bottom + n, top + i, bottom + n, top + n, top + i);
      }
    });
    const last = (rings.length - 1) * sides;
    for (let i = 1; i < sides - 1; i++) faces.push(0, i + 1, i, last, last + i, last + i + 1);
    const shape = surface(points, faces);
    paint.add(shape, color);
    shape.dispose();
  }

  function frontOf(rings) {
    return (x, y) => {
      let i = 1;
      while (i < rings.length - 1 && rings[i][0] < y) i++;
      const a = rings[i - 1], b = rings[i];
      const u = T.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
      const rx = T.MathUtils.lerp(a[1], b[1], u);
      const rz = T.MathUtils.lerp(a[2], b[2], u);
      const cx = T.MathUtils.lerp(a[3] || 0, b[3] || 0, u);
      const cz = T.MathUtils.lerp(a[4] || 0, b[4] || 0, u);
      return cz + rz * Math.sqrt(Math.max(0.01, 1 - ((x - cx) / rx) ** 2));
    };
  }

  function panel(paint, points, tint) {
    const center = [0, 0, 0];
    for (const p of points) for (let k = 0; k < 3; k++) center[k] += p[k] / points.length;
    const vertices = [...center, ...points.flat()];
    const faces = [];
    for (let i = 0; i < points.length; i++) faces.push(0, i + 1, 1 + (i + 1) % points.length);
    const shape = surface(vertices, faces);
    paint.add(shape, tint);
    shape.dispose();
  }

  function facePanel(paint, path, front, offset, tint) {
    const area = path.reduce((sum, p, i) => {
      const next = path[(i + 1) % path.length];
      return sum + p[0] * next[1] - next[0] * p[1];
    }, 0);
    const outline = (area < 0 ? [...path].reverse() : path).map(([x, y]) => new T.Vector2(x, y));
    const triangles = T.ShapeUtils.triangulateShape(outline, []);
    const vertices = [], indices = [];
    // Project the interior as well as the outline so a large blaze, mask,
    // or lapel follows the rounded mesh without disappearing into it.
    for (const [ai, bi, ci] of triangles) {
      const a = outline[ai], b = outline[bi], c = outline[ci];
      const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / .034));
      const start = vertices.length / 3;
      let row = start;
      for (let j = 0; j <= n; j++) {
        const next = row + n - j + 1;
        for (let i = 0; i <= n - j; i++) {
          const u = i / n, v = j / n, w = 1 - u - v;
          const x = w * a.x + u * b.x + v * c.x, y = w * a.y + u * b.y + v * c.y;
          vertices.push(x, y, front(x, y) + offset);
          if (i < n - j) indices.push(row + i, row + i + 1, next + i);
          if (i < n - j - 1) indices.push(row + i + 1, next + i + 1, next + i);
        }
        row = next;
      }
    }
    const geometry = surface(vertices, indices);
    paint.add(geometry, tint);
    geometry.dispose();
  }

  function stroke(paint, path, front, offset, tint) {
    const positions = [];
    const indices = [];
    for (let i = 0; i < path.length; i++) {
      const [x, y, width] = path[i];
      const previous = path[Math.max(0, i - 1)], next = path[Math.min(path.length - 1, i + 1)];
      const dx = next[0] - previous[0], dy = next[1] - previous[1];
      const length = Math.hypot(dx, dy) || 1;
      for (const side of [-1, 1]) {
        const px = x - side * width * dy / (length * 2);
        const py = y + side * width * dx / (length * 2);
        positions.push(px, py, front(px, py) + offset);
      }
      const j = 2 * i;
      if (i) indices.push(j - 2, j, j - 1, j, j + 1, j - 1);
    }
    const shape = surface(positions, indices);
    paint.add(shape, tint);
    shape.dispose();
  }

  const faceRings = [
    [.050, .050, .078, 0, .008], [.082, .112, .126, 0, .017],
    [.132, .157, .16, 0, .013], [.201, .187, .183, 0, .003],
    [.264, .195, .193, 0, -.002], [.33, .193, .192, 0, -.009],
    [.397, .166, .167, 0, -.013], [.449, .111, .114, 0, -.014],
    [.468, .029, .035, 0, -.014]
  ];
  const face = frontOf(faceRings);

  function ellipse(paint, cx, cy, rx, ry, front, depth, tint, points = 14) {
    const path = Array.from({ length: points }, (_, i) => {
      const a = i * TAU / points;
      return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
    });
    facePanel(paint, path, front, depth, tint);
  }

  function humanEyes(paint, kind) {
    const hero = kind === 'preston' || kind === 'yuki';
    const yuki = kind === 'yuki';
    const zombie = kind === 'zombie';
    const monster = kind === 'brute' || kind === 'boss';
    const y = monster ? .244 : .245;
    for (const side of [-1, 1]) {
      const x = side * .087;
      const h = yuki ? .023 : .0195;
      const lift = hero ? .003 : .013;
      const outline = [[-.048, -.001], [-.029, h * .85], [-.004, h * 1.12], [.024, h + lift],
        [.048, lift], [.027, -h * .64], [.003, -h * .91], [-.027, -h * .67]];
      const path = (factor, dy = 0) => outline.map(([u, v]) => [x + side * u * factor, y + v * factor + dy]);
      facePanel(paint, path(1.12, .002), face, .005, hero ? '#493134' : '#282437');
      facePanel(paint, path(.96), face, .008, hero ? '#fff5df' : zombie ? '#f7efb2' : '#ffda68');
      ellipse(paint, x + .005, y + .001, hero ? .02 : .016, h * .93, face, .012, hero ? '#69452f' : '#a25232');
      ellipse(paint, x + .006, y + .003, .011, h * .76, face, .015, '#271f29');
      ellipse(paint, x + .009, y + .012, .0045, .0045, face, .017, '#fffbdd', 8);
      stroke(paint, [[x - side * .041, y + .001, .002], [x - side * .023, y + h * .90, .006],
        [x + side * .008, y + h * 1.05 + .002, .008], [x + side * .039, y + lift + .007, .004]],
      face, .018, hero ? '#412b2d' : '#281f28');
      const brow = hero ? (yuki ? '#5c3d34' : '#3d2b28') : zombie ? '#2d4947' : '#302c39';
      stroke(paint, [[x - side * .042, y + (hero ? .040 : .029), .007],
        [x - side * .009, y + .052, .0125], [x + side * .023, y + .055 + lift, .009],
        [x + side * .050, y + .046 + lift, .002]], face, .011, brow);
    }
  }

  function hairCap(paint, kind) {
    const girl = kind === 'yuki', undead = kind === 'zombie';
    const dark = girl ? '#3b2b2a' : undead ? '#354c50' : '#362928';
    const n = 32, rows = 8, points = [], indices = [];
    function lock(a, t, extra = 0) {
      const front = Math.cos(a);
      const frontWeight = Math.max(front, 0);
      let bottom = girl ? .201 + .155 * frontWeight ** 2 : .181 + .128 * frontWeight ** .55;
      if (girl) bottom -= .02 * Math.abs(Math.sin(a * 2.7)) * frontWeight;
      else bottom += (.0065 * Math.sin(a * 13 + .4) + .006 * Math.sin(a * 7)) * frontWeight;
      if (undead) bottom += Math.sin(a * 7.5) * .019;
      const y = .486 - (.486 - bottom) * t;
      const radius = Math.sqrt(Math.max(.003, 1 - ((y - .266) / .221) ** 2));
      const twist = girl ? .085 * (1 - t) : .18 * (1 - t);
      const angle = a + twist;
      const fullness = .010 * Math.sin(Math.PI * t);
      return [(radius * (.206 + fullness) + extra) * Math.sin(angle) - .008 * (1 - t),
        y, (radius * (.208 + fullness) + extra) * Math.cos(angle) - .012];
    }
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col < n; col++) {
        points.push(...lock(col * TAU / n, row / rows));
        if (!row) continue;
        const prev = (row - 1) * n, curr = row * n, next = (col + 1) % n;
        indices.push(curr + col, curr + next, prev + col, curr + next, prev + next, prev + col);
      }
    }
    const cap = surface(points, indices);
    paint.add(cap, dark);
    cap.dispose();
    // Curved graphic ink strokes follow the cut, with a fine center part on Yuki.
    const tones = girl ? ['#503a35', '#63483b'] : undead ? ['#49615c', '#526e65'] : ['#513a31', '#62483b'];
    for (let i = 0; i < 15; i++) {
      const start = -2.65 + i * .362;
      const strand = [];
      const tris = [];
      for (let j = 0; j <= 6; j++) {
        const u = j / 6;
        const t = .19 + .78 * u;
        const sweep = girl ? Math.sign(start || 1) * .39 * (1 - u) : -.28 * (1 - u);
        const width = .005 + .040 * Math.sin(u * Math.PI);
        strand.push(...lock(start - width - sweep, t, .002), ...lock(start + width - sweep, t, .002));
        if (j) {
          const k = j * 2;
          tris.push(k, k + 1, k - 2, k + 1, k - 1, k - 2);
        }
      }
      const line = surface(strand, tris);
      paint.add(line, tones[i % 2]);
      line.dispose();
    }
    if (girl) {
      paint.rod([-.004, .473, .048], [.003, .45, .111], .004, .0035, '#ac7d64', 7);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const a = side * (.46 + i * .29);
          const y = .350 - .015 * i;
          const radius = .200 + .01 * Math.sin(i * .45);
          paint.ball(Math.sin(a) * radius, y, Math.cos(a) * radius - .010, .032, .028, .034,
            i % 2 ? '#47332e' : '#5b4034', [side * .19, a, side * -.42]);
        }
        paint.ball(side * .113, .211, -.176, .055, .060, .048, '#362829');
        paint.ball(side * .128, .19, -.183, .038, .014, .038, '#78505b');
      }
    }
  }

  function childFace(paint, kind) {
    const yuki = kind === 'yuki';
    const skin = yuki ? '#f0bc9d' : '#e5ad8e';
    loft(paint, faceRings, skin, 26);
    for (const s of [-1, 1]) {
      paint.ball(s * .186, .215, -.006, .033, .058, .034, skin, [0, 0, -s * .12]);
      paint.ball(s * .207, .215, .008, .009, .027, .012, '#cf907b');
    }
    humanEyes(paint, kind);
    paint.ball(0, .191, .181, .025, .026, .022, skin);
    paint.ball(0, .183, .194, .027, .016, .020, yuki ? '#e9af90' : '#dba083');
    for (const s of [-1, 1]) {
      ellipse(paint, s * .138, .19, .022, .009, face, .003, yuki ? '#edb19a' : '#dfa187');
    }
    stroke(paint, [[-.036, .133, .002], [-.018, .131, .005], [.005, .132, .006],
      [.025, .134, .004], [.039, .14, .001]], face, .005, '#925f53');
    hairCap(paint, kind);
  }

  const palettes = {
    preston: { coat: '#fff9e9', fold: '#c8d1d0', light: '#fffdf4', trousers: '#f0efe4', skin: '#e5ad8e', trim: '#354f91', mark: '#8fbbe0' },
    yuki: { coat: '#fff7e9', fold: '#d1cdca', light: '#fffdf4', trousers: '#faf0e7', skin: '#f0bc9d', trim: '#c74940', mark: '#ffad80' },
    zombie: { coat: '#a25159', fold: '#703f50', light: '#cb7773', trousers: '#374958', skin: '#86b9a4', trim: '#d8c4a6', mark: '#dac99c' },
    ninja: { coat: '#343449', fold: '#202435', light: '#575268', trousers: '#2f3649', skin: '#b98775', trim: '#b85462', mark: '#e59e85' },
    brute: { coat: '#556c83', fold: '#38475c', light: '#85979e', trousers: '#453848', skin: '#698aa0', trim: '#e1a451', mark: '#ffe2a0' },
    boss: { coat: '#6c3142', fold: '#3c2939', light: '#a64b51', trousers: '#34283a', skin: '#b5574a', trim: '#dfad62', mark: '#ffe4ab' }
  };
  const isChild = kind => kind === 'preston' || kind === 'yuki';

  function zombieFace(paint) {
    const skin = palettes.zombie.skin;
    loft(paint, faceRings, skin, 20);
    for (const s of [-1, 1]) {
      paint.ball(s * .18, .205, .002, .034, .056, .025, skin);
      stroke(paint, [[s * .13, .207, .002], [s * .101, .2, .01], [s * .069, .207, .003]], face, .006, '#62988d');
    }
    humanEyes(paint, 'zombie');
    paint.ball(-.006, .177, .177, .027, .028, .028, '#76a794', [0, 0, .13]);
    facePanel(paint, [[-.062, .14], [-.039, .142], [.005, .13], [.05, .133], [.041, .111],
      [.012, .105], [-.021, .113], [-.052, .12]], face, .008, '#40363f');
    for (const x of [-.042, -.025, .027]) {
      const y = x < 0 ? .134 : .125;
      facePanel(paint, [[x - .007, y], [x + .006, y], [x + .005, y - .011], [x - .006, y - .012]], face, .012, '#efe2ba');
    }
    stroke(paint, [[.128, .174, .003], [.155, .17, .005], [.165, .183, .003]], face, .005, '#548c80');
    hairCap(paint, 'zombie');
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * .041;
      paint.rod([x, .457, -.021], [x + .04, .50 + i % 2 * .025, -.05], .027, .003, '#405b55', 6);
    }
  }

  function ninjaFace(paint) {
    loft(paint, faceRings, '#313449', 22);
    const opening = [[-.167, .259], [-.134, .304], [-.047, .318], [.01, .299], [.07, .315],
      [.145, .292], [.171, .255], [.124, .219], [.055, .212], [.002, .226], [-.064, .209], [-.133, .218]];
    facePanel(paint, opening, face, .006, '#bd8f7c');
    humanEyes(paint, 'ninja');
    const mask = [[-.165, .215], [-.095, .221], [0, .242], [.098, .222], [.167, .218],
      [.157, .145], [.085, .093], [0, .075], [-.094, .099], [-.154, .15]];
    facePanel(paint, mask, face, .022, '#3e4051');
    for (const s of [-1, 1]) {
      stroke(paint, [[0, .191, .002], [s * .067, .168, .007], [s * .139, .164, .003]], face, .028, '#565767');
    }
    loft(paint, [[.306, .198, .196, 0, -.009], [.321, .202, .198, 0, -.01],
      [.348, .193, .194, 0, -.010]], '#9f4557', 24);
    paint.box(0, .325, .19, .056, .026, .013, '#d1a783', [0, 0, -.10]);
    paint.ball(0, .341, -.197, .053, .05, .043, '#a64c60');
  }

  function heavyFace(paint, kind) {
    const boss = kind === 'boss';
    const p = palettes[kind];
    loft(paint, faceRings, boss ? '#a64c46' : p.skin, 16);
    for (const s of [-1, 1]) {
      paint.ball(s * .181, .213, -.01, .049, .061, .042, p.skin, [0, 0, s * -.26]);
      facePanel(paint, [[s * .058, .289], [s * .118, .323], [s * .183, .316], [s * .164, .271],
        [s * .108, .263], [s * .051, .27]], face, .012, boss ? '#85393c' : '#4b657c');
    }
    humanEyes(paint, kind);
    paint.ball(0, .193, .183, .043, .035, .042, boss ? '#a95046' : '#7893a2');
    facePanel(paint, [[-.096, .146], [-.057, .143], [-.014, .153], [.033, .143],
      [.092, .15], [.055, .108], [.005, .096], [-.053, .11]], face, .008, '#342d39');
    for (const s of [-1, 1]) {
      paint.rod([s * .07, .127, face(s * .07, .127) + .005], [s * .077, .174, face(s * .077, .174) + .005], .016, .002, '#faeac4');
      const root = [s * .139, .368, -.03];
      const mid = [s * (boss ? .198 : .193), .47, -.047];
      const tip = [s * (boss ? .225 : .179), boss ? .57 : .524, -.056];
      paint.rod(root, mid, .047, .024, boss ? '#deaf67' : '#cf985c', 8);
      paint.rod(mid, tip, .024, .002, boss ? '#fce1a2' : '#f5d6a2', 8);
    }
    if (boss) {
      loft(paint, [[.310, .208, .19, 0, -.019], [.337, .217, .206, 0, -.018],
        [.394, .193, .183, 0, -.023], [.448, .144, .147, 0, -.033], [.478, .054, .065, 0, -.038]], '#373040', 24);
      loft(paint, [[.322, .217, .204, 0, -.019], [.335, .219, .206, 0, -.019]], '#c39557', 24);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const y = .32 - i * .057, x = s * (.17 + i * .014);
          paint.box(x, y, -.073, .091, .074, .226, i % 2 ? '#713843' : '#88434b', [-.12, s * .08, s * .08]);
          paint.rod([x + s * .044, y - .022, -.17], [x + s * .044, y - .022, .018], .006, .006, '#c99b5e', 7);
        }
      }
      const crest = [[-.015, .34, .192], [-.098, .385, .166], [-.116, .428, .142],
        [-.051, .396, .171], [0, .382, .184], [.052, .398, .171], [.113, .43, .14],
        [.095, .383, .167], [.013, .34, .193]];
      panel(paint, crest, '#f2c676');
      paint.ball(0, .353, .198, .019, .022, .008, '#d45655');
    } else {
      for (const s of [-1, 1]) {
        const plates = [[s * .159, .323], [s * .173, .202], [s * .132, .135]];
        plates.forEach(([x, y], i) => {
          stroke(paint, [[x, y, .003], [x - s * .028, y - .015, .0085],
            [x - s * .02, y - .03, .003]], face, .012, i === 1 ? '#ffca75' : '#9bada9');
        });
        paint.rod([s * .077, .409, -.006], [s * .119, .486, -.04], .045, .009, '#445f76', 6);
      }
    }
  }

  function abdomen(node, kind) {
    const p = palettes[kind], child = isChild(kind), boss = kind === 'boss', brute = kind === 'brute';
    const coat = new Paint(node);
    const rings = [
      [-.091, .197, .132, 0, .003], [-.073, .199, .135, 0, .004],
      [.021, .163, .117], [.109, .147, .111], [.190, .167, .123],
      [.276, .197, .132, 0, -.004], [.344, .202, .127, 0, -.005],
      [.389, .183, .113, 0, -.005], [.422, .108, .08], [.444, .069, .063]
    ];
    const front = frontOf(rings);
    if (child || kind === 'ninja' || boss) {
      loft(coat, rings, p.coat, 22);
      facePanel(coat, [[-.074, .409], [-.043, .435], [.044, .435], [.078, .406],
        [.026, .318], [0, .295], [-.055, .362]], front, .003, child ? p.skin : p.fold);
      const inner = [[.066, .422, .041], [.047, .387, .049], [-.004, .325, .052], [-.058, .263, .043]];
      const outer = [[-.063, .424, .045], [-.050, .389, .055], [-.008, .334, .056], [.05, .263, .056],
        [.087, .21, .054], [.127, .149, .050], [.138, .09, .042]];
      stroke(coat, inner, front, .009, p.fold);
      stroke(coat, inner.map(([x, y, w]) => [x, y, w * .72]), front, .014, p.light);
      stroke(coat, outer, front, .014, p.fold);
      stroke(coat, outer.map(([x, y, w]) => [x, y, w * .72]), front, .019, p.light);
      if (child) {
        for (const s of [-1, 1]) {
          stroke(coat, [[s * .131, .313, .002], [s * .138, .281, .006], [s * .138, .242, .002]],
            front, .003, '#d8dcd6');
        }
        stroke(coat, [[-.164, -.067, .006], [-.086, -.062, .005], [-.01, -.061, .005],
          [.097, -.064, .005], [.163, -.067, .006]], front, .004, '#cdd2ce');
        // A small embroidered sunrise and a woven maker tab on the jacket hem.
        ellipse(coat, .115, .309, .022, .024, front, .006, p.trim, 12);
        ellipse(coat, .115, .309, .015, .017, front, .009, '#f5eacb', 12);
        ellipse(coat, .116, .313, .0095, .009, front, .011, p.trim, 10);
        facePanel(coat, [[-.127, -.035], [-.101, -.035], [-.101, -.075], [-.127, -.073]], front, .006, '#3c454c');
        stroke(coat, [[-.122, -.058, .004], [-.108, -.051, .004]], front, .009, p.mark);
      } else {
        for (let i = 0; i < (boss ? 4 : 3); i++) {
          const y = .12 + i * .042;
          stroke(coat, [[-.142, y + .038, .01], [-.071, y, .014], [.010, y - .027, .01]], front, .012, p.light);
        }
        if (boss) {
          loft(coat, [[.347, .207, .143], [.372, .202, .142], [.427, .132, .101], [.449, .101, .08]], '#392d3b', 16);
          ellipse(coat, .113, .29, .041, .042, front, .014, p.trim, 12);
          ellipse(coat, .113, .29, .028, .028, front, .018, '#753647', 12);
          stroke(coat, [[.095, .289, .006], [.114, .305, .011], [.132, .29, .005]], front, .022, p.trim);
        }
      }
    } else if (kind === 'zombie') {
      loft(coat, rings, p.coat, 16);
      facePanel(coat, [[-.064, .422], [.067, .423], [.060, .301], [.013, .167],
        [-.021, .064], [-.070, .122], [-.1, .275]], front, .009, '#efc998');
      for (const y of [.162, .207, .252, .297, .34]) {
        stroke(coat, [[-.076, y, .010], [-.031, y - .008, .01], [.039, y - .005, .009]], front, .013, '#718782');
      }
      stroke(coat, [[-.065, .418, .025], [-.095, .355, .039], [-.102, .276, .029],
        [-.071, .15, .028], [-.032, .073, .013]], front, .019, p.fold);
      stroke(coat, [[.065, .42, .028], [.092, .354, .038], [.07, .276, .029], [.038, .163, .024]],
        front, .018, p.fold);
      facePanel(coat, [[.094, .304], [.155, .295], [.149, .265], [.093, .276]], front, .010, '#e7be91');
      stroke(coat, [[.107, .289, .004], [.144, .284, .005]], front, .015, '#764b53');
      for (const s of [-1, 1]) {
        facePanel(coat, [[s * .144, .019], [s * .185, -.04], [s * .154, -.127],
          [s * .121, -.065], [s * .095, -.082]], front, .009, p.coat);
      }
    } else if (brute) {
      loft(coat, rings, p.skin, 13);
      for (const s of [-1, 1]) {
        coat.ball(s * .090, .295, .087, .103, .078, .056, p.coat, [0, 0, s * -.13]);
        stroke(coat, [[s * .158, .296, .004], [s * .114, .267, .01], [s * .10, .239, .006],
          [s * .057, .215, .003]], front, .033, '#f4be72');
      }
      stroke(coat, [[-.16, .369, .064], [-.115, .295, .080], [-.035, .232, .075],
        [.045, .157, .065], [.119, .082, .055]], front, .046, '#634b48');
      stroke(coat, [[-.155, .373, .009], [-.105, .295, .011], [-.025, .231, .01],
        [.054, .155, .009], [.128, .081, .005]], front, .048, '#b28864');
      coat.ball(.017, .182, front(.017, .18) + .052, .027, .034, .012, '#dfb775', [0, 0, -.85]);
    }
    coat.finish();
  }

  function belt(node, kind) {
    const child = isChild(kind), boss = kind === 'boss';
    const paint = new Paint(node);
    const color = child ? '#fffaf1' : kind === 'zombie' ? '#463943' : kind === 'brute' ? '#705447' : boss ? '#292737' : '#994856';
    loft(paint, [[.034, .164, .121], [.042, .168, .125], [.084, .159, .122], [.092, .156, .118]], color, 24);
    loft(paint, [[.047, .167, .125], [.051, .166, .125]], child ? '#d1cbbf' : '#8b6860', 24);
    if (child || boss || kind === 'ninja') {
      const tone = child ? '#f3ebdf' : boss ? '#cba568' : '#bc606a';
      // Two belt ends, with a slight twist and tapered embroidered tips.
      panel(paint, [[.015, .078, .129], [-.02, .006, .146], [-.059, -.09, .152], [-.078, -.129, .158],
        [-.049, -.141, .169], [-.029, -.104, .167], [.018, .008, .161], [.042, .07, .149]], color);
      panel(paint, [[.025, .075, .139], [.043, .014, .157], [.077, -.057, .166], [.113, -.094, .167],
        [.134, -.074, .151], [.098, -.029, .148], [.073, .025, .144], [.057, .077, .139]], tone);
      paint.ball(.030, .061, .137, .034, .029, .030, tone, [0, .13, -.42]);
      if (boss) loft(paint, [[.080, .163, .125], [.087, .160, .123]], '#d0a666', 24);
    } else if (kind === 'brute') {
      paint.ball(0, .066, .135, .051, .043, .019, '#e5b96d');
      paint.ball(0, .066, .15, .034, .026, .008, '#514650');
    } else {
      paint.box(-.023, .060, .131, .047, .031, .011, '#d9b77e', [0, 0, -.09]);
    }
    paint.finish(child ? 'rank-belt' : '');
  }

  function arm(torso, kind, side) {
    const p = palettes[kind], child = isChild(kind), brute = kind === 'brute', boss = kind === 'boss';
    const tag = side < 0 ? 'L' : 'R';
    const shoulder = joint(torso, 'arm' + tag, side * .193, .348, 0);
    const elbow = joint(shoulder, 'elbow' + tag, 0, -.218, 0);
    const sleeve = new Paint(shoulder);
    const thickness = brute ? 1.21 : 1;
    const rings = [[-.225, .068, .076], [-.203, .077, .084], [-.132, .084, .093],
      [-.060, .091, .097], [-.010, .092, .092], [.035, .065, .070], [.049, .038, .043]];
    loft(sleeve, rings.map(([y, w, d]) => [y, w * thickness, d * thickness]), brute ? p.skin : p.coat, child ? 16 : 13);
    if (child) {
      const surf = frontOf(rings);
      stroke(sleeve, [[side * .062, -.104, .002], [side * .040, -.128, .006], [side * .014, -.143, .001]],
        surf, .004, '#d2d6d1');
    } else if (boss || brute) {
      for (let i = 0; i < 3; i++) {
        const y = .016 - i * .043, w = .110 - i * .009;
        loft(sleeve, [[y - .043, w, w * 1.04], [y - .034, w + .004, w * 1.06], [y, w * .9, w * .96],
          [y + .020, w * .62, w * .73]], brute ? (i % 2 ? '#647e90' : '#50677c') : (i % 2 ? '#623542' : '#86434b'), 12);
        if (boss) {
          loft(sleeve, [[y - .042, w + .001, w * 1.05], [y - .034, w + .005, w * 1.07]], p.trim, 12);
        }
      }
      if (brute) {
        sleeve.rod([side * .061, .028, -.019], [side * .125, .102, -.035], .039, .003, '#a2aba4', 6);
        sleeve.rod([side * .082, .004, .02], [side * .135, .047, .048], .027, .002, '#ddbc7e', 6);
      }
    } else if (kind === 'ninja') {
      loft(sleeve, [[-.151, .087, .095], [-.123, .087, .096]], p.light, 14);
    } else {
      sleeve.ball(side * .071, -.113, .051, .015, .034, .027, '#dcbf81');
    }
    sleeve.finish();

    const lower = new Paint(elbow);
    if (child || boss || kind === 'ninja') {
      const cuff = child ? -.141 : -.127;
      lower.ball(0, -.018, 0, .068, .068, .074, p.coat);
      loft(lower, [[cuff, .074, .078], [cuff + .014, .076, .080], [-.073, .071, .076],
        [-.022, .068, .074], [.010, .061, .065]], p.coat, 16);
      loft(lower, [[cuff + .007, .076, .080], [cuff + .012, .0765, .0805]], p.fold, 16);
      lower.ball(0, -.153, 0, .048, .054, .047, child ? p.skin : p.fold);
    } else {
      lower.ball(0, -.055, .006, brute ? .090 : .057, .106, brute ? .085 : .059, p.skin);
      if (brute) {
        for (const y of [-.107, -.13]) {
          loft(lower, [[y, .078, .074], [y + .017, .08, .078]], '#5a4950', 12);
        }
      } else {
        loft(lower, [[-.058, .061, .065], [-.042, .066, .067], [.012, .065, .068], [.037, .040, .04]], p.coat, 12);
      }
    }
    if (child) {
      // Shito-ryu tournament mitt with a contrasting thumb and hook-and-loop cuff.
      loft(lower, [[-.198, .053, .057], [-.185, .054, .057], [-.165, .048, .052]], p.trim, 14);
      lower.ball(0, -.218, .006, .069, .065, .074, p.trim, [.19, 0, 0]);
      lower.ball(-side * .045, -.209, .049, .028, .038, .027, p.trim, [.35, 0, side * .32]);
      lower.box(0, -.174, .054, .042, .015, .006, '#e8e4d4');
      lower.ball(side * .018, -.241, .058, .032, .010, .009, p.mark, [0, side * .25, side * .04]);
    } else {
      const fist = brute ? .081 : .060;
      lower.ball(0, -.201, .007, fist, fist * 1.1, fist * 1.05, kind === 'ninja' ? p.fold : p.skin);
      lower.ball(-side * fist * .65, -.192, .047, fist * .45, fist * .64, fist * .43, kind === 'ninja' ? p.fold : p.skin);
      if (kind === 'ninja' || boss) {
        for (let i = 0; i < 3; i++) {
          const y = -.126 - i * .017;
          loft(lower, [[y, .054, .061], [y + .009, .057, .064]], boss ? p.trim : '#8c8189', 12);
        }
      } else if (kind === 'zombie') {
        for (let i = 0; i < 3; i++) {
          lower.ball(-.031 + i * .026, -.247, .010 + i * .002, .015, .032 + i % 2 * .008, .020, p.skin);
        }
      }
    }
    lower.finish();
    return shoulder;
  }

  function leg(hips, kind, side) {
    const p = palettes[kind], child = isChild(kind), brute = kind === 'brute', boss = kind === 'boss';
    const tag = side < 0 ? 'L' : 'R';
    const hip = joint(hips, 'leg' + tag, side * .108, .016, 0);
    const knee = joint(hip, 'knee' + tag, 0, -.291, 0);
    const ankle = joint(knee, 'foot' + tag, 0, -.265, 0);
    const thigh = new Paint(hip);
    const rings = [[-.293, .077, .082], [-.235, .086, .092], [-.167, .093, .102],
      [-.080, .102, .109], [-.012, .103, .108], [.043, .084, .09]];
    loft(thigh, rings, p.trousers, child ? 16 : 13);
    if (boss) {
      loft(thigh, [[-.231, .107, .115], [-.207, .111, .116], [.014, .122, .135]], '#542f40', 12);
      loft(thigh, [[-.223, .111, .115], [-.212, .112, .116]], '#c39460', 12);
    }
    const front = frontOf(rings);
    stroke(thigh, [[side * .071, -.106, .003], [side * .062, -.16, .007],
      [side * .039, -.202, .003]], front, .003, child ? '#cbd2cd' : p.fold);
    thigh.finish();
    const shin = new Paint(knee);
    shin.ball(0, -.008, 0, .079, .067, .083, p.trousers);
    const cuff = child ? -.224 : -.194;
    const lowerRings = [[cuff, .073, .069], [cuff + .016, .076, .076], [cuff + .052, .071, .072],
      [-.104, .078, .083], [-.040, .081, .083], [.015, .075, .077]];
    loft(shin, lowerRings, p.trousers, 15);
    if (child) {
      loft(shin, [[cuff + .008, .075, .074], [cuff + .015, .0765, .0765]], '#c5cfca', 15);
      shin.ball(0, -.24, 0, .047, .050, .048, p.skin);
    } else {
      const boot = brute ? '#564c51' : p.fold;
      loft(shin, [[-.265, .058, .055], [-.20, .061, .061], [-.123, .071, .067]], boot, 14);
      for (let i = 0; i < 3; i++) {
        const y = -.14 - .026 * i;
        loft(shin, [[y, .071 - i * .002, .068 - i * .002], [y + .010, .072 - i * .002, .07 - i * .002]],
          boss ? p.trim : kind === 'ninja' ? '#676176' : '#897270', 12);
      }
    }
    shin.finish();
    const foot = new Paint(ankle);
    if (child) {
      foot.ball(0, -.017, .035, .057, .044, .083, p.skin);
      foot.ball(0, -.030, .085, .06, .031, .062, p.skin);
      for (let i = 0; i < 4; i++) {
        const x = side * (-.039 + i * .022);
        foot.ball(x, -.032, .127 - i * .007, .020 - .0015 * i, .019 - .002 * i, .024, p.skin);
      }
    } else {
      const tone = brute ? '#51454b' : '#373440';
      foot.ball(0, -.015, .047, .069, .055, .121, tone, [-.04, 0, 0]);
      foot.ball(0, -.045, .055, .072, .020, .12, '#2a2d38');
      if (boss || brute) foot.box(0, .005, .109, .086, .026, .047, boss ? p.trim : '#a58f75', [-.17, 0, 0]);
    }
    foot.finish();
  }

  function capeShoulders(node) {
    const paint = new Paint(node);
    function cloth(t, u, lift = 0) {
      const width = .215 + .075 * t;
      const folds = Math.cos(u * Math.PI * 3) * (.018 + .01 * t);
      return [u * width, -.51 * t + .027 * u * u - .016 * t * Math.cos(u * Math.PI * 2),
        -.092 - .14 * t - folds + .073 * u * u - lift];
    }
    for (const [a, b, tint, offset] of [[0, 1, '#6b3445', 0], [.86, .885, '#c99b62', .002],
      [.94, .972, '#d4a568', .002]]) {
      const positions = [], indices = [];
      for (let j = 0; j <= 5; j++) {
        for (let i = 0; i <= 16; i++) {
          positions.push(...cloth(a + (b - a) * j / 5, 2 * i / 16 - 1, offset));
          if (i && j) {
            const k = i + j * 17;
            indices.push(k - 18, k - 17, k - 1, k - 17, k, k - 1);
          }
        }
      }
      const shape = surface(positions, indices);
      paint.add(shape, tint);
      shape.dispose();
    }
    paint.finish();
  }

  function human(kind) {
    const root = joint(null, '');
    const size = joint(root, 'scale');
    const motion = joint(size, 'motion');
    const facing = joint(motion, 'turn');
    const hips = joint(facing, 'hips', 0, .609, 0);
    const torso = joint(hips, 'torso');
    const heavy = kind === 'brute', boss = kind === 'boss';
    if (heavy) {
      torso.scale.set(1.38, 1.04, 1.22);
      hips.scale.set(1.09, 1, 1.05);
    } else if (boss) torso.scale.set(1.19, 1.04, 1.09);
    else if (kind === 'zombie') torso.scale.set(.95, 1.04, .96);
    abdomen(torso, kind);
    belt(torso, kind);
    const head = joint(torso, 'head', 0, .429, 0);
    if (kind === 'yuki') head.scale.set(1.055, 1.04, 1.045);
    if (heavy) head.scale.set(.98, 1.02, 1.05);
    const neck = new Paint(head);
    neck.ball(0, .03, -.008, .067, .082, .065, kind === 'ninja' ? '#363446' : palettes[kind].skin);
    if (isChild(kind)) childFace(neck, kind);
    else if (kind === 'zombie') zombieFace(neck);
    else if (kind === 'ninja') ninjaFace(neck);
    else heavyFace(neck, kind);
    neck.finish();
    if (kind === 'yuki') {
      const pony = joint(head, 'tail', -.051, .247, -.191);
      const hair = new Paint(pony);
      hair.ball(0, -.025, -.042, .064, .084, .048, '#3c2e2c', [.24, 0, 0]);
      hair.ball(-.009, -.106, -.075, .046, .085, .041, '#48332c', [.10, 0, -.10]);
      hair.ball(-.018, -.172, -.074, .030, .049, .029, '#392b2b', [-.26, 0, -.10]);
      hair.ball(0, -.064, -.053, .049, .014, .039, '#8d434a');
      hair.finish();
    }
    if (kind === 'ninja') {
      const tail = joint(head, 'tail', 0, .337, -.202);
      const fabric = new Paint(tail);
      panel(fabric, [[-.02, .013, .021], [-.051, .052, -.087], [-.074, .045, -.18], [-.107, -.014, -.261],
        [-.068, -.004, -.233], [-.046, .021, -.163], [-.015, .008, -.073], [.01, -.006, .014]], '#b45263');
      panel(fabric, [[.005, .018, .01], [.053, -.028, -.075], [.063, -.121, -.148], [.037, -.154, -.17],
        [.028, -.069, -.119], [.013, -.027, -.06], [-.012, -.009, 0]], '#a14659');
      fabric.finish();
    }
    if (boss) capeShoulders(joint(torso, 'tail', 0, .399, -.002));
    for (const side of [-1, 1]) {
      arm(torso, kind, side);
      leg(hips, kind, side);
    }
    sizeToHeight(size, kind);
    return root;
  }

  function sizeToHeight(group, kind) {
    const bounds = new T.Box3().setFromObject(group, true);
    const scale = heights[kind] / (bounds.max.y - bounds.min.y);
    group.scale.setScalar(scale);
    group.position.y = -bounds.min.y * scale;
  }

  function supportOf(geometry) {
    if (supportPoints.has(geometry)) return supportPoints.get(geometry);
    const p = geometry.attributes.position.array;
    const selected = new Set();
    // Extremes in these directions approximate the convex hull of a rigid
    // part. Grounding a tilted boot or a fallen figure costs a few dot products.
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
      if (!x && !y && !z) continue;
      let best = -Infinity, index = 0;
      for (let i = 0; i < p.length; i += 3) {
        const dot = x * p[i] + y * p[i + 1] + z * p[i + 2];
        if (dot > best) { best = dot; index = i; }
      }
      selected.add(index);
    }
    const points = [];
    for (const index of selected) points.push(p[index], p[index + 1], p[index + 2]);
    supportPoints.set(geometry, points);
    return points;
  }

  function groundContacts(joints) {
    const all = [], feet = [];
    joints.motion.traverse(node => {
      if (!node.isMesh) return;
      const chain = [];
      for (let n = node; n !== joints.scale; n = n.parent) chain.unshift(n);
      const probe = { chain, points: supportOf(node.geometry) };
      all.push(probe);
      if (/^(foot|fore|hind)[LR]$/.test(node.parent.name)) feet.push(probe);
    });
    return { all, feet, matrix: new T.Matrix4(), floor: -joints.scale.position.y / joints.scale.scale.y };
  }

  function groundPose(r, fallen) {
    const contact = r.contact;
    let lowest = Infinity;
    for (const { chain, points } of fallen ? contact.all : contact.feet) {
      const matrix = contact.matrix.identity();
      for (const node of chain) {
        node.updateMatrix();
        matrix.multiply(node.matrix);
      }
      const m = matrix.elements;
      for (let i = 0; i < points.length; i += 3) {
        lowest = Math.min(lowest, m[1] * points[i] + m[5] * points[i + 1] + m[9] * points[i + 2] + m[13]);
      }
    }
    r.joints.motion.position.y += contact.floor - lowest;
  }

  function corgiEar(head, side, fur, pale) {
    const tag = side < 0 ? 'L' : 'R';
    const ear = joint(head, 'ear' + tag, side * .079, .172, -.015);
    const paint = new Paint(ear);
    const rim = [[-.046, -.022], [-.052, .031], [-.031, .098], [.009, .153],
      [.035, .173], [.055, .173], [.069, .147], [.075, .107], [.069, .044], [.046, -.012], [.006, -.031]];
    const front = rim.map(([x, y]) => [side * x, y, .021 + y * .072]);
    const back = rim.map(([x, y]) => [side * x, y, -.018 + y * .12]);
    panel(paint, front, pale);
    panel(paint, back.slice().reverse(), fur);
    for (let i = 0; i < front.length; i++) {
      const j = (i + 1) % front.length;
      panel(paint, [back[i], back[j], front[j], front[i]], fur);
    }
    const inner = [[-.034, -.002], [-.039, .035], [-.017, .092], [.022, .143],
      [.045, .154], [.058, .129], [.06, .088], [.049, .038], [.030, .008], [.002, -.010]];
    panel(paint, inner.map(([x, y]) => [side * x, y, .025 + y * .072]), '#e6ad9f');
    panel(paint, [[-.024, .014], [-.010, .065], [.017, .103], [.026, .095], [.004, .044], [.011, .010]]
      .map(([x, y]) => [side * x, y, .029 + y * .072]), '#ca8c86');
    paint.finish();
  }

  function corgi(kind) {
    const root = joint(null, '');
    const size = joint(root, 'scale');
    const motion = joint(size, 'motion');
    const turn = joint(motion, 'turn');
    const hips = joint(turn, 'hips', 0, .019, 0);
    const shuki = kind === 'shuki';
    const fur = shuki ? '#dfaa69' : '#d8a366';
    const honey = shuki ? '#efba7b' : '#e4b171';
    const pale = '#fff1d8', sock = '#ffecd4';
    const torso = new Paint(hips);
    torso.ball(0, .168, -.024, .141, .131, .255, fur, [.05, 0, 0]);
    torso.ball(0, .123, -.018, .132, .091, .223, pale);
    torso.ball(0, .187, -.13, .14, .125, .153, fur);
    torso.ball(0, .196, .102, .137, .158, .138, pale, [-.21, 0, 0]);
    // Broken tufts keep the white bib and trousers readable at arcade scale.
    for (const side of [-1, 1]) {
      torso.ball(side * .100, .180, .100, .041, .080, .078, pale, [0, 0, side * .22]);
      torso.rod([side * .083, .169, .187], [side * .112, .108, .166], .027, .002, pale, 6);
      torso.rod([side * .093, .25, .111], [side * .149, .208, .100], .042, .004, pale, 7);
    }
    const collar = shuki ? '#356bca' : '#c9433e';
    function collarPoint(a, dy, outset = 0) {
      return [(.146 + outset) * Math.sin(a), .245 - .047 * Math.cos(a) + dy,
        .115 + (.151 + outset) * Math.cos(a)];
    }
    for (const [low, high, tint, outset] of [[-.015,.016,collar,0],[-.013,-.009,shuki ? '#84a5df' : '#eb8176',.0015]]) {
      const points = [], indices = [], sides = 28;
      for (let i = 0; i < sides; i++) {
        const a = TAU * i / sides;
        points.push(...collarPoint(a, low, outset), ...collarPoint(a, high, outset));
        const n = 2 * ((i + 1) % sides), k = 2 * i;
        indices.push(k, n, k + 1, n, n + 1, k + 1);
      }
      const shape = surface(points, indices);
      torso.add(shape, tint);
      shape.dispose();
    }
    const tag = collarPoint(-.78, -.012, .006);
    torso.ball(tag[0], tag[1], tag[2], .009, .013, .009, '#ab8547');
    torso.ball(tag[0], tag[1] - .022, tag[2], .020, .023, .009, '#f2cb7b', [0, -.78, .12]);
    torso.finish();
    const head = joint(hips, 'head', 0, .222, .147);
    const h = new Paint(head);
    const headRings = [[-.017, .066, .069, 0, .008], [.014, .097, .092, 0, .017],
      [.061, .128, .113, 0, .017], [.111, .133, .122, 0, .002],
      [.159, .117, .104, 0, -.004], [.193, .087, .077, 0, -.011], [.207, .037, .047, 0, -.01]];
    const front = frontOf(headRings);
    loft(h, headRings, honey, 22);
    for (const side of [-1, 1]) {
      h.ball(side * .087, .045, .045, .047, .051, .068, pale, [0, 0, -side * .30]);
      h.rod([side * .099, .055, .047], [side * .145, .021, .025], .031, .004, pale, 7);
    }
    const blaze = !shuki ?
      [[-.013,.187],[.003,.165],[.012,.125],[.019,.08],[.047,.047],[.036,.023],[-.035,.021],
        [-.047,.046],[-.021,.083],[-.012,.127],[-.008,.159]] :
      [[-.015,.2],[.015,.195],[.035,.168],[.033,.138],[.024,.107],[.038,.078],[.061,.047],
        [.041,.022],[-.043,.022],[-.062,.050],[-.035,.084],[-.024,.121],[-.034,.149],[-.031,.177]];
    facePanel(h, blaze, front, .007, pale);
    for (const side of [-1, 1]) {
      const x = side * .071, y = .10, z = front(x, y);
      h.ball(x, y, z + .002, .026, .030, .017, '#594936', [0, side * .52, -side * .13]);
      h.ball(x, y + .001, z + .010, .019, .024, .014, '#26252c', [0, side * .48, -side * .09]);
      h.ball(x + .004, y + .012, z + .023, .0055, .006, .0035, '#fff7df');
      h.ball(side * .079, .137, front(side * .079, .137), .019, .009, .012, '#efc38a', [0, side * .38, side * -.08]);
    }
    h.ball(0, .016, .118, .061, .037, .073, '#5a3c37', [.12, 0, 0]);
    h.ball(0, .044, .108, .076, .058, .098, pale, [.06, 0, 0]);
    h.ball(0, .054, .193, .042, .026, .030, '#302b2c', [-.22, 0, 0]);
    h.ball(-.012, .069, .210, .014, .005, .005, '#766765');
    for (const side of [-1, 1]) {
      h.ball(side * .025, .053, .210, .006, .005, .006, '#211e23');
      h.ball(side * .047, .040, .177, .004, .003, .004, '#9b8876');
    }
    h.finish();
    const jaw = joint(head, 'jaw', 0, .017, .081);
    const muzzle = new Paint(jaw);
    muzzle.ball(0, -.009, .040, .058, .033, .073, '#f9e9cf', [.12,0,0]);
    muzzle.ball(0, -.002, .084, .028, .011, .027, '#d99387');
    muzzle.finish();
    corgiEar(head, -1, fur, pale);
    corgiEar(head, 1, fur, pale);
    const tail = joint(hips, 'tail', 0, .218, -.252);
    const tailFur = new Paint(tail);
    tailFur.ball(0, .018, -.032, .045, .047, .059, fur, [-.4,0,0]);
    tailFur.ball(0, .037, -.061, .030, .030, .035, pale, [-.4,0,0]);
    tailFur.finish();
    for (const side of [-1,1]) {
      for (const frontLeg of [false, true]) {
        const name = (frontLeg ? 'fore' : 'hind') + (side < 0 ? 'L' : 'R');
        const leg = joint(hips, name, side * .091, .13, frontLeg ? .125 : -.154);
        const foot = new Paint(leg);
        foot.ball(0, -.034, 0, frontLeg ? .041 : .052, .074, .051, frontLeg ? pale : fur, [frontLeg ? 0 : .18, 0, 0]);
        foot.ball(0, -.089, .008, .036, .047, .042, sock);
        foot.ball(0, -.113, .024, .040, .025, .053, sock);
        for (let i = 0; i < 3; i++) {
          foot.ball((i - 1) * .021, -.116, .057 - .006 * Math.abs(i - 1), .015, .015, .018, pale);
        }
        foot.finish();
      }
    }
    sizeToHeight(size, kind);
    return root;
  }

  const clamp01 = value => Math.max(0, Math.min(1, value));
  function smooth(start, end, t) {
    const u = clamp01((t - start) / (end - start));
    return u * u * (3 - 2 * u);
  }
  const windowWeight = (t, start, peak, release, finish) => smooth(start, peak, t) * (1 - smooth(release, finish, t));
  const mix = (a, b, t) => a + (b - a) * t;

  function dogPose(r, action, phase, t, moving) {
    const j = r.joints;
    const assist = action === 'assist' || action === 'punch' || action === 'kick';
    const bound = action === 'walk' || assist ? 1 : moving;
    const speed = assist ? 19 : 14;
    const gait = t * speed + (r.kind === 'shuki' ? .36 : 1.4);
    const swing = Math.sin(gait) * .72 * bound;
    const leap = assist ? Math.sin(phase * Math.PI) : 0;
    j.turn.rotation.y = 1.03 + Math.sin(t * 2.1) * .025;
    j.motion.position.set(0, Math.abs(Math.cos(gait)) * .035 * bound + leap * .09, 0);
    j.motion.rotation.set(Math.cos(gait) * .065 * bound - leap * .13, 0, 0);
    j.foreL.rotation.x = -swing - leap * .58;
    j.foreR.rotation.x = swing - leap * .58;
    j.hindR.rotation.x = -swing * .85 + leap * .20;
    j.hindL.rotation.x = swing * .85 + leap * .20;
    j.head.rotation.set(Math.sin(gait) * .075 * bound - leap * .24, -.21 + .08 * Math.sin(t * 1.8),
      .035 * Math.sin(t * 2.2) * (1 - bound));
    j.jaw.rotation.x = .015 + .07 * bound + .32 * leap;
    const earBounce = Math.cos(gait) * .17 * bound + Math.sin(t * 2.2) * .034;
    j.earL.rotation.set(-earBounce, -.08, .12);
    j.earR.rotation.set(-earBounce * .83, .13, -.10);
    j.tail.rotation.set(.18, Math.sin(t * (assist ? 21 : 13)) * .59, 0);
    if (action === 'down') {
      j.motion.rotation.z = 1.23 * smooth(0, .72, phase);
      j.motion.position.y = .03 * smooth(0, .72, phase);
    }
  }

  function armAngles(j, side, shoulderX, shoulderZ, bend, twist = 0) {
    const arm = side < 0 ? j.armL : j.armR;
    const elbow = side < 0 ? j.elbowL : j.elbowR;
    arm.rotation.set(shoulderX, twist, shoulderZ, 'YXZ');
    elbow.rotation.set(bend, side * -.055, side * -.085);
  }

  function legAngles(j, side, thigh, knee, spread, foot = 0) {
    const hip = side < 0 ? j.legL : j.legR;
    const shin = side < 0 ? j.kneeL : j.kneeR;
    const ankle = side < 0 ? j.footL : j.footR;
    hip.rotation.set(thigh, side * .065, side * spread, 'YXZ');
    shin.rotation.set(knee, 0, 0);
    ankle.rotation.set(foot, side * .065, 0);
  }

  function humanPose(r, action, phase, t, moving, variant) {
    const j = r.joints, kind = r.kind;
    const zombie = kind === 'zombie', heavy = kind === 'brute', boss = kind === 'boss', yuki = kind === 'yuki';
    const beat = Math.sin(t * (yuki ? 3.9 : zombie ? 2.25 : 3.45) + r.offset);
    const gait = t * (zombie ? 6.4 : heavy ? 7.2 : yuki ? 11.9 : 10.5) + r.offset;
    const stride = action === 'walk' ? 1 : (action === 'idle' ? moving : 0);
    const swing = Math.sin(gait) * stride;
    const angle = zombie ? .86 : heavy ? .65 : .79;
    j.motion.position.set(0, beat * .008 + Math.abs(Math.cos(gait)) * .019 * stride, 0);
    j.motion.rotation.set(0, 0, 0);
    j.turn.rotation.y = angle;
    j.hips.position.set(0, .599 - stride * .018, 0);
    j.hips.rotation.set(0, swing * .07, beat * .013);
    j.torso.rotation.set((zombie ? .16 : .022) + stride * .085, -swing * .13, zombie ? -.038 : .008);
    j.head.rotation.set((zombie ? -.07 : -.025) + beat * .027, (zombie ? -.16 : -.27) + swing * .077, zombie ? .10 : -.023);
    const leadArm = zombie ? -1.14 : heavy ? -.50 : -.73;
    const rearArm = zombie ? -.92 : heavy ? -.34 : -.42;
    const bend = zombie ? -.19 : heavy ? -.88 : -1.34;
    armAngles(j, -1, leadArm + swing * .48 + beat * .035, -.18, bend - beat * .033, .07);
    armAngles(j, 1, rearArm - swing * .48 - beat * .027, .23, bend - .18 + beat * .03, -.14);
    legAngles(j, -1, -.27 - .59 * swing, .23 + .48 * Math.max(0, -swing), .22, -.07 + .14 * swing);
    legAngles(j, 1, .16 + .59 * swing, .13 + .48 * Math.max(0, swing), .20, -.10 - .14 * swing);
    if (j.tail) {
      if (boss) j.tail.rotation.set(-.04 - .09 * stride - .016 * beat, .03 * beat, .013 * swing);
      else j.tail.rotation.set(.12 * swing + .07 * beat, .09 * Math.sin(t * 3.2), yuki ? .07 * beat : .15 * beat);
    }
    if (action === 'idle' || action === 'walk') return;

    if (action === 'punch' || action === 'assist') {
      const wind = windowWeight(phase, 0, .13, .15, .34);
      const strike = windowWeight(phase, .12, .36, .51, 1);
      const side = variant % 2 ? -1 : 1;
      const uppercut = variant % 3 === 2;
      j.turn.rotation.y += .34 * strike - .14 * wind;
      j.hips.rotation.y = side * (.10 * wind - .15 * strike);
      j.torso.rotation.y = -side * (.25 * wind - .34 * strike);
      j.torso.rotation.x += .11 * strike + .08 * wind;
      j.hips.position.y -= wind * .043;
      j.motion.position.x += .104 * strike - .022 * wind;
      j.head.rotation.y -= .12 * strike;
      armAngles(j, side, -.43 + .38 * wind - (uppercut ? 1.71 : 1.15) * strike,
        side * (.19 + .29 * wind - .11 * strike), -1.29 - .43 * wind + (uppercut ? .47 : 1.24) * strike, side * -.13);
      armAngles(j, -side, -.49 + strike * .33, -side * (.18 + .18 * strike), -1.56 - strike * .20, side * .13);
      if (heavy) j.motion.rotation.z = -.065 * strike;
      if (j.tail) j.tail.rotation.x -= (boss ? .12 : .25) * strike;
    } else if (action === 'kick') {
      const chamber = windowWeight(phase, 0, .19, .64, 1);
      const kick = windowWeight(phase, .20, .41, .58, .79);
      const side = variant % 2 ? -1 : 1;
      j.turn.rotation.y += .48 * chamber;
      j.motion.position.x += .107 * kick;
      j.hips.position.y -= .015 * chamber;
      j.torso.rotation.x = -.24 * chamber - .12 * kick;
      j.torso.rotation.z = side * .16 * chamber;
      j.head.rotation.y = -.31 - kick * .15;
      legAngles(j, side, -.13 - 1.62 * chamber - .25 * kick, .13 + 1.84 * chamber - 1.86 * kick,
        .15 + .07 * chamber, -.14 - .52 * kick);
      legAngles(j, -side, -.07 + .08 * chamber, .11 + .02 * chamber, .11, -.07);
      armAngles(j, side, -.29 + .42 * chamber, side * (.2 + .28 * chamber), -1.44);
      armAngles(j, -side, -.48 - .23 * chamber, -side * (.19 + .14 * chamber), -1.46);
      if (j.tail) j.tail.rotation.x -= .18 * kick;
    } else if (action === 'jump') {
      const tuck = .29 + .71 * Math.sin(phase * Math.PI);
      j.torso.rotation.x = -.06 + .10 * tuck;
      j.hips.rotation.z = -.037;
      legAngles(j, -1, -1.04 * tuck, 1.16 * tuck, .18, -.25);
      legAngles(j, 1, -.46 * tuck, 1.46 * tuck, .17, .15);
      armAngles(j, -1, -.64 - tuck * .46, -.23 - .40 * tuck, -1.06);
      armAngles(j, 1, -.14 - tuck * .35, .26 + .42 * tuck, -1.40);
      if (j.tail) j.tail.rotation.x += .23 * tuck;
    } else if (action === 'guard' || action === 'windup') {
      const wind = action === 'windup';
      const strength = wind ? .42 + .58 * clamp01(phase) : 1;
      j.hips.position.y -= (wind ? .062 : .046) * strength;
      j.torso.rotation.x = (wind ? -.12 : .16) * strength;
      j.torso.rotation.y = (wind ? -.42 : -.12) * strength;
      j.head.rotation.x = .04;
      legAngles(j, -1, -.32, .48, .21, -.15);
      legAngles(j, 1, -.17, .43, .22, -.16);
      if (wind) {
        armAngles(j, -1, -.87, -.27, -1.08);
        armAngles(j, 1, .34, .48, -1.63, -.16);
      } else {
        armAngles(j, -1, -.91, -.045, -1.47, .10);
        armAngles(j, 1, -.96, .02, -1.55, -.16);
      }
    } else if (action === 'hurt') {
      const recoil = (1 - smooth(.20, 1, phase)) * (.85 + .15 * Math.sin(phase * Math.PI * 2));
      j.motion.position.x -= .070 * recoil;
      j.hips.position.y -= .054 * recoil;
      j.torso.rotation.x = -.34 * recoil;
      j.torso.rotation.z = .13 * recoil;
      j.head.rotation.x = -.36 * recoil;
      armAngles(j, -1, -.23, -.23 - .50 * recoil, -1.15);
      armAngles(j, 1, -.14, .28 + .46 * recoil, -.80);
      legAngles(j, -1, -.30, .48, .15, -.17);
      legAngles(j, 1, -.16, .39, .17, -.12);
    } else if (action === 'down') {
      const fall = smooth(0, .81, phase);
      j.motion.rotation.set(-.20 * fall, 0, 1.31 * fall);
      j.motion.position.y = .045 * fall;
      j.hips.position.y -= .13 * fall;
      j.torso.rotation.x = -.33 * fall;
      j.head.rotation.z = -.16;
      armAngles(j, -1, -.48, -.34 - .41 * fall, -.62);
      armAngles(j, 1, -.06, .69, -.40);
      legAngles(j, -1, -.38 * fall, .57 * fall, .18, -.15);
      legAngles(j, 1, .11, .20, .23, -.10);
    } else if (action === 'win') {
      const bounce = .5 + .5 * beat;
      j.turn.rotation.y = mix(angle, .24, .9);
      j.motion.position.y = bounce * .036;
      j.head.rotation.set(-.10 + beat * .045, -.09, beat * .08);
      j.torso.rotation.z = beat * .04;
      armAngles(j, -1, -.30, -2.48 - bounce * .13, -.47);
      armAngles(j, 1, -.34, 2.47 + bounce * .17, -.50);
    }
  }

  function create(kind) {
    if ((isChild(kind) || window.YR.foes?.[kind]) && window.YR.IllustratedFighters) return window.YR.IllustratedFighters.create(kind);
    if (!kinds.includes(kind)) throw new Error('Unknown Yokohama Rumble fighter: ' + kind);
    const dog = kind === 'shuki' || kind === 'taco';
    if (!templates.has(kind)) templates.set(kind, dog ? corgi(kind) : human(kind));
    const model = templates.get(kind).clone(true);
    const joints = {};
    let beltMaterial;
    model.traverse(node => {
      if (node.isGroup && node.name) joints[node.name] = node;
      if (node.name === 'rank-belt') {
        beltMaterial = solid.clone();
        node.material = beltMaterial;
        // The body geometry is shared. Only the color uniform belongs to this fighter.
      }
    });
    model.name = kind;
    model.userData.kind = kind;
    model.userData.height = heights[kind];
    model.userData.dispose = () => {
      if (!rigs.has(model)) return;
      if (beltMaterial) beltMaterial.dispose();
      rigs.delete(model);
    };
    rigs.set(model, { kind, dog, joints, beltMaterial, contact: groundContacts(joints), offset: kinds.indexOf(kind) * .71 });
    pose(model, { action: 'idle', time: 0 });
    return model;
  }

  function pose(model, state = {}) {
    if (model.userData.illustrated) return window.YR.IllustratedFighters.pose(model, state);
    const r = rigs.get(model);
    if (!r) return;
    const action = state.action || 'idle';
    const phase = clamp01(state.phase || 0), t = state.time || 0;
    const moving = clamp01(state.moving || 0);
    if (r.dog) dogPose(r, action, phase, t, moving);
    else humanPose(r, action, phase, t, moving, state.variant || 0);
    if (action !== 'jump' && action !== 'win' && !(r.dog && action === 'assist')) {
      groundPose(r, action === 'down');
    }
  }

  function setBelt(model, color) {
    if (model.userData.illustrated) return window.YR.IllustratedFighters.setBelt(model, color);
    const r = rigs.get(model);
    if (r && r.beltMaterial) r.beltMaterial.color.set(color);
  }

  window.YR = window.YR || {};
  window.YR.Fighters = { create, pose, setBelt };
})();
