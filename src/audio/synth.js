// Mọi âm thanh được tạo bằng code, không cần file. Nốt chính nằm trong khoảng 140-900 Hz cho dịu tai:
// tránh dưới 100 Hz (rền), 2-5 kHz (gắt), 5-10 kHz (chói) và trên 15 kHz (rít).
const LOW = 110, HIGH = 1500;

// ngũ cung Rê: tên nốt -> tần số
const NOTE = { D3: 146.8, G3: 196, A3: 220, B3: 246.9, D4: 293.7, E4: 329.6, G4: 392, A4: 440, B4: 493.9, D5: 587.3, E5: 659.3, G5: 784, A5: 880 };

/** Đường ra chung: cắt hai đầu dải tần rồi ghìm âm lượng để không tiếng nào bật lên đột ngột. */
export function createOutput(ctx) {
  const filter = (type, frequency, Q) => new BiquadFilterNode(ctx, { type, frequency, Q });
  // Q của bộ lọc bậc 4 Butterworth, tính bằng dB
  const chain = [
    filter('highpass', LOW, -3),
    filter('lowpass', HIGH, -5.3), filter('lowpass', HIGH, 2.3), filter('lowpass', HIGH * 1.25, -3),
    new DynamicsCompressorNode(ctx, { threshold: -16, knee: 12, ratio: 6, attack: 0.004, release: 0.2 }),
  ];
  chain.reduce((a, b) => a.connect(b));
  chain.at(-1).connect(ctx.destination);
  return chain[0];
}

export function createSynth(ctx, out) {
  const noise = new AudioBuffer({ length: ctx.sampleRate, sampleRate: ctx.sampleRate });
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  /** Bao âm lượng: lên êm trong `attack` giây rồi tắt dần, nên không có tiếng "bụp". */
  function envelope(t, volume, attack, length) {
    const g = new GainNode(ctx, { gain: 0 });
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    g.connect(out);
    return g;
  }
  function tone(type, t, from, to, volume, attack, length) {
    const o = new OscillatorNode(ctx, { type, frequency: from });
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + length * 0.4);
    o.connect(envelope(t, volume, attack, length));
    o.start(t); o.stop(t + length + 0.02);
  }
  /** Gảy đàn. */
  const pluck = (t, note, volume = 0.3, length = 0.7) => {
    tone('triangle', t, NOTE[note], NOTE[note], volume, 0.008, length);
    tone('sine', t, NOTE[note] * 2, NOTE[note] * 2, volume * 0.22, 0.008, length * 0.45);
  };
  /** Gõ mõ gỗ. */
  const knock = (t, f, volume = 0.4) => {
    tone('sine', t, f * 1.35, f, volume, 0.004, 0.11);
    tone('triangle', t, f * 2, f * 1.8, volume * 0.2, 0.004, 0.05);
  };
  /** Trống nhỏ, tròn tiếng. */
  const drum = (t, volume = 0.45) => tone('sine', t, 230, 150, volume, 0.006, 0.32);
  /** Luồng gió nhẹ, tần số trôi từ `from` đến `to`. */
  const wind = (t, from, to, volume, length) => {
    const source = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
    const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: from, Q: 1.4 });
    band.frequency.exponentialRampToValueAtTime(to, t + length);
    source.connect(band).connect(envelope(t, volume, length * 0.4, length));
    source.start(t); source.stop(t + length + 0.02);
  };
  const run = (t, notes, gap, volume, length) => notes.forEach((note, i) => pluck(t + i * gap, note, volume, length));

  let step = 0;
  const HOPS = [420, 470, 440, 500];
  const sounds = {
    tap: (t) => knock(t, 520, 0.14),
    turn: (t) => run(t, ['A4', 'D5'], 0.13, 0.22, 0.5),
    // khớp với các lần xúc xắc chạm bàn
    dice: (t) => [[0.1, 520], [0.16, 610], [0.36, 480], [0.44, 570], [0.7, 500], [0.86, 540]].forEach(([d, f], i) => knock(t + d, f, 0.42 - i * 0.055)),
    hop: (t) => knock(t, HOPS[step++ % 4], 0.26),
    fly: (t) => wind(t, 320, 800, 0.7, 1.3),
    coin: (t) => run(t, ['D5', 'G5'], 0.08, 0.22, 0.45),
    pay: (t) => run(t, ['B4', 'G4'], 0.1, 0.2, 0.4),
    buy: (t) => run(t, ['G4', 'B4', 'D5'], 0.09, 0.24, 0.6),
    build: (t) => { [0, 0.14, 0.28].forEach((d, i) => knock(t + d, 360 + i * 60, 0.4)); run(t + 0.42, ['D5', 'G5'], 0.09, 0.2, 0.6); },
    takeover: (t) => { drum(t); run(t + 0.12, ['D4', 'G4', 'A4', 'D5'], 0.09, 0.24, 0.6); },
    card: (t) => { wind(t, 500, 900, 0.4, 0.28); pluck(t + 0.16, 'E5', 0.18, 0.5); },
    festival: (t) => { [0, 0.18, 0.27, 0.45].forEach((d) => drum(t + d)); run(t + 0.5, ['G4', 'A4', 'D5', 'E5', 'G5'], 0.1, 0.24, 0.8); },
    windy: (t) => wind(t, 650, 260, 0.8, 1.1),
    collapse: (t) => { wind(t, 420, 130, 0.9, 0.75); [0, 0.09, 0.17, 0.28, 0.42].forEach((d, i) => knock(t + d, 250 - i * 32, 0.42 - i * 0.05)); },
    dim: (t) => run(t, ['D5', 'A4', 'E4'], 0.13, 0.2, 0.5),
    swap: (t) => run(t, ['G4', 'D5', 'A4', 'E5'], 0.11, 0.22, 0.5),
    sick: (t) => run(t, ['E4', 'G4', 'E4'], 0.2, 0.22, 0.6),
    gift: (t) => run(t, ['D5', 'E5', 'G5', 'A5'], 0.1, 0.2, 0.8),
    alert: (t) => run(t, ['A4', 'A4', 'D5'], 0.16, 0.26, 0.5),
    bye: (t) => run(t, ['D5', 'B4', 'A4', 'G4'], 0.24, 0.22, 0.9),
    win: (t) => { [0, 0.2, 0.3, 0.4].forEach((d) => drum(t + d)); run(t + 0.5, ['D4', 'G4', 'A4', 'B4', 'D5', 'E5', 'G5'], 0.13, 0.26, 1); run(t + 1.55, ['G4', 'B4', 'D5'], 0.02, 0.24, 1.6); },
  };
  return { sounds, pluck };
}

// Nhạc nền: giai điệu ngũ cung tự viết, chậm và thưa. Mỗi ô nhịp là [nốt trầm, 4 nốt], '-' là nghỉ.
const BARS = [
  ['D3', 'D4 - A4 -'], ['G3', 'G4 - E4 -'], ['A3', 'A4 B4 - A4'], ['D3', 'D4 - - -'],
  ['G3', 'B4 - D5 -'], ['A3', 'A4 - E4 G4'], ['D3', 'A4 - D4 -'], ['D3', '- - - -'],
  ['B3', 'B4 - A4 G4'], ['G3', 'G4 - D4 -'], ['A3', 'E4 G4 A4 -'], ['D3', 'D5 - - -'],
  ['G3', 'B4 - G4 -'], ['A3', 'A4 - E4 -'], ['D3', 'D4 - - -'], ['D3', '- - - -'],
];
export const BEAT = 0.62, BAR = BEAT * 4, BAR_COUNT = BARS.length;
export function playBar(pluck, t, index) {
  const [bass, melody] = BARS[index % BAR_COUNT];
  pluck(t, bass, 0.2, 2.2);
  melody.split(' ').forEach((note, i) => { if (note !== '-') pluck(t + i * BEAT, note, 0.24, 1.5); });
}
