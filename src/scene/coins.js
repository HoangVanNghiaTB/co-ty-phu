// Tiền của mỗi người xếp thành cọc xu ngoài cạnh bàn cờ gần bảng tên người đó.
import * as THREE from 'three';
import { coinsOf, perStack, slices } from '../game/coins.js';
import { hull, outline } from './models.js';
import { tileLayout, fromView, HALF, PER_SIDE } from './layout.js';

const R = 0.27, THICK = 0.046, GAP = 0.63, PER_ROW = 10, GROUND_Y = -0.43;
const MAX = 4000, MAX_STACKS = 260;

/** Chỗ của cọc thứ `k` cạnh bàn cờ phía người ngồi ghế `slot`. */
function place(slot, k) {
  const mid = tileLayout(slot * PER_SIDE + PER_SIDE / 2), far = Math.hypot(mid.x, mid.z);
  const ox = mid.x / far, oz = mid.z / far; // hướng ra ngoài
  const out = HALF + 1.02 + Math.floor(k / PER_ROW) * GAP, along = ((k % PER_ROW) - (PER_ROW - 1) / 2) * GAP;
  return { x: ox * out - oz * along, y: GROUND_Y, z: oz * out + ox * along };
}
/** Chỗ của cọc thứ `k` khi tiền vào tới giữa bàn cờ, trước hồ sen. */
function middle(k, count) {
  const wide = Math.min(4, count), row = Math.floor(k / wide);
  const { x, z } = fromView(((k % wide) - (wide - 1) / 2) * GAP, 1.05 + row * 0.5);
  return { x, y: 0.22, z };
}

export function createCoins() {
  const group = new THREE.Group(), o = new THREE.Object3D();
  const instanced = (geometry, material, count) => {
    const m = new THREE.InstancedMesh(geometry, material, count);
    m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(m);
    return m;
  };
  const disc = new THREE.CylinderGeometry(R, R, THICK, 16).translate(0, THICK / 2, 0);
  const coins = instanced(disc, new THREE.MeshStandardMaterial({ roughness: 0.55 }), MAX);
  coins.castShadow = coins.receiveShadow = true;
  // sáng tối xen kẽ để đếm được từng đồng
  const gold = ['#FFD257', '#EDA628'].map((c) => new THREE.Color(c));
  for (let i = 0; i < MAX; i++) coins.setColorAt(i, gold[i % 2]);
  const body = new THREE.CylinderGeometry(R, R, 1, 16).translate(0, 0.5, 0);
  outline(new THREE.Mesh(body)); // tính sẵn hướng phình cho viền mực
  const rims = instanced(body, hull('#4A3428', 0.03), MAX_STACKS);
  const holes = instanced(new THREE.PlaneGeometry(0.17, 0.17).rotateX(-Math.PI / 2).rotateY(Math.PI / 4), new THREE.MeshBasicMaterial({ color: '#7A5210' }), MAX_STACKS);

  const cash = [0, 0, 0, 0];
  let flights = []; // { slot, from, to, per, gain, t }

  function draw() {
    let n = 0, s = 0;
    const stack = (x, y, z, count, size = 1) => {
      if (s >= MAX_STACKS || n + count > MAX || size <= 0) return;
      o.rotation.set(0, 0, 0); o.scale.setScalar(size);
      for (let i = 0; i < count; i++) {
        o.position.set(x, y + i * THICK * size, z); o.updateMatrix();
        coins.setMatrixAt(n, o.matrix); coins.setColorAt(n++, gold[i % 2]);
      }
      const high = count * THICK * size;
      o.position.set(x, y + high + 0.004, z); o.updateMatrix(); holes.setMatrixAt(s, o.matrix);
      o.position.set(x, y, z); o.scale.set(size, high, size); o.updateMatrix(); rims.setMatrixAt(s++, o.matrix);
    };
    cash.forEach((money, slot) => {
      const total = coinsOf(money), coming = flights.filter((f) => f.slot === slot && f.gain).map((f) => f.from);
      const per = perStack(total);
      for (const { stack: k, count } of slices(0, Math.min(total, ...coming), per)) { const p = place(slot, k); stack(p.x, p.y, p.z, count); }
    });
    for (const f of flights) {
      if (f.t == null) continue; // còn chờ tiền của người trả vào tới bàn cờ
      const t = f.gain ? 1 - f.t : f.t, k = t * t * (3 - 2 * t); // 0 là ở cạnh bàn, 1 là ở giữa bàn cờ
      const parts = slices(f.from, f.to, f.per);
      parts.forEach(({ stack: at, base, count }, i) => {
        const a = place(f.slot, at), b = middle(i, parts.length), low = a.y + base * THICK;
        // nhấc qua đầu nhà cửa ở rìa bàn, tới giữa thì chìm mất
        stack(a.x + (b.x - a.x) * k, low + (b.y - low) * k + Math.sin(k * Math.PI) * 1.25, a.z + (b.z - a.z) * k, count, Math.min(1, (1 - t) / 0.12));
      });
    }
    coins.count = n; rims.count = holes.count = s;
    for (const m of [coins, rims, holes]) m.instanceMatrix.needsUpdate = true;
    coins.instanceColor.needsUpdate = true;
  }

  return {
    group,
    /** Đặt thẳng số tiền, không có chuyển động. Đang có tiền ra vào thì để yên, vì sổ đã tính rồi. */
    set(slot, money) {
      if (cash[slot] === money || flights.some((f) => f.slot === slot)) return false;
      cash[slot] = money; draw();
      return true;
    },
    clear() { flights = []; cash.fill(0); draw(); },
    /** Ghi sổ `amount` rồi trả về hàm vẽ chuyển động của những đồng xu đó (0 đến 1); null là không có đồng nào đổi chỗ. */
    move(slot, amount) {
      const before = coinsOf(cash[slot]);
      cash[slot] += amount;
      const after = coinsOf(cash[slot]);
      if (before === after) return null;
      const flight = { slot, gain: after > before, from: Math.min(before, after), to: Math.max(before, after), per: perStack(Math.max(before, after)), t: null };
      flights.push(flight);
      if (flight.gain) draw(); else flight.t = 0;
      return (t) => { flight.t = t; if (t === 1) flights = flights.filter((f) => f !== flight); draw(); };
    },
  };
}
