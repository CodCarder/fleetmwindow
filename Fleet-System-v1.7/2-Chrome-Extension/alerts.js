const KEY = 'fleetData', KS = 'fleetAlertSettings';
const $ = id => document.getElementById(id);
const DEF = { enabled: true, days: 30 };
const today = new Date(); today.setHours(0, 0, 0, 0);
const left = exp => { const [y, m, d] = exp.split('-').map(Number); return Math.round((new Date(y, m - 1, d) - today) / 864e5); };
const fmt = exp => { const [y, m, d] = exp.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function render() {
  const r = await chrome.storage.local.get([KEY, KS]);
  const set = Object.assign({}, DEF, r[KS] || {});
  $('en').checked = set.enabled; $('days').value = String(set.days);
  const v = ((r[KEY] || {}).vehicles || []).filter(x => left(x.exp) <= set.days).sort((a, b) => a.exp.localeCompare(b.exp));
  if (!(r[KEY] || {}).vehicles) { $('list').innerHTML = '<b>No vehicle data loaded.</b> Open the extension icon and import your vehicles, or sync the shared folder.'; return; }
  if (!v.length) { $('list').innerHTML = '<b>All permits are valid.</b> Nothing expired or due within ' + set.days + ' days.'; return; }
  $('list').innerHTML = '<table><thead><tr><th>Vehicle</th><th>Plate</th><th>Owner</th><th>Expires</th><th>Status</th></tr></thead><tbody>' +
    v.map(x => { const d = left(x.exp); return `<tr><td>${esc(x.name)}</td><td>${esc(x.plate)}</td><td>${esc(x.owner)}</td><td>${fmt(x.exp)}</td><td><span class="pill ${d < 0 ? 'e' : 's'}">${d < 0 ? (-d) + ' days overdue' : d === 0 ? 'Today' : d + ' days left'}</span></td></tr>`; }).join('') + '</tbody></table>';
}
async function saveSet() {
  await chrome.storage.local.set({ [KS]: { enabled: $('en').checked, days: +$('days').value } });
  $('msg').textContent = 'Saved.'; render();
}
$('en').onchange = saveSet; $('days').onchange = saveSet;
$('test').onclick = () => { chrome.runtime.sendMessage({ type: 'test' }); $('msg').textContent = 'Test popup sent. If you do not see it, check Windows notification settings for Chrome (and Focus Assist / Do Not Disturb).'; };
render();
