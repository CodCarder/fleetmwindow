const P=require('./plates.src.js');const assert=require('assert');
// real fleet plates
const r=p=>P.resolve({plate:p});
assert.equal(r('T 970842').type.id,'private-t'); assert.equal(r('T 970842').digits,'970842');
assert.equal(r('7804 Q').type.id,'private-q'); assert.equal(r('51960').type.id,'private'); assert.equal(r('51960').source,'default');
assert.equal(r('MO 4455').type.id,'moto-mo'); assert.equal(r('٥١٩٦٠').digits,'51960');
// explicit type wins; conflict detection
assert.equal(P.resolve({plate:'1234',ptype:'taxi'}).type.id,'taxi');
assert.equal(P.resolve({plate:'7804 Q',ptype:'taxi'}).conflict,true);
assert.equal(P.resolve({plate:'1234',ptype:'private-q'}).letters,'Q');
// site option texts exactly as on MOI (stray spaces/tatweel)
const site=['خصوصي','خصوصي (Q)','أجـرة','آليــات','هيئة الا مم المتحدة','ليموزين (LI)','دراجة نارية خصوصية (MO)','سطحه (FD)','مركبة أثرية (AQ)'];
const want=['private','private-q','taxi','machinery','un','limo-li','moto-mo','flatbed-fd','antique-aq'];
site.forEach((s,i)=>assert.equal((P.typeFromText(s)||{}).id,want[i],s));
// findOption round trip for all 36 types
const opts=P.TYPES.map(t=>({text:t.ar,value:t.id}));
P.TYPES.forEach(t=>assert.equal(P.findOption(opts,t).value,t.id));
// 'private' must not match 'private (Q)'
assert.equal(P.findOption([{text:'خصوصي (Q)'},{text:'خصوصي'}],P.typeById('private')).text,'خصوصي');
// audit
const a=P.audit([{plate:'1234'},{plate:'1234'},{plate:'T 55'}]);
assert.deepEqual(a[1].issues,['notype','duplicate']);
console.log('all plate tests passed, types:',P.TYPES.length);
