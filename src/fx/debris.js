// 碎块与被掀飞的汽车：固定容量实例池 + 极简刚体。大块会拖着烟尾落下。
import * as THREE from 'three';
import { pbr } from '../gfx/core.js';
import { LIMITS } from '../config.js';
import { rand } from '../util.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _c = new THREE.Color(), GR = 24;
const TONES = [0x8a857d, 0x6f6a63, 0x9c968c, 0x57534e, 0x77706a, 0x4a4744];

class Bodies {
  constructor(scene, geo, mat, N, fx) {
    this.fx = fx; this.N = N; this.mesh = new THREE.InstancedMesh(geo, mat, N); this.heat = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aHeat', this.heat); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; scene.add(this.mesh);
    this.d = Array.from({ length: N }, () => ({ on: false, q: new THREE.Quaternion(), tr: null })); this.head = 0; _m.makeScale(0, 0, 0); for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, _m); this.mesh.visible = false;
  }
  put(x, y, z, vx, vy, vz, sx, sy, sz, hex, life, heat = 0) {
    const i = this.head; this.head = (i + 1) % this.N; const d = this.d[i]; if (d.tr) { this.fx.smokeTrails.end(d.tr); d.tr = null; } Object.assign(d, { on: true, rest: false, x, y, z, vx, vy, vz, sx, sy, sz, life, heat, big: Math.max(sx, sy, sz) }); const w = 7 / (1 + d.big * 0.35); d.wx = rand(-w, w); d.wy = rand(-w, w); d.wz = rand(-w, w); d.q.set(rand(-1, 1), rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); _c.set(hex).toArray(this.mesh.instanceColor.array, i * 3); this.cd = true; return d;
  }
  update(dt) {
    let any = false; const H = this.heat.array, fx = this.fx;
    for (let i = 0; i < this.N; i++) {
      const d = this.d[i]; if (!d.on) continue; any = true; d.life -= dt; d.heat = Math.max(0, d.heat - dt * 0.35);
      if (!d.rest) {
        d.vy -= GR * dt; const dr = Math.exp(-dt * 0.12); d.vx *= dr; d.vz *= dr; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; const w = Math.hypot(d.wx, d.wy, d.wz); if (w > 0.05) d.q.premultiply(_q.setFromAxisAngle(_a.set(d.wx / w, d.wy / w, d.wz / w), w * dt));
        const fl = d.sy * 0.32; if (d.y < fl) { if (fx.city?.isSea(d.x, d.z)) { if (d.big > 2 && Math.random() < 0.5) fx.splash({ x: d.x, y: 0, z: d.z }, d.big * 1.3); d.on = false; } d.y = fl; if (d.vy < -9) { if (d.big > 2.4 && d.vy < -20 && Math.random() < 0.4) fx.dust(d, d.big * 1.5, 1); d.vy *= -0.26; d.vx *= 0.6; d.vz *= 0.6; d.wx *= 0.6; d.wy *= 0.6; d.wz *= 0.6; } else { d.rest = true; d.vx = d.vy = d.vz = 0; } }
        if (d.tr) { if (d.rest || !d.on) { fx.smokeTrails.end(d.tr); d.tr = null; } else fx.smokeTrails.push(d.tr, d.x, d.y, d.z); }
      }
      let s = d.life < 0.9 ? Math.max(0, d.life / 0.9) : 1; if (d.life <= 0) d.on = false; if (!d.on) { s = 0; if (d.tr) { fx.smokeTrails.end(d.tr); d.tr = null; } }
      _m.compose(_p.set(d.x, d.y, d.z), d.q, _s.set(d.sx * s, d.sy * s, d.sz * s)); this.mesh.setMatrixAt(i, _m); H[i] = d.heat;
    }
    if (any || this.was) { this.mesh.instanceMatrix.needsUpdate = true; this.heat.needsUpdate = true; if (this.cd) { this.mesh.instanceColor.needsUpdate = true; this.cd = false; } } this.was = any; this.mesh.visible = any;
  }
  clear() { for (const d of this.d) if (d.on) d.life = Math.min(d.life, 0.25); }
}

export class Debris {
  constructor(scene, fx) {
    this.fx = fx; const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2).toNonIndexed(), P = g.attributes.position, h = (x, y, z) => { const s = Math.sin(x * 91.7 + y * 47.3 + z * 17.9) * 4375.5; return s - Math.floor(s); };
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.62 + 0.62 * h(x, y, z); P.setXYZ(i, x * k, y * (0.62 + 0.62 * h(y, z, x)), z * (0.62 + 0.62 * h(z, x, y))); } g.deleteAttribute('uv'); g.computeVertexNormals();
    this.b = new Bodies(scene, g, pbr({ key: 'debris', rough: 0.93, vertPars: 'attribute float aHeat; varying float vH; varying vec3 vL;', vertMain: 'vH = aHeat; vL = position*vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));', fragPars: 'varying float vH; varying vec3 vL;', fragColor: '{ float a = texture2D(uNoise, vL.xy*0.13 + vL.z*0.17).r, b = texture2D(uNoise, vL.zy*0.41 + vL.x*0.29).g; diffuseColor.rgb *= (0.55 + 0.6*a)*(0.7 + 0.5*b); mE = vec3(5.0,1.2,0.18)*smoothstep(0.52, 0.74, a*0.6 + b*0.4)*vH*vH; }' }), LIMITS.debris, fx);
    const box = (w, hh, d, y, z, c) => { const q = new THREE.BoxGeometry(w, hh, d).translate(0, y, z).toNonIndexed(); q.deleteAttribute('uv'); const n = q.attributes.position.count; q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(c), 3)); return q; }, L = [box(1.8, 0.62, 4.4, 0, 0, 1), box(1.55, 0.55, 2.3, 0.55, -0.2, 0.05), box(1.72, 0.4, 0.7, -0.3, 1.35, 0.05), box(1.72, 0.4, 0.7, -0.3, -1.35, 0.05)], cg = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) { const n = L.reduce((s, q) => s + q.attributes[k].array.length, 0), a = new Float32Array(n); let o = 0; for (const q of L) { a.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } cg.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
    this.cars = new Bodies(scene, cg, pbr({ key: 'wreck', vertexColors: true, rough: 0.4, metal: 0.4 }), 90, fx);
  }
  spawn(x, y, z, vx, vy, vz, size, hex, heat = 0, smoke = 0, metal = false) { const m = metal ? [rand(0.12, 0.3), rand(1.6, 3.4), rand(0.12, 0.3)] : [rand(0.6, 1.3), rand(0.4, 1), rand(0.6, 1.3)]; const d = this.b.put(x, y, z, vx, vy, vz, size * m[0], size * m[1], size * m[2], hex, rand(6, 13), heat); if (smoke) d.tr = this.fx.smokeTrails.create({ width: size * 0.35, grow: size * 1.1 + 1.6, color: [0.24, 0.22, 0.21], life: 1.7, minDist: 3 }); return d; }
  spawnCell(x, y, z, vx, vy, vz, n, heat) { const c = (v) => Math.max(-120, Math.min(120, v)); for (let i = 0; i < n; i++) { const big = Math.random() < 0.22; this.spawn(x + rand(-3, 3), y + rand(-3, 3), z + rand(-3, 3), c(vx) + rand(-12, 12), c(vy) + rand(-4, 16), c(vz) + rand(-12, 12), big ? rand(2.6, 5.2) : rand(0.7, 2.4), TONES[(Math.random() * 6) | 0], heat ? rand(0.4, 1) : 0, heat && Math.random() < 0.05 ? 1 : 0); } }
  car(c, p, k) { const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz) + 4, f = k * 60 / (1 + d * 0.02), col = c.c < 0.3 ? 0xc9c9c6 : c.c < 0.5 ? 0x15161a : c.c < 0.7 ? 0x6b6e72 : c.c < 0.84 ? 0x1b2b4a : 0x7a1a15; this.cars.put(c.x, c.y + 1, c.z, dx / d * f + rand(-6, 6), rand(0.4, 1) * f * 0.8 + 6, dz / d * f + rand(-6, 6), 1, 1, 1, col, rand(8, 14), 0); }
  update(dt) { this.b.update(dt); this.cars.update(dt); }
  clear() { this.b.clear(); this.cars.clear(); }
}
