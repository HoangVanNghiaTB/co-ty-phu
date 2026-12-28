// Thời gian có thể tạm dừng: mọi lần chờ và đồng hồ của ván đều đi qua đây.

export function createTimeline() {
  const waiting = new Set();
  let paused = false;
  const arm = (w) => { w.at = Date.now(); w.id = setTimeout(() => { waiting.delete(w); w.done(); }, w.left); };
  const rest = (w) => Math.max(0, w.left - (Date.now() - w.at));

  function timer(ms, done) {
    const w = { left: ms, done };
    waiting.add(w);
    if (!paused) arm(w);
    return {
      get left() { return !waiting.has(w) ? 0 : paused ? w.left : rest(w); },
      cancel() { clearTimeout(w.id); waiting.delete(w); },
    };
  }
  return {
    timer,
    get paused() { return paused; },
    sleep: (ms) => new Promise((resolve) => timer(ms, resolve)),
    pause(on) {
      if (on === paused) return;
      if (on) for (const w of waiting) { clearTimeout(w.id); w.left = rest(w); }
      paused = on;
      if (!on) for (const w of waiting) arm(w);
    },
    /** Bỏ hết những gì đang chờ; các lời hứa đó sẽ không bao giờ xong. */
    stop() { for (const w of waiting) clearTimeout(w.id); waiting.clear(); },
  };
}

/** Câu trả lời khi hết giờ: luật chơi hiểu là mất lượt, hoặc không chọn gì. */
export const SKIP = 'skip';

/** Đồng hồ một lượt: chỉ chạy khi đang chờ người chơi, không tính lúc quân cờ đang đi. */
export function createClock(timeline, limit) {
  let left = limit, timer = null;
  return {
    reset() { timer?.cancel(); timer = null; left = limit; },
    get running() { return !!timer; },
    get left() { return timer ? timer.left : left; },
    /** Chờ `ask()` trả lời; hết giờ thì trả về SKIP. Lượt đã hết giờ thì không hỏi nữa. */
    wait(ask) {
      if (left <= 0) return Promise.resolve(SKIP);
      return new Promise((resolve) => {
        const mine = timeline.timer(left, () => end(SKIP));
        const end = (value) => {
          if (timer !== mine) return; // câu trả lời đến muộn
          left = value === SKIP ? 0 : mine.left;
          mine.cancel(); timer = null;
          resolve(value);
        };
        timer = mine;
        ask().then(end);
      });
    },
  };
}
