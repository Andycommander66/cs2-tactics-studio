// Attach factual events to verified pairs without replacing any existing board or note.
// Usage: node tools/round-evidence.mjs <boards> <round-records> <converted> <output>
// round-records/<ct-id>.json is a decoded CS2-Rounds archive entry. Converted
// .cstec JSON from convert-demo at 16 Hz can fill missing archive entries.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, parse } from 'node:path';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

const [boards, archive, converted, out] = process.argv.slice(2);
if (!out) throw Error('Expected <boards> <round-records> <converted> <output>');
const load = file => JSON.parse(readFileSync(file, 'utf8'));
const sources = load(join(converted, 'sources.json')).map(([name, , digest, url]) => ({
  data: load(join(converted, parse(name).name + '.json')), digest, url,
}));
const pairs = load('public/round-pairs.json');
const buckets = new Map();
const credits = new Map();
const stats = { rounds: 0, kills: 0, utilities: 0, sampled: 0, bytes: 0 };
const xyz = p => p.map(x => Math.round(x * 10) / 10);
const start = a => xyz(['x','y','z'].map(key => a.keyframes[0][key]));
const diff = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
const seen = new Set();

for (const [ct,t] of pairs) {
  assert(/^v3-round-[a-z0-9]+-ct-[pehr]-\d+$/.test(ct) && /^v3-round-[a-z0-9]+-t-[pehr]-\d+$/.test(t));
  const [a,b] = [ct,t].map(id => load(join(boards, id + '.strat.json')));
  const title = a.description.split(' · ')[0];
  const num = Number(title.match(/ R(\d+)$/)[1]);
  const people = [...a.actors, ...b.actors];
  const labels = people.map(p => p.label);
  assert.equal(new Set(labels).size, 10);
  const id = name => labels.indexOf(name) + 1;
  const file = join(archive, ct + '.json');
  const events = [];
  let zero, winner, source, digest;
  const tick = time => zero + Math.round(time * 64);
  if (existsSync(file)) {
    const rec = load(file);
    assert.equal(rec.match + ' R' + rec.num, title);
    assert.equal(rec.duration, a.duration);
    assert.equal('de_' + rec.map, a.map);
    assert.equal(new Set(rec.people.map(p => p.name)).size, 10);
    for (const p of rec.people) {
      const actor = people[id(p.name) - 1];
      assert(actor && diff(start(actor), p.frames[0].slice(0,3)) < 1);
      assert.equal(p.death ?? null, rec.kills.find(k => k[2] === p.name)?.[0] ?? null);
    }
    zero = rec.t;
    winner = rec.won ? rec.side : rec.side === 'CT' ? 'T' : 'CT';
    source = rec.source;
    for (const [at, killer, victim, weapon] of rec.kills) {
      const last = people[id(victim)-1].keyframes.at(-1);
      events.push({ type:'kill', tick:tick(at), attackerId:id(killer), victimId:id(victim), weapon, vx:last.x, vy:last.y, vz:last.z });
    }
    if (rec.plant) {
      const [site, at, name, x, y, z] = rec.plant;
      events.push({ type:'bomb_planted', site, tick:tick(at), playerId:id(name), x, y, z });
    }
    for (const u of [...rec.utils,...rec.foe]) {
      if (!u.good || !(u.hit >= u.time && u.time >= 0 && u.until >= u.hit)) continue;
      const actor = people[id(u.name)-1];
      const path = u.pts.filter((_,i) => i % 4 === 0 || i === u.pts.length - 1)
        .map(([dt,...p]) => [zero+dt,...xyz(p)]);
      events.push({ type:'grenade', id:u.id, grenadeType:u.type, throwerId:id(u.name), throwerSide:actor.side,
        throwTick:tick(u.time), detonateTick:tick(u.hit), expireTick:tick(u.until), from:xyz(u.from), to:xyz(u.to), path });
    }
  } else {
    const matches = sources.filter(({data}) => data.meta.map === a.map && data.meta.players.length === 10 &&
      data.meta.players.every(p => id(p.name)) && data.rounds.some(r => r.number === num));
    assert.equal(matches.length,1,ct);
    const {data, digest:sha, url} = matches[0];
    digest = sha;
    source = url;
    const r = data.rounds.find(r => r.number === num);
    zero = r.freezeEndTick;
    // Pre-roundEndTick offline exports include exactly three seconds of post-roll.
    assert.equal((r.roundEndTick ?? r.endTick - 192) - zero, a.duration * 64);
    const slot = raw => id(data.meta.players.find(p => p.id === raw)?.name);
    const frame = r.frames.find(([time]) => time === zero)[1];
    assert.equal(new Set(frame.map(p => slot(p[0]))).size,10);
    for (const p of frame) {
      const actor = people[slot(p[0])-1];
      assert(diff(start(actor),p.slice(1,4)) < 1);
      assert.equal(p[11] & 128 ? 'CT' : 'T', actor.side);
    }
    winner = r.winner;
    for (const event of r.events) {
      if (!['kill','grenade','hurt','blind','bomb_planted','bomb_defused','bomb_exploded'].includes(event.type)) continue;
      const when = event.tick ?? event.throwTick;
      if (when < zero || when > tick(a.duration)) continue;
      const e = {...event};
      for (const k of ['throwerId','killerId','attackerId','assisterId','victimId','playerId']) {
        if (e[k] !== undefined) e[k] = slot(e[k]);
      }
      if (e.type === 'grenade') e.id = 'u' + events.length;
      events.push(e);
    }
  }
  assert(Number.isInteger(zero) && zero > 0);
  assert(!seen.has(source + '#' + zero));
  seen.add(source + '#' + zero);
  for (let i=0; i<10; i++) {
    const death = events.find(e => e.type === 'kill' && e.victimId === i+1);
    const until = death ? (death.tick-zero)/64 : a.duration;
    assert(Math.abs(until-people[i].keyframes.at(-1).t) <= .125, ct+' · '+labels[i]);
  }
  for (const e of events) {
    if (e.type === 'kill') { assert(e.victimId); stats.kills++; }
    if (e.type === 'grenade') { assert(e.throwerId); stats.utilities++; if (e.path?.length>1) stats.sampled++; }
  }
  assert(/^https:\/\/(huggingface.co|github.com)\//.test(source));
  credits.set(source,digest);
  const bucket = ct.replace(/-\d+$/, '');
  const batch = buckets.get(bucket) ?? {};
  batch[ct] = { ids:[ct,t], title, duration:a.duration, map:a.map, labels, start:people.map(start), source, digest, zero, winner, events };
  buckets.set(bucket,batch);
  stats.rounds++;
}
mkdirSync(out,{recursive:true});
for (const [name, batch] of buckets) {
  const text = JSON.stringify(batch);
  assert(!/7656119\d{10}/.test(text));
  const data = gzipSync(text,{level:9});
  stats.bytes += data.length;
  writeFileSync(join(out,name+'.json.gz'), data);
}
writeFileSync(join(out,'SOURCES.txt'), [
  'Round evidence for CS2 Tactical Studio',
  'Derived match events, player-slot mappings and sampled flights. No raw demos or account IDs.',
  'Sources include the user-supplied CS2-MatchBoards archive and additional converted fixture demos.',
  'OpenCS2 dataset by blanchon (CC BY 4.0) · https://huggingface.co/datasets/blanchon/opencs2_dataset_demo',
  'https://creativecommons.org/licenses/by/4.0/ · AWPy fixtures · https://github.com/pnxenopoulos/awpy-fixtures',
  ...[...credits].sort().map(([url,digest]) => url + (digest ? '  SHA256 '+digest : '')), '',
].join('\n'));
console.log(stats);
