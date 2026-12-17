/* Copies the tracker and helper from the sibling folders into this app, makes the tracker fully offline. Run automatically before packaging. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), src = path.join(root, '..');
const mk = d => fs.mkdirSync(d, { recursive: true });
mk(path.join(root, 'app', 'vendor')); mk(path.join(root, 'helper'));
let html = fs.readFileSync(path.join(src, '1-Tracker-App', 'index.html'), 'utf8');
html = html.replace(/<link[^>]*fonts\.googleapis[^>]*>\s*/g, '');                                  // fonts fall back to Segoe UI, no network wait
html = html.replace(/<script src="https:\/\/cdnjs[^"]*xlsx[^"]*"><\/script>/, '<script src="vendor/xlsx.full.min.js"></script>'); // Excel import works offline
const csp = '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'unsafe-inline\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; font-src \'self\' data:; connect-src \'none\'; object-src \'none\'; frame-src \'none\'">\n';
if (!html.includes('Content-Security-Policy')) html = csp + html;
fs.writeFileSync(path.join(root, 'app', 'index.html'), html);
fs.copyFileSync(path.join(root, 'node_modules', 'xlsx', 'dist', 'xlsx.full.min.js'), path.join(root, 'app', 'vendor', 'xlsx.full.min.js'));
['plates.js', 'content.js', 'violation.js', 'tracker-bridge.js'].forEach(f => fs.copyFileSync(path.join(src, '2-Chrome-Extension', f), path.join(root, 'helper', f)));
console.log('synced tracker + helper');
