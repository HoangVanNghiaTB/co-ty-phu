import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });

export function add(parent, geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Khối hộp; đủ to thì bo góc như đồ chơi. `r` là độ bo muốn có. */
export const box = (w, h, d, r) => {
  const min = Math.min(w, h, d);
  return r || (min >= 0.1 && Math.max(w, h, d) >= 0.2) ? new RoundedBoxGeometry(w, h, d, r ? 2 : 1, r ?? Math.min(0.04, min * 0.25)) : new THREE.BoxGeometry(w, h, d);
};
export const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
export const lathe = (points, n) => new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(...p)), n);

// Một vật liệu chung cho mọi mô hình: màu nằm trong từng đỉnh.
export const SHARED = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, side: THREE.DoubleSide });

// Viền mực như tranh khắc gỗ: vẽ thêm mặt sau của vật, phình ra một chút, nên vật nào cũng tách khỏi nền.
export function hull(color, width, extra) {
  const material = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, ...extra });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 swell;')
      .replace('#include <begin_vertex>', `vec3 transformed = position + swell * ${width};`);
  };
  material.customProgramCacheKey = () => `hull${width}`;
  return material;
}
const OUTLINE = hull('#4A3428', 0.018);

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
  // chi tiết nhỏ thì viền mảnh hơn, kẻo mực lấp hết hình
  g.computeBoundingBox();
  const s = g.boundingBox.getSize(n);
  const thin = Math.min(1, Math.max(0.3, Math.min(Math.max(s.x, s.y), Math.max(s.y, s.z), Math.max(s.x, s.z)) / 0.16));
  for (const v of sums.values()) v.normalize().multiplyScalar(thin);
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) sums.get(key(i)).toArray(out, i * 3);
  g.setAttribute('swell', new THREE.BufferAttribute(out, 3));
}
export function outline(mesh) {
  if (!mesh.geometry.attributes.swell) addSwell(mesh.geometry);
  mesh.add(new THREE.Mesh(mesh.geometry, OUTLINE));
  return mesh;
}

/** Gộp cả nhóm thành một mesh duy nhất, để điện thoại chỉ tốn một lượt vẽ. `shade`: tô sẵn bóng tối dần xuống chân. */
export function bake(group, shade = true) {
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
    const { position, normal } = g.attributes;
    for (let i = 0; i < n; i++) {
      const k = shade ? (0.74 + 0.26 * Math.min(1, position.getY(i) / 0.3)) * (normal.getY(i) < -0.4 ? 0.82 : 1) : 1;
      colors.set([r * k, green * k, b * k], i * 3);
    }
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
  const wood = mat('#A65A30'), red = mat('#D93A2B'), stone = mat('#E4DDCB');
  const tile = mat('#F2653F', { side: THREE.DoubleSide }), gold = mat('#F5B31F');
  const FLOOR = 1.32; // sàn cao để thấy rõ cây cột
  add(g, cyl(0.4, 0.46, 0.14, 16), stone, 0, 0.12);
  add(g, cyl(0.29, 0.34, FLOOR, 20), stone, 0, FLOOR / 2);
  add(g, cyl(0.35, 0.3, 0.08, 20), stone, 0, FLOOR - 0.32);
  // tám thanh chống xòe ra như cánh sen
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const beam = add(g, box(0.07, 0.5, 0.07), wood, Math.cos(a) * 0.38, FLOOR - 0.2, Math.sin(a) * 0.38);
    beam.rotation.set(Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8);
  }
  add(g, box(1.36, 0.1, 1.36), wood, 0, FLOOR);
  add(g, box(1.42, 0.03, 1.42), gold, 0, FLOOR - 0.04);
  add(g, box(0.86, 0.52, 0.86), mat('#FFD27A'), 0, FLOOR + 0.3);
  add(g, box(0.3, 0.4, 0.02), red, 0, FLOOR + 0.25, 0.44);
  for (const s of [-1, 1]) for (const z of [-0.2, 0.2]) add(g, box(0.02, 0.24, 0.22), wood, s * 0.44, FLOOR + 0.32, z);
  for (const x of [-0.58, 0.58]) for (const z of [-0.58, 0.58]) add(g, cyl(0.04, 0.04, 0.56, 8), red, x, FLOOR + 0.3, z);
  // lan can, chừa lối lên ở mặt trước
  add(g, box(1.2, 0.04, 0.04), red, 0, FLOOR + 0.2, -0.62);
  for (const s of [-1, 1]) { add(g, box(0.04, 0.04, 1.2), red, s * 0.62, FLOOR + 0.2, 0); add(g, box(0.34, 0.04, 0.04), red, s * 0.45, FLOOR + 0.2, 0.62); }
  add(g, curvedRoof(0.94, 0.3, 0.2), gold, 0, FLOOR + 0.54);
  add(g, curvedRoof(0.9, 0.6, 0.22), tile, 0, FLOOR + 0.58);
  add(g, new THREE.SphereGeometry(0.085, 10, 8), gold, 0, FLOOR + 1.22);
  // cầu thang gạch có hai thành, dẫn ra bờ hồ
  const STEPS = 9, rise = (FLOOR - 0.2) / STEPS, run = 0.142;
  for (let i = 0; i < STEPS; i++) {
    const top = FLOOR - i * rise;
    add(g, box(0.42, rise * 1.6, run * 1.1), stone, 0, top - rise * 0.8, 0.74 + i * run);
  }
  const length = Math.hypot(STEPS * run, FLOOR - 0.2), slope = Math.atan2(FLOOR - 0.2, STEPS * run);
  for (const s of [-1, 1]) add(g, box(0.06, 0.16, length), mat('#C9603C'), s * 0.24, (FLOOR + 0.2) / 2 + 0.03, 0.7 + (STEPS * run) / 2, slope);
  return g;
}
export function createPond() {
  const g = new THREE.Group();
  add(g, lathe([[1.98, 0], [2, 0.2], [2.2, 0.2], [2.25, 0]], 40), mat('#D2CBBB', { side: THREE.DoubleSide }));
  const water = add(g, new THREE.CircleGeometry(1.99, 40), new THREE.MeshStandardMaterial({ color: '#58D0DC', roughness: 0.35 }), 0, 0.09, 0, -Math.PI / 2);
  water.castShadow = false;
  const leaf = mat('#6CC95A', { side: THREE.DoubleSide }), pink = mat('#FF9CC2', { side: THREE.DoubleSide }), gold = mat('#E0A526');
  const petal = new THREE.SphereGeometry(0.075, 8, 6); petal.scale(0.75, 1.5, 0.45);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 1.02 + ((i * 7) % 10) * 0.085;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (Math.abs(x) < 0.42 && z > 0) continue;
    const s = 0.13 + (i % 4) * 0.025;
    add(g, new THREE.CircleGeometry(s, 9, 0.3, 5.8), leaf, x, 0.105 + (i % 3) * 0.006, z, -Math.PI / 2, 0, a).castShadow = false;
    if (i % 3 === 0) {
      const f = new THREE.Group(); f.position.set(x, 0.14, z); f.scale.setScalar(1.25); g.add(f);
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

/** Cá chép nhỏ bơi quanh hồ, đầu hướng +z. */
export function createKoi(color) {
  const g = new THREE.Group();
  add(g, ball(0.1, 10), mat(color)).scale.set(0.75, 0.45, 1.5);
  add(g, ball(0.06, 8), mat('#FFFFFF'), 0, 0.02, 0.03).scale.set(0.8, 0.6, 1);
  add(g, new THREE.ConeGeometry(0.08, 0.13, 8), mat(color), 0, 0, -0.18, Math.PI / 2).scale.x = 1.2;
  return bake(g, false);
}

/** Đám mây bông, dùng chung một lượt vẽ. */
export function createClouds(spots) {
  const PUFFS = [[0, 0, 0, 1], [-0.95, -0.1, 0.1, 0.7], [0.95, -0.1, 0.05, 0.75], [-0.4, 0.35, -0.2, 0.75], [0.45, 0.3, -0.2, 0.7]];
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), mat('#8FB0B8'), spots.length * PUFFS.length);
  const o = new THREE.Object3D();
  m.frustumCulled = false;
  m.userData.move = (seconds) => {
    spots.forEach(([x, z, size], i) => {
      const drift = Math.sin(seconds * 0.07 + i * 2) * 0.7;
      PUFFS.forEach(([a, y, b, s], k) => {
        // xếp theo chiều ngang màn hình
        o.position.set(x + (a * size + drift) * Math.SQRT1_2 + b * size, y * size, z - (a * size + drift) * Math.SQRT1_2 + b * size);
        o.scale.set(s * size, s * size * 0.62, s * size); o.updateMatrix(); m.setMatrixAt(i * PUFFS.length + k, o.matrix);
      });
    });
    m.instanceMatrix.needsUpdate = true;
  };
  m.userData.move(0);
  return m;
}

/** Cột đèn lồng. Trả về nhóm có `userData.lamp` là phần đung đưa được. */
export function createLantern(color) {
  const g = new THREE.Group(), pole = new THREE.Group(), lamp = new THREE.Group();
  const wood = mat('#A66A3E'), gold = mat('#FFC63D');
  add(pole, cyl(0.08, 0.12, 3.1, 10), wood, 0, 1.55);
  add(pole, box(1, 0.1, 0.1, 0.04), wood, 0.4, 3);
  add(lamp, cyl(0.012, 0.012, 0.3, 4), wood, 0, -0.15);
  add(lamp, ball(0.36, 16), mat(color), 0, -0.6).scale.y = 1.05;
  for (const y of [-0.24, -0.97]) add(lamp, cyl(0.16, 0.16, 0.08, 14), gold, 0, y);
  add(lamp, cyl(0.03, 0.06, 0.35, 8), gold, 0, -1.15);
  const swing = bake(lamp, false);
  swing.position.set(0.8, 3, 0);
  g.add(bake(pole), swing);
  g.userData.lamp = swing;
  return g;
}

/** Trang trí cho thành phố có lễ hội: cột cờ, dây cờ đuôi nheo, dây đèn lồng, trống và đầu lân. */
export function createFestoon() {
  const g = new THREE.Group();
  const colors = ['#DB3B2B', '#F5B31F', '#3A9B48', '#2369B3', '#F48FB1'];
  const FRONT = 0.33, BACK = -0.27;
  const sag = (x, top, drop) => top - drop * (1 - (x / 0.46) ** 2);
  const flag = new THREE.Shape([[-0.045, 0], [0.045, 0], [0, -0.13]].map((p) => new THREE.Vector2(...p)));
  for (const x of [-0.46, 0.46]) for (const [z, h] of [[FRONT, 0.92], [BACK, 1.22]]) {
    add(g, cyl(0.02, 0.026, h, 8), mat('#DB3B2B'), x, h / 2, z);
    for (const y of [0.3, 0.6]) add(g, cyl(0.026, 0.028, 0.05, 8), mat('#F5B31F'), x, y * h, z);
    add(g, new THREE.SphereGeometry(0.038, 8, 6), mat('#F5B31F'), x, h + 0.02, z);
  }
  // dây cờ ở phía sau, cao hơn
  for (let i = 0; i < 9; i++) {
    const x = -0.4 + i * 0.1;
    add(g, new THREE.ExtrudeGeometry(flag, { depth: 0.012, bevelEnabled: false }), mat(colors[i % 5]), x, sag(x, 1.2, 0.14), BACK);
  }
  // dây đèn lồng ở phía trước
  for (let i = 0; i < 8; i++) { const x = -0.4 + i * 0.115; add(g, box(0.125, 0.012, 0.012), mat('#8A5A34'), x, sag(x, 0.9, 0.12), FRONT, 0, 0, x * 0.55); }
  [-0.33, -0.11, 0.11, 0.33].forEach((x, i) => {
    const y = sag(x, 0.9, 0.12) - 0.1;
    add(g, new THREE.SphereGeometry(0.075, 10, 8), mat(i % 2 ? '#FFC83D' : '#FF4D3A'), x, y, FRONT).scale.y = 1.15;
    for (const d of [-0.085, 0.085]) add(g, cyl(0.03, 0.03, 0.02, 8), mat('#E09A1A'), x, y + d, FRONT);
    add(g, cyl(0.008, 0.014, 0.07, 5), mat('#E09A1A'), x, y - 0.13, FRONT);
  });
  // trống hội
  add(g, cyl(0.085, 0.085, 0.13, 14), mat('#DB3B2B'), -0.3, 0.13, FRONT + 0.03, Math.PI / 2); add(g, cyl(0.07, 0.07, 0.145, 14), mat('#FFF1CF'), -0.3, 0.13, FRONT + 0.03, Math.PI / 2);
  for (const s of [-1, 1]) add(g, box(0.02, 0.1, 0.1), mat('#8A5A34'), -0.3 + s * 0.06, 0.045, FRONT + 0.03, 0, 0, s * 0.3);
  // đầu lân
  const lion = new THREE.Group(); lion.position.set(0.28, 0.12, FRONT + 0.04); g.add(lion);
  add(lion, new THREE.SphereGeometry(0.105, 12, 10), mat('#FF4D3A'), 0, 0, 0);
  add(lion, box(0.15, 0.03, 0.06), mat('#FFF1CF'), 0, -0.045, 0.085); add(lion, new THREE.SphereGeometry(0.028, 8, 6), mat('#F5B31F'), 0, 0.005, 0.105);
  for (const s of [-1, 1]) {
    add(lion, new THREE.SphereGeometry(0.036, 8, 6), mat('#FFFFFF'), s * 0.05, 0.05, 0.08); add(lion, new THREE.SphereGeometry(0.017, 6, 5), mat('#2A2522'), s * 0.05, 0.052, 0.112);
    add(lion, new THREE.ConeGeometry(0.035, 0.08, 6), mat('#F5B31F'), s * 0.085, 0.1, 0, 0, 0, -s * 0.5);
  }
  add(lion, new THREE.ConeGeometry(0.028, 0.09, 6), mat('#3A9B48'), 0, 0.13, 0.02);
  return bake(g);
}

/** Lũy tre: dùng InstancedMesh để mọi thân và lá chỉ tốn 2 lượt vẽ. */
const breeze = { value: 0 };
const swaying = (material) => {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = breeze;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float breeze;')
      .replace('#include <project_vertex>', `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
        float bend = mvPosition.y * mvPosition.y * 0.009;
        mvPosition.xz += vec2(sin(breeze + instanceMatrix[3].x), cos(breeze * 0.8 + instanceMatrix[3].z)) * bend;
        mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`);
  };
  return material;
};
export function createBamboo(spots) {
  const PER = 7, LEAVES = 9;
  const n = spots.length * PER;
  const stalks = new THREE.InstancedMesh(cyl(0.05, 0.075, 1, 6), swaying(mat('#6F9A50')), n);
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 6, 4).scale(1, 2.6, 0.7), swaying(mat('#4C8A45')), n * LEAVES);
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
  g.userData.sway = (seconds) => { breeze.value = seconds * 1.1; };
  return g;
}

const CREAM = '#FFEBC4', INK = '#4A3428', RED = '#F0584A', GOLD = '#FFC63D', LEAF = '#62BF50', GLASS = '#6CC7E6', WHITE = '#FFFBF0';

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
    add(g, box(0.5, 0.2, 0.32), mat('#E0B070'), 0, 0.1, 0);
    add(g, curvedRoof(0.36, 0.3, 0), mat('#FFD45E'), 0, 0.19, 0).scale.z = 0.75;
    add(g, box(0.13, 0.16, 0.02), mat(c), 0, 0.08, 0.17);
    add(g, box(0.16, 0.05, 0.05), mat(c), 0, 0.5, 0);
  },
  (g, c) => { // nhà ngói
    gable(g, 0.66, 0.24, 0.32, 0.24, c);
    add(g, box(0.14, 0.19, 0.02), mat('#8A5A34'), 0, 0.095, 0.17);
    for (const x of [-0.21, 0.21]) { add(g, box(0.13, 0.12, 0.02), mat(GLASS), x, 0.14, 0.17); add(g, box(0.15, 0.03, 0.05), mat(WHITE), x, 0.07, 0.18); }
    for (const x of [-0.26, 0.26]) { add(g, cyl(0.035, 0.028, 0.05, 8), mat('#D9703F'), x, 0.025, 0.25); add(g, ball(0.045, 8), mat(LEAF), x, 0.08, 0.25); }
  },
  (g, c) => { // nhà phố
    for (const [x, h, wall] of [[-0.24, 0.62, CREAM], [0.04, 0.82, WHITE], [0.29, 0.54, '#E3C587']]) {
      add(g, box(0.25, h, 0.32), mat(wall), x, h / 2, 0);
      add(g, box(0.28, 0.06, 0.36), mat(c), x, h + 0.03, 0);
      for (let y = 0.12; y < h - 0.08; y += 0.2) { add(g, box(0.15, 0.11, 0.02), mat(GLASS), x, y, 0.165); add(g, box(0.2, 0.025, 0.06), mat(c), x, y - 0.065, 0.18); }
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
const BLUE = '#2369B3', TILE_RED = '#E0492F', STONE = '#D8D0BE', WOOD = '#8A5A34', PINK = '#F48FB1';
export const ball = (r, n = 10) => new THREE.SphereGeometry(r, n, Math.max(6, n - 2));

let train = null;
/** Đầu tàu hơi nước đồ chơi cho bốn ô ga, chạy theo bề ngang ô. */
export function createTrain() {
  if (!train) {
    const g = new THREE.Group(), body = mat('#4A6A8A'), dark = mat('#33475C'), cream = mat('#FFF0C4'), gold = mat(GOLD);
    add(g, box(0.74, 0.07, 0.25, 0.025), dark, 0, 0.12, 0);
    add(g, cyl(0.115, 0.115, 0.42, 16), body, 0.12, 0.26, 0, 0, 0, Math.PI / 2);
    add(g, cyl(0.12, 0.12, 0.035, 16), gold, 0.03, 0.26, 0, 0, 0, Math.PI / 2);
    add(g, cyl(0.1, 0.12, 0.05, 16), cream, 0.345, 0.26, 0, 0, 0, -Math.PI / 2);
    add(g, box(0.26, 0.3, 0.27, 0.035), body, -0.22, 0.3, 0);
    for (const s of [-1, 1]) add(g, box(0.15, 0.12, 0.02), cream, -0.22, 0.35, s * 0.135);
    add(g, box(0.33, 0.05, 0.33, 0.022), mat('#A274D1'), -0.22, 0.475, 0); // tím: không trùng màu người chơi nào
    add(g, cyl(0.06, 0.04, 0.15, 12), dark, 0.24, 0.42, 0); add(g, ball(0.045), gold, 0.08, 0.385, 0);
    for (const s of [-1, 1]) for (const [x, r] of [[-0.24, 0.095], [0.02, 0.075], [0.22, 0.075]]) {
      add(g, cyl(r, r, 0.035, 14), dark, x, r + 0.01, s * 0.135, Math.PI / 2); add(g, cyl(r * 0.5, r * 0.5, 0.045, 10), gold, x, r + 0.01, s * 0.135, Math.PI / 2);
    }
    for (const [x, y, r] of [[0.25, 0.56, 0.05], [0.2, 0.64, 0.065]]) add(g, ball(r), mat('#FFFFFF'), x, y, 0);
    train = bake(g);
  }
  return train.clone();
}

/** Cây tán tròn nhiều lớp. */
export function roundTree(g, x, z, s = 1, color = LEAF, light = '#7CC95B') {
  add(g, cyl(0.025 * s, 0.045 * s, 0.26 * s, 6), mat(WOOD), x, 0.13 * s, z);
  add(g, new THREE.IcosahedronGeometry(0.17 * s, 1), mat(color), x, 0.34 * s, z);
  add(g, new THREE.IcosahedronGeometry(0.12 * s, 1), mat(light), x + 0.03 * s, 0.48 * s, z + 0.02 * s);
}
const bush = (g, x, z, r = 0.08, color = LEAF) => add(g, new THREE.IcosahedronGeometry(r, 1), mat(color), x, r * 0.7, z);

/** Mái ngói cong có diềm vàng và bờ nóc. */
function templeRoof(g, half, h, x, y, z, depth = 0.7) {
  add(g, curvedRoof(half * 1.06, h * 0.5, half * 0.24), mat(GOLD), x, y, z).scale.z = depth;
  add(g, curvedRoof(half, h, half * 0.26), mat(TILE_RED), x, y + 0.03, z).scale.z = depth;
  add(g, box(half * 0.62, 0.05, 0.05), mat(GOLD), x, y + h + 0.02, z);
  for (const s of [-1, 1]) add(g, new THREE.ConeGeometry(0.035, 0.13, 5), mat(GOLD), x + s * half * 0.32, y + h + 0.07, z, 0, 0, -s * 0.5);
}

/** Hình phẳng có bề dày, dựng từ các điểm [x, y]. */
function slab(points, depth) {
  const shape = new THREE.Shape(points.map((p) => new THREE.Vector2(...p)));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
}

const CORNERS = {
  start(g) { // cổng làng tam quan: nền đá, hai tầng mái, cờ hội và đèn lồng
    add(g, box(1.5, 0.06, 0.5), mat(STONE), 0, 0.03, 0);
    add(g, box(0.5, 0.03, 0.62), mat(RED), 0, 0.065, 0.12); // thảm đỏ
    for (const s of [-1, 1]) {
      add(g, box(0.34, 0.5, 0.2), mat('#FFE9B8'), s * 0.52, 0.31, 0);
      add(g, cyl(0.1, 0.1, 0.22, 16), mat('#7A3B24'), s * 0.52, 0.32, 0, Math.PI / 2);
      add(g, box(0.2, 0.26, 0.22), mat('#7A3B24'), s * 0.52, 0.19, 0);
      templeRoof(g, 0.27, 0.17, s * 0.52, 0.56, 0, 0.8);
      add(g, cyl(0.055, 0.06, 0.86, 10), mat(RED), s * 0.28, 0.49, 0.04);
      add(g, cyl(0.08, 0.09, 0.08, 10), mat(STONE), s * 0.28, 0.1, 0.04);
      add(g, cyl(0.07, 0.055, 0.05, 10), mat(GOLD), s * 0.28, 0.88, 0.04);
      // đèn lồng
      add(g, cyl(0.008, 0.008, 0.12, 4), mat(INK), s * 0.15, 0.76, 0.12);
      const lamp = add(g, ball(0.07), mat('#FF5A45'), s * 0.15, 0.65, 0.12); lamp.scale.y = 1.15;
      add(g, cyl(0.03, 0.03, 0.03, 8), mat(GOLD), s * 0.15, 0.73, 0.12);
      // cờ hội năm màu
      add(g, cyl(0.014, 0.018, 1.05, 6), mat(WOOD), s * 0.74, 0.5, 0.12);
      [['#3A9B48', 0.25], ['#F5B31F', 0.18], ['#DB3B2B', 0.11]].forEach(([c, w], i) => add(g, box(w, w, 0.012 + i * 0.012), mat(c), s * 0.74 - s * 0.14, 0.86, 0.12));
      bush(g, s * 0.62, 0.2, 0.07);
    }
    add(g, box(0.72, 0.16, 0.2), mat(RED), 0, 0.9, 0.02);
    add(g, box(0.46, 0.11, 0.03), mat(GOLD), 0, 0.9, 0.13); add(g, box(0.38, 0.05, 0.03), mat(RED), 0, 0.9, 0.14);
    templeRoof(g, 0.46, 0.2, 0, 0.97, 0, 0.75);
    add(g, box(0.4, 0.13, 0.2), mat('#FFE9B8'), 0, 1.19, 0);
    templeRoof(g, 0.32, 0.2, 0, 1.24, 0, 0.8);
  },
  hospital(g) { // khối chính, hai cánh, sảnh đón và xe cứu thương
    const wing = (x, w, h) => {
      add(g, box(w, h, 0.42), mat(WHITE), x, h / 2, -0.06);
      for (let y = 0.17; y < h - 0.05; y += 0.19) { add(g, box(w * 0.82, 0.1, 0.02), mat('#54B6D6'), x, y, 0.155); for (let k = -1; k <= 1; k++) add(g, box(0.018, 0.1, 0.03), mat(WHITE), x + k * w * 0.21, y, 0.157); }
      add(g, box(w + 0.05, 0.05, 0.47), mat('#35B37E'), x, h + 0.025, -0.06);
      add(g, box(w - 0.06, 0.02, 0.36), mat('#DFF3E8'), x, h + 0.055, -0.06);
    };
    wing(-0.62, 0.44, 0.46); wing(0.3, 0.44, 0.46); wing(-0.16, 0.5, 0.82);
    // biển chữ thập trên nóc
    add(g, box(0.36, 0.34, 0.05), mat(WHITE), -0.16, 1.06, -0.02);
    for (const [w, h] of [[0.24, 0.085], [0.085, 0.24]]) add(g, box(w, h, 0.03), mat('#1FA463'), -0.16, 1.06, 0.02);
    // sảnh đón
    add(g, box(0.4, 0.045, 0.24), mat('#35B37E'), -0.16, 0.3, 0.26);
    for (const s of [-1, 1]) add(g, cyl(0.018, 0.018, 0.28, 6), mat(WHITE), -0.16 + s * 0.17, 0.14, 0.35);
    add(g, box(0.26, 0.24, 0.03), mat('#2C7FA8'), -0.16, 0.12, 0.16); add(g, box(0.015, 0.24, 0.04), mat(WHITE), -0.16, 0.12, 0.163);
    // điều hòa, bồn nước trên mái
    add(g, box(0.12, 0.08, 0.1), mat(STONE), -0.68, 0.56, -0.1); add(g, cyl(0.05, 0.05, 0.11, 10), mat('#8FB7C9'), 0.34, 0.57, -0.1);
    // xe cứu thương
    const car = new THREE.Group(); car.position.set(0.3, 0, 0.42); car.rotation.y = -0.35; g.add(car);
    add(car, box(0.27, 0.17, 0.17), mat(WHITE), -0.05, 0.15, 0); add(car, box(0.12, 0.12, 0.17), mat(WHITE), 0.13, 0.125, 0);
    add(car, box(0.06, 0.06, 0.15), mat('#54B6D6'), 0.165, 0.16, 0); add(car, box(0.4, 0.035, 0.18), mat('#1FA463'), 0, 0.12, 0);
    add(car, box(0.07, 0.035, 0.08), mat('#FF5A45'), 0.03, 0.255, 0);
    for (const x of [-0.12, 0.13]) for (const s of [-1, 1]) add(car, cyl(0.04, 0.04, 0.03, 10), mat(INK), x, 0.04, s * 0.085, Math.PI / 2);
    roundTree(g, -0.86, 0.2, 0.8); roundTree(g, -0.5, 0.36, 0.6, '#3F9E50');
    for (const x of [-0.72, -0.62, 0.02]) bush(g, x, 0.27, 0.055, '#6CC04A');
  },
  park(g) { // vòng đu quay, hồ nhỏ, cây hoa và bóng bay
    for (const z of [-0.24, 0.06]) for (const s of [-1, 1]) add(g, cyl(0.026, 0.034, 0.82, 8), mat(RED), s * 0.16, 0.36, z, 0, 0, s * 0.42);
    add(g, cyl(0.065, 0.065, 0.36, 14), mat(GOLD), 0, WHEEL_Y, -0.09, Math.PI / 2);
    add(g, box(0.66, 0.05, 0.4), mat(STONE), 0, 0.025, -0.09);
    // hồ nước có vịt con
    add(g, cyl(0.2, 0.21, 0.04, 20), mat(STONE), 0.62, 0.02, 0.22).scale.z = 0.7; add(g, cyl(0.17, 0.17, 0.045, 20), mat('#4CC3DB'), 0.62, 0.025, 0.22).scale.z = 0.7;
    add(g, ball(0.04), mat('#FFD23F'), 0.6, 0.07, 0.22); add(g, ball(0.026), mat('#FFD23F'), 0.63, 0.115, 0.22); add(g, new THREE.ConeGeometry(0.012, 0.03, 4), mat('#F08326'), 0.658, 0.112, 0.22, 0, 0, -Math.PI / 2);
    // bóng bay
    [[-0.6, 0.62, '#DB3B2B'], [-0.7, 0.55, GOLD], [-0.52, 0.52, BLUE]].forEach(([x, y, c]) => { add(g, ball(0.075), mat(c), x, y, 0.22).scale.y = 1.2; add(g, cyl(0.005, 0.005, y - 0.2, 4), mat(INK), (x - 0.6) / 2, (y + 0.2) / 2 - 0.02, 0.22, 0, 0, -(x + 0.6) * 0.9); });
    add(g, box(0.12, 0.13, 0.12), mat(PINK), -0.6, 0.12, 0.22); add(g, new THREE.ConeGeometry(0.12, 0.08, 4), mat(WHITE), -0.6, 0.22, 0.22, 0, Math.PI / 4);
    roundTree(g, -0.62, -0.1, 1.05); roundTree(g, 0.62, -0.1, 1.15, PINK, '#FFC1D6'); roundTree(g, -0.4, 0.06, 0.62, PINK, '#FFC1D6'); roundTree(g, 0.4, 0.06, 0.7);
    for (const [x, z, c] of [[-0.3, 0.26, RED], [-0.2, 0.3, GOLD], [0.2, 0.3, PINK], [0.31, 0.25, RED]]) { add(g, cyl(0.008, 0.008, 0.07, 4), mat(LEAF), x, 0.035, z); add(g, ball(0.032, 6), mat(c), x, 0.08, z); }
  },
  airport(g) { // nhà ga mái vòm kính, đài kiểm soát, máy bay trên đường băng
    const strip = new THREE.Group(); strip.position.set(0.24, 0, 0.42); strip.rotation.y = 0.32; g.add(strip);
    add(strip, box(1.3, 0.02, 0.4), mat('#6F7D8C'), 0, 0.01, 0); for (let i = -2; i <= 2; i++) add(strip, box(0.13, 0.012, 0.035), mat(WHITE), i * 0.24, 0.024, 0);
    // nhà ga
    add(g, box(0.74, 0.2, 0.3), mat(WHITE), 0.02, 0.1, -0.22); add(g, box(0.68, 0.13, 0.02), mat('#54B6D6'), 0.02, 0.1, -0.065);
    for (let i = -2; i <= 2; i++) add(g, box(0.018, 0.14, 0.03), mat(WHITE), 0.02 + i * 0.136, 0.1, -0.062);
    const roof = add(g, new THREE.CylinderGeometry(0.21, 0.21, 0.8, 18, 1, false, 0, Math.PI), mat(BLUE), 0.02, 0.19, -0.22, 0, 0, Math.PI / 2); roof.scale.x = 0.62;
    for (const x of [-0.2, 0.02, 0.24]) add(g, new THREE.CylinderGeometry(0.218, 0.218, 0.03, 18, 1, false, 0, Math.PI), mat(WHITE), x, 0.19, -0.22, 0, 0, Math.PI / 2).scale.x = 0.64;
    // đài kiểm soát
    add(g, cyl(0.065, 0.1, 0.72, 10), mat(WHITE), 0.62, 0.36, -0.12); add(g, cyl(0.075, 0.08, 0.06, 10), mat(RED), 0.62, 0.42, -0.12);
    add(g, cyl(0.13, 0.08, 0.07, 10), mat(WHITE), 0.62, 0.74, -0.12); add(g, cyl(0.17, 0.13, 0.13, 10), mat('#54B6D6'), 0.62, 0.83, -0.12);
    add(g, cyl(0.12, 0.19, 0.06, 10), mat(RED), 0.62, 0.92, -0.12); add(g, cyl(0.01, 0.01, 0.17, 4), mat(INK), 0.62, 1.02, -0.12); add(g, ball(0.025, 6), mat(RED), 0.62, 1.11, -0.12);
    // máy bay, mũi hướng +x
    const plane = new THREE.Group(); plane.position.set(0.24, 0.24, 0.43); plane.rotation.set(0, 0.32, 0.12); g.add(plane);
    add(plane, new THREE.CapsuleGeometry(0.1, 0.56, 6, 14), mat(WHITE), 0, 0, 0, 0, 0, Math.PI / 2);
    add(plane, ball(0.092, 12), mat(RED), 0.31, -0.005, 0); // mũi đỏ
    add(plane, box(0.1, 0.05, 0.13), mat('#2C5F86'), 0.23, 0.065, 0);
    for (let i = 0; i < 5; i++) add(plane, box(0.04, 0.04, 0.205), mat('#54B6D6'), 0.12 - i * 0.085, 0.025, 0);
    add(plane, box(0.6, 0.022, 0.206), mat(RED), -0.04, -0.03, 0);
    for (const s of [-1, 1]) {
      // cánh xuôi về sau, dựng nằm ngang
      const wing = add(plane, slab([[0.12, 0], [-0.1, 0], [-0.22, 0.46], [-0.12, 0.46]], 0.028), mat(GOLD), 0, -0.02, 0, s * Math.PI / 2); wing.position.y += s > 0 ? 0 : -0.028;
      add(plane, slab([[0, 0], [-0.13, 0], [-0.19, 0.2], [-0.11, 0.2]], 0.022), mat(RED), -0.28, 0.05, 0, s * Math.PI / 2);
      add(plane, cyl(0.042, 0.036, 0.15, 10), mat(STONE), 0.0, -0.075, s * 0.2, 0, 0, Math.PI / 2); add(plane, cyl(0.044, 0.044, 0.03, 10), mat(RED), 0.07, -0.075, s * 0.2, 0, 0, Math.PI / 2);
    }
    add(plane, slab([[0, 0], [-0.17, 0], [-0.24, 0.26], [-0.13, 0.26]], 0.026), mat(RED), -0.24, 0.06, -0.013);
    // ống gió
    add(g, cyl(0.01, 0.012, 0.34, 5), mat(WHITE), 0.86, 0.17, 0.14); add(g, cyl(0.045, 0.02, 0.17, 8), mat('#F08326'), 0.94, 0.32, 0.14, 0, 0, Math.PI / 2);
  },
};
const WHEEL_Y = 0.74, WHEEL_R = 0.47;
/** Vòng đu quay; `turn(góc)` quay khung, còn cabin luôn đứng thẳng. */
function createWheel() {
  const frame = new THREE.Group(), cabin = new THREE.Group(), whole = new THREE.Group();
  for (const z of [-0.11, 0.11]) {
    add(frame, new THREE.TorusGeometry(WHEEL_R, 0.026, 8, 36), mat(WHITE), 0, 0, z);
    add(frame, new THREE.TorusGeometry(WHEEL_R * 0.55, 0.018, 6, 26), mat(PINK), 0, 0, z);
    for (let i = 0; i < 4; i++) add(frame, box(WHEEL_R * 2, 0.018, 0.018), mat('#FFD98A'), 0, 0, z, 0, 0, (i * Math.PI) / 4);
  }
  add(cabin, box(0.15, 0.08, 0.16, 0.03), mat('#FFFFFF'), 0, -0.08, 0); add(cabin, new THREE.ConeGeometry(0.115, 0.07, 12), mat('#FFFFFF'), 0, 0.02, 0);
  const spin = bake(frame, false), shape = bake(cabin, false);
  const colors = [RED, BLUE, GOLD, PINK, '#4DB85A', '#FF9340', '#A98BE0', '#45C5D4'];
  const cabins = new THREE.InstancedMesh(shape.geometry, SHARED, 8), ink = new THREE.InstancedMesh(shape.geometry, OUTLINE, 8);
  colors.forEach((c, i) => cabins.setColorAt(i, new THREE.Color(c)));
  cabins.castShadow = true; ink.instanceMatrix = cabins.instanceMatrix;
  const o = new THREE.Object3D();
  whole.userData.turn = (angle) => {
    spin.rotation.z = angle;
    for (let i = 0; i < 8; i++) {
      const a = angle + (i * Math.PI) / 4;
      o.position.set(Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, 0); o.updateMatrix(); cabins.setMatrixAt(i, o.matrix);
    }
    cabins.instanceMatrix.needsUpdate = true;
  };
  whole.userData.turn(0.2);
  whole.position.set(0, WHEEL_Y, -0.09);
  whole.add(spin, cabins, ink);
  return whole;
}

/** Công trình góc; công viên có thêm `userData.turn` để quay đu quay. */
export function createCorner(type) {
  const g = new THREE.Group();
  CORNERS[type](g);
  const mesh = bake(g);
  if (type === 'park') { const w = createWheel(); mesh.add(w); mesh.userData.turn = w.userData.turn; }
  return mesh;
}
