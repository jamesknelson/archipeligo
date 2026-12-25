// Loads the browser scripts into Node.
import fs from 'node:fs';
import vm from 'node:vm';
for (const f of ['board', 'rules', 'ai', 'link'])
  vm.runInThisContext(fs.readFileSync(new URL(`../public/js/${f}.js`, import.meta.url), 'utf8'), { filename: f + '.js' });
export default globalThis.Archi;
