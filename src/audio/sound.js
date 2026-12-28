// Bật tắt và phát âm thanh trong trình duyệt. Chỉ phát được sau lần chạm đầu tiên (quy định của trình duyệt).
import { createOutput, createSynth, playBar, BAR } from './synth.js';

const KEY = 'co-ty-phu:am-thanh';
const settings = { music: true, sfx: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY))); } catch { /* dùng mặc định */ }

const LEVEL = { music: 0.3, sfx: 0.75 };
let ctx = null, buses, sfx, music, nextBar = 0, bar = 0;
const lastPlayed = {};

function start() {
  if (ctx) { if (ctx.state !== 'running' && !document.hidden) ctx.resume(); return; }
  if (!window.AudioContext) return;
  ctx = new AudioContext();
  const out = createOutput(ctx);
  buses = Object.fromEntries(Object.keys(LEVEL).map((k) => [k, new GainNode(ctx, { gain: settings[k] ? LEVEL[k] : 0 })]));
  Object.values(buses).forEach((b) => b.connect(out));
  sfx = createSynth(ctx, buses.sfx);
  music = createSynth(ctx, buses.music);
  setInterval(() => {
    if (ctx.state !== 'running' || !settings.music) return;
    if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1; // vừa bật lại
    while (nextBar < ctx.currentTime + 1.2) { playBar(music.pluck, nextBar, bar++); nextBar += BAR; }
  }, 400);
}
for (const type of ['pointerup', 'keydown']) addEventListener(type, start, { capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend(); else ctx?.resume(); });

export function play(name, delay = 0) {
  if (ctx?.state !== 'running' || !settings.sfx) return;
  const t = ctx.currentTime + delay;
  if (Math.abs(t - (lastPlayed[name] ?? -1)) < 0.07) return; // không chồng cùng một tiếng
  lastPlayed[name] = t;
  sfx.sounds[name](t);
}

export const isOn = (kind) => settings[kind];
export function toggle(kind) {
  settings[kind] = !settings[kind];
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* bộ nhớ bị chặn */ }
  buses?.[kind].gain.setTargetAtTime(settings[kind] ? LEVEL[kind] : 0, ctx.currentTime, 0.05);
  return settings[kind];
}
