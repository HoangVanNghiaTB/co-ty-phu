// Chơi toàn màn hình. iPhone không cho trang web tự làm việc này nên chỉ cách đưa game ra màn hình chính.

const page = document.documentElement;
const request = page.requestFullscreen ?? page.webkitRequestFullscreen;
const able = !!request && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? false);
const isFull = () => !!(document.fullscreenElement ?? document.webkitFullscreenElement);
// mở từ biểu tượng ngoài màn hình chính thì đã toàn màn hình sẵn
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;

const ICON = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" fill="none"/></svg>`;
const OPEN = ICON('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5'), CLOSE = ICON('M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5');

export const GUIDE = {
  title: 'Chơi toàn màn hình',
  text: '1. Mở trang này bằng Safari\n2. Bấm nút Chia sẻ (ô vuông có mũi tên lên)\n3. Chọn “Thêm vào MH chính”, rồi bấm Thêm\n4. Mở game bằng biểu tượng mới ngoài màn hình',
  buttons: [['ok', 'Đã hiểu', true]],
};

function paint() {
  const full = isFull();
  for (const b of document.querySelectorAll('.full')) {
    b.innerHTML = full ? CLOSE : OPEN;
    b.setAttribute('aria-label', full ? 'Thoát toàn màn hình' : 'Toàn màn hình');
  }
}

/** Nút `.full` trong hộp thoại vừa mở cũng cần vẽ hình. */
export const paintFull = paint;
export const canShowFull = !installed;

/** `showGuide` hiện hướng dẫn khi trình duyệt không cho bật toàn màn hình. */
export function setupFullscreen(showGuide) {
  if (installed) return;
  document.getElementById('full').hidden = false;
  paint();
  for (const name of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(name, paint);
  document.addEventListener('click', async (e) => {
    if (!e.target.closest('.full')) return;
    if (!able) return showGuide();
    try {
      if (isFull()) { await (document.exitFullscreen ?? document.webkitExitFullscreen).call(document); return; }
      await request.call(page, { navigationUI: 'hide' });
    } catch { return showGuide(); }
    try { await screen.orientation.lock('landscape'); } catch { /* máy tính và iPad không cho khóa hướng */ }
  });
}
