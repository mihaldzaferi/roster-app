// Turns the web export in dist/ into one self-contained page, dist/roster.html, with the app's
// code, icon font, sound and images inlined. It loads nothing else, so it runs from any address:
// any web host, a claude.ai Artifact, or opened straight from disk. Run via `npm run build:web`.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const dist = join(import.meta.dirname, '..', 'dist');
const TYPES = { '.ttf': 'font/ttf', '.wav': 'audio/wav', '.png': 'image/png' };

const jsDir = join(dist, '_expo/static/js/web');
const bundles = readdirSync(jsDir).filter((f) => f.endsWith('.js'));
if (bundles.length !== 1) throw new Error(`Expected one web bundle, found ${bundles.length}`);

// Expo writes each asset as a plain string value, e.g. uri:"/assets/node_modules/.../Ionicons.<hash>.ttf"
let inlined = 0;
const js = readFileSync(join(jsDir, bundles[0]), 'utf8')
  .replace(/"\/(assets\/[^"]+)"/g, (_, path) => {
    const type = TYPES[extname(path)];
    if (!type) throw new Error(`No MIME type for ${path}`);
    inlined++;
    return JSON.stringify(`data:${type};base64,${readFileSync(join(dist, path)).toString('base64')}`);
  })
  // so text inside the bundle can't close the inline <script> early
  .replaceAll('</script', '<\\/script');

// Expo Router reads the page address, so start it at "/" wherever the file is served from. Where
// the address can't be changed (opened from disk, some embeds) the URL is left alone, navigation
// still works, and +not-found sends the unknown address to Home.
const boot = `<script>
      ['pushState', 'replaceState'].forEach(function (name) {
        var original = history[name].bind(history);
        history[name] = function (state, title, url) {
          try { return original(state, title, url); } catch (e) { return original(state, title); }
        };
      });
      if (location.pathname !== '/') history.replaceState(null, '', '/');
    </script>
    <style>
      /* Page background before the app draws, matching src/lib/theme.ts */
      :root { --bg: #f5f4f0; }
      @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #131312; color-scheme: dark; } }
      :root[data-theme="dark"] { --bg: #131312; color-scheme: dark; }
      body { background: var(--bg); }
    </style>`;

const html = readFileSync(join(dist, 'index.html'), 'utf8')
  .replace(/\s*<link rel="icon"[^>]*>/, '')
  .replace('<meta charset="utf-8" />', () => `<meta charset="utf-8" />\n    ${boot}`)
  .replace(/<script src="[^"]+" defer><\/script>/, () => `<script>${js}</script>`);
if (!html.includes(js.slice(0, 200))) throw new Error('Could not find the bundle <script> tag in index.html');

writeFileSync(join(dist, 'roster.html'), html);
console.log(`dist/roster.html: ${(html.length / 1e6).toFixed(1)} MB, ${inlined} assets inlined.`);
