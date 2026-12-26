// Lays out what `cf deploy --prebuilt` uploads: public/ as it is, and worker.js.
// Nothing is compiled. `cf` only does this by itself for sites without a script,
// or with a bundler installed. The layout is Cloudflare's "Build Output", v1.
import fs from 'node:fs';
import config from '../cloudflare.config.ts';

const root = new URL('../', import.meta.url), out = new URL('.cloudflare/output/', root), to = new URL('v1/workers/default/', out);
const json = (at, data) => fs.writeFileSync(at, JSON.stringify(data));
const { entrypoint, ...worker } = config.worker;

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(new URL('bundle/', to), { recursive: true });
fs.cpSync(new URL('public/', root), new URL('assets/', to), { recursive: true, filter: (f) => !f.endsWith('.DS_Store') });
fs.copyFileSync(new URL(entrypoint, root), new URL('bundle/worker.js', to));
json(new URL('worker.config.json', to), { ...worker, manifest: { type: 'partial', mainModule: 'worker.js', modules: {} } });
json(new URL('v1/config.json', out), { producer: { name: 'arkiperago', version: '1' }, buildContext: { isPreview: false } });
