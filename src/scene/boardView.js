import * as THREE from 'three';
import { TILES, GROUPS } from '../data/board.js';
import { tileLayout, onTile, fromView, TILE_W, TILE_D, TILE_H, HALF } from './layout.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { drawArt, C } from './art.js';
import { createBuilding, createCorner, createFestoon, createTrain, SHARED } from './models.js';

const LIT = SHARED.clone(); // công trình trên ô đang sáng, khi cảnh xung quanh tối đi
const PX = 320; // số pixel cho mỗi đơn vị bàn cờ
const W = TILE_W * PX, H = TILE_D * PX;
const GROUND = 200, STRIP = 372; // ranh giới: nền công trình | tên | giá
const BANDS = { station: '#8E99A8', chance: '#F7C948', fortune: '#F0866A', tax: '#B9AFA0' };
const CORNER_GROUND = { start: '#FFE5A8', hospital: '#D8F5E6', park: '#BDEB97', airport: '#CFEAF5' };

// nhãn góc lệch ra phía ngoài để không che ô bên cạnh
const LABEL_AT = { start: [0, 0.72], hospital: [-0.42, 0.55], park: [0, 0.27], airport: [0.42, 0.55] };

function canvas(w, h) {
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  return [el, el.getContext('2d')];
}

export function toTexture(el) {
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

/** Chữ lớn nhất có thể mà vẫn vừa khung, tối đa `maxLines` dòng. */
function drawText(ctx, text, cx, cy, width, maxSize, maxLines, outline) {
  const words = text.split(' ');
  for (let size = maxSize; ; size -= 2) {
    ctx.font = `800 ${size}px "Be Vietnam Pro"`;
    const lines = [];
    for (const word of words) {
      const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && ctx.measureText(joined).width <= width) lines[lines.length - 1] = joined;
      else lines.push(word);
    }
    if (size > 20 && (lines.length > maxLines || lines.some((l) => ctx.measureText(l).width > width))) continue;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    lines.forEach((l, i) => {
      const y = cy + (i - (lines.length - 1) / 2) * size * 1.08;
      if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = size * 0.28; ctx.strokeText(l, cx, y); }
      ctx.fillText(l, cx, y);
    });
    return;
  }
}

/** state: { color, inkText, rent, blackout } khi ô đã có chủ. `offer`: tiền nhận được nếu bán, hiện thay cho tiền thuê. */
function paintTile(ctx, tile, state, offer) {
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = tile.group ? GROUPS[tile.group].color : BANDS[tile.type];
  // nền nhạt để công trình nổi lên, vạch đậm phía trước giữ màu của nhóm
  ctx.fillRect(0, 0, W, GROUND);
  ctx.fillStyle = 'rgba(255,252,242,.42)';
  ctx.fillRect(0, 0, W, GROUND - 34);
  if (state?.festival > 1) { // tia nắng vàng tỏa ra sau công trình, và viền vàng quanh ô
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, GROUND); ctx.clip();
    ctx.fillStyle = '#FFD75E'; ctx.fillRect(0, 0, W, GROUND);
    ctx.fillStyle = '#FF9F45';
    for (let i = 0; i < 16; i += 2) { ctx.beginPath(); ctx.moveTo(W / 2, GROUND * 0.55); ctx.arc(W / 2, GROUND * 0.55, W, (i * Math.PI) / 8, ((i + 1) * Math.PI) / 8); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = '#FFEDB0'; ctx.fillRect(0, GROUND, W, STRIP - GROUND);
  }
  const station = tile.type === 'station';
  if (station) { // sân ga có đường ray, tên trắng trên nền xanh đen như biển tên ga
    ctx.fillStyle = '#C9DCE8'; ctx.fillRect(0, 0, W, GROUND);
    ctx.fillStyle = '#9A6B45'; for (let x = 8; x < W; x += 38) ctx.fillRect(x, 58, 20, 92);
    ctx.fillStyle = '#5E6E7D'; ctx.fillRect(0, 70, W, 11); ctx.fillRect(0, 126, W, 11);
    ctx.fillStyle = '#2F4A63'; ctx.fillRect(0, GROUND - 20, W, STRIP - GROUND + 20);
    ctx.fillStyle = '#FFC341'; ctx.fillRect(0, GROUND - 20, W, 11); ctx.fillRect(0, STRIP - 11, W, 11);
  } else if (!state) {
    drawArt(ctx, tile.art, W / 2 - 76, 6, 152);
  }
  ctx.fillStyle = station ? '#FFFFFF' : C.ink;
  drawText(ctx, tile.name, W / 2, (GROUND + STRIP) / 2 + (station ? -4 : 5), W - 16, station ? 74 : 88, 2);
  const money = offer ? `+${offer}` : state ? state.rent : tile.price ?? tile.amount ?? (tile.percent && `${tile.percent}%`);
  if (state) {
    ctx.fillStyle = offer ? '#FFF27A' : state.blackout ? '#8C8272' : state.color;
    ctx.fillRect(0, STRIP, W, H - STRIP);
  }
  if (money != null) {
    ctx.fillStyle = offer ? '#1F7A33' : state ? (state.inkText && !state.blackout ? C.ink : '#FFFFFF') : '#D93A2B';
    drawText(ctx, state?.blackout && !offer ? 'Mất điện' : `${money}`, W / 2, (STRIP + H) / 2 + 2, W - 24, 122, 1);
  }
  // gờ nổi: sáng ở cạnh trên trái, tối ở cạnh dưới phải
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.moveTo(11, H - 14); ctx.lineTo(11, 11); ctx.lineTo(W - 14, 11); ctx.stroke();
  ctx.strokeStyle = 'rgba(120,70,40,.2)'; ctx.beginPath(); ctx.moveTo(14, H - 11); ctx.lineTo(W - 11, H - 11); ctx.lineTo(W - 11, 14); ctx.stroke();
  ctx.strokeStyle = '#7A5A45'; ctx.lineWidth = 9;
  ctx.strokeRect(2, 2, W - 4, H - 4);
  if (state?.festival > 1) { ctx.strokeStyle = '#FFC21F'; ctx.lineWidth = 12; ctx.strokeRect(12, 12, W - 24, H - 24); }
}

/** Mặt giữa: sơn mài đỏ thẫm với các vành hoa văn trống đồng. */
function drawCenter() {
  const S = 1024;
  const [el, ctx] = canvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 60, S / 2, S / 2, S * 0.7);
  g.addColorStop(0, '#FFF8E0'); g.addColorStop(1, '#FFE8B0');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  ctx.translate(S / 2, S / 2); ctx.scale(S / 1536, S / 1536);
  ctx.strokeStyle = ctx.fillStyle = '#F2D08A';
  const ring = (r, lw = 5) => { ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke(); };
  const around = (n, fn) => {
    for (let i = 0; i < n; i++) { ctx.save(); ctx.rotate((i / n) * Math.PI * 2); fn(i); ctx.restore(); }
  };
  [350, 362, 425, 437, 580, 592, 650, 662, 725].forEach((r) => ring(r));
  ring(738, 9);
  around(60, () => { ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, -394, 15, 0, 7); ctx.stroke(); });
  around(14, () => {
    ctx.translate(0, -508);
    ctx.fill(new Path2D('M-92 4 L-44 -10 Q-30 -20 -18 -10 L8 -6 L34 -48 L44 -44 L36 -4 L92 -18 L98 -8 L58 8 L96 24 L88 32 L34 14 L14 46 L2 44 L6 12 Q-20 14 -34 0Z'));
  });
  around(90, () => { ctx.beginPath(); ctx.moveTo(-14, -600); ctx.lineTo(0, -642); ctx.lineTo(14, -600); ctx.fill(); });
  around(120, () => { ctx.fillRect(-3, -716, 6, 44); });
  return toTexture(el);
}

function label(text) {
  const [el, ctx] = canvas(640, 220);
  ctx.fillStyle = '#FFFFFF';
  drawText(ctx, text, 320, 112, 590, 92, 2, C.ink);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: toTexture(el), depthTest: false, transparent: true }));
  s.scale.set(1.9, 0.653, 1);
  s.renderOrder = 5;
  return s;
}

const badges = new Map();
/** Biển "Lễ hội" hình dải lụa đỏ viền vàng, lơ lửng trên thành phố. */
function festivalBadge(level) {
  if (!badges.has(level)) {
    const [el, ctx] = canvas(560, 200);
    ctx.lineJoin = 'round'; ctx.strokeStyle = C.ink; ctx.lineWidth = 9;
    const shape = (color, d) => { const path = new Path2D(d); ctx.fillStyle = color; ctx.fill(path); ctx.stroke(path); };
    shape('#A82A1E', 'M10 62 H110 V170 H10 L44 116 Z'); shape('#A82A1E', 'M550 62 H450 V170 H550 L516 116 Z');
    shape('#E8402E', 'M62 30 H498 V144 H62 Z');
    ctx.strokeStyle = '#FFD257'; ctx.lineWidth = 6; ctx.strokeRect(76, 44, 408, 86);
    ctx.fillStyle = '#FFF3CF';
    drawText(ctx, `Lễ hội ×${level}`, 280, 90, 384, 74, 1);
    badges.set(level, new THREE.SpriteMaterial({ map: toTexture(el), depthTest: false, transparent: true }));
  }
  const s = new THREE.Sprite(badges.get(level));
  s.scale.set(1.75, 0.625, 1);
  s.renderOrder = 6;
  return s;
}

/** Giấy màu rơi lất phất quanh thành phố có lễ hội. Chỉ tốn một lượt vẽ. */
function confettiRain() {
  const COUNT = 26, colors = ['#DB3B2B', '#F5B31F', '#3A9B48', '#2369B3', '#F48FB1'];
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.09), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), COUNT);
  mesh.frustumCulled = false;
  const bits = Array.from({ length: COUNT }, (_, i) => {
    mesh.setColorAt(i, new THREE.Color(colors[i % 5]));
    return { x: (Math.random() - 0.5) * 1.1, z: (Math.random() - 0.5) * 0.7, phase: Math.random(), speed: 0.16 + Math.random() * 0.12 };
  });
  const o = new THREE.Object3D();
  const move = (seconds) => {
    bits.forEach((b, i) => {
      const t = (seconds * b.speed + b.phase) % 1;
      o.position.set(b.x + Math.sin(seconds * 1.6 + i) * 0.06, 1.55 * (1 - t), b.z);
      o.rotation.set(seconds * 2 + i, seconds * 1.4 + i * 2, 0);
      o.scale.setScalar(Math.min(1, Math.sin(t * Math.PI) * 4));
      o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  move(0);
  return { mesh, move };
}

/** Khung sáng viền quanh một ô, quầng sáng lan nhẹ ra ngoài. */
function glowFrame(w, d) {
  const edge = 0.26, k = 160;
  const [el, ctx] = canvas((w + edge * 2) * k, (d + edge * 2) * k);
  const frame = (color, width, blur = 0) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.shadowColor = color; ctx.shadowBlur = blur;
    ctx.strokeRect(edge * k, edge * k, w * k, d * k);
  };
  // xanh sáng: màu nền bàn cờ toàn vàng, đỏ, cam nên viền ấm sẽ bị chìm
  frame('#0096FF', 34, 36); frame('#0096FF', 34, 36);
  frame('#3DE4FF', 24); frame('#FFFFFF', 11);
  ctx.clearRect(edge * k + 10, edge * k + 10, w * k - 20, d * k - 20); // bên trong để trống cho dễ đọc giá
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w + edge * 2, d + edge * 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: toTexture(el), transparent: true, depthWrite: false }),
  );
  mesh.visible = false;
  return mesh;
}

export function createBoard() {
  const group = new THREE.Group();
  const slab = (size, h, y, color) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(size, h, size, 3, Math.min(0.14, h * 0.45)), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
    m.position.y = y; m.castShadow = m.receiveShadow = true;
    group.add(m);
  };
  slab(HALF * 2 + 0.6, 0.46, -0.2, '#EE6A4C');
  slab(HALF * 2 + 0.26, 0.12, 0.02, '#FFCF62');
  slab(HALF * 2, TILE_H - 0.03, (TILE_H - 0.03) / 2, '#C9B48A');

  const flat = (w, d, material, y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), material);
    m.position.y = y; m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const inner = (HALF - TILE_D) * 2;
  flat(inner, inner, new THREE.MeshStandardMaterial({ map: drawCenter(), roughness: 0.6 }), TILE_H - 0.01);

  let turnWheel = () => {};
  const buildings = TILES.map(() => null);
  const BADGE_Y = 1.62;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let festive = null; // { index, badge, height, rain }
  const paints = [], corners = [], trains = [];
  let lit = [], offers = {};
  const tiles = TILES.map((tile, i) => {
    const t = tileLayout(i);
    let material;
    if (t.corner) {
      const [el, ctx] = canvas(64, 64);
      ctx.fillStyle = CORNER_GROUND[tile.type]; ctx.fillRect(0, 0, 64, 64);
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.strokeRect(0, 0, 64, 64);
      material = new THREE.MeshStandardMaterial({ map: toTexture(el), roughness: 0.9 });
      const model = createCorner(tile.type);
      if (model.userData.turn) turnWheel = model.userData.turn;
      const at = onTile(i, 0, -0.34);
      model.position.set(at.x, TILE_H, at.z); model.rotation.y = Math.PI / 4;
      const text = label(tile.name);
      const near = onTile(i, ...LABEL_AT[tile.type]);
      text.position.set(near.x, TILE_H, near.z);
      group.add(model, text);
      corners[i] = { model, text };
    } else {
      const [el, ctx] = canvas(W, H);
      const map = toTexture(el);
      let last = null;
      paints[i] = (state = last) => { last = state; paintTile(ctx, tile, state, offers[i]); map.needsUpdate = true; };
      paints[i](null);
      if (tile.type === 'station') {
        const at = onTile(i, 0.06, -0.42);
        trains[i] = createTrain(); trains[i].scale.setScalar(0.82); // nhỏ vừa đủ để không che giá ô phía sau
        trains[i].position.set(at.x, TILE_H, at.z); trains[i].rotation.y = t.angle;
        group.add(trains[i]);
      }
      material = new THREE.MeshStandardMaterial({ map, roughness: 0.9 });
    }
    const mesh = flat(t.corner ? TILE_D : TILE_W, TILE_D, material, TILE_H);
    mesh.position.x = t.x; mesh.position.z = t.z; mesh.rotation.y = t.angle;
    mesh.userData.index = i;
    return mesh;
  });

  const frames = { corner: glowFrame(TILE_D, TILE_D), side: glowFrame(TILE_W, TILE_D) };
  group.add(frames.corner, frames.side);

  return {
    group, tiles, turnWheel: (angle) => turnWheel(angle),
    /** Làm sáng viền ô sắp đi tới; null thì tắt. */
    setTarget(index) {
      frames.corner.visible = frames.side.visible = false;
      if (index == null) return;
      const { x, z, angle, corner } = tileLayout(index);
      const frame = corner ? frames.corner : frames.side;
      frame.position.set(x, TILE_H + 0.012, z); frame.rotation.y = angle;
      frame.visible = true;
    },
    /** Chuyển động nhẹ của viền sáng và lễ hội; không cần vẽ lại bóng. */
    animate(seconds) {
      if (still) return;
      for (const f of Object.values(frames)) f.material.opacity = 0.86 + Math.sin(seconds * 4) * 0.14;
      if (!festive) return;
      festive.badge.position.y = festive.height + Math.sin(seconds * 2) * 0.04;
      festive.rain.move(seconds);
    },
    /** Các ô (cùng công trình trên đó) giữ nguyên độ sáng khi cả cảnh tối đi. */
    highlight(indices) {
      lit = indices;
      tiles.forEach((t, i) => {
        const on = indices.includes(i);
        t.material.color.setScalar(1);
        t.material.emissive.set(on ? '#3A2A08' : '#000000');
        for (const model of [corners[i]?.model, trains[i], buildings[i]?.mesh])
          model?.traverse((m) => { if (m.material === SHARED || m.material === LIT) m.material = on ? LIT : SHARED; });
      });
    },
    /** Ghi tiền bán được lên các ô: { ô: số tiền }; {} là trở lại như thường. */
    setOffers(next) {
      const changed = new Set([...Object.keys(offers), ...Object.keys(next)]);
      offers = next;
      for (const i of changed) paints[i]();
    },
    /** `level` là độ sáng của đèn (1 là bình thường): ô đang chọn được bù lại cho vừa đủ sáng. */
    setLight(level) {
      LIT.color.setScalar(1 / level);
      for (const i of lit) tiles[i].material.color.setScalar(1 / level);
      corners.forEach((c, i) => c.text.material.color.setScalar(lit.includes(i) ? 1 : level));
    },
    /** Cập nhật chủ đất và công trình. Trả về công trình mới để tạo hiệu ứng mọc lên, và công trình vừa mất (bán, bị gió thổi) để cho sụp. */
    setTile(index, state) {
      const old = buildings[index];
      const key = state && `${state.color}${state.houses}${state.rent}${state.blackout}${state.festival}`;
      if ((old?.key ?? null) === key) return {};
      paints[index](state);
      if (old) group.remove(old.mesh);
      const fallen = old && (!state || state.houses < old.houses) ? old : null;
      fallen?.mesh.children.slice(1).forEach((m) => fallen.mesh.remove(m)); // cờ hoa, biển lễ hội thì cất luôn
      buildings[index] = null;
      if (festive?.index === index) { festive.rain.mesh.dispose(); festive = null; }
      if (!state) return { fallen };
      const mesh = createBuilding(state.houses, state.color);
      const at = trains[index] ? onTile(index, -0.36, -0.68) : onTile(index, 0, -0.53); // ở ga thì cờ cắm sau tàu
      mesh.position.set(at.x, TILE_H, at.z); mesh.rotation.y = tileLayout(index).angle;
      if (state.festival > 1) {
        const badge = festivalBadge(state.festival), rain = confettiRain();
        // hai cạnh dưới, đoạn gần góc: đẩy biển vào khoảng trống giữa bàn để không che giá ô phía sau
        const side = index < 8 ? 1 : index > 24 ? -1 : 0;
        const depth = side === 1 ? index - 3 : 29 - index;
        if (side && depth > 0) {
          const { x, z } = fromView(side * (0.55 + depth * 0.2), 0);
          badge.position.set(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -tileLayout(index).angle);
        }
        const height = BADGE_Y - (side && depth > 0 ? depth * 0.15 : 0);
        badge.position.y = height;
        mesh.add(createFestoon(), badge, rain.mesh);
        festive = { index, badge, height, rain };
      }
      group.add(mesh);
      buildings[index] = { mesh, key, look: `${state.color}${state.houses}`, houses: state.houses, color: state.color };
      return { fallen, built: old?.look === buildings[index].look ? null : mesh };
    },
  };
}
