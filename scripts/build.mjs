import { build } from 'esbuild';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const dev = process.argv.includes('--dev');
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const RELEASE_ORIGINS = ['https://steamlib.meniz.io'];
let devOriginList = 'http://localhost:5173,http://localhost:3100';
if (process.env.ORIGINS) {
  devOriginList = process.env.ORIGINS;
}
const devOrigins = devOriginList
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter((o) => o.length > 0);
let origins = RELEASE_ORIGINS;
let name = 'steamlib';
if (dev) {
  origins = [...RELEASE_ORIGINS, ...devOrigins];
  name = 'steamlib (development)';
}

await rm('dist', {
  recursive: true,
  force: true
});
await mkdir('dist', { recursive: true });
const common = {
  bundle: true,
  target: 'chrome120',
  minify: false,
  sourcemap: false,
  legalComments: 'none'
};
await build({
  ...common,
  entryPoints: ['src/background.ts'],
  outfile: 'dist/background.js',
  format: 'esm'
});
await build({
  ...common,
  entryPoints: ['src/bridge.ts'],
  outfile: 'dist/bridge.js',
  format: 'iife'
});

const manifest = {
  manifest_version: 3,
  name: name,
  version: pkg.version,
  description: pkg.description,
  homepage_url: 'https://github.com/enesfarukmeniz/steamlib-extension',
  // only Steam: the store (for your session's access token) and the Web API
  host_permissions: ['https://store.steampowered.com/*', 'https://api.steampowered.com/*'],
  background: {
    service_worker: 'background.js',
    type: 'module'
  },
  content_scripts: [
    {
      matches: origins.map((o) => `${o}/*`),
      js: ['bridge.js'],
      run_at: 'document_start'
    }
  ]
};
await writeFile('dist/manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`built ${name} ${pkg.version} for ${origins.join(', ')}`);
