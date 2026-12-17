/* Fleet plates: Qatar MOI plate types + plate parsing. Shared by the tracker, the MOI helper and the desktop app.
   The 36 types are the ones offered by https://fees2.moi.gov.qa/moipay/inquiry/violation (field "نوع اللوحة"). */
(function (root) {
  /* en = the English name MOI itself uses (from your uploaded list); alts = other spellings the page or older data may use */
  const T = (id, ar, en, code, alts) => ({ id, ar, en, code: code || '', alts: alts || [] });
  const TYPES = [
    T('private', 'خصوصي', 'Private vehicle', '', ['Private']),
    T('private-q', 'خصوصي (Q)', 'Private vehicle (Q)', 'Q'),
    T('private-t', 'خصوصي (T)', 'Private vehicle (T)', 'T'),
    T('private-r', 'خصوصي (R)', 'Private vehicle (R)', 'R'),
    T('government', 'حكومة', 'Government vehicle', '', ['Government']),
    T('diplomatic', 'هيئة دبلوماسية', 'Diplomatic', '', ['Diplomatic body']),
    T('police', 'شرطة', 'Police'),
    T('police-moto', 'دراجة نارية شرطة', 'Police motorcycle'),
    T('moto-mo', 'دراجة نارية خصوصية (MO)', 'Private motorcycle (MO)', 'MO'),
    T('taxi', 'أجرة', 'Taxi'),
    T('commercial', 'تجارية', 'Commercial'),
    T('transport-pr', 'نقل خاص (PR)', 'Private transportation (PR)', 'PR'),
    T('machinery', 'آليات', 'Heavy equipment', '', ['Machinery', 'Mechanical']),
    T('trailer', 'مقطورة', 'Trailer'),
    T('public-transport', 'نقل عام', 'Public transportation', '', ['Public transport']),
    T('un', 'هيئة الأمم المتحدة', 'United Nations', '', ['United Nations body']),
    T('export-ex', 'تصدير (EX)', 'Export (EX)', 'EX'),
    T('gov-machinery', 'آليات حكومية', 'Government mechanical', '', ['Government machinery']),
    T('trial', 'تحت التجربة', 'Under experiment', '', ['Under trial']),
    T('gov-trailer', 'مقطورة حكومية', 'Government trailers', '', ['Government trailer']),
    T('lekhwiya-car', 'سيارة لخويا', 'Lekhoya car', '', ['Lekhwiya car']),
    T('lekhwiya-moto', 'دراجة لخويا', 'Lekhoya motorcycle', '', ['Lekhwiya motorcycle']),
    T('amiri-guard-car', 'سيارة الحرس الأميري', 'Amiri Guard car'),
    T('amiri-guard-moto', 'دراجة الحرس الأميري', 'Amiri Guard motorcycle'),
    T('limo-li', 'ليموزين (LI)', 'Limousine (LI)', 'LI'),
    T('armed-forces', 'القوات المسلحة القطرية', 'Qatar Armed Forces', '', ['Armed forces']),
    T('temp-entry-en', 'ادخال مؤقت (EN)', 'Temporary entry (EN)', 'EN'),
    T('equipment', 'معدة', 'Equipment'),
    T('truck-tk', 'شاحنة خاصة (TK)', 'Truck (TK)', 'TK', ['Private truck (TK)']),
    T('bus-bs', 'حافلة خاصة (BS)', 'Bus (BS)', 'BS', ['Private bus (BS)']),
    T('flatbed-fd', 'سطحه (FD)', 'Flatbed (FD)', 'FD'),
    T('breakdown-bn', 'باركدون (BN)', 'Breakdown (BN)', 'BN', ['Barcodon (BN)']),
    T('motorhome-mh', 'منزل متنقل (MH)', 'Motor home (MH)', 'MH', ['Motorhome (MH)']),
    T('protocol-ap', 'التشريفات الأميرية (AP)', 'Amiri Protocol (AP)', 'AP'),
    T('temp-exit-te', 'خروج مؤقت (TE)', 'Temporary exit (TE)', 'TE'),
    T('antique-aq', 'مركبة أثرية (AQ)', 'Antique car (AQ)', 'AQ', ['Antique vehicle (AQ)'])
  ];
  const LEGACY = { 'barcodon-bn': 'breakdown-bn' }; /* id used in v1.7.0 */
  const BY_ID = {}; TYPES.forEach(t => BY_ID[t.id] = t);
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const toLatin = s => String(s == null ? '' : s).replace(/[٠-٩]/g, d => AR_DIGITS.indexOf(d));

  /* Arabic-safe comparison key: no tatweel, no diacritics, alef/ya/ta-marbuta unified, no spaces */
  const norm = s => String(s == null ? '' : s).toLowerCase()
    .replace(/[\u0640\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[\s\u00A0]+/g, '');
  TYPES.forEach(t => { t.nAr = norm(t.ar); t.nEn = norm(t.en); t.names = [t.nAr, t.nEn].concat(t.alts.map(norm)); });

  function parsePlate(raw) {
    const s = toLatin(raw).trim();
    const digits = (s.match(/\d+/g) || []).sort((a, b) => b.length - a.length)[0] || '';
    const rest = s.replace(/\d+/g, ' ');
    return {
      digits,
      latin: (rest.match(/[A-Za-z]+/g) || []).join('').toUpperCase(),
      arabic: (rest.match(/[\u0600-\u06FF]+/g) || []).join('')
    };
  }
  const typeById = id => BY_ID[id] || BY_ID[LEGACY[id]] || null;
  const byCode = code => code ? TYPES.find(t => t.code === String(code).toUpperCase()) || null : null;

  /* resolve(v): which type is this vehicle? source = set (you chose it) | letters (read from the plate) | default (assumed Private) */
  function resolve(v) {
    const p = parsePlate(v && v.plate);
    let type = null, source = '';
    if (v && v.ptype && typeById(v.ptype)) { type = typeById(v.ptype); source = 'set'; }
    else if (byCode(p.latin)) { type = byCode(p.latin); source = 'letters'; }
    else { type = BY_ID.private; source = 'default'; }
    const letters = String((v && v.letters) || '').toUpperCase().replace(/[^A-Z]/g, '') || p.latin || type.code || '';
    const lettersAr = String((v && v.lettersAr) || '') || p.arabic || '';
    const hint = byCode(letters);
    const conflict = !!(letters && hint && hint.id !== type.id && source === 'set');
    const code = String((v && v.code) || '').trim(); /* plate code (الرمز) - only used when you enter one */
    return { type, source, letters, lettersAr, code, digits: p.digits, conflict, hint };
  }
  const typeLabel = v => resolve(v).type.en;
  const fullKey = v => { const r = resolve(v); return r.type.id + '|' + r.letters + '|' + r.digits; };
  /* what to show: "Private (Q) · Q 7804" */
  const describe = v => { const r = resolve(v); return r.type.en + (r.letters && r.type.code !== r.letters ? ' · ' + r.letters : ''); };

  /* match a dropdown option text from the MOI page to one of our types */
  function typeFromText(text) {
    const n = norm(text); if (!n) return null;
    const t = TYPES.find(x => x.names.includes(n));
    if (t) return t;
    const m = String(text).match(/\(\s*([A-Za-z]{1,3})\s*\)/);
    if (m && byCode(m[1])) return byCode(m[1]);
    return null;
  }
  /* pick the option that is this type (select.options is array-like) */
  function findOption(options, type) {
    const arr = Array.from(options || []);
    return arr.find(o => type.names.includes(norm(o.text))) ||
      (type.code ? arr.find(o => new RegExp('\\(\\s*' + type.code + '\\s*\\)', 'i').test(o.text)) : null) || null;
  }

  /* data-quality checks used by the tracker's "Plate check" page */
  function audit(list) {
    const seen = new Map();
    return list.map(v => {
      const r = resolve(v), k = r.type.id + '|' + r.letters + '|' + r.digits, issues = [];
      if (!r.digits) issues.push('nonumber');
      if (r.source === 'default') issues.push('notype');
      if (r.source === 'letters') issues.push('autodetected');
      if (r.conflict) issues.push('conflict');
      if (r.digits) { if (seen.has(k)) { issues.push('duplicate'); seen.get(k).push('duplicate-of'); } else seen.set(k, []); }
      return { v, r, issues };
    });
  }

  const api = { TYPES, typeById, byCode, parsePlate, resolve, typeLabel, describe, fullKey, norm, toLatin, typeFromText, findOption, audit };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FleetPlates = api;
})(typeof self !== 'undefined' ? self : this);
