import { TILES, GROUPS, DESCRIPTIONS, LEVELS, HOTEL, SIDES, STATIONS, STATION_RENT, groupTiles } from '../data/board.js';
import { KEEPSAKES } from '../data/cards.js';
import { SEATS, CHARACTERS, isCharacter, swapCharacter } from '../data/players.js';
import { drawArt, C } from '../scene/art.js';
import { DECKS, drawBack } from '../scene/decks.js';
import { castRow, drawCast, drawSeat, seatFace, setPortrait } from './cast.js';
import { paintFull, canShowFull } from '../fullscreen.js';

const $ = (id) => document.getElementById(id);
const tr = (n) => `${n.toLocaleString('vi-VN')} tr`;
const tint = (tile) => GROUPS[tile.group]?.color ?? '#5E564B';
const TEAMS = ['Đội 1', 'Đội 2'];

export const picture = (art, color = '', cls = '') => `<canvas class="${cls}" width="288" height="288" data-art="${art}" data-color="${color}"></canvas>`;
function paint(root) {
  for (const c of root.querySelectorAll('canvas[data-art]')) drawArt(c.getContext('2d'), c.dataset.art, 10, 10, c.width - 20, c.dataset.color || undefined);
}

// ---- hộp thoại dùng chung ----
let closeOpen = null;
let flight = []; // lá bài đang bay ra giữa màn hình

/**
 * Mở hộp thoại, trả về giá trị của nút được bấm.
 * Nút trong thân có `data-value` cũng đóng hộp thoại và trả về giá trị đó.
 */
export function dialog({ title, who, extra = '', band, body, buttons, wide, look, dismiss, onOpen }) {
  closeOpen?.();
  flight.forEach((a) => a.cancel());
  const el = $('dialog');
  el.className = look ?? (wide ? 'wide' : '');
  el.style.setProperty('--band', band ?? C.red);
  el.innerHTML = `<header><h2 id="dialog-title">${title}</h2>${who ? `<span class="who">${who}</span>` : ''}${extra}<span class="clock" hidden></span><button class="full" hidden></button><button class="pause" aria-label="Tạm dừng" hidden></button></header>
    <div class="body">${body}</div>
    <footer>${buttons.map(([value, text, primary, off]) => `<button data-value="${value}" class="${primary ? 'primary' : ''}" ${off ? 'disabled' : ''}>${text}</button>`).join('')}</footer>`;
  paint(el);
  paintFull();
  $('overlay').hidden = false;
  return new Promise((resolve) => {
    const finish = (value) => {
      closeOpen = null;
      $('overlay').hidden = true;
      $('overlay').onclick = null;
      resolve(value);
    };
    // thẻ xem thông tin có thể bị hộp thoại khác thay thế bất cứ lúc nào
    closeOpen = dismiss ? () => finish(null) : null;
    $('overlay').onclick = (e) => {
      const button = e.target.closest('[data-value]');
      if (button && !button.disabled) finish(button.dataset.value);
      else if (dismiss && e.target === $('overlay')) finish(null);
    };
    onOpen?.(el);
    el.querySelector('footer .primary')?.focus({ preventScroll: true });
  });
}
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeOpen?.(); });

let stopWaiting = null; // đang chờ bấm tung xúc xắc
/** Dẹp mọi câu hỏi đang mở mà không trả lời, khi hết giờ hoặc khi ván được đặt lại. */
export function abandon() {
  closeOpen = null;
  $('overlay').hidden = true;
  $('overlay').onclick = null;
  $('pickbar').hidden = true;
  stopWaiting?.();
}

/** Bảng tạm dừng, nằm trên mọi thứ. Trả về giá trị nút được bấm; gọi lại hoặc `closePause` thì bảng cũ bị bỏ. */
export function openPause({ title, text, buttons }) {
  const el = $('pause');
  el.querySelector('h2').textContent = title;
  el.querySelector('p').textContent = text;
  el.querySelector('footer').innerHTML = buttons.map(([value, label, primary]) => `<button data-value="${value}" class="${primary ? 'primary' : ''}">${label}</button>`).join('');
  el.hidden = false;
  el.querySelector('footer button')?.focus({ preventScroll: true });
  return new Promise((resolve) => {
    el.onclick = (e) => { const b = e.target.closest('[data-value]'); if (b) { closePause(); resolve(b.dataset.value); } };
  });
}
export function closePause() { $('pause').hidden = true; $('pause').onclick = null; }

/** Số giây còn lại trên đầu hộp thoại (null là không đếm) và nút tạm dừng; `on` là có đang trong ván không. */
export function showClock(on, seconds) {
  for (const b of document.querySelectorAll('.pause')) b.hidden = !on;
  // chưa vào ván thì hộp thoại che mất nút ngoài, nên có thêm một nút ngay trên đầu hộp
  for (const b of document.querySelectorAll('#dialog .full')) b.hidden = on || !canShowFull;
  for (const b of document.querySelectorAll('.clock')) {
    b.hidden = !on || seconds == null;
    b.textContent = seconds ?? '';
    b.classList.toggle('hurry', seconds != null && seconds <= 10);
  }
}
export function showNet(text) { $('net').hidden = !text; $('net').textContent = text ?? ''; }

function deedBody(index, game) {
  const tile = TILES[index], deed = game?.deeds[index];
  const row = (k, v, now) => `<div class="${now ? 'now' : ''}"><span>${k}</span><b>${v}</b></div>`;
  let rows = '';
  if (tile.price) {
    const owner = deed?.owner;
    rows += row('Giá mua', tr(tile.price));
    if (owner) rows += row('Chủ đất', owner.name) + row('Tiền thuê lúc này', deed.dark ? 'Đang mất điện' : tr(game.rentOf(index)));
    if (tile.type === 'land') {
      rows += tile.rent.map((r, i) => row(`Thuê: ${LEVELS[i].toLowerCase()}`, tr(r), owner && deed.houses === i)).join('');
      rows += row('Giá xây mỗi cấp', tr(GROUPS[tile.group].house));
    } else rows += STATION_RENT.slice(0, 3).map((r, i) => row(`Thuê khi có ${i + 1} ga`, tr(r))).join('') + row('Có đủ 4 ga', 'Thắng ngay!');
  } else {
    if (tile.amount) rows += row('Phải trả', tr(tile.amount));
    rows += `<p>${tile.note ?? DESCRIPTIONS[tile.type]}</p>`;
  }
  return tile.art ? `<div class="deed">${picture(tile.art)}<div class="rows">${rows}</div></div>` : `<div class="rows center">${rows}</div>`;
}

export function showTile(index, game) {
  if ($('overlay').hidden === false && !closeOpen) return; // đang có lựa chọn cần trả lời
  const tile = TILES[index];
  dialog({ title: tile.name, who: tile.group ? `Nhóm ${GROUPS[tile.group].name}` : '', band: tint(tile), body: deedBody(index, game), buttons: [['', 'Đóng']], dismiss: true });
}

// ---- bắt đầu và kết thúc ----
/** Chọn ghế, nhân vật và luật cho ván trên máy này. Trả về null nếu muốn chơi online. */
export async function setup() {
  const kinds = ['human', 'ai', 'ai', 'ai'], cast = lastCast();
  const NAMES = { human: 'Người', ai: 'Máy', none: 'Nghỉ' };
  let rounds = 30, teams = false, seat = 0;
  const choice = await dialog({
    title: 'Cờ Tỷ Phú Việt Nam', wide: true,
    body: `<div class="setup">${SEATS.map((s, i) => `<div class="card" style="--c:${s.color}"><button data-seat="${i}">${seatFace}</button><button data-cycle="${i}"><span></span>${TURN_ICON}</button></div>`).join('')}</div>
      <p class="note"></p>${castRow()}
      <div class="chips lengths">${lengthChips()}</div>`,
    buttons: [['go', 'Vào chơi', true], ['online', 'Chơi online với bạn']],
    onOpen(el) {
      const refresh = () => {
        el.querySelectorAll('.card').forEach((card, i) => {
          card.dataset.kind = kinds[i]; card.dataset.on = i === seat;
          drawSeat(card, i, cast[i]);
          card.querySelector('span').textContent = NAMES[kinds[i]] + (teams ? ` · ${TEAMS[i % 2]}` : '');
          card.querySelector('[data-cycle]').setAttribute('aria-label', `${NAMES[kinds[i]]}. Bấm để đổi giữa Người, Máy và Nghỉ`);
        });
        const c = CHARACTERS.find((o) => o.id === cast[seat]);
        el.querySelector('.note').innerHTML = `Nhân vật của ghế <mark style="--c:${SEATS[seat].color}">${SEATS[seat].name}</mark> <q>${c.line}</q>`;
        drawCast(el, { cast, seat, busy: (i) => kinds[i] !== 'none' });
        markChips(el, rounds, teams);
        el.querySelector('footer button').disabled = kinds.filter((k) => k !== 'none').length < 2;
      };
      el.querySelector('.body').onclick = (e) => {
        const at = (name) => e.target.closest(`[data-${name}]`)?.dataset[name];
        if (at('teams') != null) teams = !!at('teams');
        if (at('rounds') != null) rounds = +at('rounds');
        if (at('seat') != null) seat = +at('seat');
        if (at('cycle') != null) { seat = +at('cycle'); kinds[seat] = { human: 'ai', ai: teams ? 'human' : 'none', none: 'human' }[kinds[seat]]; }
        if (at('char') != null) swapCharacter(cast, seat, at('char'));
        if (teams) kinds.forEach((k, i) => { if (k === 'none') kinds[i] = 'ai'; });
        refresh();
      };
      refresh();
    },
  });
  try { localStorage.setItem(CAST_KEY, JSON.stringify(cast)); } catch { /* bộ nhớ bị chặn */ }
  return choice === 'online' ? null : { kinds, cast, maxRounds: rounds, teams };
}
const CAST_KEY = 'co-ty-phu:nhan-vat';
/** Bốn nhân vật đã chọn ở lần trước trên máy này. */
export function lastCast() {
  try {
    const cast = JSON.parse(localStorage.getItem(CAST_KEY));
    if (Array.isArray(cast) && cast.length === SEATS.length && cast.every(isCharacter) && new Set(cast).size === cast.length) return cast;
  } catch { /* chưa lưu hoặc bộ nhớ bị chặn */ }
  return CHARACTERS.slice(0, SEATS.length).map((c) => c.id);
}
const TURN_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h13l-4-4M19 15H6l4 4"/></svg>';
const teamChips = [['', 'Mỗi người một phe'], ['1', '2 đấu 2']];
export const lengthChips = () => [[20, '20 vòng'], [30, '30 vòng'], [0, 'Đến khi có người thắng']].map(([r, t]) => `<button data-rounds="${r}">${t}</button>`).join('') + '<hr>' + teamChips.map(([v, t]) => `<button data-teams="${v}">${t}</button>`).join('');
export function markChips(el, rounds, teams) {
  el.querySelectorAll('[data-rounds]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.rounds === rounds));
  el.querySelectorAll('[data-teams]').forEach((b) => b.setAttribute('aria-pressed', !!b.dataset.teams === teams));
}

/** Hỏi chơi tiếp ván đã lưu. Trả về true nếu chơi tiếp. */
export async function askResume(game) {
  return (await dialog({
    title: 'Chơi tiếp ván trước?', band: C.green,
    body: `<p class="center">${game.maxRounds ? `Vòng ${game.round}/${game.maxRounds}` : `Vòng ${game.round}`}, tới lượt <b>${game.players[game.turn].name}</b></p><br>
      <ol class="rank">${game.players.map((p) => `<li><b></b>${picture(p.id, p.color)}<b>${p.name}${game.teams ? ` · ${TEAMS[p.team]}` : ''}</b><span>${p.out ? 'Nghỉ chơi' : tr(p.cash)}</span></li>`).join('')}</ol>`,
    buttons: [['resume', 'Chơi tiếp', true], ['new', 'Ván mới']],
  })) === 'resume';
}

export function showRanking(ranking, game, next = 'Chơi ván mới') {
  const [first] = ranking;
  const reason = game.victory?.reason ?? (game.over ? 'Người cuối cùng còn tiền!' : 'Nhiều tài sản nhất khi hết vòng!');
  return dialog({
    title: `${game.teams ? TEAMS[first.team] : first.name} chiến thắng!`, band: first.color,
    body: `<p class="center"><b>${reason}</b></p><br><ol class="rank">${ranking.map((p, i) => `<li><b>${i + 1}</b>${picture(p.id, p.color)}<b>${p.name}${game.teams ? ` · ${TEAMS[p.team]}` : ''}</b><span>${p.out ? 'Hết tiền, nghỉ chơi' : tr(game.netWorth(p))}</span></li>`).join('')}</ol><br>
      <p class="center">Ai cũng chơi rất hay. Làm ván nữa nhé!</p>`,
    buttons: [['again', next, true]],
  });
}

/** Pháo giấy màu tranh Đông Hồ khi có người thắng. */
export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#FF8585', '#FFCF62', '#7DD66B', '#7DDDF2', '#C5A1FF'];
  const box = document.createElement('div');
  box.className = 'confetti';
  box.innerHTML = Array.from({ length: 70 }, (_, i) => `<i class="${i % 4 ? '' : 'star'}" style="left:${Math.random() * 100}%;background:${colors[i % 5]};--sway:${(Math.random() - 0.5) * 12}rem;--turn:${600 + Math.random() * 900}deg;animation-duration:${2.6 + Math.random() * 2}s;animation-delay:${Math.random() * 1.6}s"></i>`).join('');
  document.body.append(box);
  setTimeout(() => box.remove(), 6500);
}

/** Lời nhắn tự đóng được: ai bấm trước hay hết giờ trước đều được. */
export const showNote = (title, text, player, art) => dialog({ dismiss: true,
  title, who: player.name, band: player.color, body: `${picture(art, player.color, 'art')}<p class="center">${text}</p>`, buttons: [['ok', 'Tiếp tục', true]],
});

/** Lá bài bay từ bộ bài trên bàn cờ (`from`) ra giữa màn hình rồi lật lên. */
export function showCard(player, deck, text, from, auto) {
  const { name, art, color } = DECKS[deck];
  return dialog({
    title: name, band: color, look: 'drawn', dismiss: auto, buttons: auto ? [] : [['ok', 'Tiếp tục', true]],
    body: `${picture(art, player.color, 'art')}<p class="center">${text}</p><p class="by">${player.name} rút được</p>`,
    onOpen: (el) => flip(el, deck, from),
  });
}

function flip(el, deck, from) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const back = document.createElement('canvas');
  back.className = 'back'; back.width = 540; back.height = 750;
  back.style.width = `${el.offsetWidth}px`; back.style.height = `${el.offsetHeight}px`;
  drawBack(back, deck);
  $('overlay').append(back);
  const dx = from.x - innerWidth / 2, dy = from.y - innerHeight / 2, small = from.width / el.offsetWidth;
  // lúc đầu lá bài nằm nghiêng đúng như trên bàn cờ; `turn` là nửa vòng của mặt lưng
  const frames = (turn) => [
    [`translate(${dx}px, ${dy}px) scale(${small}) rotateX(${from.tilt}deg) rotateY(${180 + turn}deg)`, 0, 'ease-out'],
    [`translate(${dx}px, ${dy - from.width}px) scale(${small * 1.2}) rotateX(${from.tilt * 0.6}deg) rotateY(${180 + turn}deg)`, 0.25, 'ease-in-out'],
    [`translate(0, 0) scale(.86) rotateX(0deg) rotateY(${180 + turn}deg)`, 0.65, 'ease-in-out'],
    [`translate(0, 0) scale(1) rotateX(0deg) rotateY(${turn}deg)`, 1],
  ].map(([transform, offset, easing = 'linear']) => ({ transform: transform.replace(' rotateX', ' perspective(90rem) rotateX'), offset, easing }));
  const time = { duration: 1150, fill: 'backwards' };
  flight = [el.animate(frames(0), time), back.animate(frames(180), time), $('overlay').animate([{ backgroundColor: 'transparent' }, {}], { duration: 700 })];
  flight[1].finished.catch(() => {}).then(() => back.remove());
}

// ---- các lựa chọn của người chơi ----
const answerLevel = (value) => (value === 'no' ? null : +value);
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l5 5L20 6"/></svg>';

/** Bảng mua đất, xây nhà: chạm vào từng cấp để xem tiền thuê và giá, rồi bấm một nút để mua. */
async function deal(game, p, { tile, options, levels, who, verb, refuse, cost, photo }) {
  const t = TILES[tile], deed = game.deeds[tile], owner = deed.owner ?? p, built = deed.owner ? deed.houses : -1;
  const stamp = (l) => {
    if (l <= built) return 'Đã có';
    if (options.includes(l)) return '';
    if (game.unlocked(p, tile, l)) return 'Chưa đủ tiền';
    if (l < HOTEL) return 'Vòng đầu chưa xây được';
    return built < HOTEL - 1 ? 'Cần nhà phố trước' : 'Qua Bắt Đầu rồi quay lại nhé';
  };
  const cards = levels.map((l) => `<button data-level="${l}" ${options.includes(l) ? '' : 'disabled'} class="${l <= built ? 'own' : ''}">
      <img src="${photo(t.group ? l : 'train', owner.color)}" alt=""><b>${t.group ? LEVELS[l] : t.name}<i>${TICK}</i></b>${stamp(l) ? `<em>${stamp(l)}</em>` : ''}</button>`).join('');
  return answerLevel(await dialog({
    title: t.name, who, band: tint(t), look: 'deal', extra: `<button class="close" data-value="no" aria-label="${refuse}"></button>`,
    body: `<div class="levels">${cards}</div><p class="fee"></p>`,
    buttons: [[options[0], '', true]],
    onOpen(el) {
      const buy = el.querySelector('footer button');
      buy.insertAdjacentHTML('afterend', '<p class="again"></p>');
      const choose = (level) => {
        for (const b of el.querySelectorAll('[data-level]')) b.setAttribute('aria-pressed', +b.dataset.level <= level);
        const rent = game.rentOf(tile, level, owner);
        el.querySelector('.fee').innerHTML = deed.dark ? 'Đang mất điện, chưa thu được tiền thuê' : `Tiền thuê: <b>${tr(rent)}</b>`;
        el.querySelector('.again').innerHTML = !t.group || level === HOTEL ? `${t.group ? 'Khách sạn' : 'Nhà ga'} không bị ai mua lại` : `Người khác mua lại với giá: <b>${tr(game.takeoverPrice(tile, level))}</b>`;
        buy.dataset.value = level;
        buy.textContent = `${verb} ${tr(cost(level))}`;
      };
      el.querySelector('.levels').onclick = (e) => { const b = e.target.closest('[data-level]'); if (b && !b.disabled) choose(+b.dataset.level); };
      choose(options[0]);
    },
  }));
}

export const chooseBuy = (game, p, { tile, options }, photo) => deal(game, p, {
  tile, options, photo, levels: TILES[tile].group ? [0, 1, 2, 3] : [0],
  who: `${p.name} có ${tr(p.cash)}`, verb: 'Mua', refuse: 'Không mua', cost: (l) => game.valueOf(tile, l),
});

export function chooseBuild(game, p, { tile, options }, photo) {
  const { owner } = game.deeds[tile];
  return deal(game, p, {
    tile, options, photo, levels: [1, 2, 3, 4],
    who: owner === p ? `${p.name} có ${tr(p.cash)}` : `Xây giúp ${owner.name}`, verb: 'Xây', refuse: 'Để sau', cost: (l) => game.buildCost(tile, l),
  });
}

export const chooseRent = (game, p, { tile, amount, options }) => dialog({
  title: `Ghé ${TILES[tile].name}`, who: `${p.name} có ${tr(p.cash)}`, band: tint(TILES[tile]),
  body: `<p class="center">Tiền thuê trả ${game.deeds[tile].owner.name} là <b>${tr(amount)}</b>.<br>Bạn muốn dùng thẻ không?</p>`,
  buttons: [
    ...options.map((c) => [c, c === 'angel' ? 'Thẻ Ông Bụt<br>Miễn phí' : `Phiếu Giảm Giá<br>${tr(Math.ceil(amount / 2))}`]),
    ['pay', `Trả đủ<br>${tr(amount)}`, true],
  ],
});

export function chooseTakeover(game, p, { tile, costs, options }, photo) {
  const t = TILES[tile], { owner, houses } = game.deeds[tile];
  const full = options.includes('yes'), left = (c) => `<b>${tr(p.cash - costs[c])}</b>`;
  return dialog({
    title: t.name, who: `Đất của ${owner.name}`, band: tint(t), look: 'deal sale',
    extra: '<button class="close" data-value="no" aria-label="Không mua"></button>',
    body: `<img class="view" src="${photo(houses, owner.color, true)}" alt="${LEVELS[houses]}"><p class="fee">Mua lại thành phố với giá: <b>${tr(costs.yes)}</b></p>`,
    buttons: [
      ['no', 'Không mua'],
      ...(options.includes('discount') ? [['discount', `Dùng phiếu ${tr(costs.discount)}`, !full]] : []),
      ...(full ? [['yes', 'Mua lại', true]] : []),
    ],
    onOpen: (el) => el.querySelector('footer').insertAdjacentHTML('beforeend', `<p class="again">Tiền còn lại: ${[...(full ? [left('yes')] : []), ...(options.includes('discount') ? [`${left('discount')}${full ? ' nếu dùng phiếu' : ''}`] : [])].join(' hoặc ')}</p>`),
  });
}

export const chooseHospital = (game, p, { fee, options, left }) => dialog({
  title: 'Bệnh Viện', who: `${p.name} có ${tr(p.cash)}`, band: C.green,
  body: `<p class="center">Ốm nhẹ thôi, đừng lo! Tung ra số đôi thì được ra viện miễn phí.<br>${left > 1 ? `Còn ở tối đa ${left} lượt.` : 'Lượt cuối: không ra số đôi thì trả viện phí rồi đi tiếp.'}</p>`,
  buttons: [
    ...(options.includes('insurance') ? [['insurance', 'Dùng Bảo Hiểm Y Tế', true]] : []),
    ['pay', `Trả ${tr(fee)}, đi ngay`, !options.includes('insurance'), !options.includes('pay')],
    ['roll', 'Thử tung số đôi'],
  ],
});

/** Mình còn thiếu bao nhiêu ô cho từng cách thắng ngay. */
function goals(game, p) {
  const lacking = (tiles) => tiles.filter((i) => game.deeds[i].owner !== p).length;
  const groups = Object.keys(GROUPS).map((g) => lacking(groupTiles(g))).sort((a, b) => a - b).slice(0, 3);
  const text = (n) => `còn thiếu ${n} ô`;
  return [
    ['Mọi thành phố trên một cạnh', text(Math.min(...SIDES.map(lacking)))],
    ['Đủ 3 bộ màu', text(groups.reduce((a, b) => a + b))],
    ['Trọn bộ 4 nhà ga', text(lacking(STATIONS))],
  ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
}

/** Danh sách đất của mình, và còn thiếu gì để thắng. */
export function showLands(game, p) {
  const tiles = game.tilesOf(p);
  const lands = tiles.map((i) => `<div class="land" style="--c:${tint(TILES[i])}"><div class="top"><b>${TILES[i].name}</b><small>Thuê ${game.rentOf(i)}</small></div>
      <small>${TILES[i].group ? LEVELS[game.deeds[i].houses] : 'Nhà ga'}${game.festivalAt(i) > 1 ? ` · Lễ hội ×${game.festivalAt(i)}` : ''}</small></div>`).join('');
  const cards = Object.entries(p.cards).flatMap(([c, n]) => (n ? [`${KEEPSAKES[c]}${n > 1 ? ` ×${n}` : ''}`] : [])).join(', ');
  return dialog({
    title: 'Đất của mình', who: `${p.name} có ${tr(p.cash)}`, band: p.color, wide: true,
    body: `<div class="rows"><h3>Thắng ngay khi có</h3>${goals(game, p)}${cards ? `<div><span>Thẻ đang giữ</span><b>${cards}</b></div>` : ''}</div><br><div class="lands">${lands}</div>${tiles.length ? '' : '<p class="center">Bạn chưa có đất nào. Tung xúc xắc đi mua thôi!</p>'}`,
    buttons: [['close', 'Xong', true]],
  });
}

export async function confirmPick(game, tile, title, yes) {
  const t = TILES[tile];
  return (await dialog({ title, band: tint(t), body: deedBody(tile, game), buttons: [['yes', yes, true], ['no', 'Chọn ô khác']] })) === 'yes';
}

// ---- bốn bảng người chơi ----
export function createHud(seats) {
  const views = seats.map((s, i) => {
    const el = document.createElement('div');
    el.className = 'seat'; el.dataset.seat = i; el.hidden = true;
    el.style.setProperty('--player', s.color);
    el.innerHTML = `<div class="plate"><canvas width="288" height="288"></canvas><div><b></b><strong></strong><br><small></small></div><i></i><svg class="time" aria-hidden="true">${['track', 'glow', 'line', 'head'].map((c) => `<rect class="${c}" pathLength="100"/>`).join('')}</svg></div><div class="bubble" role="status"></div><button class="manage" hidden>Đất của mình</button>`;
    $('seats').append(el);
    return el;
  });
  const status = (p) => {
    if (p.sick) return `Nghỉ bệnh, còn ${p.sick} lượt`;
    return p.flying ? 'Chờ bay' : TILES[p.position].name;
  };
  const q = (p, s) => views[p.token].querySelector(s);

  return {
    start(players, teams, me) { views.forEach((v, i) => { v.classList.toggle('me', i === me); const p = players.find((o) => o.token === i); v.hidden = !p; if (!p) return; setPortrait(q(p, 'canvas'), p.id, p.color); q(p, 'b').textContent = p.name + (teams ? ` · ${TEAMS[i % 2]}` : ''); q(p, '.bubble').textContent = ''; }); },
    update(game) {
      for (const p of game.players) {
        q(p, 'strong').textContent = tr(p.cash);
        q(p, 'small').textContent = p.out ? 'Nghỉ chơi' : status(p);
        const cards = Object.values(p.cards).reduce((a, b) => a + b);
        q(p, '.plate i').textContent = cards ? `${cards} thẻ` : '';
        views[p.token].classList.toggle('out', p.out);
      }
      $('round').hidden = false;
      $('round').textContent = game.maxRounds ? `Vòng ${game.round}/${game.maxRounds}` : `Vòng ${game.round}`;
      if (game.season) $('round').textContent += '\nThuê ×2';
    },
    /** Đánh dấu người đang mất mạng. */
    setOffline(tokens) { views.forEach((v, i) => v.classList.toggle('offline', tokens.includes(i))); },
    setActive(p) { views.forEach((v, i) => { v.classList.toggle('active', i === p.token); v.classList.toggle('timed', i === p.token); v.classList.remove('hurry'); v.style.setProperty('--left', 100); v.querySelector('.bubble').textContent = ''; }); },
    /** Đường sáng quanh bảng tên người đang đi: `part` là phần thời gian còn lại (0-1). Quân đang chạy thì đường đứng yên. */
    setTime(part, hurry) {
      const v = views.find((x) => x.classList.contains('active'));
      if (!v) return;
      v.classList.add('timed'); v.classList.toggle('hurry', hurry);
      v.style.setProperty('--left', Math.max(0, Math.min(1, part)) * 100);
    },
    say(p, text) { q(p, '.bubble').textContent = text; },
    money(p, amount) {
      if (!amount) return;
      const f = document.createElement('span');
      f.className = `float${amount < 0 ? ' minus' : ''}`;
      f.textContent = `${amount > 0 ? '+' : ''}${amount}`;
      f.style.marginTop = `${q(p, '.plate').querySelectorAll('.float').length * 1.5}rem`; // không đè lên số trước
      f.addEventListener('animationend', () => f.remove());
      q(p, '.plate').append(f);
    },
    /** Vài đồng xu bay từ bảng người trả sang bảng người nhận. */
    flyCoins(from, to) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const center = (p) => { const r = q(p, '.plate').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      const [ax, ay] = center(from), [bx, by] = center(to);
      const midX = (ax + bx) / 2 + (innerWidth / 2 - (ax + bx) / 2) * 0.35, midY = (ay + by) / 2 - innerHeight * 0.08;
      for (let i = 0; i < 5; i++) {
        const coin = document.createElement('span');
        coin.className = 'coin';
        document.body.append(coin);
        const at = (x, y) => `translate(${x}px, ${y}px)`;
        coin.animate([{ transform: at(ax, ay), opacity: 0 }, { opacity: 1, offset: 0.1 }, { transform: at(midX, midY), offset: 0.5 }, { opacity: 1, offset: 0.9 }, { transform: at(bx, by), opacity: 0 }], { duration: 650, delay: i * 70, easing: 'ease-in-out', fill: 'both' }).onfinish = () => coin.remove();
      }
    },
    /** Chờ người chơi tung xúc xắc ('roll') hoặc mở danh sách đất ('manage'). */
    waitForTurn(p) {
      const roll = $('roll'), manage = q(p, '.manage');
      roll.hidden = manage.hidden = false;
      return new Promise((resolve) => {
        stopWaiting = () => {
          stopWaiting = null;
          roll.hidden = manage.hidden = true;
          roll.onclick = manage.onclick = null;
          removeEventListener('keydown', key);
        };
        const done = (value) => { stopWaiting(); closeOpen?.(); resolve(value); };
        const key = (e) => {
          if (e.code !== 'Space' || e.repeat || !$('overlay').hidden || !$('pause').hidden) return;
          e.preventDefault();
          done('roll');
        };
        roll.onclick = () => done('roll');
        manage.onclick = () => done('manage');
        addEventListener('keydown', key);
      });
    },
    /** Thanh nhắc khi phải chạm chọn một ô trên bàn; không có `buttonText` thì bắt buộc chọn. Trả về hàm để đóng. */
    pickBar(text, buttonText, onCancel) {
      const bar = $('pickbar');
      bar.hidden = false;
      bar.querySelector('span').textContent = text;
      bar.querySelector('button').hidden = !buttonText;
      bar.querySelector('button').textContent = buttonText ?? '';
      bar.querySelector('button').onclick = onCancel;
      return () => { bar.hidden = true; };
    },
  };
}
