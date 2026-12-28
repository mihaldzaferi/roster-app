// Vercel never uploads folders named node_modules, but Expo's web export keeps library assets
// (the icon font, images) under dist/assets/node_modules. Move them to dist/assets/lib and point
// the bundle at the new place. Runs as part of `npm run deploy:web`.
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(import.meta.dirname, '..', 'dist');
const from = join(dist, 'assets/node_modules');
if (existsSync(from)) renameSync(from, join(dist, 'assets/lib'));

const jsDir = join(dist, '_expo/static/js/web');
let n = 0;
for (const name of readdirSync(jsDir).filter((f) => f.endsWith('.js'))) {
  const file = join(jsDir, name);
  const js = readFileSync(file, 'utf8');
  const out = js.replaceAll('/assets/node_modules/', '/assets/lib/');
  n += (js.length - js.replaceAll('/assets/node_modules/', '').length) / '/assets/node_modules/'.length;
  writeFileSync(file, out);
}
console.log(`Moved library assets out of node_modules (${n} references updated).`);
