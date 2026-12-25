// Loads the browser scripts into Node.
const fs = require('fs'), path = require('path'), vm = require('vm');
for (const f of ['board', 'rules', 'ai'])
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8'), { filename: f + '.js' });
module.exports = globalThis.Archi;
