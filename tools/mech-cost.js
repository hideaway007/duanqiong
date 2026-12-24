// 量一台机体的显卡开销：固定分辨率，几种状态逐帧轮换，取中位数，避免发热和负载漂移影响对比。
// MECH=2 node tools/shot.mjs index.html cost tools/mech-cost.js
const mech = +(process.env.MECH ?? 2), N = +(process.env.N || 160);
await p.evaluate((m) => { const g = __game; g.manual = true; g.input.fake = true; g.pend = 'free'; g.begin(); document.querySelectorAll('.panel').forEach((e) => { e.style.transition = 'none'; e.style.display = 'none'; }); document.querySelector('#load').style.display = 'none'; g.adapt = () => {}; const w = 1470, h = 840; g.renderer.setSize(w, h, false); g.post.setSize(w, h); if (g.player.mi !== m) g.swapMech(m, true); g.goto(1); g.player.pos.y += 60; g.rig.focus.y += 60; for (let i = 0; i < 90; i++) g.step(1 / 60); }, mech);
const r = await p.evaluate((N) => {
  const g = __game, gl = g.renderer.getContext(), px = new Uint8Array(4), S = g.player.mech.skins, M = S.map((m) => m.material), plain = M[0].constructor, cheap = new plain({ vertexColors: true }), st = { 全部: [1, 1, 0], 不投影子: [1, 0, 0], 换成基础材质: [1, 1, 1], 隐藏机体: [0, 0, 0] }, T = Object.fromEntries(Object.keys(st).map((k) => [k, []]));
  const go = (k) => { const [v, c, q] = st[k]; S.forEach((m, i) => { m.visible = !!v; m.castShadow = !!c; m.material = q ? cheap : M[i]; }); g.renderer.shadowMap.needsUpdate = true; const t = performance.now(); g.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
  for (const k in st) for (let i = 0; i < 4; i++) go(k); for (let i = 0; i < N; i++) for (const k in st) T[k].push(go(k));
  const o = {}; for (const k in T) { const a = T[k].sort((x, y) => x - y); o[k] = +a[a.length >> 1].toFixed(2); } return g.player.def.name + ' ' + Math.round(g.player.mech.tris) + '面 ' + JSON.stringify(o);
}, N); console.log(r);
