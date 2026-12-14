import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const get = p => readFileSync(join(root, p));
const json = p => JSON.parse(get('kit/' + p).toString('utf8'));
const manifest = json('manifest.json');
const errors = [];
for (const entry of manifest.files) {
  try {
    const b = get(entry.path);
    if(b.length !== entry.bytes || createHash('sha256').update(b).digest('hex') !== entry.sha256)
      errors.push('변경됨  ' + entry.path);
  } catch { errors.push('누락됨  ' + entry.path); }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const png = p => {
  const b = get('kit/' + p);
  assert.equal(b.subarray(0,8).toString('hex'), '89504e470d0a1a0a',p);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};
const refs = json('design/screens.json'), users = json('design/demo-accounts.json');
const avatars = json('public/brand/avatars/index.json'), cases = json('checks/acceptance.json');
assert.equal(refs.length,16);
refs.forEach((r,i)=>{
  assert.equal(r.page,i+1);
  assert.deepEqual(png(r.png),[r.referenceWidth,r.referenceHeight],r.png);
});
assert.equal(avatars.length,30);
assert.equal(readdirSync(join(root,'kit/public/brand/avatars')).filter(p=>p.endsWith('.png')).length,30);
avatars.forEach((a,i)=>{
  assert.equal(a.id,i+1);
  assert.equal(a.src,'/brand/avatars/avatar-'+String(i+1).padStart(2,'0')+'.png');
  assert.deepEqual(png('public'+a.src),a.sourceRect.slice(-2));
});
assert.equal(users.length,9);
assert.equal(new Set(users.map(u=>u.id)).size,9);
users.forEach((u,i)=>{
  assert.equal(u.screen,i+3);
  assert.equal(u.landing,refs[u.screen-1].url);
  assert.equal(u.avatarUrl,avatars[u.avatarId-1].src);
  assert.equal(u.sampleKpis.length,4);
  assert.equal(u.sampleRows.length,3);
});
for(const f of ['hero','login','share']) png('public/brand/'+f+'.png');
assert.equal(cases.length,32);
cases.forEach((c,i)=>{
  assert.equal(c.id,'V3-'+String(i+1).padStart(2,'0'));
  assert.ok(c.case && c.expect);
  assert.equal(c.milestone, i===9?'live':i===11?'integration':'pilot');
});
const {brandA:a,brandB:b,independentCases:t}=json('checks/fixtures.json');
const sum=o=>Object.values(o).reduce((x,y)=>x+y,0);
assert.equal(a.received+a.short,a.expected);
assert.equal(a.accepted+a.quarantined,a.received);
assert.equal(a.received-sum(a.handover),a.onHand);
assert.equal(sum(a.locations),a.onHand);
assert.equal(a.onHand-a.reservedShelf-a.reservedStaging-a.quarantined-a.safety,a.available);
assert.equal(b.received-b.handed,b.onHand);
assert.equal(b.onHand-b.exampleReserved-b.exampleSafety,b.available);
const {billing:f,live:l,procurement:p,cartons:c,bundle:s,ownership:o}=t;
assert.equal(l.start,a.available); assert.equal(l.start-l.hold,l.remaining);
assert.equal(l.hold-l.converted,l.released); assert.equal(l.remaining+l.released,l.availableAfter);
assert.equal(c.packSize*c.cartons+c.singles,c.units);
assert.equal(Math.floor(Math.min(s.cream/s.perSetCream,s.mask/s.perSetMask)),s.sets);
assert.equal(o.consignedOrder-o.consigned,o.short);
assert.equal(Math.ceil((p.daily*(p.lead+p.review)+p.safety-p.normal+p.reserved-p.scheduled)/p.packSize)*p.packSize,p.suggested);
assert.equal(f.boxes*f.basePerBoxKRW+(f.units-f.boxes*f.includedPerBox)*f.additionalPerUnitKRW,f.expectedKRW);
console.log('자료 검사 완료 | SHA-256 '+manifest.files.length+'개 일치 | 시안 16 · 계정 9 · 이미지 3 · 프로필 30 · 검수 정의 32');
console.log('예시 산식 일치 | 보유 '+a.onHand+' · 판매 가능 '+a.available+' · 발주 '+p.suggested+' · 정산 '+f.expectedKRW+'원');
console.log('자료 검사 결과입니다. 앱 동작과 실연동은 개발 후 검증합니다.');
const config=json('project.json'),more=json('checks/izbeau.json')
assert.equal(config.port,3097)
assert.equal(config.url,'http://localhost:3097')
assert.equal(config.repository,'https://github.com/nan29077/izbeaulogistics')
assert.equal(config.root,'E:\\프로젝트\\이즈뷰물류다')
assert.equal(more.length,8)
assert.equal(json('preview/views.json').length,16)
const prompt=get('CODEX_PROMPT.md').toString('utf8')
for(const item of [config.root,config.repository,config.url,config.name,config.start,config.stop]) assert.ok(prompt.includes(item),item)
for(const f of [config.start,config.stop])assert.ok(get(f).toString().includes('kit\\preview.mjs'))
for(const n of [16,32,48])assert.deepEqual(png('public/brand/identity/favicon-'+n+'.png'),[n,n])
assert.equal(get('kit/public/brand/identity/favicon.ico').readUInt16LE(4),3)
console.log('V4.1 브랜드와 프로젝트 설정 일치 | 3097 · 기존 32건 + 추가 8건 = 검수 항목 40건')

assert.equal(config.version,'4.1')
const identity='kit/public/brand/identity/'
const mark=get(identity+'logo.svg').toString()
assert.ok(mark.includes('translate(5.403 13)') && mark.includes('translate(6 63)'))
assert.ok(!mark.includes('#74C4FA'))
const favicon=get(identity+'favicon.svg').toString()
assert.ok(favicon.includes('#FF99BD') && favicon.includes('#3A91F2'))
assert.equal(favicon,get(identity+'symbol.svg').toString())
for(const w of [192,512])assert.deepEqual(png('public/brand/identity/icon-'+w+'.png'),[w,w])
assert.deepEqual(png('public/brand/identity/apple-touch-icon.png'),[180,180])
console.log('V4.1  글자 로고 좌측 정렬 · 종이비행기 아이콘 확인')
