// Hình minh họa kiểu tranh in mộc bản, vẽ trong khung 100 x 100.
export const C = {
  paper: '#FFF6E0', red: '#B5342B', gold: '#E0A526', indigo: '#2B4C6F',
  green: '#4F7A4A', ink: '#2A2522', sky: '#A9C8C6', wood: '#8A5A34', pink: '#DB8FA5',
};

function pen(ctx) {
  const paint = (fill, stroke = true) => {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) ctx.stroke();
  };
  const p = {
    poly(fill, ...pts) {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      ctx.closePath(); paint(fill);
    },
    rect(fill, x, y, w, h) { ctx.beginPath(); ctx.rect(x, y, w, h); paint(fill); },
    circle(fill, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); paint(fill); },
    oval(fill, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, 7); paint(fill); },
    path(fill, d) {
      const path = new Path2D(d);
      if (fill) { ctx.fillStyle = fill; ctx.fill(path); }
      ctx.stroke(path);
    },
    line(d, color = C.ink, width = 3) {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(new Path2D(d)); ctx.restore();
    },
    text(s, x, y, size, color) {
      ctx.fillStyle = color; ctx.font = `800 ${size}px "Be Vietnam Pro"`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
    },
    sun: (x = 76, y = 24, r = 11) => p.circle(C.red, x, y, r),
    waves(y = 78, color = C.indigo) {
      for (const [dy, dx] of [[0, 0], [10, 8]])
        p.line(`M${4 + dx} ${y + dy} q8 -8 16 0 t16 0 t16 0 t16 0 t16 0`, color, 4);
    },
    roof: (y, half, h, fill = C.red) =>
      p.path(fill, `M${50 - half} ${y} Q${50 - half * 0.55} ${y - 2} ${50 - half * 0.4} ${y - h} H${50 + half * 0.4} Q${50 + half * 0.55} ${y - 2} ${50 + half} ${y} Z`),
  };
  return p;
}

const ART = {
  boat(p) { p.sun(); p.path(C.wood, 'M12 60 Q50 80 88 60 Q80 80 50 80 Q20 80 12 60Z'); p.path(C.gold, 'M34 64 Q50 34 66 64Z'); p.waves(86); },
  market(p) {
    p.path(C.wood, 'M8 60 Q50 78 92 60 Q84 82 50 82 Q16 82 8 60Z');
    p.circle(C.red, 34, 57, 8); p.circle(C.gold, 48, 60, 8); p.circle(C.green, 62, 58, 8);
    p.line('M78 62 V18'); p.circle(C.gold, 78, 20, 7); p.waves(88);
  },
  mountain(p) { p.sun(50, 26, 12); p.poly(C.green, 4, 86, 34, 28, 60, 86); p.poly(C.indigo, 36, 86, 68, 36, 96, 86); p.line('M44 88 q8 -10 0 -18 t-4 -16', C.paper, 4); },
  rice(p) { // đồng lúa chín: bông lúa trĩu hạt trước ruộng phẳng
    p.sun(80, 20, 10);
    p.rect(C.green, 4, 74, 92, 18);
    p.line('M6 83 H94', C.gold, 4);
    for (const [x, h, s] of [[26, 44, -1], [50, 26, 1], [70, 46, 1]]) {
      p.line(`M${x} 80 Q${x} ${h + 8} ${x + s * 12} ${h}`, C.green, 5);
      for (let i = 0; i < 4; i++) p.oval(C.gold, x + s * (6 + i * 5), h + 1 + i * i * 2.2, 4.6, 7.5, -s * (1 - i * 0.3));
    }
  },
  blossom(p) { p.line('M10 88 Q46 70 84 20 M42 66 Q40 44 24 32', C.wood, 6); for (const [x, y] of [[24, 30], [44, 52], [64, 46], [84, 22], [66, 70]]) { p.circle(C.pink, x, y, 11); p.circle(C.gold, x, y, 3); } },
  rong(p) { p.path(C.gold, 'M22 62 Q34 40 38 8 H62 Q66 40 78 62Z'); p.rect(C.wood, 28, 62, 44, 14); p.line('M32 76 V92 M50 76 V92 M68 76 V92', C.ink, 5); },
  coffee(p) { p.path(C.red, 'M20 44 H70 Q70 84 45 84 Q20 84 20 44Z'); p.path(null, 'M70 50 Q90 50 84 64 Q78 74 66 70'); p.line('M12 90 H80 M34 34 q-8 -10 0 -18 M52 34 q-8 -10 0 -18', C.ink, 4); },
  pine(p) { for (const [x, s] of [[28, 0.8], [72, 0.8], [50, 1.1]]) { p.rect(C.wood, x - 4, 74, 8, 16); for (const k of [0, 1, 2]) { const y = 76 - k * 19 * s; const w = (26 - k * 6) * s; p.poly(C.green, x - w, y, x, y - 28 * s, x + w, y); } } },
  cham(p) { p.rect(C.red, 30, 40, 40, 50); p.rect(C.red, 36, 24, 28, 16); p.poly(C.red, 40, 24, 50, 6, 60, 24); p.path(C.ink, 'M42 90 V66 Q50 50 58 66 V90Z'); },
  dune(p) { p.sun(30, 26); p.path(C.gold, 'M2 90 V64 Q36 34 60 62 Q80 46 98 58 V90Z'); p.path('#D9772B', 'M2 90 V80 Q50 56 98 82 V90Z'); },
  palm(p) { p.sun(22, 28); p.line('M58 88 Q52 60 62 34', C.wood, 7); for (const d of ['Q40 14 26 40', 'Q48 6 40 10', 'Q80 10 92 36', 'Q70 46 80 60', 'Q50 40 40 58']) p.path(C.green, `M62 34 ${d} Q56 26 62 34Z`); p.waves(88); },
  gate(p) { p.rect(C.gold, 8, 58, 84, 32); for (const x of [18, 42, 66]) p.path(C.ink, `M${x} 90 V74 Q${x + 8} 62 ${x + 16} 74 V90Z`); p.rect(C.paper, 28, 40, 44, 18); p.roof(42, 38, 16); p.roof(24, 24, 14); },
  lantern(p) { p.line('M4 14 Q50 28 96 14'); for (const [x, y, c] of [[24, 46, C.red], [52, 58, C.gold], [80, 44, C.indigo]]) { p.line(`M${x} 18 V${y - 18} M${x} ${y + 16} V${y + 32}`, C.ink, 3); p.oval(c, x, y, 13, 17); } },
  bridge(p) { p.path(null, 'M6 62 H94'); p.line('M4 58 q12 -34 24 0 t24 0 t24 0 q6 -20 14 -20', C.gold, 9); p.circle(C.red, 90, 36, 6); p.line('M20 62 V80 M50 62 V80 M80 62 V80', C.ink, 5); p.waves(86); },
  karst(p) { p.path(C.green, 'M4 76 Q8 28 24 26 Q40 28 42 76Z'); p.path(C.green, 'M58 76 Q60 40 76 36 Q94 40 96 76Z'); p.path(C.wood, 'M34 78 Q50 86 66 78 Q60 88 50 88 Q40 88 34 78Z'); p.poly(C.gold, 42, 66, 50, 56, 58, 66); p.waves(92); },
  flame(p) { p.line('M50 92 Q48 70 50 56', C.green, 6); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.95; p.oval(C.red, 50 + Math.cos(a) * 21, 44 + Math.sin(a) * 21, 18, 11, a); } p.circle(C.gold, 50, 44, 8); },
  junk(p) { p.path(C.green, 'M2 74 Q6 40 18 38 Q32 42 34 74Z'); p.path(C.red, 'M40 66 Q36 34 54 14 V66Z'); p.path(C.gold, 'M58 66 V22 Q84 40 80 66Z'); p.path(C.wood, 'M30 68 H92 Q86 84 74 84 H44 Q34 82 30 68Z'); p.waves(90); },
  lighthouse(p) { p.poly(C.gold, 58, 22, 98, 8, 98, 34); p.path(C.green, 'M6 90 Q46 62 94 90Z'); p.poly(C.paper, 36, 80, 41, 30, 59, 30, 64, 80); p.poly(C.red, 38, 62, 40, 46, 60, 46, 62, 62); p.rect(C.gold, 41, 18, 18, 12); p.poly(C.red, 38, 18, 50, 6, 62, 18); },
  island(p) { p.sun(24, 26); p.path(C.green, 'M10 74 Q24 40 44 50 Q62 22 90 74Z'); p.path(C.gold, 'M4 76 Q50 64 96 76 Q50 86 4 76Z'); p.waves(90); },
  fish(p) { p.path(C.red, 'M14 48 Q44 14 72 46 L92 28 V68 L72 52 Q44 82 14 48Z'); p.circle(C.paper, 32, 44, 5); p.line('M46 34 q8 14 0 28 M58 38 q6 10 0 20'); p.waves(86); },
  turtle(p) { p.path(C.green, 'M14 80 Q50 66 86 80Z'); p.rect(C.paper, 32, 54, 36, 20); p.rect(C.paper, 38, 34, 24, 16); p.roof(54, 24, 8); p.roof(34, 17, 14); p.path(C.ink, 'M45 74 V66 Q50 58 55 66 V74Z'); p.waves(88, C.green); },
  city(p) { p.rect(C.gold, 8, 50, 22, 40); p.path(C.indigo, 'M34 90 Q34 30 50 8 Q62 30 60 90Z'); p.oval(C.red, 60, 40, 11, 4); p.rect(C.red, 66, 38, 24, 52); for (const y of [48, 60, 72]) p.line(`M72 ${y} H84 M13 ${y + 10} H25`, C.paper, 4); },
  train(p) { p.rect(C.green, 14, 28, 34, 40); p.rect(C.paper, 20, 36, 20, 14); p.rect(C.red, 48, 44, 38, 24); p.rect(C.ink, 70, 28, 9, 16); for (const x of [28, 52, 74]) p.circle(C.gold, x, 74, 10); p.line('M4 87 H96', C.ink, 4); },
  bulb(p) { p.circle(C.gold, 50, 42, 26); p.rect(C.indigo, 40, 66, 20, 20); p.line('M42 46 L48 36 L52 48 L58 38 M50 4 V10 M10 42 H16 M84 42 H90', C.red, 4); },
  drop(p) { p.path(C.indigo, 'M50 8 Q82 50 76 66 Q70 90 50 90 Q30 90 24 66 Q18 50 50 8Z'); p.line('M36 62 Q38 76 50 78', C.paper, 5); },
  chance(p) { p.circle(C.gold, 50, 50, 40); p.text('?', 50, 53, 66, C.red); },
  envelope(p) { p.rect(C.red, 22, 8, 56, 84); p.path(C.red, 'M22 8 H78 L50 38Z'); p.circle(C.gold, 50, 56, 15); p.rect(C.red, 45, 51, 10, 10); },
  coin(p) { p.circle(C.gold, 50, 50, 38); p.circle(null, 50, 50, 30); p.rect(C.paper, 39, 39, 22, 22); },
  toy(p) { p.rect(C.wood, 45, 8, 10, 24); p.path(C.red, 'M14 40 Q50 18 86 40 Q80 62 50 84 Q20 62 14 40Z'); p.path(C.gold, 'M17 50 Q50 64 83 50 Q78 60 68 69 Q50 76 32 69 Q22 60 17 50Z'); p.poly(C.ink, 45, 81, 55, 81, 50, 95); },
  nonla(p) { p.path(C.red, 'M24 96 Q28 74 50 72 Q72 74 76 96Z'); p.circle('#E8B98C', 50, 58, 19); p.line('M43 60 v2 M57 60 v2 M44 68 q6 5 12 0'); p.path('#EBD49B', 'M6 52 Q40 34 50 10 Q60 34 94 52 Q50 64 6 52Z'); p.line('M24 45 Q50 54 76 45 M37 32 Q50 38 63 32', '#B98F4B', 3); },
  xichlo(p) { p.path(C.indigo, 'M8 50 Q8 14 42 14 Q50 14 50 22 L34 28 V50Z'); p.rect(C.gold, 14, 50, 42, 12); p.line('M56 60 L80 60 L74 34 M66 34 H82', C.ink, 5); p.circle(C.paper, 28, 76, 15); p.circle(C.paper, 80, 76, 15); p.circle(C.ink, 28, 76, 3); p.circle(C.ink, 80, 76, 3); },
  trau(p) { p.path('#E9DDBF', 'M34 40 Q4 40 6 8 Q18 28 40 28Z'); p.path('#E9DDBF', 'M66 40 Q96 40 94 8 Q82 28 60 28Z'); p.oval('#5B5650', 18, 50, 13, 7, 0.3); p.oval('#5B5650', 82, 50, 13, 7, -0.3); p.path('#5B5650', 'M28 34 Q50 20 72 34 L66 78 Q50 96 34 78Z'); p.oval('#A39A8E', 50, 78, 17, 12); p.circle(C.ink, 40, 50, 3); p.circle(C.ink, 60, 50, 3); p.circle(C.ink, 44, 78, 2); p.circle(C.ink, 56, 78, 2); },
  pho(p) { p.line('M60 40 L88 6 M70 42 L96 12', C.red, 5); p.oval('#C9853A', 50, 44, 42, 14); p.line('M22 44 q8 -7 16 0 t16 0 t16 0', '#FBF3DC', 5); p.oval(C.green, 56, 40, 6, 3); p.oval(C.green, 36, 40, 5, 3); p.path(C.paper, 'M8 46 Q50 68 92 46 Q90 82 64 88 H36 Q10 82 8 46Z'); p.line('M16 64 Q50 82 84 64', C.indigo, 4); },
};

export function drawArt(ctx, name, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6; ctx.lineJoin = ctx.lineCap = 'round';
  ART[name](pen(ctx));
  ctx.restore();
}
