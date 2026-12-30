// Sân khấu ở phòng chờ: bốn nhân vật 3D đứng trong bốn ô, vẽ trên một khung trong suốt phủ lên các ô.
import * as THREE from 'three';
import { SEATS } from '../data/players.js';
import { createToken } from './tokens.js';

const TILT = THREE.MathUtils.degToRad(13); // nhìn hơi từ trên xuống, thấy được mặt đế
const TALL = 1.06, BROAD = 0.92; // khoảng trống một nhân vật cần, tính cả nón và sừng
const TURN = 0.55; // giây xoay một vòng khi đổi nhân vật

/** `onToggle(on)` báo lúc bắt đầu và lúc ngừng vẽ. */
export function createStage(onToggle) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const canvas = renderer.domElement;
  canvas.className = 'stage';
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
  const lamp = new THREE.DirectionalLight('#FFF1D6', 1.8);
  lamp.position.set(-3, 6, 7);
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#FFE9CF', 2.15), lamp);
  camera.position.set(0, Math.sin(TILT) * 10, Math.cos(TILT) * 10);
  camera.lookAt(0, 0, 0);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);

  const cast = SEATS.map(() => null); // mỗi ô: { id, token, age, spin }
  let spots = [], size = '', life = 0, last = 0, on = false;

  /** Đặt từng nhân vật đúng giữa ô của mình, chân chạm đáy ô. */
  function arrange() {
    const all = canvas.getBoundingClientRect(), w = canvas.clientWidth, h = canvas.clientHeight;
    const k = all.width / w || 1; // hộp thoại đang phóng ra thì khung đo được nhỏ hơn thật
    const boxes = spots.map((s) => s.getBoundingClientRect());
    const now = [w, h, devicePixelRatio, ...boxes.map((b) => Math.round((b.left - all.left) / k))].join();
    if (now === size || !w || !h) return;
    size = now;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    const unit = Math.min(boxes[0].height / k / TALL, boxes[0].width / k / BROAD);
    Object.assign(camera, { left: -w / 2 / unit, right: w / 2 / unit, top: h / 2 / unit, bottom: -h / 2 / unit });
    camera.updateProjectionMatrix();
    boxes.forEach((b, i) => {
      const x = ((b.left + b.right) / 2 - all.left) / k - w / 2, y = h / 2 - (b.bottom - all.top) / k;
      places[i].copy(up).multiplyScalar(y / unit + 0.1).setX(x / unit);
    });
  }
  const places = SEATS.map(() => new THREE.Vector3());

  function draw(now) {
    if (!canvas.isConnected || !canvas.offsetParent) { on = false; renderer.setAnimationLoop(null); onToggle(false); return; } // phòng chờ đã đóng
    const dt = Math.min(0.05, (now - last) / 1000); last = now; life += dt;
    arrange();
    cast.forEach((c, i) => {
      if (!c) return;
      c.age += dt;
      const t = Math.min(1, c.age / TURN), ease = 1 - (1 - t) ** 3;
      c.token.position.copy(places[i]);
      c.token.rotation.y = (1 - ease) * Math.PI * 2 * c.spin + Math.sin(life * 0.7 + i) * 0.28;
      c.token.scale.setScalar(0.6 + 0.4 * ease + Math.sin(t * Math.PI) * 0.08);
      c.token.userData.pose(life, dt, false);
    });
    renderer.render(scene, camera);
  }

  return {
    /** Gắn vào phòng chờ vừa mở; `holders` là bốn chỗ đứng. Tự ngừng khi phòng chờ đóng. */
    open(parent, holders) {
      parent.append(canvas);
      spots = holders; size = '';
      if (on) return;
      on = true; last = performance.now();
      onToggle(true);
      renderer.setAnimationLoop(draw);
    },
    /** Cho nhân vật `id` đứng ở ô `i`, null là để trống. `spin` là chiều xoay lúc bước ra: 1 hoặc -1. */
    show(i, id, spin = 1) {
      if ((cast[i]?.id ?? null) === id) return;
      if (cast[i]) { scene.remove(cast[i].token); cast[i].token.traverse((m) => m.geometry?.dispose()); }
      cast[i] = null;
      if (!id) return;
      const token = createToken(id, SEATS[i].color);
      token.userData.setLayer(10 + i * 4);
      scene.add(token);
      cast[i] = { id, token, age: 0, spin };
    },
  };
}
