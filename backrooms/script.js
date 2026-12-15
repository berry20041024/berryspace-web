'use strict';
/* 後室 Level 0 — 3D 第一人稱射擊
   材質：ambientCG CC0（見 CREDITS.md）；音效與模型皆程式生成。 */
(function () {
if (typeof THREE === 'undefined') {
  document.getElementById('load-error').classList.remove('hidden');
  document.getElementById('screen-menu').classList.add('hidden');
  return;
}
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

/* ---------------- 資料 ---------------- */
const WEAPONS = {
  rifle:   { name:'步槍',   desc:'全自動，均衡可靠，後室探索的標準配備。',
             damage:16, interval:0.11, mag:30, reserve:180, reload:1.6, pellets:1, spread:0.016, auto:true,  kick:0.02 },
  shotgun: { name:'霰彈槍', desc:'近距離一發入魂，實體貼臉時的救命稻草。',
             damage:11, interval:0.85, mag:6,  reserve:42,  reload:2.4, pellets:8, spread:0.055, auto:false, kick:0.085 },
  sniper:  { name:'狙擊槍', desc:'一槍斃命多數實體，但射速慢、彈匣小。',
             damage:150, interval:1.4, mag:5,  reserve:30,  reload:2.6, pellets:1, spread:0.001, auto:false, kick:0.13 },
  pistol:  { name:'手槍',   desc:'副武器，彈藥充足，關鍵時刻的備案。',
             damage:22, interval:0.28, mag:12, reserve:96,  reload:1.2, pellets:1, spread:0.012, auto:false, kick:0.035 }
};
const GEARS = {
  almond:     { name:'杏仁水補給包', desc:'起始杏仁水 +2 瓶。杏仁的香氣能讓你保持清醒。' },
  armor:      { name:'防護背心',     desc:'受到的傷害減少 30%。' },
  flashlight: { name:'強力手電筒',   desc:'更亮更遠的光束，笑面人（Smiler）畏光，靠近速度變慢。' }
};
const ENEMY_TYPES = {
  bacteria: { name:'細菌', hp:130, speed:2.1, damage:18, score:150, radius:0.55, range:1.7, atkCd:1.0 },
  hound:    { name:'獵犬', hp:55,  speed:4.3, damage:10, score:100, radius:0.5,  range:1.5, atkCd:0.7 },
  smiler:   { name:'笑面人', hp:90, speed:1.7, damage:14, score:250, radius:0.5, range:11, atkCd:2.2, ranged:true }
};

/* ---------------- 設定 / 裝備（localStorage） ---------------- */
function loadJSON(key, fallback) {
  try { return Object.assign({}, fallback, JSON.parse(localStorage.getItem(key) || '{}')); }
  catch (e) { return Object.assign({}, fallback); }
}
const SETTINGS_VERSION = 2;
const rawSettings = (() => {
  try { return JSON.parse(localStorage.getItem('backrooms-fps-settings') || 'null'); }
  catch (e) { return null; }
})();
const settings = loadJSON('backrooms-fps-settings',
  { sens:1, master:0.8, sfx:0.9, fov:75, quality:'medium', invertY:false, v:SETTINGS_VERSION });
// 舊版設定可能存了錯誤的反轉狀態（導致一進遊戲方向相反）：遷移時重置為不反轉
if (!rawSettings || rawSettings.v !== SETTINGS_VERSION) {
  settings.invertY = false;
  settings.v = SETTINGS_VERSION;
}
settings.invertY = settings.invertY === true;   // 只認真正的 boolean，避免字串/數字誤判
settings.sens = clamp(+settings.sens || 1, 0.3, 3);
settings.fov = clamp(+settings.fov || 75, 60, 100);
const loadout = loadJSON('backrooms-fps-loadout',
  { weapon:'rifle', gear:'almond', almond:1 });
if (!WEAPONS[loadout.weapon] || loadout.weapon === 'pistol') loadout.weapon = 'rifle';
if (!GEARS[loadout.gear]) loadout.gear = 'almond';
loadout.almond = clamp(loadout.almond | 0, 0, 3);
const saveSettings = () => localStorage.setItem('backrooms-fps-settings', JSON.stringify(settings));
saveSettings();   // 立即寫回遷移/正規化後的設定
const saveLoadout  = () => localStorage.setItem('backrooms-fps-loadout', JSON.stringify(loadout));

/* ---------------- 音效（WebAudio 程序生成） ---------------- */
const AudioSys = {
  ctx:null, master:null, sfxGain:null, humNodes:null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = settings.master;
    this.master.connect(this.ctx.destination);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = settings.sfx;
    this.sfxGain.connect(this.master);
  },
  applyVolume() {
    if (!this.ctx) return;
    this.master.gain.value = settings.master;
    this.sfxGain.gain.value = settings.sfx;
  },
  noiseBuffer() {
    if (this._nb) return this._nb;
    const len = this.ctx.sampleRate * 1;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return (this._nb = buf);
  },
  burst(dur, freq, gain, type) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuffer();
    const f = this.ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfxGain);
    src.start(t); src.stop(t + dur + 0.02);
  },
  tone(freq, dur, gain, type, slideTo) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  },
  shoot(kind) {
    // 低頻衝擊（正弦下掃）+ 噪聲爆裂，打擊感來源
    if (kind === 'shotgun') { this.burst(0.4, 800, 1.0); this.tone(75, 0.32, 0.85, 'sine', 34); this.tone(120, 0.2, 0.5, 'triangle', 45); }
    else if (kind === 'sniper') { this.burst(0.45, 1400, 0.95); this.tone(95, 0.42, 0.8, 'sine', 32); this.tone(160, 0.3, 0.5, 'triangle', 50); }
    else if (kind === 'pistol') { this.burst(0.16, 2000, 0.6); this.tone(130, 0.14, 0.5, 'sine', 48); }
    else { this.burst(0.13, 2400, 0.55); this.tone(150, 0.11, 0.45, 'sine', 55); }
  },
  dryFire() { this.tone(1200, 0.05, 0.15, 'square'); },
  reload() { this.burst(0.06, 3000, 0.25, 'bandpass');
             setTimeout(() => this.burst(0.06, 2000, 0.3, 'bandpass'), 350);
             setTimeout(() => this.burst(0.08, 3500, 0.35, 'bandpass'), 800); },
  hit()  { this.burst(0.07, 1100, 0.4, 'bandpass'); this.tone(210, 0.09, 0.4, 'triangle', 90); this.tone(950, 0.05, 0.14, 'square'); },
  kill() { this.tone(520, 0.2, 0.35, 'sawtooth', 110); this.burst(0.35, 500, 0.6); this.tone(70, 0.3, 0.6, 'sine', 36); },
  hurt() { this.tone(110, 0.25, 0.55, 'sawtooth', 60); this.burst(0.2, 500, 0.4); },
  pickup() { this.tone(660, 0.12, 0.25, 'sine'); setTimeout(() => this.tone(990, 0.16, 0.25, 'sine'), 90); },
  drink() { this.burst(0.4, 800, 0.2, 'bandpass'); this.tone(440, 0.3, 0.15, 'sine', 660); },
  warn() { this.burst(0.7, 1400, 0.22, 'bandpass'); this.tone(196, 0.7, 0.2, 'sawtooth', 185); },
  enemyShoot() { this.tone(880, 0.3, 0.2, 'sawtooth', 220); },
  wave() { this.tone(98, 1.1, 0.4, 'sawtooth', 92); this.burst(1.0, 400, 0.25); },
  startHum() {
    if (!this.ctx || this.humNodes) return;
    const g = this.ctx.createGain(); g.gain.value = 0.016; g.connect(this.master);
    const o1 = this.ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 120;
    const o2 = this.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 60;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.13;
    const lfoG = this.ctx.createGain(); lfoG.gain.value = 0.006;
    lfo.connect(lfoG); lfoG.connect(g.gain);
    o1.connect(f); o2.connect(f); f.connect(g);
    o1.start(); o2.start(); lfo.start();
    this.humNodes = { g, o1, o2, lfo };
  },
  setHumLevel(v) { if (this.humNodes) this.humNodes.g.gain.value = v; }
};

/* ---------------- Three.js 場景 ---------------- */
const canvas = $('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:'high-performance' });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a2105);
scene.fog = new THREE.FogExp2(0x3a2f0a, 0.03);
const camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.08, 120);
scene.add(camera);

function applyQuality() {
  const dpr = window.devicePixelRatio || 1;
  const cap = settings.quality === 'low' ? 1 : settings.quality === 'high' ? 2 : 1.5;
  renderer.setPixelRatio(Math.min(dpr, cap));
  renderer.shadowMap.enabled = settings.quality === 'high';
  onResize();
}
function onResize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = settings.fov;
  camera.updateProjectionMatrix();
}
addEventListener('resize', onResize);

const texLoader = new THREE.TextureLoader();
function loadTex(url, rx, ry) {
  const t = texLoader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const CELL = 5.2, GRID = 18, WALL_H = 4.6;   // 大格子 + 高天花板：大房間感
const wallTex = loadTex(window.BACKROOM_TEX.wallpaper, 2.6, 2.3);
const carpetTex = loadTex(window.BACKROOM_TEX.carpet, GRID, GRID);
const ceilTex = loadTex(window.BACKROOM_TEX.ceiling, GRID, GRID);
const wallMat = new THREE.MeshStandardMaterial({ map:wallTex, roughness:0.94 });
const floorMat = new THREE.MeshStandardMaterial({ map:carpetTex, roughness:1 });
const ceilMat = new THREE.MeshStandardMaterial({ map:ceilTex, roughness:0.95 });

scene.add(new THREE.HemisphereLight(0xfff2c0, 0x4a3a10, 0.85));
scene.add(new THREE.AmbientLight(0xffe9a8, 0.35));
const poolLights = [];
for (let i = 0; i < 6; i++) {
  const p = new THREE.PointLight(0xfff0b8, 20, 24, 1.8);
  scene.add(p); poolLights.push(p);
}
const flashlight = new THREE.SpotLight(0xfff6d8, 0, 30, 0.55, 0.45, 1.2);
camera.add(flashlight);
flashlight.position.set(0.15, -0.1, 0.1);
flashlight.target.position.set(0, 0, -6);
camera.add(flashlight.target);

/* ---------------- 迷宮生成 ---------------- */
let mazeGroup = null, wallBoxes = [], lightPanels = [], flickerPanels = [];
function generateMaze() {
  if (mazeGroup) { scene.remove(mazeGroup); }
  mazeGroup = new THREE.Group();
  wallBoxes = []; lightPanels = []; flickerPanels = [];
  // 遞迴回溯迷宮
  const visited = Array.from({ length:GRID }, () => Array(GRID).fill(false));
  const walls = Array.from({ length:GRID }, () =>
    Array.from({ length:GRID }, () => ({ n:true, s:true, e:true, w:true })));
  const stack = [[0, 0]]; visited[0][0] = true;
  const dirs = [[0,-1,'n','s'],[0,1,'s','n'],[1,0,'e','w'],[-1,0,'w','e']];
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = dirs.filter(([dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < GRID && ny < GRID && !visited[ny][nx];
    });
    if (!opts.length) { stack.pop(); continue; }
    const [dx, dy, a, b] = opts[(Math.random() * opts.length) | 0];
    walls[y][x][a] = false; walls[y + dy][x + dx][b] = false;
    visited[y + dy][x + dx] = true;
    stack.push([x + dx, y + dy]);
  }
  // 大量打通內牆：寬走廊、少死路，空間開闊（外圈邊界保留）
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    if (x < GRID - 1 && Math.random() < 0.42) { walls[y][x].e = false; walls[y][x + 1].w = false; }
    if (y < GRID - 1 && Math.random() < 0.42) { walls[y][x].s = false; walls[y + 1][x].n = false; }
  }
  // 挖出數間大房間（2×2 ~ 4×3 格全打通）
  const carveRoom = (rx, ry, rw, rh) => {
    for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) {
      if (x < rx + rw - 1) { walls[y][x].e = false; walls[y][x + 1].w = false; }
      if (y < ry + rh - 1) { walls[y][x].s = false; walls[y + 1][x].n = false; }
    }
  };
  for (let i = 0; i < 7; i++) {
    const rw = 2 + ((Math.random() * 3) | 0), rh = 2 + ((Math.random() * 2) | 0);
    carveRoom((Math.random() * (GRID - rw)) | 0, (Math.random() * (GRID - rh)) | 0, rw, rh);
  }
  carveRoom(0, 0, 3, 3);   // 出生區保證開闊，不被牆包住
  const half = GRID * CELL / 2;
  const segs = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const cx = x * CELL - half + CELL / 2, cz = y * CELL - half + CELL / 2;
    if (walls[y][x].n) segs.push([cx, cz - CELL / 2, 0]);
    if (walls[y][x].w) segs.push([cx - CELL / 2, cz, 1]);
    if (y === GRID - 1 && walls[y][x].s) segs.push([cx, cz + CELL / 2, 0]);
    if (x === GRID - 1 && walls[y][x].e) segs.push([cx + CELL / 2, cz, 1]);
  }
  const wallGeo = new THREE.BoxGeometry(CELL + 0.3, WALL_H, 0.3);
  const inst = new THREE.InstancedMesh(wallGeo, wallMat, segs.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(),
        e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  segs.forEach(([x, z, rot], i) => {
    e.set(0, rot ? Math.PI / 2 : 0, 0); q.setFromEuler(e);
    v.set(x, WALL_H / 2, z);
    m.compose(v, q, s); inst.setMatrixAt(i, m);
    const hw = rot ? 0.15 : CELL / 2 + 0.15, hd = rot ? CELL / 2 + 0.15 : 0.15;
    wallBoxes.push({ minX:x - hw, maxX:x + hw, minZ:z - hd, maxZ:z + hd });
  });
  mazeGroup.add(inst);
  // 地板 / 天花板
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(GRID * CELL, GRID * CELL), floorMat);
  floor.rotation.x = -Math.PI / 2; mazeGroup.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(GRID * CELL, GRID * CELL), ceilMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.y = WALL_H; mazeGroup.add(ceil);
  // 日光燈面板
  const panelGeo = new THREE.BoxGeometry(2.3, 0.07, 0.7);
  const panelMat = new THREE.MeshBasicMaterial({ color:0xfff6cf });
  const spots = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++)
    if ((x + y) % 2 === 0 && Math.random() < 0.85)
      spots.push([x * CELL - half + CELL / 2, y * CELL - half + CELL / 2]);
  const panels = new THREE.InstancedMesh(panelGeo, panelMat, spots.length);
  spots.forEach(([x, z], i) => {
    e.set(0, (i % 2) * Math.PI / 2, 0); q.setFromEuler(e);
    v.set(x, WALL_H - 0.05, z); m.compose(v, q, s);
    panels.setMatrixAt(i, m);
    lightPanels.push({ x, z });
  });
  mazeGroup.add(panels);
  // 少數獨立閃爍燈
  for (let i = 0; i < 10; i++) {
    const p = spots[(Math.random() * spots.length) | 0];
    const mesh = new THREE.Mesh(panelGeo,
      new THREE.MeshBasicMaterial({ color:0xfff6cf }));
    mesh.position.set(p[0], WALL_H - 0.09, p[1]);
    mazeGroup.add(mesh);
    flickerPanels.push({ mesh, phase:Math.random() * 100 });
  }
  scene.add(mazeGroup);
}
function cellCenter(cx, cy) {
  const half = GRID * CELL / 2;
  return [cx * CELL - half + CELL / 2, cy * CELL - half + CELL / 2];
}
function collide(pos, radius) {
  for (const b of wallBoxes) {
    const nx = clamp(pos.x, b.minX, b.maxX), nz = clamp(pos.z, b.minZ, b.maxZ);
    const dx = pos.x - nx, dz = pos.z - nz, d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        pos.x = nx + dx / d * radius; pos.z = nz + dz / d * radius;
      } else {
        const pushL = pos.x - b.minX, pushR = b.maxX - pos.x,
              pushU = pos.z - b.minZ, pushD = b.maxZ - pos.z;
        const min = Math.min(pushL, pushR, pushU, pushD);
        if (min === pushL) pos.x = b.minX - radius;
        else if (min === pushR) pos.x = b.maxX + radius;
        else if (min === pushU) pos.z = b.minZ - radius;
        else pos.z = b.maxZ + radius;
      }
    }
  }
}
function rayWallDist(origin, dir, maxDist) {
  let best = maxDist;
  for (const b of wallBoxes) {
    let tmin = 0, tmax = best;
    // X slab
    if (Math.abs(dir.x) < 1e-8) { if (origin.x < b.minX || origin.x > b.maxX) continue; }
    else {
      let t1 = (b.minX - origin.x) / dir.x, t2 = (b.maxX - origin.x) / dir.x;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (Math.abs(dir.z) < 1e-8) { if (origin.z < b.minZ || origin.z > b.maxZ) continue; }
    else {
      let t1 = (b.minZ - origin.z) / dir.z, t2 = (b.maxZ - origin.z) / dir.z;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (origin.y < 0 || origin.y > WALL_H) {
      // 射線高度超出牆面時檢查 y 交點
      const ty = dir.y > 0 ? (WALL_H - origin.y) / dir.y : (0 - origin.y) / dir.y;
      if (tmin < ty) continue;
    }
    if (tmin > 0 && tmin < best) best = tmin;
  }
  return best;
}

/* ---------------- 槍械模型（程式生成） ---------------- */
const gunGroup = new THREE.Group();
camera.add(gunGroup);
gunGroup.position.set(0.26, -0.24, -0.55);
let muzzle = null, muzzleFlash = null, muzzleLight = null;
function buildGun(kind) {
  while (gunGroup.children.length) gunGroup.remove(gunGroup.children[0]);
  const dark = new THREE.MeshStandardMaterial({ color:0x2b2b30, roughness:0.55, metalness:0.55 });
  const grip = new THREE.MeshStandardMaterial({ color:0x4a3a20, roughness:0.85 });
  const add = (geo, mat, x, y, z, rx) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z); if (rx) mesh.rotation.x = rx;
    gunGroup.add(mesh); return mesh;
  };
  const L = kind === 'sniper' ? 0.95 : kind === 'shotgun' ? 0.8 : kind === 'pistol' ? 0.34 : 0.72;
  add(new THREE.BoxGeometry(0.07, 0.11, L * 0.62), dark, 0, 0, -L * 0.28);            // 機身
  add(new THREE.CylinderGeometry(0.022, 0.022, L * 0.45, 10), dark, 0, 0.025, -L * 0.78)
    .rotation.x = Math.PI / 2;                                                          // 槍管
  add(new THREE.BoxGeometry(0.055, 0.16, 0.09), grip, 0, -0.12, -L * 0.12, 0.25);       // 握把
  if (kind !== 'pistol') {
    add(new THREE.BoxGeometry(0.06, 0.2, 0.1), dark, 0, -0.14, -L * 0.38, 0.12);        // 彈匣
    add(new THREE.BoxGeometry(0.06, 0.09, 0.24), grip, 0, -0.02, L * 0.16);             // 槍托
  }
  if (kind === 'sniper') {
    add(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 12), dark, 0, 0.11, -L * 0.3)
      .rotation.x = Math.PI / 2;                                                        // 瞄準鏡
  } else if (kind === 'shotgun') {
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 10), grip, 0, -0.045, -L * 0.72)
      .rotation.x = Math.PI / 2;                                                        // 泵動護木
  } else {
    add(new THREE.BoxGeometry(0.02, 0.05, 0.02), dark, 0, 0.085, -L * 0.55);           // 準星
  }
  muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.025, -L * 1.02);
  gunGroup.add(muzzle);
  muzzleFlash = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34),
    new THREE.MeshBasicMaterial({ color:0xffd76b, transparent:true, opacity:0,
      blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide }));
  muzzleFlash.position.copy(muzzle.position);
  gunGroup.add(muzzleFlash);
  muzzleLight = new THREE.PointLight(0xffc95e, 0, 9, 2);
  muzzleLight.position.copy(muzzle.position);
  gunGroup.add(muzzleLight);
}

/* ---------------- 敵人模型（程式生成） ---------------- */
const MAT = {
  black: new THREE.MeshStandardMaterial({ color:0x0a0a0c, roughness:0.9 }),
  hound: new THREE.MeshStandardMaterial({ color:0x3d2c1c, roughness:1 }),
  glowEye: new THREE.MeshBasicMaterial({ color:0xfffbe8 }),
  glowSmile: new THREE.MeshBasicMaterial({ color:0xffffff })
};
function buildEnemyMesh(type) {
  const g = new THREE.Group();
  const parts = [];
  const add = (geo, mat, x, y, z, rx, rz) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (rx) mesh.rotation.x = rx;
    if (rz) mesh.rotation.z = rz;
    g.add(mesh); parts.push(mesh); return mesh;
  };
  if (type === 'bacteria') {
    // 高瘦線框感的黑色人形
    add(new THREE.CylinderGeometry(0.09, 0.16, 1.5, 7), MAT.black, 0, 1.35, 0);
    add(new THREE.SphereGeometry(0.21, 10, 8), MAT.black, 0, 2.35, 0).scale.y = 1.35;
    add(new THREE.CylinderGeometry(0.035, 0.03, 1.5, 6), MAT.black, -0.42, 1.25, 0, 0, 0.28);
    add(new THREE.CylinderGeometry(0.035, 0.03, 1.5, 6), MAT.black, 0.42, 1.25, 0, 0, -0.28);
    add(new THREE.CylinderGeometry(0.045, 0.035, 1.15, 6), MAT.black, -0.16, 0.55, 0, 0, 0.1);
    add(new THREE.CylinderGeometry(0.045, 0.035, 1.15, 6), MAT.black, 0.16, 0.55, 0, 0, -0.1);
    add(new THREE.SphereGeometry(0.035, 8, 8), MAT.glowEye, -0.08, 2.42, 0.18);
    add(new THREE.SphereGeometry(0.035, 8, 8), MAT.glowEye, 0.08, 2.42, 0.18);
  } else if (type === 'hound') {
    // 四肢著地的獵犬
    add(new THREE.BoxGeometry(0.55, 0.55, 1.25), MAT.hound, 0, 0.72, 0);
    add(new THREE.BoxGeometry(0.42, 0.42, 0.55), MAT.hound, 0, 0.88, 0.85);
    add(new THREE.BoxGeometry(0.3, 0.22, 0.4), MAT.hound, 0, 0.74, 1.25);
    [[-0.2, 0.45], [0.2, 0.45], [-0.2, -0.45], [0.2, -0.45]].forEach(([x, z]) =>
      add(new THREE.CylinderGeometry(0.07, 0.05, 0.72, 7), MAT.hound, x, 0.36, z));
    add(new THREE.SphereGeometry(0.045, 8, 8),
      new THREE.MeshBasicMaterial({ color:0xff3322 }), -0.12, 0.95, 1.13);
    add(new THREE.SphereGeometry(0.045, 8, 8),
      new THREE.MeshBasicMaterial({ color:0xff3322 }), 0.12, 0.95, 1.13);
  } else {
    // 笑面人：黑暗中的發光雙眼與笑容
    add(new THREE.CylinderGeometry(0.34, 0.5, 1.9, 10),
      new THREE.MeshStandardMaterial({ color:0x050505, roughness:1, transparent:true, opacity:0.92 }),
      0, 1.05, 0);
    add(new THREE.SphereGeometry(0.3, 12, 10), MAT.black, 0, 2.15, 0);
    add(new THREE.SphereGeometry(0.055, 8, 8), MAT.glowEye, -0.12, 2.24, 0.26);
    add(new THREE.SphereGeometry(0.055, 8, 8), MAT.glowEye, 0.12, 2.24, 0.26);
    const smile = add(new THREE.TorusGeometry(0.16, 0.028, 8, 20, Math.PI), MAT.glowSmile,
      0, 2.06, 0.26);
    smile.rotation.z = Math.PI;
    add(new THREE.CylinderGeometry(0.05, 0.04, 1.3, 6), MAT.black, -0.48, 1.15, 0, 0, 0.35);
    add(new THREE.CylinderGeometry(0.05, 0.04, 1.3, 6), MAT.black, 0.48, 1.15, 0, 0, -0.35);
  }
  return { group:g, parts };
}

/* ---------------- 遊戲狀態 ---------------- */
const G = {
  state:'menu',           // menu | equip | settings | playing | paused | dead
  settingsFrom:'menu',
  hp:100, maxHp:100, almond:0,
  wave:0, score:0, kills:0,
  enemies:[], pickups:[], projectiles:[], tracers:[],
  spawnQueue:0, spawnTimer:0, waveState:'idle', waveTimer:0,
  weapons:{}, current:'rifle', fireCd:0, reloadTimer:0,
  yaw:0, pitch:0, recoil:0, gunKick:0, bloom:0, bobT:0, shake:0,
  velY:0, onGround:true, particles:[],
  keys:{}, firing:false, joyX:0, joyY:0, sprintTouch:false,
  warnCd:0, msgTimer:0, time:0
};
const playerPos = new THREE.Vector3(0, 1.62, 0);
const raycaster = new THREE.Raycaster();

function resetWeapons() {
  G.weapons = {};
  [loadout.weapon, 'pistol'].forEach(k => {
    G.weapons[k] = { mag:WEAPONS[k].mag, reserve:WEAPONS[k].reserve };
  });
  G.current = loadout.weapon;
  buildGun(G.current);
}
function startGame() {
  generateMaze();
  for (const e of G.enemies) scene.remove(e.mesh.group);
  for (const p of G.pickups) scene.remove(p.mesh);
  for (const p of G.projectiles) scene.remove(p.mesh);
  G.enemies = []; G.pickups = []; G.projectiles = []; G.tracers = [];
  for (const pt of G.particles) scene.remove(pt.points); G.particles = [];
  const [sx, sz] = cellCenter(1, 1);
  playerPos.set(sx, 1.62, sz);
  G.yaw = Math.PI * 0.75; G.pitch = 0;
  G.hp = G.maxHp = 100;
  G.almond = loadout.almond + (loadout.gear === 'almond' ? 2 : 0);
  G.wave = 0; G.score = 0; G.kills = 0;
  G.fireCd = 0; G.reloadTimer = 0; G.firing = false;
  G.velY = 0; G.onGround = true; G.recoil = 0; G.gunKick = 0; G.bloom = 0;
  flashlight.intensity = loadout.gear === 'flashlight' ? 60 : 22;
  flashlight.distance = loadout.gear === 'flashlight' ? 42 : 26;
  resetWeapons();
  G.state = 'playing';
  showScreen(null);
  $('hud').classList.remove('hidden');
  if (IS_TOUCH) $('touch-controls').classList.remove('hidden');
  else lockPointer();
  AudioSys.init(); AudioSys.startHum(); AudioSys.setHumLevel(0.02);
  nextWave();
  updateHUD();
  showMessage('實體正在靠近……活下去。');
}
function nextWave() {
  G.wave++;
  G.spawnQueue = 4 + G.wave * 2;
  G.spawnTimer = 1.2;
  G.waveState = 'spawning';
  const banner = $('wave-banner');
  banner.textContent = '第 ' + G.wave + ' 波';
  banner.classList.remove('hidden');
  setTimeout(() => banner.classList.add('hidden'), 2400);
  AudioSys.wave();
  updateHUD();
}
function pickEnemyType() {
  const r = Math.random();
  if (G.wave >= 3 && r < 0.22) return 'smiler';
  if (G.wave >= 2 && r < 0.55) return 'hound';
  return 'bacteria';
}
function spawnEnemy() {
  let x = 0, z = 0, ok = false;
  for (let i = 0; i < 40 && !ok; i++) {
    const cx = (Math.random() * GRID) | 0, cy = (Math.random() * GRID) | 0;
    [x, z] = cellCenter(cx, cy);
    const d = Math.hypot(x - playerPos.x, z - playerPos.z);
    ok = d > 14 && d < 34;
  }
  const type = pickEnemyType();
  const base = ENEMY_TYPES[type];
  const hpScale = 1 + (G.wave - 1) * 0.18;
  const mesh = buildEnemyMesh(type);
  mesh.group.position.set(x, 0, z);
  scene.add(mesh.group);
  mesh.parts.forEach(part => { part.material = part.material.clone(); });
  const enemy = {
    type, mesh, hp:base.hp * hpScale, maxHp:base.hp * hpScale, kx:0, kz:0,
    speed:base.speed * rand(0.9, 1.1) * (1 + Math.min(0.35, G.wave * 0.02)),
    damage:base.damage, score:base.score, radius:base.radius,
    range:base.range, atkCd:0, flash:0, walkT:rand(0, 9), dead:false
  };
  mesh.parts.forEach(p => { p.userData.enemy = enemy; });
  G.enemies.push(enemy);
}
function dropPickup(x, z) {
  const r = Math.random();
  if (r > 0.42) return;
  const kind = r < 0.22 ? 'almond' : 'ammo';
  const g = new THREE.Group();
  if (kind === 'almond') {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 12),
      new THREE.MeshStandardMaterial({ color:0xf5ead0, roughness:0.3,
        emissive:0x8a6d2a, emissiveIntensity:0.55 }));
    bottle.position.y = 0.35; g.add(bottle);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10),
      new THREE.MeshStandardMaterial({ color:0xc9a93c, roughness:0.4 }));
    cap.position.y = 0.6; g.add(cap);
  } else {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.3),
      new THREE.MeshStandardMaterial({ color:0x556b2f, roughness:0.7,
        emissive:0x2a3d12, emissiveIntensity:0.6 }));
    box.position.y = 0.3; g.add(box);
  }
  g.position.set(x, 0, z);
  scene.add(g);
  G.pickups.push({ kind, mesh:g, t:rand(0, 9) });
}

/* ---------------- 戰鬥 ---------------- */
function showMessage(text) {
  $('hud-message').textContent = text;
  G.msgTimer = 3;
}
function damagePlayer(amount) {
  if (G.state !== 'playing') return;
  if (loadout.gear === 'armor') amount *= 0.7;
  G.hp -= amount;
  G.shake = Math.min(0.5, G.shake + 0.22);
  $('damage-flash').style.opacity = 1;
  setTimeout(() => { $('damage-flash').style.opacity = G.hp < 30 ? 0.45 : 0; }, 140);
  AudioSys.hurt();
  updateHUD();
  if (G.hp <= 0) die();
}
function die() {
  G.state = 'dead';
  G.firing = false;
  if (document.pointerLockElement) document.exitPointerLock();
  $('hud').classList.add('hidden');
  $('touch-controls').classList.add('hidden');
  $('death-score').textContent = G.score;
  $('death-wave').textContent = G.wave;
  $('death-kills').textContent = G.kills;
  showScreen('screen-death');
  AudioSys.setHumLevel(0.008);
}
function tryFire() {
  const w = WEAPONS[G.current], st = G.weapons[G.current];
  if (G.fireCd > 0 || G.reloadTimer > 0) return;
  if (st.mag <= 0) { AudioSys.dryFire(); G.fireCd = 0.3; startReload(); return; }
  st.mag--;
  G.fireCd = w.interval;
  G.recoil = Math.min(0.16, G.recoil + w.kick);              // 視角上抬（逐漸回復）
  G.gunKick = Math.min(0.22, G.gunKick + w.kick * 1.7);      // 槍身後退/上跳
  G.bloom = Math.min(0.05, G.bloom + w.kick * 0.35);         // 準心擴散
  G.pitch = clamp(G.pitch + w.kick * 0.35, -1.45, 1.45);    // 部分後座力留在視角
  G.yaw += rand(-1, 1) * w.kick * 0.16;                      // 水平抖動
  G.shake = Math.min(0.35, G.shake + w.kick * 0.7);
  muzzleFlash.material.opacity = 0.95;
  muzzleFlash.rotation.z = rand(0, Math.PI);
  muzzleFlash.scale.setScalar(rand(0.9, 1.5) * (G.current === 'sniper' || G.current === 'shotgun' ? 1.5 : 1));
  muzzleLight.intensity = 26;
  AudioSys.shoot(G.current);
  const origin = camera.getWorldPosition(new THREE.Vector3());
  for (let i = 0; i < w.pellets; i++) {
    const sp = w.spread + G.bloom;
    const dir = new THREE.Vector3(
      rand(-sp, sp), rand(-sp, sp), -1).normalize()
      .applyQuaternion(camera.quaternion);
    shootRay(origin, dir, w.damage);
  }
  updateHUD();
}
function shootRay(origin, dir, damage) {
  const wallDist = rayWallDist(origin, dir, 80);
  raycaster.set(origin, dir);
  raycaster.far = wallDist;
  const meshes = [];
  for (const e of G.enemies) if (!e.dead) meshes.push(...e.mesh.parts);
  const hits = raycaster.intersectObjects(meshes, false);
  let endDist = wallDist;
  if (hits.length) {
    const enemy = hits[0].object.userData.enemy;
    endDist = hits[0].distance;
    hitEnemy(enemy, damage, dir, hits[0].point);
  } else if (wallDist < 80) {
    spawnParticles(origin.clone().add(dir.clone().multiplyScalar(wallDist)),
      0xd8c98d, 6, 1.6, 0.35);   // 彈著點塵霧
  }
  spawnTracer(origin, dir, endDist);
}
function spawnTracer(origin, dir, dist) {
  const from = muzzle.getWorldPosition(new THREE.Vector3());
  const to = origin.clone().add(dir.clone().multiplyScalar(dist));
  const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
    color:0xffe28a, transparent:true, opacity:0.75 }));
  scene.add(line);
  G.tracers.push({ line, life:0.06 });
}
function spawnParticles(at, color, count, speed, life) {
  const pos = new Float32Array(count * 3), vel = [];
  for (let i = 0; i < count; i++) {
    pos.set([at.x, at.y, at.z], i * 3);
    vel.push(new THREE.Vector3(rand(-1, 1), rand(-0.4, 1.1), rand(-1, 1))
      .normalize().multiplyScalar(speed * rand(0.4, 1.1)));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    color, size:0.09, transparent:true, opacity:0.95, depthWrite:false }));
  scene.add(points);
  G.particles.push({ points, vel, life, maxLife:life });
}
function hitEnemy(enemy, damage, dir, point) {
  if (enemy.dead) return;
  enemy.hp -= damage;
  enemy.flash = 0.12;
  if (dir) {   // 擊退（重型敵人抗性高）
    const kb = damage * 0.045 / (enemy.type === 'bacteria' ? 2.2 : 1);
    enemy.kx += dir.x * kb; enemy.kz += dir.z * kb;
  }
  if (point) spawnParticles(point, 0x2a2a2e, 8, 2.4, 0.45);
  const hm = $('hitmarker');
  hm.className = enemy.hp <= 0 ? 'kill' : '';
  hm.style.opacity = 1;
  setTimeout(() => { hm.style.opacity = 0; }, 90);
  if (enemy.hp <= 0) {
    enemy.dead = true;
    G.kills++;
    G.score += enemy.score;
    AudioSys.kill();
    G.shake = Math.min(0.4, G.shake + 0.12);
    const kp = enemy.mesh.group.position.clone(); kp.y = 1.3;
    spawnParticles(kp, 0x111114, 42, 4.2, 0.8);      // 擊殺碎裂
    spawnParticles(kp, 0xf7dc6f, 18, 3.0, 0.6);
    dropPickup(enemy.mesh.group.position.x, enemy.mesh.group.position.z);
    showMessage('擊殺' + ENEMY_TYPES[enemy.type].name + ' +' + enemy.score);
  } else AudioSys.hit();
  updateHUD();
}
function startReload() {
  const w = WEAPONS[G.current], st = G.weapons[G.current];
  if (G.reloadTimer > 0 || st.mag >= w.mag || st.reserve <= 0) return;
  G.reloadTimer = w.reload;
  AudioSys.reload();
  $('hud-reload').classList.remove('hidden');
}
function finishReload() {
  const w = WEAPONS[G.current], st = G.weapons[G.current];
  const need = w.mag - st.mag, take = Math.min(need, st.reserve);
  st.mag += take; st.reserve -= take;
  $('hud-reload').classList.add('hidden');
  updateHUD();
}
function switchWeapon(kind) {
  if (!G.weapons[kind] || kind === G.current || G.state !== 'playing') return;
  G.current = kind;
  G.reloadTimer = 0;
  $('hud-reload').classList.add('hidden');
  buildGun(kind);
  AudioSys.burst(0.06, 2500, 0.25, 'bandpass');
  updateHUD();
}
function drinkAlmond() {
  if (G.state !== 'playing') return;
  if (G.almond <= 0) { showMessage('沒有杏仁水了！'); return; }
  if (G.hp >= G.maxHp) { showMessage('血量已滿'); return; }
  G.almond--;
  G.hp = Math.min(G.maxHp, G.hp + 40);
  AudioSys.drink();
  showMessage('喝下杏仁水，回復 40 點血量');
  if (G.hp >= 30) $('damage-flash').style.opacity = 0;
  updateHUD();
}

/* ---------------- HUD ---------------- */
function updateHUD() {
  $('hud-wave').textContent = Math.max(1, G.wave);
  $('hud-score').textContent = G.score;
  $('hud-enemies').textContent =
    G.enemies.filter(e => !e.dead).length + G.spawnQueue;
  const pct = clamp(G.hp / G.maxHp * 100, 0, 100);
  $('hp-bar').style.width = pct + '%';
  $('hp-bar').className = G.hp < 30 ? 'low' : '';
  $('hp-text').textContent = Math.ceil(Math.max(0, G.hp));
  $('hud-almond-count').textContent = G.almond;
  const st = G.weapons[G.current];
  if (st) {
    $('hud-weapon').textContent = WEAPONS[G.current].name;
    $('hud-mag').textContent = st.mag;
    $('hud-mag').className = st.mag === 0 ? 'empty' : '';
    $('hud-reserve').textContent = st.reserve;
  }
}

/* ---------------- 主迴圈 ---------------- */
const clock = new THREE.Clock();
let menuT = 0;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  G.time += dt;
  // 閃爍燈
  for (const f of flickerPanels) {
    const n = Math.sin(G.time * 31 + f.phase) * Math.sin(G.time * 7.3 + f.phase * 2);
    f.mesh.material.color.setScalar(n > 0.55 ? 0.25 : 1).multiply(
      new THREE.Color(0xfff6cf));
  }
  if (G.state === 'playing') updateGame(dt);
  else if (G.state !== 'paused' && G.state !== 'dead') updateMenuCamera(dt);
  renderer.render(scene, camera);
}
function updateMenuCamera(dt) {
  menuT += dt * 0.055;
  const r = 13;
  camera.position.set(Math.cos(menuT) * r, 2.1 + Math.sin(menuT * 2.3) * 0.3,
    Math.sin(menuT) * r);
  camera.lookAt(Math.cos(menuT + 0.9) * r, 1.8, Math.sin(menuT + 0.9) * r);
  gunGroup.visible = false;
  placePoolLights(camera.position);
  if (Math.random() < dt * 0.5) flickerOverlay();
}
function flickerOverlay() {
  const o = $('flicker-overlay');
  o.style.opacity = rand(0.15, 0.5);
  setTimeout(() => { o.style.opacity = 0; }, rand(40, 130));
}
function placePoolLights(center) {
  const sorted = lightPanels
    .map(p => ({ p, d:(p.x - center.x) ** 2 + (p.z - center.z) ** 2 }))
    .sort((a, b) => a.d - b.d).slice(0, poolLights.length);
  sorted.forEach(({ p }, i) => {
    poolLights[i].position.set(p.x, WALL_H - 0.35, p.z);
    poolLights[i].intensity = 19 + Math.sin(G.time * 47 + i * 9) * 1.1;
  });
}
function updateGame(dt) {
  gunGroup.visible = true;
  // 移動
  const sprint = G.keys['ShiftLeft'] || G.keys['ShiftRight'] || G.sprintTouch;
  const speed = sprint ? 6.4 : 4.3;
  let mx = (G.keys['KeyD'] ? 1 : 0) - (G.keys['KeyA'] ? 1 : 0) + G.joyX;
  let mz = (G.keys['KeyS'] ? 1 : 0) - (G.keys['KeyW'] ? 1 : 0) + G.joyY;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const sin = Math.sin(G.yaw), cos = Math.cos(G.yaw);
  playerPos.x += (mx * cos + mz * sin) * speed * dt;
  playerPos.z += (-mx * sin + mz * cos) * speed * dt;
  collide(playerPos, 0.42);
  // 跳躍：重力 + 落地（眼高 1.62，跳高約 1.15m，頭頂遠低於 4.6m 天花板）
  if (!G.onGround) {
    G.velY -= 22 * dt;
    playerPos.y += G.velY * dt;
    if (playerPos.y <= 1.62) {
      playerPos.y = 1.62; G.velY = 0; G.onGround = true;
      G.shake = Math.min(0.3, G.shake + 0.05);   // 落地輕震
    }
  }
  const moving = len > 0.1;
  if (moving && G.onGround) G.bobT += dt * (sprint ? 11 : 8);
  G.shake = Math.max(0, G.shake - dt * 1.6);
  G.recoil *= Math.max(0, 1 - dt * 7);        // 視角後座力回復
  G.gunKick *= Math.max(0, 1 - dt * 9);       // 槍身回復
  G.bloom = Math.max(0, G.bloom - dt * 0.06); // 準心擴散回復
  $('crosshair').style.setProperty('--spread', (G.bloom * 900).toFixed(1) + 'px');
  camera.position.set(
    playerPos.x + rand(-1, 1) * G.shake * 0.05,
    playerPos.y + (moving && G.onGround ? Math.sin(G.bobT) * 0.035 : 0)
      + rand(-1, 1) * G.shake * 0.05,
    playerPos.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(G.pitch + G.recoil, G.yaw, 0);  // z 必須歸零，否則主畫面 lookAt 的 roll 會讓畫面上下顛倒
  gunGroup.position.z = -0.55 + G.gunKick * 0.55;
  gunGroup.position.y = -0.24 + (moving && G.onGround ? Math.sin(G.bobT) * 0.012 : 0)
    + G.gunKick * 0.16 - (G.reloadTimer > 0 ? 0.09 : 0);
  gunGroup.rotation.x = G.gunKick * 1.5 + (G.reloadTimer > 0 ? 0.5 : 0);
  if (muzzleFlash) muzzleFlash.material.opacity =
    Math.max(0, muzzleFlash.material.opacity - dt * 14);
  if (muzzleLight) muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 260);
  placePoolLights(playerPos);

  // 射擊 / 換彈
  G.fireCd -= dt;
  if (G.firing && (WEAPONS[G.current].auto || !G.firedOnce)) {
    tryFire(); G.firedOnce = true;
  }
  if (G.reloadTimer > 0) {
    G.reloadTimer -= dt;
    if (G.reloadTimer <= 0) finishReload();
  }
  // 波次生成
  if (G.spawnQueue > 0) {
    G.spawnTimer -= dt;
    const alive = G.enemies.filter(e => !e.dead).length;
    if (G.spawnTimer <= 0 && alive < 12) {
      spawnEnemy(); G.spawnQueue--;
      G.spawnTimer = Math.max(0.5, 1.6 - G.wave * 0.1);
      updateHUD();
    }
  } else if (G.enemies.every(e => e.dead) && G.waveState === 'spawning') {
    G.waveState = 'intermission';
    G.waveTimer = 4;
    G.score += 200;
    showMessage('第 ' + G.wave + ' 波清除！獎勵 +200，下一波即將到來');
    updateHUD();
  }
  if (G.waveState === 'intermission') {
    G.waveTimer -= dt;
    if (G.waveTimer <= 0) nextWave();
  }
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const pt = G.particles[i];
    pt.life -= dt;
    const attr = pt.points.geometry.attributes.position;
    for (let j = 0; j < pt.vel.length; j++) {
      pt.vel[j].y -= 6.5 * dt;
      attr.array[j * 3] += pt.vel[j].x * dt;
      attr.array[j * 3 + 1] = Math.max(0.03, attr.array[j * 3 + 1] + pt.vel[j].y * dt);
      attr.array[j * 3 + 2] += pt.vel[j].z * dt;
    }
    attr.needsUpdate = true;
    pt.points.material.opacity = Math.max(0, pt.life / pt.maxLife) * 0.95;
    if (pt.life <= 0) {
      scene.remove(pt.points);
      pt.points.geometry.dispose(); pt.points.material.dispose();
      G.particles.splice(i, 1);
    }
  }
  updateEnemies(dt);
  updatePickups(dt);
  updateProjectiles(dt);
  for (let i = G.tracers.length - 1; i >= 0; i--) {
    const t = G.tracers[i];
    t.life -= dt;
    t.line.material.opacity = Math.max(0, t.life / 0.06) * 0.75;
    if (t.life <= 0) { scene.remove(t.line); G.tracers.splice(i, 1); }
  }
  if (G.msgTimer > 0) {
    G.msgTimer -= dt;
    if (G.msgTimer <= 0) $('hud-message').textContent = '';
  }
  G.warnCd -= dt;
}
function updateEnemies(dt) {
  let nearest = 1e9;
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    const pos = e.mesh.group.position;
    if (e.dead) {
      pos.y -= dt * 0.9;
      e.mesh.group.rotation.x -= dt * 1.8;
      if (pos.y < -2.4) { scene.remove(e.mesh.group); G.enemies.splice(i, 1); updateHUD(); }
      continue;
    }
    const dx = playerPos.x - pos.x, dz = playerPos.z - pos.z;
    const dist = Math.hypot(dx, dz);
    nearest = Math.min(nearest, dist);
    e.mesh.group.rotation.y = Math.atan2(dx, dz);
    e.walkT += dt * e.speed * 2.2;
    e.mesh.group.position.y = Math.abs(Math.sin(e.walkT)) * 0.07;
    e.mesh.group.rotation.z = Math.sin(e.walkT) * 0.045;
    if (Math.abs(e.kx) > 0.01 || Math.abs(e.kz) > 0.01) {
      pos.x += e.kx * dt; pos.z += e.kz * dt;
      e.kx *= Math.max(0, 1 - dt * 7); e.kz *= Math.max(0, 1 - dt * 7);
      collide(pos, e.radius);
    }
    if (e.flash > 0) {
      e.flash -= dt;
      const k = Math.max(0, e.flash / 0.12);
      e.mesh.parts.forEach(part => {
        if (part.material.emissive) {
          part.material.emissive.setRGB(k, k, k * 0.9);
          part.material.emissiveIntensity = 0.85;
        }
      });
      e.mesh.group.scale.setScalar(1 + k * 0.07);
    } else {
      e.mesh.parts.forEach(part => {
        if (part.material.emissive) part.material.emissiveIntensity = 0;
      });
      e.mesh.group.scale.setScalar(1);
    }
    const base = ENEMY_TYPES[e.type];
    let spd = e.speed;
    if (e.type === 'smiler' && loadout.gear === 'flashlight' && dist < 12) spd *= 0.55;
    const stopDist = base.ranged ? 7.5 : base.range * 0.85;
    if (dist > stopDist) {
      pos.x += dx / dist * spd * dt;
      pos.z += dz / dist * spd * dt;
      // 簡單分離
      for (const o of G.enemies) {
        if (o === e || o.dead) continue;
        const ox = pos.x - o.mesh.group.position.x,
              oz = pos.z - o.mesh.group.position.z;
        const od = Math.hypot(ox, oz);
        if (od > 0.01 && od < 1.1) {
          pos.x += ox / od * dt * 1.4; pos.z += oz / od * dt * 1.4;
        }
      }
      collide(pos, e.radius);
    }
    e.atkCd -= dt;
    if (base.ranged) {
      if (dist < base.range && e.atkCd <= 0) {
        e.atkCd = base.atkCd;
        const from = pos.clone(); from.y = 2.0;
        const dir = new THREE.Vector3(playerPos.x - from.x, 0.1, playerPos.z - from.z)
          .normalize();
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10),
          new THREE.MeshBasicMaterial({ color:0xbb88ff }));
        orb.position.copy(from);
        scene.add(orb);
        G.projectiles.push({ mesh:orb, vel:dir.multiplyScalar(9), damage:e.damage, life:4 });
        AudioSys.enemyShoot();
      }
    } else if (dist < base.range && e.atkCd <= 0) {
      e.atkCd = base.atkCd;
      damagePlayer(e.damage);
    }
  }
  // 敵人靠近：燈光閃爍 + 警告音
  if (nearest < 7) {
    if (Math.random() < dt * (8 - nearest)) flickerOverlay();
    AudioSys.setHumLevel(0.02 + (7 - nearest) * 0.006);
    if (nearest < 5 && G.warnCd <= 0) { AudioSys.warn(); G.warnCd = 3.5; }
  } else AudioSys.setHumLevel(0.02);
}
function updatePickups(dt) {
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const p = G.pickups[i];
    p.t += dt;
    p.mesh.rotation.y += dt * 2.2;
    p.mesh.position.y = Math.sin(p.t * 3) * 0.08;
    const d = Math.hypot(p.mesh.position.x - playerPos.x,
      p.mesh.position.z - playerPos.z);
    if (d < 1.15) {
      if (p.kind === 'almond') {
        G.almond++;
        showMessage('撿到杏仁水（共 ' + G.almond + ' 瓶，按 Q 飲用）');
      } else {
        for (const k in G.weapons)
          G.weapons[k].reserve += Math.round(WEAPONS[k].mag * 1.5);
        showMessage('撿到彈藥補給');
      }
      AudioSys.pickup();
      scene.remove(p.mesh);
      G.pickups.splice(i, 1);
      updateHUD();
    }
  }
}
function updateProjectiles(dt) {
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const p = G.projectiles[i];
    p.life -= dt;
    p.mesh.position.add(p.vel.clone().multiplyScalar(dt));
    const pos = p.mesh.position;
    const hitWall = wallBoxes.some(b =>
      pos.x > b.minX && pos.x < b.maxX && pos.z > b.minZ && pos.z < b.maxZ);
    const hitPlayer = Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z) < 0.55
      && pos.y > 0.4 && pos.y < 2.1;
    if (hitPlayer) damagePlayer(p.damage);
    if (hitWall || hitPlayer || p.life <= 0) {
      scene.remove(p.mesh); G.projectiles.splice(i, 1);
    }
  }
}

/* ---------------- 畫面切換 ---------------- */
const SCREENS = ['screen-menu', 'screen-equip', 'screen-settings',
  'screen-pause', 'screen-death'];
function showScreen(id) {
  SCREENS.forEach(s => $(s).classList.toggle('hidden', s !== id));
}
function toMenu() {
  G.state = 'menu';
  G.firing = false;
  if (document.pointerLockElement) document.exitPointerLock();
  $('hud').classList.add('hidden');
  $('touch-controls').classList.add('hidden');
  $('damage-flash').style.opacity = 0;
  renderMenuLoadout();
  showScreen('screen-menu');
  AudioSys.setHumLevel(0.01);
}
function pauseGame() {
  if (G.state !== 'playing') return;
  G.state = 'paused';
  G.firing = false;
  showScreen('screen-pause');
}
function resumeGame() {
  G.state = 'playing';
  showScreen(null);
  if (!IS_TOUCH) lockPointer();
}
function renderMenuLoadout() {
  $('menu-loadout').textContent = '目前裝備：' + WEAPONS[loadout.weapon].name +
    ' ＋ 手槍 · ' + GEARS[loadout.gear].name +
    ' · 杏仁水 ' + (loadout.almond + (loadout.gear === 'almond' ? 2 : 0)) + ' 瓶';
}

/* ---------------- 裝備畫面 ---------------- */
function renderEquip() {
  const wc = $('weapon-cards'); wc.innerHTML = '';
  ['rifle', 'shotgun', 'sniper'].forEach(k => {
    const w = WEAPONS[k];
    const btn = document.createElement('button');
    btn.className = 'card' + (loadout.weapon === k ? ' selected' : '');
    btn.innerHTML = '<div class="card-name">' + w.name + '</div>' +
      '<div class="card-desc">' + w.desc + '</div>' +
      '<div class="card-stats">傷害 ' + w.damage + (w.pellets > 1 ? '×' + w.pellets : '') +
      '<br>射速 ' + (1 / w.interval).toFixed(1) + ' 發/秒<br>彈匣 ' + w.mag +
      ' 發 · 備彈 ' + w.reserve + '</div>';
    btn.onclick = () => { loadout.weapon = k; saveLoadout(); renderEquip(); AudioSys.init(); AudioSys.pickup(); };
    wc.appendChild(btn);
  });
  const gc = $('gear-cards'); gc.innerHTML = '';
  Object.keys(GEARS).forEach(k => {
    const btn = document.createElement('button');
    btn.className = 'card' + (loadout.gear === k ? ' selected' : '');
    btn.innerHTML = '<div class="card-name">' + GEARS[k].name + '</div>' +
      '<div class="card-desc">' + GEARS[k].desc + '</div>';
    btn.onclick = () => { loadout.gear = k; saveLoadout(); renderEquip(); AudioSys.init(); AudioSys.pickup(); };
    gc.appendChild(btn);
  });
  document.querySelectorAll('#almond-seg button').forEach(b => {
    b.classList.toggle('selected', +b.dataset.val === loadout.almond);
    b.onclick = () => { loadout.almond = +b.dataset.val; saveLoadout(); renderEquip(); };
  });
}

/* ---------------- 設定畫面 ---------------- */
function renderSettings() {
  $('set-sens').value = settings.sens;
  $('out-sens').textContent = (+settings.sens).toFixed(1);
  $('set-master').value = settings.master;
  $('out-master').textContent = Math.round(settings.master * 100) + '%';
  $('set-sfx').value = settings.sfx;
  $('out-sfx').textContent = Math.round(settings.sfx * 100) + '%';
  $('set-fov').value = settings.fov;
  $('out-fov').textContent = settings.fov;
  $('set-quality').value = settings.quality;
  $('set-inverty').checked = settings.invertY;
}
function bindSettings() {
  const on = (id, fn) => $(id).addEventListener('input', e => { fn(e.target); saveSettings(); renderSettings(); });
  on('set-sens', t => settings.sens = +t.value);
  on('set-master', t => { settings.master = +t.value; AudioSys.init(); AudioSys.applyVolume(); });
  on('set-sfx', t => { settings.sfx = +t.value; AudioSys.init(); AudioSys.applyVolume(); });
  on('set-fov', t => { settings.fov = +t.value; onResize(); });
  on('set-quality', t => { settings.quality = t.value; applyQuality(); });
  on('set-inverty', t => settings.invertY = t.checked);
}

/* ---------------- 輸入 ---------------- */
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && G.state === 'playing' && !IS_TOUCH) pauseGame();
});
document.addEventListener('mousemove', e => {
  if (G.state !== 'playing' || document.pointerLockElement !== canvas) return;
  const s = 0.0021 * settings.sens;
  // movementX>0（往右）→ yaw 減小 → 視角右轉；movementY<0（往上）→ pitch 增加 → 抬頭
  G.yaw -= e.movementX * s;
  G.pitch += (settings.invertY ? e.movementY : -e.movementY) * s;
  G.pitch = clamp(G.pitch, -1.45, 1.45);
});
function lockPointer() {
  if (IS_TOUCH) return;
  const p = canvas.requestPointerLock();
  if (p && p.catch) p.catch(() => {});
}
canvas.addEventListener('click', () => {
  if (G.state === 'playing' && document.pointerLockElement !== canvas) lockPointer();
});
document.addEventListener('mousedown', e => {
  AudioSys.init(); AudioSys.startHum();
  if (G.state === 'playing' && e.button === 0 &&
      (IS_TOUCH || document.pointerLockElement === canvas)) {
    G.firing = true; G.firedOnce = false;
  }
});
document.addEventListener('mouseup', e => {
  if (e.button === 0) G.firing = false;
});
document.addEventListener('wheel', () => {
  if (G.state !== 'playing') return;
  switchWeapon(G.current === loadout.weapon ? 'pistol' : loadout.weapon);
});
function tryJump() {
  if (G.state === 'playing' && G.onGround) {
    G.velY = 7.1; G.onGround = false;
    AudioSys.burst(0.08, 500, 0.12);
  }
}
document.addEventListener('keydown', e => {
  if (e.code === 'Space') e.preventDefault();
  G.keys[e.code] = true;
  if (G.state !== 'playing') return;
  if (e.code === 'Space' && !e.repeat) tryJump();
  if (e.code === 'KeyR') startReload();
  else if (e.code === 'Digit1') switchWeapon(loadout.weapon);
  else if (e.code === 'Digit2') switchWeapon('pistol');
  else if (e.code === 'KeyQ') drinkAlmond();
  else if (e.code === 'KeyP') pauseGame();
});
document.addEventListener('keyup', e => { G.keys[e.code] = false; });
document.addEventListener('contextmenu', e => e.preventDefault());

/* 觸控：搖桿 + 拖曳瞄準 + 按鈕 */
(function initTouch() {
  if (!IS_TOUCH) return;
  const joy = $('joystick'), knob = $('joystick-knob');
  let joyId = null, lookId = null, lastX = 0, lastY = 0;
  joy.addEventListener('touchstart', e => {
    joyId = e.changedTouches[0].identifier; e.preventDefault();
  }, { passive:false });
  document.addEventListener('touchstart', e => {
    AudioSys.init(); AudioSys.startHum();
    if (G.state !== 'playing') return;
    for (const t of e.changedTouches) {
      if (t.clientX > innerWidth * 0.42 && lookId === null &&
          !(t.target instanceof HTMLButtonElement)) {
        lookId = t.identifier; lastX = t.clientX; lastY = t.clientY;
      }
    }
  }, { passive:true });
  document.addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        const r = joy.getBoundingClientRect();
        let dx = t.clientX - (r.left + r.width / 2);
        let dy = t.clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy), max = r.width / 2 - 8;
        if (d > max) { dx *= max / d; dy *= max / d; }
        knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        G.joyX = dx / max; G.joyY = dy / max;
        G.sprintTouch = d > max * 0.92;
      } else if (t.identifier === lookId && G.state === 'playing') {
        const s = 0.0042 * settings.sens;
        G.yaw -= (t.clientX - lastX) * s;
        G.pitch += (settings.invertY ? (t.clientY - lastY) : -(t.clientY - lastY)) * s;
        G.pitch = clamp(G.pitch, -1.45, 1.45);
        lastX = t.clientX; lastY = t.clientY;
      }
    }
    if (G.state === 'playing') e.preventDefault();
  }, { passive:false });
  const endTouch = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyId) {
        joyId = null; G.joyX = 0; G.joyY = 0; G.sprintTouch = false;
        knob.style.transform = '';
      }
      if (t.identifier === lookId) lookId = null;
    }
  };
  document.addEventListener('touchend', endTouch);
  document.addEventListener('touchcancel', endTouch);
  const hold = (id, down, up) => {
    const el = $(id);
    el.addEventListener('touchstart', e => { e.preventDefault(); down(); }, { passive:false });
    el.addEventListener('touchend', e => { e.preventDefault(); if (up) up(); }, { passive:false });
  };
  hold('btn-fire', () => { G.firing = true; G.firedOnce = false; },
    () => { G.firing = false; });
  hold('btn-touch-reload', () => startReload());
  hold('btn-touch-switch', () =>
    switchWeapon(G.current === loadout.weapon ? 'pistol' : loadout.weapon));
  hold('btn-touch-almond', () => drinkAlmond());
  hold('btn-touch-pause', () => pauseGame());
  hold('btn-touch-jump', () => tryJump());
})();

/* ---------------- 按鈕 ---------------- */
$('btn-start').onclick = () => { AudioSys.init(); startGame(); };
$('btn-equip').onclick = () => { G.state = 'equip'; renderEquip(); showScreen('screen-equip'); };
$('btn-settings').onclick = () => {
  G.settingsFrom = 'menu'; G.state = 'settings'; renderSettings(); showScreen('screen-settings');
};
document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => {
  if (G.settingsFrom === 'pause' && G.state === 'settings') {
    G.state = 'paused'; showScreen('screen-pause');
  } else toMenu();
});
$('btn-resume').onclick = resumeGame;
$('btn-pause-settings').onclick = () => {
  G.settingsFrom = 'pause'; G.state = 'settings'; renderSettings(); showScreen('screen-settings');
};
$('btn-quit-menu').onclick = toMenu;
$('btn-restart').onclick = () => { AudioSys.init(); startGame(); };
$('btn-death-menu').onclick = toMenu;

/* ---------------- 初始化 ---------------- */
generateMaze();
buildGun(loadout.weapon);
gunGroup.visible = false;
applyQuality();
bindSettings();
renderSettings();
renderMenuLoadout();
showScreen('screen-menu');
animate();
})();
