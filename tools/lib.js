await p.evaluate(() => { const g = __game; g.manual = true; g.input.fake = true; g.begin(); document.querySelectorAll('.panel').forEach((e) => { e.style.transition = 'none'; e.style.display = 'none'; }); document.querySelector('#load').style.display = 'none'; });
const run = (s) => p.evaluate((s) => { const g = __game; for (let t = 0; t < s; t += 1/60) { if (t + 1/60 >= s) g.render(); g.step(1/60); } g.render(); }, s);
const key = (c, d = true) => p.evaluate(([c, d]) => d ? __game.input.press(c) : __game.input.release(c), [c, d]);
const at = (i, pitch = -0.04, dy = 0) => p.evaluate(([i, pitch, dy]) => { const g = __game; g.goto(i); g.rig.pitch = pitch; g.player.pos.y += dy; g.rig.focus.y += dy; }, [i, pitch, dy]);
