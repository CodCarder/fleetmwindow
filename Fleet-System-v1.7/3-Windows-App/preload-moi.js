/* Preload for the MOI window: runs the helper scripts (same files as the Chrome extension) ONLY on moi.gov.qa pages */
const { ipcRenderer } = require('electron');
const fs = require('fs'), path = require('path'), vm = require('vm');
const makeChrome = require('./chrome-shim');
const okHost = /(^|\.)moi\.gov\.qa$/.test(location.hostname) || (process.env.FLEET_DEV === '1' && location.hostname === 'localhost');
if (okHost) {
  Object.defineProperty(globalThis, 'chrome', { value: makeChrome(ipcRenderer), configurable: true, writable: true });
  const run = () => ['plates.js', 'content.js', 'violation.js'].forEach(f => {
    try { vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'helper', f), 'utf8'), { filename: f }); }
    catch (e) { console.error('helper ' + f + ' failed', e); }
  });
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', run); else run();
}
