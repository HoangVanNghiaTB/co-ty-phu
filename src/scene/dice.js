import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FACE_VALUES, quaternionFor } from './diceMath.js';
import { toTexture } from './boardView.js';
import { outline } from './models.js';
import { TILE_H, fromView } from './layout.js';
import { PACE } from '../game/pace.js';

const SIZE = 0.78;
const FLOOR = TILE_H - 0.03;
const PIPS = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
};

function faceMaterial(value) {
  const el = document.createElement('canvas');
  el.width = el.height = 128;
  const ctx = el.getContext('2d');
  ctx.fillStyle = '#FFFBF2'; ctx.fillRect(0, 0, 128, 128);
  // mặt 1 và 4 chấm đỏ như xúc xắc Á Đông
  ctx.fillStyle = value === 1 || value === 4 ? '#F0584A' : '#4A3428';
  for (const [x, y] of PIPS[value]) { ctx.beginPath(); ctx.arc(64 + x * 30, 64 + y * 30, value === 1 ? 23 : 14.5, 0, 7); ctx.fill(); }
  return new THREE.MeshStandardMaterial({ map: toTexture(el), roughness: 0.5 });
}

export function createDice() {
  const group = new THREE.Group();
  const geometry = new RoundedBoxGeometry(SIZE, SIZE, SIZE, 4, 0.16);
  const materials = FACE_VALUES.map(faceMaterial);
  const dice = [-0.5, 0.5].map((x, i) => {
    const m = new THREE.Mesh(geometry, materials);
    m.castShadow = true;
    const at = fromView(x * 1.2, 2.15);
    m.position.set(at.x, FLOOR + SIZE / 2, at.z);
    m.quaternion.copy(quaternionFor(i ? 6 : 1, i ? -0.3 : 0.4));
    group.add(outline(m));
    return m;
  });

  const spin = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();
  /** Lăn về đúng `values`: xoay ngược từ tư thế cuối nên luôn dừng đúng mặt. */
  function roll(values, animate) {
    const shots = dice.map((mesh, i) => ({
      mesh,
      from: fromView(i ? 3.2 : 2.2, 0.4),
      to: fromView((i ? 0.62 : -0.62) + (Math.random() - 0.5) * 0.16, 2.15 + (Math.random() - 0.5) * 0.3),
      end: quaternionFor(values[i], Math.random() * Math.PI * 2),
      axis: new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, 1).normalize(),
      turns: (2.5 + Math.random()) * Math.PI * 2,
    }));
    return animate(PACE.dice / 1000, (t) => {
      const ease = 1 - (1 - t) ** 3;
      for (const s of shots) {
        s.mesh.quaternion.copy(s.end).premultiply(spin.setFromAxisAngle(s.axis, s.turns * (1 - ease)));
        // nửa chiều cao thật của khối đang xoay, để góc không lún xuống bàn
        const e = m4.makeRotationFromQuaternion(s.mesh.quaternion).elements;
        const lowest = (SIZE / 2) * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9]));
        const bounce = Math.abs(Math.cos(ease * Math.PI * 2.5)) * 1.9 * (1 - ease) ** 1.2;
        s.mesh.position.set(
          THREE.MathUtils.lerp(s.from.x, s.to.x, ease), FLOOR + lowest + bounce,
          THREE.MathUtils.lerp(s.from.z, s.to.z, ease),
        );
      }
    });
  }
  return { group, dice, roll };
}
