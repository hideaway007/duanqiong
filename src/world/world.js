// 组装整个东京：天空、太阳、地图、道路、建筑、地标、街景。分步构建，让载入进度条能刷新。
import * as THREE from 'three';
import { SUN } from '../gfx/core.js';
import { Sky } from '../gfx/sky.js';
import { loadMap } from './map.js';
import { City } from './city.js';
import { makeGround, DamageMap } from './ground.js';
import { Ocean } from './ocean.js';
import { Roads, Traffic, cullPoints } from './roads.js';
import { Landmarks } from './landmarks.js';
import { Signs, Trees } from './streetlife.js';

const SH = 900, SM = 4096, SV = 1536;
export class World {
  async build(renderer, scene, fxScene, fx, step) {
    this.sky = new Sky(renderer, scene); await step(0.20); const M = this.M = await loadMap(); await step(0.34); this.roads = new Roads(M); const decks = this.roads.decks(); this.city = new City(scene, M, fx, decks); await step(0.62); this.dmg = new DamageMap(renderer, M); const gr = makeGround(scene, M); this.ocean = new Ocean(renderer, scene, M, gr.userData.maps, this.sky.rt.texture); this.roads.build(scene); this.roads.lights(fxScene, this.city); await step(0.72); this.traffic = new Traffic(scene, fxScene, this.roads); this.landmarks = new Landmarks(scene, M, this.roads, fx, this.city); await step(0.80); this.signs = new Signs(scene, this.city); this.trees = new Trees(scene, M, this.city, this.roads); await step(0.86);
    const s = this.sun = new THREE.DirectionalLight(0xff8a3a, 5.6); s.castShadow = true; s.shadow.mapSize.set(SM, SV); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.9; const c = s.shadow.camera; c.left = -SH; c.right = SH; c.bottom = -150; c.top = 440; c.near = 10; c.far = 3900; scene.add(s, s.target); this.tick = 0; return this;
  }
  update(dt, cam, dir, renderer, q = 1) {
    // 阴影相机按纹素对齐跟随，避免边缘闪动；每三帧更新一次
    const t = this.sun.target.position, st = SH * 2 / SM * 16, h = Math.hypot(dir.x, dir.z) || 1; if (this.tick++ % 3 === 0) { t.set(Math.round((cam.x + dir.x / h * 520) / st) * st, 0, Math.round((cam.z + dir.z / h * 520) / st) * st); this.sun.position.copy(t).addScaledVector(SUN, 2500); renderer.shadowMap.needsUpdate = true; }
    const far = 5200 + Math.min(3000, cam.y * 4); cullPoints(this.roads.pts, cam, far); cullPoints(this.traffic.pts, cam, far); this.city.lod(cam, q); this.traffic.update(cam); this.trees.update(cam); this.dmg.flush(dt);
  }
  rebuild() { this.city.rebuild(); this.landmarks.reset(); this.traffic.reset(); this.dmg.clear(); }
}
