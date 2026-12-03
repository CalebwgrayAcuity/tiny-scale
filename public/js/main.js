import * as THREE from 'three';
import { moveBody, segmentBox, segmentHitsAny, box } from './physics.js';
import { buildWorld } from './world.js';
import { ENEMY_TYPES, buildEnemyModel, setFlash } from './enemies.js';
import { Sfx } from './audio.js';
import * as api from './api.js';

const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const UP = new THREE.Vector3(0, 1, 0);
const ROOM_HALF = 300;

// ---------------------------------------------------------------- Renderer & scene
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.autoClear = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3b3340);
scene.fog = new THREE.Fog(0xcbb89a, 380, 1100);

const BASE_FOV = 72, ZOOM_FOV = 30;
const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.1, 2000);
camera.rotation.order = 'YXZ';
scene.add(camera);

scene.add(new THREE.HemisphereLight(0xfff1dc, 0x5a4636, 1.15));
const sun = new THREE.DirectionalLight(0xffe3b8, 2.3);
sun.position.set(-120, 420, -220);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -380, right: 380, top: 380, bottom: -380, near: 10, far: 1200 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);
const lamp = new THREE.PointLight(0xffd8a0, 0.7, 0, 0);
lamp.position.set(0, 240, 40);
scene.add(lamp);

const world = buildWorld(scene);
const sfx = new Sfx();

// ---------------------------------------------------------------- Viewmodel (drawn on top, own scene)
const vmScene = new THREE.Scene();
const vmCamera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 20);
vmScene.add(new THREE.HemisphereLight(0xfff1dc, 0x5a4636, 1.5));
const vmLight = new THREE.DirectionalLight(0xffffff, 1.8); vmLight.position.set(1, 2, 1); vmScene.add(vmLight);

function vmBox(w, h, d, color, x, y, z, parent, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: opts.r ?? 0.7, metalness: opts.m ?? 0 }));
  m.position.set(x, y, z); parent.add(m); return m;
}
function buildRifleVM() {
  const g = new THREE.Group();
  vmBox(0.08, 0.11, 0.95, 0xc9955a, 0, 0, -0.05, g);              // popsicle-stick body
  const grip = vmBox(0.07, 0.24, 0.1, 0x9c6b3c, 0, -0.15, 0.27, g); grip.rotation.x = 0.35;
  vmBox(0.065, 0.07, 0.2, 0xe8d7b0, 0, 0.085, 0.3, g);              // clothespin trigger
  vmBox(0.02, 0.012, 0.13, 0x8c8c8c, 0, 0.125, 0.3, g, { m: 0.8, r: 0.3 });
  const band = vmBox(0.024, 0.016, 0.82, 0xd27a2c, 0, 0.068, -0.1, g, { r: 0.9 }); // the rubber band
  vmBox(0.11, 0.045, 0.04, 0x9c6b3c, 0, 0.065, -0.5, g);           // front notch
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.07, -0.52); g.add(muzzle);
  return { group: g, muzzle, band, base: new THREE.Vector3(0.3, -0.28, -0.72), aim: new THREE.Vector3(0, -0.16, -0.55) };
}
function buildClipVM() {
  const g = new THREE.Group();
  vmBox(0.15, 0.15, 0.5, 0x23232a, 0, 0, 0, g, { m: 0.3, r: 0.5 });   // binder clip body
  for (const s of [-1, 1]) {
    const arm = vmBox(0.015, 0.2, 0.015, 0xc8ced6, s * 0.06, 0.15, 0.18, g, { m: 0.9, r: 0.25 }); arm.rotation.z = s * 0.25;
    vmBox(0.015, 0.015, 0.12, 0xc8ced6, s * 0.085, 0.245, 0.12, g, { m: 0.9, r: 0.25 });
  }
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.32, 12), new THREE.MeshStandardMaterial({ color: 0xc8ced6, metalness: 0.9, roughness: 0.25 }));
  barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, -0.4); g.add(barrel);
  for (let i = 0; i < 4; i++) vmBox(0.05, 0.02, 0.09, 0xc8ced6, 0, -0.1 - i * 0.035, 0.05, g, { m: 0.9, r: 0.25 }); // paperclip mag
  const grip = vmBox(0.08, 0.22, 0.1, 0x3a3a44, 0, -0.14, 0.2, g); grip.rotation.x = 0.3;
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.02, -0.57); g.add(muzzle);
  return { group: g, muzzle, base: new THREE.Vector3(0.3, -0.27, -0.7), aim: new THREE.Vector3(0.3, -0.27, -0.7) };
}
const viewmodels = [buildRifleVM(), buildClipVM()];
viewmodels.forEach(v => { v.group.position.copy(v.base); vmScene.add(v.group); });

// ---------------------------------------------------------------- Weapons
const WEAPON_DEFS = [
  { id: 'rifle', name: 'Rubber Band Rifle', dmg: 2, rate: 0.34, magSize: 10, reserve: 40, reserveMax: 90, reload: 1.3, spread: 0.004, auto: false, zoom: true, tracer: 0xd27a2c, sound: 'twang', ammoPickup: 20, kick: 0.018 },
  { id: 'clip', name: 'Paperclip Blaster', dmg: 0.75, rate: 0.09, magSize: 36, reserve: 108, reserveMax: 252, reload: 1.7, spread: 0.028, auto: true, zoom: false, tracer: 0xcfd6de, sound: 'click', ammoPickup: 72, kick: 0.006 },
];
let weapons = [];
let current = 0;
let cooldown = 0, reloadTimer = 0, pendingShot = 0, switchAnim = 0, kickAnim = 0;

// ---------------------------------------------------------------- Game state
const player = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(),
  radius: 1.8, height: 10, eye: 9, onGround: false,
  hp: 100, maxHp: 100, yaw: 0, pitch: 0,
};
let state = 'menu'; // menu | ready | playing | paused | over
let wave = 0, score = 0, kills = 0, shots = 0, hits = 0, elapsed = 0, time = 0;
let spawnQueue = [], spawnTimer = 0, waveBreak = 0, waveActive = false;
let recoil = 0, shake = 0, hurtFlash = 0, bobT = 0;
const enemies = [], darts = [], pickups = [], tracers = [], particles = [], debris = [];
let playerName = 'Toy Soldier';
let lastRunId = null;

// ---------------------------------------------------------------- Input
const keys = new Set();
let mouseDown = false, rightDown = false, locked = false;
const SENS = 0.0022;

window.addEventListener('keydown', (e) => {
  if (state !== 'playing') return;
  keys.add(e.code);
  if (e.code === 'Digit1') switchWeapon(0);
  else if (e.code === 'Digit2') switchWeapon(1);
  else if (e.code === 'KeyQ') switchWeapon(1 - current);
  else if (e.code === 'KeyR') startReload();
  if (e.code === 'Space') e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); mouseDown = rightDown = false; });
canvas.addEventListener('mousedown', (e) => {
  if (state !== 'playing' || !locked) return;
  if (e.button === 0) { mouseDown = true; pendingShot = 0.2; }
  if (e.button === 2) rightDown = true;
});
window.addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; if (e.button === 2) rightDown = false; });
window.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('wheel', () => { if (state === 'playing') switchWeapon(1 - current); }, { passive: true });
document.addEventListener('mousemove', (e) => {
  if (!locked || state !== 'playing') return;
  const s = SENS * (camera.fov / BASE_FOV);
  player.yaw -= e.movementX * s;
  player.pitch = clamp(player.pitch - e.movementY * s, -1.45, 1.45);
});

function lockPointer() {
  sfx.ensure();
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  } catch { /* ignore */ }
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (locked) {
    if (state === 'paused' || state === 'ready') { state = 'playing'; $('pause').classList.add('hidden'); }
  } else if (state === 'playing') {
    state = 'paused';
    keys.clear(); mouseDown = rightDown = false;
    $('pause-title').textContent = 'PAUSED';
    $('pause').classList.remove('hidden');
  }
});

// ---------------------------------------------------------------- UI wiring
try { playerName = localStorage.getItem('tinyscale.name') || playerName; } catch { /* ignore */ }
$('name').value = playerName === 'Toy Soldier' ? '' : playerName;
$('play').addEventListener('click', () => { readName(); startGame(); });
$('again').addEventListener('click', () => { startGame(); });
$('resume').addEventListener('click', (e) => { e.stopPropagation(); lockPointer(); });
$('pause').addEventListener('click', () => lockPointer());
$('quit').addEventListener('click', (e) => { e.stopPropagation(); toMenu(); });
$('to-menu').addEventListener('click', () => toMenu());
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') { readName(); startGame(); } });

function readName() {
  const n = $('name').value.trim().replace(/\s+/g, ' ').slice(0, 16);
  playerName = n || 'Toy Soldier';
  try { localStorage.setItem('tinyscale.name', playerName); } catch { /* ignore */ }
}

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function renderLeaderboard(el, rows, highlightId) {
  if (!rows || rows.length === 0) { el.innerHTML = '<li class="empty">No scores yet. Be the first!</li>'; return; }
  el.innerHTML = rows.map(r => {
    const acc = r.accuracy == null ? '' : ` · ${r.accuracy}%`;
    const me = highlightId != null && String(r.id) === String(highlightId) ? ' class="me"' : '';
    return `<li${me}><b>${escapeHtml(r.name)}</b> — ${Number(r.score).toLocaleString()}<span class="meta">wave ${r.wave} · ${r.kills} toys${acc}</span></li>`;
  }).join('');
}

async function refreshMenu() {
  const be = api.getBackend();
  $('backend-status').innerHTML = be === 'server'
    ? '<span class="dot db"></span>Scores are saved to PostgreSQL'
    : '<span class="dot"></span>Scores are saved in this browser only';
  renderLeaderboard($('menu-lb'), await api.getScores(8), lastRunId);
  const stats = await api.getStats();
  $('global-stats').textContent = stats
    ? `${stats.runs} runs · ${Number(stats.total_kills).toLocaleString()} toys broken · best wave ${stats.best_wave ?? '-'}`
    : '';
}
api.detectBackend().then(refreshMenu);

function showBanner(html, secs = 2.2) {
  const b = $('banner'); b.innerHTML = html; b.classList.add('on');
  clearTimeout(showBanner.t); showBanner.t = setTimeout(() => b.classList.remove('on'), secs * 1000);
}
function toast(text) {
  const t = $('toast'); t.textContent = text; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1200);
}
function hitMarker(kill) {
  const h = $('hitmarker'); h.classList.toggle('kill', !!kill); h.classList.add('on');
  clearTimeout(hitMarker.t); hitMarker.t = setTimeout(() => h.classList.remove('on'), 90);
}

// ---------------------------------------------------------------- Game flow
function clearDynamic() {
  for (const e of enemies) scene.remove(e.group);
  for (const d of darts) scene.remove(d.mesh);
  for (const p of pickups) scene.remove(p.mesh);
  for (const t of tracers) scene.remove(t.mesh);
  for (const p of particles) scene.remove(p.mesh);
  for (const d of debris) scene.remove(d.obj);
  enemies.length = darts.length = pickups.length = tracers.length = particles.length = debris.length = 0;
}

function startGame() {
  sfx.ensure();
  clearDynamic();
  weapons = WEAPON_DEFS.map(d => ({ ...d, mag: d.magSize }));
  current = 0; cooldown = reloadTimer = pendingShot = 0; switchAnim = 0;
  viewmodels.forEach((v, i) => { v.group.visible = i === current; });
  player.pos.copy(world.playerStart); player.vel.set(0, 0, 0);
  const d = world.playerLookAt.clone().sub(world.playerStart);
  player.yaw = Math.atan2(-d.x, -d.z); player.pitch = 0;
  player.hp = player.maxHp; player.onGround = false;
  wave = 0; score = 0; kills = 0; shots = 0; hits = 0; elapsed = 0;
  spawnQueue = []; spawnTimer = 0; waveActive = false; waveBreak = 1.5;
  recoil = shake = hurtFlash = 0;
  camera.fov = BASE_FOV; camera.updateProjectionMatrix();
  $('menu').classList.add('hidden');
  $('gameover').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('pause-title').textContent = 'READY?';
  $('pause').classList.remove('hidden');
  state = 'ready';
  lockPointer();
}

function toMenu() {
  state = 'menu';
  if (document.pointerLockElement) document.exitPointerLock();
  clearDynamic();
  $('pause').classList.add('hidden');
  $('gameover').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('menu').classList.remove('hidden');
  refreshMenu();
}

function nextWave() {
  wave++;
  waveActive = true;
  const n = 3 + wave * 2;
  spawnQueue = [];
  for (let i = 0; i < n; i++) {
    const r = Math.random();
    if (wave >= 3 && r < 0.22) spawnQueue.push('drone');
    else if (wave >= 2 && r < 0.55) spawnQueue.push('roller');
    else spawnQueue.push('walker');
  }
  if (wave % 5 === 0) { spawnQueue.unshift('heavy'); if (wave >= 10) spawnQueue.push('heavy'); }
  spawnTimer = 0.6;
  showBanner(`WAVE ${wave}${wave % 5 === 0 ? '<small>A Tin Brute is coming</small>' : ''}`);
  sfx.wave();
  const count = 1 + (wave % 2);
  for (let i = 0; i < count; i++) spawnPickup(Math.random() < 0.5 ? 'battery' : 'ammo');
}

async function gameOver() {
  state = 'over';
  sfx.over();
  if (document.pointerLockElement) document.exitPointerLock();
  $('hud').classList.add('hidden');
  $('pause').classList.add('hidden');
  const accuracy = shots > 0 ? Math.round((100 * hits) / shots) : 0;
  $('go-stats').innerHTML = [
    ['Score', score.toLocaleString()], ['Wave', wave], ['Toys', kills], ['Accuracy', `${accuracy}%`], ['Time', `${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}`],
  ].map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
  $('go-lb').innerHTML = '';
  $('save-status').textContent = 'Saving score…';
  $('gameover').classList.remove('hidden');
  try {
    const res = await api.submitScore({ name: playerName, score, wave, kills, shots, hits, duration: Math.round(elapsed) });
    lastRunId = res.id;
    $('save-status').innerHTML = res.saved === 'server'
      ? `<span class="dot db"></span>Saved to PostgreSQL · you placed #${res.rank}`
      : `<span class="dot"></span>Saved in this browser · you placed #${res.rank}`;
  } catch {
    $('save-status').textContent = 'Could not save this score.';
  }
  renderLeaderboard($('go-lb'), await api.getScores(10), lastRunId);
}

// ---------------------------------------------------------------- Player
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
function updatePlayer(dt) {
  const fwd = tmpV.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = tmpV2.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  let wx = 0, wz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) { wx += fwd.x; wz += fwd.z; }
  if (keys.has('KeyS') || keys.has('ArrowDown')) { wx -= fwd.x; wz -= fwd.z; }
  if (keys.has('KeyD') || keys.has('ArrowRight')) { wx += right.x; wz += right.z; }
  if (keys.has('KeyA') || keys.has('ArrowLeft')) { wx -= right.x; wz -= right.z; }
  const len = Math.hypot(wx, wz);
  if (len > 0) { wx /= len; wz /= len; }
  const zoomed = isZoomed();
  const sprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !zoomed;
  const speed = (sprint ? 85 : 55) * (zoomed ? 0.55 : 1);
  const accel = player.onGround ? 14 : 4;
  const k = Math.min(1, accel * dt);
  player.vel.x += (wx * speed - player.vel.x) * k;
  player.vel.z += (wz * speed - player.vel.z) * k;
  if (keys.has('Space') && player.onGround) { player.vel.y = 92; player.onGround = false; sfx.jump(); }

  moveBody(player, world.colliders, dt, { gravity: 300, stepHeight: 3.5 });
  if (player.pos.y < -40) { player.pos.copy(world.playerStart); player.vel.set(0, 0, 0); }
  const lim = ROOM_HALF - player.radius;
  player.pos.x = clamp(player.pos.x, -lim, lim); player.pos.z = clamp(player.pos.z, -lim, lim);

  const moving = player.onGround && len > 0;
  bobT += dt * (moving ? (sprint ? 14 : 10) : 0);
  const bob = moving ? Math.sin(bobT) * 0.35 : 0;
  recoil = Math.max(0, recoil - dt * 0.12);
  shake = Math.max(0, shake - dt * 2.5);
  camera.position.set(
    player.pos.x + (Math.random() - 0.5) * shake,
    player.pos.y + player.eye + bob + (Math.random() - 0.5) * shake,
    player.pos.z + (Math.random() - 0.5) * shake,
  );
  camera.rotation.set(player.pitch + recoil, player.yaw, 0);

  const targetFov = zoomed ? ZOOM_FOV : BASE_FOV;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 14);
    camera.updateProjectionMatrix();
  }
  $('scope').classList.toggle('on', zoomed && camera.fov < 40);

  hurtFlash = Math.max(0, hurtFlash - dt * 1.6);
  $('vignette').style.opacity = Math.max(hurtFlash, player.hp < 30 ? 0.35 + Math.sin(time * 6) * 0.1 : 0).toFixed(3);
}

function damagePlayer(amount) {
  if (state !== 'playing') return;
  player.hp = Math.max(0, player.hp - amount);
  hurtFlash = Math.min(1, hurtFlash + 0.5 + amount / 40);
  shake = Math.min(1.2, shake + 0.5);
  sfx.hurt();
  if (player.hp <= 0) gameOver();
}

// ---------------------------------------------------------------- Weapons
function isZoomed() { return rightDown && weapons[current]?.zoom && reloadTimer <= 0 && switchAnim <= 0; }

function switchWeapon(i) {
  if (i === current || !weapons[i]) return;
  current = i; reloadTimer = 0; switchAnim = 0.3; cooldown = Math.max(cooldown, 0.25);
  viewmodels.forEach((v, j) => { v.group.visible = j === current; });
}

function startReload() {
  const w = weapons[current];
  if (reloadTimer > 0 || w.mag >= w.magSize || w.reserve <= 0) return;
  reloadTimer = w.reload;
  sfx.reload();
}

const raycaster = new THREE.Raycaster();
const tracerGeo = new THREE.CylinderGeometry(0.09, 0.09, 1, 6, 1, true);
const particleGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6);

function fire() {
  const w = weapons[current];
  if (w.mag <= 0) { sfx.empty(); startReload(); cooldown = 0.25; return; }
  w.mag--; shots++;
  cooldown = w.rate;
  kickAnim = 1;
  recoil += w.kick;
  if (w.sound === 'twang') sfx.twang(); else sfx.click();

  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  const spread = isZoomed() ? 0 : w.spread * (player.onGround ? 1 : 2);
  if (spread > 0) {
    dir.x += (Math.random() - 0.5) * 2 * spread;
    dir.y += (Math.random() - 0.5) * 2 * spread;
    dir.z += (Math.random() - 0.5) * 2 * spread;
    dir.normalize();
  }
  raycaster.set(camera.position, dir);
  raycaster.far = 1500;
  const targets = world.solids.slice();
  for (const e of enemies) for (const m of e.model.hitMeshes) targets.push(m);
  const hit = raycaster.intersectObjects(targets, false)[0];
  const end = hit ? hit.point.clone() : camera.position.clone().addScaledVector(dir, 1500);

  if (hit && hit.object.userData.enemy) {
    const e = hit.object.userData.enemy;
    hits++;
    const killed = damageEnemy(e, w.dmg);
    hitMarker(killed);
    burst(hit.point, 0xffd23f, 6);
  } else if (hit) {
    burst(hit.point, 0xe8dcc0, 4);
  }

  // Tracer from the gun's muzzle
  const vm = viewmodels[current];
  vm.muzzle.updateWorldMatrix(true, false);
  const start = new THREE.Vector3().setFromMatrixPosition(vm.muzzle.matrixWorld);
  camera.updateMatrixWorld();
  camera.localToWorld(start);
  addTracer(start, end, w.tracer);
}

function addTracer(a, b, color) {
  const len = a.distanceTo(b);
  if (len < 0.5) return;
  const mesh = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
  mesh.position.copy(a).lerp(b, 0.5);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(UP, tmpV.copy(b).sub(a).normalize());
  scene.add(mesh);
  tracers.push({ mesh, life: 0.09, max: 0.09 });
}

function burst(point, color, n) {
  for (let i = 0; i < n; i++) {
    const mesh = new THREE.Mesh(particleGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
    mesh.position.copy(point);
    scene.add(mesh);
    particles.push({ mesh, vel: new THREE.Vector3(rand(-30, 30), rand(10, 50), rand(-30, 30)), life: rand(0.3, 0.55) });
  }
}

function updateWeapons(dt) {
  const w = weapons[current];
  cooldown -= dt;
  switchAnim = Math.max(0, switchAnim - dt);
  if (reloadTimer > 0) {
    reloadTimer -= dt;
    if (reloadTimer <= 0) {
      const take = Math.min(w.magSize - w.mag, w.reserve);
      w.mag += take; w.reserve -= take; reloadTimer = 0;
    }
  }
  pendingShot = Math.max(0, pendingShot - dt);
  const wantFire = w.auto ? mouseDown : pendingShot > 0;
  if (wantFire && cooldown <= 0 && reloadTimer <= 0 && switchAnim <= 0) {
    pendingShot = 0;
    fire();
  }
  if (w.mag === 0 && reloadTimer <= 0 && w.reserve > 0 && cooldown <= 0) startReload();

  // Viewmodel animation
  const vm = viewmodels[current];
  kickAnim = Math.max(0, kickAnim - dt * 9);
  const zoomed = isZoomed();
  const basePos = zoomed ? vm.aim : vm.base;
  const moving = player.onGround && (Math.abs(player.vel.x) + Math.abs(player.vel.z)) > 5;
  const bx = moving ? Math.cos(bobT * 0.5) * 0.012 : 0;
  const by = moving ? Math.abs(Math.sin(bobT * 0.5)) * 0.012 : 0;
  const reloadDip = reloadTimer > 0 ? Math.sin((1 - reloadTimer / w.reload) * Math.PI) : 0;
  const switchDip = switchAnim / 0.3;
  const target = tmpV.copy(basePos);
  target.x += bx; target.y += by - reloadDip * 0.18 - switchDip * 0.3;
  target.z += kickAnim * 0.07;
  vm.group.position.lerp(target, Math.min(1, dt * 18));
  vm.group.rotation.x = kickAnim * 0.12 + reloadDip * 0.6;
  vm.group.rotation.z = reloadDip * 0.4;
  if (vm.band) vm.band.visible = !(w.mag === 0 || (cooldown > w.rate * 0.5 && cooldown > 0));
}

// ---------------------------------------------------------------- Enemies
function pickSpawn(list) {
  const far = list.filter(p => p.distanceTo(player.pos) > 120);
  const pool = far.length ? far : list;
  return pool[Math.floor(Math.random() * pool.length)];
}

function spawnEnemy(type) {
  const def = ENEMY_TYPES[type];
  const model = buildEnemyModel(type);
  const sp = pickSpawn(def.fly ? world.spawns.air : world.spawns.ground);
  const scale = 1 + Math.min(0.6, (wave - 1) * 0.06);
  const e = {
    type, def, model, group: model.group,
    hp: def.hp * scale,
    speed: def.speed * (1 + Math.min(0.4, (wave - 1) * 0.035)),
    body: { pos: sp.clone().add(new THREE.Vector3(rand(-6, 6), 0, rand(-6, 6))), vel: new THREE.Vector3(), radius: def.radius, height: def.height, onGround: false },
    shootTimer: def.shootEvery ? rand(...def.shootEvery) + 0.8 : 0,
    losTimer: 0, hasLOS: false,
    strafeDir: Math.random() < 0.5 ? -1 : 1, strafeTimer: rand(1, 3),
    phase: Math.random() * Math.PI * 2, meleeCd: 0, flash: 0, walkT: 0, facing: 0,
  };
  for (const m of model.hitMeshes) m.userData.enemy = e;
  e.group.position.copy(e.body.pos);
  scene.add(e.group);
  enemies.push(e);
  burst(tmpV.copy(e.body.pos).setY(e.body.pos.y + 4), 0xffffff, 8);
  const dist = e.body.pos.distanceTo(player.pos);
  sfx.windup(clamp(1 - dist / 500, 0.15, 1));
}

function damageEnemy(e, dmg) {
  e.hp -= dmg;
  e.flash = 0.1;
  sfx.hit();
  if (e.hp <= 0) { killEnemy(e); return true; }
  return false;
}

function killEnemy(e) {
  const i = enemies.indexOf(e);
  if (i < 0) return;
  enemies.splice(i, 1);
  score += e.def.points;
  kills++;
  sfx.breakToy();
  setFlash(e.model, 0);
  // Toy breaks apart into its pieces
  e.group.updateMatrixWorld(true);
  for (const part of [...e.group.children]) {
    scene.attach(part);
    debris.push({
      obj: part,
      vel: new THREE.Vector3(rand(-45, 45), rand(35, 85), rand(-45, 45)),
      spin: new THREE.Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9)),
      life: rand(1.3, 1.9),
    });
  }
  scene.remove(e.group);
  const dropChance = e.type === 'heavy' ? 1 : 0.28;
  if (Math.random() < dropChance) {
    const kind = player.hp < 50 ? (Math.random() < 0.7 ? 'battery' : 'ammo') : (Math.random() < 0.4 ? 'battery' : 'ammo');
    spawnPickup(kind, e.body.pos.clone().setY(e.body.pos.y + 1));
  }
}

const dartBodyGeo = new THREE.CylinderGeometry(0.55, 0.55, 3.6, 8);
const dartTipGeo = new THREE.CylinderGeometry(0.62, 0.62, 1, 8);
const dartBodyMat = new THREE.MeshStandardMaterial({ color: 0xff8a1f, roughness: 0.9 });
const dartTipMat = new THREE.MeshStandardMaterial({ color: 0x2f7fd1, roughness: 0.6 });
const DART_SPEED = 150;

function fireDart(e, angle = 0) {
  const origin = e.body.pos.clone(); origin.y += e.def.height * 0.62;
  const target = player.pos.clone(); target.y += 6;
  const dist = origin.distanceTo(target);
  target.addScaledVector(player.vel, (dist / DART_SPEED) * 0.45);
  const dir = target.sub(origin).normalize();
  const inacc = 0.03 + dist * 0.00006;
  dir.x += rand(-inacc, inacc); dir.y += rand(-inacc, inacc) * 0.6; dir.z += rand(-inacc, inacc);
  if (angle) dir.applyAxisAngle(UP, angle);
  dir.normalize();
  origin.addScaledVector(dir, e.def.radius + 1.5);
  const mesh = new THREE.Group();
  const b = new THREE.Mesh(dartBodyGeo, dartBodyMat); b.castShadow = true; mesh.add(b);
  const t = new THREE.Mesh(dartTipGeo, dartTipMat); t.position.y = 2.3; mesh.add(t);
  mesh.position.copy(origin);
  mesh.quaternion.setFromUnitVectors(UP, dir);
  scene.add(mesh);
  darts.push({ pos: origin, prev: origin.clone(), vel: dir.multiplyScalar(DART_SPEED), mesh, dmg: e.def.dartDmg, life: 4 });
  sfx.dart(clamp(1 - e.body.pos.distanceTo(player.pos) / 450, 0.1, 1));
}

function updateEnemies(dt) {
  const eyeP = tmpV.set(player.pos.x, player.pos.y + player.eye, player.pos.z).clone();
  const waveRate = 1 - Math.min(0.35, wave * 0.03);

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (!e) continue;
    const d = e.def, p = e.body.pos;
    const dx = player.pos.x - p.x, dz = player.pos.z - p.z;
    const dy = player.pos.y - p.y;
    const hDist = Math.hypot(dx, dz) || 0.001;
    const dist = Math.hypot(hDist, dy);
    const nx = dx / hDist, nz = dz / hDist;

    e.losTimer -= dt;
    if (e.losTimer <= 0) {
      e.losTimer = 0.2 + Math.random() * 0.1;
      const from = { x: p.x, y: p.y + d.height * 0.7, z: p.z };
      e.hasLOS = segmentHitsAny(from, eyeP, world.colliders) === null;
    }
    e.strafeTimer -= dt;
    if (e.strafeTimer <= 0) { e.strafeTimer = rand(1.2, 3); e.strafeDir *= -1; }

    if (d.fly) {
      const t = time * 0.6 + e.phase;
      const tx = player.pos.x + Math.sin(t) * 45, tz = player.pos.z + Math.cos(t) * 45;
      const ty = Math.min(230, player.pos.y + 28 + Math.sin(t * 1.7) * 8);
      const v = new THREE.Vector3(tx - p.x, ty - p.y, tz - p.z);
      const l = v.length();
      if (l > 3) v.multiplyScalar(e.speed / l); else v.set(0, 0, 0);
      e.body.vel.lerp(v, Math.min(1, dt * 2.5));
      moveBody(e.body, world.colliders, dt, { gravity: 0 });
      e.model.parts.rotor.rotation.y += dt * 40;
      e.group.rotation.z = Math.sin(time * 2 + e.phase) * 0.08;
    } else {
      let mx = 0, mz = 0;
      if (e.type === 'roller') { mx = nx; mz = nz; }
      else {
        const [near, far] = d.keepAway;
        if (!e.hasLOS || hDist > far) { mx = nx; mz = nz; }
        else if (hDist < near) { mx = -nx * 0.8; mz = -nz * 0.8; }
        mx += -nz * e.strafeDir * 0.6; mz += nx * e.strafeDir * 0.6;
        const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
      }
      e.body.vel.x = mx * e.speed;
      e.body.vel.z = mz * e.speed;
      const res = moveBody(e.body, world.colliders, dt, { gravity: 300, stepHeight: 3.5 });
      const wantsUp = dy > 8 && hDist < 70 && Math.random() < dt * 1.2;
      if (e.body.onGround && (res.blocked || wantsUp)) e.body.vel.y = e.type === 'roller' ? 95 : 80;
      if (p.y < -50) { scene.remove(e.group); enemies.splice(i, 1); continue; }

      e.walkT += dt * e.speed * 0.35;
      if (e.model.parts.legs) {
        const s = Math.sin(e.walkT) * 0.6;
        e.model.parts.legs[0].rotation.x = s; e.model.parts.legs[1].rotation.x = -s;
        e.model.parts.arms[0].rotation.x = -s * 0.6; e.model.parts.arms[1].rotation.x = s * 0.6;
        e.model.parts.key.rotation.z += dt * 4;
      }
      if (e.model.parts.wheels) for (const w of e.model.parts.wheels) w.rotation.x += dt * e.speed * 0.5;

      if (d.melee) {
        e.meleeCd -= dt;
        if (dist < d.radius + player.radius + 2.5 && Math.abs(dy) < 8 && e.meleeCd <= 0) {
          e.meleeCd = 1;
          damagePlayer(d.melee);
          player.vel.x += nx * 70; player.vel.z += nz * 70; player.vel.y = Math.max(player.vel.y, 40);
          e.body.vel.x = -nx * 40; e.body.vel.z = -nz * 40;
        }
      }
    }

    // Face the player
    const want = Math.atan2(dx, dz);
    let diff = want - e.facing;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    e.facing += diff * Math.min(1, dt * 8);
    e.group.rotation.y = e.facing;
    e.group.position.copy(p);

    // Shoot
    if (d.shootEvery) {
      e.shootTimer -= dt;
      if (e.shootTimer <= 0 && e.hasLOS && dist < d.range) {
        e.shootTimer = rand(...d.shootEvery) * waveRate;
        if (d.spread) for (let s = 0; s < d.spread; s++) fireDart(e, (s - (d.spread - 1) / 2) * 0.12);
        else fireDart(e);
      }
    }

    if (e.flash > 0) { e.flash -= dt; setFlash(e.model, e.flash > 0 ? 1 : 0); }
  }

  // Keep enemies from stacking on each other or the player
  for (let a = 0; a < enemies.length; a++) {
    const A = enemies[a].body;
    for (let b = a + 1; b < enemies.length; b++) {
      const B = enemies[b].body;
      const ddx = B.pos.x - A.pos.x, ddz = B.pos.z - A.pos.z;
      const min = A.radius + B.radius;
      const dd = Math.hypot(ddx, ddz);
      if (dd > 0.001 && dd < min && Math.abs(A.pos.y - B.pos.y) < 10) {
        const push = (min - dd) / 2;
        A.pos.x -= (ddx / dd) * push; A.pos.z -= (ddz / dd) * push;
        B.pos.x += (ddx / dd) * push; B.pos.z += (ddz / dd) * push;
      }
    }
    const ddx = A.pos.x - player.pos.x, ddz = A.pos.z - player.pos.z;
    const dd = Math.hypot(ddx, ddz), min = A.radius + player.radius;
    if (dd > 0.001 && dd < min && Math.abs(A.pos.y - player.pos.y) < 9) {
      A.pos.x += (ddx / dd) * (min - dd); A.pos.z += (ddz / dd) * (min - dd);
    }
    // Hard safety net: never let anything leave the room.
    const lim = ROOM_HALF - A.radius;
    A.pos.x = clamp(A.pos.x, -lim, lim); A.pos.z = clamp(A.pos.z, -lim, lim);
    if (A.pos.y < 0) A.pos.y = 0;
    enemies[a].group.position.copy(A.pos);
  }
}

function updateDarts(dt) {
  const r = player.radius + 0.6;
  for (let i = darts.length - 1; i >= 0; i--) {
    const d = darts[i];
    d.life -= dt;
    d.prev.copy(d.pos);
    d.vel.y -= 22 * dt;
    d.pos.addScaledVector(d.vel, dt);
    const pb = box(player.pos.x - r, player.pos.y, player.pos.z - r, player.pos.x + r, player.pos.y + player.height, player.pos.z + r);
    const tp = segmentBox(d.prev, d.pos, pb);
    const tw = segmentHitsAny(d.prev, d.pos, world.colliders);
    if (tp !== null && (tw === null || tp <= tw)) {
      damagePlayer(d.dmg);
      scene.remove(d.mesh); darts.splice(i, 1);
      continue;
    }
    if (tw !== null || d.life <= 0) {
      const at = tmpV.copy(d.prev).lerp(d.pos, tw ?? 1);
      burst(at, 0xff8a1f, 3);
      scene.remove(d.mesh); darts.splice(i, 1);
      continue;
    }
    d.mesh.position.copy(d.pos);
    d.mesh.quaternion.setFromUnitVectors(UP, tmpV.copy(d.vel).normalize());
  }
}

// ---------------------------------------------------------------- Pickups
function buildPickupMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'battery') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 3.4, 16), new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.4, metalness: 0.3 }));
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 1.8, 16), new THREE.MeshStandardMaterial({ color: 0xd98b2b, roughness: 0.3, metalness: 0.7, emissive: 0x5a2c00, emissiveIntensity: 0.6 }));
    top.position.y = 2.6;
    const nub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.9, roughness: 0.2 }));
    nub.position.y = 3.75;
    g.add(body, top, nub);
    g.rotation.z = 0.25;
  } else {
    const mat = new THREE.MeshStandardMaterial({ color: 0xd27a2c, roughness: 0.9, emissive: 0x4a1d00, emissiveIntensity: 0.5 });
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.32, 8, 20), mat);
      ring.rotation.x = Math.PI / 2; ring.position.y = i * 0.6; ring.rotation.z = i * 0.4;
      g.add(ring);
    }
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function spawnPickup(kind, at) {
  let pos = at;
  if (!pos) {
    const free = world.pickupSpots.filter(s => !pickups.some(p => p.base.distanceTo(s) < 5));
    if (!free.length) return;
    pos = free[Math.floor(Math.random() * free.length)].clone();
  }
  const mesh = buildPickupMesh(kind);
  mesh.position.copy(pos);
  scene.add(mesh);
  pickups.push({ kind, mesh, base: pos.clone(), t: Math.random() * 6, life: at ? 25 : Infinity });
}

function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.t += dt; p.life -= dt;
    p.mesh.position.y = p.base.y + 3 + Math.sin(p.t * 3) * 0.8;
    p.mesh.rotation.y += dt * 2;
    const dx = p.mesh.position.x - player.pos.x;
    const dy = p.mesh.position.y - (player.pos.y + 5);
    const dz = p.mesh.position.z - player.pos.z;
    let taken = false;
    if (dx * dx + dy * dy + dz * dz < 64) {
      if (p.kind === 'battery' && player.hp < player.maxHp) {
        player.hp = Math.min(player.maxHp, player.hp + 30); toast('+30 battery'); taken = true;
      } else if (p.kind === 'ammo') {
        for (const w of weapons) w.reserve = Math.min(w.reserveMax, w.reserve + w.ammoPickup);
        toast('+ammo (rubber bands & paperclips)'); taken = true;
      }
    }
    if (taken) { sfx.pickup(); }
    if (taken || p.life <= 0) { scene.remove(p.mesh); pickups.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- Effects
function updateFx(dt) {
  for (let i = tracers.length - 1; i >= 0; i--) {
    const t = tracers[i]; t.life -= dt;
    t.mesh.material.opacity = Math.max(0, t.life / t.max) * 0.9;
    if (t.life <= 0) { scene.remove(t.mesh); t.mesh.material.dispose(); tracers.splice(i, 1); }
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.life -= dt;
    p.vel.y -= 160 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.material.opacity = Math.max(0, p.life * 2);
    if (p.life <= 0) { scene.remove(p.mesh); p.mesh.material.dispose(); particles.splice(i, 1); }
  }
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i]; d.life -= dt;
    d.vel.y -= 220 * dt;
    d.obj.position.addScaledVector(d.vel, dt);
    if (d.obj.position.y < 0.6) {
      d.obj.position.y = 0.6;
      d.vel.y *= -0.3; d.vel.x *= 0.7; d.vel.z *= 0.7; d.spin.multiplyScalar(0.7);
    }
    d.obj.rotation.x += d.spin.x * dt; d.obj.rotation.y += d.spin.y * dt; d.obj.rotation.z += d.spin.z * dt;
    if (d.life < 0.3) d.obj.scale.multiplyScalar(Math.max(0.01, 1 - dt * 8));
    if (d.life <= 0) { scene.remove(d.obj); debris.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- Waves
function updateWaves(dt) {
  if (!waveActive) {
    waveBreak -= dt;
    if (waveBreak <= 0) nextWave();
    return;
  }
  spawnTimer -= dt;
  const cap = Math.min(14, 5 + wave);
  if (spawnQueue.length && enemies.length < cap && spawnTimer <= 0) {
    spawnEnemy(spawnQueue.shift());
    spawnTimer = Math.max(0.45, 1.4 - wave * 0.06);
  }
  if (!spawnQueue.length && enemies.length === 0) {
    waveActive = false;
    waveBreak = 5;
    const bonus = 250 * wave;
    score += bonus;
    player.hp = Math.min(player.maxHp, player.hp + 15);
    showBanner(`WAVE ${wave} CLEAR<small>+${bonus.toLocaleString()} bonus · +15 battery</small>`, 3);
  }
}

// ---------------------------------------------------------------- HUD
function updateHud() {
  const w = weapons[current];
  $('hud-wave').textContent = wave;
  $('hud-score').textContent = score.toLocaleString();
  $('hud-left').textContent = spawnQueue.length + enemies.length;
  const pct = (player.hp / player.maxHp) * 100;
  const fill = $('health-fill');
  fill.style.width = `${pct}%`;
  fill.classList.toggle('low', pct < 30);
  $('health-num').textContent = Math.ceil(player.hp);
  $('weapon-name').textContent = w.name;
  $('ammo-mag').textContent = reloadTimer > 0 ? '…' : w.mag;
  $('ammo-reserve').textContent = w.reserve;
  $('ammo').classList.toggle('empty', w.mag === 0);
}

// ---------------------------------------------------------------- Main loop
const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;
  if (state === 'playing') {
    elapsed += dt;
    updatePlayer(dt);
    updateWeapons(dt);
    updateWaves(dt);
    updateEnemies(dt);
    updateDarts(dt);
    updatePickups(dt);
    updateFx(dt);
    if (state === 'playing') updateHud();
  } else if (state === 'menu') {
    const t = time * 0.08;
    camera.position.set(Math.sin(t) * 170, 22 + Math.sin(t * 2) * 6, Math.cos(t) * 170);
    camera.lookAt(0, 45, -10);
    if (camera.fov !== BASE_FOV) { camera.fov = BASE_FOV; camera.updateProjectionMatrix(); }
  } else if (state === 'over') {
    updateFx(dt);
  }
  renderer.clear();
  renderer.render(scene, camera);
  if (state === 'playing' || state === 'paused' || state === 'ready') {
    renderer.clearDepth();
    renderer.render(vmScene, vmCamera);
  }
}

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = vmCamera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  vmCamera.updateProjectionMatrix();
});

// Debug hook for automated smoke tests
window.__tiny = {
  get state() { return state; }, get enemies() { return enemies.length; }, get wave() { return wave; },
  get hp() { return player.hp; }, get score() { return score; }, get kills() { return kills; },
  get pos() { return { ...player.pos }; }, hurt: (n) => damagePlayer(n),
  get enemyList() { return enemies.map(e => ({ type: e.type, x: e.body.pos.x, y: e.body.pos.y, z: e.body.pos.z, hp: e.hp })); },
};

frame();
