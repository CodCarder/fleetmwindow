// Fleet Permit Tracker - expiry notifications (service worker)
const KEY = 'fleetData', KS = 'fleetAlertSettings', KL = 'fleetLastNotified';
const DEF = { enabled: true, days: 30 };

const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const left = exp => { const [y, m, d] = exp.split('-').map(Number); return Math.round((new Date(y, m - 1, d) - today()) / 864e5); };

async function getState() {
  const r = await chrome.storage.local.get([KEY, KS, KL]);
  return { data: r[KEY], set: Object.assign({}, DEF, r[KS] || {}), last: r[KL] || '' };
}

function split(data, days) {
  const v = (data && data.vehicles) || [];
  const by = (a, b) => a.exp.localeCompare(b.exp);
  return {
    expired: v.filter(x => left(x.exp) < 0).sort(by),
    soon: v.filter(x => left(x.exp) >= 0 && left(x.exp) <= days).sort(by)
  };
}

async function check(force) {
  const { data, set, last } = await getState();
  const { expired, soon } = split(data, set.days);
  const n = expired.length + soon.length;

  // toolbar badge: red if anything expired, orange if only due soon
  chrome.action.setBadgeText({ text: n ? String(n) : '' });
  chrome.action.setBadgeBackgroundColor({ color: expired.length ? '#c2352b' : '#c75d0a' });

  if (!set.enabled || !n) return;
  const day = iso(today());
  if (!force && last === day) return; // one popup per day

  const line = (v, d) => v.name + ' (' + v.plate + ') - ' + (d < 0 ? (-d) + ' days overdue' : d === 0 ? 'expires today' : 'in ' + d + ' days');
  const all = [...expired, ...soon];
  const lines = all.slice(0, 5).map(v => line(v, left(v.exp)));
  if (all.length > 5) lines.push('+' + (all.length - 5) + ' more');

  chrome.notifications.create('fleet-expiry', {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: 'Fleet Permits: ' + expired.length + ' expired, ' + soon.length + ' due within ' + set.days + ' days',
    message: lines.join('\n'),
    priority: 2,
    requireInteraction: true // stays on screen until you close it
  });
  await chrome.storage.local.set({ [KL]: day });
}

function ensureAlarm() {
  chrome.alarms.get('fleet-check', a => { if (!a) chrome.alarms.create('fleet-check', { delayInMinutes: 1, periodInMinutes: 60 }); });
}

chrome.runtime.onInstalled.addListener(() => { ensureAlarm(); check(false); });
chrome.runtime.onStartup.addListener(() => { ensureAlarm(); check(false); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'fleet-check') check(false); });
chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && (c[KEY] || c[KS])) check(false); });
chrome.notifications.onClicked.addListener(id => {
  chrome.tabs.create({ url: chrome.runtime.getURL('alerts.html') });
  chrome.notifications.clear(id);
});
chrome.runtime.onMessage.addListener(m => { if (m && m.type === 'test') check(true); });
