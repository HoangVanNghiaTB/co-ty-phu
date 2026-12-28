import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/800.css';
import './style.css';
import { TILES } from './data/board.js';
import { PLAYERS } from './data/players.js';
import { Game, RULES } from './game/game.js';
import { decideAI } from './game/ai.js';
import { createWorld } from './scene/world.js';
import * as screen from './ui/hud.js';
import * as sound from './audio/sound.js';
import { saveGame, loadGame, clearGame } from './storage.js';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// chữ trên ô được vẽ vào canvas nên phải có phông trước
const sample = TILES.map((t) => t.name).join('');
await Promise.all([600, 800].map((w) => document.fonts.load(`${w} 40px "Be Vietnam Pro"`, sample)));

let world;
try {
  world = createWorld(document.getElementById('scene'), PLAYERS);
} catch (error) {
  document.body.textContent = 'Không khởi động được đồ họa 3D. Hãy kiểm tra trình duyệt đã bật WebGL.';
  throw error;
}
const hud = screen.createHud(PLAYERS);
let game = null;
let speed = 1; // chỉ dùng khi kiểm thử
let picking = null; // đang chọn một ô trên bàn cờ
PLAYERS.forEach((_, i) => world.placeToken(i, 0));
world.onPick = (index) => {
  if (index == null) return;
  if (picking) picking(index);
  else if (game) screen.showTile(index, game);
};

// lời nhắc | nút bỏ qua | câu xác nhận | nút đồng ý
const PICKS = {
  airport: ['muốn bay đi đâu', 'Không bay, tung xúc xắc', (t) => `Bay đến ${t}?`, () => `Bay ${RULES.flightFee} tr`],
  festival: ['chọn thành phố để mở lễ hội', null, (t) => `Mở lễ hội ở ${t}?`, (i) => `Tiền thuê ×${Math.min(game.festivalAt(i) + 1, RULES.maxFestival)}`],
  destroy: ['chọn thành phố bị gió thổi', null, (t) => `Thổi bay 1 cấp nhà ở ${t}?`, () => 'Vù vù!'],
  blackout: ['chọn thành phố bị mất điện', null, (t) => `Cho ${t} mất điện?`, () => 'Tắt đèn!'],
  swapGive: ['chọn thành phố của mình để đem đổi', null, (t) => `Đem đổi ${t}?`, () => 'Đem đổi'],
  swapTake: ['chọn thành phố muốn lấy về', null, (t) => `Lấy ${t} về?`, () => 'Đổi luôn'],
};

function pickTile(p, { reason, options, optional }) {
  const [prompt, skip, title, yes] = PICKS[reason];
  return new Promise((resolve) => {
    world.highlight(options);
    const finish = (value) => { picking = null; close(); world.highlight([]); resolve(value); };
    const close = hud.pickBar(`${p.name} ${prompt}. Chạm vào một ô đang sáng.`, optional ? skip : null, () => finish(null));
    picking = async (index) => {
      if (!options.includes(index)) return;
      const again = picking;
      picking = () => {};
      if (await screen.confirmPick(game, index, title(TILES[index].name), yes(index))) finish(index);
      else picking = again;
    };
  });
}

const HUMAN = {
  async turn(p) { while ((await hud.waitForTurn(p)) !== 'roll') await screen.showLands(game, p); },
  buy: (p, data) => screen.chooseBuy(game, p, data),
  build: (p, data) => screen.chooseBuild(game, p, data),
  rent: (p, data) => screen.chooseRent(game, p, data),
  takeover: (p, data) => screen.chooseTakeover(game, p, data),
  hospital: (p, data) => screen.chooseHospital(game, p, data),
  raise: (p, { amount }) => screen.showLands(game, p, amount),
  pick: pickTile,
};

// tiếng trùng với lần trả tiền vừa rồi thì là chuyển tiền giữa hai người
let paid = null;
const DUST = { build: '#E9D09A', buy: '#E0A526', takeover: '#E0A526', festival: '#E0A526', windy: '#D8CBB0', dim: '#5E564B', swap: '#7FB0C0' };

const ui = {
  current: null,
  turn(p) { ui.current = p; saveGame(game); world.setActive(p.token); hud.setActive(p); if (p.kind === 'human') sound.play('turn'); },
  async say(text) { hud.say(ui.current, text); await pause((900 + text.length * 14) * speed); },
  async roll(p, values) {
    hud.say(p, 'Tung nào…');
    sound.play('dice');
    await world.rollDice(values);
    hud.say(p, `${values[0]} + ${values[1]} = ${values[0] + values[1]}`);
    await pause(250 * speed);
  },
  /** Sáng viền ô sắp đi tới, chờ một nhịp cho kịp nhìn; null thì tắt. */
  async target(tile) { world.setTarget(tile); if (tile != null) await pause(350 * speed); },
  move: (p, path) => world.moveToken(p.token, path, () => sound.play('hop')),
  fly(p, path, onReach) { sound.play('fly'); return world.flyToken(p.token, path, onReach); },
  money(p, amount) {
    hud.money(p, amount);
    if (amount < 0) {
      paid = { p, amount };
      queueMicrotask(() => { paid = null; });
      sound.play('pay');
    } else if (paid?.amount === -amount) {
      hud.flyCoins(paid.p, p);
      sound.play('coin', 0.45);
    } else if (amount) sound.play('coin');
  },
  /** Âm thanh và bụi màu cho một sự kiện, `tile` có thể trống. */
  effect(name, tile) {
    sound.play(name, name === 'build' || name === 'buy' ? 0.2 : 0);
    if (tile != null) world.burst(tile, DUST[name]);
  },
  card(p, deck, text) { sound.play('card'); return screen.showCard(p, deck, text, p.kind === 'ai' ? 2600 * speed : 0); },
  changed() {
    hud.update(game);
    game.deeds.forEach((d, i) => {
      if (d) world.setTile(i, d.owner && { color: d.owner.color, inkText: d.owner.id === 'pho', houses: d.houses, blackout: d.dark > 0, festival: game.festivalAt(i), rent: game.rentOf(i) });
    });
  },
  async broke(p) {
    sound.play('bye');
    world.showTokens(game.alive.map((o) => o.token));
    await screen.showNote('Hết tiền, nghỉ chơi', 'Bạn đã chơi rất hay! Ván sau mình gỡ lại nhé.', p, p.id);
  },
  async decide(p, type, data) {
    if (p.kind === 'human') return HUMAN[type](p, data);
    const choice = decideAI(game, p, type, data);
    if (type !== 'raise') await pause(450 * speed);
    return choice;
  },
};

/** Ván đã lưu nếu người chơi muốn chơi tiếp, không thì null. */
async function savedGame() {
  let saved = null;
  try { saved = Game.restore(loadGame(), { ui }); } catch { /* dữ liệu hỏng thì bỏ qua */ }
  if (!saved) return null;
  for (const p of saved.players) p.color = PLAYERS[p.token].color; // ván lưu trước khi đổi màu
  saved.teams = isTeamGame(saved);
  return (await screen.askResume(saved)) ? saved : null;
}
const isTeamGame = ({ players }) => new Set(players.map((p) => p.team)).size < players.length;

async function newGame() {
  const { kinds, maxRounds, teams } = await screen.setup(PLAYERS);
  const players = PLAYERS.flatMap((p, token) => (kinds[token] === 'none' ? [] : [{ ...p, token, kind: kinds[token], team: teams ? token % 2 : token }]));
  return new Game({ players, ui, maxRounds });
}

async function play() {
  for (let next = await savedGame(); ; next = null) {
    game = next ?? (await newGame());
    game.teams = isTeamGame(game); // chỉ để hiện tên đội
    PLAYERS.forEach((_, i) => world.placeToken(i, 0));
    for (const p of game.players) world.placeToken(p.token, p.position);
    world.showTokens(game.alive.map((p) => p.token));
    hud.start(game.players, game.teams);
    ui.changed();
    const ranking = await game.run();
    clearGame();
    sound.play('win');
    screen.confetti();
    await screen.showRanking(ranking, game);
  }
}

for (const button of document.querySelectorAll('#sound button')) {
  const show = (on) => button.setAttribute('aria-pressed', on);
  show(sound.isOn(button.dataset.sound));
  button.onclick = () => show(sound.toggle(button.dataset.sound));
}
document.addEventListener('click', (e) => { if (e.target.closest('button')) sound.play('tap'); });

if (import.meta.env.DEV) window.game = { world, get state() { return game; }, set speed(s) { speed = s; } };
play();
