// 组装整个东京：天空、太阳、地图、道路、建筑、地标、街景。分步构建，让载入进度条能刷新。
import { LITE, load } from '../device.js';
import * as THREE from 'three';
import { G, SUN, aimSun } from '../gfx/core.js';
import { settings } from '../config.js';
import { lerp, smooth } from '../util.js';
import { Sky } from '../gfx/sky.js';
import { loadMap } from './map.js';
import { City } from './city.js';
import { makeGround, DamageMap } from './ground.js';
import { Ocean } from './ocean.js';
import { Roads, Traffic, cullPoints } from './roads.js';
import { Landmarks } from './landmarks.js';
import { Signs, Trees } from './streetlife.js';

// 主光颜色：夕阳、日光、月光
const DUSK = new THREE.Color(0xff8a3a), NOON = new THREE.Color(0xffe8c6), MOON = new THREE.Color(0x8fb6ff);
const SH = 900, SM = LITE ? 2048 : 4096, SV = LITE ? 768 : 1536;
export class World {
  async build(renderer, scene, fxScene, fx, step) {
    this.scene = scene; this.sky = new Sky(renderer, scene, settings.sky === 'day' ? 1 : 0); await step(0.20); const M = this.M = await loadMap(); await step(0.34); this.roads = new Roads(M); const decks = this.roads.decks(); this.city = new City(scene, M, fx, decks); await step(0.62); this.dmg = new DamageMap(renderer, M); const gr = makeGround(scene, M); this.ocean = new Ocean(renderer, scene, M, gr.userData.maps); this.roads.build(scene); this.roads.lights(fxScene, this.city); await step(0.72); this.traffic = new Traffic(scene, fxScene, this.roads); this.landmarks = new Landmarks(scene, M, this.roads, fx, this.city); await step(0.80); this.signs = new Signs(scene, this.city); this.trees = new Trees(scene, M, this.city, this.roads); await step(0.86);
    const s = this.sun = new THREE.DirectionalLight(0xff8a3a, 5.6); s.castShadow = true; s.shadow.mapSize.set(SM, SV); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.9; const c = s.shadow.camera; c.left = -SH; c.right = SH; c.bottom = -150; c.top = 440; c.near = 10; c.far = 3900; scene.add(s, s.target); this.tick = 0; this.light(settings.sky === 'day' ? 1 : 0, 0, 0); return this;
  }
  // 天色：day 1 白天、0 黄昏；dusk 太阳从黄昏继续往下沉多少；night 入夜程度
  light(day, dusk, night) {
    const s = this.sun, q = smooth(0.15, 0.95, night); if (day !== this.day) { this.day = G.day.value = day; aimSun(day); this.sky.set(day); const c = s.shadow.camera; c.bottom = lerp(-150, -620, day); c.top = lerp(440, 900, day); c.updateProjectionMatrix(); }
    G.dusk.value = dusk; G.night.value = night; s.intensity = lerp(lerp(5.6, 6.4, day), 4.6, q); s.color.copy(DUSK).lerp(NOON, day).lerp(MOON, q); this.scene.environmentIntensity = (1 - 0.35 * night) * lerp(1, 0.75, day);
  }
  update(dt, cam, dir, renderer, q = 1) {
    // 阴影相机按纹素对齐跟随，避免边缘闪动；每三帧更新一次
    const t = this.sun.target.position, st = SH * 2 / SM * 16, h = Math.hypot(dir.x, dir.z) || 1; if (this.tick++ % (load.tier ? 6 : 3) === 0) { t.set(Math.round((cam.x + dir.x / h * 520) / st) * st, 0, Math.round((cam.z + dir.z / h * 520) / st) * st); this.sun.position.copy(t).addScaledVector(SUN, 2500); renderer.shadowMap.needsUpdate = true; }
    const far = 5200 + Math.min(3000, cam.y * 4); cullPoints(this.roads.pts, cam, far); cullPoints(this.traffic.pts, cam, far); this.city.lod(cam, LITE ? q * [0.7, 0.5, 0.36][load.tier] : q); this.traffic.update(cam); this.trees.update(cam); this.dmg.flush(dt);
  }
  rebuild() { this.city.rebuild(); this.landmarks.reset(); this.traffic.reset(); this.dmg.clear(); }
}
