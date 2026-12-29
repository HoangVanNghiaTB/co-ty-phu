import * as THREE from 'three';
import { createBoard, toTexture } from './boardView.js';
import { bake, createPagoda, createPond, createBamboo, createLantern, createKoi, createClouds, add, mat } from './models.js';
import { seated } from '../data/players.js';
import { createToken, createMarker, keepBright } from './tokens.js';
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
  ctx.fillStyle = '#5C8259'; ctx.fillRect(0, 0, 256, 256);
  ['#688F63', '#648B60', '#668D61', '#6B9266'].forEach((c, i) => {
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
  scene.background = new THREE.Color('#4F7F8C');
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 80);
  const eye = fromView(0, Math.cos(ELEVATION) * 35);
  camera.position.set(eye.x, Math.sin(ELEVATION) * 35, eye.z);
  camera.lookAt(0, 0, 0);

  const sky = new THREE.HemisphereLight('#FFFFFF', '#FFE9CF', 2.15);
  scene.add(sky);
  const sun = new THREE.DirectionalLight('#FFF1D6', 1.65);
  sun.position.set(-4, 14, 9);
  sun.shadow.intensity = 0.62; // bóng dịu
  sun.shadow.radius = 3;
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 40 });
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const ground = (radius, material, y) => {
    const m = add(scene, new THREE.CircleGeometry(radius, 48), material, 0, y, 0, -Math.PI / 2);
    m.castShadow = false;
  };
  const water = new THREE.MeshBasicMaterial({ color: '#4F7F8C' });
  ground(40, water, -0.46);
  ground(9.2, new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.95 }), -0.43);

  const board = createBoard();
  scene.add(board.group);
  const garden = new THREE.Group();
  const pagoda = createPagoda();
  garden.add(createPond(), pagoda);
  pagoda.rotation.y = Math.PI / 4 - 0.95; // cầu thang chếch sang bên, để lộ cây cột
  const middle = bake(garden, false);
  middle.position.y = TILE_H; middle.scale.setScalar(0.66);
  const far = fromView(0, -0.55); middle.position.x = far.x; middle.position.z = far.z;
  scene.add(middle);
  const koi = ['#FF8A3D', '#F0584A', '#FFC63D'].map((c) => { const k = createKoi(c); middle.add(k); return k; });
  const ripples = [0, 1].map(() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, depthWrite: false }));
    m.position.y = 0.1; middle.add(m);
    return m;
  });
  const clouds = createClouds([[-9.4, -4.6, 0.75], [9.2, -4.4, 0.85], [-10.4, 4.4, 0.9], [10.6, 4.2, 0.75]].map(([r, n, s]) => { const p = fromView(r, n); return [p.x, p.z, s]; }));
  scene.add(clouds);

  // cảnh vật chỉ đặt ngoài hình thoi, nên không bao giờ che bàn cờ
  const bamboo = createBamboo([[-9.6, 1.6], [-11.4, -1.4], [9.8, 1.4], [11.6, -1.6], [-7.4, -7.2], [7.6, -7.4], [-10.6, 6.4], [10.8, 6.6], [-4.4, -10.6], [4.6, -10.8]]
    .map(([r, n]) => { const p = fromView(r, n); return [p.x, p.z]; }));
  bamboo.traverse((m) => { m.castShadow = false; }); // bóng của tre tốn nhất mà ở tận ngoài rìa
  bamboo.position.y = -0.46; scene.add(bamboo);
  const lamps = [];
  for (const [r, n, c, turn] of [[-5.6, -4.6, '#F0584A', 0.8], [5.6, -4.6, '#FFC63D', 0.8]]) {
    const l = createLantern(c);
    lamps.push(l.userData.lamp);
    const p = fromView(r, n);
    l.position.set(p.x, -0.45, p.z); l.rotation.y = turn; l.scale.setScalar(0.7);
    scene.add(l);
  }

  const dice = createDice();
  scene.add(dice.group);

  const cast = players.map((p) => p.id);
  const tokens = players.map((p, i) => {
    const g = createToken(p.id, p.color);
    g.userData.setLayer(10 + i * 4);
    scene.add(g);
    return g;
  });
  /** Đổi nhân vật của chỗ `slot`, giữ nguyên chỗ đang đứng. */
  function setCharacter(slot, id) {
    if (cast[slot] === id) return;
    const old = tokens[slot], g = createToken(id, seated(slot, id).color);
    g.position.copy(old.position); g.scale.copy(old.scale); g.rotation.copy(old.rotation); g.visible = old.visible;
    g.userData.setLayer(10 + slot * 4);
    old.traverse((m) => { m.geometry?.dispose(); });
    scene.remove(old); scene.add(g);
    tokens[slot] = g; cast[slot] = id;
  }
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
    tokens[slot].rotation.y = FRONT;
    tokens[slot].userData.walk(false);
    tokens[slot].scale.setScalar(sizeOf(slot));
  }

  // ---- chuyển động ----
  const sizeOf = (slot) => (slot === active ? 1.2 : 0.95); // người đang đi to hơn hẳn
  const FRONT = Math.PI / 4; // quay mặt về phía người xem
  /** Tới nơi: quay mặt ra, nhún nhảy một cái cho vui. Không ai phải chờ. */
  function arrive(slot) {
    const { figure, walk } = tokens[slot].userData, g = tokens[slot], id = slides[slot];
    walk(false);
    const from = g.rotation.y, turn = angleDelta(from, FRONT);
    animate(0.42, (t) => {
      if (slides[slot] === id) g.rotation.y = from + turn * smooth(t);
      figure.position.y = Math.sin(t * Math.PI) * 0.16;
    });
  }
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
    highlight([path.at(-1)]); board.setTarget(path.at(-1)); // chỉ nơi sắp đáp xuống là sáng
    g.userData.walk(true);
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
    highlight([]); board.setTarget(null);
    settle(slot);
    arrive(slot);
  }

  function setTile(index, state) {
    const mesh = board.setTile(index, state);
    renderer.shadowMap.needsUpdate = true;
    if (!mesh) return;
    mesh.scale.setScalar(0.01);
    animate(0.5, (t) => mesh.scale.setScalar(Math.max(0.01, 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2)));
  }

  /** Nắm giấy màu bung lên từ công trình ở ô `index`. */
  const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i * Math.PI) / 5), Math.cos((i * Math.PI) / 5)).multiplyScalar(i % 2 ? 0.05 : 0.11)));
  const scrap = new THREE.ShapeGeometry(star);
  const burst = (index, color) => sparkle(onTile(index, 0, -0.53), color, 12);
  function sparkle(at, color, count) {
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const bits = Array.from({ length: count }, (_, i) => {
      const m = new THREE.Mesh(scrap, material);
      const a = (i / count) * Math.PI * 2, far = 0.45 + Math.random() * 0.45;
      m.userData = { x: Math.cos(a) * far, z: Math.sin(a) * far, up: 0.7 + Math.random() * 0.8 };
      scene.add(m);
      return m;
    });
    animate(0.8, (t) => {
      for (const m of bits) {
        const { x, z, up } = m.userData, out = 1 - (1 - t) ** 2;
        m.position.set(at.x + x * out, TILE_H + 0.2 + Math.sin(t * Math.PI) * up, at.z + z * out);
        m.rotation.set(-0.5, FRONT, t * 6);
        m.scale.setScalar(Math.max(0.01, 1 - t * t));
      }
    }).then(() => { bits.forEach((m) => scene.remove(m)); material.dispose(); });
  }

  // ---- khung hình: bàn cờ luôn vừa khít màn hình, camera không đổi góc ----
  const top = REACH * Math.sin(ELEVATION) + 0.95;
  const bottom = REACH * Math.sin(ELEVATION) + 0.5;
  let sharpness = 2.5;
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, sharpness));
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

  // ---- chọn ô hoặc đang bay: cả cảnh tối đi, chỉ các ô cần nhìn còn sáng ----
  const DARK = 0.3;
  let light = 1, wanted = 1;
  function highlight(indices) {
    wanted = indices.length ? DARK : 1;
    if (indices.length) { board.highlight(indices); board.setLight(light); } // khi sáng lại thì giữ các ô cũ tới lúc xong
  }
  function dimming(dt) {
    if (light === wanted) return;
    light = wanted < light ? Math.max(wanted, light - dt * 2.8) : Math.min(wanted, light + dt * 2.8);
    sky.intensity = 2.15 * light; sun.intensity = 1.65 * light;
    water.color.set('#4F7F8C').multiplyScalar(light); scene.background.copy(water.color);
    board.setLight(light); keepBright(light);
    if (light === 1) board.highlight([]);
  }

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

  // ---- khung cảnh chuyển động nhẹ, tự bớt trên máy yếu ----
  let calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let slow = 0, seen = 0, cuts = 0, life = 0;
  function scenery(seconds) {
    bamboo.userData.sway(seconds);
    clouds.userData.move(seconds);
    lamps.forEach((l, i) => { l.rotation.z = Math.sin(seconds * 1.1 + i * 2) * 0.07; });
    koi.forEach((k, i) => {
      const a = -seconds * (0.16 + i * 0.03) + i * 2.1, r = 1.2 + i * 0.27;
      k.position.set(Math.cos(a) * r, 0.13, Math.sin(a) * r); k.rotation.y = -a + Math.PI;
    });
    ripples.forEach((m, i) => { const t = (seconds * 0.16 + i * 0.5) % 1; m.scale.setScalar(0.5 + t * 1.45); m.material.opacity = 0.4 * Math.sin(t * Math.PI); });
    board.turnWheel(seconds * 0.22);
  }
  scenery(0);
  /** Đo lúc đang có chuyển động: chậm kéo dài thì bỏ cảnh động trước, rồi giảm độ nét. */
  function watchSpeed(gap) {
    if (cuts > 1 || gap > 0.2) return;
    seen++; if (gap > 0.024) slow++;
    if (seen < 150) return;
    if (slow > 90) { if (!cuts++) calm = true; else { renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); sharpness = 1.5; } }
    seen = slow = 0;
  }

  const timer = new THREE.Timer();
  let frame = 0;
  renderer.setAnimationLoop((now) => {
    // đứng yên thì vẽ nửa số khung hình cho đỡ tốn pin
    if (!running.size && frame++ % 2) return;
    timer.update(now);
    const gap = timer.getDelta(), dt = Math.min(gap, 0.05) * (api.frozen ? 0 : api.timeScale);
    if (running.size && !document.hidden) watchSpeed(gap);
    if (running.size) renderer.shadowMap.needsUpdate = true;
    for (const a of [...running]) {
      a.time += dt;
      const t = Math.min(1, a.time / a.duration);
      a.step(t);
      if (t === 1) { running.delete(a); a.resolve(); }
    }
    const p = tokens[active].position;
    marker.position.set(p.x, p.y + 1.28 + tokens[active].userData.figure.position.y + Math.sin(now / 260) * 0.07, p.z);
    marker.rotation.y = now / 700;
    life += Math.min(gap, 0.05) * (api.frozen ? 0 : 1);
    tokens.forEach((t, i) => { if (t.visible) t.userData.pose(life, dt, i === active); });
    dimming(Math.min(gap, 0.05));
    if (!calm) scenery(life);
    board.animate(now / 1000);
    renderer.render(scene, camera);
  });

  Object.assign(api, {
    camera, renderer, tokens, dice: dice.dice, setTile, placeToken, setCharacter,
    burst,
    /** Bỏ mọi chuyển động đang dở, trước khi đặt lại cả ván. */
    halt() { running.clear(); highlight([]); board.setTarget(null); },
    async rollDice(values) {
      await dice.roll(values, animate);
      const [a, b] = dice.dice.map((d) => d.position);
      sparkle({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, '#FFC63D', 9);
    },
    /** Người thắng nhảy mừng. */
    cheer(slots) {
      for (const s of slots) animate(3.2, (t) => { tokens[s].userData.figure.position.y = Math.abs(Math.sin(t * Math.PI * 7)) * 0.4 * (1 - t * 0.4); tokens[s].userData.figure.rotation.y = smooth(t) * Math.PI * 4; }).then(() => { tokens[s].userData.figure.rotation.y = 0; });
    },
    async moveToken(slot, path, onStep) {
      leave(slot);
      tokens[slot].userData.walk(true);
      for (const [i, index] of path.entries()) {
        if (i === path.length - 1) { standing[slot] = index; settle(slot); } // nhường chỗ trước khi quân đáp xuống
        await hop(slot, standing[slot] == null ? slotPosition(index) : spot(slot), PACE.hop / 1000, tokens[slot].userData.hop);
        onStep?.(index);
      }
      arrive(slot);
    },
    flyToken: fly,
    highlight,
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
