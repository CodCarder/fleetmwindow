const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, dialog, shell, nativeImage } = require('electron');
const path = require('path'), fs = require('fs');

app.setAppUserModelId('com.fleet.permittracker');
if (!app.requestSingleInstanceLock()) { app.quit(); return; }

const MOI_URL = (process.env.FLEET_DEV === '1' && process.env.FLEET_MOI_URL) || 'https://fees2.moi.gov.qa/moipay/inquiry/violation';
const ICON = path.join(__dirname, 'build', 'icon.png');
const startHidden = process.argv.includes('--hidden');
let main = null, moi = null, tray = null, quitting = false;

/* ---------- store: one JSON file, same keys the Chrome extension used ---------- */
const dataDir = () => app.getPath('userData');
let STORE = {}, wTimer = null;
function loadStore() { try { STORE = JSON.parse(fs.readFileSync(path.join(dataDir(), 'store.json'), 'utf8')) || {}; } catch (e) { STORE = {}; } }
function writeNow(file, obj) { const f = path.join(dataDir(), file), t = f + '.tmp'; fs.mkdirSync(dataDir(), { recursive: true }); fs.writeFileSync(t, JSON.stringify(obj)); fs.renameSync(t, f); }
function flush() { clearTimeout(wTimer); wTimer = null; try { writeNow('store.json', STORE); } catch (e) { console.error(e); } }
function touch(changes) {
  clearTimeout(wTimer); wTimer = setTimeout(flush, 300);
  BrowserWindow.getAllWindows().forEach(w => { if (!w.isDestroyed()) w.webContents.send('store:changed', changes); });
  if (changes.fleetData || changes.fleetAlertSettings) check(false);
}
const pick = keys => { if (keys == null) return { ...STORE }; const ks = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys); const o = {}; ks.forEach(k => { if (k in STORE) o[k] = STORE[k]; }); return o; };
ipcMain.handle('store:get', (_e, keys) => pick(keys));
ipcMain.handle('store:set', (_e, obj) => { const ch = {}; Object.keys(obj || {}).forEach(k => { ch[k] = { oldValue: STORE[k], newValue: obj[k] }; STORE[k] = obj[k]; }); touch(ch); });
ipcMain.handle('store:remove', (_e, keys) => { const ch = {}; [].concat(keys).forEach(k => { if (k in STORE) { ch[k] = { oldValue: STORE[k] }; delete STORE[k]; } }); touch(ch); });

/* tracker data snapshot (its localStorage) so a reinstall or cleared cache never loses vehicles; plus one dated backup per day, last 14 kept */
ipcMain.on('snapshot:get', e => { try { e.returnValue = JSON.parse(fs.readFileSync(path.join(dataDir(), 'snapshot.json'), 'utf8')); } catch (x) { e.returnValue = null; } });
ipcMain.on('snapshot:set', (_e, o) => {
  try {
    writeNow('snapshot.json', o);
    const dir = path.join(dataDir(), 'backups'), day = new Date().toISOString().slice(0, 10), f = path.join(dir, 'fleet-' + day + '.json');
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, JSON.stringify(o));
    fs.readdirSync(dir).filter(n => /^fleet-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().slice(0, -14).forEach(n => fs.unlinkSync(path.join(dir, n)));
  } catch (e) { console.error(e); }
});

/* ---------- native file dialogs ---------- */
ipcMain.handle('file:save', async (e, name, text) => {
  const r = await dialog.showSaveDialog(BrowserWindow.fromWebContents(e.sender), { defaultPath: name });
  if (r.canceled || !r.filePath) return null; fs.writeFileSync(r.filePath, text, 'utf8'); return r.filePath;
});
ipcMain.handle('file:folder', async (e, files) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const base = path.join(r.filePaths[0], 'Fleet Permit Databases');
  (files || []).forEach(f => { const d = f.folder ? path.join(base, f.folder) : base; fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, f.name), f.text, 'utf8'); });
  return base;
});

/* ---------- expiry alerts (was the extension's background.js) ---------- */
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const left = exp => { const [y, m, d] = exp.split('-').map(Number); return Math.round((new Date(y, m - 1, d) - today()) / 864e5); };
const settings = () => Object.assign({ enabled: true, days: 30 }, STORE.fleetAlertSettings || {});
function check(force) {
  const set = settings(), v = (STORE.fleetData && STORE.fleetData.vehicles) || [], by = (a, b) => a.exp.localeCompare(b.exp);
  const expired = v.filter(x => left(x.exp) < 0).sort(by), soon = v.filter(x => left(x.exp) >= 0 && left(x.exp) <= set.days).sort(by), n = expired.length + soon.length;
  if (tray) tray.setToolTip('Fleet Permit Tracker' + (n ? ' · ' + expired.length + ' expired · ' + soon.length + ' due within ' + set.days + ' days' : ' · all permits valid'));
  if (!set.enabled || !n || !Notification.isSupported()) return;
  const day = iso(today()); if (!force && STORE.fleetLastNotified === day) return;
  const line = x => { const d = left(x.exp); return x.name + ' (' + x.plate + ') - ' + (d < 0 ? (-d) + ' days overdue' : d === 0 ? 'expires today' : 'in ' + d + ' days'); };
  const all = [...expired, ...soon], lines = all.slice(0, 5).map(line); if (all.length > 5) lines.push('+' + (all.length - 5) + ' more');
  const note = new Notification({ title: 'Fleet Permits: ' + expired.length + ' expired, ' + soon.length + ' due within ' + set.days + ' days', body: lines.join('\n'), timeoutType: 'never', icon: ICON });
  note.on('click', () => showMain()); note.show();
  STORE.fleetLastNotified = day; touch({ fleetLastNotified: { newValue: day } });
}
ipcMain.on('alert:days', (_e, n) => { n = parseInt(n, 10); if ([7, 14, 30, 60, 90].includes(n) && settings().days !== n) { const s = { ...settings(), days: n }; STORE.fleetAlertSettings = s; touch({ fleetAlertSettings: { newValue: s } }); buildMenus(); } });

/* ---------- windows ---------- */
const baseWeb = { contextIsolation: true, nodeIntegration: false, sandbox: false, spellcheck: false, devTools: !app.isPackaged };
function createMain() {
  main = new BrowserWindow({ width: 1320, height: 860, minWidth: 980, minHeight: 600, show: false, backgroundColor: '#f4f7f6', icon: ICON, title: 'Fleet Permit Tracker', autoHideMenuBar: true,
    webPreferences: { ...baseWeb, preload: path.join(__dirname, 'preload-tracker.js'), backgroundThrottling: false } });
  main.loadFile(path.join(__dirname, 'app', 'index.html'));
  main.once('ready-to-show', () => { if (!startHidden) main.show(); });
  main.on('close', e => { if (!quitting) { e.preventDefault(); main.hide(); } });
  main.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  main.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https:/.test(url)) shell.openExternal(url); } });
}
function showMain() { if (!main || main.isDestroyed()) createMain(); if (main.isMinimized()) main.restore(); main.show(); main.focus(); }
function openMoi() {
  if (moi && !moi.isDestroyed()) { if (moi.isMinimized()) moi.restore(); moi.show(); moi.focus(); return; }
  moi = new BrowserWindow({ width: 1200, height: 860, show: false, icon: ICON, title: 'MOI traffic violations · Fleet Permit Tracker', autoHideMenuBar: false,
    webPreferences: { ...baseWeb, partition: 'persist:moi', preload: path.join(__dirname, 'preload-moi.js') } });
  moi.setMenu(Menu.buildFromTemplate([
    { label: 'Back', accelerator: 'Alt+Left', click: () => moi.webContents.canGoBack() && moi.webContents.goBack() },
    { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => moi.webContents.reload() },
    { label: 'Start page', click: () => moi.loadURL(MOI_URL) },
    { label: 'Tracker', click: showMain },
    { label: 'Zoom', submenu: [{ label: 'Bigger', accelerator: 'CmdOrCtrl+=', click: () => moi.webContents.setZoomLevel(moi.webContents.getZoomLevel() + 0.5) }, { label: 'Smaller', accelerator: 'CmdOrCtrl+-', click: () => moi.webContents.setZoomLevel(moi.webContents.getZoomLevel() - 0.5) }, { label: 'Reset', accelerator: 'CmdOrCtrl+0', click: () => moi.webContents.setZoomLevel(0) }] }
  ]));
  const wc = moi.webContents;
  wc.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) wc.loadURL(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => { if (!/^https:/.test(url)) e.preventDefault(); }); /* https only; the helper itself only runs on moi.gov.qa */
  moi.once('ready-to-show', () => moi.show());
  moi.on('closed', () => { moi = null; });
  moi.loadURL(MOI_URL);
}
ipcMain.on('moi:open', openMoi);

/* ---------- tray + menus ---------- */
function buildMenus() {
  const set = settings(), login = app.getLoginItemSettings().openAtLogin;
  const tpl = [
    { label: 'Open tracker', click: showMain },
    { label: 'Check violations on MOI', click: openMoi },
    { type: 'separator' },
    { label: 'Expiry alerts', type: 'checkbox', checked: set.enabled, click: i => { const s = { ...settings(), enabled: i.checked }; STORE.fleetAlertSettings = s; touch({ fleetAlertSettings: { newValue: s } }); } },
    { label: 'Warn when due within', submenu: [7, 14, 30, 60, 90].map(n => ({ label: n + ' days', type: 'radio', checked: set.days === n, click: () => { const s = { ...settings(), days: n }; STORE.fleetAlertSettings = s; touch({ fleetAlertSettings: { newValue: s } }); main && !main.isDestroyed() && main.webContents.reload(); } })) },
    { label: 'Show alert now', click: () => check(true) },
    { label: 'Start with Windows', type: 'checkbox', checked: login, click: i => app.setLoginItemSettings({ openAtLogin: i.checked, args: ['--hidden'] }) },
    { label: 'Open data folder', click: () => shell.openPath(dataDir()) },
    { type: 'separator' },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } }
  ];
  const m = Menu.buildFromTemplate(tpl);
  if (tray) tray.setContextMenu(m);
  if (main && !main.isDestroyed()) main.setMenu(m);
}

app.on('second-instance', () => showMain());
app.on('before-quit', () => { quitting = true; flush(); });
app.on('window-all-closed', () => {}); /* stay in the tray so alerts keep working */
app.whenReady().then(() => {
  loadStore();
  if (STORE.firstRunDone !== true) { STORE.firstRunDone = true; app.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] }); flush(); }
  createMain();
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.on('click', showMain); tray.on('double-click', showMain);
  buildMenus(); check(false);
  setInterval(() => check(false), 60 * 60 * 1000);
});
