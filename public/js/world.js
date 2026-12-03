// Builds the giant kitchen / living room. 1 unit = 1 cm. The player is a ~10 cm toy soldier.
import * as THREE from 'three';
import { box } from './physics.js';

// Deterministic random so the level looks the same every run.
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  return t;
}

const std = (color, rough = 0.7, metal = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

export function buildWorld(scene) {
  const rnd = mulberry32(1337);
  const colliders = [];
  const solids = []; // meshes the player's shots can hit

  function addBox(x0, y0, z0, x1, y1, z1, mat, opts = {}) {
    const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0;
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = opts.cast ?? true;
    m.receiveShadow = true;
    scene.add(m);
    if (opts.collide !== false) colliders.push(box(x0, y0, z0, x1, y1, z1));
    if (opts.solid !== false) solids.push(m);
    return m;
  }

  function addCylinder(x, y0, z, r, h, mat, opts = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, opts.segments ?? 24), mat);
    m.position.set(x, y0 + h / 2, z);
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
    if (opts.collide !== false) colliders.push(box(x - r, y0, z - r, x + r, y0 + h, z + r));
    if (opts.solid !== false) solids.push(m);
    return m;
  }

  // ---------- Textures & materials
  const floorTex = canvasTexture(512, 512, (g, w, h) => {
    const rows = 4, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -((r * 173) % 300);
      while (x < w) {
        const len = 260 + ((r * 97 + x) % 140);
        const shade = 120 + Math.floor(Math.random() * 40);
        g.fillStyle = `rgb(${shade + 50},${shade + 5},${shade - 45})`;
        g.fillRect(x, r * rh, len, rh);
        g.strokeStyle = 'rgba(60,35,15,0.25)';
        for (let i = 0; i < 6; i++) {
          g.beginPath();
          const yy = r * rh + 8 + Math.random() * (rh - 16);
          g.moveTo(x, yy);
          g.bezierCurveTo(x + len * 0.3, yy + 6, x + len * 0.6, yy - 6, x + len, yy);
          g.stroke();
        }
        g.fillStyle = 'rgba(40,22,8,0.7)';
        g.fillRect(x, r * rh, 3, rh);
        x += len;
      }
      g.fillStyle = 'rgba(40,22,8,0.7)';
      g.fillRect(0, r * rh, w, 3);
    }
  }, [5, 5]);

  const wallTex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#efe4c9'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9d8b6';
    for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 28, h);
    g.fillStyle = 'rgba(160,120,90,0.35)';
    for (let y = 16; y < h; y += 32) for (let x = 46; x < w; x += 64) {
      g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
    }
  }, [10, 2]);

  const rugTex = canvasTexture(512, 320, (g, w, h) => {
    g.fillStyle = '#7d2e2e'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e3c27a'; g.lineWidth = 10; g.strokeRect(18, 18, w - 36, h - 36);
    g.strokeStyle = '#2f4f6f'; g.lineWidth = 6; g.strokeRect(40, 40, w - 80, h - 80);
    g.fillStyle = '#e3c27a';
    for (let i = 0; i < 5; i++) {
      g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 4);
      const s = 90 - i * 18; g.globalAlpha = 0.25 + i * 0.15;
      g.fillRect(-s / 2, -s / 2, s, s); g.restore();
    }
  });

  const wood = std(0xa8713f, 0.6);
  const woodDark = std(0x6e4526, 0.65);
  const chairRed = std(0xb83b32, 0.5);
  const white = std(0xf1ede4, 0.4);
  const steel = std(0xc4c8cc, 0.3, 0.7);
  const counterTop = std(0x5e6670, 0.35, 0.1);
  const couchFab = std(0x3e6d8c, 0.95);
  const couchCush = std(0x4f82a3, 0.95);
  const pillowMat = std(0xe2b33c, 0.95);
  const pillowMat2 = std(0xd45d79, 0.95);
  const bookColors = [0xb23a48, 0x2d6a8e, 0xe0a526, 0x3f7d4e, 0x6b4c9a, 0xd9693b, 0x1f3b5a, 0x8a8a3c];
  const bookMats = bookColors.map(c => std(c, 0.8));
  const pageMat = std(0xf3ecd6, 0.9);

  // ---------- Room shell: 6 m x 6 m, 2.6 m ceiling
  const R = 300, H = 260;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor); solids.push(floor);
  colliders.push(box(-R, -40, -R, R, 0, R));

  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
  const walls = [
    { p: [0, H / 2, -R], r: 0 }, { p: [0, H / 2, R], r: Math.PI },
    { p: [-R, H / 2, 0], r: Math.PI / 2 }, { p: [R, H / 2, 0], r: -Math.PI / 2 },
  ];
  for (const w of walls) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, H), wallMat);
    m.position.set(...w.p); m.rotation.y = w.r; m.receiveShadow = true; scene.add(m); solids.push(m);
  }
  colliders.push(box(-R - 20, 0, -R - 20, R + 20, H + 200, -R));
  colliders.push(box(-R - 20, 0, R, R + 20, H + 200, R + 20));
  colliders.push(box(-R - 20, 0, -R, -R, H + 200, R));
  colliders.push(box(R, 0, -R, R + 20, H + 200, R));
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), std(0xf4efe6, 1));
  ceiling.rotation.x = Math.PI / 2; ceiling.position.y = H; scene.add(ceiling);
  colliders.push(box(-R, H, -R, R, H + 40, R));

  // Baseboards
  const baseMat = std(0xf6f2ea, 0.5);
  addBox(-R, 0, -R, R, 9, -R + 1.5, baseMat, { collide: false, cast: false });
  addBox(-R, 0, R - 1.5, R, 9, R, baseMat, { collide: false, cast: false });
  addBox(-R, 0, -R, -R + 1.5, 9, R, baseMat, { collide: false, cast: false });
  addBox(R - 1.5, 0, -R, R, 9, R, baseMat, { collide: false, cast: false });

  // Rug (visual only)
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(240, 150), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(-60, 0.15, 170); rug.receiveShadow = true; scene.add(rug);

  // ---------- Kitchen table (top at 75 cm)
  addBox(-60, 71, -60, 60, 75, 20, wood);
  for (const [lx, lz] of [[-58, -58], [52, -58], [-58, 14], [52, 14]]) addBox(lx, 0, lz, lx + 6, 71, lz + 6, woodDark);
  // Table-top props
  const cerealTex = canvasTexture(256, 384, (g, w, h) => {
    g.fillStyle = '#f2c230'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d6372b'; g.fillRect(0, 0, w, 90);
    g.fillStyle = '#fff'; g.font = 'bold 54px Trebuchet MS, sans-serif'; g.textAlign = 'center';
    g.fillText('TOY-O’S', w / 2, 64);
    g.fillStyle = '#8a4b1c';
    for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(40 + (i * 53) % 180, 150 + Math.floor(i / 4) * 55, 20, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#d6372b'; g.font = 'bold 26px Trebuchet MS, sans-serif'; g.fillText('NOW WITH MORE CRUNCH', w / 2, h - 28);
  });
  const cerealMat = new THREE.MeshStandardMaterial({ map: cerealTex, roughness: 0.7 });
  addBox(30, 75, -52, 48, 113, -40, [std(0xd6372b), std(0xd6372b), std(0xd6372b), std(0xd6372b), cerealMat, cerealMat]);
  const mugMat = std(0x2f7fb8, 0.35);
  addCylinder(-34, 75, -2, 6, 11, mugMat);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.9, 10, 20), mugMat);
  handle.position.set(-27.6, 81, -2); handle.rotation.y = Math.PI / 2; handle.castShadow = true; scene.add(handle);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(13, 11, 0.8, 32), white);
  plate.position.set(0, 75.4, -30); plate.receiveShadow = true; scene.add(plate);
  addCylinder(-12, 75, -48, 2.2, 8, std(0xeeeeee, 0.3), { segments: 12 }); // salt shaker

  // ---------- Chair (seat at 45) facing the table
  addBox(-20, 41, 26, 20, 45, 66, chairRed);
  for (const [lx, lz] of [[-19, 27], [15, 27], [-19, 61], [15, 61]]) addBox(lx, 0, lz, lx + 4, 41, lz + 4, chairRed);
  addBox(-20, 45, 63, 20, 95, 66, chairRed);

  // Book stacks: the route from the floor, onto the chair, onto the table.
  function bookStack(x0, z0, x1, z1, y0, top) {
    colliders.push(box(x0, y0, z0, x1, top, z1));
    let y = y0;
    while (y < top - 0.01) {
      const t = Math.min(top - y, 2.5 + rnd() * 1.5);
      const jx = (rnd() - 0.5) * 1.2, jz = (rnd() - 0.5) * 1.2;
      const mat = bookMats[Math.floor(rnd() * bookMats.length)];
      addBox(x0 + 0.4 + jx, y, z0 + 0.4 + jz, x1 - 0.4 + jx, y + t, z1 - 0.4 + jz, mat, { collide: false });
      addBox(x0 + 0.2 + jx, y + 0.3, z0 + 0.2 + jz, x1 - 0.8 + jx, y + t - 0.3, z1 - 0.8 + jz, pageMat, { collide: false, solid: false, cast: false });
      y += t;
    }
  }
  bookStack(45, 32, 57, 48, 0, 11);
  bookStack(33, 32, 45, 48, 0, 22);
  bookStack(21, 32, 33, 48, 0, 33);
  bookStack(-18, 36, -2, 50, 45, 56);
  bookStack(-18, 27, -2, 35, 45, 67);

  // ---------- Kitchen counter, fridge, window (back wall, z = -300)
  addBox(-150, 0, -300, 150, 86, -242, std(0xe9e2d0, 0.6));
  addBox(-152, 86, -300, 152, 90, -236, counterTop);
  for (let x = -145; x < 150; x += 50) {
    addBox(x, 10, -242, x + 46, 80, -241.2, std(0xf4eedf, 0.5), { collide: false, cast: false, solid: false });
    addBox(x + 38, 40, -241.2, x + 41, 52, -240, steel, { collide: false, solid: false });
  }
  addBox(-80, 90, -285, -50, 108, -265, steel); // toaster
  addBox(160, 0, -300, 240, 200, -230, white); // fridge
  addBox(232, 110, -230, 235, 160, -227, steel, { collide: false });
  addBox(232, 40, -230, 235, 90, -227, steel, { collide: false });
  const windowMat = new THREE.MeshStandardMaterial({ color: 0xcfe6ff, emissive: 0xbfdcff, emissiveIntensity: 1.2 });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(200, 100), windowMat);
  win.position.set(0, 170, -299.4); scene.add(win);
  addBox(-104, 118, -300, 104, 122, -296, white, { collide: false });
  addBox(-104, 218, -300, 104, 222, -296, white, { collide: false });
  addBox(-2, 120, -300, 2, 220, -297, white, { collide: false });

  // ---------- Couch (left wall), seat at 35
  addBox(-290, 0, -100, -212, 28, 100, couchFab);
  addBox(-300, 0, -100, -272, 72, 100, couchFab);
  addBox(-300, 0, -108, -205, 48, -96, couchFab);
  addBox(-300, 0, 96, -205, 48, 108, couchFab);
  for (const [z0, z1] of [[-96, -33], [-32, 31], [32, 95]]) addBox(-272, 28, z0, -214, 35, z1, couchCush);
  addBox(-200, 0, -12, -178, 12, 14, pillowMat);
  addBox(-207, 12, -10, -193, 24, 12, pillowMat2);

  // ---------- Bookshelf (right wall), first shelf at 45
  const shelfWood = std(0x8b5a2b, 0.6);
  addBox(260, 0, -202, 300, 180, -200, shelfWood);
  addBox(260, 0, -100, 300, 180, -98, shelfWood);
  addBox(298, 0, -200, 300, 180, -100, shelfWood);
  for (const y of [0, 42, 87, 132, 177]) addBox(260, y, -200, 300, y + 3, -100, shelfWood);
  for (const shelfY of [45, 90, 135]) {
    let z = -199;
    const stopAt = shelfY === 45 ? -172 : -101;
    while (z < stopAt) {
      const t = 3 + rnd() * 3, hh = 24 + rnd() * 14;
      addBox(266 + rnd() * 4, shelfY, z, 297, shelfY + hh, z + t, bookMats[Math.floor(rnd() * bookMats.length)], { collide: shelfY === 45 });
      z += t + 0.3;
    }
  }

  // ---------- Toy blocks
  const letters = ['A', 'B', 'C', '1', '2', '3', 'T', 'O', 'Y'];
  const blockColors = ['#d9443b', '#2f7fd1', '#f2bd2c', '#3aa35b', '#8e4fc4'];
  const blockMatCache = new Map();
  function blockMat() {
    const L = letters[Math.floor(rnd() * letters.length)];
    const C = blockColors[Math.floor(rnd() * blockColors.length)];
    const key = L + C;
    if (!blockMatCache.has(key)) {
      const tex = canvasTexture(128, 128, (g, w, h) => {
        g.fillStyle = '#f3e7cc'; g.fillRect(0, 0, w, h);
        g.fillStyle = C; g.fillRect(10, 10, w - 20, h - 20);
        g.fillStyle = '#f3e7cc'; g.font = 'bold 84px Trebuchet MS, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(L, w / 2, h / 2 + 4);
      });
      blockMatCache.set(key, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
    }
    return blockMatCache.get(key);
  }
  const S = 12;
  function block(x, z, level = 0) { addBox(x, level * S, z, x + S, (level + 1) * S, z + S, blockMat()); }
  function tower(x, z, n) { for (let i = 0; i < n; i++) block(x, z, i); }
  // Staircase up to the bookshelf
  tower(222, -160, 1); tower(234, -160, 2); tower(246, -160, 3);
  // Steps next to the shoebox
  tower(172, 84, 1); tower(172, 96, 2);
  // Scattered cover
  for (const [x, z, n] of [[-66, 96, 1], [-54, 96, 2], [-110, 34, 1], [56, 146, 1], [-36, -128, 2], [146, -66, 1], [86, -150, 1], [-156, 136, 1], [24, 214, 2], [-100, -170, 1], [120, 230, 1]]) tower(x, z, n);

  // ---------- Shoebox fort (lid at 31)
  addBox(100, 0, 70, 170, 27, 110, std(0xd7c3a0, 0.85));
  addBox(99, 27, 69, 171, 31, 111, std(0x2c2c2c, 0.7));

  // ---------- Misc clutter
  const can = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 22, 24), std(0x2a9d8f, 0.3, 0.6));
  can.rotation.z = Math.PI / 2; can.position.set(-160, 6.5, 60); can.castShadow = true; scene.add(can); solids.push(can);
  colliders.push(box(-171, 0, 53.5, -149, 13, 66.5));
  addBox(-150, 0, 220, -90, 42, 270, std(0x9cc3e6, 0.6)); // laundry basket
  addBox(-152, 40, 218, -88, 44, 272, std(0x7fa9cf, 0.6));
  addBox(40, 0, -210, 80, 14, -190, std(0xf2a53c, 0.5)); // toy truck
  addBox(62, 14, -208, 78, 24, -192, std(0xf2a53c, 0.5));
  for (const [wx, wz] of [[46, -211], [46, -189], [72, -211], [72, -189]]) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 3, 16), std(0x222222, 0.8));
    wh.rotation.x = Math.PI / 2; wh.position.set(wx, 4, wz); wh.castShadow = true; scene.add(wh);
  }
  // Lego-style bricks (low enough to walk over)
  const brickCols = [0xd9443b, 0xf2bd2c, 0x2f7fd1, 0x3aa35b];
  for (const [x, z, w, d] of [[-20, 140, 16, 8], [96, 16, 8, 16], [-130, -46, 16, 8], [-200, 180, 16, 8], [180, 160, 8, 16]]) {
    const m = std(brickCols[Math.floor(rnd() * brickCols.length)], 0.35);
    addBox(x, 0, z, x + w, 3.2, z + d, m);
    for (let sx = x + 2; sx < x + w; sx += 4) for (let sz = z + 2; sz < z + d; sz += 4) {
      const stud = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.9, 10), m);
      stud.position.set(sx, 3.65, sz); scene.add(stud);
    }
  }
  // Wall clock & door
  const clock = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 3, 32), white);
  clock.rotation.z = Math.PI / 2; clock.position.set(-298, 190, 160); scene.add(clock);
  addBox(100, 0, 297, 190, 210, 300, std(0x8f6a48, 0.6), { collide: false });

  // ---------- Spawns & pickup spots
  const spawns = {
    ground: [[-250, 250], [250, 250], [0, 280], [-260, -180], [230, 40], [200, -200], [-200, -210], [0, -20]]
      .map(([x, z]) => new THREE.Vector3(x, 1, z)),
    air: [[-200, 140, 200], [200, 150, 200], [200, 140, -150], [-150, 160, -150], [0, 180, 0]]
      .map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  };
  const pickupSpots = [
    [0, 75, -18], [8, 45, 56], [280, 45, -140], [-240, 35, 0], [135, 31, 90],
    [-60, 0, 170], [150, 0, -120], [-180, 0, -60], [60, 0, 240], [-100, 0, -100],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));

  return {
    colliders, solids, spawns, pickupSpots,
    playerStart: new THREE.Vector3(110, 0, 190),
    playerLookAt: new THREE.Vector3(0, 0, -20),
  };
}
