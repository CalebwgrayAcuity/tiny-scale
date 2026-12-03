// Enemy definitions and toy models. Models face +Z with their feet at y = 0.
import * as THREE from 'three';

export const ENEMY_TYPES = {
  walker: { name: 'Wind-up Walker', hp: 4, speed: 22, radius: 3.2, height: 14, points: 100, shootEvery: [1.7, 2.7], dartDmg: 8, range: 320, keepAway: [45, 85] },
  roller: { name: 'Rollbot', hp: 2.5, speed: 64, radius: 3.6, height: 7, points: 75, melee: 12 },
  drone: { name: 'Prop Drone', hp: 2, speed: 40, radius: 4.5, height: 6, points: 150, fly: true, shootEvery: [2.0, 3.0], dartDmg: 6, range: 300 },
  heavy: { name: 'Tin Brute', hp: 22, speed: 15, radius: 6, height: 25, points: 600, shootEvery: [1.3, 1.9], dartDmg: 10, spread: 3, range: 380, keepAway: [60, 120] },
};

const geoCache = new Map();
function boxGeo(w, h, d) {
  const k = `b${w}|${h}|${d}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d));
  return geoCache.get(k);
}
function cylGeo(rt, rb, h, seg = 14) {
  const k = `c${rt}|${rb}|${h}|${seg}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.CylinderGeometry(rt, rb, h, seg));
  return geoCache.get(k);
}
function sphereGeo(r) {
  const k = `s${r}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.SphereGeometry(r, 16, 12));
  return geoCache.get(k);
}

// Materials are created per enemy so each one can flash independently when hit.
function mat(color, { r = 0.45, m = 0.35, e = 0x000000, ei = 1 } = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, emissive: e, emissiveIntensity: ei });
}
function part(geo, material, x, y, z, parent) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildWalker(palette, scale = 1, heavy = false) {
  const g = new THREE.Group();
  const body = mat(palette.body, { m: 0.65, r: 0.3 });
  const trim = mat(palette.trim, { m: 0.5, r: 0.4 });
  const dark = mat(0x2b2b33, { m: 0.4, r: 0.6 });
  const eye = mat(0x111111, { e: palette.eye, ei: 2.2 });

  const legs = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(side * 1.6, 4.5, 0); g.add(hip);
    part(boxGeo(2, 4.5, 2.4), dark, 0, -2.25, 0, hip);
    part(boxGeo(2.3, 0.8, 3.4), trim, 0, -4.1, 0.4, hip);
    legs.push(hip);
  }
  part(boxGeo(7, 6.6, 5), body, 0, 7.8, 0, g);
  part(boxGeo(7.1, 1, 5.1), trim, 0, 8.6, 0, g);
  part(boxGeo(2.4, 1.8, 0.4), eye, 0, 6.6, 2.6, g); // chest dial
  const arms = [];
  for (const side of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(side * 4.3, 10.2, 0); g.add(sh);
    part(boxGeo(1.6, 5, 1.6), body, 0, -2.3, 0, sh);
    part(boxGeo(2, 1.2, 2), trim, 0, -5, 0.3, sh);
    arms.push(sh);
  }
  part(boxGeo(5, 3.6, 4.2), body, 0, 12.9, 0, g);
  for (const side of [-1, 1]) part(boxGeo(1.2, 0.9, 0.3), eye, side * 1.2, 13.3, 2.15, g);
  part(boxGeo(3, 0.5, 0.3), dark, 0, 12, 2.15, g);
  part(cylGeo(0.15, 0.15, 2.2, 6), dark, 0, 15.8, 0, g);
  part(sphereGeo(0.5), trim, 0, 17, 0, g);
  if (heavy) {
    for (const side of [-1, 1]) {
      const tube = part(cylGeo(0.8, 0.8, 5, 12), dark, side * 4.3, 11.8, 0.8, g);
      tube.rotation.x = Math.PI / 2;
    }
  }
  // Wind-up key on the back
  const key = new THREE.Group(); key.position.set(0, 8.2, -2.6); g.add(key);
  const shaft = part(cylGeo(0.35, 0.35, 2, 8), trim, 0, 0, -1, key); shaft.rotation.x = Math.PI / 2;
  part(boxGeo(4, 1.4, 0.4), trim, 0, 0, -2.1, key);
  part(boxGeo(1.4, 4, 0.4), trim, 0, 0, -2.1, key);

  g.scale.setScalar(scale);
  return { group: g, parts: { legs, arms, key } };
}

function buildRoller() {
  const g = new THREE.Group();
  const paint = mat(0xd6402f, { m: 0.4, r: 0.35 });
  const dark = mat(0x222222, { m: 0.2, r: 0.8 });
  const chrome = mat(0xd8dde2, { m: 0.9, r: 0.2 });
  const lamp = mat(0x111111, { e: 0xfff1a8, ei: 2.5 });
  part(boxGeo(6, 3, 8.5), paint, 0, 3.4, 0, g);
  part(boxGeo(4.6, 2.2, 4), mat(0x4aa3d6, { m: 0.2, r: 0.1 }), 0, 6, -0.8, g);
  part(boxGeo(6.4, 1, 1), chrome, 0, 2.6, 4.4, g);
  for (const side of [-1, 1]) part(boxGeo(1.2, 0.9, 0.3), lamp, side * 1.9, 3.9, 4.3, g);
  const spike = part(new THREE.ConeGeometry(0.7, 2, 8), chrome, 0, 3.4, 5.2, g);
  spike.rotation.x = Math.PI / 2;
  const wheels = [];
  for (const [x, z] of [[-3.4, 2.7], [3.4, 2.7], [-3.4, -2.7], [3.4, -2.7]]) {
    const w = new THREE.Group(); w.position.set(x, 1.7, z); g.add(w);
    const tire = part(cylGeo(1.7, 1.7, 1.3, 14), dark, 0, 0, 0, w); tire.rotation.z = Math.PI / 2;
    const hub = part(cylGeo(0.7, 0.7, 1.4, 8), chrome, 0, 0, 0, w); hub.rotation.z = Math.PI / 2;
    wheels.push(w);
  }
  return { group: g, parts: { wheels } };
}

function buildDrone() {
  const g = new THREE.Group();
  const paint = mat(0x3ea35a, { m: 0.3, r: 0.4 });
  const dark = mat(0x2a2a2a, { m: 0.3, r: 0.7 });
  const glass = mat(0x113344, { e: 0x5fd4ff, ei: 1.6, m: 0.1, r: 0.1 });
  const bodyMesh = part(sphereGeo(2.6), paint, 0, 3, 0, g); bodyMesh.scale.set(1, 0.8, 1.35);
  const canopy = part(sphereGeo(1.4), glass, 0, 3.3, 2.4, g); canopy.scale.set(1, 0.8, 0.8);
  part(boxGeo(0.8, 0.8, 6), paint, 0, 3.4, -4.6, g);
  part(boxGeo(0.3, 2.4, 1.2), dark, 0.5, 3.8, -7.4, g);
  part(cylGeo(0.25, 0.25, 1.6, 6), dark, 0, 5.2, 0, g);
  const rotor = new THREE.Group(); rotor.position.set(0, 6, 0); g.add(rotor);
  part(boxGeo(14, 0.2, 0.9), dark, 0, 0, 0, rotor);
  part(boxGeo(0.9, 0.2, 14), dark, 0, 0, 0, rotor);
  for (const side of [-1, 1]) {
    part(boxGeo(0.4, 0.4, 6), dark, side * 2, 0.4, 0, g);
    part(boxGeo(0.3, 1.6, 0.3), dark, side * 2, 1.2, 1.4, g);
    part(boxGeo(0.3, 1.6, 0.3), dark, side * 2, 1.2, -1.4, g);
  }
  return { group: g, parts: { rotor } };
}

export function buildEnemyModel(type) {
  let built;
  if (type === 'walker') built = buildWalker({ body: 0x7fa7c9, trim: 0xd94a3a, eye: 0xffd23f });
  else if (type === 'heavy') built = buildWalker({ body: 0xb8423a, trim: 0xe8c547, eye: 0xff5a2a }, 1.75, true);
  else if (type === 'roller') built = buildRoller();
  else built = buildDrone();

  const hitMeshes = [];
  const mats = new Map();
  built.group.traverse(o => {
    if (o.isMesh) {
      hitMeshes.push(o);
      if (!mats.has(o.material)) mats.set(o.material, { mat: o.material, emissive: o.material.emissive.clone(), intensity: o.material.emissiveIntensity });
    }
  });
  return { group: built.group, parts: built.parts, hitMeshes, mats: [...mats.values()] };
}

/** Briefly flash an enemy white when it's hit. amount: 0..1 */
export function setFlash(model, amount) {
  for (const m of model.mats) {
    if (amount > 0) {
      m.mat.emissive.setRGB(1, 1, 1);
      m.mat.emissiveIntensity = Math.max(m.intensity, amount * 1.5);
    } else {
      m.mat.emissive.copy(m.emissive);
      m.mat.emissiveIntensity = m.intensity;
    }
  }
}
