// Toàn bộ luật chơi. Không biết gì về 3D: mọi hình ảnh và lựa chọn đi qua `ui`.
import { TILES, GROUPS, HOTEL, LEVELS, SIDES, STATIONS, STATION_RENT, groupTiles } from '../data/board.js';
import { CARDS, KEEPSAKES } from '../data/cards.js';
import { TILE_COUNT, rollDice, pathFrom, pathBack } from './movement.js';
import { SKIP } from './timeline.js';

export const RULES = {
  startCash: 2000, passStart: 300, parkGift: 30, flightFee: 150,
  hospitalFee: 70, hospitalTurns: 3,
  sellRate: 1, takeoverRate: 2, maxFestival: 5,
};

const SAVE_VERSION = 6; // tăng lên khi đổi bàn cờ hoặc luật khiến ván cũ không còn đúng

const HOSPITAL = TILES.findIndex((t) => t.type === 'hospital');
const LANDS = SIDES.flat();
const FIRST_LAP = 2; // vòng đầu chỉ xây được đến nhà ngói
const TIME_UP = 'Hết giờ mất rồi, mình đứng yên lượt này nhé!';
const half = (n) => Math.ceil(n / 2);

/** Các độ dài ván được chọn, tính bằng vòng; 0 là chơi đến khi có người thắng. */
export const LENGTHS = [30, 40, 50, 0];

/** Bốc thăm số thứ tự người đi đầu. */
export const drawFirst = (players) => Math.floor(Math.random() * players.length);

export class Game {
  /**
   * players: [{ name, color, token, kind: 'human' | 'ai', team? }]. Không có `team` thì mỗi người một phe.
   * maxRounds: 0 là chơi đến khi có người thắng. first: số thứ tự người đi đầu.
   */
  constructor({ players, ui, random = Math.random, maxRounds = 0, first = 0 }) {
    this.ui = ui;
    this.random = random;
    this.maxRounds = maxRounds;
    this.round = 1;
    this.first = this.turn = first; // số thứ tự người đi đầu, người đang đi
    this.begun = false;
    this.season = 0; // số vòng còn lại của mùa du lịch
    this.festival = null; // { tile, level }
    this.victory = null; // { player, reason } khi thắng ngay
    this.players = players.map((p, i) => ({
      team: i, ...p, cash: RULES.startCash, position: 0, lap: 1, out: false,
      sick: 0, flying: false, cards: { insurance: 0, angel: 0, discount: 0 }, near: [],
    }));
    // ready: từ lần mua hoặc xây gần nhất, chủ đất đã đi qua ô bắt đầu
    this.deeds = TILES.map((t) => (t.price ? { owner: null, houses: 0, dark: 0, ready: false } : null));
    this.decks = { chance: [], fortune: [] };
  }

  // ---- lưu ván ----
  /** Dữ liệu thuần để lưu, lấy vào đầu lượt. */
  toJSON() {
    const { maxRounds, round, turn, first, begun, season, festival, players, decks } = this;
    const deeds = this.deeds.map((d) => d && { ...d, owner: d.owner ? players.indexOf(d.owner) : null });
    return { version: SAVE_VERSION, maxRounds, round, turn, first, begun, season, festival, players, decks, deeds };
  }

  /** Dựng lại ván từ dữ liệu đã lưu. Trả về null nếu dữ liệu hỏng hoặc thuộc bản cũ. */
  static restore(data, { ui, random }) {
    if (data?.version !== SAVE_VERSION || data.deeds?.length !== TILES.length || !data.players?.[data.turn]) return null;
    const { players, deeds, maxRounds, round, turn, first = 0, begun = true, season, festival, decks } = structuredClone(data);
    const game = new Game({ players, ui, random, maxRounds });
    Object.assign(game, { players, round, turn, first, begun, season, festival, decks });
    game.deeds = deeds.map((d) => d && { ...d, owner: players[d.owner] ?? null });
    return game;
  }

  // ---- tra cứu ----
  get alive() { return this.players.filter((p) => !p.out); }
  get over() { return !!this.victory || new Set(this.alive.map((p) => p.team)).size <= 1; }
  tilesOf(p) { return this.deeds.flatMap((d, i) => (d?.owner === p ? [i] : [])); }
  citiesOf(p) { return this.tilesOf(p).filter((i) => TILES[i].group); }
  rivalCities(p) { return LANDS.filter((i) => this.deeds[i].owner && this.deeds[i].owner.team !== p.team); }
  ownsGroup(p, group) { return groupTiles(group).every((i) => this.deeds[i].owner === p); }
  houseCost(i) { return GROUPS[TILES[i].group].house; }
  /** Giá đất cộng nhà ở cấp `level` (mặc định là cấp hiện tại). */
  valueOf(i, level = this.deeds[i].houses) { return TILES[i].price + (level ? level * this.houseCost(i) : 0); }
  sellValue(i) { return Math.floor(this.valueOf(i) * RULES.sellRate); }
  takeoverPrice(i, level) { return this.valueOf(i, level) * RULES.takeoverRate; }
  festivalAt(i) { return this.festival?.tile === i ? this.festival.level : 1; }

  /** Tiền thuê nếu ô ở cấp `level` và thuộc về `owner`; các hệ số nhân chồng lên nhau. */
  rentOf(i, level = this.deeds[i]?.houses, owner = this.deeds[i]?.owner) {
    const deed = this.deeds[i], tile = TILES[i];
    if (!owner || deed.dark) return 0;
    const has = (t) => t === i || this.deeds[t].owner === owner;
    const season = this.season ? 2 : 1;
    if (tile.type === 'station') return STATION_RENT[STATIONS.filter(has).length - 1] * season;
    return tile.rent[level] * (groupTiles(tile.group).every(has) ? 2 : 1) * this.festivalAt(i) * season;
  }

  liquidValue(p) { return this.tilesOf(p).reduce((sum, i) => sum + this.sellValue(i), 0); }
  netWorth(p) { return p.cash + this.tilesOf(p).reduce((sum, i) => sum + this.valueOf(i), 0); }

  /** Cấp `level` ở ô `i` đã mở với `p` chưa: nhà phố từ vòng 2 của riêng người đó, khách sạn thì có nhà phố rồi đi thêm một vòng. */
  unlocked(p, i, level) {
    if (level === HOTEL) return this.deeds[i].houses === HOTEL - 1 && this.deeds[i].ready;
    return level <= FIRST_LAP || p.lap >= 2;
  }
  /** Các cấp có thể xây lên ở ô `i`. */
  buildLevels(p, i) {
    if (!TILES[i].group) return []; // nhà ga không xây được
    return LEVELS.map((_, l) => l).filter((l) => l > this.deeds[i].houses && this.unlocked(p, i, l) && this.buildCost(i, l) <= p.cash);
  }
  buildCost(i, level) { return (level - this.deeds[i].houses) * this.houseCost(i); }

  // ---- thắng ngay ----
  /** Lý do `p` thắng ngay (nếu có), tính như thể đã có thêm ô `extra`. */
  winReason(p, extra) {
    const has = (i) => i === extra || this.deeds[i].owner === p;
    if (STATIONS.every(has)) return 'Trọn bộ 4 nhà ga!';
    if (SIDES.some((side) => side.every(has))) return 'Có mọi thành phố trên một cạnh!';
    if (Object.keys(GROUPS).filter((g) => groupTiles(g).every(has)).length >= 3) return 'Đủ 3 bộ màu!';
    return null;
  }
  /** Những ô mà chỉ cần lấy thêm một ô là `p` thắng. */
  winningTiles(p) { return [...LANDS, ...STATIONS].filter((i) => this.deeds[i].owner !== p && this.winReason(p, i)); }

  /** Gọi sau mỗi lần `p` có thêm đất: kết thúc ván, hoặc báo cho mọi người khi sắp thắng. */
  async claimed(p) {
    const reason = this.winReason(p);
    if (reason) { this.victory = { player: p, reason }; return; }
    const near = this.winningTiles(p);
    const fresh = near.filter((i) => !p.near.includes(i));
    p.near = near;
    if (!fresh.length) return;
    this.ui.effect('alert');
    await this.ui.say(`Chú ý! ${p.name} có thêm ${fresh.map((i) => TILES[i].name).join(' hoặc ')} là thắng!`);
  }

  // ---- tiền ----
  gain(p, amount) {
    p.cash += amount;
    this.ui.money(p, amount);
    this.ui.changed();
  }

  /** Trả đất về ngân hàng. */
  release(i) {
    Object.assign(this.deeds[i], { owner: null, houses: 0, dark: 0, ready: false });
    if (this.festival?.tile === i) this.festival = null;
  }

  sell(p, i) {
    if (this.deeds[i]?.owner !== p) return false;
    const value = this.sellValue(i);
    this.release(i);
    this.gain(p, value);
    return true;
  }

  /** Bán giúp một ô: ưu tiên ô lẻ, đủ trả nợ mà rẻ nhất. */
  autoSell(p, amount) {
    const precious = (i) => this.deeds[i].houses === HOTEL || (TILES[i].group && this.ownsGroup(p, TILES[i].group));
    const tiles = this.tilesOf(p).sort((a, b) => this.sellValue(a) - this.sellValue(b));
    const spare = tiles.filter((i) => !precious(i));
    const pool = spare.length ? spare : tiles;
    const tile = pool.find((i) => p.cash + this.sellValue(i) >= amount) ?? pool[0];
    this.sell(p, tile);
    return tile;
  }

  /** Trả tiền cho `creditor` (hoặc ngân hàng). Trả về false nếu hết tiền và nghỉ chơi. */
  async pay(p, amount, creditor = null) {
    if (p.cash + this.liquidValue(p) < amount) {
      await this.goBroke(p, creditor);
      return false;
    }
    while (p.cash < amount) {
      const action = await this.ui.decide(p, 'raise', { amount });
      const before = p.cash;
      const tile = action?.type === 'sell' && this.sell(p, action.tile) ? action.tile : this.autoSell(p, amount);
      await this.ui.say(`${p.name} bán ${TILES[tile].name}, nhận ${p.cash - before} tr.`); // chờ một nhịp để xem nhà sụp
    }
    this.gain(p, -amount);
    if (creditor) this.gain(creditor, amount);
    return true;
  }

  /** Bán hết cho ngân hàng, tiền gom được đưa chủ nợ, đất trống trở lại bàn cờ. */
  async goBroke(p, creditor) {
    const total = p.cash + this.liquidValue(p);
    this.tilesOf(p).forEach((i) => this.release(i));
    if (p.cash) this.gain(p, -p.cash);
    if (creditor) this.gain(creditor, total);
    Object.assign(p, { cash: 0, out: true, sick: 0, flying: false, cards: { insurance: 0, angel: 0, discount: 0 } });
    this.ui.changed();
    await this.ui.broke(p);
  }

  // ---- vòng chơi ----
  async run() {
    if (!this.begun) {
      this.begun = true;
      await this.ui.first(this.players[this.first]);
    }
    for (;;) {
      const p = this.players[this.turn];
      if (!p.out) await this.takeTurn(p);
      await this.ui.settle(); // tiền đi tới nơi rồi mới sang lượt người khác
      if (this.over) break;
      const next = (this.turn + 1) % this.players.length;
      if (next === this.first) { // về lại người đi đầu là hết một vòng
        if (this.maxRounds && this.round >= this.maxRounds) break;
        this.nextRound();
      }
      this.turn = next;
    }
    return this.ranking();
  }

  nextRound() {
    this.round++;
    if (this.season) this.season--;
    for (const d of this.deeds) if (d?.dark) d.dark--;
    this.ui.changed();
  }

  ranking() {
    const team = (p) => this.players.filter((o) => o.team === p.team);
    const score = (p) => [
      this.victory?.player.team === p.team ? 1 : 0,
      team(p).some((o) => !o.out) ? 1 : 0,
      team(p).reduce((sum, o) => sum + this.netWorth(o), 0),
      p.out ? 0 : 1,
      this.netWorth(p),
    ];
    return [...this.players].sort((a, b) => {
      const x = score(a), y = score(b);
      const k = x.findIndex((v, i) => v !== y[i]);
      return k < 0 ? 0 : y[k] - x[k];
    });
  }

  async takeTurn(p) {
    this.ui.turn(p);
    const ticket = p.flying;
    let doubles = 0;
    if (p.sick) {
      const out = await this.leaveHospital(p);
      if (!out) return;
      if (out === 'double') { // đã đi xong số ô vừa tung, giờ được tung tiếp như mọi lần ra đôi
        doubles = 1;
        if (!(await this.goAgain(p))) return;
      }
    } else if (p.flying) {
      p.flying = false;
      if (await this.fly(p)) return;
    }
    for (;;) {
      if ((await this.ui.decide(p, 'turn', { again: doubles > 0 })) === SKIP) {
        if (!doubles) p.flying = ticket; // chưa kịp bay thì lượt sau vẫn được bay
        return this.ui.say(TIME_UP);
      }
      const values = rollDice(this.random);
      const isDouble = values[0] === values[1];
      await this.ui.roll(p, values);
      if (isDouble && ++doubles === 3) {
        await this.ui.say('Tung đôi 3 lần! Chạy nhanh quá nên vấp ngã rồi.');
        await this.visitHospital(p);
        return;
      }
      await this.advance(p, values[0] + values[1]);
      if (!isDouble || !(await this.goAgain(p))) return;
    }
  }

  /** Vừa đi xong một lần tung đôi: trả về true nếu được tung tiếp. */
  async goAgain(p) {
    if (this.over || p.out || p.sick || p.flying) return false;
    await this.ui.settle();
    await this.ui.say('Tung được đôi, mình đi thêm lượt nữa!');
    return true;
  }

  async advance(p, steps) {
    const path = pathFrom(p.position, steps);
    await this.ui.target(path.at(-1));
    const home = path.indexOf(0) + 1;
    if (home) {
      await this.ui.move(p, path.splice(0, home));
      p.position = 0;
      await this.passStart(p);
    }
    if (path.length) {
      await this.ui.move(p, path);
      p.position = path.at(-1);
    }
    await this.ui.target(null);
    await this.land(p);
  }

  /** Đi qua hoặc dừng ở ô bắt đầu: nhận tiền. Nâng cấp nhà thì phải quay lại đúng thành phố đó. */
  passStart(p) {
    p.lap++;
    for (const i of this.tilesOf(p)) this.deeds[i].ready = true;
    this.gain(p, RULES.passStart);
    return this.ui.say(`Qua Bắt Đầu Hành Trình, nhận ${RULES.passStart} tr!`);
  }

  /** Bay luôn theo chiều tiến lên, vòng quanh bàn cờ. `onStart` chạy một lần, ngay lúc bay qua ô bắt đầu. */
  async flyTo(p, to, onStart) {
    const path = pathFrom(p.position, (to - p.position + TILE_COUNT) % TILE_COUNT);
    let pending = path.includes(0);
    const reach = (i) => { if (i === 0 && pending) { pending = false; onStart(); } };
    await this.ui.fly(p, path, reach);
    reach(0); // phòng khi giao diện không báo từng ô
    p.position = to;
    this.ui.changed();
  }

  async build(p, i, level) {
    const cost = this.buildCost(i, level);
    Object.assign(this.deeds[i], { houses: level, ready: false });
    this.gain(p, -cost);
    this.ui.effect('build', i);
    await this.ui.say(`Xây ${LEVELS[level].toLowerCase()} ở ${TILES[i].name}!`);
  }

  /** Cho người chơi chọn một ô trên bàn cờ. Trả về null nếu không có ô nào hoặc bỏ qua. */
  async pick(p, reason, options, optional = false) {
    if (!options.length) return null;
    const tile = await this.ui.decide(p, 'pick', { reason, options, optional });
    if (options.includes(tile)) return tile;
    return optional ? null : options[0];
  }

  async land(p) {
    const i = p.position, tile = TILES[i];
    this.ui.changed();
    switch (tile.type) {
      case 'land':
      case 'station': return this.landOnDeed(p, i);
      case 'tax': {
        const amount = tile.amount ?? Math.round((this.netWorth(p) * tile.percent) / 100);
        await this.ui.say(`${tile.name}: trả ${amount} tr${tile.percent ? ` (${tile.percent}% tài sản)` : ''}.`);
        return this.pay(p, amount);
      }
      case 'park': return this.openFestival(p);
      case 'hospital': return this.fallSick(p);
      case 'airport':
        p.flying = true;
        this.ui.changed();
        return this.ui.say('Đến sân bay rồi! Lượt sau mình được bay.');
      case 'chance':
      case 'fortune': return this.drawCard(p, tile.type);
    }
  }

  async landOnDeed(p, i) {
    const deed = this.deeds[i], tile = TILES[i];
    if (!deed.owner) return this.buy(p, i);
    if (deed.owner.team === p.team) {
      const options = tile.group ? this.buildLevels(p, i) : [];
      const level = options.length ? await this.ui.decide(p, 'build', { tile: i, options }) : null;
      if (options.includes(level)) return this.build(p, i, level);
      const wait = tile.group && deed.houses < HOTEL && !this.unlocked(p, i, deed.houses + 1);
      return this.ui.say(`Ghé thăm ${tile.name} của ${deed.owner === p ? 'mình' : 'đồng đội'}.${wait ? ` Qua Bắt Đầu rồi quay lại thì xây được ${LEVELS[deed.houses + 1].toLowerCase()}!` : ''}`);
    }
    if (!(await this.payRent(p, i))) return;
    return this.offerTakeover(p, i);
  }

  async buy(p, i) {
    const tile = TILES[i], deed = this.deeds[i];
    const options = LEVELS.map((_, l) => l).filter((l) => (tile.group ? this.unlocked(p, i, l) : !l) && this.valueOf(i, l) <= p.cash);
    if (!options.length) return this.ui.say(`Chưa đủ tiền mua ${tile.name}.`);
    const level = await this.ui.decide(p, 'buy', { tile: i, options });
    if (!options.includes(level)) return this.ui.say(`Mình chưa mua ${tile.name}.`);
    Object.assign(deed, { owner: p, houses: level });
    this.gain(p, -this.valueOf(i));
    this.ui.effect(level ? 'build' : 'buy', i);
    await this.ui.say(`Mua ${tile.name}${level ? ` và xây ${LEVELS[level].toLowerCase()}` : ''} rồi!`);
    return this.claimed(p);
  }

  /** Trả về false nếu người chơi hết tiền. */
  async payRent(p, i) {
    const { owner } = this.deeds[i], { name } = TILES[i];
    let rent = this.rentOf(i);
    if (!rent) { await this.ui.say(`${name} đang mất điện, khỏi trả tiền thuê.`); return true; }
    const options = ['angel', 'discount'].filter((c) => p.cards[c]);
    const used = options.length ? await this.ui.decide(p, 'rent', { tile: i, amount: rent, options }) : null;
    if (options.includes(used)) {
      p.cards[used]--;
      this.ui.changed();
      if (used === 'angel') { this.ui.effect('gift'); await this.ui.say('Ông Bụt giúp mình, khỏi trả tiền thuê!'); return true; }
      rent = half(rent);
    }
    await this.ui.say(`Ghé ${name} của ${owner.name}, trả ${rent} tr.`);
    return this.pay(p, rent, owner);
  }

  async offerTakeover(p, i) {
    const deed = this.deeds[i], { owner } = deed, tile = TILES[i];
    if (!tile.group || deed.houses === HOTEL) return;
    const price = this.takeoverPrice(i);
    const costs = { yes: price, ...(p.cards.discount ? { discount: half(price) } : {}) };
    const options = Object.keys(costs).filter((k) => costs[k] <= p.cash);
    if (!options.length) return;
    const choice = await this.ui.decide(p, 'takeover', { tile: i, costs, options });
    if (!options.includes(choice)) return;
    if (choice === 'discount') p.cards.discount--;
    Object.assign(deed, { owner: p, ready: false });
    this.gain(p, -costs[choice]);
    this.gain(owner, costs[choice]);
    owner.near = this.winningTiles(owner);
    this.ui.effect('takeover', i);
    await this.ui.say(`Mua lại ${tile.name} từ ${owner.name}!`);
    return this.claimed(p);
  }

  // ---- các ô góc ----
  async openFestival(p) {
    this.gain(p, RULES.parkGift);
    await this.ui.say(`Dạo công viên, nhận ${RULES.parkGift} tr.`);
    const tile = await this.pick(p, 'festival', this.citiesOf(p));
    if (tile == null) return;
    this.festival = { tile, level: Math.min(this.festivalAt(tile) + 1, RULES.maxFestival) };
    this.ui.changed();
    this.ui.effect('festival', tile);
    return this.ui.say(`Mở lễ hội ở ${TILES[tile].name}, tiền thuê nhân ${this.festival.level}!`);
  }

  /** Đã đi qua bệnh viện thì lùi lại, chưa qua thì tiến lên. Không bao giờ qua ô bắt đầu nên không có tiền. */
  async visitHospital(p) {
    const steps = HOSPITAL - p.position;
    await this.ui.fly(p, steps < 0 ? pathBack(p.position, -steps) : pathFrom(p.position, steps), () => {});
    p.position = HOSPITAL;
    return this.fallSick(p);
  }

  async fallSick(p) {
    p.sick = RULES.hospitalTurns;
    this.ui.changed();
    this.ui.effect('sick');
    return this.ui.say('Ốm nhẹ thôi, mình nghỉ ở bệnh viện một chút.');
  }

  /** Đầu lượt trong bệnh viện. Trả về true nếu ra viện và được chơi lượt bình thường, 'double' nếu ra bằng số đôi (đã đi xong số ô đó). */
  async leaveHospital(p) {
    const fee = RULES.hospitalFee;
    const options = [...(p.cards.insurance ? ['insurance'] : []), ...(p.cash >= fee ? ['pay'] : []), 'roll'];
    const choice = await this.ui.decide(p, 'hospital', { fee, options, left: p.sick });
    if (choice === SKIP) {
      p.sick = Math.max(1, p.sick - 1);
      this.ui.changed();
      await this.ui.say(TIME_UP);
      return false;
    }
    if (options.includes(choice) && choice !== 'roll') {
      p.sick = 0;
      if (choice === 'pay') this.gain(p, -fee);
      else p.cards.insurance--;
      this.ui.changed();
      await this.ui.say(choice === 'pay' ? `Trả viện phí ${fee} tr, khỏe re!` : 'Có bảo hiểm y tế, ra viện miễn phí!');
      return true;
    }
    const [a, b] = rollDice(this.random);
    await this.ui.roll(p, [a, b]);
    if (a !== b && --p.sick) {
      this.ui.changed();
      await this.ui.say('Chưa ra số đôi, mình nghỉ thêm chút nữa.');
      return false;
    }
    if (a === b) await this.ui.say('Ra số đôi, khỏe rồi! Đi thôi!');
    else { // hết 3 lượt: trả viện phí, thiếu tiền thì bệnh viện giảm cho
      const due = Math.min(fee, p.cash);
      if (due) this.gain(p, -due);
      await this.ui.say(due ? `Khỏe hẳn rồi! Trả viện phí ${due} tr và đi tiếp.` : 'Khỏe hẳn rồi! Bệnh viện miễn phí cho mình.');
    }
    p.sick = 0;
    await this.advance(p, a + b);
    return a === b && 'double';
  }

  /** Lượt sau khi đến sân bay. Trả về true nếu đã bay (thay cho tung xúc xắc). */
  async fly(p) {
    if (p.cash < RULES.flightFee) { await this.ui.say('Không đủ tiền mua vé, mình đi bộ vậy.'); return false; }
    const to = await this.pick(p, 'airport', TILES.flatMap((t, i) => (t.type === 'airport' ? [] : [i])), true);
    if (to == null) { this.ui.changed(); return false; }
    this.gain(p, -RULES.flightFee);
    await this.flyTo(p, to, () => this.passStart(p));
    await this.land(p);
    return true;
  }

  // ---- thẻ ----
  async drawCard(p, deck) {
    if (!this.decks[deck].length) {
      const cards = [...CARDS[deck]];
      for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
      }
      this.decks[deck] = cards;
    }
    const { text, effect } = this.decks[deck].pop();
    await this.ui.card(p, deck, text, effect);
    if (effect.cash > 0) return this.gain(p, effect.cash);
    if (effect.cash < 0) return this.pay(p, -effect.cash);
    if (effect.each) {
      for (const other of this.alive) if (other !== p) await this.pay(other, effect.each, p);
      return;
    }
    if (effect.perHouse) {
      const houses = this.tilesOf(p).reduce((n, i) => n + this.deeds[i].houses, 0);
      return houses ? this.pay(p, houses * effect.perHouse) : this.ui.say('Chưa có nhà nào, không tốn tiền.');
    }
    if (effect.keep) {
      p.cards[effect.keep]++;
      this.ui.changed();
      this.ui.effect('gift');
      return this.ui.say(`Cất ${KEEPSAKES[effect.keep]} để dành.`);
    }
    if (effect.season) {
      this.season = effect.season;
      this.ui.changed();
      this.ui.effect('gift');
      return this.ui.say('Tiền thuê nhân đôi đến hết vòng sau!');
    }
    if (effect.destroy || effect.blackout) return this.strike(p, effect);
    if (effect.swap) return this.swap(p);
    if (effect.hospital) return this.visitHospital(p);
    if (effect.back) {
      const path = pathBack(p.position, effect.back);
      await this.ui.move(p, path);
      p.position = path.at(-1);
      return this.land(p);
    }
    const target = pathFrom(p.position, TILE_COUNT)
      .find((i) => (effect.nextStation ? TILES[i].type === 'station' : TILES[i].name === effect.goto));
    return this.advance(p, (target - p.position + TILE_COUNT) % TILE_COUNT || TILE_COUNT);
  }

  /** Gió thổi giảm 1 cấp nhà, hoặc mất điện. */
  async strike(p, { blackout }) {
    const tile = await this.pick(p, blackout ? 'blackout' : 'destroy', this.rivalCities(p).filter((i) => blackout || this.deeds[i].houses));
    if (tile == null) return this.ui.say('Chưa có thành phố nào để chọn.');
    const deed = this.deeds[tile], { name } = TILES[tile];
    if (blackout) deed.dark = blackout;
    else deed.houses--;
    this.ui.changed();
    this.ui.effect(blackout ? 'dim' : 'windy', tile);
    return this.ui.say(blackout ? `${name} mất điện đến hết vòng sau!` : `${name} còn ${LEVELS[deed.houses].toLowerCase()}.`);
  }

  async swap(p) {
    const mine = this.citiesOf(p), theirs = this.rivalCities(p);
    if (!mine.length || !theirs.length) return this.ui.say('Chưa có thành phố để đổi.');
    const give = await this.pick(p, 'swapGive', mine);
    const take = await this.pick(p, 'swapTake', theirs);
    const other = this.deeds[take].owner;
    Object.assign(this.deeds[give], { owner: other, ready: false });
    Object.assign(this.deeds[take], { owner: p, ready: false });
    this.ui.changed();
    this.ui.effect('swap', give);
    this.ui.effect('swap', take);
    await this.ui.say(`Đổi ${TILES[give].name} lấy ${TILES[take].name} của ${other.name}!`);
    await this.claimed(p);
    if (!this.victory) await this.claimed(other);
  }
}
