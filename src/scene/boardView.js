import * as THREE from 'three';
import { TILES, GROUPS } from '../data/board.js';
import { tileLayout, onTile, TILE_W, TILE_D, TILE_H, HALF } from './layout.js';
import { drawArt, C } from './art.js';
import { createBuilding, createCorner, createFestoon } from './models.js';

const PX = 320; // số pixel cho mỗi đơn vị bàn cờ
const W = TILE_W * PX, H = TILE_D * PX;
const GROUND = 200, STRIP = 372; // ranh giới: nền công trình | tên | giá
const BANDS = { station: '#8E99A8', chance: '#F7C948', fortune: '#F0866A', tax: '#B9AFA0' };
const CORNER_GROUND = { start: '#FFE0A0', hospital: '#DDF0E4', park: '#B9DE8C', airport: '#D3E0E8' };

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

/** state: { color, inkText, rent, blackout } khi ô đã có chủ. */
function paintTile(ctx, tile, state) {
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = tile.group ? GROUPS[tile.group].color : BANDS[tile.type];
  // nền nhạt để công trình nổi lên, vạch đậm phía trước giữ màu của nhóm
  ctx.fillRect(0, 0, W, GROUND);
  ctx.fillStyle = 'rgba(255,252,242,.42)';
  ctx.fillRect(0, 0, W, GROUND - 34);
  if (!state) {
    drawArt(ctx, tile.art, W / 2 - 76, 6, 152);
  }
  ctx.fillStyle = C.ink;
  drawText(ctx, tile.name, W / 2, (GROUND + STRIP) / 2 + 5, W - 16, 88, 2);
  const money = state ? state.rent : tile.price ?? tile.amount ?? (tile.percent && `${tile.percent}%`);
  if (state) {
    ctx.fillStyle = state.blackout ? '#8C8272' : state.color;
    ctx.fillRect(0, STRIP, W, H - STRIP);
  }
  if (money != null) {
    ctx.fillStyle = state ? (state.inkText && !state.blackout ? C.ink : '#FFFFFF') : C.red;
    drawText(ctx, state?.blackout ? 'Mất điện' : `${money}`, W / 2, (STRIP + H) / 2 + 2, W - 24, 122, 1);
  }
  ctx.strokeStyle = C.ink; ctx.lineWidth = 8;
  ctx.strokeRect(2, 2, W - 4, H - 4);
}

/** Mặt giữa: sơn mài đỏ thẫm với các vành hoa văn trống đồng. */
function drawCenter() {
  const S = 1024;
  const [el, ctx] = canvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 60, S / 2, S / 2, S * 0.7);
  g.addColorStop(0, '#FFF3CF'); g.addColorStop(1, '#F6DB9C');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  ctx.translate(S / 2, S / 2); ctx.scale(S / 1536, S / 1536);
  ctx.strokeStyle = ctx.fillStyle = '#E5B65C';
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

export function createBoard() {
  const group = new THREE.Group();
  const slab = (size, h, y, color) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(size, h, size), new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
    m.position.y = y; m.castShadow = m.receiveShadow = true;
    group.add(m);
  };
  slab(HALF * 2 + 0.44, 0.42, -0.21, '#A32A20');
  slab(HALF * 2 + 0.2, 0.08, 0.02, '#F2B93B');
  slab(HALF * 2, TILE_H - 0.03, (TILE_H - 0.03) / 2, '#C9B48A');

  const flat = (w, d, material, y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), material);
    m.position.y = y; m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const inner = (HALF - TILE_D) * 2;
  flat(inner, inner, new THREE.MeshStandardMaterial({ map: drawCenter(), roughness: 0.6 }), TILE_H - 0.01);

  const buildings = TILES.map(() => null);
  const paints = [];
  const tiles = TILES.map((tile, i) => {
    const t = tileLayout(i);
    let material;
    if (t.corner) {
      const [el, ctx] = canvas(64, 64);
      ctx.fillStyle = CORNER_GROUND[tile.type]; ctx.fillRect(0, 0, 64, 64);
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.strokeRect(0, 0, 64, 64);
      material = new THREE.MeshStandardMaterial({ map: toTexture(el), roughness: 0.9 });
      const model = createCorner(tile.type);
      const at = onTile(i, 0, -0.34);
      model.position.set(at.x, TILE_H, at.z); model.rotation.y = Math.PI / 4;
      const text = label(tile.name);
      const near = onTile(i, ...LABEL_AT[tile.type]);
      text.position.set(near.x, TILE_H, near.z);
      group.add(model, text);
    } else {
      const [el, ctx] = canvas(W, H);
      const map = toTexture(el);
      paints[i] = (state) => { paintTile(ctx, tile, state); map.needsUpdate = true; };
      paints[i](null);
      material = new THREE.MeshStandardMaterial({ map, roughness: 0.9 });
    }
    const mesh = flat(t.corner ? TILE_D : TILE_W, TILE_D, material, TILE_H);
    mesh.position.x = t.x; mesh.position.z = t.z; mesh.rotation.y = t.angle;
    mesh.userData.index = i;
    return mesh;
  });

  return {
    group, tiles,
    /** Làm sáng các ô chọn được và làm tối các ô còn lại; danh sách rỗng thì trở về bình thường. */
    highlight(indices) {
      tiles.forEach((t, i) => {
        const on = indices.includes(i);
        t.material.color.set(indices.length && !on ? '#5F5A55' : '#FFFFFF');
        t.material.emissive.set(on ? '#4A3408' : '#000000');
      });
    },
    /** Cập nhật chủ đất và công trình. Trả về công trình mới (nếu có) để tạo hiệu ứng mọc lên. */
    setTile(index, state) {
      const old = buildings[index];
      const key = state && `${state.color}${state.houses}${state.rent}${state.blackout}${state.festival}`;
      if ((old?.key ?? null) === key) return null;
      paints[index](state);
      if (old) group.remove(old.mesh);
      buildings[index] = null;
      if (!state) return null;
      const mesh = createBuilding(state.houses, state.color);
      const at = onTile(index, 0, -0.53);
      mesh.position.set(at.x, TILE_H, at.z); mesh.rotation.y = tileLayout(index).angle;
      if (state.festival > 1) {
        const flag = label(`Lễ hội ×${state.festival}`);
        flag.position.y = 1.35;
        mesh.add(flag, createFestoon());
      }
      group.add(mesh);
      buildings[index] = { mesh, key, look: `${state.color}${state.houses}` };
      return old?.look === buildings[index].look ? null : mesh;
    },
  };
}
