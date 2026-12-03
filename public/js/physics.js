// Pure collision helpers (no Three.js dependency) so they can be unit-tested in Node.
// World units are centimetres. Bodies are upright boxes: pos is the centre of the feet.

export const EPS = 1e-4;

export function box(x0, y0, z0, x1, y1, z1) {
  return {
    min: { x: Math.min(x0, x1), y: Math.min(y0, y1), z: Math.min(z0, z1) },
    max: { x: Math.max(x0, x1), y: Math.max(y0, y1), z: Math.max(z0, z1) },
  };
}

function overlaps(x, y, z, r, h, b) {
  return (
    x + r > b.min.x + EPS && x - r < b.max.x - EPS &&
    y + h > b.min.y + EPS && y < b.max.y - EPS &&
    z + r > b.min.z + EPS && z - r < b.max.z - EPS
  );
}

export function bodyOverlapsAny(x, y, z, r, h, colliders) {
  for (const b of colliders) if (overlaps(x, y, z, r, h, b)) return true;
  return false;
}

/**
 * Move a body through static AABB colliders, resolving one axis at a time.
 * body: { pos:{x,y,z}, vel:{x,y,z}, radius, height, onGround }
 * opts: { gravity = 300, stepHeight = 0 }
 * Returns { blocked } — true if horizontal movement hit something it couldn't step onto.
 */
export function moveBody(body, colliders, dt, opts = {}) {
  const gravity = opts.gravity ?? 300;
  const stepHeight = opts.stepHeight ?? 0;
  const { pos, vel, radius: r, height: h } = body;

  vel.y -= gravity * dt;

  const dx = vel.x * dt, dy = vel.y * dt, dz = vel.z * dt;
  const maxMove = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
  const steps = Math.max(1, Math.ceil(maxMove / (r * 0.5)));
  const wasGround = body.onGround;
  body.onGround = false;
  let blocked = false;

  for (let s = 0; s < steps; s++) {
    // --- Y
    const prevY = pos.y;
    pos.y += dy / steps;
    for (const b of colliders) {
      if (!overlaps(pos.x, pos.y, pos.z, r, h, b)) continue;
      if (dy <= 0 && prevY >= b.max.y - 0.01) { pos.y = b.max.y; body.onGround = true; vel.y = 0; }
      else if (dy > 0 && prevY + h <= b.min.y + 0.01) { pos.y = b.min.y - h; vel.y = 0; }
      // Otherwise we were already overlapping sideways; the horizontal passes resolve it.
    }

    // --- X then Z
    for (const axis of ['x', 'z']) {
      const d = (axis === 'x' ? dx : dz) / steps;
      const prev = pos[axis];
      pos[axis] += d;
      for (const b of colliders) {
        if (!overlaps(pos.x, pos.y, pos.z, r, h, b)) continue;
        const rise = b.max.y - pos.y;
        const canStep = stepHeight > 0 && (body.onGround || wasGround) &&
          rise > 0 && rise <= stepHeight &&
          !bodyOverlapsAny(pos.x, b.max.y + EPS * 2, pos.z, r, h, colliders);
        if (canStep) {
          pos.y = b.max.y;
          body.onGround = true;
        } else {
          // Push back to the side we came from; if we were already inside, take the shortest way out.
          let toMin;
          if (prev + r <= b.min[axis] + 0.01) toMin = true;
          else if (prev - r >= b.max[axis] - 0.01) toMin = false;
          else toMin = (pos[axis] + r - b.min[axis]) < (b.max[axis] - (pos[axis] - r));
          pos[axis] = toMin ? b.min[axis] - r : b.max[axis] + r;
          blocked = true;
        }
      }
    }
  }
  return { blocked };
}

/** Segment p0→p1 against an AABB (slab method). Returns t in [0,1] of first contact, or null. */
export function segmentBox(p0, p1, b, pad = 0) {
  let tmin = 0, tmax = 1;
  for (const a of ['x', 'y', 'z']) {
    const d = p1[a] - p0[a];
    const lo = b.min[a] - pad, hi = b.max[a] + pad;
    if (Math.abs(d) < 1e-9) {
      if (p0[a] < lo || p0[a] > hi) return null;
    } else {
      let t1 = (lo - p0[a]) / d, t2 = (hi - p0[a]) / d;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}

/** Nearest hit t along p0→p1 against any collider, or null. */
export function segmentHitsAny(p0, p1, colliders) {
  let best = null;
  for (const b of colliders) {
    const t = segmentBox(p0, p1, b);
    if (t !== null && (best === null || t < best)) best = t;
  }
  return best;
}
