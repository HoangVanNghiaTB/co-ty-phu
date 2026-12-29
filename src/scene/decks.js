// Hai bộ bài Cơ Hội và Khí Vận nằm hai bên chùa Một Cột.
import * as THREE from 'three';
import { toTexture } from './boardView.js';
import { add, bake, box, mat } from './models.js';
import { drawArt, mix, C } from './art.js';
import { TILE_H, fromView } from './layout.js';

const W = 1.25, D = 1.74, SHEETS = 7, THICK = 0.045;
export const DECKS = {
  chance: { name: 'Cơ Hội', art: 'chance', color: '#2F7FC4', at: -2.8 },
  fortune: { name: 'Khí Vận', art: 'envelope', color: '#D9402F', at: 2.8 },
};

/** Vẽ mặt lưng lá bài kín khung canvas. */
export function drawBack(el, deck) {
  const { name, art, color } = DECKS[deck], ctx = el.getContext('2d');
  ctx.save(); ctx.scale(el.width / 360, el.height / 500);
  const frame = (x, y, r, fill, line, width) => {
    ctx.beginPath(); ctx.roundRect(x, y, 360 - x * 2, 500 - y * 2, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = width; ctx.stroke(); }
  };
  frame(0, 0, 0, '#FFF6E0');
  frame(16, 16, 26, color, C.ink, 7);
  frame(34, 34, 16, null, C.gold, 5);
  // hoa văn trống đồng tỏa ra sau hình
  ctx.strokeStyle = mix(color, '#FFFFFF', 0.32); ctx.fillStyle = mix(color, '#FFFFFF', 0.18);
  ctx.save(); ctx.translate(180, 205);
  for (let i = 0; i < 16; i++) { ctx.rotate(Math.PI / 8); ctx.beginPath(); ctx.moveTo(-13, -92); ctx.lineTo(0, -134); ctx.lineTo(13, -92); ctx.fill(); }
  ctx.lineWidth = 5; for (const r of [84, 140]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke(); }
  ctx.restore();
  drawArt(ctx, art, 105, 130, 150);
  ctx.font = '800 74px "Be Vietnam Pro"'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.strokeStyle = C.ink; ctx.lineWidth = 16; ctx.strokeText(name, 180, 408);
  ctx.fillStyle = '#FFFFFF'; ctx.fillText(name, 180, 408);
  ctx.restore();
}

export function createDecks() {
  const group = new THREE.Group(), tops = {};
  const face = new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2);
  for (const [deck, { color, at }] of Object.entries(DECKS)) {
    const el = document.createElement('canvas');
    el.width = 360; el.height = 500;
    drawBack(el, deck);
    const back = new THREE.MeshStandardMaterial({ map: toTexture(el), roughness: 0.7 });
    const pile = new THREE.Group(), g = new THREE.Group();
    // các lá xếp hơi lệch nhau, xen màu để thấy rõ là cả xấp bài
    for (let i = 0; i < SHEETS; i++) add(pile, box(W, THICK, D), mat(i % 2 ? color : '#FFF6E0'), 0, (i + 0.5) * THICK, 0, 0, Math.sin(i * 2.4) * 0.05);
    g.add(bake(pile, false));
    const under = new THREE.Mesh(face, back);
    under.position.y = SHEETS * THICK + 0.004; under.receiveShadow = true;
    const top = bake(add(new THREE.Group(), box(W, THICK, D), mat('#FFF6E0')).parent, false);
    const print = new THREE.Mesh(face, back);
    print.position.y = THICK / 2 + 0.004; print.receiveShadow = true;
    top.add(print);
    top.position.y = (SHEETS + 0.5) * THICK + 0.006; top.rotation.y = 0;
    g.add(under, top);
    const { x, z } = fromView(at, -0.2);
    g.position.set(x, TILE_H, z); g.rotation.y = Math.PI / 4; // quay mặt về phía người xem
    group.add(g);
    tops[deck] = top;
  }
  return { group, tops, width: W };
}
