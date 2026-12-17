const KEY = 'fleetData', KID = 'fleetOwnerIds', KCH = 'fleetChanges', KSC = 'fleetSiteChecks';
const $ = id => document.getElementById(id);
const say = (t, c) => { $('msg').className = c || ''; $('msg').textContent = t; };
let dir = null;

/* folder handle kept in IndexedDB so it is remembered */
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('fleet-helper', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function hGet() { const d = await idb(); return new Promise(res => { const q = d.transaction('h').objectStore('h').get('dir'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); }
async function hSet(h) { const d = await idb(); return new Promise(res => { const t = d.transaction('h', 'readwrite'); t.objectStore('h').put(h, 'dir'); t.oncomplete = () => res(); }); }

function vehiclesFrom(j) {
  const out = [], ids = {};
  const take = db => {
    Object.entries(db.ownerIds || {}).forEach(([k, v]) => { const d = String(v).replace(/\D/g, ''); if (d) ids[k] = d; });
    const names = {}; (db.profiles || []).forEach(p => names[p.id] = p.name);
    (db.vehicles || []).forEach(v => { if (v.sold || !v.name || !v.exp) return; out.push({ name: String(v.name), plate: String(v.plate == null ? '' : v.plate), owner: String(v.owner || ''), profile: names[v.fleet] || String(v.fleet || ''), exp: String(v.exp).slice(0, 10), year: v.year || null, ptype: v.ptype || '', letters: v.letters || '', lettersAr: v.lettersAr || '', code: v.code || '' }); });
  };
  if (j && j.type === 'all' && Array.isArray(j.databases)) j.databases.forEach(take); else take(j || {});
  return { out, ids };
}

async function sync() {
  if (!dir) return;
  try {
    const st = await chrome.storage.local.get([KEY, KID, KCH, KSC]);
    let readMsg = 'No tracker-database.json in the folder yet.';
    try {
      const f = await (await dir.getFileHandle('tracker-database.json')).getFile();
      const { out, ids } = vehiclesFrom(JSON.parse(await f.text()));
      if (out.length) {
        st[KEY] = { updated: Date.now(), vehicles: out };
        if (Object.keys(ids).length) st[KID] = Object.assign({}, st[KID] || {}, ids);
        // drop pending changes the tracker already has
        st[KCH] = (st[KCH] || []).filter(c => { const v = out.find(x => x.plate === c.plate && x.name === c.name); return !v || v.exp !== c.new; });
        await chrome.storage.local.set({ [KEY]: st[KEY], [KID]: st[KID] || {}, [KCH]: st[KCH] });
        readMsg = 'Read ' + out.length + ' vehicles from tracker-database.json.';
      }
    } catch (e) { if (e.name !== 'NotFoundError') throw e; }
    const checks = Object.values(st[KSC] || {});
    const payload = { app: 'fleet-permit-tracker', type: 'helper-data', updated: new Date().toISOString(), vehicles: (st[KEY] || {}).vehicles || [], checks, changes: st[KCH] || [] };
    const w = await (await dir.getFileHandle('helper-database.json', { create: true })).createWritable();
    await w.write(JSON.stringify(payload, null, 2)); await w.close();
    say(readMsg + ' Wrote helper-database.json with ' + checks.length + ' site checks.', 'ok');
    info(checks.length, (st[KEY] || {}).vehicles);
  } catch (e) { say('Sync failed: ' + e.message, 'bad'); }
}
function info(n, v) { $('info').innerHTML = '<b>' + (v ? v.length : 0) + '</b> vehicles loaded · <b>' + n + '</b> checked on the MOI site.<br>In the tracker open Data check &gt; Import helper data &gt; Choose shared folder.'; }

async function setDir(h) { dir = h; $('fname').textContent = h.name; $('sync').disabled = false; }
$('choose').onclick = async () => {
  try { const h = await showDirectoryPicker({ mode: 'readwrite' }); try { await hSet(h); } catch (e) {} await setDir(h); await sync(); }
  catch (e) { if (e.name !== 'AbortError') say('Could not open the folder: ' + e.message, 'bad'); }
};
$('sync').onclick = async () => {
  if (dir && (await dir.queryPermission({ mode: 'readwrite' })) !== 'granted') { if ((await dir.requestPermission({ mode: 'readwrite' })) !== 'granted') return say('Permission was not given.', 'bad'); }
  sync();
};
(async () => {
  const st = await chrome.storage.local.get([KEY, KSC]); info(Object.keys(st[KSC] || {}).length, (st[KEY] || {}).vehicles);
  const h = await hGet(); if (!h) return;
  await setDir(h);
  if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') sync(); else say('Press Sync now to allow access to the folder again.');
})();
