// 開場要用到的程式都要在 index.html 預先載入（modulepreload），不然又會變成一層等一層。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const THREE = 'vendor/three/three.module.min.js';

function graph(entry, seen = new Set()) {
  if (seen.has(entry)) return seen;
  seen.add(entry);
  if (entry === THREE) return seen;
  const src = readFileSync(join(root, entry), 'utf8');
  for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"\n]*?from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g)) {
    const spec = m[1] || m[2];
    graph(spec === 'three' ? THREE : normalize(join(dirname(entry), spec)), seen);
  }
  return seen;
}

test('index.html 預先載入開場用到的每一個程式和資料', () => {
  const pre = new Set([...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]));
  const need = new Set([...graph('islands.js'), ...graph('isles3d.js')]);
  for (const f of need) assert.ok(pre.has(f), `index.html 少了 <link rel="modulepreload" href="${f}">`);
  for (const f of pre) { assert.ok(existsSync(join(root, f)), `${f} 不存在`); assert.ok(need.has(f), `${f} 開場用不到，不用預先載入`); }
  for (const m of html.matchAll(/<link rel="preload" as="fetch" crossorigin href="([^"]+)">/g)) assert.ok(existsSync(join(root, m[1])), `${m[1]} 不存在`);
  assert.ok(html.indexOf('<script type="importmap">') < html.indexOf('rel="modulepreload"'), 'importmap 要放在 modulepreload 前面（不然重新整理時找不到 three）');
});
