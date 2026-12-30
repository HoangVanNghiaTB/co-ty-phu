// Phía trình duyệt: màn hình chính, vào phòng, phòng chờ, rồi hiện lại những gì máy chủ gửi về.
import { SEATS, CHARACTERS } from './data/players.js';
import { Game } from './game/game.js';
import { dialog, picture, openPause, closePause, showNet, lengthChips, markChips } from './ui/hud.js';
import { createStage } from './scene/stage.js';
import { C } from './scene/art.js';

const KEY = 'co-ty-phu:khoa';
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3.5 17 12l-9 8.5"/></svg>';
const TEAMS = ['Đội 1', 'Đội 2'];
const PLAYER_FIRST = new Set(['first', 'turn', 'roll', 'move', 'fly', 'money', 'card', 'broke']); // tham số đầu là người chơi

export const roomInLink = () => new URLSearchParams(location.search).get('phong');
const linkTo = (code) => `${location.origin}${location.pathname}?phong=${code}`;
const goHome = () => location.assign(location.pathname);

/** Chìa khóa bí mật để vào lại đúng chỗ của mình. Mỗi tab một chìa, nên mở hai tab là hai người. */
function myKey() {
  const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    const key = sessionStorage.getItem(KEY) ?? fresh();
    sessionStorage.setItem(KEY, key);
    return key;
  } catch { return fresh(); }
}
// chìa của lần chơi trước trên máy này, dùng khi lỡ đóng tab
const spareKey = () => { try { return localStorage.getItem(KEY) ?? undefined; } catch { return undefined; } };
const keepSpare = (key) => { try { localStorage.setItem(KEY, key); } catch { /* bộ nhớ bị chặn */ } };

// phòng vừa chơi trên máy này: lỡ đóng game thì có nút vào lại, chừng nào máy chủ còn giữ phòng
const LAST = 'co-ty-phu:phong', KEPT = 10 * 60_000;
const keepRoom = (code) => { try { if (code) localStorage.setItem(LAST, JSON.stringify({ code, at: Date.now() })); else localStorage.removeItem(LAST); } catch { /* bộ nhớ bị chặn */ } };
function lastRoom() {
  try { const { code, at } = JSON.parse(localStorage.getItem(LAST)); return /^\d{6}$/.test(code) && Date.now() - at < KEPT ? code : null; } catch { return null; }
}
// nhân vật mình chọn lần trước
const MINE = 'co-ty-phu:nhan-vat-cua-toi';
const keepCharacter = (id) => { try { localStorage.setItem(MINE, id); } catch { /* bộ nhớ bị chặn */ } };
const lastCharacter = () => { try { return localStorage.getItem(MINE); } catch { return null; } };

/** Màn hình chính: tạo phòng hoặc nhập mã. Trả về mã phòng, hoặc null là tạo phòng. */
async function home() {
  const last = lastRoom();
  let input;
  for (let note = 'Nhập mã 6 số bạn bè gửi cho bạn'; ;) {
    const choice = await dialog({
      title: 'Cờ Tỷ Phú Việt Nam', look: 'wide home',
      body: `<section><div class="crew">${SEATS.map((s, i) => picture(CHARACTERS[i].id, s.color)).join('')}</div>
          <p>Chơi với bạn bè hoặc với máy</p><button class="primary" data-value="create">Tạo phòng</button></section>
        <section><input class="code" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="······" aria-label="Mã phòng 6 số">
          <p role="status">${note}</p><button class="join" data-value="join">Vào phòng</button></section>`,
      buttons: last ? [['last', `Vào lại phòng ${last} vừa chơi`]] : [],
      onOpen(el) {
        input = el.querySelector('.code');
        input.oninput = () => { input.value = input.value.replace(/\D/g, ''); };
        input.onkeydown = (e) => { if (e.key === 'Enter') el.querySelector('[data-value="join"]').click(); };
      },
    });
    if (choice === 'create') return null;
    if (choice === 'last') return last;
    if (input.value.length === 6) return input.value;
    note = 'Mã phòng có đủ 6 số nhé!';
  }
}

async function shareRoom(code, el) {
  const url = linkTo(code);
  const button = el.querySelector('[data-share]');
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: 'Cờ Tỷ Phú Việt Nam', text: `Vào chơi Cờ Tỷ Phú với mình nhé! Mã phòng ${code}`, url });
    await navigator.clipboard.writeText(url);
    button.textContent = 'Đã chép link!';
    setTimeout(() => { button.textContent = 'Gửi lời mời'; }, 2000);
  } catch (error) {
    if (error.name === 'AbortError') return; // tự đóng bảng chia sẻ
    const box = el.querySelector('.link'); // không chép được thì hiện link để tự chép
    box.hidden = false; box.focus(); box.select();
  }
}

/** Vào phòng `code` (null là hiện màn hình chính). Chỉ thoát bằng cách về trang chính nên hàm này không bao giờ xong. */
export async function playOnline(code, app) {
  code ??= await home();
  const key = myKey();
  let socket, room = null, inGame = false, ranking = false, tries = 0, closed = false;
  const send = (message) => { if (socket?.readyState === 1) socket.send(JSON.stringify(message)); };

  // ---- phòng chờ ----
  let lobby = null; // phần tử của hộp thoại đang mở
  let stage = null; // bốn nhân vật 3D
  const wishes = SEATS.map(() => null); // nhân vật vừa bấm chọn, hiện ngay trong lúc chờ máy chủ xác nhận
  const characterAt = (i) => wishes[i]?.id ?? room.seats[i].character;
  // chủ phòng chọn nhân vật giúp cho máy
  const canDress = (i) => i === room.you || (room.host === room.you && room.seats[i].kind === 'ai');

  /** Đổi sang nhân vật kế tiếp; trùng với ghế khác cũng được. */
  function dress(i, step) {
    if (!canDress(i)) return;
    const at = CHARACTERS.findIndex((o) => o.id === characterAt(i)), n = CHARACTERS.length;
    const { id } = CHARACTERS[(at + step + n) % n];
    clearTimeout(wishes[i]?.timer);
    wishes[i] = { id, step, timer: setTimeout(() => { wishes[i] = null; if (lobby) drawLobby(); }, 2000) };
    if (i === room.you) keepCharacter(id);
    send({ t: 'character', id, i });
    drawLobby();
  }

  function drawLobby() {
    const mine = room.you, isHost = room.host === mine, { teams, rounds } = room;
    const count = room.seats.filter((s) => s.kind !== 'none').length;
    const what = (s, i) => {
      if (i === mine) return isHost ? 'Bạn · Chủ phòng' : 'Bạn';
      if (s.kind === 'human') return !s.online ? 'Mất mạng' : i === room.host ? 'Chủ phòng' : 'Bạn bè';
      return s.kind === 'ai' ? 'Máy' : 'Ghế trống';
    };
    lobby.querySelectorAll('.card').forEach((card, i) => {
      const s = room.seats[i], empty = s.kind === 'none', q = (sel) => card.querySelector(sel);
      if (wishes[i]?.id === s.character) { clearTimeout(wishes[i].timer); wishes[i].timer = null; }
      const { name, line } = CHARACTERS.find((o) => o.id === characterAt(i));
      card.dataset.kind = s.kind; card.dataset.on = i === mine;
      q('header').textContent = what(s, i) + (teams ? ` · ${TEAMS[i % 2]}` : '');
      stage.show(i, empty ? null : characterAt(i), wishes[i]?.step);
      if (wishes[i] && !wishes[i].timer) wishes[i] = null;
      for (const b of card.querySelectorAll('[data-step]')) b.hidden = !canDress(i);
      q('b').textContent = empty ? '' : name;
      q('q').textContent = line; q('q').hidden = s.kind !== 'human';
      q('[data-seat]').hidden = s.kind === 'human';
      // 2 đấu 2 thì luôn đủ 4 ghế nên không bớt máy được
      const bot = q('[data-bot]');
      bot.hidden = !isHost || s.kind === 'human' || teams;
      bot.textContent = empty ? '+ Thêm máy' : 'Bỏ máy';
      bot.className = empty ? 'add' : '';
    });
    markChips(lobby, rounds, teams);
    lobby.querySelectorAll('.chips button').forEach((b) => { b.disabled = !isHost; });
    const start = lobby.querySelector('[data-value="start"]');
    start.disabled = !isHost || count < 2;
    start.textContent = !isHost ? 'Chờ chủ phòng bắt đầu…' : count < 2 ? 'Mời bạn hoặc thêm máy để chơi' : 'Bắt đầu chơi';
  }
  async function openLobby() {
    const choice = await dialog({
      title: 'Phòng chơi', band: C.green, look: 'lobby',
      extra: `<div class="invite"><span>Mã phòng</span><strong>${room.code}</strong><button data-share>Gửi lời mời</button></div>`,
      body: `<input class="link" readonly hidden value="${linkTo(room.code)}" aria-label="Link mời">
        <div class="setup">${SEATS.map((s, i) => `<div class="card" data-place="${i}" style="--c:${s.color}"><header></header><div class="spot"></div>
          <button class="arrow" data-step="-1" aria-label="Nhân vật trước">${ARROW}</button><button class="arrow" data-step="1" aria-label="Nhân vật sau">${ARROW}</button>
          <b></b><q></q><div class="act"><button data-bot="${i}"></button><button data-seat="${i}">Ngồi đây</button></div></div>`).join('')}</div>
        <div class="chips lengths">${lengthChips()}</div>`,
      buttons: [['start', 'Bắt đầu chơi', true], ['leave', 'Rời phòng']],
      onOpen(el) {
        lobby = el;
        el.onclick = (e) => {
          const at = (name) => e.target.closest(`[data-${name}]`)?.dataset[name];
          if (at('share') != null) shareRoom(room.code, el);
          else if (at('step') != null) dress(+at('place'), +at('step'));
          else if (at('bot') != null) send({ t: 'option', toggle: +at('bot') });
          else if (at('seat') != null) send({ t: 'seat', i: +at('seat') });
          else if (at('rounds') != null) send({ t: 'option', rounds: +at('rounds') });
          else if (at('teams') != null) send({ t: 'option', teams: !!at('teams') });
        };
        stage ??= createStage((on) => { app.world.resting = on; });
        stage.open(el.querySelector('.setup'), [...el.querySelectorAll('.spot')]);
        drawLobby();
      },
    });
    lobby.onclick = null; lobby = null;
    if (choice === 'leave') leave();
    else send({ t: 'start' });
  }
  function showLobby() { if (lobby) drawLobby(); else if (!inGame && !ranking) openLobby(); }
  function leave() { closed = true; keepRoom(null); send({ t: 'leave' }); goHome(); }

  // ---- hiện lại ván theo đúng thứ tự máy chủ gửi ----
  let queue = [], busy = false, epoch = 0, answered = 0, asking = null, timer = null;
  const mirror = (data) => Game.restore(data, { ui: null });

  async function pump() {
    if (busy) return;
    busy = true;
    const now = epoch;
    while (queue.length && now === epoch) {
      // chậm hơn máy chủ nhiều quá thì tua nhanh cho kịp
      const behind = queue.filter((e) => !['state', 'money', 'effect'].includes(e.name)).length;
      app.speed = behind > 4 ? 0.4 : 1;
      const waiting = run(queue.shift());
      if (waiting?.then) await waiting;
    }
    if (now === epoch) { app.speed = 1; busy = false; }
  }
  function run({ name, args }) {
    if (name === 'state') { app.game = mirror(args[0]); app.ui.changed(); return; }
    if (name === 'ask') { showAsk(args[0]); return; }
    if (name === 'end') return finish(args[0]);
    if (name === 'turn') return app.ui.settle().then(() => app.ui.turn(app.game.players[args[0]])); // máy vẽ chậm cũng đợi xu tới nơi
    if (PLAYER_FIRST.has(name)) args = [app.game.players[args[0]], ...args.slice(1)];
    return app.ui[name](...args);
  }
  function stopAsking() {
    timer?.cancel(); timer = null; app.countdown = null;
    if (asking) { asking = null; app.abandon(); }
  }
  function showAsk({ id, p, type, data, until }) {
    if (id <= answered) return; // đã xong trong lúc mình còn xem hoạt hình
    const mine = !!type;
    timer = app.timeline.timer(Math.max(0, until - Date.now()), () => {});
    app.countdown = { get left() { return timer?.left ?? 0; }, mine };
    if (!mine) return;
    asking = id;
    app.answer(app.game.players[p], type, data).then((value) => {
      if (asking !== id) return;
      asking = null;
      send({ t: 'answer', id, value: value ?? null });
    });
  }
  const receiveAsk = (m) => ({ name: 'ask', args: [{ ...m, until: Date.now() + m.left }] });

  function begin({ state, paused, ask }) {
    epoch++; queue = []; busy = false; inGame = true; ranking = false; lobby = null;
    stopAsking();
    app.abandon(); app.timeline.stop(); app.world.halt(); app.freeze(false); app.speed = 1;
    const game = mirror(state);
    app.present(game, room.you);
    if (game.begun) { // chưa bốc thăm xong thì đừng lộ người đi đầu
      app.ui.current = game.players[game.turn];
      app.world.setActive(app.ui.current.token); app.hud.setActive(app.ui.current);
    } else app.ui.current = null;
    markOffline();
    if (ask) queue.push(receiveAsk(ask));
    if (paused) showPaused(true);
    pump();
  }
  async function finish({ state, victory }) {
    stopAsking();
    const game = mirror(state);
    if (victory) game.victory = { player: game.players[victory.player], reason: victory.reason };
    app.game = game; app.ui.changed();
    inGame = false; ranking = true;
    const now = epoch;
    await app.celebrate(game.ranking(), 'Về phòng chờ');
    if (now !== epoch) return;
    ranking = false;
    showLobby();
  }
  const markOffline = () => app.hud.setOffline(room.seats.flatMap((s, i) => (inGame && s.kind === 'human' && !s.online ? [i] : [])));

  // ---- tạm dừng ----
  const canResume = () => room.host === room.you || !room.seats[room.host].online;
  let paused = false;
  async function showPaused(on) {
    paused = on;
    app.freeze(on);
    if (!on) return;
    const choice = await openPause({
      title: 'Tạm dừng', text: canResume() ? 'Cả phòng đang nghỉ. Bấm chơi tiếp khi mọi người sẵn sàng nhé.' : 'Chủ phòng đang tạm dừng ván. Chờ một chút nhé!',
      buttons: [...(canResume() ? [['go', 'Chơi tiếp', true]] : []), ['leave', 'Rời phòng']],
    });
    if (choice === 'leave') leave(); else { send({ t: 'pause', on: false }); }
  }
  async function pressPause() {
    if (room.host === room.you) return send({ t: 'pause', on: true });
    const choice = await openPause({ title: 'Ván vẫn đang chạy', text: 'Chỉ chủ phòng mới tạm dừng được. Nếu bạn rời phòng, máy sẽ chơi tiếp thay bạn.', buttons: [['stay', 'Chơi tiếp', true], ['leave', 'Rời phòng']] });
    if (choice === 'leave') leave();
  }

  // ---- kết nối ----
  function receive(m) {
    switch (m.t) {
      case 'room': {
        const first = !room;
        room = m; code = m.code; tries = 0;
        showNet(null); keepSpare(key); keepRoom(code);
        if (first) {
          history.replaceState(null, '', linkTo(code));
          if (!m.playing && lastCharacter()) send({ t: 'character', id: lastCharacter() });
        }
        if (!m.playing) {
          if (inGame && !queue.some((e) => e.name === 'end')) { inGame = false; app.playing = false; app.freeze(false); stopAsking(); app.abandon(); } // ván kết thúc lúc mình vắng mặt
          showLobby();
        }
        markOffline();
        if (paused && inGame) showPaused(true); // chủ phòng có thể vừa đổi
        return;
      }
      case 'sync': return begin(m);
      case 'ev':
        if (document.hidden) return; // khi mở lại trang sẽ xin lại toàn bộ
        if (m.now) run(m); else { queue.push(m); pump(); }
        return;
      case 'ask': if (!document.hidden) { queue.push(receiveAsk(m)); pump(); } return;
      case 'done': answered = m.id; if (timer) stopAsking(); return;
      case 'pause': return showPaused(m.on);
      case 'end': queue.push({ name: 'end', args: [m] }); pump(); return;
      case 'error': closed = true; return fail(m.text);
    }
  }
  async function fail(text) {
    keepRoom(null);
    showNet(null);
    app.abandon();
    await dialog({ title: 'Không vào phòng được', body: `<p class="center">${text}</p>`, buttons: [['ok', 'Về màn hình chính', true]] });
    goHome();
  }
  function connect() {
    socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/phong`);
    socket.onopen = () => send(code ? { t: 'join', code, key, spare: spareKey() } : { t: 'create', key });
    socket.onmessage = (e) => receive(JSON.parse(e.data));
    socket.onclose = (e) => {
      if (closed) return;
      if (e.code === 4001) { closed = true; return fail('Bạn đang mở phòng này ở một tab khác rồi.'); }
      if (e.code === 4000) { closed = true; return fail('Phòng đã đóng.'); }
      if (++tries > 30) { closed = true; return fail('Không nối được tới máy chủ. Bạn kiểm tra mạng rồi thử lại nhé.'); }
      showNet('Đang nối lại với phòng…');
      setTimeout(connect, Math.min(4000, 400 * tries));
    };
  }
  app.online = { isMe: (p) => p.token === room.you, isAway: (p) => room.seats[p.token].kind === 'human' && !room.seats[p.token].online, pressPause };
  const alone = () => room?.seats.filter((s) => s.kind === 'human').length === 1;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) send({ t: 'sync' });
    else if (inGame && alone()) send({ t: 'pause', on: true }); // chỉ chơi với máy thì tự dừng, kẻo mất lượt oan
  });
  setInterval(() => { send({ t: 'hi' }); if (room && !closed) keepRoom(code); }, 60_000); // để máy chủ miễn phí không ngủ giữa ván
  showNet('Đang vào phòng…');
  connect();
  return new Promise(() => {});
}
