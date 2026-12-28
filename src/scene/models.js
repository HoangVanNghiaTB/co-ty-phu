import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, ...extra });

export function add(parent, geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const lathe = (points, n) => new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(...p)), n);

// Một vật liệu chung cho mọi mô hình: màu nằm trong từng đỉnh.
const SHARED = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, side: THREE.DoubleSide });

// Viền mực như tranh khắc gỗ: vẽ thêm mặt sau của vật, phình ra một chút, nên vật nào cũng tách khỏi nền.
const OUTLINE = new THREE.MeshBasicMaterial({ color: '#2A2522', side: THREE.BackSide });
OUTLINE.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 swell;')
    .replace('#include <begin_vertex>', 'vec3 transformed = position + swell * 0.024;');
};

/** Hướng phình ở mỗi đỉnh: trung bình các mặt cùng chung điểm đó, để viền liền ở góc cạnh. */
function addSwell(g) {
  const { position: p, normal } = g.attributes;
  const sums = new Map();
  const key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    if (!sums.has(k)) sums.set(k, new THREE.Vector3());
    sums.get(k).add(n.fromBufferAttribute(normal, i));
  }
  for (const v of sums.values()) v.normalize();
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) sums.get(key(i)).toArray(out, i * 3);
  g.setAttribute('swell', new THREE.BufferAttribute(out, 3));
}
export function outline(mesh) {
  if (!mesh.geometry.attributes.swell) addSwell(mesh.geometry);
  mesh.add(new THREE.Mesh(mesh.geometry, OUTLINE));
  return mesh;
}

/** Gộp cả nhóm thành một mesh duy nhất, để điện thoại chỉ tốn một lượt vẽ. */
export function bake(group) {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const parts = [];
  group.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.applyMatrix4(inverse.clone().multiply(m.matrixWorld));
    const n = g.attributes.position.count;
    const { r, g: green, b } = m.material.color;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([r, green, b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.clearGroups();
    addSwell(g);
    parts.push(g);
  });
  const mesh = new THREE.Mesh(mergeGeometries(parts), SHARED);
  mesh.castShadow = mesh.receiveShadow = true;
  return outline(mesh);
}

/** Mái cong bốn góc hất lên, kiểu đình chùa. */
export function curvedRoof(half, height, lift) {
  const R = half * Math.SQRT2;
  const profile = [[1, 0], [0.8, 0.12], [0.55, 0.36], [0.3, 0.68], [0.06, 1]].map(([r, y]) => [r * R, y * height]);
  const g = lathe(profile, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const r = Math.hypot(x, z);
    const isCorner = Math.abs(Math.abs(x) - Math.abs(z)) < r * 0.1;
    if (isCorner) p.setY(i, p.getY(i) + lift * (r / R) ** 4);
    else { p.setX(i, x * 0.68); p.setZ(i, z * 0.68); }
  }
  g.computeVertexNormals();
  return g;
}

export function createPagoda() {
  const g = new THREE.Group();
  const wood = mat('#A65A30'), red = mat('#D93A2B'), stone = mat('#D2CBBB');
  const tile = mat('#E0492F', { side: THREE.DoubleSide }), gold = mat('#F5B31F');
  add(g, cyl(0.24, 0.28, 0.95, 14), stone, 0, 0.45);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    add(g, box(0.09, 0.75, 0.09), wood, Math.cos(a) * 0.38, 0.72, Math.sin(a) * 0.38, Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75);
  }
  add(g, box(1.5, 0.1, 1.5), wood, 0, 1);
  add(g, box(0.95, 0.6, 0.95), mat('#EFB45E'), 0, 1.35);
  add(g, box(0.34, 0.46, 0.02), red, 0, 1.3, 0.485);
  for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) add(g, cyl(0.045, 0.045, 0.62, 8), red, x, 1.35, z);
  for (const s of [-1, 1]) { add(g, box(1.4, 0.05, 0.05), red, 0, 1.2, s * 0.68); add(g, box(0.05, 0.05, 1.4), red, s * 0.68, 1.2, 0); }
  add(g, curvedRoof(1.02, 0.72, 0.22), tile, 0, 1.6);
  add(g, new THREE.SphereGeometry(0.09, 8, 6), gold, 0, 2.36);
  // cầu thang ra bờ hồ
  for (let i = 0; i < 7; i++) add(g, box(0.5, 0.07, 0.17), stone, 0, 0.94 - i * 0.12, 0.84 + i * 0.16);
  return g;
}

export function createPond() {
  const g = new THREE.Group();
  add(g, lathe([[1.98, 0], [2, 0.2], [2.2, 0.2], [2.25, 0]], 40), mat('#D2CBBB', { side: THREE.DoubleSide }));
  const water = add(g, new THREE.CircleGeometry(1.99, 40), new THREE.MeshStandardMaterial({ color: '#38AEB8', roughness: 0.2, metalness: 0.1 }), 0, 0.09, 0, -Math.PI / 2);
  water.castShadow = false;
  const leaf = mat('#5DB04F', { side: THREE.DoubleSide }), pink = mat('#FF8FB3', { side: THREE.DoubleSide }), gold = mat('#E0A526');
  const petal = new THREE.ConeGeometry(0.055, 0.2, 4);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 1.02 + ((i * 7) % 10) * 0.085;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (Math.abs(x) < 0.42 && z > 0) continue;
    const s = 0.13 + (i % 4) * 0.025;
    add(g, new THREE.CircleGeometry(s, 9, 0.3, 5.8), leaf, x, 0.105 + (i % 3) * 0.006, z, -Math.PI / 2, 0, a).castShadow = false;
    if (i % 3 === 0) {
      const f = new THREE.Group(); f.position.set(x, 0.14, z); g.add(f);
      for (let k = 0; k < 7; k++) {
        const b = (k / 7) * Math.PI * 2;
        const m = add(f, petal, pink, Math.cos(b) * 0.07, 0.07, Math.sin(b) * 0.07);
        m.rotation.set(Math.sin(b) * 0.55, 0, -Math.cos(b) * 0.55);
      }
      add(f, new THREE.SphereGeometry(0.04, 6, 5), gold, 0, 0.09);
    }
  }
  return g;
}

/** Bốn quân cờ, mặt trước hướng về +z. */
const TOKENS = {
  nonla(g, color) {
    add(g, lathe([[0.19, 0], [0.13, 0.22], [0.08, 0.36], [0, 0.38]], 10), mat(color), 0, 0.06);
    add(g, new THREE.SphereGeometry(0.095, 10, 8), mat('#E8B98C'), 0, 0.5);
    add(g, new THREE.SphereGeometry(0.1, 10, 8), mat('#2A2522'), 0, 0.51, -0.025);
    add(g, new THREE.ConeGeometry(0.25, 0.2, 18), mat('#EBD49B', { side: THREE.DoubleSide }), 0, 0.65);
    for (const [r, y] of [[0.245, 0.555], [0.165, 0.62], [0.085, 0.685]]) add(g, new THREE.TorusGeometry(r, 0.008, 5, 18), mat('#B98F4B'), 0, y, 0, Math.PI / 2);
  },
  xichlo(g, color) {
    const ink = mat('#2A2522'), metal = mat('#C9C2B4'), body = mat(color);
    const wheel = (x, z) => { add(g, new THREE.TorusGeometry(0.105, 0.02, 6, 16), ink, x, 0.17, z, 0, Math.PI / 2); add(g, cyl(0.02, 0.02, 0.05, 8), metal, x, 0.17, z, 0, 0, Math.PI / 2); };
    wheel(-0.17, 0.12); wheel(0.17, 0.12); wheel(0, -0.24);
    add(g, box(0.28, 0.06, 0.24), body, 0, 0.24, 0.13);
    add(g, box(0.28, 0.2, 0.05), body, 0, 0.35, 0.02, -0.15);
    add(g, box(0.24, 0.05, 0.18), mat('#E0A526'), 0, 0.29, 0.14);
    for (const x of [-0.14, 0.14]) add(g, box(0.03, 0.1, 0.22), body, x, 0.31, 0.13);
    add(g, cyl(0.19, 0.19, 0.3, 10), body, 0, 0.46, 0.06, 0, 0, Math.PI / 2).scale.set(0.35, 1, 1);
    add(g, box(0.03, 0.03, 0.34), metal, 0, 0.24, -0.1, 0.2);
    add(g, cyl(0.015, 0.015, 0.2, 6), metal, 0, 0.34, -0.2);
    add(g, box(0.09, 0.04, 0.12), ink, 0, 0.45, -0.21);
  },
  trau(g) {
    const hide = mat('#7D7690'), horn = mat('#E9DDBF');
    const body = add(g, new THREE.SphereGeometry(0.17, 10, 8), hide, 0, 0.31, -0.04); body.scale.set(0.9, 0.9, 1.45);
    for (const x of [-0.09, 0.09]) for (const z of [-0.18, 0.1]) add(g, cyl(0.04, 0.045, 0.2, 7), hide, x, 0.15, z);
    add(g, box(0.15, 0.15, 0.18), hide, 0, 0.42, 0.24, 0.35);
    add(g, box(0.12, 0.08, 0.06), mat('#B3A9BD'), 0, 0.37, 0.33, 0.35);
    // cặp sừng là một vành khuyết mở lên trên
    add(g, new THREE.TorusGeometry(0.17, 0.026, 6, 16, Math.PI * 1.15), horn, 0, 0.66, 0.17, -0.25, 0, Math.PI * 0.925);
    for (const s of [-1, 1]) add(g, box(0.09, 0.03, 0.05), hide, s * 0.12, 0.42, 0.19);
    add(g, cyl(0.012, 0.012, 0.2, 5), hide, 0, 0.27, -0.3, 0.25);
  },
  pho(g, color) {
    add(g, lathe([[0.1, 0], [0.12, 0.05], [0.22, 0.16], [0.27, 0.28], [0.25, 0.28], [0.2, 0.18]], 20), mat('#F6F0E2', { side: THREE.DoubleSide }), 0, 0.07);
    add(g, new THREE.TorusGeometry(0.262, 0.016, 6, 22), mat('#2B4C6F'), 0, 0.35, 0, Math.PI / 2);
    add(g, new THREE.CircleGeometry(0.24, 18), mat('#C9853A'), 0, 0.31, 0, -Math.PI / 2);
    for (let i = 0; i < 5; i++) add(g, new THREE.TorusGeometry(0.05 + i * 0.017, 0.012, 5, 14), mat('#FBF3DC'), -0.05 + (i % 2) * 0.05, 0.32, 0.04, Math.PI / 2);
    for (const [x, z] of [[0.1, -0.08], [0.02, -0.13], [0.14, 0.03]]) add(g, box(0.1, 0.015, 0.07), mat('#9A4B38'), x, 0.335, z, 0.1, x * 9);
    for (let i = 0; i < 7; i++) add(g, box(0.035, 0.012, 0.035), mat('#5C9A45'), Math.sin(i * 2.2) * 0.13, 0.35, Math.cos(i * 2.2) * 0.12, 0, i);
    for (const x of [0, 0.045]) add(g, cyl(0.011, 0.008, 0.52, 6), mat(color), 0.13 + x, 0.46, -0.02, 0.5, 0, -0.6);
  },
};

export function createToken(id, color) {
  const g = new THREE.Group();
  add(g, cyl(0.23, 0.25, 0.06, 24), mat(color), 0, 0.03);
  TOKENS[id](g, color);
  const token = new THREE.Group();
  token.add(bake(g));
  return token;
}

export function createLantern(color) {
  const g = new THREE.Group();
  const wood = mat('#5A3A24'), gold = mat('#E0A526');
  add(g, cyl(0.07, 0.1, 3.1, 8), wood, 0, 1.55);
  add(g, box(1, 0.08, 0.08), wood, 0.4, 3);
  add(g, cyl(0.01, 0.01, 0.3, 4), wood, 0.8, 2.85);
  const body = add(g, new THREE.SphereGeometry(0.32, 10, 8), mat(color, { emissive: color, emissiveIntensity: 0.45 }), 0.8, 2.4);
  body.scale.y = 1.15;
  for (const y of [2.05, 2.75]) add(g, cyl(0.14, 0.14, 0.07, 10), gold, 0.8, y);
  add(g, cyl(0.03, 0.05, 0.35, 6), gold, 0.8, 1.85);
  return g;
}

/** Dây đèn lồng nhỏ treo trên thành phố đang có lễ hội. */
export function createFestoon() {
  const g = new THREE.Group();
  const xs = [-0.45, -0.15, 0.15, 0.45];
  add(g, box(1.02, 0.02, 0.02), mat('#5A3A24'), 0, 0.98, 0.34);
  for (const x of [-0.5, 0.5]) add(g, cyl(0.02, 0.025, 1, 6), mat('#5A3A24'), x, 0.5, 0.34);
  xs.forEach((x, i) => {
    const color = i % 2 ? '#E0A526' : '#C23A2E';
    add(g, new THREE.SphereGeometry(0.095, 8, 6), mat(color), x * 0.85, 0.86, 0.34).scale.y = 1.15;
  });
  return bake(g);
}

/** Lũy tre: dùng InstancedMesh để mọi thân và lá chỉ tốn 2 lượt vẽ. */
export function createBamboo(spots) {
  const PER = 7, LEAVES = 9;
  const n = spots.length * PER;
  const stalks = new THREE.InstancedMesh(cyl(0.05, 0.075, 1, 6), mat('#9CC25A'), n);
  const leaves = new THREE.InstancedMesh(new THREE.ConeGeometry(0.17, 0.95, 4), mat('#6FB04C'), n * LEAVES);
  const o = new THREE.Object3D();
  let si = 0, li = 0, seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [sx, sz] of spots)
    for (let k = 0; k < PER; k++) {
      const x = sx + (rnd() - 0.5) * 1.6, z = sz + (rnd() - 0.5) * 1.6, h = 2.8 + rnd() * 1.5;
      const tx = (rnd() - 0.5) * 0.22, tz = (rnd() - 0.5) * 0.22;
      o.position.set(x, h / 2, z); o.rotation.set(tx, 0, tz); o.scale.set(1, h, 1); o.updateMatrix();
      stalks.setMatrixAt(si++, o.matrix);
      for (let l = 0; l < LEAVES; l++) {
        const a = rnd() * 6.28, y = h * (0.5 + rnd() * 0.5), up = y - h / 2;
        o.position.set(x - tz * up + Math.cos(a) * 0.36, y, z + tx * up + Math.sin(a) * 0.36);
        o.rotation.set(0, -a, -1.9 + rnd() * 0.5); o.scale.set(1, 1, 0.3); o.updateMatrix();
        leaves.setMatrixAt(li++, o.matrix);
      }
    }
  const g = new THREE.Group();
  for (const m of [stalks, leaves]) { m.castShadow = true; m.frustumCulled = false; g.add(m); }
  return g;
}

const CREAM = '#F1DFB8', INK = '#2A2522', RED = '#DB3B2B', GOLD = '#F5B31F', LEAF = '#4FA84A', GLASS = '#8FD3E0', WHITE = '#FFFBF0';

function tree(g, x, z, s = 1) {
  add(g, cyl(0.03 * s, 0.045 * s, 0.24 * s, 6), mat('#8A5A34'), x, 0.12 * s, z);
  add(g, new THREE.IcosahedronGeometry(0.17 * s, 0), mat(LEAF), x, 0.34 * s, z);
}

/** Nhà dốc hai mái, sống mái chạy theo trục x. */
function gable(g, w, h, d, roofH, roof, x = 0, y = 0, z = 0) {
  add(g, box(w, h, d), mat(CREAM), x, y + h / 2, z);
  const shape = new THREE.Shape([[-d / 2 - 0.07, 0], [d / 2 + 0.07, 0], [0, roofH]].map((p) => new THREE.Vector2(...p)));
  const r = new THREE.ExtrudeGeometry(shape, { depth: w + 0.12, bevelEnabled: false });
  r.translate(0, 0, -(w + 0.12) / 2); r.rotateY(Math.PI / 2);
  add(g, r, mat(roof), x, y + h, z);
}

/** Công trình trên đất, mặt trước hướng +z. Cấp 0 là cờ cắm đất, cấp 5 là khách sạn. */
const LEVELS = [
  (g, c) => {
    add(g, cyl(0.02, 0.025, 0.72, 6), mat('#8A5A34'), 0.02, 0.36, 0);
    add(g, cyl(0.14, 0.16, 0.05, 10), mat(c), 0.02, 0.025, 0);
    const flag = new THREE.Shape([[0, 0], [0.42, -0.13], [0, -0.28]].map((p) => new THREE.Vector2(...p)));
    add(g, new THREE.ExtrudeGeometry(flag, { depth: 0.02, bevelEnabled: false }), mat(c), 0.04, 0.72, 0);
  },
  (g, c) => { // nhà tranh
    add(g, box(0.5, 0.2, 0.32), mat('#C99B62'), 0, 0.1, 0);
    add(g, curvedRoof(0.36, 0.3, 0), mat('#F0C552'), 0, 0.19, 0).scale.z = 0.75;
    add(g, box(0.13, 0.16, 0.02), mat(c), 0, 0.08, 0.17);
    add(g, box(0.16, 0.05, 0.05), mat(c), 0, 0.5, 0);
  },
  (g, c) => { // nhà ngói
    gable(g, 0.66, 0.24, 0.32, 0.24, c);
    add(g, box(0.14, 0.19, 0.02), mat('#8A5A34'), 0, 0.095, 0.17);
    for (const x of [-0.21, 0.21]) add(g, box(0.1, 0.1, 0.02), mat(INK), x, 0.14, 0.17);
  },
  (g, c) => { // nhà phố
    for (const [x, h, wall] of [[-0.24, 0.62, CREAM], [0.04, 0.82, WHITE], [0.29, 0.54, '#E3C587']]) {
      add(g, box(0.25, h, 0.32), mat(wall), x, h / 2, 0);
      add(g, box(0.28, 0.06, 0.36), mat(c), x, h + 0.03, 0);
      for (let y = 0.12; y < h - 0.08; y += 0.2) { add(g, box(0.13, 0.1, 0.02), mat(INK), x, y, 0.165); add(g, box(0.2, 0.025, 0.06), mat(c), x, y - 0.065, 0.18); }
    }
  },
  (g, c) => { // khách sạn: tháp mái cong
    add(g, box(0.74, 0.06, 0.46), mat('#B9AE98'), 0, 0.03, 0);
    [[0.29, 0], [0.23, 0.36], [0.17, 0.69]].forEach(([half, y]) => {
      add(g, box(half * 1.75, 0.26, half * 1.35), mat(CREAM), 0, y + 0.19, 0);
      for (const x of [-0.5, 0, 0.5]) add(g, box(half * 0.28, 0.13, 0.02), mat(RED), x * half * 1.2, y + 0.18, half * 0.68);
      add(g, curvedRoof(half * 1.3, 0.16, 0.08), mat(c), 0, y + 0.31, 0).scale.z = 0.8;
    });
    add(g, new THREE.SphereGeometry(0.05, 8, 6), mat(GOLD), 0, 1.2, 0);
  },
];

const buildings = new Map();
export function createBuilding(level, color) {
  const key = `${level}${color}`;
  if (!buildings.has(key)) { const g = new THREE.Group(); LEVELS[level](g, color); buildings.set(key, bake(g)); }
  return buildings.get(key).clone();
}

/** Bốn công trình góc, mặt trước hướng +z (sẽ được xoay về phía camera). */
const CORNERS = {
  start(g) { // cổng tam quan
    for (const [x, h] of [[-0.62, 0.55], [-0.28, 0.8], [0.28, 0.8], [0.62, 0.55]]) add(g, box(0.14, h, 0.18), mat(RED), x, h / 2, 0);
    for (const s of [-1, 1]) add(g, curvedRoof(0.28, 0.16, 0.08), mat(GOLD), s * 0.47, 0.55, 0);
    add(g, box(0.8, 0.18, 0.2), mat(GOLD), 0, 0.84, 0);
    add(g, box(0.5, 0.1, 0.02), mat(RED), 0, 0.84, 0.11);
    add(g, curvedRoof(0.5, 0.26, 0.13), mat('#E0492F'), 0, 0.93, 0).scale.z = 0.7;
    add(g, new THREE.SphereGeometry(0.05, 8, 6), mat(GOLD), 0, 1.22, 0);
    for (const s of [-1, 1]) add(g, new THREE.SphereGeometry(0.08, 8, 6), mat('#D8483A'), s * 0.47, 0.4, 0.06);
  },
  hospital(g) {
    add(g, box(1.24, 0.5, 0.42), mat(WHITE), 0, 0.25, 0);
    add(g, box(0.46, 0.9, 0.5), mat(WHITE), 0, 0.45, 0);
    add(g, box(1.28, 0.05, 0.46), mat(LEAF), 0, 0.52, 0);
    add(g, box(0.5, 0.05, 0.54), mat(LEAF), 0, 0.92, 0);
    add(g, box(0.27, 0.09, 0.03), mat('#3F8A4E'), 0, 0.68, 0.26); add(g, box(0.09, 0.27, 0.03), mat('#3F8A4E'), 0, 0.68, 0.26);
    add(g, box(0.22, 0.26, 0.02), mat('#2B4C6F'), 0, 0.13, 0.26); add(g, box(0.34, 0.04, 0.16), mat(LEAF), 0, 0.3, 0.32);
    for (const x of [-0.5, -0.33, 0.33, 0.5]) for (const y of [0.15, 0.36]) add(g, box(0.1, 0.1, 0.02), mat('#6FA3AE'), x, y, 0.22);
    tree(g, -0.62, 0.36, 0.7); tree(g, 0.62, 0.36, 0.7);
  },
  park(g) { // vòng đu quay, cây và ghế đá
    const metal = mat(WHITE);
    for (const s of [-1, 1]) for (const r of [-0.35, 0.35]) add(g, box(0.05, 0.8, 0.05), mat(RED), Math.sign(r) * 0.17, 0.36, s * 0.1 - 0.12, 0, 0, r);
    add(g, new THREE.TorusGeometry(0.47, 0.025, 5, 24), mat(GOLD), 0, 0.74, -0.06); add(g, new THREE.TorusGeometry(0.47, 0.025, 5, 24), mat(GOLD), 0, 0.74, -0.18);
    for (let i = 0; i < 4; i++) add(g, box(0.92, 0.025, 0.025), metal, 0, 0.74, -0.12, 0, 0, (i * Math.PI) / 4);
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; add(g, box(0.13, 0.12, 0.14), mat([RED, '#2369B3', '#3A9B48', '#E77BA3'][i % 4]), Math.cos(a) * 0.47, 0.71 + Math.sin(a) * 0.47, -0.12); }
    tree(g, -0.66, 0.02, 1.05); tree(g, 0.68, 0, 1.15); tree(g, -0.42, 0.28, 0.7);
    add(g, box(0.32, 0.04, 0.12), mat('#8A5A34'), 0.36, 0.12, 0.3); for (const x of [0.24, 0.48]) add(g, box(0.04, 0.12, 0.1), mat(INK), x, 0.06, 0.3);
  },
  airport(g) {
    add(g, box(0.7, 0.24, 0.34), mat(CREAM), -0.36, 0.12, -0.22); add(g, box(0.74, 0.05, 0.4), mat('#2B4C6F'), -0.36, 0.26, -0.22);
    add(g, box(0.6, 0.1, 0.02), mat(GLASS), -0.36, 0.13, -0.04);
    add(g, cyl(0.08, 0.12, 0.75, 8), mat(WHITE), 0.5, 0.37, -0.28); add(g, cyl(0.2, 0.13, 0.17, 8), mat(GLASS), 0.5, 0.82, -0.28); add(g, cyl(0.06, 0.22, 0.1, 8), mat(RED), 0.5, 0.95, -0.28);
    const plane = new THREE.Group(); plane.position.set(-0.02, 0.3, 0.22); plane.rotation.set(0, 0.45, 0.1); g.add(plane);
    const hull = add(plane, new THREE.CapsuleGeometry(0.11, 0.62, 4, 10), mat(WHITE), 0, 0, 0, 0, 0, Math.PI / 2); hull.castShadow = true;
    add(plane, box(0.24, 0.025, 1.02), mat(GOLD), -0.02, -0.02, 0); add(plane, box(0.13, 0.025, 0.42), mat(RED), -0.38, 0.05, 0);
    add(plane, box(0.17, 0.25, 0.03), mat(RED), -0.38, 0.17, 0, 0, 0, 0.25); add(plane, box(0.1, 0.07, 0.17), mat('#2B4C6F'), 0.34, 0.05, 0);
  },
};
export function createCorner(type) { const g = new THREE.Group(); CORNERS[type](g); return bake(g); }
