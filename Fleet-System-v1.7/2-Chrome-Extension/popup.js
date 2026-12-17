const KEY = 'fleetData', KID = 'fleetOwnerIds', KCH = 'fleetChanges';
const $ = id => document.getElementById(id);
const today = new Date(); today.setHours(0,0,0,0);
const left = exp => { const [y,m,d] = exp.split('-').map(Number); return Math.round((new Date(y,m-1,d) - today) / 864e5); };

function show(data) {
  if (!data || !data.vehicles || !data.vehicles.length) {
    $('status').innerHTML = '<b>No data loaded yet.</b><br>Import your vehicles below.';
    return;
  }
  const v = data.vehicles;
  const expired = v.filter(x => left(x.exp) < 0).length;
  const soon = v.filter(x => left(x.exp) >= 0 && left(x.exp) <= 30).length;
  $('status').innerHTML = '<b>' + v.length + ' vehicles loaded</b><br>' + expired + ' expired · ' + soon + ' due within 30 days<br><small>Imported ' + new Date(data.updated).toLocaleString() + '</small>';
}

function extract(j) {
  const out = [];
  const ids = extract.ids = {};
  const take = (db) => {
    Object.entries(db.ownerIds || {}).forEach(([k, v]) => { const d = String(v).replace(/\D/g, ''); if (d) ids[k] = d; });
    const names = {};
    (db.profiles || []).forEach(p => names[p.id] = p.name);
    (db.vehicles || []).forEach(v => {
      if (v.sold || !v.name || !v.exp) return;
      out.push({ name: String(v.name), plate: String(v.plate == null ? '' : v.plate), owner: String(v.owner || ''), profile: names[v.fleet] || String(v.fleet || ''), exp: String(v.exp).slice(0, 10), year: v.year || null, ptype: v.ptype || '', letters: v.letters || '', lettersAr: v.lettersAr || '', code: v.code || '' });
    });
  };
  if (j && j.type === 'all' && Array.isArray(j.databases)) j.databases.forEach(take);
  else if (Array.isArray(j)) take({ vehicles: j });
  else take(j || {});
  return out;
}

async function importText(text) {
  try {
    const vehicles = extract(JSON.parse(text));
    if (!vehicles.length) throw new Error('No vehicles found.');
    const data = { updated: Date.now(), vehicles };
    await chrome.storage.local.set({ [KEY]: data });
    const n = Object.keys(extract.ids || {}).length;
    if (n) { const cur = (await chrome.storage.local.get(KID))[KID] || {}; const ids = Object.assign({}, cur, extract.ids); await chrome.storage.local.set({ [KID]: ids }); showIds(ids); }
    $('msg').className = 'ok'; $('msg').textContent = 'Loaded ' + vehicles.length + ' vehicles' + (n ? ' and ' + n + ' owner IDs' : '') + '.';
    show(data);
  } catch (e) {
    $('msg').className = 'bad'; $('msg').textContent = 'Could not read that data: ' + e.message;
  }
}
$('file').addEventListener('change', async () => { const f = $('file').files[0]; if (f) importText(await f.text()); });
$('load').addEventListener('click', () => importText($('paste').value.trim()));
$('clear').addEventListener('click', async () => {
  await chrome.storage.local.remove(KEY);
  $('msg').className = 'ok'; $('msg').textContent = 'Saved data removed.'; show(null);
});
chrome.storage.local.get(KEY, r => show(r[KEY]));


/* ---------- owner ID numbers ---------- */
function showIds(ids) {
  const n = ids ? Object.keys(ids).length : 0;
  $('idstatus').innerHTML = n ? '<b>' + n + ' owners</b> have an ID number saved.' : 'No owner IDs saved yet.';
}
async function importIds(text) {
  try {
    const j = JSON.parse(text), o = j.owners || j;
    const ids = {};
    Object.entries(o).forEach(([k, v]) => { const s = String(v).replace(/\D/g, ''); if (s) ids[k] = s; });
    if (!Object.keys(ids).length) throw new Error('No owner IDs found.');
    await chrome.storage.local.set({ [KID]: ids });
    $('idmsg').className = 'ok'; $('idmsg').textContent = 'Loaded ' + Object.keys(ids).length + ' owner IDs.'; showIds(ids);
  } catch (e) { $('idmsg').className = 'bad'; $('idmsg').textContent = 'Could not read that data: ' + e.message; }
}
$('idload').addEventListener('click', () => importIds($('idpaste').value.trim()));
$('idfile').addEventListener('change', async () => { const f = $('idfile').files[0]; if (f) importIds(await f.text()); });
$('idclear').addEventListener('click', async () => { await chrome.storage.local.remove(KID); $('idmsg').className = 'ok'; $('idmsg').textContent = 'Owner IDs removed.'; showIds(null); });
chrome.storage.local.get(KID, r => showIds(r[KID]));

/* ---------- changes found on the site ---------- */
function showChanges(ch) {
  ch = ch || [];
  $('chstatus').innerHTML = ch.length ? '<b>' + ch.length + ' pending</b><br>' + ch.map(c => c.name + ': ' + c.old + ' → ' + c.new).join('<br>') : 'None.';
}
$('chcopy').addEventListener('click', async () => {
  const r = await chrome.storage.local.get(KCH), ch = r[KCH] || [];
  const txt = JSON.stringify({ app: 'fleet-permit-tracker', type: 'changes', exported: new Date().toISOString(), changes: ch }, null, 2);
  try { await navigator.clipboard.writeText(txt); $('chstatus').insertAdjacentHTML('beforeend', '<br><span class="ok">Copied.</span>'); } catch (e) { $('chstatus').textContent = 'Copy was blocked.'; }
});
$('chclear').addEventListener('click', async () => { await chrome.storage.local.remove(KCH); showChanges([]); });
chrome.storage.local.get(KCH, r => showChanges(r[KCH]));

$('folder').addEventListener('click', () => { chrome.tabs.create({ url: chrome.runtime.getURL('folder.html') }); });
