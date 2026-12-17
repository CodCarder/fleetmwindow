// Fleet Permit Tracker helper for https://fees2.moi.gov.qa/ (traffic violation inquiry)
// 1) Identifies which fleet vehicle and owner a plate belongs to.
// 2) Fills the plate number or the owner's ID number from the vehicle you pick.
// 3) Compares the permit expiry date with what the site shows. The site is treated as correct:
//    mismatches are shown, can be accepted, and are queued so the tracker app can be updated.
(() => {
  if (window.__fleetHelper) return; window.__fleetHelper = true;
  const KEY = 'fleetData', KID = 'fleetOwnerIds', KCH = 'fleetChanges', KSC = 'fleetSiteChecks', KLOG = 'fleetCheckLog', KFORM = 'fleetPlateForm', KSEL = 'fleetSelected', KTC = 'fleetTypeChanges', KAUTO = 'fleetAutoFill';
  const FP = (typeof FleetPlates !== 'undefined') ? FleetPlates : null;
  let TC = [];
  const R = v => FP ? FP.resolve(v) : { type: { id: '', en: '', ar: '' }, letters: '', lettersAr: '', digits: plateDigits(v.plate) };
  let LOG = {}, FORM = {}, SITE = {};
  let DATA = null, IDS = {}, CH = [], selKey = '', ownerSel = '', root, el = {};
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const toLatin = s => String(s || '').replace(/[٠-٩]/g, d => AR.indexOf(d));
  const plateDigits = p => { const m = toLatin(p).match(/\d+/g) || []; return m.sort((a, b) => b.length - a.length)[0] || ''; };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const left = exp => { const [y, m, d] = exp.split('-').map(Number); return Math.round((new Date(y, m - 1, d) - today) / 864e5); };
  const status = exp => { const d = left(exp); return d < 0 ? 'Expired' : d === 0 ? 'Expires today' : d <= 30 ? d + (d === 1 ? ' day' : ' days') + ' to expire' : 'Valid'; };
  const fmt = exp => { const [y, m, d] = exp.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const vkey = v => v.plate + '|' + v.name;
  const idOf = v => IDS[String(v.owner).toLowerCase()] || '';
  const mask = q => q ? '••••' + q.slice(-4) : '';

  /* ---------- panel (shadow DOM so the site's styles cannot change it) ---------- */
  function build() {
    const host = document.createElement('div');
    host.id = 'fleet-permit-helper';
    host.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483647;direction:ltr';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
<style>
*{box-sizing:border-box}
.p{width:340px;max-width:calc(100vw - 32px);background:#fff;color:#10201f;border:1px solid #b9c7c5;border-radius:12px;box-shadow:0 8px 28px rgba(0,0,0,.22);font:13px/1.45 system-ui,Segoe UI,Arial,sans-serif;overflow:hidden}
.h{display:flex;justify-content:space-between;align-items:center;background:#0b6e6a;color:#fff;padding:8px 12px}
.h b{font-size:13px}
.h button{all:unset;cursor:pointer;padding:0 6px;font-size:18px;line-height:1}
.b{padding:10px 12px;display:grid;gap:8px;max-height:70vh;overflow:auto}
.b[hidden]{display:none}
label{display:grid;gap:3px;font-size:12px;color:#4b5b59}
select,input{font:inherit;padding:6px;border:1px solid #c5d0ce;border-radius:6px;width:100%}
.row{display:flex;gap:6px}
button.a{flex:1;background:#0b6e6a;color:#fff;border:0;border-radius:6px;padding:8px;cursor:pointer;font:inherit}
button.a.g{background:transparent;color:#10201f;border:1px solid #c5d0ce}
button.a.w{background:#c75d0a}
button:disabled{opacity:.5;cursor:default}
.card{border:1px solid #d6dfdd;border-radius:8px;padding:8px 10px;background:#f6f9f8}
.card.hit{border-color:#1c7a46;background:#e9f6ee}
.card.ok{border-color:#1c7a46;background:#e9f6ee}
.card.warn{border-color:#c75d0a;background:#fdf0e3}
.card b{font-size:14px}
.pill{display:inline-block;font-size:11px;font-weight:700;border-radius:99px;padding:1px 8px;margin-left:4px}
.s-exp{background:#fbe4e1;color:#c2352b}.s-soon{background:#fdebd9;color:#c75d0a}.s-ok{background:#dff1e6;color:#1c7a46}
.m{font-size:12px;color:#4b5b59}.t{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#4b5b59;font-weight:600}
hr{border:0;border-top:1px solid #e1e8e6;margin:2px 0;width:100%}
ul{margin:4px 0 0;padding-left:16px;font-size:12px}
</style>
<div class="p"><div class="h"><b>Fleet Permit Tracker</b><button id="tg" title="Show or hide" aria-label="Show or hide">–</button></div>
<div class="b" id="body">
  <div id="match"></div>
  <div id="check"></div>
  <div id="typechk"></div>
  <label>Pick an owner<select id="osel"></select></label>
  <div class="row"><button class="a" id="fillown">Fill owner ID</button><button class="a g" id="copyown">Copy owner ID</button></div>
  <label>Pick a vehicle<select id="sel"></select></label>
  <div id="picked"></div>
  <button class="a" id="fillall">Fill whole form (plate + owner ID)</button>
  <div class="row"><button class="a" id="fill">Fill plate number</button><button class="a" id="fillid">Fill ID number</button></div>
  <div class="row"><button class="a g" id="copy">Copy plate</button><button class="a g" id="copyid">Copy ID</button></div>
  <hr>
  <div class="t">Check queue</div>
  <div class="m" id="prog"></div>
  <div class="row"><input id="fine" type="number" min="0" step="1" placeholder="Fines in QAR (0 = none)" aria-label="Fines in QAR"><button class="a" id="done" style="flex:0 0 auto">Save &amp; next</button></div>
  <div class="row"><button class="a g" id="next">Skip to next</button><button class="a g" id="rep">Copy check report</button></div>
  <hr>
  <div class="t">Compare a date by hand</div>
  <div class="row"><input type="date" id="sd" aria-label="Date shown on the site"><button class="a g" id="cmp" style="flex:0 0 auto">Compare</button></div>
  <div class="m">Not found automatically? Type the expiry date you see on the site and press Compare.</div>
  <hr>
  <div id="pend"></div>
  <div class="m" id="msg"></div>
</div></div>`;
    document.documentElement.appendChild(host);
    ['tg', 'body', 'match', 'sel', 'picked', 'fill', 'fillid', 'copy', 'copyid', 'check', 'sd', 'cmp', 'pend', 'msg', 'osel', 'fillown', 'copyown', 'fillall', 'typechk', 'prog', 'fine', 'done', 'next', 'rep'].forEach(i => el[i] = root.getElementById(i));
    el.tg.onclick = () => { el.body.hidden = !el.body.hidden; el.tg.textContent = el.body.hidden ? '+' : '–'; };
    el.sel.onchange = () => { const v = DATA.vehicles[+el.sel.value]; selKey = v ? vkey(v) : ''; chrome.storage.local.set({ [KSEL]: selKey }); showPicked(); runCheck(); };
    el.fillall.onclick = fillAll; el.done.onclick = saveCheck; el.next.onclick = () => goNext(); el.rep.onclick = copyReport;
    el.fill.onclick = fillPlate;
    el.fillid.onclick = fillId;
    el.osel.onchange = () => { ownerSel = el.osel.value; const v = ownerSel ? DATA.vehicles.find(x => String(x.owner).trim().toLowerCase() === ownerSel) : selected(); if (v) { selKey = vkey(v); chrome.storage.local.set({ [KSEL]: selKey }); } fillSelect(); runCheck(); };
    el.fillown.onclick = fillOwnerId;
    el.copyown.onclick = async () => { const o = ownerIdFor(); if (!o.name) return say('Pick an owner first.'); if (!o.id) return say('No ID saved for ' + o.name + '.'); try { await navigator.clipboard.writeText(o.id); say('ID of ' + o.name + ' copied.'); } catch (e) { say('Copy was blocked by the browser.'); } };
    el.copy.onclick = async () => { const v = selected(); if (!v) return say('Pick a vehicle first.'); try { await navigator.clipboard.writeText(plateDigits(v.plate) || v.plate); say('Plate copied. Paste it into the plate number field.'); } catch (e) { say('Copy was blocked by the browser.'); } };
    el.copyid.onclick = async () => { const v = selected(); if (!v) return say('Pick a vehicle first.'); const q = idOf(v); if (!q) return say('No ID saved for owner ' + v.owner + '. Open the extension icon and load owner-ids.json.'); try { await navigator.clipboard.writeText(q); say('ID of ' + v.owner + ' copied.'); } catch (e) { say('Copy was blocked by the browser.'); } };
    el.cmp.onclick = () => { if (!el.sd.value) return say('Pick the date shown on the site first.'); runCheck(el.sd.value); };
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'use') useSiteDate(b.dataset.plate, b.dataset.name, b.dataset.date);
      if (b.dataset.act === 'settype') fillForm(false);
      if (b.dataset.act === 'usetype') useType(b.dataset.plate, b.dataset.name, b.dataset.t);
      if (b.dataset.act === 'copych') copyChanges();
      if (b.dataset.act === 'clearch') clearChanges();
    });
  }
  const say = m => { el.msg.textContent = m; };
  const selected = () => DATA && DATA.vehicles.find(v => vkey(v) === selKey) || null;
  function card(v, cls) {
    const d = left(v.exp), c = d < 0 ? 's-exp' : d <= 30 ? 's-soon' : 's-ok', q = idOf(v);
    return `<div class="card ${cls || ''}"><b>${esc(v.name)}</b><span class="pill ${c}">${esc(status(v.exp))}</span><div class="m">Plate ${esc(v.plate)} · <b>${esc(FP ? FP.describe(v) : '')}</b> · Owner <b>${esc(v.owner)}</b>${v.profile ? ' · ' + esc(v.profile) : ''}</div><div class="m">Permit expires ${fmt(v.exp)}${q ? ' · ID <b>' + esc(q) + '</b>' : ' · <span style="color:#c2352b">no ID saved. Open the extension icon and load owner-ids.json</span>'}</div></div>`;
  }
  function showPicked() { const v = selected(); el.picked.innerHTML = v ? card(v) : ''; showQueue(); }
  const ownerKey = v => String(v.owner || '').trim().toLowerCase();
  function owners() {
    const m = new Map();
    DATA.vehicles.forEach(v => { const n = String(v.owner || '').trim(); if (!n || n === '—') return; const k = n.toLowerCase(); if (!m.has(k)) m.set(k, { name: n, key: k, n: 0 }); m.get(k).n++; });
    return [...m.values()].sort((x, y) => x.name.localeCompare(y.name));
  }
  function fillSelect() {
    const off = !DATA || !DATA.vehicles.length;
    el.fill.disabled = el.fillid.disabled = el.copy.disabled = el.copyid.disabled = el.cmp.disabled = el.fillown.disabled = el.copyown.disabled = el.osel.disabled = off;
    el.fillall.disabled = el.done.disabled = el.next.disabled = el.rep.disabled = off;
    if (off) { el.sel.innerHTML = '<option>No data. Open the extension icon to import.</option>'; el.osel.innerHTML = ''; return; }
    const ol = owners(); if (ownerSel && !ol.some(o => o.key === ownerSel)) ownerSel = '';
    let v = selected() || DATA.vehicles[0];
    if (ownerSel && ownerKey(v) !== ownerSel) { const own = DATA.vehicles.find(x => ownerKey(x) === ownerSel); if (own) v = own; }
    selKey = vkey(v);
    el.osel.innerHTML = '<option value="">All owners (' + DATA.vehicles.length + ' vehicles)</option>' + ol.map(o => `<option value="${esc(o.key)}">${esc(o.name)} · ${o.n} vehicle${o.n === 1 ? '' : 's'} · ${IDS[o.key] ? '✓ ID' : 'no ID'}</option>`).join('');
    el.osel.value = ownerSel;
    el.sel.innerHTML = DATA.vehicles.map((x, i) => ({ x, i })).filter(r => !ownerSel || ownerKey(r.x) === ownerSel).map(r => `<option value="${r.i}">${esc(r.x.name)} · ${esc(r.x.plate)} · ${esc(r.x.owner)}</option>`).join('');
    el.sel.value = String(DATA.vehicles.indexOf(v)); showPicked();
  }

  /* ---------- find fields on the page ---------- */
  const visible = e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
  const PLATE_RE = /plate\s*-?\s*(no|num)|platenum|رقم\s*اللوحة|رقم\s*المركبة|vehicle\s*-?\s*num/i;
  const LETTER_RE = /letter|أحرف|حروف|code|الرمز|type|نوع/i;
  const ID_RE = /(ال)?رقم\s*(ال)?شخصي|personal\s*-?\s*(no|num)|\bqid\b|qatar\s*id|رقم\s*الهوية|\bid\s*-?\s*(no|num)/i;
  const EST_RE = /establishment|company|قيد\s*المنشأة|منشأة|companyid/i;
  function strong(e) { let t = [e.getAttribute('aria-label'), e.placeholder, e.id, e.name].join(' '); if (e.labels) for (const l of e.labels) t += ' ' + l.textContent; return t; }
  function findInput(re, not, scope) {
    const ins = [...(scope || document).querySelectorAll('input')].filter(i => !['hidden', 'checkbox', 'radio', 'button', 'submit', 'date'].includes(i.type) && visible(i) && !i.closest('#fleet-permit-helper'));
    let hit = ins.find(i => re.test(strong(i)) && !not.test(strong(i)));
    if (hit) return hit;
    for (const i of ins) { let p = i.parentElement, n = 0; while (p && n < 2) { const t = (p.innerText || '').trim(); if (t.length < 70 && re.test(t) && !not.test(t)) return i; p = p.parentElement; n++; } }
    return null;
  }
  const findPlateInput = () => findInput(PLATE_RE, LETTER_RE);
  const findIdInput = () => findInput(ID_RE, EST_RE);
  function setValue(i, v) {
    const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    d.set.call(i, v);
    ['input', 'change', 'blur'].forEach(t => i.dispatchEvent(new Event(t, { bubbles: true })));
  }
  const fillPlate = () => fillForm(false);
  function fillId() {
    const v = selected(); if (!v) return say('Pick a vehicle first.');
    const q = idOf(v); if (!q) return say('No ID number saved for owner ' + v.owner + '. Add it in the tracker (Owner IDs).');
    fillIdValue(v.owner, q);
  }
  /* the owner chosen in "Pick an owner", or the owner of the selected vehicle */
  function ownerIdFor() {
    const o = ownerSel ? owners().find(x => x.key === ownerSel) : null, name = o ? o.name : (selected() || {}).owner || '';
    return { name, id: name ? IDS[String(name).trim().toLowerCase()] || '' : '' };
  }
  function fillOwnerId() {
    const o = ownerIdFor(); if (!o.name) return say('Pick an owner first.');
    if (!o.id) return say('No ID number saved for ' + o.name + '. Add it in the tracker (Owner IDs).');
    fillIdValue(o.name, o.id);
  }
  function fillIdValue(owner, q) {
    const tab = document.querySelector('a[href="#qidNum"]'); if (tab) tab.click();
    setTimeout(async () => {
      const inp = findIdInput();
      if (inp) { setValue(inp, q); inp.focus(); say('Filled the ID number of ' + owner + ' (' + mask(q) + '). Press the site\'s search button.'); }
      else { try { await navigator.clipboard.writeText(q); } catch (e) {} say('ID number field not found. The ID of ' + owner + ' was copied. Paste it into the field.'); }
    }, 250);
  }

  /* ---------- whole plate form: remember the dropdowns per vehicle ---------- */
  const plateForm = () => document.getElementById('plateNum');
  const selId = (s, i) => s.id || s.name || '#' + i;
  document.addEventListener('change', e => {
    const f = plateForm(), v = selected();
    if (!e.isTrusted || !v || !f || e.target.tagName !== 'SELECT' || !f.contains(e.target)) return;
    const m = FORM[selKey] || (FORM[selKey] = {});
    [...f.querySelectorAll('select')].forEach((s, i) => { m[selId(s, i)] = s.value; });
    chrome.storage.local.set({ [KFORM]: FORM });
  }, true);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const fire = e => ['input', 'change', 'blur'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true })));
  const selectsIn = sc => [...sc.querySelectorAll('select')].filter(s => !s.closest('#fleet-permit-helper'));
  /* the plate type dropdown = the select whose options are the MOI plate types (found by option text, so no element id is needed) */
  const findTypeSelect = () => FP ? selectsIn(plateForm() || document).find(s => [...s.options].filter(o => FP.typeFromText(o.text)).length >= 5) || null : null;
  const LET_EN = /أحرف\s*[إا]نجليزية|english\s*letters?/i, LET_AR = /أحرف\s*عربية|arabic\s*letters?/i, LET_CODE = /الرمز|\bcode\b/i, NOT_LET = /أحرف|letters?/i;
  /* letters / code controls (input or select), found by their label text; skips the type list and the plate number box */
  function findCtl(re, not) {
    const sc = plateForm() || document, skip = findTypeSelect(), num = findPlateInput();
    const cs = [...sc.querySelectorAll('input,select')].filter(c => c !== skip && c !== num && !['hidden', 'checkbox', 'radio', 'button', 'submit'].includes(c.type) && visible(c) && !c.closest('#fleet-permit-helper'));
    let hit = cs.find(c => re.test(strong(c)) && !(not && not.test(strong(c)))); if (hit) return hit;
    for (const c of cs) { let p = c.parentElement, n = 0; while (p && n < 2) { const t = (p.innerText || p.textContent || '').trim(); if (t.length < 70 && re.test(t) && !(not && not.test(t))) return c; p = p.parentElement; n++; } }
    return null;
  }
  function setCtl(c, val) {
    if (c.tagName === 'SELECT') { const o = [...c.options].find(x => x.value === val || (FP ? FP.norm(x.text) === FP.norm(val) : x.text.trim() === val)); if (!o) return false; c.value = o.value; fire(c); return true; }
    setValue(c, val); return true;
  }
  const ctlValue = c => !c ? '' : c.tagName === 'SELECT' ? (c.selectedOptions[0] ? c.selectedOptions[0].text.trim() : '') : (c.value || '').trim();

  /* ---------- fill the whole form: type + letters + number (+ owner ID) ---------- */
  async function fillForm(withId) {
    const v = selected(); if (!v) return say('Pick a vehicle first.');
    const r = R(v), digits = r.digits || plateDigits(v.plate) || v.plate;
    const tab = document.querySelector('a[href="#plateNum"]'); if (tab) tab.click();
    await wait(250);
    const ts = findTypeSelect(), saved = FORM[selKey]; let restored = 0;
    if (saved && plateForm()) { /* remembered dropdowns (country etc.), never the type: the type comes from your data */
      const n = plateForm().querySelectorAll('select').length;
      for (let i = 0; i < n; i++) {
        const s = plateForm().querySelectorAll('select')[i]; if (!s || s === ts) continue;
        const val = saved[selId(s, i)];
        if (val === undefined || ![...s.options].some(o => o.value === val)) continue;
        if (s.value !== val) { s.value = val; s.dispatchEvent(new Event('change', { bubbles: true })); await wait(400); }
        restored++;
      }
    }
    const parts = [];
    /* 1. plate type: choosing it can reveal the letter boxes, so wait before the next step */
    if (!ts || !FP) parts.push('type list not found');
    else { const o = FP.findOption(ts.options, r.type); if (!o) parts.push('type "' + r.type.en + '" not in the list'); else { if (ts.value !== o.value) { ts.value = o.value; fire(ts); await wait(450); } parts.push('type ' + r.type.en); } }
    /* 2. letters */
    const ce = findCtl(LET_EN, LET_AR), ca = findCtl(LET_AR, LET_EN);
    if (r.letters) { const c = ce || (r.code ? null : findCtl(LET_CODE, NOT_LET)); parts.push(c ? (setCtl(c, r.letters) ? 'letters ' + r.letters : 'letters ' + r.letters + ' not in list') : 'letters box not found'); }
    if (r.code) { const cc = findCtl(LET_CODE, NOT_LET); parts.push(cc ? (setCtl(cc, r.code) ? 'code ' + r.code : 'code ' + r.code + ' not in list') : 'code box not found'); }
    if (r.lettersAr && ca) parts.push(setCtl(ca, r.lettersAr) ? 'Arabic letters ' + r.lettersAr : 'Arabic letters not in list');
    /* 3. number */
    const scope = plateForm() || document, p = findInput(PLATE_RE, LETTER_RE, scope);
    if (p) setValue(p, digits); parts.push(p ? 'number ' + digits : 'number field not found');
    /* 4. owner ID */
    if (withId) { const q = idOf(v), idBox = q ? findInput(ID_RE, EST_RE, scope) : null; if (idBox && idBox !== p) setValue(idBox, q); parts.push(!q ? 'no owner ID saved' : idBox && idBox !== p ? 'owner ID ' + mask(q) : 'owner ID field not found'); }
    say((restored ? 'Dropdowns restored. ' : '') + 'Filled: ' + parts.join(', ') + '. Check it, then press the site\'s search button.');
    scan();
  }
  const fillAll = () => fillForm(true);

  /* ---------- vehicle type check: what the page has selected vs. your data ---------- */
  function typeCheck(target) {
    if (!el.typechk) return;
    const ts = findTypeSelect();
    if (!ts || !target || !FP) { el.typechk.innerHTML = ''; return; }
    const r = R(target), o = ts.selectedOptions[0], pt = o ? FP.typeFromText(o.text) : null;
    const lc = findCtl(LET_EN, LET_AR), pl = ctlValue(lc).toUpperCase();
    if (!pt) { el.typechk.innerHTML = '<div class="card"><div class="m">Vehicle type check: no plate type chosen on the page yet. Your data says <b>' + esc(r.type.en) + '</b>. Press "Fill whole form".</div></div>'; return; }
    const letterWarn = r.letters && pl && pl !== r.letters ? '<div class="m">Letters on the page: <b>' + esc(pl) + '</b> · your data: <b>' + esc(r.letters) + '</b></div>' : '';
    if (pt.id === r.type.id && !letterWarn) { el.typechk.innerHTML = '<div class="card ok"><b>✓ Vehicle type matches</b><div class="m">' + esc(target.name) + ': ' + esc(r.type.en) + '</div></div>'; return; }
    el.typechk.innerHTML = '<div class="card warn"><b>⚠ ' + (pt.id === r.type.id ? 'Letters differ' : 'Vehicle type differs') + '</b><div class="m">' + esc(target.name) + ' · ' + esc(target.plate) + '</div>' +
      (pt.id === r.type.id ? '' : '<div class="m">Page: <b>' + esc(pt.en) + '</b> · Your data: <b>' + esc(r.type.en) + '</b></div>') + letterWarn +
      '<div class="row" style="margin-top:6px"><button class="a w" data-act="settype">Set page to my data</button>' + (pt.id === r.type.id ? '' : '<button class="a g" data-act="usetype" data-plate="' + esc(target.plate) + '" data-name="' + esc(target.name) + '" data-t="' + pt.id + '">Use page type</button>') + '</div></div>';
  }
  async function useType(plate, name, tid) {
    const v = DATA.vehicles.find(x => x.plate === plate && x.name === name); if (!v || !FP || !FP.typeById(tid)) return;
    v.ptype = tid; TC = TC.filter(c => !(c.plate === plate && c.name === name)); TC.push({ plate, name, ptype: tid, when: new Date().toISOString() });
    await chrome.storage.local.set({ [KEY]: DATA, [KTC]: TC });
    say(name + ' is now ' + FP.typeById(tid).en + '. The tracker updates automatically.'); showPicked(); scan();
  }
  async function autoFill() { /* the tracker's "Check violations on MOI" button leaves a request here */
    const r = await chrome.storage.local.get(KAUTO), a = r[KAUTO]; if (!a) return;
    await chrome.storage.local.remove(KAUTO);
    if (!a.plate || Date.now() - (a.at || 0) > 120000 || !DATA) return;
    const v = DATA.vehicles.find(x => x.plate === a.plate && (!a.name || x.name === a.name)); if (!v) return;
    selKey = vkey(v); chrome.storage.local.set({ [KSEL]: selKey }); fillSelect();
    for (let i = 0; i < 30 && !findTypeSelect(); i++) await wait(300);
    await fillForm(true);
  }

  /* ---------- check queue ---------- */
  const FRESH = 7 * 864e5;
  const lastCheck = v => { const a = (LOG[vkey(v)] || {}).when || '', s = SITE[String(v.plate).trim()], b = s && s.name === v.name ? s.checked || '' : ''; return a > b ? a : b; };
  const isDue = v => { const t = lastCheck(v); return !t || Date.now() - new Date(t) > FRESH; };
  const queue = () => ((DATA && DATA.vehicles) || []).filter(isDue).sort((a, b) => a.exp.localeCompare(b.exp));
  function showQueue() {
    if (!el.prog || !DATA) return;
    const n = DATA.vehicles.length, q = queue().length, v = selected(), l = v && LOG[vkey(v)];
    el.prog.textContent = (n - q) + ' of ' + n + ' checked in the last 7 days, ' + q + ' to go.' + (l ? ' This vehicle: ' + (l.fine === null ? 'fines not entered' : 'QAR ' + l.fine) + ' on ' + fmt(l.date) + '.' : '');
  }
  async function goNext() {
    const q = queue(); if (!q.length) { showQueue(); return say('All vehicles have been checked in the last 7 days.'); }
    const all = [...DATA.vehicles].sort((a, b) => a.exp.localeCompare(b.exp));
    const at = all.findIndex(v => vkey(v) === selKey);
    const v = all.slice(at + 1).find(isDue) || q[0];
    selKey = vkey(v); if (ownerSel && ownerKey(v) !== ownerSel) { ownerSel = ''; fillSelect(); } else el.sel.value = String(DATA.vehicles.indexOf(v)); el.fine.value = '';
    await chrome.storage.local.set({ [KSEL]: selKey }); showPicked(); await fillAll();
  }
  async function saveCheck() {
    const v = selected(); if (!v) return say('Pick a vehicle first.');
    const fine = el.fine.value === '' ? null : Math.max(0, +el.fine.value);
    const d = new Date();
    LOG[vkey(v)] = { when: d.toISOString(), date: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), fine };
    await chrome.storage.local.set({ [KLOG]: LOG }); await goNext(); showQueue();
  }
  async function copyReport() {
    const rows = [['Vehicle', 'Plate', 'Owner', 'Permit expiry', 'MOI site date', 'Last checked', 'Fines QAR']];
    [...DATA.vehicles].sort((a, b) => a.exp.localeCompare(b.exp)).forEach(v => {
      const s = SITE[String(v.plate).trim()], l = LOG[vkey(v)], t = lastCheck(v);
      rows.push([v.name, v.plate, v.owner, fmt(v.exp), s && s.name === v.name ? fmt(s.site) : '', t ? new Date(t).toLocaleDateString('en-GB') : 'Not checked', l && l.fine !== null ? l.fine : '']);
    });
    try { await navigator.clipboard.writeText(rows.map(r => r.join('\t')).join('\n')); say('Report copied. Paste it into Excel.'); } catch (e) { say('Copy was blocked by the browser.'); }
  }

  /* ---------- identify vehicle and owner ---------- */
  let hits = [];
  function scan() {
    if (!DATA || !DATA.vehicles.length) { hits = []; el.match.innerHTML = '<div class="card">No fleet data yet. Click the extension icon and import your vehicles.</div>'; return; }
    const inp = findPlateInput(), val = inp ? plateDigits(inp.value) : '';
    let how = ''; hits = [];
    if (val) { hits = DATA.vehicles.filter(v => plateDigits(v.plate) === val); how = 'Plate ' + val + ' is in your fleet';
      const ts = findTypeSelect(), pt = ts && ts.selectedOptions[0] && FP ? FP.typeFromText(ts.selectedOptions[0].text) : null;
      if (pt && hits.length > 1) { const same = hits.filter(v => R(v).type.id === pt.id); if (same.length) { hits = same; how += ' (' + pt.en + ')'; } } }
    if (!hits.length) {
      const text = toLatin(document.body.innerText || '');
      hits = DATA.vehicles.filter(v => { const d = plateDigits(v.plate); return d.length >= 4 && new RegExp('(?<!\\d)' + d + '(?!\\d)').test(text); });
      how = hits.length ? 'Plate found on this page' : '';
    }
    if (!hits.length) el.match.innerHTML = val ? `<div class="card"><b>Not in your fleet</b><div class="m">Plate ${esc(val)} does not match any saved vehicle.</div></div>` : '';
    else el.match.innerHTML = `<div class="t">${esc(how)}</div>` + hits.slice(0, 4).map(v => card(v, 'hit')).join('') + (hits.length > 4 ? `<div class="m">+${hits.length - 4} more</div>` : '');
    runCheck();
  }

  /* ---------- compare expiry date with the site ---------- */
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const mk = (y, m, d) => { y = +y; m = +m; d = +d; if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null; return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); };
  function parseDate(s) {
    s = toLatin(s || ''); let m;
    if (m = s.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/)) return mk(m[1], m[2], m[3]);
    if (m = s.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/)) return mk(m[3], m[2], m[1]);
    if (m = s.match(/(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{4})/)) { const mo = MONTHS[m[2].slice(0, 3).toLowerCase()]; return mo ? mk(m[3], mo, m[1]) : null; }
    return null;
  }
  const DATE_LABEL = /انتهاء|expir|valid\s*(until|to)|road\s*permit/i;
  function readSiteDates() {
    const lines = (document.body.innerText || '').split(/\n+/).map(s => s.trim()).filter(Boolean), out = [];
    lines.forEach((ln, i) => { if (DATE_LABEL.test(ln)) { const d = parseDate(ln) || parseDate(lines[i + 1] || ''); if (d) out.push({ label: ln.slice(0, 60), date: d }); } });
    return out;
  }
  async function recordCheck(t, date) {
    const r = await chrome.storage.local.get(KSC), sc = r[KSC] || {}, k = String(t.plate).trim(), c = sc[k];
    if (c && c.site === date && c.name === t.name) return;
    sc[k] = { plate: k, name: t.name, site: date, checked: new Date().toISOString() };
    await chrome.storage.local.set({ [KSC]: sc });
  }
  function runCheck(manual) {
    const target = (hits.length ? hits[0] : null) || selected();
    typeCheck(target);
    if (!target) { el.check.innerHTML = ''; return; }
    const site = manual ? { date: manual, label: 'Date you entered' } : (readSiteDates()[0] || null);
    if (!site) { el.check.innerHTML = `<div class="card"><div class="m">No expiry date found on this page for <b>${esc(target.name)}</b> (your data: ${fmt(target.exp)}). The violation inquiry page may not show one.</div></div>`; return; }
    /* record only when the page clearly shows one fleet vehicle and one expiry date */
    if (!manual && hits.length === 1 && new Set(readSiteDates().map(d => d.date)).size === 1) recordCheck(target, site.date).catch(() => {});
    if (site.date === target.exp) el.check.innerHTML = `<div class="card ok"><b>✓ Matches</b><div class="m">${esc(target.name)}: site and your data both say ${fmt(site.date)}.</div></div>`;
    else el.check.innerHTML = `<div class="card warn"><b>⚠ Mismatch</b><div class="m">${esc(target.name)} · ${esc(target.plate)}</div><div class="m">Site: <b>${fmt(site.date)}</b> · Your data: <b>${fmt(target.exp)}</b></div><div class="row" style="margin-top:6px"><button class="a w" data-act="use" data-plate="${esc(target.plate)}" data-name="${esc(target.name)}" data-date="${site.date}">Use site date</button></div></div>`;
  }
  async function useSiteDate(plate, name, date) {
    const v = DATA.vehicles.find(x => x.plate === plate && x.name === name); if (!v || v.exp === date) return;
    const old = v.exp; v.exp = date;
    const prev = CH.find(c => c.plate === plate && c.name === name);
    if (prev) { prev.new = date; prev.when = new Date().toISOString(); if (prev.old === date) CH = CH.filter(c => c !== prev); }
    else CH.push({ plate, name, owner: v.owner, field: 'exp', old, new: date, when: new Date().toISOString(), source: 'MOI site' });
    await chrome.storage.local.set({ [KEY]: DATA, [KCH]: CH });
    say(name + ' updated to ' + fmt(date) + '. The tracker updates automatically (at once if open, otherwise when you open it).');
    showPicked(); runCheck(); renderPending();
  }

  /* ---------- changes to send back to the tracker ---------- */
  function renderPending() {
    if (!CH.length) { el.pend.innerHTML = '<div class="m">No pending changes.</div>'; return; }
    el.pend.innerHTML = `<div class="t">Pending tracker updates (${CH.length})</div><ul>${CH.map(c => `<li>${esc(c.name)}: ${fmt(c.old)} → <b>${fmt(c.new)}</b></li>`).join('')}</ul><div class="row" style="margin-top:6px"><button class="a" data-act="copych">Copy changes for tracker</button><button class="a g" data-act="clearch">Clear</button></div>`;
  }
  async function copyChanges() {
    const txt = JSON.stringify({ app: 'fleet-permit-tracker', type: 'changes', exported: new Date().toISOString(), changes: CH }, null, 2);
    try { await navigator.clipboard.writeText(txt); say('Copied. In the tracker open Database > Apply site changes and paste.'); } catch (e) { say('Copy was blocked. Open the extension icon and use Copy changes there.'); }
  }
  async function clearChanges() { CH = []; await chrome.storage.local.set({ [KCH]: CH }); renderPending(); say('Pending changes cleared.'); }

  /* ---------- start ---------- */
  function load(cb) { chrome.storage.local.get([KEY, KID, KCH, KSC, KLOG, KFORM, KSEL, KTC], r => { TC = r[KTC] || []; SITE = r[KSC] || {}; LOG = r[KLOG] || {}; FORM = r[KFORM] || {}; if (!selKey) selKey = r[KSEL] || ''; DATA = r[KEY] || null; CH = r[KCH] || []; IDS = {}; Object.entries(r[KID] || {}).forEach(([k, v]) => IDS[k.toLowerCase()] = v); cb && cb(); }); }
  const refresh = () => { fillSelect(); scan(); renderPending(); };
  build();
  load(() => { refresh(); autoFill(); });
  chrome.storage.onChanged.addListener((c, a) => { if (a === 'local' && c[KSC]) { SITE = c[KSC].newValue || {}; showQueue(); } });
  chrome.storage.onChanged.addListener((c, a) => { if (a === 'local' && (c[KEY] || c[KID] || c[KCH])) load(refresh); });
  chrome.storage.onChanged.addListener((c, a) => { if (a === 'local' && c[KAUTO] && c[KAUTO].newValue) load(() => { refresh(); autoFill(); }); });
  let t; new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 600); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  document.addEventListener('change', () => { clearTimeout(t); t = setTimeout(scan, 250); }, true);
  document.addEventListener('input', e => { if (e.target.closest && e.target.closest('#fleet-permit-helper')) return; clearTimeout(t); t = setTimeout(scan, 300); }, true);
})();
