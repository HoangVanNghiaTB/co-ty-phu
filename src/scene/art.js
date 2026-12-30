// Hình minh họa kiểu tranh in mộc bản, vẽ trong khung 100 x 100.
export const C = {
  paper: '#FFF6E0', red: '#E8503F', gold: '#FFC341', indigo: '#3F86C9',
  green: '#5FB44E', ink: '#4A3428', sky: '#A9C8C6', wood: '#B87745', pink: '#FF9CC2',
};

/** Pha hai màu `#RRGGBB`; `k` là phần của màu thứ hai. */
export function mix(a, b, k) {
  const at = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(at(a, i) * (1 - k) + at(b, i) * k).toString(16).padStart(2, '0')).join('')}`;
}

/** Màu lạt buộc bánh chưng: ghế xanh lá thì đậm hơn để không chìm vào lá dong. */
export const tieColor = (c) => (c === '#3A9B48' ? '#17602B' : c);

/** Màu men ngoài tô phở: cùng màu với đế nhưng sẫm hơn. */
export const bowlColor = (c) => mix(c, '#2E1A16', 0.28);

function pen(ctx) {
  // sáng ở góc trên trái, tối dần xuống dưới, để hình phẳng trông nổi khối
  const light = ctx.createLinearGradient(20, 0, 62, 100);
  light.addColorStop(0, 'rgba(255,255,255,.42)'); light.addColorStop(0.45, 'rgba(255,255,255,0)'); light.addColorStop(1, 'rgba(90,40,30,.26)');
  const paint = (fill) => {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); ctx.fillStyle = light; ctx.fill(); }
    ctx.stroke();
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
      if (fill) { ctx.fillStyle = fill; ctx.fill(path); ctx.fillStyle = light; ctx.fill(path); }
      ctx.stroke(path);
    },
    line(d, color = C.ink, width = 3) {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(new Path2D(d)); ctx.restore();
    },
    /** Mắt to, má hồng, miệng cười; `mouth` là độ cao của miệng, null thì không vẽ. */
    face(y, gap, size = 1, mouth = y + 8 * size) {
      for (const s of [-1, 1]) {
        const x = 50 + s * gap;
        ctx.fillStyle = '#FF9AA2'; ctx.beginPath(); ctx.ellipse(x + s * 7 * size, y + 8 * size, 4.5 * size, 3 * size, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#3A2A24'; ctx.beginPath(); ctx.ellipse(x, y, 4 * size, 5.4 * size, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x + 1.4 * size, y - 2 * size, 1.6 * size, 0, 7); ctx.fill();
      }
      if (mouth != null) p.line(`M${50 - 5 * size} ${mouth} q${5 * size} ${5 * size} ${10 * size} 0`, '#3A2A24', 2.6 * size);
    },
    shift(x, draw) { ctx.save(); ctx.translate(x, 0); draw(); ctx.restore(); },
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
  // nhân vật: `c` là màu của người chơi
  nonla(p, c = '#DB3B2B') { p.path(c, 'M22 98 Q26 80 50 78 Q74 80 78 98Z'); p.circle('#F6C9A0', 50, 58, 25); p.face(60, 10); p.path('#FBE3A2', 'M4 44 Q38 28 50 4 Q62 28 96 44 Q50 58 4 44Z'); p.line('M24 38 Q50 47 76 38 M37 25 Q50 31 63 25', '#D9A552', 3); },
  xichlo(p, c = '#2369B3') { for (const x of [11, 89]) { p.oval('#5B463C', x, 66, 9, 27); p.oval('#FFE9B0', x, 66, 4.5, 19); p.line(`M${x} 48 V84`, C.ink, 1.6); } p.path(mix(c, '#FFFFFF', 0.32), 'M20 42 Q18 6 50 6 Q82 6 80 42 Q74 34 65 42 Q57 34 50 42 Q43 34 35 42 Q26 34 20 42Z'); p.line('M37 9 Q31 22 35 38 M63 9 Q69 22 65 38', C.paper, 4); p.line('M24 42 V54 M76 42 V54', C.ink, 3.4); p.path('#FFD25A', 'M28 44 H72 V58 H28Z'); p.path(mix(c, '#FFFFFF', 0.1), 'M22 54 H78 Q84 54 83 62 L79 86 Q77 93 69 93 H31 Q23 93 21 86 L17 62 Q16 54 22 54Z'); p.face(69, 14, 1.15); },
  trau(p, c = '#3A9B48') { p.path(c, 'M32 34 Q2 34 8 6 Q18 24 40 24Z'); p.path(c, 'M68 34 Q98 34 92 6 Q82 24 60 24Z'); p.oval('#9A8FB4', 14, 46, 13, 8, 0.3); p.oval('#9A8FB4', 86, 46, 13, 8, -0.3); p.path('#9A8FB4', 'M22 44 Q22 18 50 18 Q78 18 78 44 Q80 78 50 88 Q20 78 22 44Z'); p.oval('#D9CFE6', 50, 73, 22, 15); p.face(48, 14, 1.1, 77); p.circle(C.ink, 43, 68, 2); p.circle(C.ink, 57, 68, 2); },
  pho(p, c = '#F5B31F') { p.line('M60 34 L86 4 M70 36 L95 10', C.red, 5); p.oval('#E39A45', 50, 38, 41, 13); p.line('M22 38 q8 -7 16 0 t16 0 t16 0', '#FFF4DC', 6); p.oval(C.green, 58, 33, 6, 3); p.oval(C.green, 34, 33, 5, 3); p.path(bowlColor(c), 'M8 40 Q50 60 92 40 Q92 82 64 92 H36 Q8 82 8 40Z'); p.line('M9 43 Q50 63 91 43', '#FFF4DC', 5); p.face(69, 14, 1.15); },
  gatrong(p, c = '#DB3B2B') {
    p.path('#3F9E58', 'M58 72 Q88 66 84 14 Q64 28 54 54Z'); p.path('#3F86C9', 'M62 78 Q100 74 97 32 Q78 42 60 62Z'); p.path('#E8503F', 'M64 88 Q98 94 99 60 Q82 58 62 74Z');
    p.path(c, 'M14 98 Q12 62 44 60 Q78 62 76 98Z');
    p.path(C.red, 'M28 24 Q20 8 31 9 Q35 -1 43 7 Q52 -1 56 9 Q67 8 60 25Z');
    p.path('#FFD36B', 'M22 40 Q24 17 44 17 Q64 17 66 40 Q68 56 74 68 Q67 78 60 71 Q53 82 44 73 Q35 82 28 71 Q21 78 14 68 Q20 56 22 40Z');
    p.shift(-6, () => { p.face(40, 11, 1, null); p.path('#FF9A2E', 'M42 47 Q50 41 58 47 Q55 57 50 59 Q45 57 42 47Z'); p.line('M43 48.5 Q50 53 57 48.5', C.ink, 1.8); p.oval(C.red, 46.5, 64, 3.6, 5.6, 0.2); p.oval(C.red, 53.5, 64, 3.6, 5.6, -0.2); });
  },
  rua(p, c = '#3A9B48') {
    for (const s of [-1, 1]) p.oval('#86C95C', 50 + s * 32, 82, 12, 9, s * 0.4);
    p.path(mix(c, '#FFFFFF', 0.08), 'M7 72 Q8 22 50 22 Q92 22 93 72 Q50 90 7 72Z');
    p.path(mix(c, '#FFFFFF', 0.36), 'M36 32 H64 L71 47 L60 58 H40 L29 47Z'); p.line('M29 47 L11 55 M71 47 L89 55 M36 32 L29 25 M64 32 L71 25', C.ink, 2.4);
    p.path(C.pink, 'M50 25 Q28 24 28 10 Q40 10 50 25Z'); p.path(C.pink, 'M50 25 Q72 24 72 10 Q60 10 50 25Z'); p.path('#FFC4DA', 'M50 26 Q38 14 50 1 Q62 14 50 26Z');
    p.circle('#A5DB73', 50, 70, 25); p.face(68, 11, 1.1);
  },
  banhchung(p, c = '#DB3B2B') {
    for (const s of [-1, 1]) { p.oval('#4B8F3E', 50 + s * 41, 66, 7, 11, s * -0.4); p.oval('#4B8F3E', 50 + s * 16, 94, 11, 5); }
    p.path('#6DB653', 'M22 20 H78 Q88 20 88 30 V82 Q88 92 78 92 H22 Q12 92 12 82 V30 Q12 20 22 20Z');
    p.line('M14 44 L36 21 M14 64 L22 56 M86 72 L68 91 M86 50 L80 56', '#4B8F3E', 3);
    p.line('M27 21 V91 M73 21 V91 M13 37 H87 M13 80 H87', C.ink, 6.4); p.line('M27 21 V91 M73 21 V91 M13 37 H87 M13 80 H87', tieColor(c), 3.4);
    p.path(c, 'M50 19 Q28 2 26 17 Q27 31 50 19Z'); p.path(c, 'M50 19 Q72 2 74 17 Q73 31 50 19Z'); p.circle(mix(c, '#FFFFFF', 0.3), 50, 19, 6);
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; p.circle('#FF9CC2', 80 + Math.cos(a) * 6.4, 30 + Math.sin(a) * 6.4, 5); } p.circle(C.gold, 80, 30, 3.4);
    p.face(56, 12, 1.15);
  },
  rong(p, c = '#2369B3') {
    p.path(c, 'M24 98 Q26 82 50 80 Q74 82 76 98Z');
    p.path(mix(c, '#FFFFFF', 0.12), 'M26 24 Q8 18 6 32 Q14 34 12 42 Q0 44 3 57 Q12 57 12 64 Q6 72 14 80 Q34 82 34 60Z'); p.path(mix(c, '#FFFFFF', 0.12), 'M74 24 Q92 18 94 32 Q86 34 88 42 Q100 44 97 57 Q88 57 88 64 Q94 72 86 80 Q66 82 66 60Z');
    for (const s of [-1, 1]) { const x = (v) => 50 + s * v; p.line(`M${x(14)} 24 Q${x(18)} 12 ${x(27)} 5 M${x(19)} 14 Q${x(14)} 8 ${x(14)} 3`, C.ink, 9.4); p.line(`M${x(14)} 24 Q${x(18)} 12 ${x(27)} 5 M${x(19)} 14 Q${x(14)} 8 ${x(14)} 3`, C.gold, 5); }
    p.path('#4FC3A4', 'M20 46 Q20 19 50 19 Q80 19 80 46 Q82 76 50 88 Q18 76 20 46Z');
    p.line('M33 72 Q18 70 12 86 M67 72 Q82 70 88 86', C.ink, 5.6); p.line('M33 72 Q18 70 12 86 M67 72 Q82 70 88 86', C.gold, 2.8);
    p.oval('#C5F0DC', 50, 72, 22, 14); p.face(47, 14, 1.1, 75); p.circle(C.ink, 43, 67, 2); p.circle(C.ink, 57, 67, 2); p.path('#FFD36B', 'M50 23 Q42 31 50 38 Q58 31 50 23Z');
  },
};

export function drawArt(ctx, name, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6; ctx.lineJoin = ctx.lineCap = 'round';
  ART[name](pen(ctx), color);
  ctx.restore();
}
