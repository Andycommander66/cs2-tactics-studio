// Reproducible offline audit using a read-only copy of the original board directory.
import fs from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {validateStratDocument} from '../.agents/skills/cs2-tactics-analyst/scripts/validate-strat.mjs';

const dir = process.argv[2];
if (!dir) throw Error('Usage: node tools/verify-round-library.mjs <legacy board directory>');
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const pairs = read('public/round-pairs.json');
const meta = read('public/maps/metadata.json');
const app = await createServer({configFile:false,appType:'custom',server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true}});
try {
  const {pairBoards, attachEvidence} = await app.ssrLoadModule('/src/engine/pairedReview.ts');
  const {boardActors,visibleAt,trainingActors} = await app.ssrLoadModule('/src/engine/reviewTracks.ts');
  const batches = new Map();
  const stats = {rounds:pairs.length, views:0, kills:0, trades:0, largest:0, times:[], failed:0};
  for (const pair of pairs) {
    const batch = pair[0].replace(/-\d+$/,'');
    if (!batches.has(batch)) {
      const json = gunzipSync(fs.readFileSync('public/round-evidence/'+batch+'.json.gz')).toString();
      assert(!/7656119\d{10}/.test(json));
      batches.set(batch,JSON.parse(json));
    }
    const record = batches.get(batch)[pair[0]];
    const source = pair.map(id => read(join(dir,id+'.strat.json')));
    const original = JSON.stringify(source);
    for (const i of [0,1]) {
      const start = performance.now();
      const paired = pairBoards(source[i],source[1-i]);
      const d = attachEvidence(paired,record);
      stats.times.push(performance.now()-start);
      const size = Buffer.byteLength(JSON.stringify(d));
      stats.largest = Math.max(stats.largest,size);
      const errs = await validateStratDocument(d,meta);
      if (size>524288) errs.push('over 512 KiB');
      if (errs.length && stats.failed++ < 5) console.error(d.id,errs.length,errs.slice(0,2));
      const all = boardActors(d);
      assert.equal(all.length,10);
      for (const m of d.review.moments.filter(m=>m.kind==='kill')) {
        const actor = all.find(a=>a.id===m.victim);
        assert(actor && visibleAt(actor,m.at-.001) && !visibleAt(actor,m.at));
        assert(!trainingActors(d,m.at,'both').some(a=>a.id===actor.id));
        if (!i) {stats.kills++; if (m.trade) stats.trades++;}
      }
      assert.equal(trainingActors(d,0,'both').length,10);
      stats.views++;
    }
    assert.equal(original,JSON.stringify(source));
  }
  const {times,...summary}=stats;
  times.sort((a,b)=>a-b);
  console.log({...summary,buildP95ms:times[Math.floor(times.length*.95)]});
  assert.equal(stats.failed,0);
} finally { await app.close(); }
