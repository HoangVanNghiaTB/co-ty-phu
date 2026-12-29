// Máy chơi: vài quy tắc đơn giản, dễ đoán, vừa sức trẻ em.
import { TILES, HOTEL, groupTiles } from '../data/board.js';
import { RULES } from './game.js';

const RESERVE = 200;
const best = (list, score) => list.reduce((a, b) => (score(b) > score(a) ? b : a));

const rivalWins = (game, p, i) => game.alive.some((o) => o.team !== p.team && game.winReason(o, i));
const completes = (game, p, i) => !!TILES[i].group && groupTiles(TILES[i].group).every((t) => t === i || game.deeds[t].owner === p);

/** Độ hấp dẫn của ô `i` với `p`: thắng ngay > chặn đối thủ > đủ bộ màu > cùng màu. */
function appeal(game, p, i) {
  if (game.winReason(p, i)) return 100;
  if (rivalWins(game, p, i)) return 10;
  if (completes(game, p, i)) return 3;
  const { group } = TILES[i];
  return group && groupTiles(group).some((t) => game.deeds[t].owner === p) ? 1.5 : 1;
}
const richest = (game, tiles) => best(tiles, (i) => game.rentOf(i));

const PICKS = {
  festival: (game, p, options) => richest(game, options),
  destroy: (game, p, options) => richest(game, options),
  blackout: (game, p, options) => richest(game, options),
  swapGive: (game, p, options) => best(options, (i) => -game.valueOf(i) * appeal(game, p, i)),
  swapTake: (game, p, options) => best(options, (i) => game.valueOf(i) * appeal(game, p, i)),
  airport(game, p, options) {
    const cash = p.cash - RULES.flightFee;
    const targets = options.filter((i) => {
      const d = game.deeds[i];
      if (d?.owner === p) return game.buildLevels(p, i).some((l) => cash - game.buildCost(i, l) >= RESERVE);
      if (!d || d.owner?.team === p.team) return false;
      if (!d.owner) return cash - TILES[i].price >= RESERVE;
      return appeal(game, p, i) >= 3 && TILES[i].group && d.houses < HOTEL && cash >= game.rentOf(i) + game.takeoverPrice(i);
    });
    return targets.length ? best(targets, (i) => appeal(game, p, i) * 1000 + TILES[i].price) : null;
  },
};

const DECISIONS = {
  turn: () => null,
  buy(game, p, { tile, options }) {
    const spare = appeal(game, p, tile) >= 3 ? 0 : RESERVE;
    return options.filter((l) => p.cash - game.valueOf(tile, l) >= (l ? RESERVE * 1.5 : spare)).at(-1) ?? null;
  },
  build: (game, p, { tile, options }) => options.filter((l) => p.cash - game.buildCost(tile, l) >= RESERVE).at(-1) ?? null,
  rent(game, p, { amount, options }) {
    if (amount < 80) return null;
    return options.includes('angel') && (amount >= 200 || amount > p.cash) ? 'angel' : options.includes('discount') ? 'discount' : null;
  },
  takeover(game, p, { tile, costs, options }) {
    const choice = options.includes('discount') ? 'discount' : 'yes';
    const left = p.cash - costs[choice], value = appeal(game, p, tile);
    const need = value >= 10 ? 0 : value >= 3 ? RESERVE : RESERVE * 5;
    return left >= need ? choice : 'no';
  },
  hospital(game, p, { options }) {
    if (options.includes('insurance')) return 'insurance';
    // còn đất trống để mua thì ra sớm, không thì nằm nghỉ cho an toàn
    const free = game.deeds.filter((d) => d && !d.owner).length;
    return options.includes('pay') && free > 5 && p.cash > 400 ? 'pay' : 'roll';
  },
  pick: (game, p, { reason, options }) => PICKS[reason](game, p, options),
  raise: () => null, // để luật chơi tự chọn ô bán hợp lý nhất
};

export const decideAI = (game, p, type, data) => DECISIONS[type](game, p, data);
