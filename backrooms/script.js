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
function mulberry32(seed) { let a = seed >>> 0; return function () {
  a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let rng = Math.random;   // 世界生成專用（種子化，多人同步同一張圖）
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

/* ---------------- 資料 ---------------- */
const WEAPONS = {
  rifle:   { name:'步槍',   desc:'全自動，均衡可靠，後室探索的標準配備。',
             damage:16, interval:0.11, mag:30, reserve:180, reload:1.6, pellets:1, spread:0.016, auto:true,  kick:0.02, adsFov:52, adsSpread:0.35 },
  shotgun: { name:'霰彈槍', desc:'近距離一發入魂，實體貼臉時的救命稻草。',
             damage:11, interval:0.85, mag:6,  reserve:42,  reload:2.4, pellets:8, spread:0.055, auto:false, kick:0.085, adsFov:62, adsSpread:0.6 },
  sniper:  { name:'狙擊槍', desc:'一槍斃命多數實體，但射速慢、彈匣小。',
             damage:150, interval:1.4, mag:5,  reserve:30,  reload:2.6, pellets:1, spread:0.001, auto:false, kick:0.13, adsFov:24, adsSpread:0.2 },
  pistol:  { name:'手槍',   desc:'副武器，彈藥充足，關鍵時刻的備案。',
             damage:22, interval:0.28, mag:12, reserve:96,  reload:1.2, pellets:1, spread:0.012, auto:false, kick:0.035, adsFov:60, adsSpread:0.45 }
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
/* 層級：格局固定（layoutSeed 固定種子，玩家可背地圖），
   碎片來源/實體/事件位置每次隨機（run seed，多人由房主同步）。
   Level 1 是沒有實體的層級，碎片全靠事件。 */
const LEVELS = {
  '0': { id:'0', name:'Level 0', sub:'黃色房間', layoutSeed:20261216, need:5, hasEntities:true,
    openRate:0.42, rooms:56, normal:14, elite:6, miniboss:2, boss:1, eventShards:5,
    types:['bacteria','hound','bacteria','hound','smiler'], exits:['1','2','manila'],
    bg:0x2a2105, fog:0x3a2f0a, fogD:0.024, wallTint:0xffffff, floorTint:0xffffff, ceilTint:0xffffff,
    hemiSky:0xfff2c0, hemiGround:0x4a3a10, hemiI:0.85, amb:0xffe9a8, ambI:0.35, panel:0xfff6cf,
    portals:[[[0,20],[87,64]],[[64,0],[20,87]],[[0,66],[87,22]]] },
  '1': { id:'1', name:'Level 1', sub:'混凝土停車場', layoutSeed:71120261, need:6, hasEntities:true,
    openRate:0.5, rooms:76, normal:12, elite:6, miniboss:2, boss:1, eventShards:5,
    types:['hound','bacteria','smiler','hound'], pillars:true, exits:['2','manila','13'],
    bg:0x0d0f10, fog:0x14181a, fogD:0.028, wallTint:0x8a8f94, floorTint:0x555a5e, ceilTint:0x6a6e72,
    hemiSky:0xcfd8dc, hemiGround:0x22282a, hemiI:0.55, amb:0xb8c4c8, ambI:0.22, panel:0xe8f2f2,
    portals:[[[0,64],[87,20]],[[20,0],[64,87]],[[66,0],[22,87]]] },
  '2': { id:'2', name:'Level 2', sub:'維修通道', layoutSeed:22261216, need:6, hasEntities:true,
    openRate:0.16, rooms:28, normal:14, elite:8, miniboss:2, boss:1, eventShards:5,
    types:['hound','smiler','hound','bacteria','smiler'], pipes:true, exits:['manila','27','1'],
    bg:0x0a0806, fog:0x171008, fogD:0.036, wallTint:0x9a7a5c, floorTint:0x6a5a48, ceilTint:0x7a6a58,
    hemiSky:0xffe0b0, hemiGround:0x2a1a08, hemiI:0.5, amb:0xffd9a0, ambI:0.18, panel:0xffe2b0,
    portals:[[[0,38],[87,44]],[[38,0],[44,87]],[[0,72],[87,14]]] },
  'manila': { id:'manila', name:'馬尼拉房間', sub:'米色牆面 · 安全點', layoutSeed:31415926, need:4, hasEntities:false,
    openRate:0.55, rooms:80, normal:0, elite:0, miniboss:0, boss:0, eventShards:16,
    types:[], exits:['1','2','13'],
    bg:0x241608, fog:0x33200c, fogD:0.02, wallTint:0xe8b078, floorTint:0xc9a06a, ceilTint:0xd8b088,
    hemiSky:0xffd9a8, hemiGround:0x4a2c10, hemiI:0.8, amb:0xffc890, ambI:0.4, panel:0xffc078,
    portals:[[[0,44],[87,44]],[[44,0],[44,87]],[[0,16],[87,70]]] },
  '27': { id:'27', name:'Level 27', sub:'木質長廊', layoutSeed:27182818, need:6, hasEntities:true,
    openRate:0.3, rooms:44, normal:10, elite:6, miniboss:2, boss:1, eventShards:6,
    types:['smiler','hound','bacteria','hound'], wood:true, exits:['0','manila','13'],
    bg:0x140c05, fog:0x201408, fogD:0.03, wallTint:0xa8743c, floorTint:0x7a8a6a, ceilTint:0x8a6234,
    hemiSky:0xffe2b8, hemiGround:0x33200c, hemiI:0.55, amb:0xffd9a0, ambI:0.22, panel:0xffe8c0,
    portals:[[[0,28],[87,58]],[[58,0],[28,87]],[[0,74],[87,12]]] },
  '13': { id:'13', name:'Level 13', sub:'玻璃溫室', layoutSeed:13131313, need:6, hasEntities:true,
    openRate:0.48, rooms:70, normal:10, elite:6, miniboss:2, boss:1, eventShards:8,
    types:['bacteria','smiler','hound','bacteria'], plants:true, exits:['manila','2','27'],
    bg:0x0c1a10, fog:0x16281a, fogD:0.026, wallTint:0xa8c8a8, floorTint:0x5a7a4e, ceilTint:0xb8d8c0,
    hemiSky:0xd8ffd8, hemiGround:0x1e3318, hemiI:0.75, amb:0xc8e8c0, ambI:0.3, panel:0xe8ffd8,
    portals:[[[0,52],[87,34]],[[34,0],[52,87]],[[0,10],[87,78]]] }
};
const RANK = {
  normal:  { label:'',       hp:1,   dmg:1,   speed:1,    scale:1,    shards:0, glow:0x000000, glowI:0 },
  elite:   { label:'精英',   hp:3.2, dmg:1.5, speed:1.08, scale:1.35, shards:1, glow:0xff7722, glowI:0.55 },
  miniboss:{ label:'小 Boss', hp:7,  dmg:2,   speed:0.95, scale:1.7,  shards:1, glow:0xbb44ff, glowI:0.7 },
  boss:    { label:'大 Boss', hp:14, dmg:2.6, speed:0.88, scale:2.1,  shards:2, glow:0xff2244, glowI:0.9 }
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
  { sens:1, adsSens:0.7, master:0.8, sfx:0.9, fov:75, quality:'medium', invertY:false, postfx:true, v:SETTINGS_VERSION });
// 舊版設定可能存了錯誤的反轉狀態（導致一進遊戲方向相反）：遷移時重置為不反轉
if (!rawSettings || rawSettings.v !== SETTINGS_VERSION) {
  settings.invertY = false;
  settings.v = SETTINGS_VERSION;
}
settings.invertY = settings.invertY === true;
settings.postfx = settings.postfx !== false;   // 光影特效（顆粒/色調/輝光）預設開   // 只認真正的 boolean，避免字串/數字誤判
settings.sens = clamp(+settings.sens || 1, 0.3, 3);
settings.adsSens = clamp(+settings.adsSens || 0.7, 0.2, 1.5);
settings.fov = clamp(+settings.fov || 75, 60, 100);
const loadout = loadJSON('backrooms-fps-loadout',
  { weapon:'rifle', gear:'almond', almond:1 });
if (!WEAPONS[loadout.weapon] || loadout.weapon === 'pistol') loadout.weapon = 'rifle';
if (!GEARS[loadout.gear]) loadout.gear = 'almond';
loadout.almond = clamp(loadout.almond | 0, 0, 3);
const saveSettings = () => localStorage.setItem('backrooms-fps-settings', JSON.stringify(settings));
saveSettings();   // 立即寫回遷移/正規化後的設定
const saveLoadout  = () => localStorage.setItem('backrooms-fps-loadout', JSON.stringify(loadout));
/* 玩家名字：預設「玩家」，存 localStorage；限 12 字、過濾 HTML 特殊字元 */
function sanitizeName(raw) {
  const clean = Array.from(String(raw || '').replace(/[<>&"'`\\\u0000-\u001f\u007f]/g, '').trim())
    .slice(0, 12).join('').trim();
  return clean || '玩家';
}
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, ch =>
    ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
}
let playerName = sanitizeName(localStorage.getItem('backrooms-fps-name'));
function savePlayerName() { localStorage.setItem('backrooms-fps-name', playerName); }
function displayName(pl) {
  const n = sanitizeName(pl && pl.name);
  return n === '玩家' && pl && pl.slot ? '玩家' + pl.slot : n;
}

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
  shard() { this.tone(880, 0.35, 0.22, 'sine'); setTimeout(() => this.tone(1318, 0.45, 0.2, 'sine'), 120);
            setTimeout(() => this.tone(1760, 0.6, 0.14, 'sine'), 260); },
  anomaly() { this.tone(1568, 0.8, 0.1, 'sine', 1244); this.burst(0.6, 6000, 0.05, 'highpass'); },
  whisper() { this.burst(0.9, 1800, 0.07, 'bandpass'); this.tone(233, 0.9, 0.05, 'sine', 220); },
  door() { this.burst(0.3, 300, 0.4); this.tone(82, 0.5, 0.4, 'sawtooth', 55); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.7, 0.22, 'sine'), i * 180)); },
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
  setHumLevel(v) { if (this.humNodes) this.humNodes.g.gain.value = v; },
  setHumDetune(k) {   // 靠近非歐通道時嗡鳴變調（k 0..1）
    if (!this.humNodes || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.humNodes.o1.frequency.setTargetAtTime(120 * (1 + k * 0.09), t, 0.08);
    this.humNodes.o2.frequency.setTargetAtTime(60 * (1 + k * 0.14), t, 0.08);
  },
  portal() {   // 穿越空間摺疊：下掃嗡鳴＋高頻撕裂感（合成，無外部音檔）
    this.tone(392, 0.55, 0.16, 'sine', 98);
    this.tone(784, 0.4, 0.08, 'triangle', 196);
    this.burst(0.45, 5200, 0.07, 'highpass');
  }
};

/* ---------------- Three.js 場景 ---------------- */
const canvas = $('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;   // 電影式色調，燈管高光不過曝成死白
renderer.toneMappingExposure = 1.18;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a2105);
scene.fog = new THREE.FogExp2(0x3a2f0a, 0.03);
const camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.08, 120);
scene.add(camera);

let autoDprScale = 1;   // 自動降級：幀率不足時逐步降低解析度保流暢
const FX = {
  enabled: true,
  exposureBase: 1.18,
  exposureCur: 1.18,
  entityNear: 0,
  sanityLow: 0,
  exitActive: 0,
  poolSlots: [],
  puddleMats: [],
  pmrem: null,
  envRT: null,
  envLevelId: null,
  uniforms: {
    uFxEnabled:     { value: 1.0 },
    uFxTime:        { value: 0.0 },
    uFxFogFarColor: { value: new THREE.Color(0x2c2b0e) },
    uFxSanityLow:   { value: 0.0 },
    uFxEntityNear:  { value: 0.0 },
    uFxExitPos:     { value: new THREE.Vector3(0, 0, 0) },
    uFxExitActive:  { value: 0.0 }
  }
};
function isFxOn() { return settings.postfx && settings.quality !== 'low'; }
function applyLevelGradeCSS(cfg) {
  const root = document.documentElement.style;
  if (cfg.id === '1') {
    root.setProperty('--grade-top', 'rgba(130,152,168,.09)');
    root.setProperty('--grade-bot', 'rgba(14,22,28,.16)');
  } else if (cfg.id === '2') {
    root.setProperty('--grade-top', 'rgba(155,105,58,.09)');
    root.setProperty('--grade-bot', 'rgba(26,14,8,.18)');
  } else if (cfg.id === '13') {
    root.setProperty('--grade-top', 'rgba(110,165,112,.09)');
    root.setProperty('--grade-bot', 'rgba(12,30,18,.15)');
  } else if (cfg.id === '27') {
    root.setProperty('--grade-top', 'rgba(152,112,62,.09)');
    root.setProperty('--grade-bot', 'rgba(28,16,8,.17)');
  } else if (cfg.id === 'manila') {
    root.setProperty('--grade-top', 'rgba(165,124,68,.08)');
    root.setProperty('--grade-bot', 'rgba(34,20,10,.14)');
  } else {
    // Level 0 黃綠色調：近暖黃燈、遠處微病態橄欖綠
    root.setProperty('--grade-top', 'rgba(138,132,26,.09)');
    root.setProperty('--grade-bot', 'rgba(22,36,12,.16)');
  }
}
function levelFogFarColor(cfg) {
  const map = { '0':0x2b2c0d, '1':0x0d1519, '2':0x140b07, 'manila':0x2a1a0b, '27':0x170d06, '13':0x0d1f14 };
  return map[cfg.id] !== undefined ? map[cfg.id] : cfg.fog;
}
function buildRoomEnvMap(cfg) {
  if (typeof THREE.PMREMGenerator === 'undefined') return null;
  if (!FX.pmrem) FX.pmrem = new THREE.PMREMGenerator(renderer);
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  const sky = new THREE.Color(cfg.hemiSky);
  const wall = new THREE.Color(cfg.wallTint).multiply(new THREE.Color(cfg.hemiSky));
  const floor = new THREE.Color(cfg.hemiGround);
  const panel = new THREE.Color(cfg.panel);
  const css = (col, m, a) => {
    const r = Math.min(255, Math.round(col.r * 255 * m));
    const gr = Math.min(255, Math.round(col.g * 255 * m));
    const b = Math.min(255, Math.round(col.b * 255 * m));
    return a === undefined ? `rgb(${r},${gr},${b})` : `rgba(${r},${gr},${b},${a})`;
  };
  // 室內環境垂直漸層：天花板 → 牆面 → 潮濕地毯
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0.00, css(sky, 0.36));
  grad.addColorStop(0.32, css(sky, 0.24));
  grad.addColorStop(0.42, css(wall, 0.42));
  grad.addColorStop(0.55, css(wall, 0.34));
  grad.addColorStop(0.68, css(floor, 0.65));
  grad.addColorStop(1.00, css(floor, 0.40));
  g.fillStyle = grad; g.fillRect(0, 0, 128, 64);
  // 牆角暗帯（營造空間轉折反射）
  for (let i = 0; i < 4; i++) {
    const x = i * 32;
    const vg = g.createLinearGradient(x, 0, x + 10, 0);
    vg.addColorStop(0, 'rgba(0,0,0,0.32)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = vg; g.fillRect(x, 20, 10, 26);
  }
  // 天花板日光燈管條帶（供積水清漆、槍身金屬、鐵捲門、管線映出燈管反光）
  const stripY = [6, 15];
  for (const sy of stripY) {
    for (let sx = 6; sx < 126; sx += 28) {
      const hg = g.createRadialGradient(sx + 8, sy + 2, 1, sx + 8, sy + 2, 11);
      hg.addColorStop(0, css(panel, 1.0, 0.98));
      hg.addColorStop(0.45, css(panel, 0.85, 0.55));
      hg.addColorStop(1, css(panel, 0.5, 0));
      g.fillStyle = hg; g.fillRect(sx - 4, sy - 4, 24, 12);
      g.fillStyle = '#fffdf2'; g.fillRect(sx + 1, sy, 14, 3);
    }
  }
  const eq = new THREE.CanvasTexture(c);
  eq.mapping = THREE.EquirectangularReflectionMapping;
  eq.colorSpace = THREE.SRGBColorSpace;
  eq.needsUpdate = true;
  if (FX.envRT) { FX.envRT.dispose(); FX.envRT = null; }
  FX.envRT = FX.pmrem.fromEquirectangular(eq);
  eq.dispose();
  FX.envLevelId = cfg.id;
  return FX.envRT.texture;
}
function applyLightingCalibration(cfg) {
  cfg = cfg || levelCfg();
  const fx = isFxOn();
  // 光比校準：開啟光影特效時壓低無遮蔽環境填光，讓日光燈光池與暗區對比立體
  hemiLight.color.setHex(cfg.hemiSky);
  hemiLight.groundColor.setHex(cfg.hemiGround);
  hemiLight.intensity = fx ? cfg.hemiI * 0.62 : cfg.hemiI;
  ambLight.color.setHex(cfg.amb);
  ambLight.intensity = fx ? cfg.ambI * 0.36 : cfg.ambI;
  scene.fog.color.setHex(cfg.fog);
  scene.fog.density = cfg.fogD * (fx ? 1.22 : 1.18);
  {
    const fh = levelFogFarColor(cfg);
    FX.uniforms.uFxFogFarColor.value.setRGB(
      ((fh >> 16) & 255) / 255, ((fh >> 8) & 255) / 255, (fh & 255) / 255,
      THREE.LinearSRGBColorSpace
    );
  }
  applyLevelGradeCSS(cfg);
  // 手電筒：物理平方反比衰減（fx 開啟）或原版相容
  const flStrong = loadout.gear === 'flashlight';
  if (fx) {
    flashlight.color.setHex(0xfff3d4);
    flashlight.decay = 2.0;
    flashlight.penumbra = 0.58;
    flashlight.angle = flStrong ? 0.56 : 0.48;
    flashlight.distance = flStrong ? 44 : 28;
    flashlight.intensity = flStrong ? 96 : 44;
  } else {
    flashlight.color.setHex(0xfff6d8);
    flashlight.decay = 1.2;
    flashlight.penumbra = 0.45;
    flashlight.angle = 0.55;
    flashlight.distance = flStrong ? 42 : 26;
    flashlight.intensity = flStrong ? 60 : 22;
  }
  for (const p of poolLights) {
    p.color.setHex(fx ? cfg.panel : 0xfff0b8);
    p.decay = fx ? 2.0 : 1.8;
    p.distance = fx ? 26 : 24;
  }
  if (typeof updatePuddleMaterialsFx === 'function') updatePuddleMaterialsFx(fx);
  if (fx) {
    if (!FX.envRT || FX.envLevelId !== cfg.id) buildRoomEnvMap(cfg);
    scene.environment = FX.envRT ? FX.envRT.texture : null;
  } else {
    scene.environment = null;
  }
}
function applyQuality() {
  const dpr = window.devicePixelRatio || 1;
  const cap = settings.quality === 'low' ? 1 : settings.quality === 'high' ? 2 : 1.5;
  renderer.setPixelRatio(Math.max(0.6, Math.min(dpr, cap) * autoDprScale));
  renderer.shadowMap.enabled = false;   // 使用接觸陰影盤＋著色器 AO，避免無投射器的無效 shadow map 開銷
  const fx = isFxOn();
  FX.enabled = fx;
  FX.uniforms.uFxEnabled.value = fx ? 1.0 : 0.0;
  document.body.classList.toggle('fx-off', !fx);
  for (const id of ['grain-overlay','grade-overlay','entity-overlay']) {
    const el = $(id); if (el) el.style.display = fx ? '' : 'none';
  }
  if (!fx) {
    FX.exposureCur = FX.exposureBase;
    renderer.toneMappingExposure = FX.exposureBase;
    const vig = document.documentElement.style;
    vig.removeProperty('--vig-inner'); vig.removeProperty('--vig-mid'); vig.removeProperty('--vig-outer');
  }
  if (typeof fogHaloGroup !== 'undefined' && fogHaloGroup) fogHaloGroup.visible = fx;
  if (typeof dustPoints !== 'undefined' && dustPoints) dustPoints.visible = fx;
  if (typeof fixtureFrameRef !== 'undefined' && fixtureFrameRef) fixtureFrameRef.visible = fx || (typeof getDetailTier === 'function' && getDetailTier() > 0);
  if (typeof contactShadowMat !== 'undefined' && contactShadowMat) contactShadowMat.visible = fx;
  if (typeof applyDetailTierSettings === 'function') applyDetailTierSettings();
  if (!fx) {
    FX.uniforms.uFxEntityNear.value = 0;
    FX.uniforms.uFxSanityLow.value = 0;
    FX.uniforms.uFxExitActive.value = 0;
    const entOv = $('entity-overlay'); if (entOv) entOv.style.opacity = 0;
    const sanOv = $('sanity-overlay'); if (sanOv) sanOv.style.transform = '';
    if (typeof poolLightT !== 'undefined') poolLightT = 0;
  }
  if (typeof applyLightingCalibration === 'function' && typeof hemiLight !== 'undefined')
    applyLightingCalibration(levelCfg());
  onResize();
}
function onResize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  if (typeof updateAdsFov === 'function') updateAdsFov(1);
  else { camera.fov = settings.fov; camera.updateProjectionMatrix(); }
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
const CELL = 5.2, GRID = 88, WALL_H = 4.6;   // 88×88 格 ≈ 458m 見方，沿邊步行繞路 ≥2 分鐘（模擬驗證）   // 大格子 + 高天花板：大房間感
const wallTex = loadTex((window.BACKROOM_TEX && window.BACKROOM_TEX.wallpaper) || 'assets/wallpaper.jpg', 2.6, 2.3);
const carpetTex = loadTex((window.BACKROOM_TEX && window.BACKROOM_TEX.carpet) || 'assets/carpet.jpg', GRID, GRID);
const ceilTex = loadTex((window.BACKROOM_TEX && window.BACKROOM_TEX.ceiling) || 'assets/ceiling.jpg', GRID, GRID);
/* 程式生成可平鋪多倍頻平滑值雜訊貼圖（取代白雜訊，避免遠距離閃爍並呈現真實潮濕/磨損紋理） */
function smoothNoiseRoughTex(size, base, spread, rx, ry, streakY, seedInit) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  const hash = (ix, iy, p) => {
    const wx = ((ix % p) + p) % p, wy = ((iy % p) + p) % p;
    let n = (wx * 374761393 + wy * 668265263 + (seedInit || 1337) * 1442695041) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const vnoise = (u, v, px, py) => {
    const x = u * px, y = v * py;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(x0, y0, px), b = hash(x0 + 1, y0, px);
    const c1 = hash(x0, y0 + 1, px), d = hash(x0 + 1, y0 + 1, px);
    return (a + (b - a) * sx) + ((c1 + (d - c1) * sx) - (a + (b - a) * sx)) * sy;
  };
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const syScale = streakY ? 2 : 1;
      let n = vnoise(u, v, 4 * syScale, 4) * 0.52
            + vnoise(u, v, 8 * syScale, 8) * 0.28
            + vnoise(u, v, 16 * syScale, 16) * 0.14
            + vnoise(u, v, 32 * syScale, 32) * 0.06;
      const val = clamp(Math.round(base + (n - 0.5) * spread * 1.9), 0, 255);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i+1] = img.data[i+2] = val; img.data[i+3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  return t;
}
/* 程式生成積水漣漪法線貼圖（純解析正弦波，無外部/GPL 素材） */
function makePuddleNormalTex(size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size);
  const H = (u, v) => {
    const a = u * Math.PI * 2, b = v * Math.PI * 2;
    return Math.sin(a * 2 + b * 1) * 0.42
         + Math.cos(a * 3 - b * 2) * 0.30
         + Math.sin(a * 5 + b * 4) * 0.18
         + Math.cos(a * 7 - b * 6) * 0.10;
  };
  const eps = 1 / size, str = 0.085;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const dx = (H(u + eps, v) - H(u - eps, v)) * str;
    const dy = (H(u, v + eps) - H(u, v - eps)) * str;
    const inv = 1 / Math.hypot(dx, dy, 1);
    const i = (y * size + x) * 4;
    img.data[i]     = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
    img.data[i + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
    img.data[i + 2] = Math.round(((inv) * 0.5 + 0.5) * 255);
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.2, 1.4);
  return t;
}
function makeSoftRadialTex(innerRGBA, midRGBA, outerRGBA, size) {
  const c = document.createElement('canvas'); c.width = c.height = size || 64;
  const g = c.getContext('2d'), half = c.width / 2;
  const gr = g.createRadialGradient(half, half, 0, half, half, half);
  gr.addColorStop(0, innerRGBA);
  gr.addColorStop(0.42, midRGBA);
  gr.addColorStop(1, outerRGBA);
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  return new THREE.CanvasTexture(c);
}
const puddleNormalTex = makePuddleNormalTex(128);
const contactShadowTex = makeSoftRadialTex('rgba(8,5,0,0.68)', 'rgba(8,5,0,0.28)', 'rgba(8,5,0,0)', 64);
const haloTex = makeSoftRadialTex('rgba(255,252,232,0.58)', 'rgba(255,246,204,0.18)', 'rgba(255,240,180,0)', 64);
const dustTex = makeSoftRadialTex('rgba(255,250,224,0.9)', 'rgba(255,242,196,0.35)', 'rgba(255,240,180,0)', 32);
const contactShadowMat = new THREE.MeshBasicMaterial({
  map: contactShadowTex, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
});
const contactShadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
contactShadowGeo.rotateX(-Math.PI / 2);

/* 統一注入輕量 GLSL 著色器：牆角/地板/天花板 AO、潮濕牆面反光、地毯水漬高光、距離色偏、低理智/實體氛圍 */
function patchSurfaceMaterial(mat, kind) {
  mat.customProgramCacheKey = () => 'backrooms-fx-' + kind;
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, FX.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vFxWorldPos;
varying vec3 vFxLocalPos;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vec4 fxWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  fxWp = instanceMatrix * fxWp;
#endif
fxWp = modelMatrix * fxWp;
vFxWorldPos = fxWp.xyz;
vFxLocalPos = position;`);

    const fragCommon = `#include <common>
uniform float uFxEnabled;
uniform float uFxTime;
uniform vec3 uFxFogFarColor;
uniform float uFxSanityLow;
uniform float uFxEntityNear;
uniform vec3 uFxExitPos;
uniform float uFxExitActive;
varying vec3 vFxWorldPos;
varying vec3 vFxLocalPos;
float fxHash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fxNoise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = fxHash2(i), b = fxHash2(i + vec2(1.0, 0.0));
  float c = fxHash2(i + vec2(0.0, 1.0)), d = fxHash2(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`;

    let mapPatch = '#include <map_fragment>';
    let roughPatch = '#include <roughnessmap_fragment>';
    if (kind === 'wall') {
      mapPatch += `
if ( uFxEnabled > 0.5 ) {
  float h = clamp( vFxWorldPos.y / ${WALL_H.toFixed(2)}, 0.0, 1.0 );
  // 牆腳接觸遮蔽 + 天花板交界陰影 + 牆段垂直邊緣轉角 AO
  float botAo = smoothstep( 0.0, 0.16, h );
  float topAo = smoothstep( 1.0, 0.80, h );
  float edgeX = abs( vFxLocalPos.x ) / ${((CELL + 0.3) * 0.5).toFixed(3)};
  float cornerAo = 1.0 - smoothstep( 0.72, 1.0, edgeX ) * 0.24;
  float ao = mix( 0.50, 1.0, botAo ) * mix( 0.62, 1.0, topAo ) * cornerAo;
  // 牆底上升潮氣水痕（連續世界座標場）
  float dampN = fxNoise2( vec2( vFxWorldPos.x * 0.38 + vFxWorldPos.z * 0.38, vFxWorldPos.y * 0.25 ) );
  float dampMask = smoothstep( 0.44, 0.82, dampN ) * ( 1.0 - smoothstep( 0.06, 0.54, h ) );
  // 踢腳接觸微棕暗色
  vec3 aoTint = mix( vec3( 0.78, 0.69, 0.52 ), vec3( 1.0 ), smoothstep( 0.0, 0.14, h ) );
  diffuseColor.rgb *= ao * aoTint * ( 1.0 - dampMask * 0.28 );
}`;
      roughPatch += `
if ( uFxEnabled > 0.5 ) {
  float hR = clamp( vFxWorldPos.y / ${WALL_H.toFixed(2)}, 0.0, 1.0 );
  float dampRN = fxNoise2( vec2( vFxWorldPos.x * 0.38 + vFxWorldPos.z * 0.38, vFxWorldPos.y * 0.25 ) );
  float dampR = smoothstep( 0.44, 0.82, dampRN ) * ( 1.0 - smoothstep( 0.06, 0.54, hR ) );
  roughnessFactor = mix( roughnessFactor, 0.26, dampR * 0.88 );
}`;
    } else if (kind === 'floor') {
      mapPatch += `
if ( uFxEnabled > 0.5 ) {
  // 大尺度潮濕地毯斑塊 + 接近出口的微弱暖光彈跳
  float wp1 = fxNoise2( vFxWorldPos.xz * 0.16 );
  float wp2 = fxNoise2( vFxWorldPos.xz * 0.47 + 13.7 );
  float wet = smoothstep( 0.50, 0.84, wp1 * 0.7 + wp2 * 0.3 );
  float macro = 0.88 + 0.18 * fxNoise2( vFxWorldPos.xz * 0.09 + 5.1 );
  diffuseColor.rgb *= macro * ( 1.0 - wet * 0.22 );
  // 輕微格線接縫接觸陰影（靠牆處更紮實）
  vec2 gc = abs( fract( ( vFxWorldPos.xz + ${(GRID * CELL * 0.5).toFixed(2)} ) / ${CELL.toFixed(2)} ) - 0.5 );
  float gEdge = max( gc.x, gc.y );
  float wallProximity = 1.0 - smoothstep( 0.38, 0.50, gEdge ) * 0.16;
  diffuseColor.rgb *= wallProximity;
}`;
      roughPatch += `
if ( uFxEnabled > 0.5 ) {
  float wr1 = fxNoise2( vFxWorldPos.xz * 0.16 );
  float wr2 = fxNoise2( vFxWorldPos.xz * 0.47 + 13.7 );
  float wetR = smoothstep( 0.50, 0.84, wr1 * 0.7 + wr2 * 0.3 );
  roughnessFactor = mix( roughnessFactor, 0.34, wetR * 0.82 );
}`;
    } else if (kind === 'ceil') {
      mapPatch += `
if ( uFxEnabled > 0.5 ) {
  float st = fxNoise2( vFxWorldPos.xz * 0.14 + 31.4 );
  float stain = smoothstep( 0.62, 0.90, st );
  diffuseColor.rgb *= mix( 1.0, 0.78, stain );
  // 靠格邊（接近牆頂）柔和暗角遮蔽
  vec2 cc = abs( fract( ( vFxWorldPos.xz + ${(GRID * CELL * 0.5).toFixed(2)} ) / ${CELL.toFixed(2)} ) - 0.5 );
  float cEdge = max( cc.x, cc.y );
  diffuseColor.rgb *= 1.0 - smoothstep( 0.38, 0.50, cEdge ) * 0.22;
}`;
      roughPatch += `
if ( uFxEnabled > 0.5 ) {
  float stR = smoothstep( 0.62, 0.90, fxNoise2( vFxWorldPos.xz * 0.14 + 31.4 ) );
  roughnessFactor = mix( roughnessFactor, 0.58, stR * 0.5 );
}`;
    }

    const endOpaquePatch = `if ( uFxEnabled > 0.5 && uFxExitActive > 0.01 ) {
  float exD = length( vFxWorldPos.xz - uFxExitPos.xz );
  float exGlow = exp( -exD * 0.11 ) * uFxExitActive * ( 0.85 + 0.15 * sin( uFxTime * 2.8 ) );
  outgoingLight += vec3( 0.24, 0.19, 0.07 ) * exGlow;
}
#include <opaque_fragment>`;

    const endFogPatch = `#include <fog_fragment>
if ( uFxEnabled > 0.5 ) {
  #ifdef USE_FOG
    float fxFd = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    // 距離色偏：遠處走廊霧氣微偏橄欖/冷灰病態色調，強化景深層次
    float fxShift = smoothstep( 0.14, 0.92, fxFd );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, uFxFogFarColor, fxShift * 0.42 );
  #endif
  // 實體接近：輕微冷暗壓迫感
  if ( uFxEntityNear > 0.01 ) {
    float lumE = dot( gl_FragColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( lumE * 0.86, lumE * 0.96, lumE * 0.84 ), uFxEntityNear * 0.30 );
  }
  // 理智低落：去飽和 + 緩慢呼吸的病態色偏
  if ( uFxSanityLow > 0.01 ) {
    float lumS = dot( gl_FragColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
    float pulseS = 0.72 + 0.28 * sin( uFxTime * 2.1 );
    vec3 sick = vec3( lumS * 0.94, lumS * 0.80, lumS * 1.06 );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, sick, uFxSanityLow * 0.42 * pulseS );
  }
}`;

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', fragCommon)
      .replace('#include <map_fragment>', mapPatch)
      .replace('#include <roughnessmap_fragment>', roughPatch)
      .replace('#include <opaque_fragment>', endOpaquePatch)
      .replace('#include <fog_fragment>', endFogPatch);
  };
}

const wallBumpTex = smoothNoiseRoughTex(128, 128, 70, 2.6, 2.3, true, 901);
const wallMat = new THREE.MeshStandardMaterial({
  map:wallTex, roughness:0.86,
  roughnessMap:smoothNoiseRoughTex(128, 205, 86, 2.6, 2.3, true, 101),
  bumpMap:wallBumpTex, bumpScale:0.025,
  envMapIntensity:0.55
});
const floorMat = new THREE.MeshStandardMaterial({
  map:carpetTex, roughness:0.95,
  roughnessMap:smoothNoiseRoughTex(128, 224, 72, GRID, GRID, false, 202),
  bumpMap:smoothNoiseRoughTex(128, 128, 60, GRID, GRID, false, 303), bumpScale:0.018,
  envMapIntensity:0.42
});
const ceilMat = new THREE.MeshStandardMaterial({
  map:ceilTex, roughness:0.92,
  roughnessMap:smoothNoiseRoughTex(128, 212, 68, GRID, GRID, false, 404),
  envMapIntensity:0.30
});
patchSurfaceMaterial(wallMat, 'wall');
patchSurfaceMaterial(floorMat, 'floor');
patchSurfaceMaterial(ceilMat, 'ceil');

const hemiLight = new THREE.HemisphereLight(0xfff2c0, 0x4a3a10, 0.85);
scene.add(hemiLight);
const ambLight = new THREE.AmbientLight(0xffe9a8, 0.35);
scene.add(ambLight);
const poolLights = [];
for (let i = 0; i < 6; i++) {
  const p = new THREE.PointLight(0xfff0b8, 26, 26, 2.0);
  scene.add(p); poolLights.push(p);
  FX.poolSlots.push({ panelIdx:-1, curX:0, curZ:0, targetX:0, targetZ:0, curI:0, targetI:0, dim:1, flicker:1 });
}
const flashlight = new THREE.SpotLight(0xfff3d4, 0, 28, 0.48, 0.58, 2.0);
camera.add(flashlight);
flashlight.position.set(0.15, -0.1, 0.1);
flashlight.target.position.set(0, 0, -6);
camera.add(flashlight.target);

/* 輕量體積散射光暈池（僅覆蓋鏡頭附近 12 盞燈，手機零過度繪製負擔） */
const fogHaloGroup = new THREE.Group();
scene.add(fogHaloGroup);
const HALO_POOL_N = 12;
const haloDiscGeo = new THREE.PlaneGeometry(4.8, 4.8);
haloDiscGeo.rotateX(Math.PI / 2);
const haloConeGeo = new THREE.CylinderGeometry(1.05, 2.35, 3.0, 8, 1, true);
const haloSlots = [];
for (let i = 0; i < HALO_POOL_N; i++) {
  const dm = new THREE.Mesh(haloDiscGeo, new THREE.MeshBasicMaterial({
    map:haloTex, color:0xfff2c0, transparent:true, opacity:0.20,
    blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide
  }));
  const cm = new THREE.Mesh(haloConeGeo, new THREE.MeshBasicMaterial({
    color:0xfff0b8, transparent:true, opacity:0.032,
    blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide
  }));
  // 圓錐高度垂直漸隱（vertex alpha 無法靠 BasicMaterial，用 CanvasTexture 漸層更柔順）
  if (!haloConeGeo.userData.gradReady) {
    const gc = document.createElement('canvas'); gc.width = 4; gc.height = 64;
    const gg = gc.getContext('2d');
    const lg = gg.createLinearGradient(0, 0, 0, 64);
    lg.addColorStop(0, 'rgba(255,250,224,0.85)');
    lg.addColorStop(0.55, 'rgba(255,244,196,0.28)');
    lg.addColorStop(1, 'rgba(255,240,180,0)');
    gg.fillStyle = lg; gg.fillRect(0, 0, 4, 64);
    haloConeGeo.userData.gradTex = new THREE.CanvasTexture(gc);
    haloConeGeo.userData.gradReady = true;
  }
  cm.material.map = haloConeGeo.userData.gradTex;
  dm.visible = cm.visible = false;
  fogHaloGroup.add(dm); fogHaloGroup.add(cm);
  haloSlots.push({ disc:dm, cone:cm, x:0, z:0, dim:0, alpha:0 });
}

/* 輕量懸浮塵埃（150 顆，環繞攝影機捲繞，提升空氣霧感） */
const DUST_N = 150, DUST_BOX = 22, DUST_H = 4.0;
const dustPosArr = new Float32Array(DUST_N * 3);
const dustSeed = [];
for (let i = 0; i < DUST_N; i++) {
  dustPosArr[i * 3]     = (Math.random() - 0.5) * DUST_BOX;
  dustPosArr[i * 3 + 1] = 0.25 + Math.random() * DUST_H;
  dustPosArr[i * 3 + 2] = (Math.random() - 0.5) * DUST_BOX;
  dustSeed.push({ vx:rand(-0.18, 0.18), vy:rand(-0.07, 0.09), vz:rand(-0.18, 0.18), ph:rand(0, 6.28) });
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPosArr, 3));
const dustMat = new THREE.PointsMaterial({
  map:dustTex, color:0xfff2c0, size:0.11, transparent:true, opacity:0.30,
  blending:THREE.AdditiveBlending, depthWrite:false, sizeAttenuation:true
});
const dustPoints = new THREE.Points(dustGeo, dustMat);
dustPoints.frustumCulled = false;
scene.add(dustPoints);
let fixtureFrameRef = null;
/* ---------------- 程式生成幾何工具庫 / 共用快取 / 距離 LOD ---------------- */
const GEO_CACHE = new Map();
const MAT_CACHE = new Map();
function sharedGeo(key, builder) {
  let g = GEO_CACHE.get(key);
  if (!g) { g = builder(); GEO_CACHE.set(key, g); }
  return g;
}
function sharedMat(key, builder) {
  let m = MAT_CACHE.get(key);
  if (!m) { m = builder(); MAT_CACHE.set(key, m); }
  return m;
}
function mergeGeos(list) {
  const prepped = [];
  let totalVerts = 0;
  let allHaveUv = true;
  for (const item of list) {
    const src = item && item.geo ? item.geo : item;
    if (!src || !src.attributes || !src.attributes.position) continue;
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (item && item.mat4) g.applyMatrix4(item.mat4);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) allHaveUv = false;
    totalVerts += g.attributes.position.count;
    prepped.push(g);
  }
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = allHaveUv ? new Float32Array(totalVerts * 2) : null;
  let off = 0;
  for (const g of prepped) {
    const pArr = g.attributes.position.array;
    const nArr = g.attributes.normal.array;
    pos.set(pArr, off * 3);
    norm.set(nArr, off * 3);
    if (uv) uv.set(g.attributes.uv.array, off * 2);
    off += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}
function bevelBoxGeo(w, h, d, r, segs) {
  const b = Math.min(r !== undefined ? r : 0.015, w * 0.35, h * 0.35, d * 0.35);
  const s = segs || 2;
  const key = `bb:${w.toFixed(4)}:${h.toFixed(4)}:${d.toFixed(4)}:${b.toFixed(4)}:${s}`;
  return sharedGeo(key, () => {
    const hw = Math.max(0.002, w * 0.5 - b);
    const hh = Math.max(0.002, h * 0.5 - b);
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hh);
    shape.lineTo(hw, -hh);
    shape.lineTo(hw, hh);
    shape.lineTo(-hw, hh);
    shape.closePath();
    const coreD = Math.max(0.002, d - b * 2);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: coreD, bevelEnabled: b > 0.0005,
      bevelThickness: b, bevelSize: b, bevelSegments: s, curveSegments: s
    });
    geo.translate(0, 0, -coreD * 0.5);
    geo.computeVertexNormals();
    return geo;
  });
}
function stdMatCached(color, rough, metal, extra) {
  const key = `m:${color}:${rough === undefined ? 0.85 : rough}:${metal || 0}:${extra ? JSON.stringify(extra) : ''}`;
  return sharedMat(key, () => new THREE.MeshStandardMaterial(Object.assign(
    { color, roughness: rough === undefined ? 0.85 : rough, metalness: metal || 0 }, extra || {}
  )));
}
function makeProfileBandGeo(len, profile, bothSides, sideZ) {
  // profile: [[y, zOut], ...] 從下到上；只產生外露正面與倒角，省去被牆吃掉的背面與端蓋
  const positions = [], normals = [], uvs = [];
  const half = len * 0.5;
  const pushQuad = (a, b, c, d, u0, u1, v0, v1) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    for (const [p, u, v] of [[a,u0,v0],[b,u1,v0],[c,u1,v1],[a,u0,v0],[c,u1,v1],[d,u0,v1]]) {
      positions.push(p[0], p[1], p[2]);
      normals.push(nx, ny, nz);
      uvs.push(u, v);
    }
  };
  const sides = bothSides ? [1, -1] : [1];
  for (const sgn of sides) {
    for (let i = 0; i < profile.length - 1; i++) {
      const [y0, zo0] = profile[i], [y1, zo1] = profile[i + 1];
      const z0 = sgn * (sideZ + zo0), z1 = sgn * (sideZ + zo1);
      if (sgn > 0) {
        pushQuad([-half, y0, z0], [half, y0, z0], [half, y1, z1], [-half, y1, z1], 0, len, y0, y1);
      } else {
        pushQuad([half, y0, z0], [-half, y0, z0], [-half, y1, z1], [half, y1, z1], 0, len, y0, y1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeBoundingSphere();
  return g;
}
function makeChamferPostGeo(w, h, d, ch) {
  // 8 邊倒角立柱（無頂底隱藏面，供牆角收邊與門柱）
  const hw = w * 0.5, hd = d * 0.5, c = Math.min(ch, hw * 0.45, hd * 0.45);
  const ring = [
    [-hw + c, -hd], [hw - c, -hd], [hw, -hd + c], [hw, hd - c],
    [hw - c, hd], [-hw + c, hd], [-hw, hd - c], [-hw, -hd + c]
  ];
  const pos = [], norm = [], uv = [];
  for (let i = 0; i < ring.length; i++) {
    const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % ring.length];
    const ex = x1 - x0, ez = z1 - z0, el = Math.hypot(ex, ez) || 1;
    // CCW in XZ -> outward normal is (ez, 0, -ex) after winding check; verify: (0,0,1) edge (1,0) -> (0,0,1)
    const nx = ez / el, nz = -ex / el;
    const verts = [[x0, 0, z0], [x0, h, z0], [x1, h, z1], [x0, 0, z0], [x1, h, z1], [x1, 0, z1]];
    const uvs = [[0,0],[0,h],[el,h],[0,0],[el,h],[el,0]];
    for (let k = 0; k < 6; k++) {
      pos.push(verts[k][0], verts[k][1], verts[k][2]);
      norm.push(nx, 0, nz);
      uv.push(uvs[k][0], uvs[k][1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}
function makeHollowFrameGeo(ow, od, rim, h) {
  // 中空矩形嵌入燈框：四條邊框（無天花板內隱藏頂面）
  const parts = [];
  const iw = ow - rim * 2, id = od - rim * 2;
  const barX = (w, z) => {
    const b = new THREE.BoxGeometry(w, h, rim);
    b.translate(0, 0, z); return b;
  };
  const barZ = (d, x) => {
    const b = new THREE.BoxGeometry(rim, h, d);
    b.translate(x, 0, 0); return b;
  };
  parts.push(barX(ow, (od - rim) * 0.5), barX(ow, -(od - rim) * 0.5),
             barZ(id, (ow - rim) * 0.5), barZ(id, -(ow - rim) * 0.5));
  const merged = mergeGeos(parts);
  parts.forEach(p => p.dispose());
  return merged;
}
function makeFixtureLouverGeo() {
  // 辦公室日光燈格柵＋擴散中心脊＋四角嵌入壓耳／短吊片（共用合併 geometry，單次 InstancedMesh）
  const parts = [];
  const pushBox = (w, h, d, x, y, z) => {
    const b = new THREE.BoxGeometry(w, h, d);
    b.translate(x, y, z); parts.push(b);
  };
  // 中心縱脊與兩條副脊
  pushBox(2.26, 0.022, 0.024, 0, -0.028, 0);
  pushBox(2.26, 0.016, 0.018, 0, -0.026, 0.21);
  pushBox(2.26, 0.016, 0.018, 0, -0.026, -0.21);
  // 橫向防眩格柵條（9 片）
  for (let i = -4; i <= 4; i++) {
    pushBox(0.02, 0.032, 0.68, i * 0.24, -0.032, 0);
  }
  // 內側斜角反光邊框（前後左右四片微斜金屬片）
  const refl = (w, d, x, z, rx, rz) => {
    const b = new THREE.BoxGeometry(w, 0.012, d);
    if (rx) b.rotateX(rx);
    if (rz) b.rotateZ(rz);
    b.translate(x, -0.012, z);
    parts.push(b);
  };
  refl(2.38, 0.08, 0, 0.365, -0.45, 0);
  refl(2.38, 0.08, 0, -0.365, 0.45, 0);
  refl(0.08, 0.72, 1.165, 0, 0, 0.45);
  refl(0.08, 0.72, -1.165, 0, 0, -0.45);
  // 四角嵌入壓耳/吊掛鎖扣（向上貼天花板）
  for (const sx of [-1.20, 1.20]) for (const sz of [-0.40, 0.40]) {
    const c = new THREE.CylinderGeometry(0.024, 0.028, 0.045, 6);
    c.translate(sx, 0.022, sz); parts.push(c);
  }
  const merged = mergeGeos(parts);
  parts.forEach(p => p.dispose());
  return merged;
}
function makeCorrugatedSlatGeo(w, h, d) {
  return sharedGeo(`cslat:${w.toFixed(2)}:${h.toFixed(2)}:${d.toFixed(2)}`, () => {
    const s = new THREE.Shape();
    const hh = h * 0.5;
    s.moveTo(0, -hh);
    s.quadraticCurveTo(d, -hh * 0.4, d * 0.92, 0);
    s.quadraticCurveTo(d, hh * 0.4, 0, hh);
    s.lineTo(-d * 0.35, hh);
    s.quadraticCurveTo(d * 0.45, 0, -d * 0.35, -hh);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: w, bevelEnabled: false, curveSegments: 4
    });
    // X 軸轉為沿寬度展開，截面朝 +Z
    geo.rotateY(Math.PI / 2);
    geo.translate(-w * 0.5, 0, 0);
    geo.computeVertexNormals();
    return geo;
  });
}
function makeOrganicShapeGeo(rx, rz, seed, segs, amp) {
  const n = segs || 24, a = amp === undefined ? 0.2 : amp;
  const key = `org:${rx.toFixed(2)}:${rz.toFixed(2)}:${seed}:${n}:${a.toFixed(2)}`;
  return sharedGeo(key, () => {
    const R = mulberry32(seed);
    const p1 = R() * Math.PI * 2, p2 = R() * Math.PI * 2, p3 = R() * Math.PI * 2;
    const shape = new THREE.Shape();
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2;
      const mod = 1 + a * (0.52 * Math.sin(th * 2 + p1) + 0.33 * Math.cos(th * 3 + p2) + 0.15 * Math.sin(th * 5 + p3));
      const x = Math.cos(th) * rx * mod, y = Math.sin(th) * rz * mod;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape, 1);
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  });
}
function makeOrganicRimGeo(rx, rz, seed, segs, amp, thick) {
  const n = segs || 24, a = amp === undefined ? 0.2 : amp, thk = thick || 0.18;
  const key = `orgrim:${rx.toFixed(2)}:${rz.toFixed(2)}:${seed}:${n}:${a.toFixed(2)}:${thk.toFixed(2)}`;
  return sharedGeo(key, () => {
    const R = mulberry32(seed);
    const p1 = R() * Math.PI * 2, p2 = R() * Math.PI * 2, p3 = R() * Math.PI * 2;
    const outer = new THREE.Shape();
    const inner = new THREE.Path();
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2;
      const mod = 1 + a * (0.52 * Math.sin(th * 2 + p1) + 0.33 * Math.cos(th * 3 + p2) + 0.15 * Math.sin(th * 5 + p3));
      const ox = Math.cos(th) * (rx + thk) * mod, oy = Math.sin(th) * (rz + thk) * mod;
      const ix = Math.cos(th) * (rx * 0.94) * mod, iy = Math.sin(th) * (rz * 0.94) * mod;
      if (i === 0) { outer.moveTo(ox, oy); inner.moveTo(ix, iy); }
      else { outer.lineTo(ox, oy); inner.lineTo(ix, iy); }
    }
    outer.closePath(); inner.closePath();
    outer.holes.push(inner);
    const geo = new THREE.ShapeGeometry(outer, 1);
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  });
}
function makeRubbleChunkGeo(variant) {
  return sharedGeo(`rubble:${variant}`, () => {
    const base = new THREE.DodecahedronGeometry(0.5, 1);
    const pos = base.attributes.position;
    const R = mulberry32(7331 + variant * 997);
    const kx = 0.8 + R() * 0.55, ky = 0.45 + R() * 0.4, kz = 0.75 + R() * 0.55;
    const ph1 = R() * 6.28, ph2 = R() * 6.28;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const n = 0.78 + 0.28 * Math.sin(x * 5.2 + ph1) * Math.cos(y * 4.7 + ph2) + 0.16 * Math.sin(z * 6.1 + x * 3.3);
      pos.setXYZ(i, x * kx * n, y * ky * n, z * kz * n);
    }
    base.computeVertexNormals();
    return base;
  });
}
function getDetailTier() {
  return settings.quality === 'low' ? 0 : settings.quality === 'high' ? 2 : 1;
}
function detailMaxDist() {
  const t = getDetailTier();
  return t === 0 ? 0 : t === 2 ? 32 : 21;
}
// 遠距離細節裁剪清單（封堵物釘子/書本/漣漪/門把鉸鏈/窗格細條/實體利齒與爪指）
let lodItems = [];
let detailRefs = {
  baseboardPool: null, seamPool: null, cornerPool: null,
  louverPool: null, pillarCapInst: null, pillarBaseInst: null,
  pipeFlangeInst: null
};
// 空間分桶的局部細節環（只在鏡頭附近 ~36-50m 畫高細節建築線腳，大幅降低手機三角形數量）
const LOCAL_DETAIL = {
  bucketSize: CELL * 2,
  wallBuckets: new Map(),
  cornerBuckets: new Map(),
  spotBuckets: new Map(),
  lastCx: -9999, lastCz: -9999, lastTier: -1,
  wallCap: 720, cornerCap: 760, spotCap: 340,
  dirty: true
};
function clearDetailState() {
  lodItems = [];
  LOCAL_DETAIL.wallBuckets.clear();
  LOCAL_DETAIL.cornerBuckets.clear();
  LOCAL_DETAIL.spotBuckets.clear();
  LOCAL_DETAIL.lastCx = -9999; LOCAL_DETAIL.lastCz = -9999; LOCAL_DETAIL.lastTier = -1;
  LOCAL_DETAIL.dirty = true;
  detailRefs = {
    baseboardPool: null, seamPool: null, cornerPool: null,
    louverPool: null, pillarCapInst: null, pillarBaseInst: null,
    pipeFlangeInst: null
  };
}
function registerLodDetail(obj, distMul) {
  if (!obj) return;
  lodItems.push({ obj, mul: distMul || 1 });
}
function bucketPush(map, x, z, item) {
  const bx = Math.floor(x / LOCAL_DETAIL.bucketSize);
  const bz = Math.floor(z / LOCAL_DETAIL.bucketSize);
  const k = bx + ',' + bz;
  let arr = map.get(k);
  if (!arr) { arr = []; map.set(k, arr); }
  arr.push(item);
}
const _lodMat = new THREE.Matrix4(), _lodQ = new THREE.Quaternion(),
      _lodE = new THREE.Euler(), _lodV = new THREE.Vector3(), _lodS = new THREE.Vector3(1, 1, 1);
function refreshLocalDetailPools(center, force) {
  const tier = getDetailTier();
  const bs = LOCAL_DETAIL.bucketSize;
  const cx = Math.floor(center.x / bs), cz = Math.floor(center.z / bs);
  if (!force && !LOCAL_DETAIL.dirty && cx === LOCAL_DETAIL.lastCx && cz === LOCAL_DETAIL.lastCz && tier === LOCAL_DETAIL.lastTier) return;
  LOCAL_DETAIL.lastCx = cx; LOCAL_DETAIL.lastCz = cz; LOCAL_DETAIL.lastTier = tier; LOCAL_DETAIL.dirty = false;
  const bp = detailRefs.baseboardPool, sp = detailRefs.seamPool,
        cp = detailRefs.cornerPool, lp = detailRefs.louverPool;
  if (tier === 0) {
    if (bp) bp.visible = false;
    if (sp) sp.visible = false;
    if (cp) cp.visible = false;
    if (lp) lp.visible = false;
    return;
  }
  const rad = tier === 2 ? 46 : 33;
  const rad2 = rad * rad;
  const br = Math.ceil(rad / bs);
  if (bp || sp) {
    let wn = 0, sn = 0;
    const capW = bp ? bp.instanceMatrix.count : 0;
    const capS = sp ? sp.instanceMatrix.count : 0;
    for (let dz = -br; dz <= br; dz++) for (let dx = -br; dx <= br; dx++) {
      const list = LOCAL_DETAIL.wallBuckets.get((cx + dx) + ',' + (cz + dz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const w = list[i];
        const d2 = (w.x - center.x) ** 2 + (w.z - center.z) ** 2;
        if (d2 > rad2) continue;
        _lodE.set(0, w.rot ? Math.PI / 2 : 0, 0); _lodQ.setFromEuler(_lodE);
        _lodV.set(w.x, 0, w.z);
        _lodMat.compose(_lodV, _lodQ, _lodS);
        if (bp && wn < capW) bp.setMatrixAt(wn++, _lodMat);
        if (sp && tier === 2 && sn < capS) sp.setMatrixAt(sn++, _lodMat);
      }
    }
    if (bp) { bp.count = wn; bp.visible = wn > 0; bp.instanceMatrix.needsUpdate = true; }
    if (sp) { sp.count = tier === 2 ? sn : 0; sp.visible = tier === 2 && sn > 0; sp.instanceMatrix.needsUpdate = true; }
  }
  if (cp) {
    let cn = 0;
    const capC = cp.instanceMatrix.count;
    const cRad2 = (tier === 2 ? 40 : 28) ** 2;
    for (let dz = -br; dz <= br; dz++) for (let dx = -br; dx <= br; dx++) {
      const list = LOCAL_DETAIL.cornerBuckets.get((cx + dx) + ',' + (cz + dz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        const d2 = (c.x - center.x) ** 2 + (c.z - center.z) ** 2;
        if (d2 > cRad2) continue;
        if (cn >= capC) break;
        _lodMat.makeTranslation(c.x, 0, c.z);
        cp.setMatrixAt(cn++, _lodMat);
      }
    }
    cp.count = cn; cp.visible = cn > 0; cp.instanceMatrix.needsUpdate = true;
  }
  if (lp) {
    let ln = 0;
    const capL = lp.instanceMatrix.count;
    const lRad2 = (tier === 2 ? 42 : 28) ** 2;
    for (let dz = -br; dz <= br; dz++) for (let dx = -br; dx <= br; dx++) {
      const list = LOCAL_DETAIL.spotBuckets.get((cx + dx) + ',' + (cz + dz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const d2 = (p.x - center.x) ** 2 + (p.z - center.z) ** 2;
        if (d2 > lRad2) continue;
        if (ln >= capL) break;
        _lodE.set(0, p.rotY, 0); _lodQ.setFromEuler(_lodE);
        _lodV.set(p.x, WALL_H - 0.028, p.z);
        _lodMat.compose(_lodV, _lodQ, _lodS);
        lp.setMatrixAt(ln++, _lodMat);
      }
    }
    lp.count = ln; lp.visible = ln > 0; lp.instanceMatrix.needsUpdate = true;
  }
}
const _lodPos = new THREE.Vector3();
let _lodCheckT = 0;
function updateDetailLOD(center, force) {
  const now = performance.now();
  if (!force && now - _lodCheckT < 180) return;
  _lodCheckT = now;
  refreshLocalDetailPools(center, force);
  const tier = getDetailTier();
  const baseD = detailMaxDist();
  for (let i = lodItems.length - 1; i >= 0; i--) {
    const it = lodItems[i];
    if (!it.obj.parent) { lodItems.splice(i, 1); continue; }
    if (tier === 0) { it.obj.visible = false; continue; }
    it.obj.getWorldPosition(_lodPos);
    const md = baseD * it.mul;
    it.obj.visible = ((_lodPos.x - center.x) ** 2 + (_lodPos.z - center.z) ** 2) <= md * md;
  }
  for (let i = 0; i < G.enemies.length; i++) {
    const e = G.enemies[i];
    if (e.dead || !e.mesh.detailGroups || !e.mesh.detailGroups.length) continue;
    if (tier === 0) {
      for (let j = 0; j < e.mesh.detailGroups.length; j++) e.mesh.detailGroups[j].visible = false;
      continue;
    }
    const p = e.mesh.group.position;
    const md = (tier === 2 ? 26 : 18);
    const vis = ((p.x - center.x) ** 2 + (p.z - center.z) ** 2) <= md * md;
    for (let j = 0; j < e.mesh.detailGroups.length; j++) e.mesh.detailGroups[j].visible = vis;
  }
}
function applyDetailTierSettings() {
  const tier = getDetailTier();
  if (detailRefs.pillarCapInst) detailRefs.pillarCapInst.visible = tier > 0;
  if (detailRefs.pillarBaseInst) detailRefs.pillarBaseInst.visible = tier > 0;
  if (detailRefs.pipeFlangeInst) detailRefs.pipeFlangeInst.visible = tier > 0;
  LOCAL_DETAIL.dirty = true;
  if (typeof camera !== 'undefined') updateDetailLOD(camera.position, true);
}
function updatePuddleMaterialsFx(fx) {
  for (const pm of FX.puddleMats) {
    pm.normalMap = fx ? puddleNormalTex : null;
    pm.envMapIntensity = fx ? 1.85 : 1.0;
    pm.clearcoat = fx ? 1.0 : 0.4;
    pm.clearcoatRoughness = fx ? 0.03 : 0.15;
    pm.emissiveIntensity = fx ? 0.08 : 0.55;
    pm.needsUpdate = true;
  }
}

/* ---------------- 迷宮生成 ---------------- */
let mazeGroup = null, wallBoxes = [], propBoxes = [], lightPanels = [], flickerPanels = [], wallSegs = [], mazeWalls = null;
let blockedSegs = new Set(), blockedCells = new Set();  // 封堵區（固定格局，多人同圖）
function generateMaze(seed, cfg) {
  cfg = cfg || LEVELS['0'];
  rng = mulberry32(seed || 12345);
  // 層級氛圍：背景/霧/材質色調/燈光/PMREM 環境反射
  scene.background.setHex(cfg.bg);
  wallMat.color.setHex(cfg.wallTint); floorMat.color.setHex(cfg.floorTint);
  ceilMat.color.setHex(cfg.ceilTint);
  FX.puddleMats = [];
  FX.poolSlots.forEach(sl => { sl.panelIdx = -1; sl.curI = 0; sl.targetI = 0; });
  haloSlots.forEach(sl => { sl.disc.visible = sl.cone.visible = false; sl.alpha = 0;
    sl.disc.material.color.setHex(cfg.panel); sl.cone.material.color.setHex(cfg.panel); });
  dustMat.color.setHex(cfg.panel);
  applyLightingCalibration(cfg);
  if (mazeGroup) { scene.remove(mazeGroup); }
  clearDetailState();
  mazeGroup = new THREE.Group();
  wallBoxes = []; propBoxes = []; lightPanels = []; flickerPanels = [];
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
    const [dx, dy, a, b] = opts[(rng() * opts.length) | 0];
    walls[y][x][a] = false; walls[y + dy][x + dx][b] = false;
    visited[y + dy][x + dx] = true;
    stack.push([x + dx, y + dy]);
  }
  // 大量打通內牆：寬走廊、少死路，空間開闊（外圈邊界保留）
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    if (x < GRID - 1 && rng() < cfg.openRate) { walls[y][x].e = false; walls[y][x + 1].w = false; }
    if (y < GRID - 1 && rng() < cfg.openRate) { walls[y][x].s = false; walls[y + 1][x].n = false; }
  }
  // 挖出數間大房間（2×2 ~ 4×3 格全打通）
  const carveRoom = (rx, ry, rw, rh) => {
    for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) {
      if (x < rx + rw - 1) { walls[y][x].e = false; walls[y][x + 1].w = false; }
      if (y < ry + rh - 1) { walls[y][x].s = false; walls[y + 1][x].n = false; }
    }
  };
  for (let i = 0; i < cfg.rooms; i++) {
    const rw = 2 + ((rng() * 3) | 0), rh = 2 + ((rng() * 2) | 0);
    carveRoom((rng() * (GRID - rw)) | 0, (rng() * (GRID - rh)) | 0, rw, rh);
  }
  carveRoom(0, 0, 3, 3);   // 出生區保證開闊，不被牆包住
  mazeWalls = walls;       // 供地圖迷霧繪製（固定格局）
  const half = GRID * CELL / 2;
  const segs = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
    const cx = x * CELL - half + CELL / 2, cz = y * CELL - half + CELL / 2;
    if (walls[y][x].n) segs.push([cx, cz - CELL / 2, 0]);
    if (walls[y][x].w) segs.push([cx - CELL / 2, cz, 1]);
    if (y === GRID - 1 && walls[y][x].s) segs.push([cx, cz + CELL / 2, 0]);
    if (x === GRID - 1 && walls[y][x].e) segs.push([cx + CELL / 2, cz, 1]);
  }
  wallSegs = segs.map(([x, z, rot]) => ({ x, z, rot }));   // 供物件貼牆放置（種子決定，多人同圖）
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
  // 牆面踢腳板／冠飾線腳／壁紙接縫壓條／牆角收邊（空間分桶局部 InstancedMesh 池，近距離全開、遠處不畫省效能）
  {
    const baseHex = cfg.id === '1' ? 0x3b4045 : cfg.id === '2' ? 0x3d2e22 :
      cfg.id === '27' ? 0x3e2a16 : cfg.id === '13' ? 0x3c4c3a :
      cfg.id === 'manila' ? 0x735230 : 0x5c4a28;
    const seamHex = cfg.id === '1' ? 0x62686e : cfg.id === '2' ? 0x685038 :
      cfg.id === '27' ? 0x5c3e1e : cfg.id === '13' ? 0x5e785a :
      cfg.id === 'manila' ? 0xa3784a : 0x9c8646;
    const trimMat = stdMatCached(baseHex, 0.78, 0.08);
    const seamMat = stdMatCached(seamHex, 0.86, 0.04);
    const baseGeo = sharedGeo('wall:baseCrown', () => mergeGeos([
      // 踢腳板（底緣＋垂直面＋斜倒角＋上緣細收邊）
      makeProfileBandGeo(CELL + 0.28, [
        [0.0, 0.036], [0.135, 0.036], [0.175, 0.018], [0.20, 0.0]
      ], true, 0.15),
      // 頂部陰影冠線腳（Ceiling Crown Molding）
      makeProfileBandGeo(CELL + 0.28, [
        [WALL_H - 0.14, 0.0], [WALL_H - 0.105, 0.022], [WALL_H - 0.04, 0.038], [WALL_H, 0.038]
      ], true, 0.15)
    ]));
    const seamGeo = sharedGeo('wall:seamBattens', () => {
      const m1 = new THREE.Matrix4().makeTranslation(-CELL * 0.34, 0, 0);
      const m2 = new THREE.Matrix4().makeTranslation(CELL * 0.34, 0, 0);
      const strip = makeProfileBandGeo(0.068, [
        [0.20, 0.0], [0.20, 0.011], [WALL_H - 0.14, 0.011], [WALL_H - 0.14, 0.0]
      ], true, 0.15);
      // 加上兩側斜邊讓壓條近看有立體受光
      const leftB = new THREE.BoxGeometry(0.018, WALL_H - 0.34, 0.016);
      const out = mergeGeos([
        { geo: strip, mat4: m1 },
        { geo: strip, mat4: m2 },
        { geo: leftB, mat4: new THREE.Matrix4().makeTranslation(0, 0.20 + (WALL_H - 0.34) * 0.5, 0.156) },
        { geo: leftB, mat4: new THREE.Matrix4().makeTranslation(0, 0.20 + (WALL_H - 0.34) * 0.5, -0.156) }
      ]);
      strip.dispose(); leftB.dispose();
      return out;
    });
    const cornerGeo = sharedGeo('wall:cornerTrim', () => mergeGeos([
      makeChamferPostGeo(0.355, WALL_H, 0.355, 0.042),
      makeChamferPostGeo(0.41, 0.22, 0.41, 0.045),
      { geo: makeChamferPostGeo(0.40, 0.14, 0.40, 0.045), mat4: new THREE.Matrix4().makeTranslation(0, WALL_H - 0.14, 0) }
    ]));
    segs.forEach(([x, z, rot]) => bucketPush(LOCAL_DETAIL.wallBuckets, x, z, { x, z, rot }));
    // 偵測實際牆角／T 型／十字／牆端點，只放必要收邊柱
    for (let gy = 0; gy <= GRID; gy++) for (let gx = 0; gx <= GRID; gx++) {
      const n = (gy > 0 && gx < GRID && walls[gy - 1][gx].w) || (gy > 0 && gx === GRID && walls[gy - 1][GRID - 1].e);
      const s2 = (gy < GRID && gx < GRID && walls[gy][gx].w) || (gy < GRID && gx === GRID && walls[gy][GRID - 1].e);
      const w2 = (gx > 0 && gy < GRID && walls[gy][gx - 1].n) || (gx > 0 && gy === GRID && walls[GRID - 1][gx - 1].s);
      const e2 = (gx < GRID && gy < GRID && walls[gy][gx].n) || (gx < GRID && gy === GRID && walls[GRID - 1][gx].s);
      const deg = (n ? 1 : 0) + (s2 ? 1 : 0) + (w2 ? 1 : 0) + (e2 ? 1 : 0);
      if (deg === 0 || (n && s2 && !e2 && !w2) || (e2 && w2 && !n && !s2)) continue;
      bucketPush(LOCAL_DETAIL.cornerBuckets, gx * CELL - half, gy * CELL - half,
        { x: gx * CELL - half, z: gy * CELL - half });
    }
    const basePool = new THREE.InstancedMesh(baseGeo, trimMat, LOCAL_DETAIL.wallCap);
    const seamPool = new THREE.InstancedMesh(seamGeo, seamMat, LOCAL_DETAIL.wallCap);
    const cornerPool = new THREE.InstancedMesh(cornerGeo, trimMat, LOCAL_DETAIL.cornerCap);
    basePool.frustumCulled = seamPool.frustumCulled = cornerPool.frustumCulled = false;
    basePool.count = seamPool.count = cornerPool.count = 0;
    basePool.visible = seamPool.visible = cornerPool.visible = false;
    mazeGroup.add(basePool); mazeGroup.add(seamPool); mazeGroup.add(cornerPool);
    detailRefs.baseboardPool = basePool;
    detailRefs.seamPool = seamPool;
    detailRefs.cornerPool = cornerPool;
  }
  // 地板 / 天花板
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(GRID * CELL, GRID * CELL), floorMat);
  floor.rotation.x = -Math.PI / 2; mazeGroup.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(GRID * CELL, GRID * CELL), ceilMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.y = WALL_H; mazeGroup.add(ceil);
  // 日光燈面板 + 中空嵌入式鋁框 + 近距離防眩格柵與壓耳細節
  const panelGeo = sharedGeo('fix:panel', () => new THREE.BoxGeometry(2.3, 0.05, 0.7));
  const frameGeo = sharedGeo('fix:frameHollow', () => makeHollowFrameGeo(2.58, 0.96, 0.13, 0.082));
  const louverGeo = sharedGeo('fix:louver', () => makeFixtureLouverGeo());
  const frameMat = stdMatCached(0x3c3626, 0.50, 0.52);
  const louverMat = stdMatCached(0x7d7660, 0.36, 0.68);
  const panelMat = new THREE.MeshBasicMaterial({ color:cfg.panel });
  panelMat.color.multiplyScalar(1.55);   // 超過 1 的亮度配合 ACES 形成燈管輝光感
  const spots = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++)
    if ((x + y) % 2 === 0 && rng() < 0.62)   // 大圖降低遠處燈具密度（InstancedMesh＋霧效遮擋）
      spots.push([x * CELL - half + CELL / 2, y * CELL - half + CELL / 2]);
  // 預先挑出 16 盞獨立閃爍燈，避免與靜態燈管重疊閃爍
  const flickerIdxSet = new Set();
  const flickerPicks = [];
  for (let i = 0; i < 16 && flickerPicks.length < spots.length; i++) {
    let pick = (rng() * spots.length) | 0;
    let tries = 0;
    while (flickerIdxSet.has(pick) && tries < 20) { pick = (pick + 1) % spots.length; tries++; }
    if (!flickerIdxSet.has(pick)) { flickerIdxSet.add(pick); flickerPicks.push(pick); }
  }
  const panels = new THREE.InstancedMesh(panelGeo, panelMat, spots.length);
  const frames = new THREE.InstancedMesh(frameGeo, frameMat, spots.length);
  const louverPool = new THREE.InstancedMesh(louverGeo, louverMat, LOCAL_DETAIL.spotCap);
  louverPool.frustumCulled = false; louverPool.count = 0; louverPool.visible = false;
  detailRefs.louverPool = louverPool;
  fixtureFrameRef = frames;
  frames.visible = getDetailTier() > 0 || isFxOn();
  const panelCol = new THREE.Color();
  spots.forEach(([x, z], i) => {
    const rotY = (i % 2) * Math.PI / 2;
    e.set(0, rotY, 0); q.setFromEuler(e);
    v.set(x, WALL_H - 0.032, z); m.compose(v, q, s);
    panels.setMatrixAt(i, m);
    v.set(x, WALL_H - 0.042, z); m.compose(v, q, s);
    frames.setMatrixAt(i, m);
    bucketPush(LOCAL_DETAIL.spotBuckets, x, z, { x, z, rotY });
    // 熄滅區：以格座標雜湊出整片暗區，少數燈管全滅、部分半亮（固定格局、多人一致）
    const gx = Math.round((x + half) / CELL), gz = Math.round((z + half) / CELL);
    const zone = Math.sin(gx * 12.9898 + gz * 78.233) * 43758.5453;
    const zf = zone - Math.floor(zone);
    const dim = zf < 0.07 ? 0.04 : zf < 0.16 ? 0.45 : 1;
    // 被選為獨立閃爍燈的位置隱藏靜態燈板，由 flickerPanels 單獨接管
    panelCol.setScalar(flickerIdxSet.has(i) ? 0 : dim); panels.setColorAt(i, panelCol);
    if (dim > 0.2 && !flickerIdxSet.has(i)) lightPanels.push({ x, z, dim });   // 全滅的燈不放點光源
  });
  if (panels.instanceColor) panels.instanceColor.needsUpdate = true;
  mazeGroup.add(frames);
  mazeGroup.add(panels);
  mazeGroup.add(louverPool);
  // 少數獨立閃爍燈（置入同一燈框高度，不重複疊層）
  for (const idx of flickerPicks) {
    const p = spots[idx];
    const mesh = new THREE.Mesh(panelGeo,
      new THREE.MeshBasicMaterial({ color:cfg.panel }));
    mesh.position.set(p[0], WALL_H - 0.034, p[1]);
    mesh.rotation.y = (idx % 2) * Math.PI / 2;
    mazeGroup.add(mesh);
    const fp = { mesh, x:p[0], z:p[1], phase:rng() * 100, state:1, next:0,
      base:new THREE.Color(cfg.panel).multiplyScalar(1.55) };
    flickerPanels.push(fp);
    lightPanels.push({ x:p[0], z:p[1], dim:1, flickerRef:fp });
  }
  // Level 1 混凝土柱子（倒角柱身＋柱頭托座＋階梯柱礎＋警示護角腰帶）
  if (cfg.pillars) {
    const pillarMat = stdMatCached(0x7d8287, 0.92, 0.04);
    const trimPMat = stdMatCached(0x5b6066, 0.85, 0.08);
    const bandMat = stdMatCached(0xc9a93c, 0.72, 0.12);
    const spotsP = [];
    for (let y = 2; y < GRID - 1; y += 3) for (let x = 2; x < GRID - 1; x += 3)
      spotsP.push(cellCenter(x, y));
    const pillarGeo = sharedGeo('l1:pillarShaft', () => makeChamferPostGeo(0.92, WALL_H, 0.92, 0.065));
    const bandGeo = sharedGeo('l1:pillarBand', () => bevelBoxGeo(0.98, 0.46, 0.98, 0.028, 1));
    const baseGeoP = sharedGeo('l1:pillarBase', () => mergeGeos([
      { geo: new THREE.BoxGeometry(1.16, 0.18, 1.16), mat4: new THREE.Matrix4().makeTranslation(0, 0.09, 0) },
      { geo: bevelBoxGeo(1.06, 0.14, 1.06, 0.025, 1), mat4: new THREE.Matrix4().makeTranslation(0, 0.25, 0) }
    ]));
    const capGeoP = sharedGeo('l1:pillarCap', () => mergeGeos([
      { geo: bevelBoxGeo(1.08, 0.14, 1.08, 0.025, 1), mat4: new THREE.Matrix4().makeTranslation(0, WALL_H - 0.24, 0) },
      { geo: new THREE.BoxGeometry(1.24, 0.17, 1.24), mat4: new THREE.Matrix4().makeTranslation(0, WALL_H - 0.085, 0) }
    ]));
    const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, spotsP.length);
    const bands = new THREE.InstancedMesh(bandGeo, bandMat, spotsP.length);
    const bases = new THREE.InstancedMesh(baseGeoP, trimPMat, spotsP.length);
    const caps = new THREE.InstancedMesh(capGeoP, trimPMat, spotsP.length);
    const pm = new THREE.Matrix4();
    spotsP.forEach(([px, pz], i) => {
      pm.makeTranslation(px, 0, pz); pillars.setMatrixAt(i, pm); bases.setMatrixAt(i, pm); caps.setMatrixAt(i, pm);
      pm.makeTranslation(px, 1.1, pz); bands.setMatrixAt(i, pm);
      propBoxes.push({ minX:px - 0.46, maxX:px + 0.46, minZ:pz - 0.46, maxZ:pz + 0.46, minY:0, maxY:WALL_H });
    });
    bases.visible = caps.visible = getDetailTier() > 0;
    detailRefs.pillarBaseInst = bases;
    detailRefs.pillarCapInst = caps;
    mazeGroup.add(pillars); mazeGroup.add(bands); mazeGroup.add(bases); mazeGroup.add(caps);
  }
  if (cfg.pipes) {
    // 改用 InstancedMesh（大幅降 draw call），並提高圓柱分段＋法蘭連接環
    const pipeMat = stdMatCached(0x6a5138, 0.55, 0.62);
    const pipeMat2 = stdMatCached(0x8a3324, 0.58, 0.48);
    const flangeMat = stdMatCached(0x4a3d30, 0.5, 0.72);
    const pipeList0 = [], pipeList1 = [], flangeList = [];
    for (const seg of wallSegs) {
      if (pipeList0.length >= 88 || rng() < 0.72) continue;
      if (Math.abs(Math.abs(seg.x) - half) < 0.01 || Math.abs(Math.abs(seg.z) - half) < 0.01) continue;
      const nx = seg.rot === 1 ? 1 : 0, nz = seg.rot === 0 ? 1 : 0;
      const tx = seg.rot === 0 ? 1 : 0, tz = seg.rot === 1 ? 1 : 0;
      pipeList0.push({ x: seg.x + nx * 0.27, y: 3.55, z: seg.z + nz * 0.27, rot: seg.rot });
      pipeList1.push({ x: seg.x + nx * 0.24, y: 3.25, z: seg.z + nz * 0.24, rot: seg.rot });
      for (const off of [-CELL * 0.34, 0, CELL * 0.34]) {
        flangeList.push({ x: seg.x + nx * 0.27 + tx * off, y: 3.55, z: seg.z + nz * 0.27 + tz * off, rot: seg.rot, s: 1 });
        flangeList.push({ x: seg.x + nx * 0.24 + tx * off, y: 3.25, z: seg.z + nz * 0.24 + tz * off, rot: seg.rot, s: 0.78 });
      }
    }
    const pipeGeo0 = sharedGeo('l2:pipe0', () => new THREE.CylinderGeometry(0.11, 0.11, CELL, 14));
    const pipeGeo1 = sharedGeo('l2:pipe1', () => new THREE.CylinderGeometry(0.08, 0.08, CELL, 12));
    const flangeGeo = sharedGeo('l2:flange', () => mergeGeos([
      new THREE.CylinderGeometry(0.155, 0.155, 0.09, 12),
      { geo: new THREE.BoxGeometry(0.06, 0.12, 0.28), mat4: new THREE.Matrix4().makeTranslation(0, 0, -0.05) }
    ]));
    const instP0 = new THREE.InstancedMesh(pipeGeo0, pipeMat, Math.max(1, pipeList0.length));
    const instP1 = new THREE.InstancedMesh(pipeGeo1, pipeMat2, Math.max(1, pipeList1.length));
    const instF = new THREE.InstancedMesh(flangeGeo, flangeMat, Math.max(1, flangeList.length));
    const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), pe = new THREE.Euler(),
          pv = new THREE.Vector3(), ps = new THREE.Vector3(1, 1, 1);
    pipeList0.forEach((p, i) => {
      pe.set(p.rot === 1 ? Math.PI / 2 : 0, 0, p.rot === 0 ? Math.PI / 2 : 0);
      pq.setFromEuler(pe); pv.set(p.x, p.y, p.z); pm.compose(pv, pq, ps); instP0.setMatrixAt(i, pm);
    });
    pipeList1.forEach((p, i) => {
      pe.set(p.rot === 1 ? Math.PI / 2 : 0, 0, p.rot === 0 ? Math.PI / 2 : 0);
      pq.setFromEuler(pe); pv.set(p.x, p.y, p.z); pm.compose(pv, pq, ps); instP1.setMatrixAt(i, pm);
    });
    flangeList.forEach((f, i) => {
      pe.set(f.rot === 1 ? Math.PI / 2 : 0, 0, f.rot === 0 ? Math.PI / 2 : 0);
      pq.setFromEuler(pe); pv.set(f.x, f.y, f.z); ps.setScalar(f.s);
      pm.compose(pv, pq, ps); instF.setMatrixAt(i, pm);
    });
    instP0.count = pipeList0.length; instP1.count = pipeList1.length; instF.count = flangeList.length;
    instF.visible = getDetailTier() > 0;
    detailRefs.pipeFlangeInst = instF;
    mazeGroup.add(instP0); mazeGroup.add(instP1); mazeGroup.add(instF);
  }

  if (cfg.plants) {   // Level 13 溫室植被（InstancedMesh 雙層樹冠＋樹幹根基）
    const leafMat = stdMatCached(0x3e7a34, 0.92, 0);
    const trunkMat = stdMatCached(0x4a5a34, 0.98, 0);
    const spotsPl = [];
    for (let i = 0; i < 260; i++) {
      const cx = (rng() * GRID) | 0, cy = (rng() * GRID) | 0;
      if (blockedCells.has(cx + ',' + cy)) continue;
      const [px, pz] = cellCenter(cx, cy);
      spotsPl.push([px + (rng() * 2 - 1) * 1.7, pz + (rng() * 2 - 1) * 1.7, 0.85 + rng() * 0.35, rng() * 6.28]);
    }
    const leafGeo = sharedGeo('l13:leaf', () => mergeGeos([
      { geo: new THREE.ConeGeometry(0.62, 1.15, 10), mat4: new THREE.Matrix4().makeTranslation(0, 0.98, 0) },
      { geo: new THREE.ConeGeometry(0.46, 0.95, 10), mat4: new THREE.Matrix4().makeTranslation(0, 1.52, 0) },
      { geo: new THREE.ConeGeometry(0.30, 0.65, 8), mat4: new THREE.Matrix4().makeTranslation(0, 1.98, 0) }
    ]));
    const trunkGeo = sharedGeo('l13:trunk', () => mergeGeos([
      { geo: new THREE.CylinderGeometry(0.08, 0.14, 0.85, 10), mat4: new THREE.Matrix4().makeTranslation(0, 0.425, 0) },
      { geo: new THREE.CylinderGeometry(0.16, 0.24, 0.14, 10), mat4: new THREE.Matrix4().makeTranslation(0, 0.07, 0) }
    ]));
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, spotsPl.length);
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spotsPl.length);
    const pm2 = new THREE.Matrix4(), pq2 = new THREE.Quaternion(), pe2 = new THREE.Euler(),
          pv2 = new THREE.Vector3(), ps2 = new THREE.Vector3();
    spotsPl.forEach(([px, pz, sc, ry], i) => {
      pe2.set(0, ry, 0); pq2.setFromEuler(pe2); pv2.set(px, 0, pz); ps2.setScalar(sc);
      pm2.compose(pv2, pq2, ps2); leaves.setMatrixAt(i, pm2); trunks.setMatrixAt(i, pm2);
    });
    mazeGroup.add(leaves); mazeGroup.add(trunks);
  }
  if (cfg.wood) {     // Level 27 木樑柱（倒角柱身＋柱礎＋頂部牛腿柱頭）
    const beamMat = stdMatCached(0x6e4e28, 0.9, 0.04);
    const beamTrimMat = stdMatCached(0x4a341a, 0.88, 0.05);
    const spotsB = [];
    for (let y = 2; y < GRID - 1; y += 4) for (let x = 2; x < GRID - 1; x += 4)
      spotsB.push(cellCenter(x, y));
    const beamGeo = sharedGeo('l27:beam', () => makeChamferPostGeo(0.52, WALL_H, 0.52, 0.045));
    const beamBaseGeo = sharedGeo('l27:beamBase', () => mergeGeos([
      { geo: bevelBoxGeo(0.68, 0.20, 0.68, 0.025, 1), mat4: new THREE.Matrix4().makeTranslation(0, 0.10, 0) },
      { geo: bevelBoxGeo(0.60, 0.12, 0.60, 0.02, 1), mat4: new THREE.Matrix4().makeTranslation(0, 0.26, 0) },
      { geo: bevelBoxGeo(0.64, 0.14, 0.64, 0.02, 1), mat4: new THREE.Matrix4().makeTranslation(0, WALL_H - 0.26, 0) },
      { geo: bevelBoxGeo(0.76, 0.19, 0.76, 0.025, 1), mat4: new THREE.Matrix4().makeTranslation(0, WALL_H - 0.095, 0) }
    ]));
    const beams = new THREE.InstancedMesh(beamGeo, beamMat, spotsB.length);
    const beamTrims = new THREE.InstancedMesh(beamBaseGeo, beamTrimMat, spotsB.length);
    const bm = new THREE.Matrix4();
    spotsB.forEach(([px, pz], i) => {
      bm.makeTranslation(px, 0, pz); beams.setMatrixAt(i, bm); beamTrims.setMatrixAt(i, bm);
      propBoxes.push({ minX:px - 0.26, maxX:px + 0.26, minZ:pz - 0.26, maxZ:pz + 0.26, minY:0, maxY:WALL_H });
    });
    beamTrims.visible = getDetailTier() > 0;
    detailRefs.pillarBaseInst = beamTrims;
    mazeGroup.add(beams); mazeGroup.add(beamTrims);
  }
  /* ---- 邊界與死路封堵：多種形式，依層級風格，都有 hitbox ----
     位置由固定格局種子決定（多人同圖）；只堵邊界牆面與死路格，
     不封必要通路（出生/出口/環繞通道仍可達）。 */
  blockedSegs = new Set(); blockedCells = new Set();
  {
    const kindsByLevel = cfg.id === '1' ? ['collapse', 'shutter', 'furniture', 'damp']
      : cfg.id === '2' ? ['collapse', 'boards', 'shutter', 'damp']
      : cfg.id === '27' ? ['boards', 'furniture', 'collapse', 'damp']
      : cfg.id === '13' ? ['damp', 'furniture', 'collapse', 'boards']
      : cfg.id === 'manila' ? ['furniture', 'boards', 'damp', 'collapse']
      : ['collapse', 'furniture', 'boards', 'damp'];
    const portalPts = [];
    cfg.portals.flat().forEach(([cx, cy]) => {
      const [px, pz] = cellCenter(cx, cy);
      portalPts.push([cx === 0 ? -half : cx === GRID - 1 ? half : px,
                      cy === 0 ? -half : cy === GRID - 1 ? half : pz]);
    });
    const nearPortal = (x, z) => portalPts.some(([px, pz]) =>
      Math.hypot(px - x, pz - z) < CELL * 1.2);
    let kindIdx = 0;
    const nextKind = () => kindsByLevel[(kindIdx++) % kindsByLevel.length];
    // 邊界封堵：挑間隔開的邊界牆段
    const boundary = wallSegs.map((seg, i) => ({ seg, i })).filter(({ seg }) =>
      (Math.abs(Math.abs(seg.x) - half) < 0.01 || Math.abs(Math.abs(seg.z) - half) < 0.01) &&
      !nearPortal(seg.x, seg.z));
    for (let i = boundary.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      [boundary[i], boundary[j]] = [boundary[j], boundary[i]];
    }
    const chosenB = [];
    for (const cand of boundary) {
      if (chosenB.length >= 44) break;
      if (chosenB.some(c => Math.hypot(c.seg.x - cand.seg.x, c.seg.z - cand.seg.z) < CELL * 2.2)) continue;
      chosenB.push(cand);
    }
    for (const { seg, i } of chosenB) {
      blockedSegs.add(i);
      let nx = 0, nz = 0;
      if (seg.rot === 1) nx = seg.x < 0 ? 1 : -1; else nz = seg.z < 0 ? 1 : -1;
      const bx = seg.x + nx * 0.68, bz = seg.z + nz * 0.68;   // 封堵深約 1.1m，背部貼齊牆面
      const rotY = Math.atan2(nx, nz);
      const mesh = buildBlockage(nextKind(), cfg);
      mesh.position.set(bx, 0, bz); mesh.rotation.y = rotY;
      mazeGroup.add(mesh);
      addPropBox(bx, bz, rotY, CELL * 0.92, 1.2, 0, WALL_H);
    }
    // 死路封堵：只有一個開口的格子（葉節點，堵住不影響通路）
    const portalCells = new Set(cfg.portals.flat().map(([cx, cy]) => cx + ',' + cy));
    const deadEnds = [];
    for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) {
      if (x <= 2 && y <= 2) continue;                       // 出生區
      if (portalCells.has(x + ',' + y)) continue;
      const w = walls[y][x];
      const open = [!w.n, !w.s, !w.e, !w.w].filter(Boolean).length;
      if (open === 1) deadEnds.push([x, y, w]);
    }
    for (let i = deadEnds.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      [deadEnds[i], deadEnds[j]] = [deadEnds[j], deadEnds[i]];
    }
    let placedDead = 0;
    for (const [cx, cy, w] of deadEnds) {
      if (placedDead >= 40) break;
      if ([...blockedCells].some(k => {
        const [bx, by] = k.split(',').map(Number);
        return Math.abs(bx - cx) + Math.abs(by - cy) < 4;
      })) continue;
      placedDead++;
      blockedCells.add(cx + ',' + cy);
      const [ccx, ccz] = cellCenter(cx, cy);
      // 朝向唯一開口，堆在死路深處
      const ox = !w.e ? 1 : !w.w ? -1 : 0, oz = !w.s ? 1 : !w.n ? -1 : 0;
      const bx = ccx - ox * 0.7, bz = ccz - oz * 0.7;
      const rotY = Math.atan2(ox, oz);
      const mesh = buildBlockage(nextKind(), cfg);
      mesh.position.set(bx, 0, bz); mesh.rotation.y = rotY;
      mesh.scale.setScalar(1.25);
      mazeGroup.add(mesh);
      propBoxes.push({ minX:bx - 2.3, maxX:bx + 2.3, minZ:bz - 2.3, maxZ:bz + 2.3,
        minY:0, maxY:WALL_H });
    }
  }
  scene.add(mazeGroup);
}
/* 封堵模型（程式生成幾何堆疊）：collapse 塌天花板 / furniture 傢俱堆 /
   boards 木板釘死 / shutter 鐵捲門半落 / damp 積水潮牆。
   local +z 為正面（面向房間），寬約 4.4m、深約 1.1m。 */
function buildBlockage(kind, cfg) {
  const g = new THREE.Group();
  const detail = new THREE.Group();
  const M = (color, rough, metal) => stdMatCached(color, rough === undefined ? 0.9 : rough, metal || 0);
  const box = (w, h, d, mat, x, y, z, rx, ry, rz, parent) => {
    const geo = bevelBoxGeo(w, h, d, Math.min(0.022, w * 0.14, h * 0.14, d * 0.14), 1);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
    (parent || g).add(m); return m;
  };
  const plainBox = (w, h, d, mat, x, y, z, rx, ry, rz, parent) => {
    const m = new THREE.Mesh(sharedGeo(`pb:${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}`,
      () => new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
    (parent || g).add(m); return m;
  };
  const cyl = (r, h, mat, x, y, z, rx, rz, seg, parent) => {
    const n = seg || 12;
    const m = new THREE.Mesh(sharedGeo(`cyl:${r.toFixed(3)}:${h.toFixed(3)}:${n}`,
      () => new THREE.CylinderGeometry(r, r, h, n)), mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx; if (rz) m.rotation.z = rz;
    (parent || g).add(m); return m;
  };
  const R = mulberry32((kind.length * 131 + (cfg.layoutSeed % 997)) | 0);
  if (kind === 'collapse') {
    // 傾斜掉落的天花板板＋外露龍骨＋多面不規則瓦礫堆＋下垂曲線電線＋歪斜燈架
    const slabMat = M(cfg.pillars ? 0x8a8f94 : 0xb8a888, 0.94);
    const aluMat = M(0x8c9296, 0.42, 0.65);
    const wireMat = M(0x1f2022, 0.62, 0.15);
    box(4.4, 0.22, 2.2, slabMat, 0, 2.5, -0.1, 0.62, 0, 0.08);
    box(3.2, 0.18, 1.6, slabMat, -0.6, 1.15, 0.25, 0.95, 0.2, -0.12);
    // 外露 T 型龍骨鋁條
    for (let i = -2; i <= 2; i++) {
      plainBox(0.05, 0.06, 2.15, aluMat, i * 0.95, 2.60, -0.05, 0.62, 0, 0.08, detail);
    }
    plainBox(4.3, 0.05, 0.05, aluMat, 0, 2.62, 0.42, 0.62, 0, 0.08, detail);
    // 不規則碎石與石膏碎塊（共用 3 種多面體變體）
    const rubbleMats = [M(0x9a8a6a, 0.98), M(0x6a6e72, 0.96), M(0x85785c, 0.95)];
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(makeRubbleChunkGeo(i % 3), rubbleMats[i % 3]);
      m.position.set((R() * 2 - 1) * 1.9, 0.18 + R() * 0.72, (R() * 2 - 1) * 0.48);
      m.rotation.set(R() * 1.6, R() * 3.14, R() * 1.6);
      m.scale.set(0.42 + R() * 0.72, 0.38 + R() * 0.52, 0.42 + R() * 0.62);
      g.add(m);
    }
    // 細小碎屑（LOD）
    for (let i = 0; i < 8; i++) {
      const chip = new THREE.Mesh(makeRubbleChunkGeo((i + 1) % 3), rubbleMats[(i + 1) % 3]);
      chip.position.set((R() * 2 - 1) * 2.0, 0.08 + R() * 0.16, 0.3 + R() * 0.65);
      chip.rotation.set(R() * 3, R() * 3, R() * 3);
      chip.scale.set(0.18 + R() * 0.22, 0.12 + R() * 0.12, 0.18 + R() * 0.22);
      detail.add(chip);
    }
    // 下垂扭曲電線（TubeGeometry）
    const wireGeo1 = sharedGeo('col:wire1', () => {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.22, WALL_H, 0.12),
        new THREE.Vector3(1.36, WALL_H - 0.62, 0.24),
        new THREE.Vector3(1.26, WALL_H - 1.24, 0.10),
        new THREE.Vector3(1.42, WALL_H - 1.72, 0.16)
      ]);
      return new THREE.TubeGeometry(c, 16, 0.018, 7, false);
    });
    const wireGeo2 = sharedGeo('col:wire2', () => {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.42, WALL_H, 0.10),
        new THREE.Vector3(-1.58, WALL_H - 0.85, 0.28),
        new THREE.Vector3(-1.45, WALL_H - 1.65, 0.04),
        new THREE.Vector3(-1.60, WALL_H - 2.30, 0.18)
      ]);
      return new THREE.TubeGeometry(c, 16, 0.015, 6, false);
    });
    g.add(new THREE.Mesh(wireGeo1, wireMat));
    g.add(new THREE.Mesh(wireGeo2, wireMat));
    // 歪斜日光燈罩＋雙燈管＋端蓋
    const lampGrp = new THREE.Group();
    lampGrp.position.set(1.55, WALL_H - 1.78, 0.15); lampGrp.rotation.z = 0.48;
    const hoodMat = M(0x52565a, 0.45, 0.6);
    const tubeMat = sharedMat('col:tubeMat', () => new THREE.MeshBasicMaterial({ color: 0xcfc4a0 }));
    plainBox(1.78, 0.06, 0.34, hoodMat, 0, 0.05, 0, 0, 0, 0, lampGrp);
    cyl(0.024, 1.68, tubeMat, 0, -0.01, 0.08, 0, Math.PI / 2, 10, lampGrp);
    cyl(0.024, 1.68, tubeMat, 0, -0.01, -0.08, 0, Math.PI / 2, 10, lampGrp);
    plainBox(0.05, 0.11, 0.34, hoodMat, -0.88, 0.02, 0, 0, 0, 0, detail);
    g.add(lampGrp);
  } else if (kind === 'furniture') {
    // 倒角桌椅＋凹槽書架＋厚墊沙發＋門板櫃＋封帶紙箱
    const wood = M(0x7a5a34, 0.82), darkWood = M(0x543e22, 0.88), knobMat = M(0xb89a56, 0.35, 0.78);
    // 桌子：倒角桌面＋裙板＋斜腳＋腳墊
    box(2.24, 0.11, 1.14, wood, -0.7, 1.35, 0.1, 0.12, 0.25, 0.06);
    plainBox(1.92, 0.12, 0.86, darkWood, -0.7, 1.24, 0.1, 0.12, 0.25, 0.06, detail);
    [[-1.6, -0.3], [0.2, -0.3], [-1.6, 0.5], [0.2, 0.5]].forEach(([x, z]) => {
      cyl(0.045, 1.3, darkWood, x, 0.65, z, 0.1, 0.08, 10);
      cyl(0.056, 0.06, M(0x282420, 0.8), x - 0.05, 0.03, z + 0.06, 0, 0, 8, detail);
    });
    // 雙門收納櫃（凹框門板＋把手＋頂冠）
    box(1.12, 1.92, 0.52, darkWood, 1.35, 0.96, -0.15, 0, -0.15, 0.1);
    box(1.20, 0.08, 0.58, wood, 1.26, 1.93, -0.15, 0, -0.15, 0.1, detail);
    plainBox(0.46, 1.56, 0.03, wood, 1.12, 0.96, 0.11, 0, -0.15, 0.1, detail);
    plainBox(0.46, 1.56, 0.03, wood, 1.60, 0.94, 0.18, 0, -0.15, 0.1, detail);
    cyl(0.022, 0.16, knobMat, 1.33, 1.0, 0.18, 0, 0.1, 8, detail);
    cyl(0.022, 0.16, knobMat, 1.40, 1.0, 0.19, 0, 0.1, 8, detail);
    // 沙發（圓潤雙坐墊＋靠背＋扶手＋木腳）
    const sofaMat = M(0x5a6a4a, 0.96), sofaDark = M(0x4e5e40, 0.96);
    const sofaGrp = new THREE.Group();
    sofaGrp.position.set(0.5, 0, 0.42); sofaGrp.rotation.y = 0.35;
    box(2.04, 0.28, 0.88, sofaDark, 0, 0.22, 0, 0, 0, 0, sofaGrp);
    box(0.86, 0.26, 0.78, sofaMat, -0.45, 0.46, 0.04, 0, 0, 0, sofaGrp);
    box(0.86, 0.26, 0.78, sofaMat, 0.45, 0.46, 0.04, 0, 0, 0, sofaGrp);
    box(2.02, 0.76, 0.28, sofaDark, 0, 0.82, -0.34, -0.14, 0, 0, sofaGrp);
    box(0.22, 0.52, 0.86, sofaDark, -0.96, 0.52, 0, 0, 0, 0, sofaGrp);
    box(0.22, 0.52, 0.86, sofaDark, 0.96, 0.52, 0, 0, 0, 0, sofaGrp);
    g.add(sofaGrp);
    // 倒下的空心書架（真正凹槽隔板，不是實心方磚！）
    const shelfGrp = new THREE.Group();
    shelfGrp.position.set(-1.55, 0.75, 0.35); shelfGrp.rotation.set(1.15, 0.1, 0);
    plainBox(0.08, 2.1, 0.4, wood, -0.71, 0, 0, 0, 0, 0, shelfGrp);
    plainBox(0.08, 2.1, 0.4, wood, 0.71, 0, 0, 0, 0, 0, shelfGrp);
    plainBox(1.5, 2.1, 0.04, darkWood, 0, 0, -0.18, 0, 0, 0, shelfGrp);
    for (let s = -2; s <= 2; s++) plainBox(1.42, 0.06, 0.38, wood, 0, s * 0.48, 0.01, 0, 0, 0, shelfGrp);
    g.add(shelfGrp);
    // 散落書本（書脊圓邊感）
    const bookCols = [0x8a3324, 0x2a4a6a, 0xc9a93c, 0x4a6a3a];
    for (let i = 0; i < 7; i++) {
      box(0.28, 0.4, 0.09, M(bookCols[i % 4], 0.88),
        -1.9 + R() * 1.1, 0.15 + R() * 0.4, 0.55 + R() * 0.3, R(), R() * 3, 0, detail);
    }
    // 椅子（倒扣＋細椅腳）
    const chGrp = new THREE.Group();
    chGrp.position.set(1.7, 1.72, 0.35); chGrp.rotation.set(0.4, 0.5, 0.3);
    box(0.56, 0.075, 0.56, wood, 0, 0, 0, 0, 0, 0, chGrp);
    box(0.56, 0.68, 0.07, wood, 0, -0.34, -0.25, 0, 0, 0, chGrp);
    for (const [lx, lz] of [[-0.22,-0.22],[0.22,-0.22],[-0.22,0.22],[0.22,0.22]])
      cyl(0.025, 0.44, darkWood, lx, 0.24, lz, 0, 0, 8, chGrp);
    g.add(chGrp);
    // 頂部紙箱＋封箱膠帶
    box(1.4, 0.9, 0.7, M(0x8a7a5a, 0.96), -0.2, 2.05, -0.1, 0.15, -0.2, 0.1);
    plainBox(1.42, 0.06, 0.12, M(0xc2a970, 0.55), -0.2, 2.49, -0.1, 0.15, -0.2, 0.1, detail);
  } else if (kind === 'boards') {
    // 門框＋頂楣倒角＋斜釘厚薄木板＋立體鐵釘釘帽＋斷木屑
    const frameMat = M(0x4a3a20, 0.88), plankA = M(0x9a7a4c, 0.92), plankB = M(0x86683e, 0.94);
    const nailMat = M(0x3a3d42, 0.4, 0.85);
    box(0.26, 3.44, 0.26, frameMat, -1.72, 1.72, 0);
    box(0.26, 3.44, 0.26, frameMat, 1.72, 1.72, 0);
    box(3.74, 0.26, 0.30, frameMat, 0, 3.48, 0.02);
    box(3.52, 0.08, 0.28, frameMat, 0, 0.04, 0.02, 0, 0, 0, detail);
    const dark = new THREE.Mesh(sharedGeo('brd:dark', () => new THREE.PlaneGeometry(3.4, 3.4)),
      sharedMat('brd:darkM', () => new THREE.MeshBasicMaterial({ color: 0x0d0a05, side: THREE.DoubleSide })));
    dark.position.set(0, 1.7, -0.12); g.add(dark);
    const nailGeo = sharedGeo('brd:nail', () => new THREE.CylinderGeometry(0.026, 0.026, 0.025, 8));
    for (let i = 0; i < 6; i++) {
      const px = (R() * 2 - 1) * 0.15, py = 0.45 + i * 0.52, pz = 0.08 + i * 0.016;
      const rz = (i % 2 ? 1 : -1) * (0.1 + R() * 0.14);
      const pw = 3.74, ph = 0.34, pd = 0.075;
      box(pw, ph, pd, i % 2 ? plankA : plankB, px, py, pz, 0, 0, rz);
      // 木板邊緣縱向木紋稜條＋兩端鐵釘釘帽（LOD）
      plainBox(pw - 0.18, 0.024, 0.014, M(0x6e5430, 0.96), px, py + 0.05, pz + pd * 0.52, 0, 0, rz, detail);
      for (const nxOff of [-1.62, 1.62]) for (const nyOff of [-0.08, 0.08]) {
        const nm = new THREE.Mesh(nailGeo, nailMat);
        nm.rotation.x = Math.PI / 2;
        nm.position.set(
          px + nxOff * Math.cos(rz) - nyOff * Math.sin(rz),
          py + nxOff * Math.sin(rz) + nyOff * Math.cos(rz),
          pz + pd * 0.5 + 0.01
        );
        detail.add(nm);
      }
    }
    box(3.96, 0.31, 0.085, plankA, 0, 1.8, 0.22, 0, 0, 0.62);
    for (const dOff of [-1.55, 1.55]) {
      const nm = new THREE.Mesh(nailGeo, nailMat);
      nm.rotation.x = Math.PI / 2;
      nm.position.set(dOff * Math.cos(0.62), 1.8 + dOff * Math.sin(0.62), 0.27);
      detail.add(nm);
    }
  } else if (kind === 'shutter') {
    // 鐵捲門半落：U 型導軌槽＋捲軸盒＋波浪擠出橫條＋警示底條與鎖扣＋雙肋油桶
    const metal = M(0x808990, 0.48, 0.72), metalD = M(0x565e64, 0.54, 0.68);
    // U 型導軌立柱（兩側夾槽）
    for (const sx of [-1.84, 1.84]) {
      plainBox(0.24, 3.65, 0.32, metalD, sx, 1.82, 0);
      plainBox(0.06, 3.65, 0.14, metal, sx * 0.94, 1.82, 0.15, 0, 0, 0, detail);
    }
    // 頂部捲軸罩殼＋圓捲軸＋側端蓋
    box(3.92, 0.52, 0.52, metalD, 0, 3.74, 0.04);
    cyl(0.22, 3.7, metal, 0, 3.55, 0.02, 0, Math.PI / 2, 16);
    cyl(0.26, 0.08, M(0x3a4046, 0.5, 0.75), -1.86, 3.55, 0.02, 0, Math.PI / 2, 14, detail);
    cyl(0.26, 0.08, M(0x3a4046, 0.5, 0.75), 1.86, 3.55, 0.02, 0, Math.PI / 2, 14, detail);
    // 波浪折面橫條（共用 ExtrudeGeometry）
    const slatGeo = makeCorrugatedSlatGeo(3.56, 0.27, 0.068);
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Mesh(slatGeo, i % 2 ? metal : metalD);
      s.position.set(0, 3.35 - i * 0.27, 0.045);
      g.add(s);
    }
    // 警示底條＋中央鎖盒＋手拉把手
    box(3.64, 0.20, 0.14, M(0xc9a93c, 0.62, 0.28), 0, 1.18, 0.08);
    box(0.32, 0.14, 0.07, metalD, 0, 1.18, 0.17, 0, 0, 0, detail);
    cyl(0.018, 0.26, M(0xc8ced4, 0.35, 0.85), 0.75, 1.16, 0.18, 0, Math.PI / 2, 10, detail);
    cyl(0.018, 0.26, M(0xc8ced4, 0.35, 0.85), -0.75, 1.16, 0.18, 0, Math.PI / 2, 10, detail);
    // 堵縫紙箱＋膠帶
    box(1.2, 0.8, 0.7, M(0x8a7a5a, 0.96), -0.9, 0.4, 0.3, 0, 0.2, 0.05);
    box(0.9, 0.65, 0.65, M(0x6a5a3e, 0.96), 0.75, 0.33, 0.35, 0, -0.3, 0);
    // 油桶（16 段圓柱＋雙道滾筋肋環＋桶緣＋塞蓋）
    const drumMat = M(0x4a5a6a, 0.52, 0.58);
    cyl(0.31, 0.92, drumMat, 1.65, 0.46, 0.3, 0, 0, 16);
    for (const hy of [0.05, 0.32, 0.60, 0.89]) {
      const hoop = new THREE.Mesh(sharedGeo('sh:hoop', () => new THREE.TorusGeometry(0.316, 0.018, 8, 20)), metal);
      hoop.rotation.x = Math.PI / 2; hoop.position.set(1.65, hy, 0.3); detail.add(hoop);
    }
    cyl(0.04, 0.04, metalD, 1.54, 0.93, 0.32, 0, 0, 10, detail);
  } else {  // damp 積水/潮濕牆面（有機不規則積水輪廓＋濕潤過渡邊＋同心漣漪環）
    const wet = new THREE.Mesh(sharedGeo('damp:wetWall', () => new THREE.PlaneGeometry(4.4, 3.6)),
      sharedMat('damp:wetWallMat', () => new THREE.MeshPhysicalMaterial({ color: 0x3d4034, roughness: 0.22, metalness: 0.05,
        clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 1.15,
        transparent: true, opacity: 0.9, side: THREE.DoubleSide })));
    wet.position.set(0, 1.8, -0.05); g.add(wet);
    for (let i = 0; i < 6; i++) {
      const stGeo = makeOrganicShapeGeo(0.4 + R() * 0.45, 0.58 + R() * 0.6, 510 + i * 29, 16, 0.28);
      const stain = new THREE.Mesh(stGeo,
        sharedMat(i % 2 ? 'damp:stA' : 'damp:stB', () => new THREE.MeshBasicMaterial({
          color: i % 2 ? 0x2a3324 : 0x1e2a22, transparent: true, opacity: 0.75, side: THREE.DoubleSide
        })));
      stain.rotation.x = Math.PI / 2;
      stain.position.set((R() * 2 - 1) * 1.8, 0.5 + R() * 2.8, 0.02);
      g.add(stain);
    }
    const puddleMat = new THREE.MeshPhysicalMaterial({ color: 0x2b3438, roughness: 0.04, metalness: 0.12,
      clearcoat: isFxOn() ? 1.0 : 0.4, clearcoatRoughness: isFxOn() ? 0.03 : 0.15,
      envMapIntensity: isFxOn() ? 1.85 : 1.0,
      normalMap: isFxOn() ? puddleNormalTex : null, normalScale: new THREE.Vector2(0.18, 0.18),
      emissive: 0x262010, emissiveIntensity: isFxOn() ? 0.08 : 0.55,
      transparent: true, opacity: 0.92 });
    FX.puddleMats.push(puddleMat);
    const pSeed = 900 + ((cfg.layoutSeed % 17) * 31);
    const puddle = new THREE.Mesh(makeOrganicShapeGeo(1.95, 1.05, pSeed, 28, 0.22), puddleMat);
    puddle.position.set(0, 0.032, 0.78); g.add(puddle);
    // 濕潤地毯滲水邊緣過渡環（LOD）
    const rimMat = sharedMat('damp:rimMat', () => new THREE.MeshStandardMaterial({
      color: 0x22261e, roughness: 0.38, metalness: 0.04, transparent: true, opacity: 0.62
    }));
    const rim = new THREE.Mesh(makeOrganicRimGeo(1.95, 1.05, pSeed, 28, 0.22, 0.22), rimMat);
    rim.position.set(0, 0.026, 0.78); detail.add(rim);
    // 滴水落點同心微凸漣漪環
    const rippleMat = sharedMat('damp:ripMat', () => new THREE.MeshBasicMaterial({
      color: 0x9ab8c0, transparent: true, opacity: 0.38
    }));
    for (const rr of [0.14, 0.28]) {
      const rp = new THREE.Mesh(sharedGeo(`damp:rp:${rr}`, () => new THREE.RingGeometry(rr, rr + 0.02, 18)), rippleMat);
      rp.rotation.x = -Math.PI / 2; rp.position.set(1.18, 0.042, 0.74); detail.add(rp);
    }
    // 泡爛的變形雜物
    const debrisMat = M(0x5a5e52, 0.95), debrisD = M(0x4a4e44, 0.96);
    box(2.55, 0.48, 0.52, debrisMat, -0.5, 0.24, 0.15, 0, 0.12, 0.04);
    box(1.4, 0.38, 0.46, debrisD, 1.1, 0.19, 0.3, 0, -0.2, 0);
    cyl(0.018, 1.45, M(0x9ab8c0, 0.18), 1.18, 3.15, 0.14, 0, 0, 10);
  }
  if (detail.children.length) {
    g.add(detail);
    detail.visible = getDetailTier() > 0;
    registerLodDetail(detail, 1.0);
  }
  return g;
}
function cellCenter(cx, cy) {
  const half = GRID * CELL / 2;
  return [cx * CELL - half + CELL / 2, cy * CELL - half + CELL / 2];
}
/* 奇特物件碰撞盒：與牆盒同為 2D AABB，另帶高度範圍供射線/投射物判定。
   位置由種子生成的物件座標決定（不消耗 rng），多人房主/客人一致。 */
function addPropBox(x, z, rotY, width, depth, minY, maxY) {
  // rotY 為物件正面（local +z）朝向，軸向對齊：朝 ±x 時寬深互換
  const facingX = Math.abs(Math.sin(rotY)) > Math.abs(Math.cos(rotY));
  const hw = (facingX ? depth : width) / 2, hd = (facingX ? width : depth) / 2;
  propBoxes.push({ minX:x - hw, maxX:x + hw, minZ:z - hd, maxZ:z + hd, minY, maxY });
}
/* 碰撞空間索引：64×64 大圖牆盒數千個，用格子分桶只查附近。
   盒子數量改變時（換層/生成物件）自動重建。 */
let boxGrid = new Map(), boxGridCount = -1;
function ensureBoxGrid() {
  const total = wallBoxes.length + propBoxes.length;
  if (total === boxGridCount) return;
  boxGridCount = total; boxGrid = new Map();
  const half = GRID * CELL / 2;
  for (const list of [wallBoxes, propBoxes]) for (const b of list) {
    const x0 = clamp(Math.floor((b.minX + half) / CELL), 0, GRID - 1);
    const x1 = clamp(Math.floor((b.maxX + half) / CELL), 0, GRID - 1);
    const z0 = clamp(Math.floor((b.minZ + half) / CELL), 0, GRID - 1);
    const z1 = clamp(Math.floor((b.maxZ + half) / CELL), 0, GRID - 1);
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      const k = cx + ',' + cz;
      if (!boxGrid.has(k)) boxGrid.set(k, []);
      boxGrid.get(k).push(b);
    }
  }
}
function boxesNear(x, z) {
  ensureBoxGrid();
  const [cx, cy] = cellOf(x, z);
  const out = new Set();
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const list = boxGrid.get((cx + dx) + ',' + (cy + dz));
    if (list) for (const b of list) out.add(b);
  }
  return out;
}
function collide(pos, radius) {
  for (const b of boxesNear(pos.x, pos.z)) {
    // 寬相位早退：盒子數量增加後每幀檢查仍便宜
    if (pos.x < b.minX - radius || pos.x > b.maxX + radius ||
        pos.z < b.minZ - radius || pos.z > b.maxZ + radius) continue;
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
  // 沿射線取樣格子，只檢查經過格子附近的盒子（大圖效能）
  ensureBoxGrid();
  const cand = new Set();
  const steps = Math.ceil(maxDist / (CELL * 0.5));
  for (let i = 0; i <= steps; i++) {
    const t = Math.min(maxDist, i * CELL * 0.5);
    for (const b of boxesNear(origin.x + dir.x * t, origin.z + dir.z * t)) cand.add(b);
  }
  for (const b of cand) {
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
    // 高度範圍：牆盒 0..WALL_H，物件盒用自己的 minY..maxY（射過櫃頂不擋）
    const yLo = b.minY !== undefined ? b.minY : 0;
    const yHi = b.maxY !== undefined ? b.maxY : WALL_H;
    const ya = origin.y + dir.y * tmin, yb = origin.y + dir.y * tmax;
    if (Math.max(ya, yb) < yLo || Math.min(ya, yb) > yHi) continue;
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
  const gunMetal = stdMatCached(0x27282d, 0.42, 0.72);
  const gunDark  = stdMatCached(0x1b1c20, 0.48, 0.62);
  const gunSteel = stdMatCached(0x565a62, 0.28, 0.88);
  const gripMat  = stdMatCached(kind === 'shotgun' ? 0x5c3e20 : 0x3b3123, 0.78, 0.08);
  const rubberM  = stdMatCached(0x18181a, 0.92, 0.02);
  const lensMat  = sharedMat('gun:lens', () => new THREE.MeshPhysicalMaterial({
    color: 0x99d6ff, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.36
  }));
  const redDotMat = sharedMat('gun:reddot', () => new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  const add = (geo, mat, x, y, z, rx, ry, rz) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (rx) mesh.rotation.x = rx;
    if (ry) mesh.rotation.y = ry;
    if (rz) mesh.rotation.z = rz;
    gunGroup.add(mesh); return mesh;
  };
  const makeCurvedMagGeo = (w, h, d, curve) => sharedGeo(`gun:mag:${w}:${h}:${d}:${curve}`, () => {
    const s = new THREE.Shape();
    s.moveTo(-d * 0.5, 0);
    s.lineTo(d * 0.5, 0);
    s.quadraticCurveTo(d * 0.5 + curve * 0.55, -h * 0.52, d * 0.45 + curve, -h);
    s.lineTo(-d * 0.45 + curve, -h);
    s.quadraticCurveTo(-d * 0.5 + curve * 0.55, -h * 0.52, -d * 0.5, 0);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: w - 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 6
    });
    g.rotateY(Math.PI / 2);
    g.translate(-(w - 0.012) * 0.5, 0, 0);
    g.computeVertexNormals();
    return g;
  });
  const makeRailGeo = (len, teeth) => sharedGeo(`gun:rail:${len.toFixed(2)}:${teeth}`, () => {
    const parts = [];
    const base = new THREE.BoxGeometry(0.032, 0.010, len); parts.push(base);
    const step = len / teeth;
    for (let i = 0; i < teeth; i++) {
      const b = new THREE.BoxGeometry(0.034, 0.008, step * 0.52);
      b.translate(0, 0.009, -len * 0.5 + step * (i + 0.5));
      parts.push(b);
    }
    const merged = mergeGeos(parts); parts.forEach(p => p.dispose()); return merged;
  });
  const L = kind === 'sniper' ? 0.96 : kind === 'shotgun' ? 0.82 : kind === 'pistol' ? 0.36 : 0.74;
  // 倒角上下機匣
  if (kind === 'pistol') {
    // 手槍：倒角滑套＋防滑鋸齒槽＋下槍身導軌＋擊錘＋準星/照門＋底板彈匣握把
    add(bevelBoxGeo(0.056, 0.058, L * 0.88, 0.009, 2), gunMetal, 0, 0.032, -L * 0.34);    // 滑套
    add(bevelBoxGeo(0.052, 0.044, L * 0.84, 0.008, 2), gunDark, 0, -0.012, -L * 0.30);    // 下槍身
    add(sharedGeo('gun:pBarrel', () => new THREE.CylinderGeometry(0.015, 0.016, L * 0.34, 16)),
      gunSteel, 0, 0.032, -L * 0.82, Math.PI / 2);                                         // 槍管外露口
    // 滑套後方防滑紋
    for (let i = 0; i < 5; i++)
      add(sharedGeo('gun:pSerr', () => new THREE.BoxGeometry(0.060, 0.040, 0.008)),
        gunDark, 0, 0.034, -L * 0.02 - i * 0.015);
    // 拋殼口
    add(sharedGeo('gun:pEject', () => new THREE.BoxGeometry(0.012, 0.024, 0.072)),
      gunSteel, 0.027, 0.042, -L * 0.32);
    // 擊錘
    add(bevelBoxGeo(0.018, 0.036, 0.028, 0.004, 1), gunSteel, 0, 0.042, L * 0.12, -0.45);
    // 握把（傾斜倒角＋彈匣底蓋）
    add(bevelBoxGeo(0.048, 0.165, 0.082, 0.011, 2), gripMat, 0, -0.105, -L * 0.06, 0.28);
    add(bevelBoxGeo(0.052, 0.018, 0.092, 0.004, 1), gunDark, 0, -0.188, -L * 0.01, 0.28);
    // 扳機護弓與扳機
    const tgGeo = sharedGeo('gun:tg', () => new THREE.TorusGeometry(0.032, 0.007, 8, 16, Math.PI));
    add(tgGeo, gunDark, 0, -0.036, -L * 0.30, 0, Math.PI / 2, Math.PI);
    add(bevelBoxGeo(0.009, 0.032, 0.014, 0.002, 1), gunSteel, 0, -0.042, -L * 0.29, 0.22);
    // 前後三點機械瞄具
    add(bevelBoxGeo(0.014, 0.022, 0.018, 0.002, 1), gunMetal, 0, 0.070, -L * 0.72);
    add(sharedGeo('gun:pDot', () => new THREE.SphereGeometry(0.004, 8, 8)), redDotMat, 0, 0.073, -L * 0.712);
    add(bevelBoxGeo(0.014, 0.022, 0.018, 0.002, 1), gunMetal, -0.017, 0.070, L * 0.04);
    add(bevelBoxGeo(0.014, 0.022, 0.018, 0.002, 1), gunMetal, 0.017, 0.070, L * 0.04);
    add(makeRailGeo(0.09, 4), gunDark, 0, -0.036, -L * 0.62, Math.PI);
  } else {
    // 長槍共用：上下倒角機匣、拋殼窗、拉機柄、護弓與扳機、人體工學握把
    const recLen = kind === 'sniper' ? L * 0.44 : kind === 'shotgun' ? L * 0.36 : L * 0.44;
    add(bevelBoxGeo(0.068, 0.068, recLen, 0.010, 2), gunMetal, 0, 0.024, -L * 0.22);       // 上機匣
    add(bevelBoxGeo(0.060, 0.052, recLen * 0.90, 0.008, 2), gunDark, 0, -0.022, -L * 0.20);// 下機匣
    add(sharedGeo('gun:eject', () => new THREE.BoxGeometry(0.014, 0.030, 0.11)),
      gunSteel, 0.032, 0.028, -L * 0.26);                                                  // 拋殼窗
    add(sharedGeo('gun:ch', () => new THREE.CylinderGeometry(0.010, 0.010, 0.044, 10)),
      gunSteel, 0.044, 0.032, -L * 0.16, 0, 0, Math.PI / 2);                               // 拉機柄
    // 握把＋底蓋
    add(bevelBoxGeo(0.048, 0.165, 0.078, 0.010, 2), gripMat, 0, -0.118, -L * 0.06, 0.26);
    add(bevelBoxGeo(0.050, 0.016, 0.082, 0.003, 1), gunDark, 0, -0.198, -L * 0.035, 0.26);
    // 扳機護弓＋扳機
    const tgGeo = sharedGeo('gun:tgL', () => new THREE.TorusGeometry(0.034, 0.007, 8, 16, Math.PI));
    add(tgGeo, gunDark, 0, -0.050, -L * 0.17, 0, Math.PI / 2, Math.PI);
    add(bevelBoxGeo(0.009, 0.036, 0.014, 0.002, 1), gunSteel, 0, -0.054, -L * 0.16, 0.25);
    // 槍托＋橡膠底墊
    add(bevelBoxGeo(0.056, 0.098, 0.24, 0.011, 2), gripMat, 0, -0.012, L * 0.16);
    add(bevelBoxGeo(0.058, 0.128, 0.026, 0.006, 1), rubberM, 0, -0.018, L * 0.285);
    if (kind === 'rifle') {
      // 倒角散熱護木＋導氣管＋分段槍管＋防火帽＋弧形彈匣＋皮卡汀尼導軌＋紅點瞄具
      add(bevelBoxGeo(0.062, 0.068, L * 0.34, 0.012, 2), gunDark, 0, 0.012, -L * 0.59);
      for (let i = 0; i < 4; i++) {
        add(sharedGeo('gun:vent', () => new THREE.BoxGeometry(0.068, 0.016, 0.024)),
          gunMetal, 0, 0.018, -L * 0.48 - i * 0.052);
      }
      add(sharedGeo('gun:rBar', () => new THREE.CylinderGeometry(0.018, 0.021, L * 0.38, 16)),
        gunSteel, 0, 0.026, -L * 0.84, Math.PI / 2);
      add(sharedGeo('gun:gasT', () => new THREE.CylinderGeometry(0.009, 0.009, L * 0.28, 10)),
        gunDark, 0, 0.048, -L * 0.72, Math.PI / 2);
      // 槍口防火帽（分段環）
      add(sharedGeo('gun:brake', () => {
        const pts = [
          new THREE.Vector2(0.012, 0), new THREE.Vector2(0.026, 0), new THREE.Vector2(0.026, 0.022),
          new THREE.Vector2(0.021, 0.026), new THREE.Vector2(0.021, 0.050),
          new THREE.Vector2(0.027, 0.054), new THREE.Vector2(0.027, 0.075), new THREE.Vector2(0.015, 0.075)
        ];
        return new THREE.LatheGeometry(pts, 16);
      }), gunDark, 0, 0.026, -L * 0.99, Math.PI / 2);
      // 弧形彈匣＋底板
      add(makeCurvedMagGeo(0.048, 0.21, 0.076, -0.055), gunMetal, 0, -0.042, -L * 0.36);
      add(bevelBoxGeo(0.052, 0.018, 0.082, 0.004, 1), gunDark, 0, -0.252, -L * 0.36 - 0.055, -0.18);
      // 頂部導軌＋前準星保護耳＋中空紅點瞄具鏡框（ADS 可真正透過鏡片看見紅點）
      add(makeRailGeo(L * 0.62, 12), gunDark, 0, 0.062, -L * 0.42);
      add(bevelBoxGeo(0.044, 0.012, 0.058, 0.003, 1), gunDark, 0, 0.070, -L * 0.24);
      add(sharedGeo('gun:rdFrame', () => {
        const f = makeHollowFrameGeo(0.046, 0.036, 0.007, 0.048);
        f.rotateX(Math.PI / 2);
        return f;
      }), gunDark, 0, 0.092, -L * 0.24);
      add(sharedGeo('gun:rdGlass', () => new THREE.PlaneGeometry(0.032, 0.022)), lensMat, 0, 0.092, -L * 0.24);
      add(sharedGeo('gun:rdDot', () => new THREE.SphereGeometry(0.0034, 8, 8)), redDotMat, 0, 0.092, -L * 0.239);
      add(bevelBoxGeo(0.008, 0.038, 0.018, 0.002, 1), gunMetal, 0, 0.064, -L * 0.80);
      add(bevelBoxGeo(0.007, 0.034, 0.018, 0.002, 1), gunDark, -0.016, 0.062, -L * 0.80);
      add(bevelBoxGeo(0.007, 0.034, 0.018, 0.002, 1), gunDark, 0.016, 0.062, -L * 0.80);
    } else if (kind === 'shotgun') {
      // 霰彈槍：粗管狀彈倉＋車削防滑肋環泵動護木＋重型槍管＋銅珠準星
      add(sharedGeo('gun:sgBar', () => new THREE.CylinderGeometry(0.024, 0.027, L * 0.66, 16)),
        gunMetal, 0, 0.030, -L * 0.70, Math.PI / 2);
      add(sharedGeo('gun:sgTube', () => new THREE.CylinderGeometry(0.019, 0.019, L * 0.56, 14)),
        gunDark, 0, -0.022, -L * 0.62, Math.PI / 2);
      add(sharedGeo('gun:sgCap', () => new THREE.CylinderGeometry(0.023, 0.023, 0.035, 14)),
        gunSteel, 0, -0.022, -L * 0.90, Math.PI / 2);
      // 泵動護木（Lathe 多道防滑橫紋）
      const pumpGeo = sharedGeo('gun:sgPump', () => {
        const pts = [new THREE.Vector2(0.024, 0)];
        const n = 10;
        for (let i = 0; i < n; i++) {
          const z = (i / n) * 0.28;
          pts.push(new THREE.Vector2(0.044, z + 0.006));
          pts.push(new THREE.Vector2(0.044, z + 0.016));
          pts.push(new THREE.Vector2(0.037, z + 0.022));
        }
        pts.push(new THREE.Vector2(0.024, 0.29));
        return new THREE.LatheGeometry(pts, 18);
      });
      add(pumpGeo, gripMat, 0, -0.022, -L * 0.45, -Math.PI / 2);
      // 槍管束環＋前銅珠準星
      add(bevelBoxGeo(0.056, 0.088, 0.028, 0.006, 1), gunSteel, 0, 0.004, -L * 0.85);
      add(sharedGeo('gun:bead', () => new THREE.SphereGeometry(0.008, 10, 10)),
        stdMatCached(0xd8a84a, 0.28, 0.9), 0, 0.060, -L * 0.98);
      add(makeRailGeo(L * 0.28, 6), gunDark, 0, 0.062, -L * 0.24);
    } else {
      // 狙擊槍：長身重型護木＋收折兩腳架＋車削分段狙擊鏡＋雙鏡環＋旋鈕＋貼腮墊
      add(bevelBoxGeo(0.064, 0.064, L * 0.38, 0.011, 2), gunDark, 0, 0.012, -L * 0.56);
      add(sharedGeo('gun:snBar', () => new THREE.CylinderGeometry(0.019, 0.024, L * 0.46, 16)),
        gunSteel, 0, 0.026, -L * 0.86, Math.PI / 2);
      add(bevelBoxGeo(0.044, 0.040, 0.088, 0.006, 1), gunDark, 0, 0.026, -L * 1.07);  // 大型制退器
      add(bevelBoxGeo(0.052, 0.145, 0.095, 0.008, 2), gunMetal, 0, -0.092, -L * 0.32); // 短彈匣
      add(bevelBoxGeo(0.050, 0.036, 0.16, 0.010, 2), rubberM, 0, 0.048, L * 0.15);     // 可調貼腮墊
      // 前端收折兩腳架
      add(sharedGeo('gun:bipod', () => new THREE.CylinderGeometry(0.010, 0.009, 0.22, 10)),
        gunMetal, -0.036, -0.032, -L * 0.64, Math.PI / 2 + 0.06);
      add(sharedGeo('gun:bipod', () => new THREE.CylinderGeometry(0.010, 0.009, 0.22, 10)),
        gunMetal, 0.036, -0.032, -L * 0.64, Math.PI / 2 + 0.06);
      // 導軌＋雙鏡環＋分段狙擊鏡（Lathe 喇叭口）＋調整旋鈕
      add(makeRailGeo(L * 0.36, 9), gunDark, 0, 0.062, -L * 0.26);
      for (const rz of [-L * 0.22, -L * 0.38])
        add(bevelBoxGeo(0.048, 0.060, 0.028, 0.006, 1), gunDark, 0, 0.092, rz);
      const scopeGeo = sharedGeo('gun:scope', () => {
        const pts = [
          new THREE.Vector2(0.018, 0.0), new THREE.Vector2(0.036, 0.0),
          new THREE.Vector2(0.036, 0.055), new THREE.Vector2(0.024, 0.105),
          new THREE.Vector2(0.024, 0.255), new THREE.Vector2(0.032, 0.305),
          new THREE.Vector2(0.032, 0.345), new THREE.Vector2(0.022, 0.345)
        ];
        return new THREE.LatheGeometry(pts, 18);
      });
      add(scopeGeo, gunDark, 0, 0.120, -L * 0.44, Math.PI / 2);
      add(sharedGeo('gun:sLens', () => new THREE.CircleGeometry(0.026, 16)), lensMat, 0, 0.120, -L * 0.094);
      add(sharedGeo('gun:tur', () => new THREE.CylinderGeometry(0.016, 0.016, 0.026, 12)),
        gunSteel, 0, 0.150, -L * 0.29);
      add(sharedGeo('gun:tur', () => new THREE.CylinderGeometry(0.016, 0.016, 0.026, 12)),
        gunSteel, 0.032, 0.120, -L * 0.29, 0, 0, Math.PI / 2);
    }
  }
  muzzle = new THREE.Object3D();
  muzzle.position.set(0, kind === 'shotgun' ? 0.030 : 0.026, kind === 'sniper' ? -L * 1.13 : -L * 1.04);
  gunGroup.add(muzzle);
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const flashGeo = sharedGeo('gun:flash', () => mergeGeos([
    new THREE.PlaneGeometry(0.36, 0.36),
    { geo: new THREE.PlaneGeometry(0.36, 0.36), mat4: new THREE.Matrix4().makeRotationY(Math.PI / 2) },
    { geo: new THREE.PlaneGeometry(0.32, 0.32), mat4: new THREE.Matrix4().makeRotationX(Math.PI / 2) }
  ]));
  muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlash.position.copy(muzzle.position);
  gunGroup.add(muzzleFlash);
  muzzleLight = new THREE.PointLight(0xffc95e, 0, 9, 2);
  muzzleLight.position.copy(muzzle.position);
  gunGroup.add(muzzleLight);
}

/* ---------------- 敵人模型（程式生成：分段關節／爪牙／眼眶／菌絲） ---------------- */
const MAT = {
  black: new THREE.MeshStandardMaterial({ color:0x0a0a0c, roughness:0.88, metalness:0.06 }),
  hound: new THREE.MeshStandardMaterial({ color:0x3d2c1c, roughness:0.94, metalness:0.04 }),
  claw:  new THREE.MeshStandardMaterial({ color:0x1c1816, roughness:0.55, metalness:0.2 }),
  teeth: new THREE.MeshStandardMaterial({ color:0xe6dfd0, roughness:0.42, emissive:0x332f28, emissiveIntensity:0.25 }),
  glowEye: new THREE.MeshBasicMaterial({ color:0xfffbe8 }),
  glowRed: new THREE.MeshBasicMaterial({ color:0xff3322 }),
  glowSmile: new THREE.MeshBasicMaterial({ color:0xffffff })
};
function buildEnemyMesh(type) {
  const g = new THREE.Group();
  const detailGroups = [];
  const mkDetail = (parent) => {
    const dg = new THREE.Group();
    parent.add(dg);
    detailGroups.push(dg);
    return dg;
  };
  const detail = mkDetail(g);
  const parts = [];
  const anim = { leftArm:null, rightArm:null, head:null, legs:[] };
  const add = (geo, mat, x, y, z, rx, rz, parent, trackPart) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (rx) mesh.rotation.x = rx;
    if (rz) mesh.rotation.z = rz;
    (parent || g).add(mesh);
    if (trackPart !== false) parts.push(mesh);
    return mesh;
  };
  const joint = (r, mat, x, y, z, parent) =>
    add(sharedGeo(`ej:${r.toFixed(3)}`, () => new THREE.SphereGeometry(r, 12, 10)), mat, x, y, z, 0, 0, parent);
  if (type === 'bacteria') {
    // 高瘦扭曲骨感人形：分段脊椎/胸腔＋球型肩肘腕關節＋細長鬼爪＋不規則頭顱與菌絲觸鬚
    add(sharedGeo('bac:pelvis', () => new THREE.CylinderGeometry(0.11, 0.13, 0.24, 12)), MAT.black, 0, 1.04, 0);
    add(sharedGeo('bac:waist',  () => new THREE.CylinderGeometry(0.068, 0.095, 0.44, 12)), MAT.black, 0.015, 1.36, -0.02, 0.06, -0.05);
    add(sharedGeo('bac:chest',  () => new THREE.CylinderGeometry(0.125, 0.072, 0.56, 12)), MAT.black, -0.01, 1.80, 0.02, -0.05, 0.04);
    add(sharedGeo('bac:neck',   () => new THREE.CylinderGeometry(0.044, 0.062, 0.30, 10)), MAT.black, 0, 2.16, 0.04, 0.14);
    // 肋骨節與脊椎突起（細部 LOD）
    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(sharedGeo('bac:rib', () => new THREE.TorusGeometry(0.115, 0.012, 6, 14, Math.PI * 1.4)), MAT.claw);
      rib.rotation.x = Math.PI / 2; rib.rotation.z = -Math.PI * 0.2;
      rib.position.set(0, 1.62 + r * 0.105, 0.03); detail.add(rib);
    }
    // 頭顱（高分段變形橢圓）＋微凹眼眶環＋發光雙眼
    const headGrp = new THREE.Group(); headGrp.position.set(0, 2.40, 0.06);
    const headDet = mkDetail(headGrp);
    const skullGeo = sharedGeo('bac:skull', () => {
      const s = new THREE.SphereGeometry(0.20, 16, 12); s.scale(0.88, 1.36, 0.96); return s;
    });
    add(skullGeo, MAT.black, 0, 0, 0, 0.08, 0.06, headGrp);
    for (const sx of [-0.078, 0.078]) {
      const sock = new THREE.Mesh(sharedGeo('bac:sock', () => new THREE.TorusGeometry(0.044, 0.010, 6, 12)), MAT.claw);
      sock.position.set(sx, 0.06, 0.165); headDet.add(sock);
      add(sharedGeo('bac:eye', () => new THREE.SphereGeometry(0.032, 10, 8)), MAT.glowEye, sx, 0.06, 0.175, 0, 0, headGrp, false);
    }
    // 不對稱菌絲/電線觸鬚（LOD）
    const tendrilGeo1 = sharedGeo('bac:t1', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08, 2.15, -0.04), new THREE.Vector3(-0.28, 2.55, -0.18),
      new THREE.Vector3(-0.42, 2.95, -0.08), new THREE.Vector3(-0.56, 3.18, 0.08)
    ]), 14, 0.015, 6, false));
    const tendrilGeo2 = sharedGeo('bac:t2', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.09, 2.02, -0.06), new THREE.Vector3(0.32, 2.38, -0.22),
      new THREE.Vector3(0.50, 2.70, -0.12), new THREE.Vector3(0.62, 2.96, 0.05)
    ]), 14, 0.013, 6, false));
    const tendrilGeo3 = sharedGeo('bac:t3', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 1.90, -0.10), new THREE.Vector3(0.08, 2.25, -0.34),
      new THREE.Vector3(-0.06, 2.68, -0.40), new THREE.Vector3(0.05, 3.05, -0.28)
    ]), 14, 0.012, 6, false));
    detail.add(new THREE.Mesh(tendrilGeo1, MAT.black));
    detail.add(new THREE.Mesh(tendrilGeo2, MAT.black));
    detail.add(new THREE.Mesh(tendrilGeo3, MAT.black));
    g.add(headGrp); anim.head = headGrp;
    // 雙臂：肩關節＋上臂＋肘關節＋前臂＋腕關節＋細長鬼爪（附在手臂群組內隨關節擺動）
    for (const side of [-1, 1]) {
      const armGrp = new THREE.Group(); armGrp.position.set(side * 0.22, 1.98, 0);
      const armDet = mkDetail(armGrp);
      joint(0.056, MAT.black, 0, 0, 0, armGrp);
      add(sharedGeo('bac:uArm', () => new THREE.CylinderGeometry(0.036, 0.028, 0.72, 10)),
        MAT.black, side * 0.14, -0.32, 0.02, 0.06, -side * 0.36, armGrp);
      joint(0.042, MAT.black, side * 0.26, -0.62, 0.05, armGrp);
      add(sharedGeo('bac:fArm', () => new THREE.CylinderGeometry(0.028, 0.020, 0.80, 10)),
        MAT.black, side * 0.36, -0.98, 0.12, -0.16, -side * 0.22, armGrp);
      joint(0.030, MAT.black, side * 0.45, -1.34, 0.18, armGrp);
      for (let f = -1; f <= 1; f++) {
        const claw = new THREE.Mesh(sharedGeo('bac:claw', () => new THREE.ConeGeometry(0.011, 0.24, 6)), MAT.claw);
        claw.position.set(side * (0.45 + f * 0.028), -1.46, 0.20 + Math.abs(f) * 0.01);
        claw.rotation.set(Math.PI - 0.18, 0, f * 0.16);
        armDet.add(claw);
      }
      g.add(armGrp);
      if (side < 0) anim.leftArm = armGrp; else anim.rightArm = armGrp;
    }
    // 雙腿：髖球＋大腿＋膝球＋小腿＋長腳掌
    for (const side of [-1, 1]) {
      const legGrp = new THREE.Group(); legGrp.position.set(side * 0.11, 0.96, 0);
      joint(0.052, MAT.black, 0, 0, 0, legGrp);
      add(sharedGeo('bac:thigh', () => new THREE.CylinderGeometry(0.048, 0.036, 0.52, 10)),
        MAT.black, side * 0.04, -0.25, 0.02, -0.06, -side * 0.12, legGrp);
      joint(0.040, MAT.black, side * 0.07, -0.50, 0.05, legGrp);
      add(sharedGeo('bac:shin', () => new THREE.CylinderGeometry(0.034, 0.024, 0.48, 10)),
        MAT.black, side * 0.09, -0.74, 0.02, 0.08, -side * 0.06, legGrp);
      add(bevelBoxGeo(0.07, 0.04, 0.24, 0.012, 1), MAT.black, side * 0.10, -0.94, 0.09, 0, 0, 0, legGrp);
      g.add(legGrp); anim.legs.push(legGrp);
    }
  } else if (type === 'hound') {
    // 四肢著地駝背獵犬：分段胸腔/腰腹/骨盆＋粗頸＋顎部與白色犬齒＋耳廓＋分節尾＋四足關節腿與獸爪
    add(sharedGeo('hnd:chest', () => {
      const g0 = new THREE.SphereGeometry(0.32, 16, 12); g0.scale(0.92, 0.92, 1.38); return g0;
    }), MAT.hound, 0, 0.74, 0.26);
    add(sharedGeo('hnd:waist', () => new THREE.CylinderGeometry(0.20, 0.26, 0.56, 14)),
      MAT.hound, 0, 0.70, -0.18, Math.PI / 2 - 0.08);
    add(sharedGeo('hnd:pelv', () => {
      const g0 = new THREE.SphereGeometry(0.26, 14, 12); g0.scale(0.95, 0.90, 1.15); return g0;
    }), MAT.hound, 0, 0.72, -0.52);
    // 脊背骨節稜線（LOD）
    for (let s = 0; s < 5; s++) {
      const sp = new THREE.Mesh(sharedGeo('hnd:sp', () => new THREE.ConeGeometry(0.045, 0.14, 6)), MAT.claw);
      sp.position.set(0, 1.00 - s * 0.015, 0.42 - s * 0.22);
      sp.rotation.x = -0.35; detail.add(sp);
    }
    // 脖子＋頭顱＋上下顎＋尖銳利齒＋耳廓＋紅眼
    const headGrp = new THREE.Group(); headGrp.position.set(0, 0.86, 0.72);
    const headDet = mkDetail(headGrp);
    add(sharedGeo('hnd:neck', () => new THREE.CylinderGeometry(0.16, 0.22, 0.34, 12)),
      MAT.hound, 0, -0.04, -0.04, Math.PI / 2 - 0.45, 0, headGrp);
    add(sharedGeo('hnd:head', () => {
      const g0 = new THREE.SphereGeometry(0.24, 16, 12); g0.scale(0.96, 0.88, 1.16); return g0;
    }), MAT.hound, 0, 0.04, 0.20, 0, 0, headGrp);
    add(bevelBoxGeo(0.28, 0.16, 0.38, 0.036, 2), MAT.hound, 0, -0.02, 0.46, 0.06, 0, headGrp);
    add(bevelBoxGeo(0.22, 0.08, 0.34, 0.022, 1), MAT.claw, 0, -0.13, 0.44, 0.28, 0, headGrp);
    add(sharedGeo('hnd:nose', () => new THREE.SphereGeometry(0.052, 10, 8)), MAT.black, 0, 0.02, 0.65, 0, 0, headGrp);
    for (const sx of [-0.17, 0.17]) {
      const ear = new THREE.Mesh(sharedGeo('hnd:ear', () => new THREE.ConeGeometry(0.065, 0.20, 6)), MAT.hound);
      ear.position.set(sx, 0.24, 0.12); ear.rotation.set(-0.45, 0, -sx * 1.4); headGrp.add(ear);
    }
    for (const sx of [-0.115, 0.115]) {
      add(sharedGeo('hnd:eye', () => new THREE.SphereGeometry(0.044, 10, 8)),
        MAT.glowRed, sx, 0.10, 0.38, 0, 0, headGrp, false);
    }
    // 上下顎白色犬齒（附在 headDet 隨頭擺動）
    const toothGeo = sharedGeo('hnd:tooth', () => new THREE.ConeGeometry(0.018, 0.072, 6));
    for (const tx of [-0.09, -0.03, 0.03, 0.09]) {
      const t = new THREE.Mesh(toothGeo, MAT.teeth);
      t.position.set(tx, -0.09, 0.56 - (Math.abs(tx) > 0.05 ? 0 : 0.04));
      t.rotation.x = Math.PI; headDet.add(t);
    }
    for (const tx of [-0.075, 0.075]) {
      const t2 = new THREE.Mesh(toothGeo, MAT.teeth);
      t2.position.set(tx, -0.11, 0.54);
      t2.rotation.x = 0.22; headDet.add(t2);
    }
    g.add(headGrp); anim.head = headGrp;
    // 4 條分段關節腿＋獸爪（爪附在 legDet 隨腿擺動）
    [[-0.22, 0.42], [0.22, 0.42], [-0.22, -0.50], [0.22, -0.50]].forEach(([lx, lz]) => {
      const leg = new THREE.Group(); leg.position.set(lx, 0.64, lz);
      const legDet = mkDetail(leg);
      joint(0.088, MAT.hound, 0, 0, 0, leg);
      add(sharedGeo('hnd:uLeg', () => new THREE.CylinderGeometry(0.078, 0.058, 0.34, 10)),
        MAT.hound, 0, -0.16, lz > 0 ? -0.03 : 0.04, lz > 0 ? 0.16 : -0.18, 0, leg);
      joint(0.056, MAT.hound, 0, -0.32, lz > 0 ? -0.06 : 0.08, leg);
      add(sharedGeo('hnd:lLeg', () => new THREE.CylinderGeometry(0.054, 0.042, 0.34, 10)),
        MAT.hound, 0, -0.48, lz > 0 ? -0.01 : 0.01, lz > 0 ? -0.14 : 0.18, 0, leg);
      add(bevelBoxGeo(0.11, 0.055, 0.16, 0.018, 1), MAT.claw, 0, -0.62, 0.04, 0, 0, 0, leg);
      for (const cx of [-0.035, 0, 0.035]) {
        const cl = new THREE.Mesh(sharedGeo('hnd:cl', () => new THREE.ConeGeometry(0.012, 0.075, 5)), MAT.teeth);
        cl.position.set(cx, -0.62, 0.13); cl.rotation.x = Math.PI / 2 - 0.15; legDet.add(cl);
      }
      g.add(leg); anim.legs.push(leg);
    });
    const tailGeo = sharedGeo('hnd:tail', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.72, -0.76), new THREE.Vector3(0, 0.62, -1.04),
      new THREE.Vector3(0.04, 0.44, -1.24), new THREE.Vector3(-0.02, 0.30, -1.36)
    ]), 12, 0.036, 7, false));
    add(tailGeo, MAT.hound, 0, 0, 0);
  } else {
    // 笑面人：多段煙霧錐體身軀＋底部撕裂暗影飄帶＋高分段頭顱＋眼窩環＋發光笑容與尖銳牙齒＋利爪手臂
    const bodyMat = new THREE.MeshStandardMaterial({ color:0x050505, roughness:0.95, transparent:true, opacity:0.92 });
    add(sharedGeo('sm:torso', () => new THREE.CylinderGeometry(0.32, 0.52, 1.85, 16)), bodyMat, 0, 1.05, 0);
    add(sharedGeo('sm:shld', () => new THREE.SphereGeometry(0.34, 16, 10)), bodyMat, 0, 1.82, 0).scale.set(1.22, 0.55, 0.92);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rib = new THREE.Mesh(sharedGeo('sm:rib', () => new THREE.ConeGeometry(0.16, 0.58, 7)), MAT.black);
      rib.position.set(Math.cos(a) * 0.42, 0.28, Math.sin(a) * 0.42);
      rib.rotation.set(Math.PI + (i % 2 ? 0.14 : -0.10), 0, Math.cos(a) * 0.15);
      detail.add(rib);
    }
    const headGrp = new THREE.Group(); headGrp.position.set(0, 2.18, 0);
    const headDet = mkDetail(headGrp);
    add(sharedGeo('sm:head', () => new THREE.SphereGeometry(0.31, 18, 14)), MAT.black, 0, 0, 0, 0, 0, headGrp);
    for (const sx of [-0.12, 0.12]) {
      const sock = new THREE.Mesh(sharedGeo('sm:sock', () => new THREE.TorusGeometry(0.068, 0.016, 8, 14)), MAT.claw);
      sock.position.set(sx, 0.09, 0.26); headDet.add(sock);
      add(sharedGeo('sm:eye', () => new THREE.SphereGeometry(0.052, 12, 10)),
        MAT.glowEye, sx, 0.09, 0.275, 0, 0, headGrp, false);
    }
    const smile = add(sharedGeo('sm:smile', () => new THREE.TorusGeometry(0.175, 0.026, 10, 28, Math.PI)),
      MAT.glowSmile, 0, -0.08, 0.255, 0, 0, headGrp, false);
    smile.rotation.z = Math.PI;
    // 上下排尖銳發光牙齒（附在 headDet 隨頭擺動）
    const sToothGeo = sharedGeo('sm:tooth', () => new THREE.ConeGeometry(0.019, 0.066, 5));
    for (let ti = 0; ti < 7; ti++) {
      const a = Math.PI + (ti + 0.5) / 7 * Math.PI;
      const tx = Math.cos(a) * 0.165, ty = Math.sin(a) * 0.165 - 0.08;
      const tu = new THREE.Mesh(sToothGeo, MAT.glowSmile);
      tu.position.set(tx, ty + 0.026, 0.272); tu.rotation.set(Math.PI, 0, 0); headDet.add(tu);
      const td = new THREE.Mesh(sToothGeo, MAT.glowSmile);
      td.position.set(tx, ty - 0.018, 0.268); headDet.add(td);
    }
    g.add(headGrp); anim.head = headGrp;
    // 分段鬼爪手臂（爪附在 armDet 隨手臂擺動）
    for (const side of [-1, 1]) {
      const armGrp = new THREE.Group(); armGrp.position.set(side * 0.36, 1.72, 0);
      const armDet = mkDetail(armGrp);
      joint(0.072, MAT.black, 0, 0, 0, armGrp);
      add(sharedGeo('sm:uArm', () => new THREE.CylinderGeometry(0.056, 0.044, 0.68, 10)),
        MAT.black, side * 0.14, -0.30, 0.04, 0.08, -side * 0.42, armGrp);
      joint(0.048, MAT.black, side * 0.28, -0.58, 0.08, armGrp);
      add(sharedGeo('sm:fArm', () => new THREE.CylinderGeometry(0.044, 0.032, 0.72, 10)),
        MAT.black, side * 0.38, -0.92, 0.18, -0.22, -side * 0.26, armGrp);
      for (let f = -1.5; f <= 1.5; f += 1) {
        const cl = new THREE.Mesh(sharedGeo('sm:claw', () => new THREE.ConeGeometry(0.014, 0.26, 6)), MAT.claw);
        cl.position.set(side * 0.46 + f * 0.025, -1.32, 0.26);
        cl.rotation.set(Math.PI - 0.35, 0, f * 0.14);
        armDet.add(cl);
      }
      g.add(armGrp);
      if (side < 0) anim.leftArm = armGrp; else anim.rightArm = armGrp;
    }
  }
  const tierOn = getDetailTier() > 0;
  for (let i = 0; i < detailGroups.length; i++) detailGroups[i].visible = tierOn;
  // 接地接觸陰影盤（無須開啟昂貴 shadow map，手機上也穩穩接地）
  const shadowDisc = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  shadowDisc.position.set(0, 0.02, 0);
  shadowDisc.scale.setScalar(type === 'hound' ? 1.35 : 1.05);
  g.add(shadowDisc);
  return { group:g, parts, shadowDisc, detailGroups, anim };
}

/* ---------------- 遊戲狀態 ---------------- */
const G = {
  state:'menu',           // menu | mode | multi | lobby | equip | settings | playing | paused | dead
  settingsFrom:'menu',
  hp:100, maxHp:100, sanity:100, almond:0,
  shards:0, shardsNeed:5, kills:0, startTime:0, elapsed:0,
  enemies:[], items:[], projectiles:[], tracers:[],
  weapons:{}, current:'rifle', fireCd:0, reloadTimer:0,
  yaw:0, pitch:0, recoil:0, gunKick:0, bloom:0, bobT:0, shake:0,
  velY:0, onGround:true, particles:[],
  keys:{}, firing:false, joyX:0, joyY:0, sprintTouch:false,
  warnCd:0, msgTimer:0, time:0, downed:false,
  exitPos:null, interactTarget:null, memoryIdx:0, halluCd:0, enemyRespawnT:0,
  seed:0, levelId:'0', depth:0, cycle:0, totalShards:0, mapOpen:false, mapView:24, portalCd:0, guideT:0,
  mapCx:0, mapCy:0, mapFollow:true, mapUnlocking:false, ads:false, adsT:0, portalFx:0, portalNear:0   // 地圖視野中心（格）/ 是否跟隨玩家 / 開圖解除滑鼠鎖定中
};
function levelCfg() { return LEVELS[G.levelId] || LEVELS['0']; }
function levelNeed() { return levelCfg().need + G.cycle; }
function difficultyScale() { return 1 + G.depth * 0.14; }
/* 地圖迷霧：只記自己走過的格子，每個玩家獨立、不同步。
   本機持久化：每層已探索格子以 bitset base64 存 localStorage
   （88×88=7744 格 → 968 bytes → base64 約 1.3KB/層，六層約 7.8KB）。
   重生、死亡重開、換層回來、下次遊玩都保留；格局固定所以跨輪次共用。
   每層記錄 layoutSeed，格局版本改變時舊迷霧自動失效重置。 */
const explored = new Set();
const FOG_KEY = 'backrooms-fps-fog-v1';
let fogLevelId = null;      // 目前 explored 對應的層級
let fogDirty = false, fogSaveTimer = 0;
function fogStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(FOG_KEY) || 'null');
    if (raw && raw.v === 1 && raw.grid === GRID && raw.levels) return raw;
  } catch (e) { /* 損壞就當沒有紀錄 */ }
  return { v:1, grid:GRID, levels:{} };
}
function encodeExplored() {
  const bytes = new Uint8Array(Math.ceil(GRID * GRID / 8));
  for (const key of explored) {
    const i = key.indexOf(',');
    const idx = (+key.slice(i + 1)) * GRID + (+key.slice(0, i));
    if (idx >= 0 && idx < GRID * GRID) bytes[idx >> 3] |= 1 << (idx & 7);
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 512)
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 512));
  return btoa(bin);
}
function decodeExplored(b64) {
  explored.clear();
  try {
    const bin = atob(b64);
    for (let idx = 0; idx < GRID * GRID; idx++) {
      const byte = bin.charCodeAt(idx >> 3);
      if (byte & (1 << (idx & 7))) explored.add((idx % GRID) + ',' + ((idx / GRID) | 0));
    }
  } catch (e) { explored.clear(); }
}
function saveFogNow() {
  if (!fogLevelId || !fogDirty) return;
  fogDirty = false;
  clearTimeout(fogSaveTimer); fogSaveTimer = 0;
  try {
    const store = fogStore();
    store.levels[fogLevelId] = { seed:(LEVELS[fogLevelId] || {}).layoutSeed,
                                 data:encodeExplored() };
    localStorage.setItem(FOG_KEY, JSON.stringify(store));
  } catch (e) { /* 容量滿/隱私模式：略過，不影響遊玩 */ }
}
function scheduleFogSave() {   // 節流：探索新格子後 2 秒批次寫入，不每幀寫
  fogDirty = true;
  if (fogSaveTimer) return;
  fogSaveTimer = setTimeout(saveFogNow, 2000);
}
function loadFogForLevel(id) {
  saveFogNow();                // 先把上一層的探索存好
  fogLevelId = id;
  const entry = fogStore().levels[id];
  if (entry && entry.seed === (LEVELS[id] || {}).layoutSeed && entry.data)
    decodeExplored(entry.data);
  else explored.clear();       // 無紀錄或格局版本已變：該層迷霧重置
}
function clearFogRecord() {
  try { localStorage.removeItem(FOG_KEY); } catch (e) {}
  fogDirty = false;
  clearTimeout(fogSaveTimer); fogSaveTimer = 0;
  explored.clear();            // 遊玩中周圍 3×3 會由 revealAround 自然補回
}
addEventListener('beforeunload', saveFogNow);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveFogNow();
});
function cellOf(x, z) {
  const half = GRID * CELL / 2;
  return [clamp(Math.floor((x + half) / CELL), 0, GRID - 1),
          clamp(Math.floor((z + half) / CELL), 0, GRID - 1)];
}
function revealAround(x, z) {
  const [cx, cy] = cellOf(x, z);
  let added = false;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = cx + dx, ny = cy + dy;
    if (nx >= 0 && ny >= 0 && nx < GRID && ny < GRID) {
      const key = nx + ',' + ny;
      if (!explored.has(key)) { explored.add(key); added = true; }
    }
  }
  if (added && fogLevelId) scheduleFogSave();
}
const MEMORIES = [
  '……放學的鐘聲。走廊盡頭有人喊了你的名字，你回頭，卻想不起來是誰。',
  '……雨天的公車站。鞋子濕透了，但那天的晚餐有熱湯。',
  '……一張沒寄出的明信片。地址寫到一半，筆就沒水了。',
  '……小時候躲在衣櫃裡，聽著外面找你的聲音，忍住不笑。',
  '……便利商店的關門音樂。你站在冰櫃前，忘了自己要買什麼。',
  '……有人把傘借給你，說下次再還。你們後來沒有再見面。',
  '……凌晨的廚房。冰箱的光很亮，你站著喝完一杯水。',
  '……考卷發下來的瞬間。分數不重要，你只記得窗外的雲。',
  '……搬家那天，房間空得有回音。你在牆上找到自己小時候的身高記號。',
  '……一通沒接到的電話。回撥過去，對方說打錯了。',
  '……夏天的電風扇轉著，作業本的角落畫了一隻貓。',
  '……你曾經答應自己，要記得這一天。現在你只記得這句話。'
];
const GRAFFITI = [
  '出口不在門後', '聽到嗡嗡聲變大就跑', '杏仁水是真的', '不要相信窗戶',
  '碎片記得你', '往燈亮的地方走', '牠們怕光', '這裡沒有二樓',
  '數到五，再開門', '牆後面沒有人'
];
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
function clearWorld() {
  for (const e of G.enemies) scene.remove(e.mesh.group);
  for (const it of G.items) if (it.mesh) scene.remove(it.mesh);
  for (const pr of G.projectiles) scene.remove(pr.mesh);
  for (const t of G.tracers) scene.remove(t.line);
  for (const pt of G.particles) scene.remove(pt.points);
  G.enemies = []; G.items = []; G.projectiles = []; G.tracers = []; G.particles = [];
  clearRemotePlayers();
}
function startGame(seed) {
  seed = seed || ((Math.random() * 1e9) | 0);
  G.seed = seed;
  G.levelId = '0'; G.depth = 0; G.cycle = 0; G.totalShards = 0; G.kills = 0;
  G.hp = G.maxHp = 100; G.sanity = 100; G.downed = false;
  G.almond = loadout.almond + (loadout.gear === 'almond' ? 2 : 0);
  G.startTime = performance.now(); G.elapsed = 0;
  G.memoryIdx = (seed % MEMORIES.length + MEMORIES.length) % MEMORIES.length;
  applyLightingCalibration(LEVELS['0']);
  resetWeapons();
  loadLevel('0', true);
  G.state = 'playing';
  showScreen(null);
  $('hud').classList.remove('hidden');
  if (IS_TOUCH) $('touch-controls').classList.remove('hidden');
  else lockPointer();
  AudioSys.init(); AudioSys.startHum(); AudioSys.setHumLevel(0.02);
}
/* 載入某一層：格局固定（layoutSeed），事件/實體位置由 run seed 隨機。
   多人全隊同步呼叫（房主廣播），地圖迷霧各自本機保留、不同步。 */
function loadLevel(id, first, opts) {
  opts = opts || {};
  G.levelId = LEVELS[id] ? id : '0';
  if (opts.depth !== undefined) G.depth = opts.depth;
  G.cycle = Math.floor(G.depth / 3);
  const cfg = levelCfg();
  generateMaze(cfg.layoutSeed, cfg);          // 固定格局
  clearWorld();
  loadFogForLevel(G.levelId);                  // 迷霧載入本機紀錄（重生/換層/下次遊玩保留）
  closeMap();
  const [sx, sz] = cellCenter(1, 1);
  playerPos.set(sx, 1.62, sz);
  G.yaw = spawnYaw(); G.pitch = 0;             // 面向開闊方向，不面牆角
  G.shards = opts.keepShards ? Math.floor(G.shards / 2) : 0;
  G.shardsNeed = levelNeed();
  G.fireCd = 0; G.reloadTimer = 0; G.firing = false; G.ads = false;
  if (!first) G.portalFx = Math.max(G.portalFx || 0, 0.85);   // 換層落地暗角漸退
  G.velY = 0; G.onGround = true; G.recoil = 0; G.gunKick = 0; G.bloom = 0;
  G.portalCd = 0; G.guideT = 0;
  if (!first && !opts.voidFall) {              // 進下一層：部分回復＋補給
    G.hp = Math.min(G.maxHp, G.hp + 40);
    G.sanity = Math.min(100, G.sanity + 50);
    G.almond += 1;
    giveAmmo();
    if (G.downed) { G.downed = false; G.hp = Math.max(G.hp, 50); }
  }
  if (opts.voidFall) {                          // 墜入虛空：理智重創、碎片損失一半
    G.sanity = Math.max(5, G.sanity - 30);
    if (G.downed) { G.downed = false; G.hp = Math.max(G.hp, 30); }
  }
  buildWorld(G.seed + G.depth * 7919 + cfg.layoutSeed % 10007, cfg);
  if (isHostOrSingle()) spawnInitialEnemies(cfg);
  revealAround(playerPos.x, playerPos.z);
  updateHUD();
  showBanner(cfg.name + ' — ' + cfg.sub + (G.depth ? '（深入 ' + G.depth + ' 層）' : ''));
  showMessage(opts.voidFall
    ? '你從虛空墜回黃色房間。碎片少了一半，理智 -30。'
    : cfg.hasEntities
    ? '集滿 ' + G.shardsNeed + ' 枚碎片（全隊共享）：擊退精英/小 Boss/大 Boss 或完成事件，再跟著引導去出口房間選通道。'
    : '這一層沒有實體。集滿 ' + G.shardsNeed + ' 枚碎片（全隊共享）：完成事件取得，再跟著引導去出口房間選通道。');
}
/* 前往指定層級（房主/單人觸發；多人全隊同步、地圖迷霧各自本機保留） */
function travelTo(targetId, opts) {
  opts = opts || {};
  const depth = opts.voidFall ? G.depth : G.depth + 1;
  if (MP.active && MP.isHost)
    mpBroadcast({ t:'level', levelId:targetId, depth, seed:G.seed,
      voidFall:!!opts.voidFall, shards:opts.voidFall ? Math.floor(G.shards / 2) : 0 });
  loadLevel(targetId, false, { depth, voidFall:!!opts.voidFall, keepShards:!!opts.voidFall });
  if (MP.active) {
    playerPos.x += (MP.mySlot - 1) * 1.6;
    playerPos.z += (MP.mySlot - 1) * 1.6;
  }
}
/* 出生朝向：挑牆最少（最開闊）的方向 */
function spawnYaw() {
  if (!mazeWalls) return Math.PI * 0.75;
  const w = mazeWalls[1][1];
  const open = [];
  if (!w.e) open.push(-Math.PI / 2);   // 朝 +x
  if (!w.s) open.push(Math.PI);        // 朝 +z
  if (!w.w) open.push(Math.PI / 2);    // 朝 -x
  if (!w.n) open.push(0);              // 朝 -z
  // 出生區 3x3 已打通，優先朝地圖中心（東南）
  if (open.includes(-Math.PI / 2) && open.includes(Math.PI)) return -Math.PI * 0.75;
  return open.length ? open[0] : Math.PI * 0.75;
}
/* 地圖迷霧：M 開關，只畫自己走過的格子；每人獨立、不同步；開圖不暫停 */
function mapPlayerCell() {   // 玩家位置換算成地圖格座標（小數，箭頭平滑）
  const half = GRID * CELL / 2;
  return [(playerPos.x + half) / CELL, (playerPos.z + half) / CELL];
}
function clampMapCenter() {  // 視野夾在地圖邊界內（88×88），拖曳不能拖出界外
  const VIEW = clamp(G.mapView || 24, 12, GRID);
  G.mapView = VIEW;
  if (VIEW >= GRID) { G.mapCx = GRID / 2; G.mapCy = GRID / 2; return; }   // 全圖：中心固定
  const lo = VIEW / 2, hi = GRID - VIEW / 2;
  G.mapCx = clamp(G.mapCx, lo, hi);
  G.mapCy = clamp(G.mapCy, lo, hi);
}
function centerMapOnPlayer() {
  const [cx, cy] = mapPlayerCell();
  G.mapCx = cx; G.mapCy = cy; G.mapFollow = true;
  clampMapCenter();
  updateMapCenterBtn();
}
function updateMapCenterBtn() {
  const b = $('btn-map-center');
  if (b) b.classList.toggle('away', !G.mapFollow);   // 拖離玩家後按鈕亮起提示
}
function toggleMap() {
  if (G.state !== 'playing') return;
  G.mapOpen = !G.mapOpen;
  if (G.mapOpen) setAds(false);   // 開地圖不開鏡
  $('map-overlay').classList.toggle('hidden', !G.mapOpen);
  if (G.mapOpen) {
    centerMapOnPlayer();   // 每次開圖先回到玩家位置，之後可拖曳看其他已探索區
    drawMap();
    // 電腦版：解除滑鼠鎖定才能拖曳地圖（旗標避免 pointerlockchange 誤關地圖/暫停）
    if (!IS_TOUCH && document.pointerLockElement === canvas) {
      G.mapUnlocking = true;
      document.exitPointerLock();
    }
  } else if (!IS_TOUCH && G.state === 'playing' && !document.pointerLockElement) {
    lockPointer();   // 關圖把滑鼠鎖回去繼續玩
  }
}
function closeMap(relock) {
  if (!G.mapOpen) return;
  G.mapOpen = false;
  const o = $('map-overlay');
  if (o) o.classList.add('hidden');
  // 只有玩家主動關圖（M/Esc）才把滑鼠鎖回去；暫停/回主選單/結算/換層不鎖
  if (relock && !IS_TOUCH && G.state === 'playing' && !document.pointerLockElement) lockPointer();
}
function drawMap() {
  const cv = $('map-canvas');
  if (!cv || !mazeWalls) return;
  const ctx = cv.getContext('2d');
  const W = cv.width;
  const VIEW = G.mapView || 24;          // 24×24 近看（點地圖切換 44 遠看），可拖曳平移
  const cell = W / VIEW;
  if (G.mapFollow) { const [cx, cy] = mapPlayerCell(); G.mapCx = cx; G.mapCy = cy; }
  clampMapCenter();
  const ox = G.mapCx - VIEW / 2, oy = G.mapCy - VIEW / 2;   // 視窗左上角（格）
  const X = cx => (cx - ox) * cell, Y = cy => (cy - oy) * cell;
  ctx.fillStyle = '#0a0906'; ctx.fillRect(0, 0, W, W);
  const cfg = levelCfg();
  for (const key of explored) {
    const [cx, cy] = key.split(',').map(Number);
    if (cx < ox - 1 || cy < oy - 1 || cx > ox + VIEW || cy > oy + VIEW) continue;
    ctx.fillStyle = cfg.hasEntities ? '#8a6d2a' : '#54626b';
    ctx.fillRect(X(cx), Y(cy), cell + 0.5, cell + 0.5);   // 畫滿一格，路線形狀可辨
    ctx.strokeStyle = '#ffeeb8'; ctx.lineWidth = Math.max(1, Math.min(3, cell * 0.2));
    ctx.lineCap = 'square';
    ctx.beginPath();
    const w = mazeWalls[cy][cx], x0 = X(cx), y0 = Y(cy);
    if (w.n) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + cell, y0); }
    if (w.s) { ctx.moveTo(x0, y0 + cell); ctx.lineTo(x0 + cell, y0 + cell); }
    if (w.w) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + cell); }
    if (w.e) { ctx.moveTo(x0 + cell, y0); ctx.lineTo(x0 + cell, y0 + cell); }
    ctx.stroke();
  }
  for (const key of blockedCells) {
    if (!explored.has(key)) continue;
    const [cx, cy] = key.split(',').map(Number);
    if (cx < ox - 1 || cy < oy - 1 || cx > ox + VIEW || cy > oy + VIEW) continue;
    ctx.fillStyle = '#17130c'; ctx.fillRect(X(cx), Y(cy), cell, cell);
    ctx.strokeStyle = '#c9b078'; ctx.lineWidth = Math.max(3, cell * 0.16);
    ctx.beginPath();
    ctx.moveTo(X(cx) + 3, Y(cy) + 3); ctx.lineTo(X(cx + 1) - 3, Y(cy + 1) - 3);
    ctx.moveTo(X(cx + 1) - 3, Y(cy) + 3); ctx.lineTo(X(cx) + 3, Y(cy + 1) - 3);
    ctx.stroke();
  }
  const mark = (x, z, color, ch) => {
    const [cx, cy] = cellOf(x, z);
    if (!explored.has(cx + ',' + cy)) return;
    if (cx < ox || cy < oy || cx > ox + VIEW || cy > oy + VIEW) return;
    ctx.fillStyle = color;
    ctx.font = 'bold ' + Math.round(cell * 1.05) + 'px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ch, X(cx + 0.5), Y(cy + 0.5));
  };
  if (G.exitPos) mark(G.exitPos.x, G.exitPos.z, '#ffe9a8', '出');
  if (G.portals) for (const pt of G.portals) mark(pt.x, pt.z, '#9fd0ff', '？');
  for (const it of G.items)
    if (it.kind === 'shortcut') mark(it.x, it.z, '#b8ffb8', '◇');
  // 自己位置與朝向（放大箭頭）
  const half = GRID * CELL / 2;
  const px = ((playerPos.x + half) / CELL - ox) * cell;
  const py = ((playerPos.z + half) / CELL - oy) * cell;
  const fx = -Math.sin(G.yaw), fz = -Math.cos(G.yaw);
  ctx.save();
  ctx.translate(px, py);
  ctx.beginPath();                       // 光暈圈，手機上也一眼找到自己
  ctx.arc(0, 0, cell * 0.95, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,243,196,.9)'; ctx.lineWidth = Math.max(2, cell * 0.08);
  ctx.stroke();
  ctx.rotate(Math.atan2(fz, fx) + Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#5c4308'; ctx.lineWidth = Math.max(2.5, cell * 0.1);
  ctx.beginPath();
  ctx.moveTo(0, -cell * 1.05); ctx.lineTo(cell * 0.62, cell * 0.68);
  ctx.lineTo(0, cell * 0.3); ctx.lineTo(-cell * 0.62, cell * 0.68);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  $('map-title').textContent = cfg.name + ' · ' + cfg.sub + '（只顯示你走過的地方）';
  $('map-hint').textContent = 'M / Esc 關閉 · 拖曳平移 · 滾輪縮放 · 點地圖切換近看/遠看 · 目前顯示 ' +
    Math.round(VIEW) + ' 格';
}
function showBanner(text) {
  const b = $('level-banner');
  if (!b) return;
  b.textContent = text;
  b.classList.remove('hidden');
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => b.classList.add('hidden'), 3600);
}
/* 探索世界生成（種子化：多人所有人同一張圖） */
function farCell(minDist) {
  for (let i = 0; i < 900; i++) {
    const cx = (rng() * GRID) | 0, cy = (rng() * GRID) | 0;
    if (Math.hypot(cx - 1, cy - 1) >= minDist && !blockedCells.has(cx + ',' + cy))
      return [cx, cy];
  }
  return [GRID - 2, GRID - 2];
}
function textSprite(text, color, size) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.font = 'bold 52px "PingFang TC","Microsoft JhengHei",sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color || 'rgba(60,40,10,0.85)';
  ctx.fillText(text, 256, 64);
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size || 2.6, (size || 2.6) / 4),
    new THREE.MeshBasicMaterial({ map:tex, transparent:true, side:THREE.DoubleSide }));
  return mesh;
}
function addItem(kind, x, z, mesh, label) {
  const it = { id:G.items.length, kind, x, z, mesh, label, taken:false, t:rng() * 9, used:false };
  if (mesh) { mesh.position.x = x; mesh.position.z = z; scene.add(mesh); }
  G.items.push(it);
  return it;
}

/* 通道口外觀：只呈現下一層特徵、不寫名稱，玩家憑經驗選 */
function buildChannelMesh(target) {
  const g = new THREE.Group();
  const detail = new THREE.Group();
  const M = (c, r, m) => stdMatCached(c, r === undefined ? 0.85 : r, m || 0);
  const box = (w, h, d, mat, x, y, z, rx, ry, rz, parent) => {
    const mm = new THREE.Mesh(bevelBoxGeo(w, h, d, Math.min(0.02, w * 0.12, h * 0.12, d * 0.12), 1), mat);
    mm.position.set(x, y, z);
    if (rx) mm.rotation.x = rx; if (ry) mm.rotation.y = ry; if (rz) mm.rotation.z = rz;
    (parent || g).add(mm); return mm;
  };
  const cyl = (r, h, mat, x, y, z, rx, rz, seg, parent) => {
    const n = seg || 14;
    const mm = new THREE.Mesh(sharedGeo(`chcyl:${r.toFixed(3)}:${h.toFixed(3)}:${n}`,
      () => new THREE.CylinderGeometry(r, r, h, n)), mat);
    mm.position.set(x, y, z);
    if (rx) mm.rotation.x = rx; if (rz) mm.rotation.z = rz;
    (parent || g).add(mm); return mm;
  };
  const dark = new THREE.Mesh(sharedGeo('ch:dark', () => new THREE.PlaneGeometry(1.9, 3.2)),
    sharedMat('ch:darkM', () => new THREE.MeshBasicMaterial({ color: 0x050403, side: THREE.DoubleSide })));
  dark.position.set(0, 1.6, 0.02); g.add(dark);
  if (target === '1') {          // 混凝土柱（柱礎/柱頭/護角條）＋冷白光燈箱
    box(0.55, 3.6, 0.55, M(0x8a8f94, 0.92), -1.25, 1.8, 0.25);
    box(0.55, 3.6, 0.55, M(0x8a8f94, 0.92), 1.25, 1.8, 0.25);
    box(0.60, 0.45, 0.60, M(0xc9a93c, 0.72), -1.25, 1.0, 0.25);
    box(0.60, 0.45, 0.60, M(0xc9a93c, 0.72), 1.25, 1.0, 0.25);
    for (const px of [-1.25, 1.25]) {
      box(0.68, 0.18, 0.68, M(0x5b6066, 0.88), px, 0.09, 0.25, 0, 0, 0, detail);
      box(0.66, 0.16, 0.66, M(0x5b6066, 0.88), px, 3.52, 0.25, 0, 0, 0, detail);
    }
    box(3.15, 0.42, 0.54, M(0x7d8287, 0.92), 0, 3.71, 0.25);
    const l = new THREE.PointLight(0xe8f4ff, 15, 11, 1.8); l.position.set(0, 3.1, 1.1); g.add(l);
    box(1.86, 0.10, 0.58, M(0x3b4045, 0.5, 0.55), 0, 3.45, 0.55, 0, 0, 0, detail);
    box(1.7, 0.07, 0.48, sharedMat('ch:l1bulb', () => new THREE.MeshBasicMaterial({ color: 0xeaf6ff })), 0, 3.40, 0.55);
  } else if (target === '2') {   // 窄門＋法蘭管線＋蒸氣感
    box(0.28, 3.3, 0.3, M(0x4a3820, 0.88), -0.85, 1.65, 0.2);
    box(0.28, 3.3, 0.3, M(0x4a3820, 0.88), 0.85, 1.65, 0.2);
    box(2.04, 0.30, 0.32, M(0x4a3820, 0.88), 0, 3.35, 0.2);
    cyl(0.13, 3.4, M(0x6a5138, 0.52, 0.58), -1.25, 1.7, 0.35);
    cyl(0.10, 3.4, M(0x8a3324, 0.58, 0.45), 1.25, 1.7, 0.35);
    cyl(0.12, 2.9, M(0x6a5138, 0.52, 0.58), 0, 3.75, 0.35, 0, Math.PI / 2);
    for (const fy of [0.8, 1.7, 2.6]) {
      cyl(0.165, 0.08, M(0x423528, 0.48, 0.72), -1.25, fy, 0.35, 0, 0, 12, detail);
      cyl(0.135, 0.08, M(0x423528, 0.48, 0.72), 1.25, fy, 0.35, 0, 0, 12, detail);
    }
    const steam = new THREE.Mesh(sharedGeo('ch:steam', () => new THREE.PlaneGeometry(1.5, 2.9)),
      sharedMat('ch:steamM', () => new THREE.MeshBasicMaterial({ color: 0xd8e2e2, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })));
    steam.position.set(0, 1.55, 0.3); g.add(steam);
    const l = new THREE.PointLight(0xffd9a0, 9, 9, 1.8); l.position.set(0, 2.6, 1.0); g.add(l);
  } else if (target === 'manila') {  // 橘色/米色牆通道＋倒角門框＋門楣飾條
    const wall = new THREE.Mesh(sharedGeo('ch:manilaW', () => new THREE.PlaneGeometry(3.2, 3.9)),
      M(0xd88a3c, 0.94));
    wall.position.set(0, 1.95, -0.04); g.add(wall);
    box(0.24, 3.22, 0.24, M(0x8a5a24, 0.86), -1.05, 1.61, 0.18);
    box(0.24, 3.22, 0.24, M(0x8a5a24, 0.86), 1.05, 1.61, 0.18);
    box(2.38, 0.24, 0.26, M(0x8a5a24, 0.86), 0, 3.28, 0.18);
    box(2.52, 0.10, 0.30, M(0x6e4418, 0.86), 0, 3.43, 0.20, 0, 0, 0, detail);
    const l = new THREE.PointLight(0xffb060, 15, 11, 1.8); l.position.set(0, 2.8, 1.1); g.add(l);
  } else if (target === '27') {  // 木質門框＋凹紋木板＋門楣
    for (let i = 0; i < 5; i++) box(0.54, 3.7, 0.14, M(i % 2 ? 0x8a6234 : 0x75522a, 0.92), -1.45 + i * 0.72, 1.85, -0.06);
    box(0.30, 3.32, 0.30, M(0x543e22, 0.88), -1.0, 1.66, 0.2);
    box(0.30, 3.32, 0.30, M(0x543e22, 0.88), 1.0, 1.66, 0.2);
    box(2.34, 0.30, 0.32, M(0x543e22, 0.88), 0, 3.4, 0.2);
    box(2.54, 0.10, 0.36, M(0x3e2c16, 0.88), 0, 3.57, 0.21, 0, 0, 0, detail);
    const l = new THREE.PointLight(0xffe0b0, 10, 9, 1.8); l.position.set(0, 2.7, 1.0); g.add(l);
  } else if (target === '13') {  // 玻璃溫室門＋分格 mullions＋層次植被
    const glass = new THREE.Mesh(sharedGeo('ch:glass', () => new THREE.PlaneGeometry(2.1, 3.2)),
      sharedMat('ch:glassM', () => new THREE.MeshBasicMaterial({ color: 0xcfe8d8, transparent: true, opacity: 0.35, side: THREE.DoubleSide })));
    glass.position.set(0, 1.6, 0.03); g.add(glass);
    const gm = M(0x3a5a44, 0.55, 0.45);
    box(0.14, 3.32, 0.16, gm, -1.05, 1.66, 0.07);
    box(0.14, 3.32, 0.16, gm, 1.05, 1.66, 0.07);
    box(0.08, 3.2, 0.10, gm, 0, 1.6, 0.07);
    box(2.26, 0.14, 0.16, gm, 0, 3.3, 0.07);
    box(2.26, 0.12, 0.22, gm, 0, 0.06, 0.09, 0, 0, 0, detail);
    for (const hy of [1.1, 2.2]) box(2.1, 0.055, 0.09, gm, 0, hy, 0.07, 0, 0, 0, detail);
    const leafGeo = sharedGeo('ch:leaf', () => mergeGeos([
      { geo: new THREE.ConeGeometry(0.24, 0.72, 8), mat4: new THREE.Matrix4().makeTranslation(0, 0.36, 0) },
      { geo: new THREE.ConeGeometry(0.17, 0.60, 8), mat4: new THREE.Matrix4().makeTranslation(0, 0.78, 0) }
    ]));
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(leafGeo, M(i % 2 ? 0x3e7a34 : 0x35692c, 0.94));
      leaf.position.set(-1.3 + i * 0.43, 0.05, 0.45); leaf.rotation.z = (i % 3 - 1) * 0.28; g.add(leaf);
    }
    const l = new THREE.PointLight(0xd8ffd8, 13, 11, 1.8); l.position.set(0, 2.9, 1.1); g.add(l);
  } else {                        // 回到黃色房間（倒角門框＋頂楣）
    box(0.30, 3.32, 0.30, M(0x6a4a16, 0.8), -1.05, 1.66, 0.2);
    box(0.30, 3.32, 0.30, M(0x6a4a16, 0.8), 1.05, 1.66, 0.2);
    box(2.44, 0.30, 0.32, M(0x6a4a16, 0.8), 0, 3.4, 0.2);
    box(2.60, 0.10, 0.36, M(0x4e3610, 0.82), 0, 3.57, 0.21, 0, 0, 0, detail);
    const l = new THREE.PointLight(0xfff2b8, 14, 11, 1.8); l.position.set(0, 2.8, 1.1); g.add(l);
  }
  if (detail.children.length) {
    g.add(detail); detail.visible = getDetailTier() > 0;
    registerLodDetail(detail, 1.1);
  }
  return g;
}
/* 隱藏捷徑外觀：環境特徵提示、不標明去向 */
function buildShortcutMesh(target) {
  const g = new THREE.Group();
  const detail = new THREE.Group();
  const M = (c, r, m) => stdMatCached(c, r === undefined ? 0.9 : r, m || 0);
  const box = (w, h, d, mat, x, y, z, rx, ry, rz, parent) => {
    const mm = new THREE.Mesh(bevelBoxGeo(w, h, d, Math.min(0.018, w * 0.12, h * 0.12, d * 0.12), 1), mat);
    mm.position.set(x, y, z);
    if (rx) mm.rotation.x = rx; if (ry) mm.rotation.y = ry; if (rz) mm.rotation.z = rz;
    (parent || g).add(mm); return mm;
  };
  if (target === '27') {          // 木質樓梯間：木門框＋倒角向下階梯＋扶手
    for (let i = 0; i < 4; i++) box(0.58, 3.6, 0.14, M(i % 2 ? 0x8a6234 : 0x6e4e28, 0.92), -1.05 + i * 0.7, 1.8, -0.05);
    box(0.28, 3.22, 0.3, M(0x543e22, 0.88), -0.95, 1.61, 0.2);
    box(0.28, 3.22, 0.3, M(0x543e22, 0.88), 0.95, 1.61, 0.2);
    box(2.22, 0.24, 0.32, M(0x543e22, 0.88), 0, 3.28, 0.2, 0, 0, 0, detail);
    for (let i = 0; i < 4; i++) box(1.72, 0.16, 0.42, M(0x75522a, 0.92), 0, 0.75 - i * 0.24, 0.55 + i * 0.34);
    box(0.08, 1.0, 0.08, M(0x4a3418, 0.88), 0.82, 0.55, 1.5, 0, 0, 0, detail);
    box(0.08, 0.08, 1.28, M(0x4a3418, 0.88), 0.82, 1.15, 0.95, 0.55, 0, 0, detail);
    const l = new THREE.PointLight(0xffd9a0, 8, 8, 1.8); l.position.set(0, 2.6, 1.0); g.add(l);
  } else if (target === '13') {   // 玻璃溫室門＋分格＋層次葉片
    const glass = new THREE.Mesh(sharedGeo('sc:glass', () => new THREE.PlaneGeometry(1.9, 3.1)),
      sharedMat('sc:glassM', () => new THREE.MeshBasicMaterial({ color: 0xd8f0dc, transparent: true, opacity: 0.4, side: THREE.DoubleSide })));
    glass.position.set(0, 1.55, 0.02); g.add(glass);
    const gm = M(0x3a5a44, 0.58, 0.42);
    box(0.14, 3.22, 0.16, gm, -0.98, 1.61, 0.07);
    box(0.14, 3.22, 0.16, gm, 0.98, 1.61, 0.07);
    box(2.14, 0.14, 0.16, gm, 0, 3.2, 0.07);
    box(0.06, 3.1, 0.09, gm, 0, 1.55, 0.07, 0, 0, 0, detail);
    for (const hy of [1.05, 2.1]) box(1.9, 0.055, 0.09, gm, 0, hy, 0.07, 0, 0, 0, detail);
    const leafGeo = sharedGeo('ch:leaf', () => mergeGeos([
      { geo: new THREE.ConeGeometry(0.24, 0.72, 8), mat4: new THREE.Matrix4().makeTranslation(0, 0.36, 0) },
      { geo: new THREE.ConeGeometry(0.17, 0.60, 8), mat4: new THREE.Matrix4().makeTranslation(0, 0.78, 0) }
    ]));
    for (let i = 0; i < 5; i++) {
      const leaf = new THREE.Mesh(leafGeo, M(i % 2 ? 0x3e7a34 : 0x35692c, 0.94));
      leaf.position.set(-0.9 + i * 0.45, 0.05, 0.42); leaf.rotation.z = (i % 3 - 1) * 0.28; g.add(leaf);
    }
    const l = new THREE.PointLight(0xd8ffd8, 11, 10, 1.8); l.position.set(0, 2.7, 1.0); g.add(l);
  } else {                        // 虛空：不規則破洞＋撕裂翻捲地毯邊
    const hole = new THREE.Mesh(makeOrganicShapeGeo(1.28, 1.22, 4109, 26, 0.16),
      sharedMat('sc:holeM', () => new THREE.MeshBasicMaterial({ color: 0x000000 })));
    hole.position.set(0, 0.04, 0.9); g.add(hole);
    const ripRim = new THREE.Mesh(makeOrganicRimGeo(1.28, 1.22, 4109, 26, 0.16, 0.18),
      M(0x4a3d1c, 0.98));
    ripRim.position.set(0, 0.045, 0.9); detail.add(ripRim);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      box(0.52, 0.06, 0.34, M(i % 2 ? 0x8a7a3a : 0x6e5e2e, 0.98),
        Math.cos(a) * 1.32, 0.09, 0.9 + Math.sin(a) * 1.28, 0, -a, 0.26);
    }
    box(1.6, 0.1, 0.5, M(0x6a5a34, 0.96), 0.4, 0.35, 0.1, 0.5, 0.3, 0.15);
  }
  if (detail.children.length) {
    g.add(detail); detail.visible = getDetailTier() > 0;
    registerLodDetail(detail, 1.0);
  }
  return g;
}
function buildWorld(seed, cfg) {
  cfg = cfg || levelCfg();
  rng = mulberry32(seed ^ 0x9e3779b9);
  const [spawnX, spawnZ] = cellCenter(1, 1);
  const half = GRID * CELL / 2;
  const usedSegs = new Set();
  // 從實際存在的牆段挑一段貼牆放置：回傳 {x,z,rotY}，物件正面（local +z）面向房間
  // depth = 物件深度，gap = 與牆面的間隙；牆厚 0.3，中心距牆段中心 0.15+depth/2+gap
  const placeOnWall = (minDist, depth, gap, preferBoundary, width, alongFixed) => {
    let cands = wallSegs.map((seg, i) => ({ seg, i }))
      .filter(({ seg, i }) => !usedSegs.has(i) && !blockedSegs.has(i) &&
        Math.hypot(seg.x - spawnX, seg.z - spawnZ) / CELL >= minDist);
    if (preferBoundary) {
      // 出口房間寬 15m：牆段須在邊界且離角落夠遠，通道才不會戳出轉角/浮在側牆前
      const b = cands.filter(({ seg }) =>
        (seg.rot === 0 && Math.abs(Math.abs(seg.z) - half) < 0.01 && Math.abs(seg.x) < half - 9) ||
        (seg.rot === 1 && Math.abs(Math.abs(seg.x) - half) < 0.01 && Math.abs(seg.z) < half - 9));
      if (b.length) cands = b;
    }
    if (!cands.length) cands = wallSegs.map((seg, i) => ({ seg, i })).filter(({ i }) => !usedSegs.has(i) && !blockedSegs.has(i));
    const { seg, i } = cands[(rng() * cands.length) | 0];
    usedSegs.add(i);
    // 法線方向：邊界牆朝內，內牆隨機一側（兩側都是房間/走道）
    let side;
    if (seg.rot === 0 && Math.abs(Math.abs(seg.z) - half) < 0.01) side = seg.z < 0 ? 1 : -1;
    else if (seg.rot === 1 && Math.abs(Math.abs(seg.x) - half) < 0.01) side = seg.x < 0 ? 1 : -1;
    else side = rng() < 0.5 ? 1 : -1;
    let nx = seg.rot === 1 ? side : 0, nz = seg.rot === 0 ? side : 0;
    // 面向的那一側若是封堵死路格，翻到另一側，避免物件埋進封堵區看似浮空
    const sideCell = cellOf(seg.x + nx * CELL / 2, seg.z + nz * CELL / 2).join(',');
    const otherCell = cellOf(seg.x - nx * CELL / 2, seg.z - nz * CELL / 2).join(',');
    const onBoundary = Math.abs(Math.abs(seg.x) - half) < 0.01 || Math.abs(Math.abs(seg.z) - half) < 0.01;
    if (!onBoundary && blockedCells.has(sideCell) && !blockedCells.has(otherCell)) { nx = -nx; nz = -nz; }
    const tx = seg.rot === 0 ? 1 : 0, tz = seg.rot === 1 ? 1 : 0;
    // 沿牆偏移依物件寬度夾制：物件兩端不超出牆段（牆段長 CELL+0.3）
    const alongMax = Math.max(0, Math.min(1.05, (CELL + 0.3) / 2 - (width || 0) / 2 - 0.05));
    const along = alongFixed !== undefined ? alongFixed : (rng() * 2 - 1) * alongMax;
    const dist = 0.15 + depth / 2 + (gap || 0.02);
    return {
      x: seg.x + tx * along + nx * dist,
      z: seg.z + tz * along + nz * dist,
      rotY: Math.atan2(nx, nz), segI:i, segX:seg.x, segZ:seg.z, nx, nz, along
    };
  };
  // 地面/拾取物件：靠牆放置（距牆面 offset 公尺），不擋路中央
  const placeNearWall = (minDist, offset) => {
    const p = placeOnWall(minDist, 0, offset);
    return p;
  };
  // 隱藏捷徑（不用滿碎片）：位置由固定格局種子決定、可學習；探索撞見直接前往
  {
    const srng = mulberry32(cfg.layoutSeed ^ 0x51ab3);
    const candIdx = wallSegs.map((seg, i) => ({ seg, i })).filter(({ seg, i }) =>
      !blockedSegs.has(i) && !blockedCells.has(cellOf(seg.x, seg.z).join(',')) &&
      Math.hypot(seg.x - spawnX, seg.z - spawnZ) / CELL >= 28 &&
      Math.abs(Math.abs(seg.x) - half) > 0.01 && Math.abs(Math.abs(seg.z) - half) > 0.01);
    for (let i = candIdx.length - 1; i > 0; i--) {
      const j = (srng() * (i + 1)) | 0;
      [candIdx[i], candIdx[j]] = [candIdx[j], candIdx[i]];
    }
    const picked = [];
    for (const c of candIdx) {
      if (picked.length >= 3) break;
      if (picked.some(q => Math.hypot(q.seg.x - c.seg.x, q.seg.z - c.seg.z) / CELL < 26)) continue;
      picked.push(c);
    }
    const targets = ['27', 'void', '13'];
    picked.forEach(({ seg, i }, k) => {
      usedSegs.add(i);
      const side = srng() < 0.5 ? 1 : -1;
      const nx = seg.rot === 1 ? side : 0, nz = seg.rot === 0 ? side : 0;
      const rotY = Math.atan2(nx, nz);
      const target = targets[k];
      const off = target === 'void' ? 0.35 : target === '27' ? 0.28 : 0.16;   // 門框背部貼齊牆面（間隙 ≤3cm）
      const x = seg.x + nx * off, z = seg.z + nz * off;
      const g = buildShortcutMesh(target);
      g.rotation.y = rotY;
      const label = target === '27' ? '木質樓梯間' : target === '13' ? '玻璃門' : '地板破洞';
      const it = addItem('shortcut', x, z, g, label);
      it.target = target;
      if (target !== 'void') addPropBox(x, z, rotY, 2.1, 0.5, 0, 3.3);
    });
  }
  // 出口房間（離出生點夠遠）：集滿碎片後引導至此，三條通道憑特徵選下一層
  {
    const spot = placeOnWall(56, 0.3, 0.01, true, 15, 0);
    // 出口房間佔用相鄰邊界牆段，避免其他物件疊到通道上
    wallSegs.forEach((sg, si) => { if (Math.hypot(sg.x - spot.segX, sg.z - spot.segZ) < 8.5) usedSegs.add(si); });
    G.exitPos = { x:spot.x, z:spot.z };
    const tx = Math.cos(spot.rotY), tz = -Math.sin(spot.rotY);   // local +x 方向
    const nx = Math.sin(spot.rotY), nz = Math.cos(spot.rotY);    // local +z（面向房間）
    // 房間背牆與引導光柱
    const back = new THREE.Group();
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(15, WALL_H, 0.3),
      new THREE.MeshStandardMaterial({ color:0x2e2410, roughness:0.95 }));
    backWall.position.y = WALL_H / 2; back.add(backWall);
    const sign = textSprite('出口房間', '#ffe9a8', 3.2);
    sign.position.set(0, 3.9, 0.3); back.add(sign);
    back.rotation.y = spot.rotY;
    back.position.set(spot.x - nx * 0.16, 0, spot.z - nz * 0.16);   // 背牆前臉距通道平面約 1cm，通道不浮空
    scene.add(back); G.items.push({ id:G.items.length, kind:'decor', x:spot.x, z:spot.z, mesh:back, taken:true });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, WALL_H, 12, 1, true),
      new THREE.MeshBasicMaterial({ color:0xfff2b8, transparent:true, opacity:0,
        blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide }));
    beacon.position.set(spot.x + nx * 2.2, WALL_H / 2, spot.z + nz * 2.2);
    scene.add(beacon);
    G.exitBeacon = beacon;
    const beaconFloor = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 7.5),
      new THREE.MeshBasicMaterial({ map:haloTex, color:0xffe49c, transparent:true, opacity:0,
        blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide }));
    beaconFloor.rotation.x = -Math.PI / 2;
    beaconFloor.position.set(spot.x + nx * 2.2, 0.04, spot.z + nz * 2.2);
    scene.add(beaconFloor);
    G.exitFloorGlow = beaconFloor;
    FX.uniforms.uFxExitPos.value.set(spot.x + nx * 2.0, 0, spot.z + nz * 2.0);
    G.items.push({ id:G.items.length, kind:'decor', x:beacon.position.x, z:beacon.position.z, mesh:beacon, taken:true });
    G.items.push({ id:G.items.length, kind:'decor', x:beaconFloor.position.x, z:beaconFloor.position.z, mesh:beaconFloor, taken:true });
    const offsets = [-4.6, 0, 4.6];
    cfg.exits.forEach((target, k) => {
      const x = spot.x + tx * offsets[k], z = spot.z + tz * offsets[k];
      const g = buildChannelMesh(target);
      g.rotation.y = spot.rotY;
      const it = addItem('channel', x, z, g, '通道');
      it.target = target;
      addPropBox(x, z, spot.rotY, 2.6, 0.6, 0, 3.6);
    });
    const light = new THREE.PointLight(0xffe9a8, 22, 20, 2.0);
    light.position.set(spot.x + nx * 2.5, 3.2, spot.z + nz * 2.5);
    scene.add(light);
    G.exitLight = light;
    G.items.push({ id:G.items.length, kind:'decor', x:light.position.x, z:light.position.z, mesh:light, taken:true });
  }
  // 杏仁水（Lathe 瓶身＋圓肩＋瓶頸＋螺紋蓋＋紙標，共用 geometry/material）
  const almondBottleGeo = sharedGeo('pick:almondBottle', () => {
    const pts = [
      new THREE.Vector2(0.004, 0.0), new THREE.Vector2(0.098, 0.0),
      new THREE.Vector2(0.112, 0.03), new THREE.Vector2(0.112, 0.28),
      new THREE.Vector2(0.104, 0.33), new THREE.Vector2(0.056, 0.39),
      new THREE.Vector2(0.048, 0.44), new THREE.Vector2(0.055, 0.455),
      new THREE.Vector2(0.046, 0.46)
    ];
    return new THREE.LatheGeometry(pts, 16);
  });
  const almondCapGeo = sharedGeo('pick:almondCap', () => new THREE.CylinderGeometry(0.056, 0.056, 0.085, 16));
  const almondLabelGeo = sharedGeo('pick:almondLabel', () => new THREE.CylinderGeometry(0.115, 0.115, 0.13, 16, 1, true));
  const almondBodyMat = sharedMat('pick:almondM', () => new THREE.MeshStandardMaterial({
    color: 0xf5ead0, roughness: 0.28, emissive: 0x8a6d2a, emissiveIntensity: 0.55
  }));
  const almondCapMat = stdMatCached(0xc9a93c, 0.38, 0.25);
  const almondLabelMat = stdMatCached(0x705828, 0.78, 0);
  for (let i = 0; i < (cfg.hasEntities ? 60 : 70); i++) {
    const { x, z } = placeNearWall(3, 0.45);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(almondBottleGeo, almondBodyMat));
    const cap = new THREE.Mesh(almondCapGeo, almondCapMat);
    cap.position.y = 0.49; g.add(cap);
    const lbl = new THREE.Mesh(almondLabelGeo, almondLabelMat);
    lbl.position.y = 0.17; g.add(lbl);
    addItem('almond', x, z, g, '杏仁水');
  }
  // 彈藥箱（倒角箱體＋上蓋凸緣＋金屬扣鎖＋提把，共用 geometry/material）
  const ammoBodyGeo = sharedGeo('pick:ammoBody', () => bevelBoxGeo(0.50, 0.26, 0.36, 0.018, 2));
  const ammoLidGeo = sharedGeo('pick:ammoLid', () => bevelBoxGeo(0.53, 0.07, 0.39, 0.014, 1));
  const ammoLatchGeo = sharedGeo('pick:ammoLatch', () => mergeGeos([
    { geo: new THREE.BoxGeometry(0.06, 0.09, 0.025), mat4: new THREE.Matrix4().makeTranslation(0, 0.22, 0.19) },
    { geo: new THREE.BoxGeometry(0.20, 0.025, 0.025), mat4: new THREE.Matrix4().makeTranslation(0, 0.33, 0) },
    { geo: new THREE.BoxGeometry(0.025, 0.05, 0.025), mat4: new THREE.Matrix4().makeTranslation(-0.09, 0.305, 0) },
    { geo: new THREE.BoxGeometry(0.025, 0.05, 0.025), mat4: new THREE.Matrix4().makeTranslation(0.09, 0.305, 0) }
  ]));
  const ammoMat = sharedMat('pick:ammoM', () => new THREE.MeshStandardMaterial({
    color: 0x556b2f, roughness: 0.65, metalness: 0.22, emissive: 0x2a3d12, emissiveIntensity: 0.6
  }));
  const ammoLidMat = stdMatCached(0x415224, 0.58, 0.28);
  const ammoMetalMat = stdMatCached(0x9a8c56, 0.38, 0.78);
  for (let i = 0; i < (cfg.hasEntities ? 60 : 36); i++) {
    const spot = placeNearWall(3, 0.45);
    const x = spot.x, z = spot.z;
    const g = new THREE.Group();
    const box = new THREE.Mesh(ammoBodyGeo, ammoMat);
    box.position.y = 0.13; g.add(box);
    const lid = new THREE.Mesh(ammoLidGeo, ammoLidMat);
    lid.position.y = 0.275; g.add(lid);
    const det = new THREE.Mesh(ammoLatchGeo, ammoMetalMat);
    g.add(det); registerLodDetail(det, 0.9);
    g.rotation.y = spot.rotY;
    addItem('ammo', x, z, g, '彈藥箱');
  }
  // 補給櫃（倒角主體＋踢腳底座＋凹門縫＋百葉散熱＋金屬門把）
  const cabBodyGeo = sharedGeo('prop:cabBody', () => bevelBoxGeo(1.12, 1.84, 0.55, 0.022, 1));
  const cabBaseGeo = sharedGeo('prop:cabBase', () => bevelBoxGeo(1.08, 0.08, 0.50, 0.01, 1));
  const cabSlitGeo = sharedGeo('prop:cabSlit', () => new THREE.BoxGeometry(0.035, 1.66, 0.03));
  const cabHwGeo = sharedGeo('prop:cabHw', () => {
    const parts = [];
    const pushB = (w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); parts.push(b); };
    // 左右門把手
    pushB(0.026, 0.18, 0.04, -0.075, 1.0, 0.295);
    pushB(0.026, 0.18, 0.04, 0.075, 1.0, 0.295);
    // 上下兩組百葉通風孔（各 4 條）
    for (let k = 0; k < 4; k++) {
      pushB(0.30, 0.022, 0.02, -0.28, 1.56 - k * 0.06, 0.278);
      pushB(0.30, 0.022, 0.02, 0.28, 1.56 - k * 0.06, 0.278);
      pushB(0.30, 0.022, 0.02, -0.28, 0.34 - k * 0.06, 0.278);
      pushB(0.30, 0.022, 0.02, 0.28, 0.34 - k * 0.06, 0.278);
    }
    // 門框外緣凹邊
    pushB(1.16, 0.05, 0.59, 0, 1.91, 0);
    const merged = mergeGeos(parts); parts.forEach(p => p.dispose()); return merged;
  });
  const cabMat = stdMatCached(0x7a6a3a, 0.62, 0.32);
  const cabDarkMat = stdMatCached(0x3a3016, 0.72, 0.35);
  const cabHwMat = stdMatCached(0x4c4228, 0.45, 0.68);
  const cabSlitMat = sharedMat('prop:cabSlitM', () => new THREE.MeshBasicMaterial({ color: 0x221a06 }));
  for (let i = 0; i < (cfg.hasEntities ? 40 : 60); i++) {
    const spot = placeOnWall(5, 0.55, 0.02, false, 1.1);
    const x = spot.x, z = spot.z;
    const g = new THREE.Group();
    const cab = new THREE.Mesh(cabBodyGeo, cabMat); cab.position.y = 0.99; g.add(cab);
    const base = new THREE.Mesh(cabBaseGeo, cabDarkMat); base.position.y = 0.04; g.add(base);
    const slit = new THREE.Mesh(cabSlitGeo, cabSlitMat); slit.position.set(0, 0.98, 0.275); g.add(slit);
    const hw = new THREE.Mesh(cabHwGeo, cabHwMat); g.add(hw); registerLodDetail(hw, 1.0);
    g.rotation.y = spot.rotY;
    addPropBox(x, z, spot.rotY, 1.1, 0.55, 0, 1.9);
    addItem('cabinet', x, z, g, '補給櫃');
  }
  // 假出口門（立體門框＋門檻＋頂楣＋雙凹門板＋把手與圓玫瑰座＋3 顆鉸鏈＋出口燈箱外殼）
  const doorLeafGeo = sharedGeo('prop:doorLeaf', () => bevelBoxGeo(1.26, 2.78, 0.11, 0.012, 1));
  const doorFrameGeo = sharedGeo('prop:doorFrame', () => mergeGeos([
    { geo: bevelBoxGeo(0.14, 2.94, 0.20, 0.014, 1), mat4: new THREE.Matrix4().makeTranslation(-0.68, 1.47, 0.02) },
    { geo: bevelBoxGeo(0.14, 2.94, 0.20, 0.014, 1), mat4: new THREE.Matrix4().makeTranslation(0.68, 1.47, 0.02) },
    { geo: bevelBoxGeo(1.52, 0.14, 0.22, 0.014, 1), mat4: new THREE.Matrix4().makeTranslation(0, 2.94, 0.03) },
    { geo: new THREE.BoxGeometry(1.48, 0.045, 0.24), mat4: new THREE.Matrix4().makeTranslation(0, 0.022, 0.03) }
  ]));
  const doorHwGeo = sharedGeo('prop:doorHw', () => {
    const parts = [];
    // 上下凹面裝飾框條（門板立體分格）
    const panelRim = (cy, ph) => {
      const pw = 0.88;
      const b1 = new THREE.BoxGeometry(pw, 0.04, 0.026); b1.translate(0, cy + ph * 0.5, 0.06);
      const b2 = new THREE.BoxGeometry(pw, 0.04, 0.026); b2.translate(0, cy - ph * 0.5, 0.06);
      const b3 = new THREE.BoxGeometry(0.04, ph, 0.026); b3.translate(-pw * 0.5, cy, 0.06);
      const b4 = new THREE.BoxGeometry(0.04, ph, 0.026); b4.translate(pw * 0.5, cy, 0.06);
      parts.push(b1, b2, b3, b4);
    };
    panelRim(2.02, 0.96); panelRim(0.84, 0.88);
    // 3 顆垂直門鉸鏈桶
    for (const hy of [0.48, 1.44, 2.40]) {
      const c = new THREE.CylinderGeometry(0.024, 0.024, 0.14, 10);
      c.translate(-0.62, hy, 0.095); parts.push(c);
    }
    // 門把玫瑰圓座＋轉軸＋L 型把手＋下方鎖芯
    const ros = new THREE.CylinderGeometry(0.052, 0.056, 0.02, 14);
    ros.rotateX(Math.PI / 2); ros.translate(0.46, 1.24, 0.065); parts.push(ros);
    const stem = new THREE.CylinderGeometry(0.018, 0.018, 0.055, 10);
    stem.rotateX(Math.PI / 2); stem.translate(0.46, 1.24, 0.095); parts.push(stem);
    const lever = new THREE.CylinderGeometry(0.018, 0.016, 0.14, 10);
    lever.rotateZ(Math.PI / 2); lever.translate(0.39, 1.24, 0.12); parts.push(lever);
    const lock = new THREE.CylinderGeometry(0.024, 0.024, 0.018, 12);
    lock.rotateX(Math.PI / 2); lock.translate(0.46, 1.12, 0.062); parts.push(lock);
    const merged = mergeGeos(parts); parts.forEach(p => p.dispose()); return merged;
  });
  const doorSignBoxGeo = sharedGeo('prop:doorSignBox', () => bevelBoxGeo(1.06, 0.34, 0.12, 0.012, 1));
  const doorMat = stdMatCached(0x5a3d12, 0.58, 0.05);
  const doorFrameMat = stdMatCached(0x3a260c, 0.72, 0.08);
  const brassMat = stdMatCached(0xc7a44a, 0.28, 0.86);
  for (let i = 0; i < (cfg.hasEntities ? 26 : 34); i++) {
    const spot = placeOnWall(6, 0.16, 0.01, false, 1.35);
    const x = spot.x, z = spot.z;
    const g = new THREE.Group();
    const leaf = new THREE.Mesh(doorLeafGeo, doorMat); leaf.position.y = 1.41; g.add(leaf);
    g.add(new THREE.Mesh(doorFrameGeo, doorFrameMat));
    const hw = new THREE.Mesh(doorHwGeo, brassMat); g.add(hw); registerLodDetail(hw, 1.1);
    const sBox = new THREE.Mesh(doorSignBoxGeo, doorFrameMat); sBox.position.set(0, 3.30, 0.05); g.add(sBox);
    const sign = textSprite('出口', 'rgba(255,233,168,0.9)', 1.4);
    sign.position.set(0, 3.30, 0.12); g.add(sign);
    g.rotation.y = spot.rotY;
    addPropBox(x, z, spot.rotY, 1.35, 0.20, 0, 2.85);
    addItem('fakedoor', x, z, g, '奇怪的門');
  }
  // 異常窗戶（立體四邊窗框＋凸出斜角窗台與托邊＋頂部窗楣＋3×2 細分格窗櫺）
  const winPaneGeo = sharedGeo('prop:winPane', () => new THREE.PlaneGeometry(1.66, 2.06));
  const winPaneMat = sharedMat('prop:winPaneM', () => new THREE.MeshBasicMaterial({ color: 0xeaf4ff, side: THREE.DoubleSide }));
  const winFrameGeo = sharedGeo('prop:winFrame', () => mergeGeos([
    // 四邊厚窗框
    { geo: bevelBoxGeo(0.11, 2.18, 0.12, 0.012, 1), mat4: new THREE.Matrix4().makeTranslation(-0.88, 2.1, 0.04) },
    { geo: bevelBoxGeo(0.11, 2.18, 0.12, 0.012, 1), mat4: new THREE.Matrix4().makeTranslation(0.88, 2.1, 0.04) },
    { geo: bevelBoxGeo(1.94, 0.13, 0.16, 0.012, 1), mat4: new THREE.Matrix4().makeTranslation(0, 3.19, 0.06) },
    // 凸出窗台（sill）＋下方托邊（apron）
    { geo: bevelBoxGeo(2.04, 0.10, 0.26, 0.014, 1), mat4: new THREE.Matrix4().makeTranslation(0, 1.03, 0.10) },
    { geo: new THREE.BoxGeometry(1.86, 0.08, 0.09), mat4: new THREE.Matrix4().makeTranslation(0, 0.94, 0.03) },
    // 主十字窗櫺
    { geo: new THREE.BoxGeometry(0.065, 2.06, 0.06), mat4: new THREE.Matrix4().makeTranslation(0, 2.1, 0.035) },
    { geo: new THREE.BoxGeometry(1.66, 0.065, 0.06), mat4: new THREE.Matrix4().makeTranslation(0, 2.1, 0.035) }
  ]));
  const winMullionGeo = sharedGeo('prop:winMul', () => mergeGeos([
    { geo: new THREE.BoxGeometry(0.038, 2.06, 0.04), mat4: new THREE.Matrix4().makeTranslation(-0.42, 2.1, 0.03) },
    { geo: new THREE.BoxGeometry(0.038, 2.06, 0.04), mat4: new THREE.Matrix4().makeTranslation(0.42, 2.1, 0.03) },
    { geo: new THREE.BoxGeometry(1.66, 0.038, 0.04), mat4: new THREE.Matrix4().makeTranslation(0, 1.58, 0.03) },
    { geo: new THREE.BoxGeometry(1.66, 0.038, 0.04), mat4: new THREE.Matrix4().makeTranslation(0, 2.62, 0.03) }
  ]));
  const winFrameMat = stdMatCached(0x4a3a18, 0.68, 0.08);
  for (let i = 0; i < (cfg.hasEntities ? 26 : 44); i++) {
    const spot = placeOnWall(6, 0, 0.01, false, 1.7);
    const x = spot.x, z = spot.z;
    const g = new THREE.Group();
    const win = new THREE.Mesh(winPaneGeo, winPaneMat); win.position.set(0, 2.1, 0.01); g.add(win);
    g.add(new THREE.Mesh(winFrameGeo, winFrameMat));
    const mul = new THREE.Mesh(winMullionGeo, winFrameMat); g.add(mul); registerLodDetail(mul, 1.0);
    const light = new THREE.PointLight(0xd8ecff, 12, 11, 1.8);
    light.position.set(0, 2.1, 0.8); if (i < 6) g.add(light);
    g.rotation.y = spot.rotY;
    addPropBox(x, z, spot.rotY, 1.7, 0.14, 1.0, 3.22);
    addItem('window', x, z, g, '異常窗戶');
  }
  // 牆上塗鴉（地標提示）
  for (let i = 0; i < 70; i++) {
    const spot = placeOnWall(3, 0, 0.01, false, 3.0);
    const x = spot.x, z = spot.z;
    const g = new THREE.Group();
    const txt = textSprite(GRAFFITI[(rng() * GRAFFITI.length) | 0],
      'rgba(70,45,12,0.88)', 3.0);
    txt.position.y = 2.0; txt.rotation.z = (rng() - 0.5) * 0.12; g.add(txt);
    g.rotation.y = spot.rotY;
    addPropBox(x, z, spot.rotY, 3.0, 0.06, 1.6, 2.4);   // 貼牆薄片，薄碰撞防穿牆看
    addItem('graffiti', x, z, g, '塗鴉');
  }
  // 閃爍異常燈光區（靠近理智下降）
  const usedPanels = new Set();
  for (let i = 0; i < 34; i++) {
    const cands = lightPanels.map((lp, idx) => ({ lp, idx }))
      .filter(({ lp, idx }) => !usedPanels.has(idx) &&
        Math.hypot(lp.x - spawnX, lp.z - spawnZ) / CELL >= 6);
    const pick = cands.length ? cands[(rng() * cands.length) | 0]
      : { lp: lightPanels[(rng() * lightPanels.length) | 0], idx: -1 };
    usedPanels.add(pick.idx);
    const x = pick.lp.x, z = pick.lp.z;
    const g = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.07, 0.7),
      new THREE.MeshBasicMaterial({ color:0xffd0d0 }));
    panel.position.y = WALL_H - 0.16; g.add(panel);   // 貼在既有燈具正下方，不浮空
    const light = new THREE.PointLight(0xffb0b0, 14, 14, 1.8);
    light.position.y = WALL_H - 0.6; if (i < 8) g.add(light);   // 大圖限制點光源數量
    const it = addItem('anomaly', x, z, g, '異常燈光');
    it.light = light; it.panel = panel;
  }
  // 事件碎片：隨機挑選足夠數量的事件物件，完成時給碎片。
  // 無實體層靠事件集滿（數量 > 需求，不卡關）；有實體層事件只是輔助來源。
  {
    const events = G.items.filter(it =>
      it.kind === 'fakedoor' || it.kind === 'window' || it.kind === 'cabinet');
    for (let i = events.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      [events[i], events[j]] = [events[j], events[i]];
    }
    const n = Math.min(events.length, cfg.eventShards + G.cycle);
    for (let i = 0; i < n; i++) events[i].shardEvent = true;
  }
  // 非歐幾里得環繞通道：固定位置的邊界開口，走進去從地圖另一側出來（保持朝向）
  G.portals = [];
  cfg.portals.forEach((pair, pi) => {
    pair.forEach(([cx, cy], side) => {
      const [ccx, ccz] = cellCenter(cx, cy);
      // 開口貼在該格的邊界牆上
      let px = ccx, pz = ccz, rotY = 0, inX = 0, inZ = 0;
      if (cx === 0) { px = -half + 0.2; rotY = Math.PI / 2; inX = 1; }
      else if (cx === GRID - 1) { px = half - 0.2; rotY = -Math.PI / 2; inX = -1; }
      else if (cy === 0) { pz = -half + 0.2; rotY = 0; inZ = 1; }
      else { pz = half - 0.2; rotY = Math.PI; inZ = -1; }
      const g = new THREE.Group();
      const frame = new THREE.Mesh(sharedGeo('pt:frame', () => mergeGeos([
        { geo: bevelBoxGeo(0.22, 3.32, 0.24, 0.02, 1), mat4: new THREE.Matrix4().makeTranslation(-0.92, 1.66, 0.04) },
        { geo: bevelBoxGeo(0.22, 3.32, 0.24, 0.02, 1), mat4: new THREE.Matrix4().makeTranslation(0.92, 1.66, 0.04) },
        { geo: bevelBoxGeo(2.08, 0.26, 0.28, 0.02, 1), mat4: new THREE.Matrix4().makeTranslation(0, 3.22, 0.05) },
        { geo: new THREE.BoxGeometry(2.06, 0.06, 0.28), mat4: new THREE.Matrix4().makeTranslation(0, 0.03, 0.05) }
      ])), stdMatCached(0x1a1408, 0.86, 0.08));
      g.add(frame);
      const voidMesh = new THREE.Mesh(sharedGeo('pt:void', () => new THREE.PlaneGeometry(1.62, 3.04)),
        sharedMat('pt:voidM', () => new THREE.MeshBasicMaterial({ color: 0x050403, side: THREE.DoubleSide })));
      voidMesh.position.set(0, 1.56, 0.08); g.add(voidMesh);
      const rim = new THREE.Mesh(sharedGeo('pt:rim', () => new THREE.PlaneGeometry(1.80, 3.16)),
        sharedMat('pt:rimM', () => new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.14,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
      rim.position.set(0, 1.60, 0.12); g.add(rim);
      const sign = textSprite('？？？', 'rgba(200,220,255,0.85)', 1.3);
      sign.position.set(0, 3.6, 0.16); g.add(sign);
      g.rotation.y = rotY;
      const it = addItem('portal', px, pz, g, '非歐幾里得通道');
      it.portalPair = pi; it.portalSide = side;
      it.inX = inX; it.inZ = inZ;
      G.portals.push(it);
    });
  });
}
/* 實體：巡邏 / 潛伏，玩家靠近或槍聲才追擊（房主或單人模擬） */
let enemySeq = 0;
function spawnEnemyAt(x, z, type, rank) {
  const base = ENEMY_TYPES[type];
  rank = rank || 'normal';
  const rk = RANK[rank];
  const mesh = buildEnemyMesh(type);
  mesh.group.position.set(x, 0, z);
  mesh.group.scale.setScalar(rk.scale);
  scene.add(mesh.group);
  mesh.parts.forEach(part => { part.material = part.material.clone(); });
  // 精英/boss：特殊發光色＋頭頂標籤，一眼可辨
  if (rank !== 'normal') {
    mesh.parts.forEach(part => {
      if (part.material.emissive) {
        part.material.emissive.setHex(rk.glow);
        part.material.emissiveIntensity = rk.glowI;
      }
    });
    const label = textSprite(rk.label + ' · ' + base.name,
      rank === 'boss' ? '#ff8899' : rank === 'miniboss' ? '#d9aaff' : '#ffbb77', 1.6);
    label.position.y = 2.95;
    mesh.group.add(label);
    const glowLight = new THREE.PointLight(rk.glow, 10, 9, 1.8);
    glowLight.position.y = 1.8;
    mesh.group.add(glowLight);
  }
  const diff = difficultyScale();
  const enemy = {
    id:enemySeq++, type, rank, mesh,
    hp:base.hp * rk.hp * diff, maxHp:base.hp * rk.hp * diff, kx:0, kz:0,
    speed:base.speed * rk.speed * rand(0.9, 1.08),
    damage:base.damage * rk.dmg * (1 + G.cycle * 0.2), score:base.score,
    radius:base.radius * Math.min(rk.scale, 1.5), range:base.range * (rank === 'normal' ? 1 : 1.25),
    atkCd:0, flash:0,
    walkT:rand(0, 9), dead:false, state:'patrol',
    tx:x, tz:z, retargetT:rand(0, 4), alertT:0, targetSlot:null
  };
  mesh.parts.forEach(p => { p.userData.enemy = enemy; });
  G.enemies.push(enemy);
  return enemy;
}
function spawnInitialEnemies(cfg) {
  enemySeq = 0;
  cfg = cfg || levelCfg();
  if (!cfg.hasEntities) return;   // 無實體層：碎片全靠事件
  const extra = MP.active ? Math.max(0, MP.players.length - 1) : 0;
  const plan = [];
  for (let i = 0; i < cfg.normal + extra; i++) plan.push(['normal', 20]);
  for (let i = 0; i < cfg.elite; i++) plan.push(['elite', 34]);
  for (let i = 0; i < cfg.miniboss; i++) plan.push(['miniboss', 48]);
  for (let i = 0; i < cfg.boss; i++) plan.push(['boss', 62]);
  plan.forEach(([rank, minDist], i) => {
    const [cx, cy] = farCell(minDist);
    const [x, z] = cellCenter(cx, cy);
    spawnEnemyAt(x, z, cfg.types[i % cfg.types.length], rank);
  });
}
function makePickupMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'shard') {
    const shardMat = sharedMat('pick:shardM', () => new THREE.MeshStandardMaterial({
      color: 0xbfe0ff, emissive: 0x6ab0ff, emissiveIntensity: 1.6, roughness: 0.18, metalness: 0.2
    }));
    const core = new THREE.Mesh(sharedGeo('pick:shardCore', () => {
      const geo = new THREE.OctahedronGeometry(0.22, 0); geo.scale(0.85, 1.85, 0.85); return geo;
    }), shardMat);
    core.position.y = 1.1; g.add(core);
    const subGeo = sharedGeo('pick:shardSub', () => {
      const geo = new THREE.OctahedronGeometry(0.11, 0); geo.scale(0.7, 1.9, 0.7); return geo;
    });
    for (const [ox, oz, rz] of [[-0.14, 0.06, 0.35], [0.15, -0.05, -0.32]]) {
      const s = new THREE.Mesh(subGeo, shardMat);
      s.position.set(ox, 0.96, oz); s.rotation.z = rz; g.add(s);
    }
    const ring = new THREE.Mesh(sharedGeo('pick:shardRing', () => new THREE.TorusGeometry(0.32, 0.012, 6, 20)),
      sharedMat('pick:shardRingM', () => new THREE.MeshBasicMaterial({ color: 0xa6d4ff, transparent: true, opacity: 0.55 })));
    ring.position.y = 1.1; ring.rotation.x = Math.PI / 2.6; g.add(ring);
  } else if (kind === 'almond') {
    const almondBottleGeo = sharedGeo('pick:almondBottle', () => new THREE.LatheGeometry([
      new THREE.Vector2(0.004, 0.0), new THREE.Vector2(0.098, 0.0),
      new THREE.Vector2(0.112, 0.03), new THREE.Vector2(0.112, 0.28),
      new THREE.Vector2(0.104, 0.33), new THREE.Vector2(0.056, 0.39),
      new THREE.Vector2(0.048, 0.44), new THREE.Vector2(0.055, 0.455),
      new THREE.Vector2(0.046, 0.46)
    ], 16));
    g.add(new THREE.Mesh(almondBottleGeo, sharedMat('pick:almondM', () => new THREE.MeshStandardMaterial({
      color: 0xf5ead0, roughness: 0.28, emissive: 0x8a6d2a, emissiveIntensity: 0.55
    }))));
    const cap = new THREE.Mesh(sharedGeo('pick:almondCap', () => new THREE.CylinderGeometry(0.056, 0.056, 0.085, 16)),
      stdMatCached(0xc9a93c, 0.38, 0.25));
    cap.position.y = 0.49; g.add(cap);
    const lbl = new THREE.Mesh(sharedGeo('pick:almondLabel', () => new THREE.CylinderGeometry(0.115, 0.115, 0.13, 16, 1, true)),
      stdMatCached(0x705828, 0.78, 0));
    lbl.position.y = 0.17; g.add(lbl);
  } else {
    const box = new THREE.Mesh(sharedGeo('pick:ammoBody', () => bevelBoxGeo(0.50, 0.26, 0.36, 0.018, 2)),
      sharedMat('pick:ammoM', () => new THREE.MeshStandardMaterial({
        color: 0x556b2f, roughness: 0.65, metalness: 0.22, emissive: 0x2a3d12, emissiveIntensity: 0.6
      })));
    box.position.y = 0.13; g.add(box);
    const lid = new THREE.Mesh(sharedGeo('pick:ammoLid', () => bevelBoxGeo(0.53, 0.07, 0.39, 0.014, 1)),
      stdMatCached(0x415224, 0.58, 0.28));
    lid.position.y = 0.275; g.add(lid);
  }
  return g;
}
function dropPickup(x, z, forceKind) {
  const r = Math.random();
  if (!forceKind && r > 0.45) return;
  const kind = forceKind || (r < 0.24 ? 'almond' : 'ammo');
  const g = makePickupMesh(kind);
  const it = addItem(kind, x, z, g, kind === 'shard' ? '記憶碎片' : kind === 'almond' ? '杏仁水' : '彈藥箱');
  it.dynamic = true;
  if (MP.active && MP.isHost) mpBroadcast({ t:'drop', kind, x, z, id:it.id });
}

/* ---------------- 戰鬥 ---------------- */
function showMessage(text) {
  $('hud-message').textContent = text;
  G.msgTimer = 3;
}
function damagePlayer(amount, sanityHit) {
  if (G.state !== 'playing' || G.downed) return;
  if (loadout.gear === 'armor') amount *= 0.7;
  G.hp -= amount;
  if (sanityHit) G.sanity = Math.max(0, G.sanity - sanityHit);
  G.shake = Math.min(0.5, G.shake + 0.22);
  $('damage-flash').style.opacity = 1;
  setTimeout(() => { $('damage-flash').style.opacity = G.hp < 30 ? 0.45 : 0; }, 140);
  AudioSys.hurt();
  updateHUD();
  if (G.hp <= 0 || G.sanity <= 0) onPlayerDown();
}
function onPlayerDown() {
  G.hp = Math.max(0, G.hp);
  if (MP.active) {
    G.downed = true; G.firing = false;
    showMessage('你倒下了！等待隊友靠近按 E 扶你起來。');
    mpSendState(true);
    updateHUD();
  } else {
    endGame(false, G.sanity <= 0 ? '理智耗盡，你成了黃色房間的一部分。'
      : '黃色房間依舊寂靜，彷彿什麼都沒發生過。');
  }
}
function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}
function endGame(won, desc, gradeOverride) {
  if (G.state === 'dead') return;
  G.state = 'dead';
  G.firing = false;
  G.elapsed = (performance.now() - G.startTime) / 1000;
  if (document.pointerLockElement) document.exitPointerLock();
  $('hud').classList.add('hidden');
  $('touch-controls').classList.add('hidden');
  $('sanity-overlay').style.opacity = 0;
  if ($('entity-overlay')) $('entity-overlay').style.opacity = 0;
  FX.entityNear = 0; FX.sanityLow = 0;
  FX.uniforms.uFxEntityNear.value = 0; FX.uniforms.uFxSanityLow.value = 0;
  closeMap();
  $('end-title').textContent = won ? '你切出去了' : '你被留在 ' + levelCfg().name;
  $('end-title').style.color = won ? '#f7dc6f' : '';
  $('end-desc').textContent = playerName + '，' + (desc || '');
  $('death-time').textContent = fmtTime(G.elapsed);
  $('death-shards').textContent = G.totalShards;
  const dl = $('death-level'); if (dl) dl.textContent = levelCfg().name + (G.cycle ? ' · 第 ' + (G.cycle + 1) + ' 輪' : '');
  $('death-kills').textContent = G.kills;
  let grade = gradeOverride || '-';
  if (!gradeOverride) {
    const score = G.depth * 500 + G.totalShards * 100 + G.kills * 40 - G.elapsed * 0.4 + G.sanity;
    grade = score > 2200 ? 'S' : score > 1500 ? 'A' : score > 900 ? 'B' : 'C';
  }
  $('death-grade').textContent = grade;
  $('btn-restart').textContent = MP.active ? '回主畫面' : '重新開始';
  showScreen('screen-death');
  AudioSys.setHumLevel(0.008);
  if (won) AudioSys.win();
}
function tryFire() {
  const w = WEAPONS[G.current], st = G.weapons[G.current];
  if (G.fireCd > 0 || G.reloadTimer > 0) return;
  if (st.mag <= 0) { AudioSys.dryFire(); G.fireCd = 0.3; startReload(); return; }
  st.mag--;
  G.fireCd = w.interval;
  const kick = w.kick * (1 - 0.35 * (G.adsT || 0));           // 開鏡後座力略減
  G.recoil = Math.min(0.16, G.recoil + kick);              // 視角上抬（逐漸回復）
  G.gunKick = Math.min(0.22, G.gunKick + kick * 1.7);      // 槍身後退/上跳
  G.bloom = Math.min(0.05, G.bloom + kick * 0.35 * (1 - 0.5 * (G.adsT || 0)));         // 準心擴散
  G.pitch = clamp(G.pitch + kick * 0.35, -1.45, 1.45);    // 部分後座力留在視角
  G.yaw += rand(-1, 1) * kick * 0.16;                      // 水平抖動
  G.shake = Math.min(0.35, G.shake + kick * 0.7);
  muzzleFlash.material.opacity = 0.95;
  muzzleFlash.rotation.z = rand(0, Math.PI);
  muzzleFlash.scale.setScalar(rand(0.9, 1.5) * (G.current === 'sniper' || G.current === 'shotgun' ? 1.5 : 1));
  muzzleLight.intensity = 26;
  AudioSys.shoot(G.current);
  alertEnemies(playerPos.x, playerPos.z, 26);   // 槍聲引來實體
  if (MP.active && !MP.isHost) {
    const o = camera.getWorldPosition(new THREE.Vector3());
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    mpSendToHost({ t:'shoot', weapon:G.current, ads:G.adsT || 0, ox:o.x, oy:o.y, oz:o.z, dx:d.x, dy:d.y, dz:d.z });
    updateHUD();
    return;
  }
  const origin = camera.getWorldPosition(new THREE.Vector3());
  for (let i = 0; i < w.pellets; i++) {
    const sp = (w.spread + G.bloom) * (1 - (G.adsT || 0) * (1 - w.adsSpread));   // 開鏡散布變小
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
  enemy.state = 'chase'; enemy.alertT = 8;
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
    if (enemy.mesh.shadowDisc) enemy.mesh.shadowDisc.visible = false;
    G.kills++;
    G.score += enemy.score;
    AudioSys.kill();
    G.shake = Math.min(0.4, G.shake + 0.12);
    const kp = enemy.mesh.group.position.clone(); kp.y = 1.3;
    spawnParticles(kp, 0x111114, 42, 4.2, 0.8);      // 擊殺碎裂
    spawnParticles(kp, 0xf7dc6f, 18, 3.0, 0.6);
    const rk = RANK[enemy.rank || 'normal'];
    if (rk.shards > 0) {
      for (let i = 0; i < rk.shards; i++)
        dropPickup(enemy.mesh.group.position.x + rand(-0.8, 0.8),
          enemy.mesh.group.position.z + rand(-0.8, 0.8), 'shard');
      showMessage('擊退了' + rk.label + ' ' + ENEMY_TYPES[enemy.type].name +
        '！掉落 ' + rk.shards + ' 枚記憶碎片');
    } else {
      dropPickup(enemy.mesh.group.position.x, enemy.mesh.group.position.z);
      showMessage('擊退了' + ENEMY_TYPES[enemy.type].name);
    }
    if (MP.active && MP.isHost) mpBroadcast({ t:'enemyDead', id:enemy.id, kills:G.kills });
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
  if (G.hp >= G.maxHp && G.sanity >= 100) { showMessage('狀態很好，不需要喝'); return; }
  G.almond--;
  G.hp = Math.min(G.maxHp, G.hp + 25);
  G.sanity = Math.min(100, G.sanity + 45);
  AudioSys.drink();
  showMessage('杏仁的香氣讓你清醒了些（理智 +45）');
  if (G.hp >= 30) $('damage-flash').style.opacity = 0;
  updateHUD();
}

/* ---------------- HUD ---------------- */
function updateHUD() {
  $('hud-name').textContent = playerName;
  $('hud-shards').textContent = G.shards + ' / ' + G.shardsNeed;
  const cfg = levelCfg();
  $('hud-level').textContent = cfg.name + ' · ' + cfg.sub + (G.cycle ? ' · 第 ' + (G.cycle + 1) + ' 輪' : '');
  $('hud-objective').textContent = G.shards >= G.shardsNeed
    ? '碎片集滿——跟著箭頭引導前往出口房間，選一條通道！'
    : cfg.hasEntities ? '擊退精英/Boss 或完成事件取得碎片·全隊共享（M 開地圖）'
                      : '這一層沒有實體：完成事件取得碎片·全隊共享（M 開地圖）';
  const pct = clamp(G.hp / G.maxHp * 100, 0, 100);
  $('hp-bar').style.width = pct + '%';
  $('hp-bar').className = G.hp < 30 ? 'low' : '';
  $('hp-text').textContent = G.downed ? '倒地' : Math.ceil(Math.max(0, G.hp));
  const sp = clamp(G.sanity, 0, 100);
  $('sanity-bar').style.width = sp + '%';
  $('sanity-bar').className = G.sanity < 30 ? 'low' : '';
  $('sanity-text').textContent = '理智 ' + Math.ceil(sp);
  $('hud-almond-count').textContent = G.almond;
  const st = G.weapons[G.current];
  if (st) {
    $('hud-weapon').textContent = WEAPONS[G.current].name;
    $('hud-mag').textContent = st.mag;
    $('hud-mag').className = st.mag === 0 ? 'empty' : '';
    $('hud-reserve').textContent = st.reserve;
  }
  renderTeammates();
}
function renderTeammates() {
  const box = $('hud-teammates');
  if (!MP.active) { box.innerHTML = ''; return; }
  box.innerHTML = MP.players.filter(pl => pl.slot !== MP.mySlot).map(pl =>
    '<div class="teammate-chip' + (pl.downed ? ' downed' : '') + '">' + escapeHtml(displayName(pl)) +
    (pl.downed ? ' · 倒地！' : ' · 血量 ' + Math.ceil(Math.max(0, pl.hp || 0))) + '</div>').join('');
}
function showMemory() {
  const text = MEMORIES[G.memoryIdx % MEMORIES.length];
  G.memoryIdx++;
  const toast = $('memory-toast');
  toast.textContent = '記憶碎片（' + G.shards + '/' + G.shardsNeed + '）\n' + text;
  toast.style.whiteSpace = 'pre-line';
  toast.classList.remove('hidden');
  clearTimeout(showMemory._t);
  showMemory._t = setTimeout(() => toast.classList.add('hidden'), 4200);
}

/* ---------------- 主迴圈 ---------------- */
const clock = new THREE.Clock();
let frameAcc = 0, frameN = 0;
let menuT = 0;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  G.time += dt;
  // 閃爍燈：螢光燈嗡鳴式明暗＋偶發熄滅重啟（狀態機，非固定正弦）
  for (const f of flickerPanels) {
    if (G.time > f.next) {
      const r = Math.random();
      f.state = r < 0.12 ? 0.05 : r < 0.3 ? 0.45 + Math.random() * 0.3 : 1;
      f.next = G.time + (f.state < 0.2 ? 0.05 + Math.random() * 0.5
        : 0.4 + Math.random() * 2.4);
    }
    const hum = 0.94 + 0.06 * Math.sin(G.time * 47 + f.phase)
      + 0.03 * Math.sin(G.time * 113 + f.phase * 3);
    f.mesh.material.color.copy(f.base).multiplyScalar(f.state * hum);
  }
  // 自動降級：持續低幀率時降解析度（不改畫質設定本身）
  frameAcc += dt; frameN++;
  if (frameN >= 90) {
    const avg = frameAcc / frameN; frameAcc = 0; frameN = 0;
    if (avg > 0.026 && autoDprScale > 0.65) { autoDprScale *= 0.85; applyQuality(); }
    else if (avg < 0.014 && autoDprScale < 1) { autoDprScale = Math.min(1, autoDprScale * 1.12); applyQuality(); }
  }
  if (G.state === 'playing' || (G.state === 'paused' && MP.active)) updateGame(dt);
  else if (G.state !== 'paused' && G.state !== 'dead') updateMenuCamera(dt);
  FX.uniforms.uFxTime.value = G.time;
  if (FX.enabled) {
    // 積水漣漪微漂移（純 UV 位移，幾乎零開銷）
    puddleNormalTex.offset.x = (puddleNormalTex.offset.x + dt * 0.018) % 1;
    puddleNormalTex.offset.y = (puddleNormalTex.offset.y + dt * 0.011) % 1;
    updateDustMotes(dt, camera.position);
  }
  updateDetailLOD(camera.position);
  renderer.render(scene, camera);
}
function updateDustMotes(dt, center) {
  if (!dustPoints.visible) return;
  const arr = dustGeo.attributes.position.array;
  const half = DUST_BOX * 0.5;
  for (let i = 0; i < DUST_N; i++) {
    const s = dustSeed[i], idx = i * 3;
    arr[idx]     += (s.vx + Math.sin(G.time * 0.6 + s.ph) * 0.06) * dt;
    arr[idx + 1] += (s.vy + Math.cos(G.time * 0.45 + s.ph) * 0.04) * dt;
    arr[idx + 2] += (s.vz + Math.sin(G.time * 0.5 + s.ph * 1.3) * 0.06) * dt;
    // 以攝影機為中心循環包裹，讓塵埃無所不在但只維護 150 顆
    let dx = arr[idx] - center.x;
    if (dx > half) arr[idx] -= DUST_BOX; else if (dx < -half) arr[idx] += DUST_BOX;
    let dz = arr[idx + 2] - center.z;
    if (dz > half) arr[idx + 2] -= DUST_BOX; else if (dz < -half) arr[idx + 2] += DUST_BOX;
    if (arr[idx + 1] > DUST_H + 0.2) arr[idx + 1] = 0.25;
    else if (arr[idx + 1] < 0.2) arr[idx + 1] = DUST_H + 0.1;
  }
  dustGeo.attributes.position.needsUpdate = true;
}
function updateMenuCamera(dt) {
  menuT += dt * 0.055;
  const r = 13;
  camera.position.set(Math.cos(menuT) * r, 2.1 + Math.sin(menuT * 2.3) * 0.3,
    Math.sin(menuT) * r);
  camera.lookAt(Math.cos(menuT + 0.9) * r, 1.8, Math.sin(menuT + 0.9) * r);
  gunGroup.visible = false;
  FX.entityNear = 0; FX.sanityLow = 0;
  FX.uniforms.uFxEntityNear.value = 0; FX.uniforms.uFxSanityLow.value = 0;
  placePoolLights(camera.position, dt);
  if (Math.random() < dt * 0.5) flickerOverlay();
}
function flickerOverlay() {
  const o = $('flicker-overlay');
  o.style.opacity = rand(0.15, 0.5);
  setTimeout(() => { o.style.opacity = 0; }, rand(40, 130));
}
let poolLightT = 0;
const _tmpColA = new THREE.Color(), _tmpColB = new THREE.Color();
function placePoolLights(center, dt) {
  dt = Math.min(dt || 0.016, 0.05);
  const now = performance.now();
  const fx = FX.enabled;
  if (now - poolLightT >= 220) {
    poolLightT = now;
    const ranked = lightPanels
      .map((p, idx) => ({ p, idx, d:(p.x - center.x) ** 2 + (p.z - center.z) ** 2 }))
      .sort((a, b) => a.d - b.d);
    const chosen = ranked.slice(0, poolLights.length);
    if (!fx) {
      chosen.forEach(({ p }, i) => {
        poolLights[i].position.set(p.x, WALL_H - 0.35, p.z);
        poolLights[i].intensity = (19 + Math.sin(G.time * 47 + i * 9) * 0.8
          + Math.sin(G.time * 7.7 + i * 3.1) * 1.4) * (p.dim || 1);
      });
    } else {
      // 平滑分配槽位：維持已選燈管不跳動，避免邊走邊閃
      const keep = new Set(chosen.map(c => c.idx));
      const assigned = new Set();
      for (let i = 0; i < FX.poolSlots.length; i++) {
        const sl = FX.poolSlots[i];
        if (keep.has(sl.panelIdx)) assigned.add(sl.panelIdx);
        else sl.panelIdx = -1;
      }
      const need = chosen.filter(c => !assigned.has(c.idx));
      let ni = 0;
      for (let i = 0; i < FX.poolSlots.length && ni < need.length; i++) {
        const sl = FX.poolSlots[i];
        if (sl.panelIdx === -1) {
          const c = need[ni++];
          sl.panelIdx = c.idx;
          sl.targetX = c.p.x; sl.targetZ = c.p.z;
          sl.dim = c.p.dim || 1;
          if (sl.curI < 0.1) { sl.curX = c.p.x; sl.curZ = c.p.z; }
        }
      }
      // 更新霧中體積光暈池（最近 12 盞）
      const haloList = ranked.slice(0, HALO_POOL_N);
      for (let i = 0; i < HALO_POOL_N; i++) {
        const hs = haloSlots[i], item = haloList[i];
        if (!item) { hs.disc.visible = hs.cone.visible = false; continue; }
        hs.x = item.p.x; hs.z = item.p.z; hs.dim = item.p.dim || 1;
        hs.flickerRef = item.p.flickerRef || null;
        hs.disc.position.set(hs.x, WALL_H - 0.11, hs.z);
        hs.cone.position.set(hs.x, WALL_H - 1.56, hs.z);
        hs.disc.visible = hs.cone.visible = fx;
      }
    }
  }
  if (!fx) return;
  const cfg = levelCfg();
  const baseColHex = cfg.panel;
  const near = FX.entityNear || 0;
  let totalBright = 0;
  for (let i = 0; i < FX.poolSlots.length; i++) {
    const sl = FX.poolSlots[i];
    const lp = sl.panelIdx >= 0 ? lightPanels[sl.panelIdx] : null;
    const flick = lp && lp.flickerRef ? lp.flickerRef.state : 1;
    const hum = 0.96 + 0.04 * Math.sin(G.time * 47 + i * 9) + 0.03 * Math.sin(G.time * 7.7 + i * 3.1);
    const eDip = 1 - near * 0.34 * (0.7 + 0.3 * Math.sin(G.time * 15 + i));
    sl.targetI = lp ? 34 * (lp.dim || 1) * flick * hum * eDip : 0;
    const kPos = Math.min(1, dt * 10), kI = Math.min(1, dt * 9);
    // 僅在接近目標且熄暗時快速重定位，減少移動跳光感
    sl.curX += (sl.targetX - sl.curX) * (sl.curI < 4 ? 0.5 : kPos);
    sl.curZ += (sl.targetZ - sl.curZ) * (sl.curI < 4 ? 0.5 : kPos);
    sl.curI += (sl.targetI - sl.curI) * (flick < 0.25 ? 0.65 : kI);
    poolLights[i].position.set(sl.curX, WALL_H - 0.38, sl.curZ);
    poolLights[i].intensity = sl.curI;
    // 實體接近時燈光略微偏冷病態橄欖色
    _tmpColA.setHex(baseColHex);
    _tmpColB.setHex(0x9fb892);
    poolLights[i].color.copy(_tmpColA).lerp(_tmpColB, near * 0.48);
    totalBright += sl.curI / 34;
  }
  // 體積光暈透明度和閃爍同步
  for (let i = 0; i < HALO_POOL_N; i++) {
    const hs = haloSlots[i];
    if (!hs.disc.visible) continue;
    const fl = hs.flickerRef ? hs.flickerRef.state : 1;
    const dist = Math.hypot(hs.x - center.x, hs.z - center.z);
    const fade = clamp(1 - (dist - 12) / 26, 0, 1);
    const eDip = 1 - near * 0.3;
    const targetA = hs.dim * fl * fade * eDip;
    hs.alpha += (targetA - hs.alpha) * Math.min(1, dt * 10);
    hs.disc.material.opacity = 0.22 * hs.alpha;
    hs.cone.material.opacity = 0.036 * hs.alpha;
  }
  // 非對稱微幅人眼適應（暗區微提亮、亮光區快速收縮）
  const lumEst = clamp(totalBright / 6, 0, 1);
  const expTarget = clamp(FX.exposureBase + (0.48 - lumEst) * 0.22 - (muzzleLight ? muzzleLight.intensity * 0.004 : 0), 1.06, 1.30);
  const adaptRate = expTarget < FX.exposureCur ? 5.0 : 1.6;
  FX.exposureCur += (expTarget - FX.exposureCur) * Math.min(1, dt * adaptRate);
  renderer.toneMappingExposure = FX.exposureCur;
}
function alertEnemies(x, z, radius) {
  if (!isHostOrSingle()) return;
  for (const e of G.enemies) {
    if (e.dead) continue;
    const pos = e.mesh.group.position;
    if (Math.hypot(pos.x - x, pos.z - z) < radius) { e.state = 'chase'; e.alertT = 8; }
  }
}
function allPlayerPositions() {
  // 房主/單人模擬用：自己 + 遠端玩家
  const list = [{ slot:MP.mySlot || 1, x:playerPos.x, z:playerPos.z, downed:G.downed, local:true }];
  if (MP.active && MP.isHost)
    for (const pl of MP.players)
      if (pl.slot !== MP.mySlot && pl.x !== undefined)
        list.push({ slot:pl.slot, x:pl.x, z:pl.z, downed:pl.downed, local:false });
  return list;
}

/* 集滿引導：箭頭指向出口房間＋光柱亮起＋嗡鳴變強（不標地圖） */
function updateGuide(dt) {
  const arrow = $('guide-arrow');
  const full = G.shards >= G.shardsNeed && G.exitPos && G.state === 'playing';
  const k = Math.min(1, dt * 3);
  const pulse = 0.82 + 0.18 * Math.sin(G.time * 2.8);
  if (G.exitBeacon)
    G.exitBeacon.material.opacity += ((full ? 0.36 * pulse : 0) -
      G.exitBeacon.material.opacity) * k;
  if (G.exitFloorGlow)
    G.exitFloorGlow.material.opacity += ((full ? 0.42 * pulse : 0) -
      G.exitFloorGlow.material.opacity) * k;
  if (G.exitLight) {
    const tI = full ? 46 * pulse : (FX.enabled ? 18 : 14);
    G.exitLight.intensity += (tI - G.exitLight.intensity) * k;
  }
  FX.exitActive += ((full && FX.enabled ? 1 : 0) - FX.exitActive) * k;
  FX.uniforms.uFxExitActive.value = FX.exitActive;
  if (!arrow) return;
  if (!full || G.downed) { arrow.classList.add('hidden'); return; }
  const dx = G.exitPos.x - playerPos.x, dz = G.exitPos.z - playerPos.z;
  const dist = Math.hypot(dx, dz);
  const bearing = Math.atan2(-dx, -dz);           // 目標方位（與 yaw 同系）
  let rel = bearing - G.yaw;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  arrow.classList.remove('hidden');
  arrow.style.transform = 'translateX(-50%) rotate(' + (-rel) + 'rad)';
  arrow.textContent = '▲ 出口房間 ' + Math.round(dist) + 'm';
  G.guideT -= dt;
  if (G.guideT <= 0) { G.guideT = 4; AudioSys.tone(196, 0.5, 0.06, 'sine', 220); }
}
/* 開鏡（ADS）：右鍵/手機按鈕按住，FOV 平滑縮小、散布與後座力降低、移速略降 */
function adsWeapon() { return WEAPONS[G.current] || WEAPONS.rifle; }
function updateAdsFov() {
  const t = G.adsT || 0, e = t * t * (3 - 2 * t);   // smoothstep
  const target = settings.fov + (adsWeapon().adsFov - settings.fov) * e;
  if (Math.abs(camera.fov - target) > 0.01) {
    camera.fov = target; camera.updateProjectionMatrix();
  }
}
function setAds(on) {
  G.ads = !!on && G.state === 'playing' && !G.mapOpen && !G.downed;
}
function updateAds(dt) {
  if (G.state !== 'playing' || G.mapOpen || G.downed) G.ads = false;
  const rate = G.ads ? dt / 0.16 : -dt / 0.13;
  G.adsT = clamp((G.adsT || 0) + rate, 0, 1);
  updateAdsFov();
  const ch = $('crosshair'), ov = $('ads-overlay');
  if (ch) ch.className = G.adsT > 0.5 ? (G.current === 'sniper' ? 'ads-sniper' : 'ads') : '';
  if (ov) {
    ov.className = G.current === 'sniper' && G.adsT > 0.05 ? 'sniper' : '';
    ov.style.opacity = G.current === 'sniper' ? G.adsT : 0;
  }
}
function updateGame(dt) {
  gunGroup.visible = !G.downed;
  G.elapsed = (performance.now() - G.startTime) / 1000;
  // 移動（倒地不能動）
  const sprint = G.keys['ShiftLeft'] || G.keys['ShiftRight'] || G.sprintTouch;
  const speed = (G.downed ? 0 : sprint && !G.ads ? 6.4 : 4.3) * (IS_TOUCH && (G.joyX || G.joyY) ? 1.18 : 1) * (1 - 0.35 * (G.adsT || 0));   // 開鏡移速略降、不能衝刺
  const joyCurve = v => Math.sign(v) * Math.pow(Math.abs(v), 0.72);  // 搖桿手感：小推也有速度
  let mx = (G.keys['KeyD'] ? 1 : 0) - (G.keys['KeyA'] ? 1 : 0) + joyCurve(G.joyX);
  let mz = (G.keys['KeyS'] ? 1 : 0) - (G.keys['KeyW'] ? 1 : 0) + joyCurve(G.joyY);
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const sin = Math.sin(G.yaw), cos = Math.cos(G.yaw);
  playerPos.x += (mx * cos + mz * sin) * speed * dt;
  playerPos.z += (-mx * sin + mz * cos) * speed * dt;
  collide(playerPos, 0.42);
  revealAround(playerPos.x, playerPos.z);   // 地圖迷霧：只記自己走過的地方
  if (G.mapOpen) drawMap();
  updateAds(dt);
  updateGuide(dt);
  // 非歐幾里得通道：走進開口，從地圖另一側對應位置出來（保持朝向）
  // 非歐通道接近效果：暗角收縮＋色偏 overlay、嗡鳴變調、偶發燈光閃爍
  {
    let near = 0;
    if (G.portals) for (const pt of G.portals) {
      const d = Math.hypot(pt.x - playerPos.x, pt.z - playerPos.z);
      if (d < 7) near = Math.max(near, 1 - d / 7);
    }
    G.portalNear = near;
    G.portalFx = Math.max(0, (G.portalFx || 0) - dt * 1.9);
    const ov = $('portal-overlay');
    if (ov) {
      const k = Math.max(near * 0.55, G.portalFx);
      ov.style.opacity = k;
      ov.style.transform = 'scale(' + (1.12 - k * 0.12) + ')';
    }
    AudioSys.setHumDetune(Math.max(near, G.portalFx));
    if (near > 0.55 && Math.random() < dt * 2.2) flickerOverlay();
  }
  G.portalCd -= dt;
  if (G.portalCd <= 0 && G.portals) {
    for (const pt of G.portals) {
      if (Math.hypot(pt.x - playerPos.x, pt.z - playerPos.z) < 1.5) {
        const other = G.portals.find(o => o.portalPair === pt.portalPair && o !== pt);
        if (other) {
          playerPos.x = other.x + other.inX * 2.4;
          playerPos.z = other.z + other.inZ * 2.4;
          collide(playerPos, 0.42);
          G.portalCd = 2.5;
          G.portalFx = 1;   // 穿越瞬間：暗角收縮＋白閃 overlay（朝向不變）
          revealAround(playerPos.x, playerPos.z);
          AudioSys.portal();
          showMessage('空間摺疊了……你從另一側走了出來。');
          if (MP.active) mpSendState(true);
        }
        break;
      }
    }
  }
  if (!G.onGround) {
    G.velY -= 22 * dt;
    playerPos.y += G.velY * dt;
    if (playerPos.y <= 1.62) {
      playerPos.y = 1.62; G.velY = 0; G.onGround = true;
      G.shake = Math.min(0.3, G.shake + 0.05);
    }
  }
  const moving = len > 0.1 && !G.downed;
  if (moving && G.onGround) G.bobT += dt * (sprint ? 11 : 8);
  G.shake = Math.max(0, G.shake - dt * 1.6);
  G.recoil *= Math.max(0, 1 - dt * 7);
  G.gunKick *= Math.max(0, 1 - dt * 9);
  G.bloom = Math.max(0, G.bloom - dt * 0.06);
  $('crosshair').style.setProperty('--spread', (G.bloom * 900).toFixed(1) + 'px');
  // 理智：緩慢下降，異常區/實體靠近更快
  let nearestEnemyDist = 1e9;
  for (const e of G.enemies) if (!e.dead)
    nearestEnemyDist = Math.min(nearestEnemyDist, Math.hypot(e.mesh.group.position.x - playerPos.x,
      e.mesh.group.position.z - playerPos.z));
  const entityTarget = nearestEnemyDist < 14 ? clamp(1 - (nearestEnemyDist - 2.2) / 11.8, 0, 1) : 0;
  FX.entityNear += (entityTarget - FX.entityNear) * Math.min(1, dt * 4.5);
  FX.uniforms.uFxEntityNear.value = FX.enabled ? FX.entityNear : 0;
  if (!G.downed && G.state === 'playing') {
    let drain = 0.16 * (1 + G.cycle * 0.25);
    for (const it of G.items) {
      if (it.kind === 'anomaly' && Math.hypot(it.x - playerPos.x, it.z - playerPos.z) < 6) drain += 2.2;
      if (it.kind === 'window' && !it.used && Math.hypot(it.x - playerPos.x, it.z - playerPos.z) < 3.5) drain += 0.8;
    }
    if (nearestEnemyDist < 8) drain += (8 - nearestEnemyDist) * 0.38;
    G.sanity = Math.max(0, G.sanity - drain * dt);
    if (G.sanity < 35) {
      G.halluCd -= dt;
      if (G.halluCd <= 0) {
        G.halluCd = rand(4, 9);
        AudioSys.whisper();
        if (Math.random() < 0.5) flickerOverlay();
        if (G.sanity < 18 && isHostOrSingle() && levelCfg().hasEntities && Math.random() < 0.4) {
          const a = rand(0, Math.PI * 2);
          spawnEnemyAt(playerPos.x + Math.cos(a) * 16, playerPos.z + Math.sin(a) * 16, 'smiler');
          showMessage('黑暗裡有什麼在看著你……');
        }
      }
    }
    if (G.sanity <= 0) onPlayerDown();
    if ((G.time * 2 | 0) !== ((G.time - dt) * 2 | 0)) updateHUD();
  }
  const sanityLowTarget = G.sanity < 45 ? (45 - G.sanity) / 45 : 0;
  FX.sanityLow += (sanityLowTarget - FX.sanityLow) * Math.min(1, dt * 3);
  FX.uniforms.uFxSanityLow.value = FX.enabled ? FX.sanityLow : 0;
  const sanityRoll = G.sanity < 40 ? Math.sin(G.time * 1.7) * 0.035 * (40 - G.sanity) / 40 : 0;
  const sanOv = $('sanity-overlay');
  if (sanOv) {
    const sPulse = FX.enabled ? 0.88 + 0.12 * Math.sin(G.time * 2.1) : 1;
    sanOv.style.opacity = sanityLowTarget * 0.9 * sPulse;
    sanOv.style.transform = FX.enabled ? 'scale(' + (1.08 - sanityLowTarget * 0.08).toFixed(3) + ')' : '';
  }
  if (FX.enabled) {
    const entOv = $('entity-overlay');
    if (entOv) {
      const ePulse = 0.72 + 0.28 * Math.sin(G.time * (5.2 + FX.entityNear * 5));
      entOv.style.opacity = (FX.entityNear * 0.72 * ePulse).toFixed(3);
      entOv.style.transform = 'scale(' + (1.09 - FX.entityNear * 0.09).toFixed(3) + ')';
    }
    // 霧密度與暗角隨實體接近略微收緊
    const cfgFog = levelCfg();
    scene.fog.density = cfgFog.fogD * 1.22 * (1 + FX.entityNear * 0.22 + FX.sanityLow * 0.16);
    const vig = document.documentElement.style;
    const tighten = Math.max(FX.entityNear * 12, FX.sanityLow * 10);
    vig.setProperty('--vig-inner', (44 - tighten).toFixed(1) + '%');
    vig.setProperty('--vig-outer', Math.min(0.92, 0.76 + FX.entityNear * 0.12 + FX.sanityLow * 0.08).toFixed(2));
  }
  const eyeY = G.downed ? 0.55 : playerPos.y;
  camera.position.set(
    playerPos.x + rand(-1, 1) * G.shake * 0.05,
    eyeY + (moving && G.onGround ? Math.sin(G.bobT) * 0.035 : 0)
      + rand(-1, 1) * G.shake * 0.05,
    playerPos.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(G.pitch + G.recoil, G.yaw, sanityRoll);
  {
    const at = G.adsT || 0, ae = at * at * (3 - 2 * at);
    const adsY = G.current === 'sniper' ? -0.11 : G.current === 'shotgun' ? -0.07 : -0.085;
    gunGroup.position.x = 0.26 * (1 - ae);
    gunGroup.position.z = (-0.55 + 0.1 * ae) + G.gunKick * 0.55;
    gunGroup.position.y = (-0.24 + (adsY + 0.24) * ae) +
      (moving && G.onGround ? Math.sin(G.bobT) * 0.012 * (1 - ae) : 0)
      + G.gunKick * 0.16 - (G.reloadTimer > 0 ? 0.09 : 0);
  }
  gunGroup.rotation.x = G.gunKick * 1.5 + (G.reloadTimer > 0 ? 0.5 : 0);
  if (muzzleFlash) muzzleFlash.material.opacity =
    Math.max(0, muzzleFlash.material.opacity - dt * 14);
  if (muzzleLight) muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 260);
  placePoolLights(playerPos, dt);

  G.fireCd -= dt;
  if (G.firing && !G.downed && (WEAPONS[G.current].auto || !G.firedOnce)) {
    tryFire(); G.firedOnce = true;
  }
  if (G.reloadTimer > 0) {
    G.reloadTimer -= dt;
    if (G.reloadTimer <= 0) finishReload();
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
  if (isHostOrSingle()) {
    updateEnemies(dt);
    // 普通實體在遠處重生保持壓力；精英/boss 不重生（碎片來源有限但足夠）
    G.enemyRespawnT -= dt;
    const alive = G.enemies.filter(e => !e.dead && (e.rank || 'normal') === 'normal').length;
    const cfgNow = levelCfg();
    const target = cfgNow.hasEntities
      ? cfgNow.normal + (MP.active ? Math.max(0, MP.players.length - 1) : 0) : 0;
    if (alive < target && G.enemyRespawnT <= 0) {
      G.enemyRespawnT = 14;
      const a = rand(0, Math.PI * 2), d = rand(30, 44);
      spawnEnemyAt(clamp(playerPos.x + Math.cos(a) * d, -GRID * CELL / 2 + 3, GRID * CELL / 2 - 3),
        clamp(playerPos.z + Math.sin(a) * d, -GRID * CELL / 2 + 3, GRID * CELL / 2 - 3),
        cfgNow.types[(Math.random() * cfgNow.types.length) | 0], 'normal');
    }
    if (MP.active && MP.isHost) {
      mpSnapshotT -= dt;
      if (mpSnapshotT <= 0) { mpSnapshotT = 0.1; mpSendSnapshot(); }
      // 全員倒下判定
      const all = allPlayerPositions();
      if (all.length && all.every(pl => pl.downed)) {
        mpBroadcast({ t:'lose', desc:'全員倒下，黃色房間把你們留了下來。' });
        endGame(false, '全員倒下，黃色房間把你們留了下來。');
      }
    }
  } else {
    updateGuestEnemies(dt);
  }
  if (MP.active) {
    mpStateT -= dt;
    if (mpStateT <= 0) { mpStateT = 0.1; mpSendState(); }
    updateRemotePlayers(dt);
  }
  updateItems(dt);
  updateInteractPrompt();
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
function updateEnemyLimbAnim(e) {
  const a = e.mesh.anim;
  if (!a) return;
  const sw = Math.sin(e.walkT);
  if (a.leftArm) a.leftArm.rotation.x = sw * 0.22;
  if (a.rightArm) a.rightArm.rotation.x = -sw * 0.22;
  if (a.head) a.head.rotation.z = Math.sin(e.walkT * 0.5) * 0.06;
  if (a.legs && a.legs.length === 2) {
    a.legs[0].rotation.x = -sw * 0.28;
    a.legs[1].rotation.x = sw * 0.28;
  } else if (a.legs && a.legs.length === 4) {
    a.legs[0].rotation.x = sw * 0.34;
    a.legs[1].rotation.x = -sw * 0.34;
    a.legs[2].rotation.x = -sw * 0.34;
    a.legs[3].rotation.x = sw * 0.34;
  }
}
function updateEnemies(dt) {
  const players = allPlayerPositions().filter(pl => !pl.downed);
  let nearestLocal = 1e9;
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    const pos = e.mesh.group.position;
    if (e.dead) {
      if (e.mesh.shadowDisc) e.mesh.shadowDisc.visible = false;
      pos.y -= dt * 0.9;
      e.mesh.group.rotation.x -= dt * 1.8;
      if (pos.y < -2.4) { scene.remove(e.mesh.group); G.enemies.splice(i, 1); }
      continue;
    }
    // 找最近的活著玩家
    let target = null, targetDist = 1e9;
    for (const pl of players) {
      const d = Math.hypot(pl.x - pos.x, pl.z - pos.z);
      if (d < targetDist) { targetDist = d; target = pl; }
    }
    nearestLocal = Math.min(nearestLocal,
      Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z));
    if (target && targetDist < 13) { e.state = 'chase'; e.alertT = Math.max(e.alertT, 4); }
    e.alertT -= dt;
    if (e.alertT <= 0 && targetDist > 16) e.state = 'patrol';
    let moveX = 0, moveZ = 0, spd = e.speed;
    if (e.state === 'chase' && target) {
      const dx = target.x - pos.x, dz = target.z - pos.z;
      e.mesh.group.rotation.y = Math.atan2(dx, dz);
      const base = ENEMY_TYPES[e.type];
      const stopDist = base.ranged ? 7.5 : base.range * 0.85;
      if (e.type === 'smiler' && target.local && loadout.gear === 'flashlight' && targetDist < 12) spd *= 0.55;
      if (targetDist > stopDist) { moveX = dx / targetDist; moveZ = dz / targetDist; }
      e.atkCd -= dt;
      if (base.ranged) {
        if (targetDist < base.range && e.atkCd <= 0) {
          e.atkCd = base.atkCd;
          const from = pos.clone(); from.y = 2.0;
          const dir = new THREE.Vector3(target.x - from.x, 0.1, target.z - from.z).normalize();
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10),
            new THREE.MeshBasicMaterial({ color:0xbb88ff }));
          orb.position.copy(from);
          scene.add(orb);
          G.projectiles.push({ mesh:orb, vel:dir.multiplyScalar(9), damage:e.damage, life:4 });
          if (MP.active && MP.isHost)
            mpBroadcast({ t:'orb', x:from.x, y:from.y, z:from.z,
              vx:dir.x * 9, vy:dir.y * 9, vz:dir.z * 9, damage:e.damage });
          AudioSys.enemyShoot();
        }
      } else if (targetDist < base.range && e.atkCd <= 0) {
        e.atkCd = base.atkCd;
        if (target.local) damagePlayer(e.damage, 4);
        else mpSendToSlot(target.slot, { t:'damage', amount:e.damage, sanity:4 });
      }
    } else {
      // 巡邏：走向隨機目標點
      e.retargetT -= dt;
      const dx = e.tx - pos.x, dz = e.tz - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.5 || e.retargetT <= 0) {
        e.retargetT = rand(6, 14);
        const [ecx, ecy] = cellOf(pos.x, pos.z);
        const cx = clamp(ecx + ((rand(-8, 9)) | 0), 0, GRID - 1);
        const cy = clamp(ecy + ((rand(-8, 9)) | 0), 0, GRID - 1);
        [e.tx, e.tz] = blockedCells.has(cx + ',' + cy) ? [pos.x, pos.z] : cellCenter(cx, cy);
      } else {
        moveX = dx / d; moveZ = dz / d; spd = e.speed * 0.38;
        e.mesh.group.rotation.y = Math.atan2(dx, dz);
      }
    }
    if (moveX || moveZ) {
      pos.x += moveX * spd * dt;
      pos.z += moveZ * spd * dt;
      for (const o of G.enemies) {
        if (o === e || o.dead) continue;
        const ox = pos.x - o.mesh.group.position.x, oz = pos.z - o.mesh.group.position.z;
        const od = Math.hypot(ox, oz);
        if (od > 0.01 && od < 1.1) { pos.x += ox / od * dt * 1.4; pos.z += oz / od * dt * 1.4; }
      }
      collide(pos, e.radius);
    }
    e.walkT += dt * spd * 2.2;
    e.mesh.group.position.y = Math.abs(Math.sin(e.walkT)) * 0.07;
    e.mesh.group.rotation.z = Math.sin(e.walkT) * 0.045;
    updateEnemyLimbAnim(e);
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
      const rk = RANK[e.rank || 'normal'];
      e.mesh.parts.forEach(part => {
        if (part.material.emissive) {
          part.material.emissive.setHex(rk.glow);
          part.material.emissiveIntensity = rk.glowI;
        }
      });
      e.mesh.group.scale.setScalar(rk.scale);
    }
  }
  if (nearestLocal < 7) {
    if (Math.random() < dt * (8 - nearestLocal)) flickerOverlay();
    AudioSys.setHumLevel(0.02 + (7 - nearestLocal) * 0.006);
    if (nearestLocal < 5 && G.warnCd <= 0) { AudioSys.warn(); G.warnCd = 3.5; }
  } else AudioSys.setHumLevel(0.02);
}
function updateGuestEnemies(dt) {
  // 客人端：插值房主同步的位置
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    const pos = e.mesh.group.position;
    if (e.dead) {
      if (e.mesh.shadowDisc) e.mesh.shadowDisc.visible = false;
      pos.y -= dt * 0.9;
      e.mesh.group.rotation.x -= dt * 1.8;
      if (pos.y < -2.4) { scene.remove(e.mesh.group); G.enemies.splice(i, 1); }
      continue;
    }
    if (e.netX !== undefined) {
      const k = Math.min(1, dt * 10);
      pos.x += (e.netX - pos.x) * k;
      pos.z += (e.netZ - pos.z) * k;
      e.mesh.group.rotation.y = e.netYaw || 0;
    }
    e.walkT += dt * 4;
    e.mesh.group.position.y = Math.abs(Math.sin(e.walkT)) * 0.07;
    updateEnemyLimbAnim(e);
    if (e.flash > 0) {
      e.flash -= dt;
      const k = Math.max(0, e.flash / 0.12);
      e.mesh.parts.forEach(part => {
        if (part.material.emissive) {
          part.material.emissive.setRGB(k, k, k * 0.9);
          part.material.emissiveIntensity = 0.85;
        }
      });
    } else {
      const rk = RANK[e.rank || 'normal'];
      e.mesh.parts.forEach(part => {
        if (part.material.emissive) {
          part.material.emissive.setHex(rk.glow);
          part.material.emissiveIntensity = rk.glowI;
        }
      });
    }
  }
}
function updateItems(dt) {
  for (const it of G.items) {
    if (it.taken || !it.mesh) continue;
    it.t += dt;
    if (it.kind === 'shard') {
      it.mesh.rotation.y += dt * 2.4;
      it.mesh.position.y = Math.sin(it.t * 2.4) * 0.12;
    } else if (it.kind === 'almond' || it.kind === 'ammo') {
      it.mesh.rotation.y += dt * 1.6;
    } else if (it.kind === 'anomaly') {
      const n = Math.sin(G.time * 23 + it.id * 7) * Math.sin(G.time * 5.1 + it.id);
      const on = n > -0.2;
      if (it.light) it.light.intensity = on ? 14 : 1.5;
      if (it.panel) it.panel.material.color.setHex(on ? 0xffd0d0 : 0x553333);
      const d = Math.hypot(it.x - playerPos.x, it.z - playerPos.z);
      if (d < 6 && Math.random() < dt * 0.7) AudioSys.anomaly();
    }
  }
}
/* 互動（E / 手機按鈕） */
function nearestInteractable() {
  let best = null, bestD = 2.6;
  for (const it of G.items) {
    if (it.taken || it.kind === 'anomaly' || it.kind === 'graffiti') continue;
    const d = Math.hypot(it.x - playerPos.x, it.z - playerPos.z);
    if (d < bestD) { bestD = d; best = it; }
  }
  // 倒地隊友
  if (MP.active) {
    for (const pl of MP.players) {
      if (pl.slot === MP.mySlot || !pl.downed || pl.x === undefined) continue;
      const d = Math.hypot(pl.x - playerPos.x, pl.z - playerPos.z);
      if (d < 2.6 && d <= bestD + 0.5)
        return { kind:'revive', slot:pl.slot, label:'扶起 ' + displayName(pl) };
    }
  }
  return best;
}
function updateInteractPrompt() {
  const prompt = $('interact-prompt');
  const touchBtn = $('btn-touch-interact');
  if (G.state !== 'playing' || G.downed) {
    prompt.classList.add('hidden'); touchBtn.classList.add('hidden');
    G.interactTarget = null; return;
  }
  const it = nearestInteractable();
  G.interactTarget = it;
  if (!it) { prompt.classList.add('hidden'); touchBtn.classList.add('hidden'); return; }
  let label = it.label;
  if (it.kind === 'channel')
    label = G.shards >= G.shardsNeed ? '走進這條通道（憑特徵選下一層）'
      : '通道（需要集滿 ' + G.shardsNeed + ' 枚碎片，目前 ' + G.shards + '）';
  else if (it.kind === 'shortcut')
    label = it.label + '（隱藏入口，不用集滿碎片）';
  prompt.textContent = (IS_TOUCH ? '點「互動」：' : '按 E：') + label;
  prompt.classList.remove('hidden');
  if (IS_TOUCH) touchBtn.classList.remove('hidden');
}
function tryInteract() {
  if (G.state !== 'playing' || G.downed) return;
  const it = G.interactTarget || nearestInteractable();
  if (!it) return;
  if (it.kind === 'revive') {
    if (MP.isHost) hostRevive(it.slot);
    else mpSendToHost({ t:'reviveReq', slot:it.slot });
    return;
  }
  if (MP.active && !MP.isHost) {
    mpSendToHost({ t:'interactReq', id:it.id });
    return;
  }
  hostInteract(it, MP.mySlot || 1);
}
function hostInteract(it, bySlot) {
  if (!it || it.taken) return;
  const byLocal = !MP.active || bySlot === MP.mySlot;
  const give = msg => { if (byLocal) showMessage(msg); };
  if (it.kind === 'channel' || it.kind === 'shortcut') {
    if (it.kind === 'channel' && G.shards < G.shardsNeed) {
      const msg = '通道紋絲不動。還需要 ' + (G.shardsNeed - G.shards) + ' 枚記憶碎片（全隊共享）。';
      if (byLocal) showMessage(msg); else mpSendToSlot(bySlot, { t:'msg', text:msg });
      AudioSys.door();
      return;
    }
    // 多人：全隊到齊才傳送，避免丟下隊友
    if (MP.active && MP.isHost) {
      const alive = allPlayerPositions().filter(pl => !pl.downed);
      const far = alive.filter(pl => Math.hypot(pl.x - it.x, pl.z - it.z) > 22);
      if (far.length) {
        const msg = '等隊友到齊再一起走（還有 ' + far.length + ' 人不在附近）。';
        if (byLocal) showMessage(msg); else mpSendToSlot(bySlot, { t:'msg', text:msg });
        return;
      }
    }
    AudioSys.door(); AudioSys.portal(); G.portalFx = 1;   // 通道/捷徑共用穿越過場
    if (it.target === 'void') {
      showMessage('你墜入了虛空……');
      travelTo('0', { voidFall:true });
    } else {
      travelTo(it.target, {});
    }
    return;
  }
  // 事件碎片：標記的事件完成時給一枚碎片（無實體層的主要來源）
  const grantEventShard = () => {
    if (!it.shardEvent || it.shardGiven) return;
    it.shardGiven = true;
    G.shards++; G.totalShards++;
    AudioSys.shard();
    if (byLocal) showMemory();
    else mpSendToSlot(bySlot, { t:'shardGot', shards:G.shards });
    if (MP.active && MP.isHost)
      mpBroadcast({ t:'msg', text:'事件完成，獲得一枚記憶碎片（' + G.shards + '/' + G.shardsNeed + '）' });
    if (G.shards === G.shardsNeed) showMessage('碎片集滿了——跟著引導箭頭前往出口房間！');
  };
  if (it.kind === 'fakedoor') {
    if (it.used) { give('門後只有牆。'); return; }
    it.used = true;
    grantEventShard();
    AudioSys.door();
    if (byLocal) { G.sanity = Math.max(0, G.sanity - 12); showMessage('門後只有牆。理智 -12'); }
    else mpSendToSlot(bySlot, { t:'sanityHit', amount:12, text:'門後只有牆。理智 -12' });
    if (MP.active && MP.isHost) mpBroadcast({ t:'itemUsed', id:it.id });
    alertEnemies(it.x, it.z, 20);
    updateHUD();
    return;
  }
  if (it.kind === 'window') {
    if (it.used) { give('窗外什麼都沒有。只有光。'); return; }
    it.used = true;
    grantEventShard();
    AudioSys.anomaly();
    if (Math.random() < 0.5) {
      if (byLocal) { G.sanity = Math.min(100, G.sanity + 15); showMessage('窗外的光讓你想起清晨。理智 +15'); }
      else mpSendToSlot(bySlot, { t:'sanityHit', amount:-15, text:'窗外的光讓你想起清晨。理智 +15' });
    } else {
      if (byLocal) { G.sanity = Math.max(0, G.sanity - 15); showMessage('窗外有東西看回來。理智 -15'); }
      else mpSendToSlot(bySlot, { t:'sanityHit', amount:15, text:'窗外有東西看回來。理智 -15' });
      alertEnemies(it.x, it.z, 22);
    }
    if (MP.active && MP.isHost) mpBroadcast({ t:'itemUsed', id:it.id });
    updateHUD();
    return;
  }
  if (it.kind === 'cabinet') {
    if (it.used) { give('櫃子已經空了。'); return; }
    it.used = true;
    grantEventShard();
    AudioSys.door();
    const r = Math.random();
    if (r < 0.45) {
      if (byLocal) { G.almond++; give('櫃子裡有一瓶杏仁水！'); }
      else mpSendToSlot(bySlot, { t:'give', kind:'almond', text:'櫃子裡有一瓶杏仁水！' });
    } else if (r < 0.85) {
      if (byLocal) { giveAmmo(); give('櫃子裡有彈藥補給！'); }
      else mpSendToSlot(bySlot, { t:'give', kind:'ammo', text:'櫃子裡有彈藥補給！' });
    } else {
      if (byLocal) { G.sanity = Math.max(0, G.sanity - 10); give('櫃子裡只有一面鏡子。理智 -10'); }
      else mpSendToSlot(bySlot, { t:'sanityHit', amount:10, text:'櫃子裡只有一面鏡子。理智 -10' });
    }
    if (MP.active && MP.isHost) mpBroadcast({ t:'itemUsed', id:it.id });
    updateHUD();
    return;
  }
  // 拾取類：shard / almond / ammo
  it.taken = true;
  if (it.mesh) it.mesh.visible = false;
  if (it.kind === 'shard') {
    G.shards++; G.totalShards++;
    AudioSys.shard();
    if (byLocal) showMemory();
    else mpSendToSlot(bySlot, { t:'shardGot', shards:G.shards });
    if (MP.active && MP.isHost)
      mpBroadcast({ t:'itemTaken', id:it.id, shards:G.shards });
    if (G.shards === G.shardsNeed) showMessage('碎片集滿了——跟著引導箭頭前往出口房間！');
  } else if (it.kind === 'almond') {
    if (byLocal) { G.almond++; give('撿到杏仁水（共 ' + G.almond + ' 瓶，按 Q 飲用）'); }
    else mpSendToSlot(bySlot, { t:'give', kind:'almond', text:'撿到杏仁水（按 Q 飲用）' });
    AudioSys.pickup();
    if (MP.active && MP.isHost) mpBroadcast({ t:'itemTaken', id:it.id });
  } else if (it.kind === 'ammo') {
    if (byLocal) { giveAmmo(); give('撿到彈藥補給'); }
    else mpSendToSlot(bySlot, { t:'give', kind:'ammo', text:'撿到彈藥補給' });
    AudioSys.pickup();
    if (MP.active && MP.isHost) mpBroadcast({ t:'itemTaken', id:it.id });
  }
  updateHUD();
}
function giveAmmo() {
  for (const k in G.weapons)
    G.weapons[k].reserve += Math.round(WEAPONS[k].mag * 1.5);
}
function hostRevive(slot) {
  if (slot === (MP.mySlot || 1)) {
    if (!G.downed) return;
    G.downed = false; G.hp = 50; G.sanity = Math.max(G.sanity, 40);
    showMessage('隊友把你扶起來了！');
    updateHUD();
  } else {
    const pl = MP.players.find(p => p.slot === slot);
    if (pl) { pl.downed = false; pl.hp = 50; }
    mpSendToSlot(slot, { t:'revived' });
    showMessage('你扶起了隊友');
  }
  if (MP.active && MP.isHost) mpBroadcast({ t:'revivedSlot', slot });
  AudioSys.pickup();
}
function updateProjectiles(dt) {
  const players = isHostOrSingle() ? allPlayerPositions() : null;
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const p = G.projectiles[i];
    p.life -= dt;
    p.mesh.position.add(p.vel.clone().multiplyScalar(dt));
    const pos = p.mesh.position;
    const hitWall = wallBoxes.some(b =>
        pos.x > b.minX && pos.x < b.maxX && pos.z > b.minZ && pos.z < b.maxZ) ||
      propBoxes.some(b =>
        pos.x > b.minX && pos.x < b.maxX && pos.z > b.minZ && pos.z < b.maxZ &&
        pos.y > b.minY && pos.y < b.maxY);
    let hit = false;
    if (players) {
      for (const pl of players) {
        if (pl.downed) continue;
        if (Math.hypot(pos.x - pl.x, pos.z - pl.z) < 0.55 && pos.y > 0.4 && pos.y < 2.1) {
          hit = true;
          if (pl.local) damagePlayer(p.damage, 6);
          else mpSendToSlot(pl.slot, { t:'damage', amount:p.damage, sanity:6 });
          break;
        }
      }
    }
    if (hitWall || hit || p.life <= 0) {
      scene.remove(p.mesh); G.projectiles.splice(i, 1);
    }
  }
}

/* ---------------- 畫面切換 ---------------- */
const SCREENS = ['screen-menu', 'screen-mode', 'screen-multi', 'screen-lobby',
  'screen-equip', 'screen-settings', 'screen-pause', 'screen-death'];
function showScreen(id) {
  SCREENS.forEach(s => $(s).classList.toggle('hidden', s !== id));
}
function toMenu() {
  closeMap();
  mpCleanup();
  G.state = 'menu';
  G.firing = false;
  if (document.pointerLockElement) document.exitPointerLock();
  $('hud').classList.add('hidden');
  $('touch-controls').classList.add('hidden');
  $('damage-flash').style.opacity = 0;
  $('sanity-overlay').style.opacity = 0;
  if ($('entity-overlay')) $('entity-overlay').style.opacity = 0;
  FX.entityNear = 0; FX.sanityLow = 0;
  FX.uniforms.uFxEntityNear.value = 0; FX.uniforms.uFxSanityLow.value = 0;
  renderMenuLoadout();
  showScreen('screen-menu');
  AudioSys.setHumLevel(0.01);
}
function pauseGame() {
  if (G.state !== 'playing') return;
  closeMap();
  G.state = 'paused';
  G.firing = false; G.ads = false;
  G.keys = {}; G.joyX = 0; G.joyY = 0;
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
  const adsEl = $('set-adssens'); if (adsEl) { adsEl.value = settings.adsSens; $('out-adssens').textContent = (+settings.adsSens).toFixed(2); }
  $('set-master').value = settings.master;
  $('out-master').textContent = Math.round(settings.master * 100) + '%';
  $('set-sfx').value = settings.sfx;
  $('out-sfx').textContent = Math.round(settings.sfx * 100) + '%';
  $('set-fov').value = settings.fov;
  $('out-fov').textContent = settings.fov;
  $('set-quality').value = settings.quality;
  $('set-inverty').checked = settings.invertY;
  const pf = $('set-postfx'); if (pf) pf.checked = settings.postfx;
}
function bindSettings() {
  const on = (id, fn) => $(id).addEventListener('input', e => { fn(e.target); saveSettings(); renderSettings(); });
  on('set-sens', t => settings.sens = +t.value);
  if ($('set-adssens')) on('set-adssens', t => settings.adsSens = +t.value);
  on('set-master', t => { settings.master = +t.value; AudioSys.init(); AudioSys.applyVolume(); });
  on('set-sfx', t => { settings.sfx = +t.value; AudioSys.init(); AudioSys.applyVolume(); });
  on('set-fov', t => { settings.fov = +t.value; onResize(); });
  on('set-quality', t => { settings.quality = t.value; applyQuality(); });
  on('set-inverty', t => settings.invertY = t.checked);
  if ($('set-postfx')) on('set-postfx', t => { settings.postfx = t.checked; applyQuality(); });
  $('btn-clear-fog').onclick = () => {
    if (confirm('確定要清除所有層級的地圖探索紀錄嗎？迷霧會回到未探索狀態。')) {
      clearFogRecord();
      $('btn-clear-fog').textContent = '地圖紀錄已清除';
      setTimeout(() => { $('btn-clear-fog').textContent = '清除地圖紀錄'; }, 2000);
    }
  };
}

/* ---------------- 輸入 ---------------- */
let pointerLockedAt = 0;
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) {
    pointerLockedAt = performance.now();
    lookBucket.tokens = 0; lookBucket.last = performance.now();   // 重鎖後首批事件不甩視角
  }
  if (!document.pointerLockElement && G.state === 'playing' && !IS_TOUCH) {
    if (G.mapUnlocking) { G.mapUnlocking = false; return; }   // 開圖拖曳用，不關圖不暫停
    if (G.mapOpen) { closeMap(true); return; }   // Esc 先關地圖，不暫停（點畫面重新鎖定）
    pauseGame();
  }
});
/* 視角突轉防護（第二層）：單事件尖峰過濾擋不住「尖峰被拆成許多中等事件
   在同一幀累積」（高回報率滑鼠/瀏覽器 coalescing、卡頓後事件洪水），
   故再加角速度 token bucket：容量 0.45 rad、回填 34 rad/s。
   正常快速轉身（180°/150ms ≈ 21 rad/s）不受影響；瞬間洪水最多甩 0.45 rad 後被壓住。 */
function filterLookDelta(d, cap, spike) {
  if (!isFinite(d) || Math.abs(d) > spike) return 0;   // 異常尖峰整軸丟棄
  return clamp(d, -cap, cap);
}
const lookBucket = { tokens:0.45, last:0 };
function applyLook(dxPx, dyPx, sensScale) {
  const now = performance.now();
  const dt = Math.min(0.25, Math.max(0, (now - lookBucket.last) / 1000));
  lookBucket.last = now;
  lookBucket.tokens = Math.min(0.45, lookBucket.tokens + dt * 34);
  const adsFactor = 1 - (G.adsT || 0) * (1 - settings.adsSens);   // 開鏡靈敏度倍率
  const s = sensScale * settings.sens * adsFactor;
  let rx = dxPx * s, ry = dyPx * s;
  const mag = Math.hypot(rx, ry);
  if (mag > lookBucket.tokens) {
    const k = mag > 0 ? lookBucket.tokens / mag : 0;
    rx *= k; ry *= k;
  }
  lookBucket.tokens = Math.max(0, lookBucket.tokens - Math.min(mag, lookBucket.tokens));
  // dx>0（往右）→ yaw 減小 → 右轉；dy<0（往上）→ pitch 增加 → 抬頭
  G.yaw -= rx;
  G.pitch += (settings.invertY ? ry : -ry);
  G.pitch = clamp(G.pitch, -1.45, 1.45);
}
document.addEventListener('mousemove', e => {
  if (G.state !== 'playing' || document.pointerLockElement !== canvas || G.mapOpen) return;
  if (performance.now() - pointerLockedAt < 180) return;   // 剛鎖定/重鎖首批事件忽略
  applyLook(filterLookDelta(e.movementX, 140, 320),
            filterLookDelta(e.movementY, 140, 320), 0.0021);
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
  // 只有 Pointer Lock 下的左鍵才開火；拖曳轉視角（未鎖定/觸控拖曳）不會誤射
  if (G.state === 'playing' && !G.mapOpen && !IS_TOUCH &&
      document.pointerLockElement === canvas) {
    if (e.button === 0) { G.firing = true; G.firedOnce = false; }
    if (e.button === 2) { e.preventDefault(); setAds(true); }   // 按住右鍵開鏡
  }
});
document.addEventListener('mouseup', e => {
  if (e.button === 0) G.firing = false;
  if (e.button === 2) setAds(false);
});
addEventListener('blur', () => { G.firing = false; setAds(false); });
document.addEventListener('wheel', e => {
  if (G.state !== 'playing') return;
  if (G.mapOpen) {
    // 開地圖：滾輪縮放地圖（16–64 格平滑多段，以地圖中心/玩家為錨），不切槍
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;   // 行模式換算成 px
    G.mapView = clamp((G.mapView || 24) * Math.exp(dy * 0.0012), 12, GRID);
    clampMapCenter();
    drawMap();
    return;
  }
  switchWeapon(G.current === loadout.weapon ? 'pistol' : loadout.weapon);
}, { passive:false });
function tryJump() {
  if (G.state === 'playing' && G.onGround) {
    G.velY = 7.1; G.onGround = false;
    AudioSys.burst(0.08, 500, 0.12);
  }
}
document.addEventListener('keydown', e => {
  if (e.code === 'Space') e.preventDefault();
  G.keys[e.code] = true;
  if (e.code === 'KeyM' && !e.repeat && G.state === 'playing') { toggleMap(); return; }
  if (e.code === 'Escape' && G.mapOpen) { closeMap(true); return; }
  if (G.state !== 'playing') return;
  if (e.code === 'Space' && !e.repeat) tryJump();
  if (e.code === 'KeyR') startReload();
  else if (e.code === 'Digit1') switchWeapon(loadout.weapon);
  else if (e.code === 'Digit2') switchWeapon('pistol');
  else if (e.code === 'KeyQ') drinkAlmond();
  else if (e.code === 'KeyE' && !e.repeat) tryInteract();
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
    if (G.state !== 'playing' || G.mapOpen) return;   // 開地圖時拖曳是平移地圖，不轉視角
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
        G.sprintTouch = d > max * 0.78;   // 搖桿滿推更容易衝刺
      } else if (t.identifier === lookId && G.state === 'playing' && !G.mapOpen) {
        // 觸控識別碼重用/事件串擾會造成座標瞬移：尖峰丟棄＋角速度限速
        applyLook(filterLookDelta(t.clientX - lastX, 90, 220),
                  filterLookDelta(t.clientY - lastY, 90, 220), 0.0064);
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
  hold('btn-touch-interact', () => tryInteract());
  hold('btn-touch-map', () => toggleMap());
  hold('btn-touch-ads', () => setAds(true), () => setAds(false));   // 按住開鏡、放開退鏡
})();

/* 地圖拖曳平移（滑鼠/手指）＋點地圖切換近看/遠看＋回到玩家位置按鈕 */
(function initMapDrag() {
  const cv = $('map-canvas');
  let drag = null;   // { id, x, y, moved }
  const pointers = new Map();   // 雙指縮放（手機）
  let pinchDist = 0;
  cv.addEventListener('pointerdown', e => {
    if (!G.mapOpen) return;
    pointers.set(e.pointerId, { x:e.clientX, y:e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      drag = null;   // 雙指時取消平移/點擊判定
    } else {
      drag = { id:e.pointerId, x:e.clientX, y:e.clientY, moved:0 };
    }
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  cv.addEventListener('pointermove', e => {
    if (!G.mapOpen) return;
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x:e.clientX, y:e.clientY });
    if (pointers.size === 2 && pinchDist > 0) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 0) {
        G.mapView = clamp((G.mapView || 24) * pinchDist / d, 12, GRID);   // 張開放大、捏合縮小
        pinchDist = d;
        clampMapCenter();
        drawMap();
      }
      e.preventDefault();
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved <= 6) return;   // 小移動先不平移，留給點擊判定
    const rect = cv.getBoundingClientRect();
    const cellsPerPx = (G.mapView || 24) / Math.max(1, rect.width);
    G.mapCx -= dx * cellsPerPx;    // 抓著地圖拖：往右拖看到左邊已探索區
    G.mapCy -= dy * cellsPerPx;
    G.mapFollow = false;
    clampMapCenter();              // 夾在 88×88 邊界內；未探索區仍全黑迷霧
    updateMapCenterBtn();
    drawMap();
    e.preventDefault();
  });
  const endDrag = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (!drag || e.pointerId !== drag.id) return;
    const wasClick = drag.moved <= 6;   // 拖曳距離小才算點擊：切換近看/遠看
    drag = null;
    if (wasClick && G.mapOpen) {
      G.mapView = (G.mapView || 24) <= 24 ? 44 : 24;
      clampMapCenter();
      drawMap();
    }
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);
  $('btn-map-center').addEventListener('click', e => {
    e.stopPropagation();
    if (!G.mapOpen) return;
    centerMapOnPlayer();
    drawMap();
  });
})();

/* ---------------- 按鈕 ---------------- */
$('btn-start').onclick = () => {
  AudioSys.init();
  G.state = 'mode';
  const multiOk = typeof Peer !== 'undefined';
  $('btn-multi').disabled = !multiOk;
  $('multi-unavailable').textContent = multiOk ? '' :
    '多人連線元件載入失敗，多人模式暫時無法使用（單人可正常遊玩）。';
  showScreen('screen-mode');
};
$('btn-single').onclick = () => { AudioSys.init(); mpCleanup(); startGame(); };
$('btn-multi').onclick = () => {
  $('multi-error').textContent = '';
  G.state = 'multi'; showScreen('screen-multi');
};
$('btn-multi-back').onclick = () => { G.state = 'mode'; showScreen('screen-mode'); };
$('btn-create-room').onclick = () => { AudioSys.init(); mpCreateRoom(); };
$('btn-join-room').onclick = () => { AudioSys.init(); mpJoinRoom($('input-room-code').value); };
$('input-room-code').addEventListener('keydown', e => {
  if (e.key === 'Enter') mpJoinRoom($('input-room-code').value);
});
$('btn-lobby-start').onclick = () => mpHostStart();
$('btn-lobby-leave').onclick = () => { mpCleanup(); G.state = 'multi'; showScreen('screen-multi'); };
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
$('btn-restart').onclick = () => { AudioSys.init(); if (MP.active) toMenu(); else startGame(); };
$('btn-death-menu').onclick = toMenu;


/* ---------------- 多人模式（PeerJS 免費公共 broker，WebRTC P2P） ---------------- */
const MP = {
  active:false, isHost:false, peer:null, code:'', mySlot:1,
  players:[],        // {slot, conn(host端), x,z,yaw,hp,sanity,downed}
  hostConn:null,     // 客人端連房主的連線
  started:false
};
let mpStateT = 0, mpSnapshotT = 0;
const PEER_PREFIX = 'brl0-room-';
const PLAYER_COLORS = [0x4a90d9, 0xd94a4a, 0x4ad97a, 0xd9b84a];
function isHostOrSingle() { return !MP.active || MP.isHost; }
function mpError(text) {
  $('multi-error').textContent = text;
  G.state = 'multi'; showScreen('screen-multi');
}
function makeRoomCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[(Math.random() * chars.length) | 0];
  return code;
}
function mpCleanup() {
  if (MP.peer) { try { MP.peer.destroy(); } catch (e) {} }
  MP.active = false; MP.isHost = false; MP.peer = null; MP.code = '';
  MP.players = []; MP.hostConn = null; MP.started = false; MP.mySlot = 1;
  clearRemotePlayers();
}
function mpCreateRoom() {
  if (typeof Peer === 'undefined') { mpError('多人連線元件載入失敗，請檢查網路後再試。'); return; }
  mpCleanup();
  MP.code = makeRoomCode();
  MP.isHost = true; MP.mySlot = 1;
  MP.players = [{ slot:1, name:playerName, hp:100, sanity:100, downed:false }];
  $('lobby-status').textContent = '建立房間中…';
  $('room-code-display').textContent = MP.code;
  $('btn-lobby-start').classList.add('hidden');
  renderLobby();
  G.state = 'lobby'; showScreen('screen-lobby');
  MP.peer = new Peer(PEER_PREFIX + MP.code);
  MP.peer.on('open', () => {
    MP.active = true;
    $('btn-lobby-start').classList.remove('hidden');
    $('lobby-status').textContent = '房間已建立，等待朋友加入（也可以直接開始）。';
    renderLobby();
  });
  MP.peer.on('connection', conn => {
    if (MP.players.length >= 4 || MP.started) {
      conn.on('open', () => { conn.send({ t:'full' }); setTimeout(() => conn.close(), 300); });
      return;
    }
    const slot = MP.players.length + 1;
    const pl = { slot, conn, name:'玩家', hp:100, sanity:100, downed:false };
    MP.players.push(pl);
    conn.on('open', () => {
      conn.send({ t:'welcome', slot, code:MP.code });
      mpBroadcastLobby();
      renderLobby();
    });
    conn.on('data', data => mpHostOnData(pl, data));
    conn.on('close', () => mpHostPlayerLeft(pl));
    conn.on('error', () => mpHostPlayerLeft(pl));
  });
  MP.peer.on('error', err => {
    if (err.type === 'unavailable-id') { mpCreateRoom(); return; }  // 代碼碰撞，換一組
    mpCleanup();
    mpError('建立房間失敗（' + err.type + '），請檢查網路後再試。');
  });
}
function mpJoinRoom(rawCode) {
  if (typeof Peer === 'undefined') { mpError('多人連線元件載入失敗，請檢查網路後再試。'); return; }
  const code = String(rawCode || '').trim().toUpperCase();
  if (code.length !== 6) { mpError('請輸入 6 碼房間代碼。'); return; }
  mpCleanup();
  MP.code = code; MP.isHost = false;
  $('room-code-display').textContent = code;
  $('btn-lobby-start').classList.add('hidden');
  $('lobby-status').textContent = '連線中…';
  $('lobby-players').innerHTML = '';
  G.state = 'lobby'; showScreen('screen-lobby');
  MP.peer = new Peer();
  let settled = false;
  const fail = text => { if (!settled) { settled = true; mpCleanup(); mpError(text); } };
  setTimeout(() => fail('連線逾時：找不到這個房間，請確認代碼與房主是否還在。'), 15000);
  MP.peer.on('open', () => {
    const conn = MP.peer.connect(PEER_PREFIX + code, { reliable:true });
    MP.hostConn = conn;
    conn.on('open', () => { settled = true; MP.active = true;
      try { conn.send({ t:'hello', name:playerName }); } catch (e) {} });
    conn.on('data', data => mpGuestOnData(data));
    conn.on('close', () => {
      if (MP.started) { endGame(false, '房主離開了房間，探索結束。'); mpCleanup(); }
      else if (G.state === 'lobby') { mpCleanup(); mpError('與房主的連線中斷。'); }
    });
    conn.on('error', () => fail('連線失敗，請確認代碼是否正確。'));
  });
  MP.peer.on('error', err => {
    if (err.type === 'peer-unavailable') fail('找不到這個房間代碼，請確認房主已創房間且代碼正確。');
    else fail('連線失敗（' + err.type + '），請檢查網路後再試。');
  });
}
function renderLobby() {
  $('lobby-players').innerHTML = MP.players.map(pl =>
    '<div class="lobby-player">' + escapeHtml(displayName(pl)) +
    (pl.slot === 1 ? '（房主）' : '') +
    (pl.slot === MP.mySlot ? ' · 你' : '') + '</div>').join('');
  if (MP.isHost)
    $('lobby-status').textContent = MP.players.length > 1
      ? '已加入 ' + MP.players.length + ' 人，準備好就開始探索。'
      : '等待朋友加入（也可以直接開始）。';
}
function mpBroadcastLobby() {
  const list = MP.players.map(pl => ({ slot:pl.slot, name:sanitizeName(pl.name) }));
  mpBroadcast({ t:'lobby', players:list });
}
function mpBroadcast(data) {
  if (!MP.active || !MP.isHost) return;
  for (const pl of MP.players)
    if (pl.conn && pl.conn.open) { try { pl.conn.send(data); } catch (e) {} }
}
function mpSendToSlot(slot, data) {
  if (!MP.active || !MP.isHost) return;
  const pl = MP.players.find(p => p.slot === slot);
  if (pl && pl.conn && pl.conn.open) { try { pl.conn.send(data); } catch (e) {} }
}
function mpSendToHost(data) {
  if (MP.hostConn && MP.hostConn.open) { try { MP.hostConn.send(data); } catch (e) {} }
}
function mpHostStart() {
  if (!MP.isHost) return;
  MP.started = true;
  const seed = (Math.random() * 1e9) | 0;
  mpBroadcast({ t:'start', seed, players:MP.players.map(pl => ({ slot:pl.slot, name:sanitizeName(pl.name) })) });
  startGame(seed);
  // 隊友出生在附近
  MP.players.forEach(pl => { pl.hp = 100; pl.sanity = 100; pl.downed = false; });
}
function mpHostPlayerLeft(pl) {
  const idx = MP.players.indexOf(pl);
  if (idx < 0) return;
  MP.players.splice(idx, 1);
  removeRemotePlayer(pl.slot);
  if (MP.started) {
    showMessage(displayName(pl) + ' 離開了房間');
    mpBroadcast({ t:'playerLeft', slot:pl.slot });
  } else {
    mpBroadcastLobby();
    renderLobby();
  }
}
function mpHostOnData(pl, data) {
  if (!data || !data.t) return;
  if (data.t === 'hello') {
    pl.name = sanitizeName(data.name);
    mpBroadcastLobby(); renderLobby();
  } else
  if (data.t === 'state') {
    pl.x = data.x; pl.z = data.z; pl.yaw = data.yaw;
    pl.hp = data.hp; pl.sanity = data.sanity; pl.downed = data.downed;
    ensureRemotePlayer(pl.slot);
    renderTeammates();
  } else if (data.t === 'shoot') {
    // 房主判定客人射擊
    const w = WEAPONS[data.weapon] || WEAPONS.pistol;
    const gsp = w.spread * (1 - clamp(data.ads || 0, 0, 1) * (1 - w.adsSpread));
    const origin = new THREE.Vector3(data.ox, data.oy, data.oz);
    alertEnemies(data.ox, data.oz, 26);
    for (let i = 0; i < w.pellets; i++) {
      const dir = new THREE.Vector3(data.dx + rand(-gsp, gsp),
        data.dy + rand(-gsp, gsp), data.dz).normalize();
      shootRay(origin, dir, w.damage);
    }
  } else if (data.t === 'interactReq') {
    const it = G.items[data.id];
    if (it && pl.x !== undefined &&
        Math.hypot(it.x - pl.x, it.z - pl.z) < 4.5) hostInteract(it, pl.slot);
  } else if (data.t === 'reviveReq') {
    const target = data.slot === 1
      ? { x:playerPos.x, z:playerPos.z, downed:G.downed }
      : MP.players.find(p => p.slot === data.slot);
    if (target && target.downed && pl.x !== undefined &&
        Math.hypot(target.x - pl.x, target.z - pl.z) < 4) hostRevive(data.slot);
  }
}
function mpGuestOnData(data) {
  if (!data || !data.t) return;
  if (data.t === 'welcome') {
    MP.mySlot = data.slot;
    $('lobby-status').textContent = '已加入房間，你是玩家' + data.slot + '，等待房主開始…';
  } else if (data.t === 'full') {
    mpCleanup(); mpError('房間已滿（最多 4 人）或遊戲已經開始。');
  } else if (data.t === 'lobby') {
    MP.players = data.players.map(pl => ({ slot:pl.slot, name:sanitizeName(pl.name), hp:100, sanity:100, downed:false }));
    renderLobby();
    $('lobby-status').textContent = '已加入房間，你是玩家' + MP.mySlot + '，等待房主開始…';
  } else if (data.t === 'start') {
    MP.started = true;
    MP.players = data.players.map(pl => ({ slot:pl.slot, name:sanitizeName(pl.name), hp:100, sanity:100, downed:false }));
    startGame(data.seed);
    // 出生點錯開，避免重疊
    playerPos.x += (MP.mySlot - 1) * 1.6;
    playerPos.z += (MP.mySlot - 1) * 1.6;
  } else if (data.t === 'snapshot') {
    G.shards = data.shards; G.kills = data.kills;
    if (data.totalShards !== undefined) G.totalShards = data.totalShards;
    for (const sp of data.players) {
      let pl = MP.players.find(p => p.slot === sp.slot);
      if (!pl) { pl = { slot:sp.slot }; MP.players.push(pl); }
      Object.assign(pl, sp); pl.name = sanitizeName(sp.name);
      if (sp.slot !== MP.mySlot) ensureRemotePlayer(sp.slot);
    }
    // 敵人同步
    const seen = new Set();
    for (const se of data.enemies) {
      seen.add(se.id);
      let e = G.enemies.find(en => en.id === se.id);
      if (!e) {
        e = spawnEnemyAt(se.x, se.z, se.type, se.rank);
        e.id = se.id;
      }
      e.netX = se.x; e.netZ = se.z; e.netYaw = se.yaw;
      if (se.flash) e.flash = 0.12;
    }
    for (const e of G.enemies)
      if (!e.dead && !seen.has(e.id)) { e.dead = true; }
    updateHUD();
  } else if (data.t === 'damage') {
    damagePlayer(data.amount, data.sanity);
  } else if (data.t === 'sanityHit') {
    G.sanity = clamp(G.sanity - data.amount, 0, 100);
    if (data.text) showMessage(data.text);
    if (G.sanity <= 0) onPlayerDown();
    updateHUD();
  } else if (data.t === 'give') {
    if (data.kind === 'almond') G.almond++;
    else if (data.kind === 'ammo') giveAmmo();
    if (data.text) showMessage(data.text);
    AudioSys.pickup();
    updateHUD();
  } else if (data.t === 'shardGot') {
    G.shards = data.shards;
    AudioSys.shard();
    showMemory();
    updateHUD();
  } else if (data.t === 'itemTaken') {
    const it = G.items[data.id];
    if (it) { it.taken = true; if (it.mesh) it.mesh.visible = false; }
    if (data.shards !== undefined) G.shards = data.shards;
    updateHUD();
  } else if (data.t === 'itemUsed') {
    const it = G.items[data.id];
    if (it) it.used = true;
  } else if (data.t === 'drop') {
    // 房主掉落物：客人端補建（id 對齊房主）
    while (G.items.length < data.id) G.items.push({ id:G.items.length, kind:'none', taken:true });
    const g = makePickupMesh(data.kind);
    const it = addItem(data.kind, data.x, data.z, g,
      data.kind === 'shard' ? '記憶碎片' : data.kind === 'almond' ? '杏仁水' : '彈藥箱');
    it.id = data.id;
  } else if (data.t === 'enemyDead') {
    const e = G.enemies.find(en => en.id === data.id);
    if (e && !e.dead) {
      e.dead = true;
      const kp = e.mesh.group.position.clone(); kp.y = 1.3;
      spawnParticles(kp, 0x111114, 42, 4.2, 0.8);
      spawnParticles(kp, 0xf7dc6f, 18, 3.0, 0.6);
      AudioSys.kill();
    }
    if (data.kills !== undefined) G.kills = data.kills;
  } else if (data.t === 'orb') {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10),
      new THREE.MeshBasicMaterial({ color:0xbb88ff }));
    orb.position.set(data.x, data.y, data.z);
    scene.add(orb);
    G.projectiles.push({ mesh:orb, vel:new THREE.Vector3(data.vx, data.vy, data.vz),
      damage:data.damage, life:4, visualOnly:true });
    AudioSys.enemyShoot();
  } else if (data.t === 'msg') {
    showMessage(data.text);
  } else if (data.t === 'revived') {
    G.downed = false; G.hp = 50; G.sanity = Math.max(G.sanity, 40);
    showMessage('隊友把你扶起來了！');
    updateHUD();
  } else if (data.t === 'revivedSlot') {
    const pl = MP.players.find(p => p.slot === data.slot);
    if (pl) { pl.downed = false; pl.hp = 50; }
    renderTeammates();
  } else if (data.t === 'playerLeft') {
    MP.players = MP.players.filter(p => p.slot !== data.slot);
    removeRemotePlayer(data.slot);
    const leftPl = MP.players.find(p => p.slot === data.slot);
    showMessage((leftPl ? displayName(leftPl) : '隊友') + ' 離開了房間');
    renderTeammates();
  } else if (data.t === 'level') {
    G.seed = data.seed;
    loadLevel(data.levelId, false, { depth:data.depth, voidFall:!!data.voidFall,
      keepShards:!!data.voidFall });   // 全隊同步；迷霧各自本機保留不同步
    playerPos.x += (MP.mySlot - 1) * 1.6;
    playerPos.z += (MP.mySlot - 1) * 1.6;
  } else if (data.t === 'win') {
    G.shards = data.shards; G.kills = data.kills;
    G.startTime = performance.now() - data.elapsed * 1000;
    endGame(true, data.desc);
  } else if (data.t === 'lose') {
    endGame(false, data.desc);
  }
}
function mpSendState(force) {
  if (!MP.active) return;
  const data = { t:'state', x:playerPos.x, z:playerPos.z, yaw:G.yaw,
    hp:G.hp, sanity:G.sanity, downed:G.downed };
  if (MP.isHost) {
    const me = MP.players.find(p => p.slot === MP.mySlot);
    if (me) Object.assign(me, data);
  } else mpSendToHost(data);
}
function mpSendSnapshot() {
  if (!MP.active || !MP.isHost) return;
  mpSendState();
  mpBroadcast({
    t:'snapshot', shards:G.shards, kills:G.kills, totalShards:G.totalShards,
    players:MP.players.map(pl => ({ slot:pl.slot, name:sanitizeName(pl.name), x:pl.x, z:pl.z, yaw:pl.yaw,
      hp:pl.hp, sanity:pl.sanity, downed:pl.downed })),
    enemies:G.enemies.filter(e => !e.dead).map(e => ({
      id:e.id, type:e.type, rank:e.rank || 'normal',
      x:e.mesh.group.position.x, z:e.mesh.group.position.z,
      yaw:e.mesh.group.rotation.y, flash:e.flash > 0 }))
  });
}
/* 遠端玩家模型 */
const remoteMeshes = {};
function ensureRemotePlayer(slot) {
  if (slot === MP.mySlot || remoteMeshes[slot]) return;
  const g = new THREE.Group();
  const color = PLAYER_COLORS[(slot - 1) % PLAYER_COLORS.length];
  const suitMat = stdMatCached(color, 0.68, 0.08);
  const skinMat = stdMatCached(0xe8c8a0, 0.78, 0);
  const gearMat = stdMatCached(0x2b2d30, 0.52, 0.45);
  const body = new THREE.Mesh(sharedGeo('rp:body', () => new THREE.CylinderGeometry(0.28, 0.34, 1.05, 16)), suitMat);
  body.position.y = 0.98; g.add(body);
  // 肩部與脖頸
  const shld = new THREE.Mesh(sharedGeo('rp:shld', () => bevelBoxGeo(0.68, 0.18, 0.36, 0.07, 2)), suitMat);
  shld.position.y = 1.44; g.add(shld);
  const neck = new THREE.Mesh(sharedGeo('rp:neck', () => new THREE.CylinderGeometry(0.09, 0.11, 0.18, 12)), skinMat);
  neck.position.y = 1.56; g.add(neck);
  // 背包
  const pack = new THREE.Mesh(sharedGeo('rp:pack', () => bevelBoxGeo(0.36, 0.52, 0.22, 0.04, 1)), gearMat);
  pack.position.set(0, 1.18, -0.32); g.add(pack);
  // 高分段頭部＋簡化頭盔/護目鏡
  const head = new THREE.Mesh(sharedGeo('rp:head', () => new THREE.SphereGeometry(0.23, 16, 12)), skinMat);
  head.position.y = 1.78; g.add(head);
  const visor = new THREE.Mesh(sharedGeo('rp:visor', () => bevelBoxGeo(0.30, 0.10, 0.10, 0.025, 1)),
    stdMatCached(0x1b242c, 0.22, 0.75));
  visor.position.set(0, 1.80, 0.19); g.add(visor);
  // 分段槍身
  const gun = new THREE.Mesh(sharedGeo('rp:gun', () => mergeGeos([
    { geo: bevelBoxGeo(0.07, 0.10, 0.44, 0.012, 1), mat4: new THREE.Matrix4().makeTranslation(0, 0, -0.04) },
    { geo: new THREE.CylinderGeometry(0.020, 0.022, 0.30, 10), mat4: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.02, 0.30) },
    { geo: bevelBoxGeo(0.05, 0.14, 0.07, 0.008, 1), mat4: new THREE.Matrix4().makeTranslation(0, -0.09, 0.04) }
  ])), gearMat);
  gun.position.set(0.30, 1.34, 0.34); g.add(gun);
  const pl0 = MP.players.find(p => p.slot === slot);
  const label = textSprite(displayName(pl0 || { slot }), '#ffffff', 1.15);
  label.position.y = 2.35; g.add(label);
  const rShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  rShadow.position.set(0, 0.02, 0); g.add(rShadow);
  g.userData.label = label; g.userData.labelName = displayName(pl0 || { slot });
  scene.add(g);
  remoteMeshes[slot] = g;
}
function removeRemotePlayer(slot) {
  if (remoteMeshes[slot]) { scene.remove(remoteMeshes[slot]); delete remoteMeshes[slot]; }
}
function clearRemotePlayers() {
  for (const slot in remoteMeshes) removeRemotePlayer(slot);
}
function updateRemotePlayers(dt) {
  for (const pl of MP.players) {
    if (pl.slot === MP.mySlot || pl.x === undefined) continue;
    ensureRemotePlayer(pl.slot);
    const g = remoteMeshes[pl.slot];
    if (!g) continue;
    const k = Math.min(1, dt * 10);
    g.position.x += (pl.x - g.position.x) * k;
    g.position.z += (pl.z - g.position.z) * k;
    g.position.y = pl.downed ? -0.85 : 0;
    g.rotation.y = (pl.yaw || 0) + Math.PI;
    g.rotation.x = pl.downed ? -Math.PI / 2.4 : 0;
    // 名字晚到/變更時重建標籤
    if (g.userData.labelName !== displayName(pl)) {
      if (g.userData.label) g.remove(g.userData.label);
      const nl = textSprite(displayName(pl), '#ffffff', 1.15);
      nl.position.y = 2.35; g.add(nl);
      g.userData.label = nl; g.userData.labelName = displayName(pl);
    }
    // 標籤永遠面向自己
    const label = g.userData.label;
    if (label) label.lookAt(camera.position.x - g.position.x, 2.35,
      camera.position.z - g.position.z);
  }
}

/* ---------------- 初始化 ---------------- */
generateMaze(20261216);
buildGun(loadout.weapon);
gunGroup.visible = false;
applyQuality();
bindSettings();
renderSettings();
renderMenuLoadout();
{
  const nameInput = $('input-player-name');
  nameInput.value = playerName === '玩家' ? '' : playerName;
  const applyName = () => {
    playerName = sanitizeName(nameInput.value);
    savePlayerName();
    $('hud-name').textContent = playerName;
  };
  nameInput.addEventListener('input', applyName);
  nameInput.addEventListener('change', () => {
    applyName();
    nameInput.value = playerName === '玩家' ? '' : playerName;
  });
  nameInput.addEventListener('keydown', e => e.stopPropagation());
}
showScreen('screen-menu');
animate();
})();
