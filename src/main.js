import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/800.css';
import './style.css';
import { TILES } from './data/board.js';
import { SEATS, CHARACTERS, seated } from './data/players.js';
import { Game, RULES, drawFirst } from './game/game.js';
import { decideAI } from './game/ai.js';
import { createWorld } from './scene/world.js';
import * as screen from './ui/hud.js';
import * as sound from './audio/sound.js';
import { saveGame, loadGame, clearGame } from './storage.js';
import { createTimeline, createClock, SKIP } from './game/timeline.js';
import { PACE, TURN_MS, trackCoins } from './game/pace.js';
import { setupFullscreen, GUIDE } from './fullscreen.js';
import { playOnline, roomInLink } from './online.js';

const timeline = createTimeline();
const clock = createClock(timeline, TURN_MS);
const pause = (ms) => timeline.sleep(ms);

// chữ trên ô được vẽ vào canvas nên phải có phông trước
const sample = TILES.map((t) => t.name).join('');
await Promise.all([600, 800].map((w) => document.fonts.load(`${w} 40px "Be Vietnam Pro"`, sample)));

let world;
try {
  world = createWorld(document.getElementById('scene'), SEATS.map((_, i) => seated(i, CHARACTERS[i].id)));
} catch (error) {
  document.body.textContent = 'Không khởi động được đồ họa 3D. Hãy kiểm tra trình duyệt đã bật WebGL.';
  throw error;
}
const hud = screen.createHud(SEATS);
let game = null;
let speed = 1; // chỉ dùng khi kiểm thử
let picking = null; // đang chọn một ô trên bàn cờ
let playing = false; // đang trong ván
let online = null; // phòng online, nếu có
let countdown = null; // đồng hồ đang hiện: { left, mine }
SEATS.forEach((_, i) => world.placeToken(i, 0));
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

/** Các ô trong `options` sáng lên chờ được chạm; `skip` là nút trả về null, `ask(ô)` là câu xác nhận và nút đồng ý. */
function pickOnBoard(prompt, options, skip, ask) {
  return new Promise((resolve) => {
    world.highlight(options);
    const finish = (value) => { picking = null; close(); world.highlight([]); resolve(value); };
    const close = hud.pickBar(prompt, skip, () => finish(null));
    picking = async (index) => {
      if (!options.includes(index)) return;
      const again = picking;
      picking = () => {};
      if (await screen.confirmPick(game, index, ...ask(index))) finish(index);
      else picking = again;
    };
  });
}

function pickTile(p, { reason, options, optional }) {
  const [prompt, skip, title, yes] = PICKS[reason];
  return pickOnBoard(`${p.name} ${prompt}. Chạm vào một ô đang sáng.`, options, optional ? skip : null, (i) => [title(TILES[i].name), yes(i)]);
}

/** Thiếu tiền: chọn ngay trên bàn cờ ô muốn bán, mỗi ô ghi sẵn tiền nhận được. */
async function pickSale(p, { amount }) {
  const tiles = game.tilesOf(p);
  world.setOffers(Object.fromEntries(tiles.map((i) => [i, game.sellValue(i)])));
  const tile = await pickOnBoard(`${p.name} cần trả ${amount} tr, còn thiếu ${amount - p.cash} tr. Chạm vào một ô đang sáng để bán.`, tiles, 'Tự động chọn giúp',
    (i) => [`Bán ${TILES[i].name}?`, `Bán, nhận ${game.sellValue(i)} tr`]);
  world.setOffers({});
  return tile == null ? null : { type: 'sell', tile };
}

/** Hết giờ hoặc đặt lại ván: đóng mọi câu hỏi còn mở. */
function abandon() {
  screen.abandon();
  picking = null;
  world.highlight([]);
  world.setOffers({});
}

const HUMAN = {
  async turn(p) { while ((await hud.waitForTurn(p)) !== 'roll') await screen.showLands(game, p); },
  buy: (p, data) => screen.chooseBuy(game, p, data, world.photo),
  build: (p, data) => screen.chooseBuild(game, p, data, world.photo),
  rent: (p, data) => screen.chooseRent(game, p, data),
  takeover: (p, data) => screen.chooseTakeover(game, p, data, world.photo),
  hospital: (p, data) => screen.chooseHospital(game, p, data),
  raise: pickSale,
  pick: pickTile,
};

const coins = trackCoins(async () => {}); // ở đây chỉ cần biết ai trả ai; lúc nào tới nơi thì theo hình đang vẽ
let sliding = Promise.resolve(); // xong khi mọi cọc xu đã trượt tới nơi
const DUST = { build: '#FFC63D', buy: '#FFC63D', takeover: '#FF8585', festival: '#FF9CC2', windy: '#BFE8F5', dim: '#8C7F78', swap: '#7DDDF2' };

/** Thẻ tự đóng sau `ms`, hoặc ngay khi được bấm. */
async function fleeting(shown, ms) {
  let open = true;
  shown.then(() => { open = false; });
  await (online ? pause(ms * speed) : Promise.race([shown, pause(ms * speed)])); // online thì mọi người cùng chờ như nhau
  if (open) screen.abandon();
}

const ui = {
  current: null,
  turn(p) {
    ui.current = p; botTime?.cancel(); botTime = null;
    world.setActive(p.token); hud.setActive(p);
    if (!online) { clock.reset(); saveGame(game); }
    if (online ? online.isMe(p) : p.kind === 'human') sound.play('turn');
  },
  /** Bốc thăm người đi đầu: khung sáng chạy qua các bảng tên, chậm dần rồi dừng ở `p`. */
  async first(p) {
    const { players } = game, steps = players.length * 2 + players.indexOf(p) + 1, spin = 2200;
    ui.current = null;
    for (let i = 0; i < steps; i++) {
      hud.setActive(players[i % players.length]);
      sound.play('tap');
      await pause(((2 * (i + 1)) / (steps * (steps + 1))) * spin * speed);
    }
    ui.current = p;
    world.setActive(p.token);
    hud.say(p, 'Mình được đi trước!');
    sound.play('turn');
    await pause((PACE.first - spin) * speed);
  },
  async say(text) { hud.say(ui.current, text); await pause(PACE.say(text) * speed); },
  async roll(p, values) {
    hud.say(p, 'Tung nào…');
    sound.play('dice');
    await world.rollDice(values);
    hud.say(p, `${values[0]} + ${values[1]} = ${values[0] + values[1]}`);
    await pause(PACE.total * speed);
  },
  /** Sáng viền ô sắp đi tới, chờ một nhịp cho kịp nhìn; null thì tắt. */
  async target(tile) { world.setTarget(tile); if (tile != null) await pause(PACE.target * speed); },
  move: (p, path) => world.moveToken(p.token, path, () => sound.play('hop')),
  fly(p, path, onReach) { sound.play('fly'); return world.flyToken(p.token, path, onReach); },
  money(p, amount) {
    const wait = coins.move(p, amount);
    hud.money(p, amount);
    sliding = Promise.all([sliding, world.moveCash(p.token, amount, wait)]);
    if (amount < 0) sound.play('pay');
    else if (amount) sound.play('coin', (wait + 600) / 1000);
  },
  settle: () => sliding,
  /** Âm thanh và bụi màu cho một sự kiện, `tile` có thể trống. */
  effect(name, tile) {
    sound.play(name, name === 'build' || name === 'buy' ? 0.2 : 0);
    if (tile != null) world.burst(tile, DUST[name]);
  },
  async card(p, deck, text) {
    sound.play('card');
    const from = world.takeCard(deck);
    if (!online && p.kind === 'human' && clock.left > 0) {
      if ((await clock.wait(() => screen.showCard(p, deck, text, from))) === SKIP) abandon();
    } else await fleeting(screen.showCard(p, deck, text, from, true), PACE.card);
    world.returnCards();
  },
  changed() {
    hud.update(game);
    for (const p of game.players) world.setCash(p.token, p.cash);
    game.deeds.forEach((d, i) => {
      if (d && world.setTile(i, d.owner && { color: d.owner.color, inkText: d.owner.token === 3, houses: d.houses, blackout: d.dark > 0, festival: game.festivalAt(i), rent: game.rentOf(i) })) sound.play('collapse', 0.25);
    });
  },
  async broke(p) {
    sound.play('bye');
    world.showTokens(game.alive.map((o) => o.token));
    await fleeting(screen.showNote('Hết tiền, nghỉ chơi', 'Bạn đã chơi rất hay! Ván sau mình gỡ lại nhé.', p, p.id), PACE.broke);
  },
  async decide(p, type, data) {
    if (p.kind !== 'human') {
      const choice = decideAI(game, p, type, data);
      if (type !== 'raise') await pause(PACE.think * speed);
      return choice;
    }
    if (type === 'turn' && data.again && clock.left > 0) clock.reset(); // tung đôi thì có thêm 30 giây
    const choice = await clock.wait(() => HUMAN[type](p, data));
    if (choice === SKIP) abandon();
    return choice;
  },
};

/** Ván đã lưu nếu người chơi muốn chơi tiếp, không thì null. */
async function savedGame() {
  let saved = null;
  try { saved = Game.restore(loadGame(), { ui }); } catch { /* dữ liệu hỏng thì bỏ qua */ }
  if (!saved) return null;
  for (const p of saved.players) p.color = SEATS[p.token].color; // ván lưu trước khi đổi màu
  saved.teams = isTeamGame(saved);
  return (await screen.askResume(saved)) ? saved : null;
}
const isTeamGame = ({ players }) => new Set(players.map((p) => p.team)).size < players.length;

async function newGame() {
  const choice = await screen.setup();
  if (!choice) return null;
  const { kinds, cast, maxRounds, teams } = choice;
  const players = SEATS.flatMap((_, token) => (kinds[token] === 'none' ? [] : [{ ...seated(token, cast[token]), kind: kinds[token], team: teams ? token % 2 : token }]));
  return new Game({ players, ui, maxRounds, first: drawFirst(players) });
}

/** Bày bàn cờ theo đúng trạng thái của `next`. `me` là chỗ ngồi của mình khi chơi online. */
function present(next, me) {
  game = next; botTime = null; sliding = Promise.resolve();
  game.teams = isTeamGame(game); // chỉ để hiện tên đội
  for (const p of game.players) world.setCharacter(p.token, p.id);
  SEATS.forEach((_, i) => world.placeToken(i, 0));
  for (const p of game.players) world.placeToken(p.token, p.position);
  world.showTokens(game.alive.map((p) => p.token));
  world.setTarget(null);
  world.returnCards();
  world.clearCash();
  hud.start(game.players, game.teams, me);
  TILES.forEach((t, i) => { if (t.price) world.setTile(i, null, true); });
  ui.changed();
  playing = true;
}

function celebrate(ranking, next) {
  playing = false;
  sound.play('win');
  world.cheer(ranking.filter((p) => p.team === ranking[0].team && !p.out).map((p) => p.token));
  screen.confetti();
  return screen.showRanking(ranking, game, next);
}

// ---- tạm dừng ----
function freeze(on) {
  timeline.pause(on);
  world.frozen = on;
  if (!on) screen.closePause();
}

async function pauseLocal() {
  if (timeline.paused) return;
  freeze(true);
  const choice = await screen.openPause({ title: 'Tạm dừng', text: 'Nghỉ một chút nhé! Đồng hồ cũng dừng rồi.', buttons: [['go', 'Chơi tiếp', true], ['quit', 'Ra màn hình chính']] });
  if (choice === 'quit') location.assign(location.pathname); // ván đã tự lưu ở đầu lượt
  else freeze(false);
}
document.addEventListener('click', (e) => { if (e.target.closest('.pause')) { if (online) online.pressPause(); else pauseLocal(); } });
setupFullscreen(async () => {
  const hold = playing && !online && !timeline.paused; // đọc hướng dẫn thì không mất giờ
  if (hold) freeze(true);
  await screen.openPause(GUIDE);
  if (hold) freeze(false);
});
// chuyển sang ứng dụng khác thì tự dừng, kẻo mất lượt oan
document.addEventListener('visibilitychange', () => { if (document.hidden && playing && !online) pauseLocal(); });

// máy không bị giới hạn giờ, nhưng đường sáng quanh tên vẫn chạy suốt lượt như mọi người (không xuống tới mức báo động)
let botTime = null;
const isBot = (p) => p.kind !== 'human' || online?.isAway(p);
function botLeft() {
  if (!playing || !ui.current || !isBot(ui.current)) return null;
  botTime ??= timeline.timer(TURN_MS, () => {});
  return Math.max(TURN_MS * 0.36, botTime.left);
}

let beeped = null;
setInterval(() => {
  const shown = online ? countdown : clock.running ? { left: clock.left, mine: true } : null;
  const seconds = shown && Math.ceil(shown.left / 1000);
  screen.showClock(playing, seconds);
  const left = shown?.left ?? botLeft();
  if (left != null) hud.setTime(left / TURN_MS, left <= 10_000);
  if (shown?.mine && seconds > 0 && seconds <= 5 && seconds !== beeped && !timeline.paused) sound.play('tap');
  beeped = seconds;
}, 200);

async function play() {
  const enterRoom = (code) => playOnline(code, {
    world, hud, ui, timeline, present, abandon, freeze, celebrate,
    answer: (p, type, data) => HUMAN[type](p, data),
    get game() { return game; }, set game(g) { g.teams = game.teams; game = g; },
    set online(o) { online = o; }, set playing(on) { playing = on; }, set countdown(c) { countdown = c; },
    set speed(s) { speed = s; world.timeScale = 1 / s; },
  });
  if (roomInLink()) return enterRoom(roomInLink());
  for (let next = await savedGame(); ; next = null) {
    const chosen = next ?? (await newGame());
    if (!chosen) return enterRoom(null);
    present(chosen);
    const ranking = await game.run();
    clearGame();
    await celebrate(ranking);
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
