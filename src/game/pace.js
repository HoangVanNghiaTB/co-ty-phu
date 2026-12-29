// Nhịp của ván chơi (mili giây). Máy chủ và trình duyệt dùng chung để không ai đi trước ai.
export const PACE = {
  dice: 1350, total: 250, target: 350, hop: 240, think: 450, card: 4200, broke: 4500, first: 3600,
  coins: 850, follow: 750, // cọc xu trượt; tiền người khác trả thì chờ bấy nhiêu rồi mới trượt ra
  fly: (tiles) => 1000 + tiles * 60,
  say: (text) => 900 + text.length * 14,
};
/** Theo dõi các cọc xu đang trượt. `sleep(ms)` là cách chờ của bên dùng. */
export function trackCoins(sleep) {
  let paid = null, moving = Promise.resolve();
  return {
    /** Gọi mỗi lần tiền của `p` đổi. Trả về số mili giây chờ trước khi cọc xu này bắt đầu trượt. */
    move(p, amount) {
      if (!amount) return 0;
      const wait = amount > 0 && paid && paid !== p ? PACE.follow : 0; // vừa có người trả thì đây là người nhận
      if (amount < 0) { paid = p; setTimeout(() => { paid = null; }, 40); }
      moving = Promise.all([moving, sleep(wait + PACE.coins + 150)]); // dư một chút cho máy vẽ chậm
      return wait;
    },
    /** Xong khi mọi cọc xu đã tới nơi. */
    settle: () => moving,
  };
}
export const TURN_MS = 30_000; // thời gian suy nghĩ mỗi lượt
