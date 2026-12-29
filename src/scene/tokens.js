// Bốn quân cờ kiểu đồ chơi: tròn trịa, mắt to, mỗi quân một dáng đi. Mặt trước hướng về +z.
import * as THREE from 'three';
import { add, mat, bake, hull, box, ball, lathe, cyl, outline, SHARED } from './models.js';

// Vẽ sau cùng (nhóm trong suốt) để không bị nhà cửa che.
const BODY = SHARED.clone();
Object.assign(BODY, { transparent: true, forceSinglePass: true, roughness: 0.5 });
/** Quân cờ vẫn sáng khi đèn giảm còn `level`. */
export const keepBright = (level) => BODY.color.setScalar(1 / level);
const INK = hull('#4A3428', 0.02, { transparent: true });

const DARK = '#3A2A24', SKIN = '#F6C9A0', BLUSH = '#FF9AA2', CREAM = '#FFF4DC', GOLD = '#FFC63D';
const capsule = (r, h) => new THREE.CapsuleGeometry(r, h, 4, 10);
const ring = (r, tube, arc) => new THREE.TorusGeometry(r, tube, 8, 24, arc);

/** Mắt to có đốm sáng, má hồng và miệng cười. */
function face(g, y, z, { gap = 0.065, r = 0.034, cheeks = 0.115, mouth = 0.035 } = {}) {
  for (const s of [-1, 1]) {
    add(g, ball(r, 10), mat(DARK), s * gap, y, z).scale.set(1, 1.3, 0.6);
    add(g, ball(r * 0.4, 8), mat('#FFFFFF'), s * gap + r * 0.3, y + r * 0.55, z + r * 0.5);
    add(g, ball(r * 0.85, 8), mat(BLUSH), s * cheeks, y - 0.05, z - 0.022).scale.set(1, 0.7, 0.5);
  }
  add(g, ring(mouth, 0.009, Math.PI), mat(DARK), 0, y - 0.04, z + 0.006, 0, 0, Math.PI);
}

const wheel = (r) => (g) => {
  add(g, ring(r, 0.034), mat(DARK), 0, 0, 0, 0, Math.PI / 2);
  add(g, cyl(r * 0.85, r * 0.85, 0.03, 18), mat(CREAM), 0, 0, 0, 0, 0, Math.PI / 2);
  add(g, box(0.034, r * 1.5, 0.022), mat('#8FC4EE')); add(g, box(0.034, 0.022, r * 1.5), mat('#8FC4EE'));
  add(g, cyl(0.032, 0.032, 0.06, 10), mat(GOLD), 0, 0, 0, 0, 0, Math.PI / 2);
};
const arm = (side, color) => (g) => {
  add(g, capsule(0.04, 0.08), mat(color), side * 0.03, -0.05, 0.01, 0, 0, side * 0.5);
  add(g, ball(0.045, 10), mat(SKIN), side * 0.065, -0.115, 0.02);
};

/** Mỗi phần: [tên, [x, y, z] của khớp, hàm dựng]. `hop` là độ cao khi nhảy qua một ô. */
const DESIGNS = {
  nonla: {
    hop: 0.5,
    parts: (c) => [
      ['body', [0, 0, 0], (g) => {
        for (const s of [-1, 1]) add(g, ball(0.07, 10), mat('#7A4A2E'), s * 0.07, 0.07, 0.04).scale.set(1, 0.7, 1.25);
        add(g, lathe([[0, 0.05], [0.15, 0.05], [0.185, 0.09], [0.16, 0.2], [0.1, 0.32], [0, 0.34]], 20), mat(c));
        add(g, ring(0.095, 0.026), mat(GOLD), 0, 0.31, 0, Math.PI / 2);
        for (const y of [0.15, 0.22]) add(g, ball(0.017, 6), mat(GOLD), 0, y, 0.195 - y * 0.22);
      }],
      ['left', [-0.13, 0.28, 0], arm(-1, c)], ['right', [0.13, 0.28, 0], arm(1, c)],
      ['head', [0, 0.33, 0], (g) => {
        add(g, ball(0.18, 13), mat(SKIN), 0, 0.14, 0);
        add(g, ball(0.183, 13), mat(DARK), 0, 0.17, -0.035);
        face(g, 0.14, 0.168);
        const hat = new THREE.Group(); hat.position.set(0, 0.245, -0.035); hat.rotation.x = -0.4; g.add(hat);
        add(hat, lathe([[0, 0.02], [0.3, -0.015], [0.32, 0], [0.31, 0.02], [0.17, 0.125], [0.05, 0.215], [0, 0.225]], 18), mat('#FBE3A2'));
        for (const [r, y] of [[0.3, 0.032], [0.205, 0.103], [0.115, 0.17]]) add(hat, ring(r, 0.009), mat('#D9A552'), 0, y, 0, Math.PI / 2);
      }],
    ],
    pose(p, t, moving, beat) {
      p.head.rotation.z = Math.sin(t * 1.7) * 0.06;
      p.left.rotation.x = moving ? Math.sin(beat) * 1.1 : 0; p.right.rotation.x = moving ? -Math.sin(beat) * 1.1 : 0;
      p.right.rotation.z = moving ? 0 : 0.25 + Math.sin(t * 2.2) * 0.2;
      p.left.rotation.z = moving ? 0 : -0.15;
    },
  },
  xichlo: {
    hop: 0.13,
    parts: (c) => [
      ['body', [0, 0, 0], (g) => {
        add(g, box(0.4, 0.2, 0.3, 0.08), mat(c), 0, 0.27, 0.07);
        add(g, box(0.38, 0.26, 0.1, 0.045), mat(c), 0, 0.4, -0.07);
        add(g, box(0.3, 0.06, 0.2, 0.028), mat(GOLD), 0, 0.375, 0.06);
        // mui xe có sọc
        const hood = new THREE.Group(); hood.position.set(0, 0.47, -0.05); hood.rotation.x = -0.12; g.add(hood);
        add(hood, new THREE.SphereGeometry(0.235, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#4C9BE8')).scale.set(0.95, 0.95, 0.85);
        for (const x of [-0.11, 0, 0.11]) add(hood, ring(Math.sqrt(0.225 ** 2 - x * x), 0.013, Math.PI), mat(CREAM), x, 0, 0, 0, Math.PI / 2).scale.set(0.85, 0.97, 1);
        // đèn pha là đôi mắt
        for (const s of [-1, 1]) {
          add(g, ball(0.068, 14), mat('#FFFFFF'), s * 0.095, 0.345, 0.222); add(g, ball(0.038, 10), mat(DARK), s * 0.088, 0.355, 0.27);
          add(g, ball(0.013, 6), mat('#FFFFFF'), s * 0.088 + 0.012, 0.375, 0.3); add(g, ball(0.03, 8), mat(BLUSH), s * 0.155, 0.275, 0.218).scale.z = 0.5;
        }
        add(g, ring(0.04, 0.011, Math.PI), mat(DARK), 0, 0.28, 0.226, 0, 0, Math.PI);
        // yên và tay lái phía sau
        add(g, box(0.045, 0.045, 0.3), mat('#8FA6BC'), 0, 0.24, -0.2); add(g, cyl(0.018, 0.018, 0.22, 8), mat('#8FA6BC'), 0, 0.34, -0.29);
        add(g, box(0.12, 0.05, 0.13, 0.024), mat('#C46A3B'), 0, 0.46, -0.3);
      }],
      ['w1', [-0.235, 0.16, 0.07], wheel(0.125)], ['w2', [0.235, 0.16, 0.07], wheel(0.125)], ['w3', [0, 0.15, -0.31], wheel(0.11)],
    ],
    pose(p, t, moving, beat, dt) {
      if (moving) for (const w of [p.w1, p.w2, p.w3]) w.rotation.x += dt * 16;
      p.body.position.y = moving ? Math.abs(Math.sin(beat * 2)) * 0.02 : Math.sin(t * 9) * 0.004;
    },
  },
  trau: {
    hop: 0.36,
    parts: (c) => {
      const hide = '#9A8FB4', dark = '#6E6488', horn = '#FFF0CF';
      return [
        ['body', [0, 0, 0], (g) => {
          add(g, ball(0.2, 13), mat(hide), 0, 0.29, -0.06).scale.set(0.98, 0.92, 1.2);
          for (const x of [-0.105, 0.105]) for (const z of [-0.18, 0.07]) { add(g, capsule(0.056, 0.06), mat(hide), x, 0.13, z); add(g, cyl(0.06, 0.065, 0.045, 10), mat(dark), x, 0.07, z); }
          add(g, ring(0.125, 0.034), mat(c), 0, 0.345, 0.1, 0.45); add(g, ball(0.04, 10), mat(GOLD), 0, 0.235, 0.2);
        }],
        ['head', [0, 0.42, 0.12], (g) => {
          add(g, ball(0.175, 13), mat(hide), 0, 0.06, 0.03).scale.set(1.05, 0.95, 0.95);
          add(g, ball(0.115, 14), mat('#D9CFE6'), 0, -0.02, 0.15).scale.set(1.1, 0.72, 0.8);
          for (const s of [-1, 1]) {
            add(g, ball(0.013, 6), mat(dark), s * 0.04, 0.012, 0.238);
            add(g, ball(0.036, 10), mat(DARK), s * 0.09, 0.095, 0.172).scale.set(1, 1.3, 0.6); add(g, ball(0.014, 6), mat('#FFFFFF'), s * 0.09 + 0.011, 0.116, 0.19);
            add(g, ball(0.03, 8), mat(BLUSH), s * 0.145, 0.03, 0.135).scale.set(1, 0.7, 0.6);
            add(g, ball(0.06, 10), mat(hide), s * 0.21, 0.08, 0, 0, 0, s * -0.3).scale.set(1.35, 0.6, 0.5);
            // sừng cong nhỏ, đầu tròn
            add(g, ring(0.1, 0.031, Math.PI * 0.62), mat(horn), s * 0.13, 0.27, -0.01, 0, s > 0 ? 0 : Math.PI, -Math.PI * 0.55); 
          }
          add(g, ring(0.036, 0.009, Math.PI), mat(DARK), 0, -0.045, 0.238, 0, 0, Math.PI);
          for (const x of [-0.035, 0.035, 0]) add(g, ball(0.045, 8), mat(dark), x, 0.225, 0.05 - Math.abs(x)).scale.y = 0.8;
        }],
        ['tail', [0, 0.36, -0.28], (g) => { add(g, capsule(0.017, 0.15), mat(hide), 0, -0.08, -0.03, 0.35); add(g, ball(0.04, 8), mat(dark), 0, -0.18, -0.065); }],
      ];
    },
    pose(p, t, moving, beat) {
      p.tail.rotation.z = Math.sin(t * (moving ? 9 : 3)) * 0.5;
      p.head.rotation.x = moving ? Math.sin(beat) * 0.12 : Math.max(0, Math.sin(t * 1.3)) * 0.12;
      p.head.rotation.z = Math.sin(t * 0.9) * 0.05;
    },
  },
  pho: {
    hop: 0.45,
    parts: (c) => [
      ['body', [0, 0, 0], (g) => {
        for (const s of [-1, 1]) add(g, ball(0.075, 10), mat('#E09B2D'), s * 0.09, 0.075, 0.05).scale.set(1, 0.65, 1.25);
        add(g, lathe([[0, 0.09], [0.13, 0.09], [0.21, 0.13], [0.262, 0.22], [0.28, 0.36], [0.285, 0.41], [0.262, 0.41], [0.25, 0.34], [0, 0.33]], 20), mat('#FFD868'));
        add(g, ring(0.274, 0.022), mat('#3E8BD0'), 0, 0.41, 0, Math.PI / 2);
        face(g, 0.265, 0.268, { gap: 0.085, r: 0.038, cheeks: 0.155, mouth: 0.042 });
        add(g, cyl(0.255, 0.255, 0.03, 24), mat('#E39A45'), 0, 0.37, 0);
        for (let i = 0; i < 5; i++) add(g, ring(0.07 + i * 0.02, 0.017), mat(CREAM), -0.05 + (i % 2) * 0.06, 0.395 + (i % 2) * 0.012, 0.03, Math.PI / 2);
        for (const [x, z, a] of [[0.12, -0.07, 0.4], [0.02, -0.14, 1.4], [0.15, 0.05, 2.2]]) add(g, box(0.13, 0.03, 0.085, 0.014), mat('#C0654A'), x, 0.415, z, 0.1, a);
        for (const [x, z] of [[-0.14, -0.09], [-0.1, 0.13], [0.05, 0.12], [-0.17, 0.03]]) add(g, ball(0.03, 8), mat('#5DBB4A'), x, 0.42, z).scale.y = 0.5;
        for (const x of [0, 0.055]) add(g, capsule(0.014, 0.42), mat('#E2503C'), 0.17 + x, 0.55, -0.06, 0.45, 0, -0.5);
      }],
    ],
    pose(p, t, moving, beat) { p.body.rotation.z = moving ? Math.sin(beat) * 0.16 : Math.sin(t * 1.9) * 0.045; },
  },
};

export function createToken(id, color) {
  const token = new THREE.Group(), figure = new THREE.Group();
  const design = DESIGNS[id], inks = [], bodies = [];
  const part = (parent, build) => {
    const g = new THREE.Group(); build(g);
    const body = bake(g, false), [ink] = body.children;
    body.material = BODY; ink.material = INK;
    body.receiveShadow = false; // bóng nhà không làm tối quân cờ
    inks.push(ink); bodies.push(body); parent.add(body);
    return body;
  };
  part(token, (g) => { add(g, lathe([[0, 0], [0.27, 0], [0.285, 0.025], [0.27, 0.05], [0, 0.05]], 20), mat(color)); });
  token.add(figure);
  const joints = {};
  for (const [name, at, build] of design.parts(color)) { joints[name] = part(figure, build); joints[name].position.set(...at); }

  let moving = false, beat = 0;
  bodies.forEach((m, i) => { m.castShadow = i < 2; }); // tay, đuôi, đũa… bóng quá nhỏ, vẽ chỉ tốn máy
  const phase = id.length * 1.7;
  Object.assign(token.userData, {
    hop: design.hop,
    walk(on) { moving = on; beat = 0; },
    /** Thứ tự vẽ: số lớn hơn thì nằm trên. Mỗi quân bắt đầu bằng việc xóa độ sâu nên luôn đè lên những gì vẽ trước. */
    setLayer(order) { inks.forEach((m, i) => { m.renderOrder = order + (i ? 0.5 : 0); }); bodies.forEach((m) => { m.renderOrder = order + 1; }); },
    /** Thở nhẹ khi đứng yên, vung tay lăn bánh khi đi. */
    pose(seconds, dt, active) {
      const t = seconds + phase;
      beat += dt * (Math.PI * 2) / 0.48;
      design.pose(joints, t, moving, beat, dt);
      const breath = moving ? 0 : Math.sin(t * (active ? 4 : 2.2)) * (active ? 0.035 : 0.016);
      figure.scale.set(1 - breath * 0.5, 1 + breath, 1 - breath * 0.5);
    },
    figure,
  });
  inks[0].onBeforeRender = (renderer) => renderer.clearDepth();
  return token;
}

/** Mũi tên chỉ người đang đi, vẽ sau mọi quân cờ. */
export function createMarker() {
  const m = outline(new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.3, 20), mat('#FFFFFF', { emissiveIntensity: 0.35, transparent: true })));
  m.children[0].material = INK;
  m.rotation.x = Math.PI;
  m.renderOrder = m.children[0].renderOrder = 40;
  return m;
}
