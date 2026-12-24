// 逐个姿态、逐个动作各拍正侧背三个角度，拼成一张，用来找穿插。配合 mech-preview.html
const L = (process.env.L || 'stand,hover,fly,boost,jet,brake,rise,sink,crouch').split(','), v = JSON.parse(process.env.V || '[[28,42,13,9.5],[205,42,16,9.5]]');
await p.evaluate(() => { const st = document.createElement('div'); st.id = 'g'; st.style.cssText = 'position:absolute;left:0;top:0;width:100%'; document.body.appendChild(st); });
for (const n of L) await p.evaluate(async ([n, v]) => { const [a, b] = n.split('/'), act = b || null; shoot(v, a, act, { cols: v.length, wings: 1, gun: ['cannon', 'ultB'].includes(b), lean: { fly: 20, boost: 50, jet: 78, brake: -25 }[a] || 0 }); const c = document.querySelector('#c'), i = document.createElement('img'); i.src = c.toDataURL('image/jpeg', 0.9); i.style.cssText = 'width:33.33%;float:left'; await i.decode(); document.querySelector('#g').appendChild(i); }, [n, v]);
await snap(process.env.TAG || 'poses');
