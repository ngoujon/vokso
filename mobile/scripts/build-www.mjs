// Construit l'interface embarquée dans les apps : src/ → www/ (dossier
// généré, non versionné, recopié dans les projets natifs par `cap sync`).
//
// Le design system (couleurs, polices, boutons) n'est pas dupliqué : il est
// copié depuis site/assets à chaque build.
//
// VOKSO_ORIGIN : site appelé par l'app (API, images, audio). Par défaut la
// production ; pour un essai local : VOKSO_ORIGIN=http://localhost npm run build
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
const out = join(root, 'www');
const siteAssets = join(root, '..', 'site', 'assets');
const origin = (process.env.VOKSO_ORIGIN || 'https://vokso.fr').replace(/\/+$/, '');

if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin)) {
  throw new Error(`VOKSO_ORIGIN invalide : ${origin}`);
}

await rm(out, { recursive: true, force: true });
await mkdir(join(out, 'assets'), { recursive: true });

await build({
  entryPoints: [join(src, 'main.ts')],
  outfile: join(out, 'app.js'),
  bundle: true,
  minify: true,
  format: 'iife',
  // Android 7 (WebView mis à jour par le Play Store) et iOS 15.
  target: ['chrome100', 'safari15'],
  define: { __ORIGIN__: JSON.stringify(origin) },
  legalComments: 'none',
  logLevel: 'warning',
});

const html = await readFile(join(src, 'index.html'), 'utf8');
await writeFile(join(out, 'index.html'), html.replaceAll('__ORIGIN__', origin));
await cp(join(src, 'app.css'), join(out, 'app.css'));
await cp(join(siteAssets, 'design-system.css'), join(out, 'assets', 'design-system.css'));
await cp(join(siteAssets, 'fonts'), join(out, 'assets', 'fonts'), { recursive: true });

console.log(`www/ construit (données : ${origin})`);
