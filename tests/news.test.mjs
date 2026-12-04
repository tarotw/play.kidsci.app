import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dailyStar, streakOf, ago, firstVisitState } from '../news.js';

const day = (y, m, d) => new Date(y, m - 1, d, 12);

test('daily star is a free story, same all day, changes between days', () => {
  const eps = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ code: String(n), state: n % 2 ? 'public' : 'vip', intro: 'x' }));
  const a = dailyStar(eps, day(2026, 12, 4)), b = dailyStar(eps, new Date(2026, 11, 4, 23, 59));
  assert.equal(a.code, b.code);
  assert.equal(a.state, 'public');
  const week = new Set([...Array(14)].map((_, i) => dailyStar(eps, day(2026, 12, 1 + i)).code));
  assert.ok(week.size > 1);
  assert.equal(dailyStar([{ code: '1', state: 'vip', intro: 'x' }]), null);
});

test('streak counts consecutive days ending today', () => {
  const t = day(2026, 12, 4);
  assert.equal(streakOf(['2026-12-04', '2026-12-03', '2026-12-02', '2026-11-30'], t), 3);
  assert.equal(streakOf(['2026-12-03'], t), 0);
  assert.equal(streakOf(['2026-12-01', '2026-11-30', '2026-12-04'], t), 1);
});

test('relative time reads like Facebook', () => {
  const now = Date.parse('2026-12-04T12:00:00+08:00');
  assert.equal(ago(now - 10e3, now), '剛剛');
  assert.equal(ago(now - 5 * 60e3, now), '5 分鐘前');
  assert.equal(ago(now - 3 * 3600e3, now), '3 小時前');
  assert.equal(ago(now - 30 * 3600e3, now), '昨天');
  assert.equal(ago(now - 3 * 86400e3, now), '3 天前');
  assert.equal(ago(now + 60e3, now), '剛剛');
});

test('first visit only lights up a few recent notifications', () => {
  const now = Date.parse('2026-12-04T12:00:00+08:00');
  const items = [...Array(20)].map((_, i) => ({ id: `ep:${i}`, at: new Date(now - i * 3600e3 * 12).toISOString() }));
  const st = firstVisitState(items, now);
  const fresh = items.filter((i) => !st.seen.includes(i.id));
  assert.ok(fresh.length > 0 && fresh.length <= 5);
  assert.ok(fresh.every((i) => Date.parse(i.at) > now - 7 * 86400e3));
  assert.deepEqual(st.read, st.seen);
});

test('notification feed is well formed', () => {
  const { items } = JSON.parse(readFileSync(new URL('../data/notifications.json', import.meta.url)));
  const catalog = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url)));
  const codes = new Set(catalog.episodes.map((e) => e.code));
  const ids = new Set();
  for (const i of items) {
    assert.ok(!ids.has(i.id), `duplicate ${i.id}`); ids.add(i.id);
    assert.ok(['ep', 'video', 'game', 'isle', 'news'].includes(i.type), i.id);
    assert.ok(!Number.isNaN(Date.parse(i.at)), i.id);
    if (i.type === 'ep' || i.type === 'video') assert.ok(codes.has(i.code), `${i.id} → ${i.code}`);
  }
  assert.deepEqual(items.map((i) => i.at), [...items.map((i) => i.at)].sort().reverse());
});
