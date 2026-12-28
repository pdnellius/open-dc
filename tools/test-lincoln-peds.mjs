// Run with node tools/test-lincoln-peds.mjs against the shipped collision mesh.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { meta } from '../landmarks/lincoln.mjs';
import { parseDCB } from '../src/core/dcb.js';
import { Physics } from '../src/core/physics.js';
import peds from '../src/modules/peds.js';

const data = gunzipSync(readFileSync(new URL('../public/data/landmarks/lincoln.c.bin', import.meta.url)));
const { pos, idx } = parseDCB(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)).bufs;
const mesh = new THREE.BufferGeometry();
mesh.setAttribute('position', new THREE.BufferAttribute(pos.array, 3));
mesh.setIndex(new THREE.BufferAttribute(idx.array, 1));
const matrix = new THREE.Matrix4().makeRotationY(Math.PI - meta.front * Math.PI / 180).setPosition(meta.x, meta.y, meta.z);
const physics = new Physics({ colliders: { items: [] }, byName: {} });
const crowd = { ...peds, app: { physics, groundY: () => 6 } };
assert.equal(crowd.footY(meta.x + 30, meta.z), 6);
physics.add('lincoln', { mesh, matrix });
while (physics.busy) physics.update(meta);

function check(depth, side, height) {
  const y = crowd.footY(meta.x + depth, meta.z + side);
  assert.ok(Math.abs(y - (meta.y + height)) < .001, `depth ${depth}, side ${side}: got ${y}, expected ${meta.y + height}`);
}

// Tread centers across all six flights, using the dimensions in landmarks/lincoln.mjs.
for (const [start, end, count, low, high] of [
  [18.45, 23.1, 15, 4.25, 6.6], [28.5, 36, 25, .6, 4.25],
  [46.4, 47.6, 3, .22, .6], [57.6, 59.2, 3, -.32, .22],
  [69.8, 71.4, 4, -1.02, -.32], [81, 85.42, 13, -3.05, -1.02],
]) {
  for (let i = 0; i < count; i++) {
    for (const side of [-5, 0, 5]) check(start + (end - start) * (i + .5) / count, side, high - (high - low) * i / count);
  }
}

// Walk edges 3942 and 3943 cross the hedge strips on the lowest terrace.
check(78.408, -17.68, -1.02);
check(78.862, 16.51, -1.02);
for (const side of [-17.1, 17.1]) {
  check(60, side, -.32);
  check(70, side, -.32);
}
