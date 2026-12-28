import test from 'node:test';
import assert from 'node:assert/strict';
import { TILES, STATIONS, SIDES, groupTiles } from '../src/data/board.js';
import { CARDS } from '../src/data/cards.js';
import { table } from './helpers.js';

const at = (name) => TILES.findIndex((t) => t.name === name);
const [HUE, HOIAN, DANANG] = ['Huế', 'Hội An', 'Đà Nẵng'].map(at);
const give = (game, p, ...tiles) => tiles.forEach((i) => { game.deeds[i].owner = p; });
const dice = (...values) => () => (values.shift() - 1) / 6 + 0.01;

test('mua đất kèm nhà, trả tiền thuê, các hệ số nhân chồng nhau', async () => {
  const { game, players: [a, b] } = table({ answers: { buy: () => 1, takeover: () => 'no' } });
  a.position = HUE; await game.land(a);
  assert.deepEqual([game.deeds[HUE].owner, game.deeds[HUE].houses, a.cash], [a, 1, 1500 - 220 - 150]);
  const rent = TILES[HUE].rent[1];
  b.position = HUE; await game.land(b);
  assert.deepEqual([a.cash, b.cash], [1130 + rent, 1500 - rent]);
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

test('khách sạn: cần nhà phố và từ vòng 2', () => {
  const { game, players: [a] } = table();
  give(game, a, HUE);
  assert.deepEqual(game.buildLevels(a, HUE), [1, 2, 3]);
  game.deeds[HUE].houses = 3;
  assert.deepEqual(game.buildLevels(a, HUE), []);
  a.lap = 2;
  assert.deepEqual(game.buildLevels(a, HUE), [4]);
  a.cash = 100;
  assert.deepEqual(game.buildLevels(a, HUE), []);
});

test('tiền thuê nhà ga theo số ga', () => {
  const { game, players: [a] } = table();
  STATIONS.forEach((s, k) => { give(game, a, s); assert.equal(game.rentOf(STATIONS[0]), [25, 50, 100, 200][k]); });
});

test('mua lại giá gấp đôi, không áp dụng cho khách sạn và nhà ga', async () => {
  let asked = 0;
  const { game, players: [a, b] } = table({ answers: { takeover: () => { asked++; return 'yes'; } } });
  give(game, a, HUE); game.deeds[HUE].houses = 1;
  const rent = game.rentOf(HUE);
  b.position = HUE; await game.land(b);
  assert.deepEqual([game.deeds[HUE].owner, game.deeds[HUE].houses], [b, 1]);
  assert.deepEqual([a.cash, b.cash], [1500 + rent + 740, 1500 - rent - 740]);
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
  assert.deepEqual([b.cash, b.cards.angel], [1500, 0]);
  use = 'discount'; await game.land(b);
  assert.deepEqual([b.cash, b.cards.discount], [1500 - TILES[HUE].rent[4] / 2, 0]);
  game.deeds[HUE].houses = 0; b.cards.discount = 1; b.cash = 1000; use = null;
  await game.land(b);
  assert.deepEqual([game.deeds[HUE].owner, b.cash], [b, 1000 - TILES[HUE].rent[0] - 220]);
});

test('bệnh viện: tối đa 3 lượt, trả phí, bảo hiểm hoặc số đôi', async () => {
  let choice = 'roll';
  const answers = { hospital: () => choice, buy: () => null, pick: () => null };
  const { game, players: [a] } = table({ answers });
  await game.visitHospital(a);
  assert.deepEqual([a.position, a.sick], [8, 3]);
  game.random = dice(1, 2, 1, 2, 1, 2);
  await game.takeTurn(a); await game.takeTurn(a);
  assert.deepEqual([a.position, a.sick, a.cash], [8, 1, 1500]);
  await game.takeTurn(a); // lượt thứ 3: trả phí và đi 3 ô vào ô thuế
  assert.deepEqual([a.position, a.sick, a.cash], [11, 0, 1450 - 145]);
  await game.visitHospital(a);
  game.random = dice(2, 2); await game.takeTurn(a); // số đôi: đi 4 ô, không được thêm lượt
  assert.deepEqual([a.position, a.sick, a.cash], [12, 0, 1305]);
  await game.visitHospital(a); choice = 'pay';
  game.random = dice(1, 3); await game.takeTurn(a);
  assert.deepEqual([a.position, a.sick, a.cash], [12, 0, 1255]);
  await game.visitHospital(a); choice = 'insurance'; a.cards.insurance = 1;
  game.random = dice(1, 3); await game.takeTurn(a);
  assert.deepEqual([a.position, a.cards.insurance, a.cash], [12, 0, 1255]);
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
    assert.deepEqual([path, a.position, a.cash, a.lap, a.sick], [expected, 8, 1500, 1, 3]);
  }
});

test('mọi thẻ đưa đi tiến lên qua ô bắt đầu đều được 200 tr', async () => {
  for (const effect of [{ goto: 'Hạ Long' }, { goto: 'Bắt Đầu Hành Trình' }, { goto: 'Công Viên Thành Phố' }, { goto: 'Sân Bay' }, { nextStation: true }]) {
    const { game, players: [a] } = table({ answers: { buy: () => null, pick: () => null } });
    a.position = 30; game.decks.chance = [{ text: '', effect }];
    await game.drawCard(a, 'chance');
    const gift = effect.goto === 'Công Viên Thành Phố' ? 20 : 0;
    assert.deepEqual([a.cash, a.lap], [1700 + gift, 2], JSON.stringify(effect));
  }
});

test('sân bay: hết lượt, lượt sau bay hoặc tung như thường', async () => {
  let to = 0;
  const { game, players: [a] } = table({ answers: { pick: () => to, buy: () => null } });
  a.position = 20; game.random = dice(2, 2);
  await game.takeTurn(a);
  assert.deepEqual([a.position, a.flying, a.cash], [24, true, 1500]);
  await game.takeTurn(a);
  assert.deepEqual([a.position, a.flying, a.cash], [0, false, 1600]);
  const seen = [];
  game.ui.fly = async (p, path) => { seen.push(path); };
  a.position = 24; a.flying = true; to = 16; // bay tới công viên: tiến lên, qua ô bắt đầu
  await game.takeTurn(a);
  assert.deepEqual(seen[0], Array.from({ length: 24 }, (_, k) => (25 + k) % 32));
  assert.deepEqual([a.position, a.cash], [16, 1600 - 100 + 200 + 20]);
  // giao diện báo từng ô: tiền vào ngay lúc qua ô bắt đầu, và chỉ một lần
  const cash = [];
  game.ui.fly = async (p, path, reach) => { seen.push(path); for (const i of path) { reach(i); if (i === 31 || i === 0) cash.push(p.cash); } };
  a.position = 24; a.flying = true; a.cash = 1600;
  await game.takeTurn(a);
  assert.deepEqual([...cash, a.cash], [1500, 1700, 1720]);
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

test('qua ô bắt đầu chỉ nhận 200 tr, về đúng thành phố của mình mới được nâng cấp', async () => {
  const { game, players: [a] } = table({ answers: { build: (p, d) => d.options[0] } });
  give(game, a, HUE); game.deeds[HUE].houses = 3;
  a.position = 31; await game.advance(a, 9);
  assert.deepEqual([a.position, a.cash, a.lap, game.deeds[HUE].houses], [8, 1700, 2, 3]);
  a.sick = 0; await game.advance(a, HUE - 8);
  assert.deepEqual([a.cash, game.deeds[HUE].houses], [1550, 4]);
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
  assert.equal(a.cash, 1500 - (1500 + 220 + 300) / 10);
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

test('thiếu tiền thì bán đất nửa giá, không đủ thì nghỉ chơi và đất về ngân hàng', async () => {
  const { game, players: [a, b] } = table();
  give(game, a, HUE, HOIAN); game.deeds[HUE].houses = 1; a.cash = 10;
  assert.equal(await game.pay(a, 100, b), true); // bán Hội An là đủ
  assert.deepEqual([a.cash, b.cash, game.deeds[HOIAN].owner, game.deeds[HUE].owner], [20, 1600, null, a]);
  assert.equal(await game.pay(a, 500, b), false);
  assert.deepEqual([a.out, a.cash, b.cash, game.deeds[HUE].owner, game.over], [true, 0, 1600 + 20 + 185, null, true]);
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
  assert.deepEqual([a.cash, c.cash, game.deeds[HUE].owner, game.deeds[HUE].houses], [1200, 1500, c, 2]);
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
      if (card.effect.cash) assert.equal(a.cash, 1500 + card.effect.cash);
      if (card.effect.each) assert.deepEqual([a.cash, b.cash], [1500 + card.effect.each, 1500 - card.effect.each]);
    }
});
