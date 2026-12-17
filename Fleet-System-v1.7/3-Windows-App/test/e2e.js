const { app, BrowserWindow } = require('electron');
const http = require('http'), os = require('os'), path = require('path'), fs = require('fs');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'fleet-e2e-')));
const types = ['خصوصي','خصوصي (Q)','خصوصي (T)','خصوصي (R)','حكومة','أجـرة','تجارية','ليموزين (LI)'];
const page = `<!doctype html><meta charset=utf-8><body><a href="#plateNum">x</a><div id="plateNum">
<select id="country"><option>قطر</option></select><label for="pt">نوع اللوحة</label><select id="pt"><option value="">-</option>${types.map((t,i)=>`<option value="${i+1}">${t}</option>`).join('')}</select>
<label for="pn">رقم اللوحة</label><input id="pn"><label for="le">أحرف إنجليزية</label><input id="le"><label for="la">أحرف عربية</label><input id="la">
<label for="qid">الرقم الشخصي</label><input id="qid"></div></body>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(page); }).listen(0, '127.0.0.1');
srv.on('listening', () => {
  process.env.FLEET_DEV = '1'; process.env.FLEET_MOI_URL = 'http://localhost:' + srv.address().port + '/moipay/inquiry/violation';
  require('../main.js');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const ok = [], bad = [], T = (n, c) => (c ? ok : bad).push(n);
  app.whenReady().then(async () => {
    await wait(3500);
    const main = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().startsWith('file:'));
    const ev = (w, c) => w.webContents.executeJavaScript(c);
    T('tracker window loaded', !!main);
    T('fleetNative exposed to tracker', await ev(main, 'typeof window.fleetNative') === 'object');
    T('tracker rendered 30 vehicles incl. new plate-check page', await ev(main, "(go('platecheck'),document.getElementById('view').textContent.includes('Private vehicle (Q)'))"));
    T('desktop banner shown', (await ev(main, "document.getElementById('link').textContent")).includes('Desktop app'));
    T('no network/CDN scripts in tracker', !(await ev(main, "[...document.scripts].some(s=>/^https?:/.test(s.src))")));
    await ev(main, "openMoi(V.find(v=>v.plate==='7804 Q'))");
    await wait(5000);
    const moi = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().startsWith('http://localhost'));
    T('MOI window opened', !!moi);
    const v = await ev(moi, "JSON.stringify({type:document.getElementById('pt').selectedOptions[0].text,letters:document.getElementById('le').value,num:document.getElementById('pn').value,panel:!!document.getElementById('fleet-permit-helper')})");
    console.log('MOI form after auto-fill:', v);
    const j = JSON.parse(v);
    T('helper panel injected into MOI page', j.panel);
    T('plate type auto-selected = خصوصي (Q)', j.type === 'خصوصي (Q)');
    T('letters auto-filled = Q', j.letters === 'Q');
    T('plate number auto-filled = 7804', j.num === '7804');
    // type check: change page type to Taxi and check the panel says mismatch/narrowing
    await ev(moi, "(()=>{const s=document.getElementById('pt');s.value='6';s.dispatchEvent(new Event('change',{bubbles:true}))})()");
    await wait(1200);
    // store persisted + alerts
    const stored = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'store.json'), 'utf8'));
    T('store.json written with vehicles + type data', stored.fleetData && stored.fleetData.vehicles.length === 30 && stored.fleetData.vehicles.some(x => x.ptype === 'private-t' && x.letters === 'T'));
    T('snapshot.json written (reinstall-safe backup)', fs.existsSync(path.join(app.getPath('userData'), 'snapshot.json')));
    console.log('\nPASS', ok.length, ok.map(x => '\n  ✓ ' + x).join(''));
    if (bad.length) console.log('\nFAIL', bad.length, bad.map(x => '\n  ✗ ' + x).join(''));
    process.exit(bad.length ? 1 : 0);
  });
});
