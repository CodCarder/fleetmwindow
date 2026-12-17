/* Preload for the tracker window: native bridge for the page + the same tracker<->helper bridge the Chrome extension used */
const { contextBridge, ipcRenderer } = require('electron');
const fs = require('fs'), path = require('path'), vm = require('vm');
const makeChrome = require('./chrome-shim');
contextBridge.exposeInMainWorld('fleetNative', {
  restoreSync: () => ipcRenderer.sendSync('snapshot:get'),
  snapshot: o => ipcRenderer.send('snapshot:set', o),
  openMoi: () => ipcRenderer.send('moi:open'),
  setAlertDays: n => ipcRenderer.send('alert:days', n),
  saveFile: (name, text) => ipcRenderer.invoke('file:save', String(name), String(text)),
  saveFolder: files => ipcRenderer.invoke('file:folder', files)
});
Object.defineProperty(globalThis, 'chrome', { value: makeChrome(ipcRenderer), configurable: true, writable: true });
window.addEventListener('DOMContentLoaded', () => {
  try { vm.runInThisContext(fs.readFileSync(path.join(__dirname, 'helper', 'tracker-bridge.js'), 'utf8'), { filename: 'tracker-bridge.js' }); }
  catch (e) { console.error('bridge failed', e); }
});
