// Links the extension with the tracker page (index.html opened from this computer).
// Extension -> tracker: accepted MOI dates and site checks. Tracker -> extension: current vehicles and owner IDs.
(() => {
  if (!document.querySelector('meta[name="fleet-tracker"]')) return; // ignore every other local file
  const KEY = 'fleetData', KID = 'fleetOwnerIds', KCH = 'fleetChanges', KSC = 'fleetSiteChecks', KTC = 'fleetTypeChanges', KAUTO = 'fleetAutoFill';
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  async function pull() {
    try {
      const r = await chrome.storage.local.get([KCH, KSC, KTC]);
      window.postMessage({ source: 'fleet-bridge', type: 'pull', changes: r[KCH] || [], typeChanges: r[KTC] || [], checks: Object.values(r[KSC] || {}) }, '*');
    } catch (e) {} // extension was reloaded: refresh the tracker page
  }

  async function receive(m) {
    const r = await chrome.storage.local.get([KEY, KID, KCH, KTC]);
    const set = {};
    const dt = m.handledTypes || [], tc = (r[KTC] || []).filter(c => !dt.some(d => d.plate === c.plate && d.name === c.name && d.ptype === c.ptype));
    if (tc.length !== (r[KTC] || []).length) set[KTC] = tc;
    const done = m.handled || [];
    const rest = (r[KCH] || []).filter(c => !done.some(d => d.plate === c.plate && d.name === c.name && d.new === c.new));
    if (rest.length !== (r[KCH] || []).length) set[KCH] = rest;
    if (m.vehicles && m.vehicles.length && !same((r[KEY] || {}).vehicles, m.vehicles)) set[KEY] = { updated: Date.now(), vehicles: m.vehicles };
    const ids = Object.assign({}, r[KID] || {}, m.ownerIds || {});
    if (!same(r[KID] || {}, ids)) set[KID] = ids;
    if (Object.keys(set).length) await chrome.storage.local.set(set);
  }

  let queue = Promise.resolve(); // handle replies one at a time
  window.addEventListener('message', e => {
    const m = e.data;
    if (e.source !== window || !m || m.source !== 'fleet-tracker') return;
    if (m.type === 'changed') pull();
    if (m.type === 'autofill') chrome.storage.local.set({ [KAUTO]: { plate: m.plate || '', name: m.name || '', at: Date.now() } });
    if (m.type === 'state') queue = queue.then(() => receive(m)).catch(() => {});
  });
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && (c[KCH] || c[KSC] || c[KTC])) pull(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  pull();
})();
