import test from 'node:test';
import assert from 'node:assert/strict';
import { Style } from '../src/combat/style.js';

test('重复同一招收益递减，换招恢复', () => {
  const s = new Style(); s.move('sword'); const a = s.gain('sword', 20);
  for (let i = 0; i < 5; i++) s.move('sword');
  const b = s.gain('sword', 20); assert.ok(b < a * 0.5);
  s.move('missile'); assert.ok(s.gain('missile', 20) > b * 2);
});
test('停手后评分下降，连击清零', () => {
  const s = new Style(); for (let i = 0; i < 90; i++) s.gain('k' + i, 60); s.update(0.01);
  assert.ok(s.rank >= 5); for (let i = 0; i < 60 * 30; i++) s.update(1 / 60);
  assert.equal(s.rank, 0); assert.equal(s.hits, 0);
});
test('大招造成的破坏不会给自己充能，能量不超过 100', () => {
  const s = new Style(); s.energy = 0; s.gain('ult', 5000); assert.equal(s.energy, 0);
  for (let i = 0; i < 400; i++) s.gain('missile', 100); assert.equal(s.energy, 100);
});
