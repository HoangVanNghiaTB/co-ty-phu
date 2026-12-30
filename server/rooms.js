// Phòng chơi online. Máy chủ giữ ván và chạy luật; trình duyệt chỉ hiện hình và gửi lựa chọn.
import { randomInt } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Game, LENGTHS, drawFirst } from '../src/game/game.js';
import { decideAI } from '../src/game/ai.js';
import { SEATS, CHARACTERS, seated, tellApart, isCharacter } from '../src/data/players.js';
import { createTimeline, createClock } from '../src/game/timeline.js';
import { PACE, TURN_MS, trackCoins } from '../src/game/pace.js';

const MINUTE = 60_000;
const MAX_ROOMS = 300;
const DEFAULTS = {
  speed: 1, turnMs: TURN_MS,
  first: null, // ghế đi đầu; null là bốc thăm
  lobbyGrace: 5 * MINUTE, // rời trang để gửi link mời thì vẫn giữ chỗ
  hostGrace: 30_000, // chủ phòng mất mạng lâu hơn thì người khác làm chủ phòng
  emptyGrace: 10 * MINUTE, // cả phòng mất mạng lâu hơn thì đóng phòng
  answerGrace: 8000, // đang tới lượt mà mất mạng thì chờ chừng này rồi máy chơi giúp
};

const send = (socket, message) => { if (socket?.readyState === 1) socket.send(JSON.stringify(message)); };
const later = (ms, run) => { const id = setTimeout(run, ms); id.unref?.(); return id; };

class Room {
  constructor(code, options, close) {
    Object.assign(this, { code, options, close, host: 0, rounds: LENGTHS[0], teams: false, playing: false, asked: 0, pending: null });
    // kind là ghế không có người thì sao: 'none' là để trống, 'ai' là máy ngồi
    this.seats = SEATS.map((_, i) => ({ character: CHARACTERS[i].id, kind: 'none', key: null, socket: null, timer: null }));
  }

  // ---- gửi đi ----
  broadcast(message) { for (const s of this.seats) send(s.socket, message); }
  get people() { return this.seats.filter((s) => s.key); }
  get online() { return this.seats.filter((s) => s.socket); }

  /** Tình trạng phòng, kèm chỗ ngồi của từng người nhận. */
  announce() {
    const { code, host, rounds, teams, playing } = this;
    const seats = this.seats.map((s) => ({ character: s.character, kind: s.key ? 'human' : s.kind, online: !!s.socket }));
    this.seats.forEach((s, you) => send(s.socket, { t: 'room', code, host, rounds, teams, playing, seats, you }));
  }

  /** Toàn bộ ván cho một người vừa vào lại hoặc vừa mở lại trang. */
  sync(seat) {
    if (!this.playing) return this.announce();
    send(seat.socket, { t: 'sync', state: this.state(), paused: this.timeline.paused, ask: this.pending && this.question(seat) });
  }

  // ---- vào, ra ----
  /** Trả về chỗ ngồi, hoặc chuỗi lời nhắn nếu không vào được. */
  enter(socket, key, spare) {
    let seat = this.seats.find((s) => s.key === key) ?? this.seats.find((s) => s.key && s.key === spare && !s.socket);
    if (!seat) {
      if (this.playing) return 'Phòng này đang chơi rồi. Chờ ván sau nhé!';
      seat = this.seats.find((s) => !s.key && s.kind === 'none') ?? this.seats.find((s) => !s.key); // hết ghế trống thì ngồi thay máy
      if (!seat) return 'Phòng này đã đủ 4 người rồi.';
    }
    if (seat.socket && seat.socket !== socket) seat.socket.close(4001, 'opened elsewhere');
    clearTimeout(seat.timer);
    clearTimeout(this.emptyTimer);
    Object.assign(seat, { key, socket });
    if (!this.seats[this.host].key) this.host = this.seats.indexOf(seat);
    if (this.playing && this.sleeping) { this.sleeping = false; this.timeline.pause(false); }
    this.announce();
    if (this.playing) this.sync(seat);
    return seat;
  }

  /** Mất kết nối: giữ chỗ một lúc để người chơi vào lại. */
  drop(seat) {
    seat.socket = null;
    if (!this.online.length) {
      if (this.playing && !this.timeline.paused) { this.sleeping = true; this.timeline.pause(true); }
      this.emptyTimer = later(this.options.emptyGrace, () => this.destroy());
    }
    if (this.playing) {
      seat.timer = later(this.options.hostGrace, () => { this.passHost(seat); this.announce(); });
      const ask = this.pending;
      if (ask && ask.seat === seat) this.timeline.timer(this.options.answerGrace, () => { if (this.pending === ask && !seat.socket) ask.auto(); });
    } else seat.timer = later(this.options.lobbyGrace, () => this.leave(seat));
    this.announce();
  }

  passHost(seat) {
    if (this.seats[this.host] !== seat) return;
    const next = this.seats.findIndex((s) => s.socket && s !== seat);
    if (next >= 0) this.host = next;
  }

  /** Rời hẳn phòng: đang chơi thì máy chơi tiếp chỗ đó, chưa chơi thì ghế để trống. */
  leave(seat) {
    clearTimeout(seat.timer);
    this.passHost(seat);
    Object.assign(seat, { key: null, socket: null, kind: this.playing || this.teams ? 'ai' : 'none' });
    if (!this.people.length) return this.destroy();
    if (this.playing) {
      const p = this.game.players.find((o) => o.token === this.seats.indexOf(seat));
      if (p) p.kind = 'ai';
      if (this.pending?.seat === seat) this.pending.auto();
      if (!this.online.length && !this.timeline.paused) { this.sleeping = true; this.timeline.pause(true); }
    }
    this.announce();
  }

  destroy() {
    clearTimeout(this.emptyTimer);
    for (const s of this.seats) { clearTimeout(s.timer); s.socket?.close(4000, 'room closed'); }
    this.timeline?.stop();
    this.close(this.code);
  }

  // ---- lời nhắn từ người chơi ----
  receive(seat, m) {
    const isHost = this.seats[this.host] === seat;
    switch (m.t) {
      case 'sync': return this.sync(seat);
      case 'answer':
        if (this.pending?.seat === seat && this.pending.id === m.id) this.pending.resolve(m.value ?? null);
        return;
      case 'pause': {
        if (!this.playing || typeof m.on !== 'boolean') return;
        // chủ phòng mất mạng lúc đang dừng thì ai cũng bấm chơi tiếp được
        if (!isHost && (m.on || this.seats[this.host].socket)) return;
        this.timeline.pause(m.on);
        return this.broadcast({ t: 'pause', on: m.on });
      }
      case 'seat': { // đổi sang ghế trống, hoặc đổi chỗ với máy
        const to = this.seats[m.i];
        if (this.playing || !Number.isInteger(m.i) || !to || to.key) return;
        if (isHost) this.host = m.i;
        [to.character, seat.character] = [seat.character, to.character]; // nhân vật đi theo người
        Object.assign(to, { key: seat.key, socket: seat.socket });
        Object.assign(seat, { key: null, socket: null, kind: to.kind });
        return this.announce();
      }
      case 'character': { // `i` là ghế máy mà chủ phòng chọn giúp; nhiều ghế được dùng chung một nhân vật
        if (this.playing || !isCharacter(m.id)) return;
        const chair = Number.isInteger(m.i) ? this.seats[m.i] : seat;
        if (!chair || (chair !== seat && (!isHost || chair.key || chair.kind !== 'ai'))) return;
        chair.character = m.id;
        return this.announce();
      }
      case 'option': {
        if (this.playing || !isHost) return;
        if (LENGTHS.includes(m.rounds)) this.rounds = m.rounds;
        if (typeof m.teams === 'boolean') this.teams = m.teams;
        const other = Number.isInteger(m.toggle) && this.seats[m.toggle];
        if (other && !other.key) other.kind = other.kind === 'ai' ? 'none' : 'ai';
        if (this.teams) for (const s of this.seats) s.kind = 'ai'; // 2 đấu 2 thì phải đủ 4 ghế
        return this.announce();
      }
      case 'start': if (!this.playing && isHost) this.start();
    }
  }

  // ---- ván chơi ----
  start() {
    const players = tellApart(SEATS.flatMap((_, token) => {
      const s = this.seats[token];
      if (!s.key && s.kind === 'none') return [];
      return [{ ...seated(token, s.character), kind: s.key ? 'human' : 'ai', team: this.teams ? token % 2 : token }];
    }));
    if (players.length < 2) return;
    this.timeline = createTimeline();
    this.clock = createClock(this.timeline, this.options.turnMs);
    this.game = new Game({ players, ui: this.createUi(), maxRounds: this.rounds, first: this.options.first ?? drawFirst(players) });
    Object.assign(this, { playing: true, sleeping: false, pending: null, flying: false, dirty: false });
    this.announce();
    for (const s of this.seats) this.sync(s);
    this.game.run().then(() => this.finish(), (error) => { console.error('Lỗi trong ván', this.code, error); this.finish(); });
  }

  finish() {
    const { victory, players } = this.game;
    this.playing = false;
    this.broadcast({ t: 'end', state: this.state(), victory: victory && { player: players.indexOf(victory.player), reason: victory.reason } });
    this.timeline.stop();
    for (const s of this.seats) if (s.key && !s.socket) { clearTimeout(s.timer); s.timer = later(this.options.lobbyGrace, () => this.leave(s)); }
    this.announce();
  }

  /** Trạng thái ván để vẽ, không kèm bộ thẻ để không ai xem trước được. */
  state() { return { ...this.game.toJSON(), decks: { chance: [], fortune: [] } }; }

  question(seat) {
    const { id, p, type, data } = this.pending, left = this.clock.left;
    return seat === this.pending.seat ? { t: 'ask', id, p, left, type, data } : { t: 'ask', id, p, left };
  }

  /** Giao diện của luật chơi ở phía máy chủ: báo cho mọi người rồi chờ đúng bằng thời gian hoạt hình. */
  createUi() {
    const at = (p) => this.game.players.indexOf(p);
    const wait = (ms) => this.timeline.sleep(ms * this.options.speed);
    const coins = trackCoins(wait);
    const flush = () => {
      if (!this.dirty) return;
      this.dirty = false;
      this.broadcast({ t: 'ev', name: 'state', args: [this.state()], now: this.flying });
    };
    const emit = (name, ...args) => { flush(); this.broadcast({ t: 'ev', name, args, now: this.flying }); };
    return {
      first: (p) => { emit('first', at(p)); return wait(PACE.first); },
      turn: (p) => { this.clock.reset(); this.dirty = true; emit('turn', at(p)); },
      say: (text) => { emit('say', text); return wait(PACE.say(text)); },
      roll: (p, values) => { emit('roll', at(p), values); return wait(PACE.dice + PACE.total); },
      target: (tile) => { emit('target', tile); return tile == null ? undefined : wait(PACE.target); },
      move: (p, path) => { emit('move', at(p), path); return wait(PACE.hop * path.length); },
      fly: async (p, path, onReach) => {
        emit('fly', at(p), path);
        const total = PACE.fly(path.length);
        const start = path.indexOf(0);
        // đường bay nhanh dần rồi chậm dần: tìm lúc vừa tới ô bắt đầu
        const goal = (start + 1) / path.length;
        let t = 0;
        while (start >= 0 && t < 1 && t * t * (3 - 2 * t) < goal) t += 0.01;
        this.flying = true;
        if (start >= 0) { await wait(total * t); onReach(0); }
        await wait(total * (1 - t));
        this.flying = false;
      },
      money: (p, amount) => { coins.move(p, amount); emit('money', at(p), amount); },
      settle: () => coins.settle(),
      effect: (name, tile) => emit('effect', name, tile),
      card: (p, deck, text) => { emit('card', at(p), deck, text); return wait(PACE.card); },
      broke: (p) => { emit('broke', at(p)); return wait(PACE.broke); },
      changed: () => { this.dirty = true; queueMicrotask(flush); },
      decide: async (p, type, data) => {
        const seat = this.seats[p.token];
        const auto = () => decideAI(this.game, p, type, data);
        if (p.kind === 'human' && !seat.socket) await wait(1200);
        if (p.kind !== 'human' || !seat.socket) {
          if (type !== 'raise') await wait(PACE.think);
          return auto();
        }
        if (type === 'turn' && data.again && this.clock.left > 0) this.clock.reset(); // tung đôi thì có thêm 30 giây
        flush();
        const id = ++this.asked;
        const value = await this.clock.wait(() => new Promise((resolve) => {
          this.pending = { id, seat, p: at(p), type, data, resolve, auto: () => resolve(auto()) };
          queueMicrotask(() => { if (this.pending?.id === id) for (const s of this.seats) send(s.socket, this.question(s)); });
        }));
        if (this.pending) { this.pending = null; this.broadcast({ t: 'done', id }); }
        return value;
      },
    };
  }
}

/** Gắn phòng chơi vào một máy chủ HTTP, ở đường dẫn /phong. */
export function attachRooms(server, options = {}) {
  const settings = { ...DEFAULTS, ...options };
  const rooms = new Map();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  server.on('upgrade', (request, socket, head) => {
    if (request.url.split('?')[0] !== '/phong') { if (settings.alone) socket.destroy(); return; } // phần khác, ví dụ Vite, tự lo
    wss.handleUpgrade(request, socket, head, (ws) => wss.emit('connection', ws));
  });

  function newRoom() {
    let code;
    do code = String(randomInt(100_000, 1_000_000)); while (rooms.has(code));
    const room = new Room(code, settings, (c) => rooms.delete(c));
    rooms.set(code, room);
    return room;
  }

  wss.on('connection', (ws) => {
    let room = null, misses = 0, budget = 60;
    ws.alive = true;
    const seat = () => room?.seats.find((s) => s.socket === ws);
    const refill = setInterval(() => { budget = 60; }, 2000);
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => ws.terminate());
    ws.on('close', () => { clearInterval(refill); const s = seat(); if (s) room.drop(s); });
    ws.on('message', (raw) => {
      if (--budget < 0) return ws.close(4002, 'too many messages');
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (seat()) {
        if (m.t === 'leave') { const s = seat(); room.leave(s); ws.close(1000); } else {
          try { room.receive(seat(), m); } catch (error) { console.error('Lời nhắn lỗi', error); }
        }
        return;
      }
      if (m.t !== 'create' && m.t !== 'join') return;
      if (typeof m.key !== 'string' || m.key.length < 16 || m.key.length > 64) return;
      const fail = (text) => { send(ws, { t: 'error', text }); if (++misses >= 5) ws.close(4002, 'too many tries'); };
      if (m.t === 'create' && rooms.size >= MAX_ROOMS) return fail('Đang có nhiều phòng quá, bạn thử lại sau nhé.');
      const found = m.t === 'create' ? newRoom() : rooms.get(String(m.code));
      if (!found) return fail('Không tìm thấy phòng này. Bạn xem lại mã phòng nhé, hoặc phòng đã đóng rồi.');
      const entered = found.enter(ws, m.key, m.spare);
      if (typeof entered === 'string') fail(entered); else room = found;
    });
  });

  const beat = setInterval(() => {
    for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } }
  }, 30_000);
  beat.unref();
  return { rooms, close() { clearInterval(beat); for (const r of [...rooms.values()]) r.destroy(); for (const ws of wss.clients) ws.terminate(); wss.close(); } };
}
