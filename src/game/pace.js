// Nhịp của ván chơi (mili giây). Máy chủ và trình duyệt dùng chung để không ai đi trước ai.
export const PACE = {
  dice: 1350, total: 250, target: 350, hop: 240, think: 450, card: 4200, broke: 4500,
  fly: (tiles) => 1000 + tiles * 60,
  say: (text) => 900 + text.length * 14,
};
export const TURN_MS = 30_000; // thời gian suy nghĩ mỗi lượt
