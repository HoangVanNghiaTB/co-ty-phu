import * as THREE from 'three';
import { createBoard, toTexture } from './boardView.js';
import { bake, createPagoda, createPond, createBamboo, createLantern, createToken, createMarker, add, mat } from './models.js';
import { createDice } from './dice.js';
import { PACE } from '../game/pace.js';
import { slotPosition, onTile, fromView, HALF, TILE_H } from './layout.js';

const smooth = (t) => t * t * (3 - 2 * t);
const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

const ELEVATION = THREE.MathUtils.degToRad(38);
const REACH = (HALF + 0.22) * Math.SQRT2; // từ tâm tới đỉnh hình thoi

function brickTexture() {
  const el = document.createElement('canvas');
  el.width = el.height = 256;
  const ctx = el.getContext('2d');
  ctx.fillStyle = '#B9D9B4'; ctx.fillRect(0, 0, 256, 256);
  ['#CFE6C2', '#C8E1BB', '#CBE3BE', '#D3E9C7'].forEach((c, i) => {
    ctx.fillStyle = c; ctx.fillRect((i % 2) * 128 + 3, (i >> 1) * 128 + 3, 122, 122);
  });
  const t = toTexture(el);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9);
  return t;
}

export function createWorld(container, players) {
  const touch = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // chỉ vẽ lại bóng khi có vật di chuyển
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8FCFCB');
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 80);
  const eye = fromView(0, Math.cos(ELEVATION) * 35);
  camera.position.set(eye.x, Math.sin(ELEVATION) * 35, eye.z);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight('#FFFFFF', '#E9DCC4', 2.0));
  const sun = new THREE.DirectionalLight('#FFF3DC', 1.8);
  sun.position.set(-4, 14, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 40 });
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const ground = (radius, material, y) => {
    const m = add(scene, new THREE.CircleGeometry(radius, 48), material, 0, y, 0, -Math.PI / 2);
    m.castShadow = false;
  };
  ground(40, mat('#8FCFCB'), -0.46);
  ground(9.2, new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.95 }), -0.43);

  const board = createBoard();
  scene.add(board.group);
  const garden = new THREE.Group();
  const pagoda = createPagoda();
  garden.add(createPond(), pagoda);
  pagoda.rotation.y = Math.PI / 4 - 0.95; // cầu thang chếch sang bên, để lộ cây cột
  const middle = bake(garden);
  middle.position.y = TILE_H; middle.scale.setScalar(0.66);
  const far = fromView(0, -0.55); middle.position.x = far.x; middle.position.z = far.z;
  scene.add(middle);

  // cảnh vật chỉ đặt ngoài hình thoi, nên không bao giờ che bàn cờ
  const bamboo = createBamboo([[-9.6, 1.6], [-11.4, -1.4], [9.8, 1.4], [11.6, -1.6], [-7.4, -7.2], [7.6, -7.4], [-10.6, 6.4], [10.8, 6.6], [-4.4, -10.6], [4.6, -10.8]]
    .map(([r, n]) => { const p = fromView(r, n); return [p.x, p.z]; }));
  bamboo.position.y = -0.46; scene.add(bamboo);
  for (const [r, n, c, turn] of [[-5.6, -4.6, '#C23A2E', 0.8], [5.6, -4.6, '#E0A526', 0.8]]) {
    const l = bake(createLantern(c));
    const p = fromView(r, n);
    l.position.set(p.x, -0.45, p.z); l.rotation.y = turn; l.scale.setScalar(0.7);
    scene.add(l);
  }

  const dice = createDice();
  scene.add(dice.group);

  const tokens = players.map((p, i) => {
    const g = createToken(p.id, p.color);
    g.userData.setLayer(10 + i * 4);
    scene.add(g);
    return g;
  });
  const marker = createMarker();
  marker.visible = false; // chỉ hiện khi đã có người đi
  scene.add(marker);
  let active = 0;
  const api = { timeScale: 1, frozen: false }; // tốc độ chuyển động, và có đang tạm dừng không

  // ---- chỗ đứng ----
  const standing = players.map(() => null); // ô mỗi quân đang đứng, null khi đang di chuyển
  const slides = players.map(() => 0); // tăng lên để hủy lần nhích chỗ đang dở
  function spot(slot) {
    const group = tokens.flatMap((t, i) => (t.visible && standing[i] === standing[slot] ? [i] : []));
    return slotPosition(standing[slot], group.indexOf(slot), group.length);
  }
  /** Các quân đang đứng yên nhích về đúng chỗ khi có quân tới hoặc rời ô. */
  function settle(except) {
    tokens.forEach((t, i) => {
      if (i === except || !t.visible || standing[i] == null) return;
      const { x, z } = spot(i), from = t.position.clone(), id = ++slides[i];
      if (Math.hypot(x - from.x, z - from.z) < 0.001) return;
      animate(0.2, (k) => { if (slides[i] === id) t.position.set(from.x + (x - from.x) * smooth(k), TILE_H, from.z + (z - from.z) * smooth(k)); });
    });
  }
  function leave(slot) { slides[slot]++; standing[slot] = null; settle(slot); }

  function placeToken(slot, index) {
    slides[slot]++;
    standing[slot] = index;
    const { x, z } = spot(slot);
    tokens[slot].position.set(x, TILE_H, z);
    settle(slot);
    tokens[slot].rotation.y = -Math.PI / 2;
    tokens[slot].scale.setScalar(sizeOf(slot));
  }

  // ---- chuyển động ----
  const sizeOf = (slot) => (slot === active ? 1.2 : 0.95); // người đang đi to hơn hẳn
  const running = new Set();
  function animate(duration, step) {
    return new Promise((resolve) => running.add({ time: 0, duration, step, resolve }));
  }

  async function hop(slot, to, duration, height) {
    const g = tokens[slot], size = sizeOf(slot);
    const from = g.position.clone();
    const heading = g.rotation.y;
    const turn = angleDelta(heading, Math.atan2(to.x - from.x, to.z - from.z));
    await animate(duration, (t) => {
      const k = smooth(t);
      const arc = Math.sin(t * Math.PI);
      g.position.set(from.x + (to.x - from.x) * k, TILE_H + arc * height, from.z + (to.z - from.z) * k);
      g.rotation.y = heading + turn * Math.min(1, t * 2);
      g.scale.set(size * (1 - arc * 0.06), size * (1 + arc * 0.12), size * (1 - arc * 0.06));
    });
  }

  /** Bay lên rồi lượn theo `path` quanh bàn cờ, hạ xuống ô cuối. */
  async function fly(slot, path, onReach) {
    if (!path.length) return;
    leave(slot);
    let reached = 0;
    const g = tokens[slot];
    const points = [g.position.clone().setY(TILE_H), ...path.map((i) => { const { x, z } = slotPosition(i); return new THREE.Vector3(x, TILE_H, z); })];
    standing[slot] = path.at(-1);
    points[path.length].copy(spot(slot)).setY(TILE_H);
    await animate(PACE.fly(path.length) / 1000, (t) => {
      const at = smooth(t) * path.length;
      const k = Math.min(Math.floor(at), path.length - 1);
      const a = points[k], b = points[k + 1];
      g.position.lerpVectors(a, b, at - k);
      g.position.y = TILE_H + Math.min(1, Math.sin(t * Math.PI) * 1.8) * 1.5;
      while (reached < Math.floor(at)) { const tile = path[reached++]; onReach?.(tile); }
      g.rotation.y += angleDelta(g.rotation.y, Math.atan2(b.x - a.x, b.z - a.z)) * 0.25;
    });
    g.position.copy(points.at(-1));
    settle(slot);
  }

  function setTile(index, state) {
    const mesh = board.setTile(index, state);
    renderer.shadowMap.needsUpdate = true;
    if (!mesh) return;
    mesh.scale.setScalar(0.01);
    animate(0.5, (t) => mesh.scale.setScalar(Math.max(0.01, 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2)));
  }

  /** Nắm giấy màu bung lên từ công trình ở ô `index`. */
  const scrap = new THREE.BoxGeometry(0.11, 0.11, 0.11);
  function burst(index, color) {
    const at = onTile(index, 0, -0.53);
    const material = new THREE.MeshBasicMaterial({ color });
    const bits = Array.from({ length: 12 }, (_, i) => {
      const m = new THREE.Mesh(scrap, material);
      const a = (i / 12) * Math.PI * 2, far = 0.45 + Math.random() * 0.45;
      m.userData = { x: Math.cos(a) * far, z: Math.sin(a) * far, up: 0.7 + Math.random() * 0.8 };
      scene.add(m);
      return m;
    });
    animate(0.8, (t) => {
      for (const m of bits) {
        const { x, z, up } = m.userData, out = 1 - (1 - t) ** 2;
        m.position.set(at.x + x * out, TILE_H + 0.2 + Math.sin(t * Math.PI) * up, at.z + z * out);
        m.rotation.set(t * 7, t * 5, 0);
        m.scale.setScalar(Math.max(0.01, 1 - t * t));
      }
    }).then(() => { bits.forEach((m) => scene.remove(m)); material.dispose(); });
  }

  // ---- khung hình: bàn cờ luôn vừa khít màn hình, camera không đổi góc ----
  const top = REACH * Math.sin(ELEVATION) + 0.95;
  const bottom = REACH * Math.sin(ELEVATION) + 0.5;
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2.5));
    renderer.setSize(w, h);
    const aspect = w / h;
    const height = Math.max(top + bottom, (REACH * 2 + 0.3) / aspect);
    const center = (top - bottom) / 2;
    Object.assign(camera, { left: (-height * aspect) / 2, right: (height * aspect) / 2, top: center + height / 2, bottom: center - height / 2 });
    camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    // để nút bấm bám theo vùng giữa bàn cờ
    document.body.style.setProperty('--unit', `${h / height}px`);
    document.body.style.setProperty('--mid', `${(camera.top / height) * h}px`);
  }
  new ResizeObserver(resize).observe(container);
  resize();

  // ---- chạm vào ô ----
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const el = renderer.domElement;
  el.addEventListener('click', (e) => {
    const r = el.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    api.onPick(raycaster.intersectObjects(board.tiles, false)[0]?.object.userData.index ?? null);
  });

  const timer = new THREE.Timer();
  let frame = 0;
  renderer.setAnimationLoop((now) => {
    // đứng yên thì vẽ nửa số khung hình cho đỡ tốn pin
    if (!running.size && frame++ % 2) return;
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 0.05) * (api.frozen ? 0 : api.timeScale);
    if (running.size) renderer.shadowMap.needsUpdate = true;
    for (const a of [...running]) {
      a.time += dt;
      const t = Math.min(1, a.time / a.duration);
      a.step(t);
      if (t === 1) { running.delete(a); a.resolve(); }
    }
    const p = tokens[active].position;
    marker.position.set(p.x, p.y + 1.3 + Math.sin(now / 260) * 0.07, p.z);
    marker.rotation.y = now / 700;
    board.animate(now / 1000);
    renderer.render(scene, camera);
  });

  Object.assign(api, {
    camera, renderer, tokens, dice: dice.dice, setTile, placeToken,
    burst,
    /** Bỏ mọi chuyển động đang dở, trước khi đặt lại cả ván. */
    halt() { running.clear(); },
    rollDice: (values) => dice.roll(values, animate),
    async moveToken(slot, path, onStep) {
      leave(slot);
      for (const [i, index] of path.entries()) {
        if (i === path.length - 1) { standing[slot] = index; settle(slot); } // nhường chỗ trước khi quân đáp xuống
        await hop(slot, standing[slot] == null ? slotPosition(index) : spot(slot), PACE.hop / 1000, 0.5);
        onStep?.(index);
      }
    },
    flyToken: fly,
    highlight: board.highlight,
    setTarget: board.setTarget,
    setActive(slot) {
      active = slot;
      marker.visible = true;
      marker.material.color.set(players[slot].color); marker.material.emissive.set(players[slot].color);
      tokens.forEach((t, i) => {
        t.userData.setLayer(i === slot ? 30 : 10 + i * 4); // người đang đi nằm trên cùng
        const from = t.scale.x, to = sizeOf(i);
        if (from !== to) animate(0.25, (k) => t.scale.setScalar(from + (to - from) * smooth(k)));
      });
    },
    showTokens(slots) { tokens.forEach((t, i) => { t.visible = slots.includes(i); }); settle(); renderer.shadowMap.needsUpdate = true; },
    onPick: () => {},
  });
  return api;
}
