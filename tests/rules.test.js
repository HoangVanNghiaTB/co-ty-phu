import test from 'node:test';
import assert from 'node:assert/strict';
import { TILES, STATIONS, SIDES, groupTiles } from '../src/data/board.js';
import { CARDS } from '../src/data/cards.js';
import { drawFirst } from '../src/game/game.js';
import { SKIP } from '../src/game/timeline.js';
import { PACE, trackCoins } from '../src/game/pace.js';
import { table } from './helpers.js';

const at = (name) => TILES.findIndex((t) => t.name === name);
const [HUE, HOIAN, DANANG] = ['Huế', 'Hội An', 'Đà Nẵng'].map(at);
const give = (game, p, ...tiles) => tiles.forEach((i) => { game.deeds[i].owner = p; });
const dice = (...values) => () => (values.shift() - 1) / 6 + 0.01;

test('mua đất kèm nhà, trả tiền thuê, các hệ số nhân chồng nhau', async () => {
  const { game, players: [a, b] } = table({ answers: { buy: () => 1, takeover: () => 'no' } });
  a.position = HUE; await game.land(a);
  assert.deepEqual([game.deeds[HUE].owner, game.deeds[HUE].houses, a.cash], [a, 1, 2000 - 290 - 200]);
  const rent = TILES[HUE].rent[1];
  b.position = HUE; await game.land(b);
  assert.deepEqual([a.cash, b.cash], [1510 + rent, 2000 - rent]);
  give(game, a, HOIAN, DANANG);
  assert.equal(game.rentOf(HUE), rent * 2);
  game.festival = { tile: HUE, level: 3 };
  assert.equal(game.rentOf(HUE), rent * 6);
  game.season = 1;
  assert.equal(game.rentOf(HUE), rent * 12);
  game.deeds[HUE].dark = 2;
  assert.equal(game.rentOf(HUE), 0);
  game.nextRound(); game.nextRound();
  assert.equal(game.rentOf(HUE), rent * 6);
});

test('vòng đầu đến nhà ngói, từ vòng 2 mua thẳng nhà phố, khách sạn phải đi thêm một vòng', async () => {
  const { game, log, players: [a, b] } = table({ answers: { buy: (p, d) => d.options.at(-1), build: (p, d) => d.options.at(-1) } });
  a.cash = b.cash = 9000; a.position = HUE; b.position = HOIAN;
  const visit = async () => { await game.land(a); return game.deeds[HUE].houses; };
  assert.deepEqual([await visit(), await visit()], [2, 2]); // vẫn trong vòng đầu
  assert.match(log.at(-1), /nhà phố/);
  await game.passStart(a);
  a.position = DANANG; await game.land(a); // vòng 2: mua đất kèm nhà phố luôn
  await game.land(b); // người khác vẫn còn ở vòng đầu của mình
  assert.deepEqual([game.deeds[DANANG].houses, game.deeds[HOIAN].houses], [3, 2]);
  a.position = HUE;
  assert.deepEqual([await visit(), await visit()], [3, 3]);
  assert.match(log.at(-1), /khách sạn/);
  await game.passStart(a);
  assert.deepEqual([await visit(), game.buildLevels(a, HUE)], [4, []]);
  game.deeds[HUE].houses = 0; a.cash = 400;
  assert.deepEqual(game.buildLevels(a, HUE), [1, 2]);
});

test('thành phố vừa mua lại hoặc đổi được thì phải đi thêm một vòng mới lên khách sạn', async () => {
  const { game, players: [a, b] } = table({ answers: { takeover: () => 'yes', pick: (p, d) => d.options[0] } });
  give(game, a, HUE); give(game, b, HOIAN);
  await game.passStart(a); await game.passStart(b);
  await game.swap(a);
  assert.deepEqual([HUE, HOIAN].map((i) => game.deeds[i].ready), [false, false]);
  await game.passStart(a);
  b.position = HOIAN; await game.land(b);
  assert.deepEqual([game.deeds[HOIAN].owner, game.deeds[HOIAN].ready], [b, false]);
});

test('tiền thuê nhà ga theo số ga', () => {
  const { game, players: [a] } = table();
  STATIONS.forEach((s, k) => { give(game, a, s); assert.equal(game.rentOf(STATIONS[0]), [50, 100, 200, 400][k]); });
});

test('mua lại giá gấp đôi, không áp dụng cho khách sạn và nhà ga', async () => {
  let asked = 0;
  const { game, players: [a, b] } = table({ answers: { takeover: () => { asked++; return 'yes'; } } });
  give(game, a, HUE); game.deeds[HUE].houses = 1;
  const rent = game.rentOf(HUE);
  b.position = HUE; await game.land(b);
  assert.deepEqual([game.deeds[HUE].owner, game.deeds[HUE].houses], [b, 1]);
  assert.deepEqual([a.cash, b.cash], [2000 + rent + 980, 2000 - rent - 980]);
  game.deeds[HUE].houses = 4; a.cash = 9000;
  a.position = HUE; await game.land(a);
  give(game, b, STATIONS[0]); a.position = STATIONS[0]; await game.land(a);
  assert.equal(asked, 1);
});

test('Thẻ Ông Bụt miễn tiền thuê, Phiếu Giảm Giá giảm nửa', async () => {
  let use = 'angel';
  const { game, players: [a, b] } = table({ answers: { rent: () => use, takeover: (p, d) => (d.options.includes('discount') ? 'discount' : 'no') } });
  give(game, a, HUE); game.deeds[HUE].houses = 4;
  b.cards.angel = b.cards.discount = 1; b.position = HUE;
  await game.land(b);
  assert.deepEqual([b.cash, b.cards.angel], [2000, 0]);
  use = 'discount'; await game.land(b);
  assert.deepEqual([b.cash, b.cards.discount], [2000 - Math.ceil(TILES[HUE].rent[4] / 2), 0]);
  game.deeds[HUE].houses = 0; b.cards.discount = 1; b.cash = 1000; use = null;
  await game.land(b);
  assert.deepEqual([game.deeds[HUE].owner, b.cash], [b, 1000 - TILES[HUE].rent[0] - 290]);
});

test('bệnh viện: tối đa 3 lượt, trả phí, bảo hiểm hoặc số đôi', async () => {
  let choice = 'roll';
  const answers = { hospital: () => choice, buy: () => null, pick: () => null };
  const { game, players: [a] } = table({ answers });
  await game.visitHospital(a);
  assert.deepEqual([a.position, a.sick], [8, 3]);
  game.random = dice(1, 2, 1, 2, 1, 2);
  await game.takeTurn(a); await game.takeTurn(a);
  assert.deepEqual([a.position, a.sick, a.cash], [8, 1, 2000]);
  await game.takeTurn(a); // lượt thứ 3: trả phí và đi 3 ô vào ô thuế
  assert.deepEqual([a.position, a.sick, a.cash], [11, 0, 1930 - 193]);
  await game.visitHospital(a);
  game.random = dice(2, 2, 1, 2); await game.takeTurn(a); // số đôi: đi 4 ô rồi được tung tiếp, đi thêm 3 ô
  assert.deepEqual([a.position, a.sick, a.cash], [15, 0, 1737]);
  await game.visitHospital(a);
  game.random = dice(2, 2, 3, 3, 1, 1); await game.takeTurn(a); // lần ra viện cũng tính là một lần đôi: đủ 3 thì vào lại
  assert.deepEqual([a.position, a.sick], [8, 3]);
  a.cash = 1737;
  await game.visitHospital(a); choice = 'pay';
  game.random = dice(1, 3); await game.takeTurn(a);
  assert.deepEqual([a.position, a.sick, a.cash], [12, 0, 1667]);
  await game.visitHospital(a); choice = 'insurance'; a.cards.insurance = 1;
  game.random = dice(1, 3); await game.takeTurn(a);
  assert.deepEqual([a.position, a.cards.insurance, a.cash], [12, 0, 1667]);
});

test('vào viện: đã đi qua thì lùi lại, chưa qua thì tiến lên, không nhận tiền', async () => {
  const { game, players: [a] } = table();
  let path;
  game.ui.fly = async (p, tiles) => { path = tiles; };
  for (const [from, expected] of [
    [11, [10, 9, 8]], [5, [6, 7, 8]], [0, [1, 2, 3, 4, 5, 6, 7, 8]],
    [31, Array.from({ length: 23 }, (_, k) => 30 - k)],
  ]) {
    a.position = from; await game.visitHospital(a);
    assert.deepEqual([path, a.position, a.cash, a.sick], [expected, 8, 2000, 3]);
  }
});

test('mọi thẻ đưa đi tiến lên qua ô bắt đầu đều được 300 tr', async () => {
  for (const effect of [{ goto: 'Hạ Long' }, { goto: 'Bắt Đầu Hành Trình' }, { goto: 'Công Viên Thành Phố' }, { goto: 'Sân Bay' }, { nextStation: true }]) {
    const { game, players: [a] } = table({ answers: { buy: () => null, pick: () => null } });
    a.position = 30; game.decks.chance = [{ text: '', effect }];
    await game.drawCard(a, 'chance');
    const gift = effect.goto === 'Công Viên Thành Phố' ? 30 : 0;
    assert.deepEqual(a.cash, 2300 + gift, JSON.stringify(effect));
  }
});

test('sân bay: hết lượt, lượt sau bay hoặc tung như thường', async () => {
  let to = 0;
  const { game, players: [a] } = table({ answers: { pick: () => to, buy: () => null } });
  a.position = 20; game.random = dice(2, 2);
  await game.takeTurn(a);
  assert.deepEqual([a.position, a.flying, a.cash], [24, true, 2000]);
  await game.takeTurn(a);
  assert.deepEqual([a.position, a.flying, a.cash], [0, false, 2150]);
  const seen = [];
  game.ui.fly = async (p, path) => { seen.push(path); };
  a.position = 24; a.flying = true; to = 16; // bay tới công viên: tiến lên, qua ô bắt đầu
  await game.takeTurn(a);
  assert.deepEqual(seen[0], Array.from({ length: 24 }, (_, k) => (25 + k) % 32));
  assert.deepEqual([a.position, a.cash], [16, 2150 - 150 + 300 + 30]);
  // giao diện báo từng ô: tiền vào ngay lúc qua ô bắt đầu, và chỉ một lần
  const cash = [];
  game.ui.fly = async (p, path, reach) => { seen.push(path); for (const i of path) { reach(i); if (i === 31 || i === 0) cash.push(p.cash); } };
  a.position = 24; a.flying = true; a.cash = 1600;
  await game.takeTurn(a);
  assert.deepEqual([...cash, a.cash], [1450, 1750, 1780]);
  seen.length = 1;
  a.cash = 1600; a.sick = 0;
  a.position = 24; a.flying = true; to = null; game.random = dice(1, 2);
  await game.takeTurn(a);
  assert.deepEqual([a.position, a.cash], [27, 1600]);
});

test('công viên: mở lễ hội, mở lại chỗ cũ thì hệ số tăng tới 5', async () => {
  let to = HUE;
  const { game, players: [a] } = table({ answers: { pick: () => to } });
  give(game, a, HUE, HOIAN); a.position = 16;
  const levels = [];
  for (let k = 0; k < 5; k++) { await game.land(a); levels.push(game.festival.level); }
  assert.deepEqual(levels, [2, 3, 4, 5, 5]);
  to = HOIAN; await game.land(a);
  assert.deepEqual(game.festival, { tile: HOIAN, level: 2 });
});

test('qua ô bắt đầu chỉ nhận 300 tr, về đúng thành phố của mình mới được nâng cấp', async () => {
  const { game, players: [a] } = table({ answers: { build: (p, d) => d.options[0] } });
  give(game, a, HUE); game.deeds[HUE].houses = 3;
  a.position = 31; await game.advance(a, 9);
  assert.deepEqual([a.position, a.cash, game.deeds[HUE].houses], [8, 2300, 3]);
  a.sick = 0; await game.advance(a, HUE - 8);
  assert.deepEqual([a.cash, game.deeds[HUE].houses], [2100, 4]);
});

test('viền ô đích sáng lên trước khi đi và tắt khi tới nơi', async () => {
  const { game, players: [a] } = table({ answers: { buy: () => null } });
  const seen = [];
  game.ui.target = async (tile) => { seen.push([tile, a.position]); };
  a.position = 30; game.random = dice(1, 2);
  await game.takeTurn(a);
  assert.deepEqual(seen, [[1, 30], [null, 1]]);
});

test('thuế 10% tổng tài sản', async () => {
  const { game, players: [a] } = table();
  give(game, a, HUE); game.deeds[HUE].houses = 2;
  a.position = at('Đóng Thuế'); await game.land(a);
  assert.equal(a.cash, 2000 - (2000 + 290 + 400) / 10);
});

test('tung đôi được đi thêm, 3 lần đôi thì vào bệnh viện', async () => {
  const answers = { buy: () => null, pick: () => null };
  const one = table({ answers });
  one.game.random = dice(2, 2, 1, 2); // ô 4, rồi ô 7
  await one.game.takeTurn(one.players[0]);
  assert.equal(one.players[0].position, 7);
  const two = table({ answers });
  two.game.random = dice(2, 2, 6, 6, 1, 1); // ô 4, ô 16, rồi vào viện
  await two.game.takeTurn(two.players[0]);
  assert.deepEqual([two.players[0].position, two.players[0].sick], [8, 3]);
});

test('thiếu tiền thì bán đất đúng giá gốc, không đủ thì nghỉ chơi và đất về ngân hàng', async () => {
  const { game, players: [a, b] } = table();
  give(game, a, HUE, HOIAN); game.deeds[HUE].houses = 1; a.cash = 10;
  assert.equal(await game.pay(a, 100, b), true); // bán Hội An là đủ
  assert.deepEqual([a.cash, b.cash, game.deeds[HOIAN].owner, game.deeds[HUE].owner], [210, 2100, null, a]);
  assert.equal(await game.pay(a, 800, b), false);
  assert.deepEqual([a.out, a.cash, b.cash, game.deeds[HUE].owner, game.over], [true, 0, 2100 + 210 + 490, null, true]);
});

test('ba cách thắng ngay', async () => {
  const cases = [STATIONS, SIDES[0], ['nau', 'cam', 'xanhDam'].flatMap(groupTiles)];
  for (const tiles of cases) {
    const { game, log, players: [a, b] } = table({ answers: { buy: () => 0 } });
    const last = tiles.at(-1);
    give(game, a, ...tiles.slice(0, -2));
    a.position = tiles.at(-2); await game.land(a);
    assert.equal(game.victory, null);
    assert.ok(log.at(-1).includes(TILES[last].name), log.at(-1));
    a.position = last; await game.land(a);
    assert.equal(game.victory.player, a);
    b.cash = 99999;
    assert.equal(game.ranking()[0], a);
  }
});

test('2 đấu 2: không trả tiền thuê cho đồng đội, xây giúp được, thắng cả đội', async () => {
  const { game, players: [a, b, c, d] } = table({ n: 4, teams: true, answers: { build: () => 2 } });
  give(game, c, HUE); a.position = HUE; await game.land(a);
  assert.deepEqual([a.cash, c.cash, game.deeds[HUE].owner, game.deeds[HUE].houses], [1600, 2000, c, 2]);
  await game.goBroke(b, null);
  assert.equal(game.over, false);
  await game.goBroke(d, null);
  assert.equal(game.over, true);
  assert.deepEqual(game.ranking().slice(0, 2).map((p) => p.team), [0, 0]);
});

test('thẻ gió thổi, mất điện, đổi thành phố', async () => {
  const { game, players: [a, b] } = table({ answers: { pick: (p, d) => d.options[0] } });
  give(game, a, HOIAN); give(game, b, HUE); game.deeds[HUE].houses = 4;
  const draw = (effect) => { game.decks.chance = [{ text: '', effect }]; return game.drawCard(a, 'chance'); };
  await draw({ destroy: true });
  assert.equal(game.deeds[HUE].houses, 3);
  await draw({ blackout: 2 });
  assert.equal(game.rentOf(HUE), 0);
  await draw({ swap: true });
  assert.deepEqual([game.deeds[HUE].owner, game.deeds[HOIAN].owner], [a, b]);
});

test('mọi thẻ đều chạy được và ô đích có thật', async () => {
  for (const deck of ['chance', 'fortune'])
    for (const card of CARDS[deck]) {
      if (card.effect.goto) assert.ok(at(card.effect.goto) >= 0, card.effect.goto);
      const { game, players: [a, b] } = table();
      a.position = 6; game.decks[deck] = [card];
      await game.drawCard(a, deck);
      assert.ok(a.cash >= 0 && b.cash >= 0);
      if (card.effect.cash) assert.equal(a.cash, 2000 + card.effect.cash);
      if (card.effect.each) assert.deepEqual([a.cash, b.cash], [2000 + card.effect.each, 2000 - card.effect.each]);
    }
});

test('tiền đi tới nơi rồi mới sang lượt người khác', async () => {
  const { game, players: [a, b] } = table({ maxRounds: 1, answers: { buy: () => null, pick: () => null } });
  const seen = [], { ui } = game;
  ui.turn = (p) => seen.push(p === a ? 'lượt a' : 'lượt b');
  ui.money = () => seen.push('tiền');
  ui.settle = async () => { await null; seen.push('tới nơi'); };
  a.position = 8; b.position = 0; // a: 8 + 3 là ô thuế; b: 0 + 5 là ô Cơ Hội
  game.decks.chance = [{ text: '', effect: { keep: 'angel' } }];
  game.random = dice(1, 2, 2, 3);
  await game.run();
  assert.deepEqual(seen, ['lượt a', 'tiền', 'tới nơi', 'lượt b', 'tới nơi']);
});

test('cọc xu: người nhận chờ người trả, settle chờ cọc cuối cùng', async () => {
  const slept = [];
  const coins = trackCoins(async (ms) => { slept.push(ms); });
  const [a, b] = [{}, {}];
  assert.deepEqual([coins.move(a, -50), coins.move(b, 50), coins.move(b, 0)], [0, PACE.follow, 0]);
  await coins.settle();
  assert.deepEqual(slept, [PACE.coins + 150, PACE.follow + PACE.coins + 150]);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(coins.move(b, 300), 0); // tiền của ngân hàng thì trượt ra ngay
});

test('người đi đầu được bốc thăm: đi từ người đó, đủ một vòng mới tính vòng mới', async () => {
  const { game, players } = table({ n: 3, first: 2, maxRounds: 2, answers: { turn: () => SKIP } });
  const seen = [];
  game.ui.first = async (p) => { seen.push(`đầu ${p.name}`); };
  game.ui.turn = (p) => seen.push(`${game.round} ${p.name}`);
  await game.run();
  assert.deepEqual(seen, ['đầu P2', '1 P2', '1 P0', '1 P1', '2 P2', '2 P0', '2 P1']);
  const count = [0, 0, 0];
  for (let i = 0; i < 3000; i++) count[drawFirst(players)]++;
  assert.ok(count.every((n) => n > 800), `${count}`);
});
