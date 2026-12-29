// The browser and agents share the exact same event clock and track builder.
import { build } from 'vite';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import { resolveMapsMetaPath, validateStratDocument } from '../.agents/skills/cs2-tactics-analyst/scripts/validate-strat.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const usage = 'node tools/create-round-board.mjs --input match.dem --round 3 --side CT --out lesson.strat.json [--outline guide.json | --annotations guide.json] [--keep-names] [--en] [--title "Title"]';

async function engine() {
  const result = await build({
    root, configFile: false, logLevel: 'error', publicDir: false,
    build: { write:false, target:'node20', minify:false,
      lib:{entry:join(root,'src/engine/roundReview.ts'),formats:['es'],fileName:'review'} },
  });
  const chunk = (Array.isArray(result) ? result[0] : result).output.find(c => c.isEntry);
  return import('data:text/javascript;base64,' + Buffer.from(chunk.code).toString('base64'));
}

async function replay(input, number) {
  if (/\.dem$/i.test(input)) {
    const dir = await mkdtemp(join(tmpdir(),'studio-round-'));
    try {
      const converted = join(dir,'match.cstec.json');
      execFileSync(process.execPath,[join(root,'tools/convert-demo.mjs'),input,'--out='+converted,'--rounds='+number,'--sample=16'],{cwd:root,stdio:'inherit'});
      return JSON.parse(await readFile(converted,'utf8'));
    } finally { await rm(dir,{recursive:true,force:true}); }
  }
  const data = await readFile(input);
  const json = data[0]===31 && data[1]===139 ? gunzipSync(data) : data;
  return JSON.parse(json.toString('utf8').replace(/^\uFEFF/,''));
}

async function main() {
  const {values:args} = parseArgs({options:{
    input:{type:'string'}, side:{type:'string'}, round:{type:'string'}, out:{type:'string'}, title:{type:'string'},
    outline:{type:'string'}, annotations:{type:'string'}, 'keep-names':{type:'boolean'}, en:{type:'boolean'}, help:{type:'boolean'},
  }});
  if (args.help) return console.log(usage);
  const number = Number(args.round);
  if (!args.input || !Number.isInteger(number) || number < 1 || !['CT','T'].includes(args.side) ||
      !/^[A-Za-z0-9][A-Za-z0-9_-]{1,79}\.strat\.json$/.test(basename(args.out || '')) ||
      (args.outline && args.annotations)) throw Error(usage);
  const files = [args.input,args.out,args.annotations,args.outline].filter(Boolean).map(p=>resolve(p).toLowerCase());
  if (new Set(files).size !== files.length) throw Error('Use distinct input, annotations and output paths.');
  const input = resolve(args.input);
  const hash = createHash('sha256');
  for await (const part of createReadStream(input)) hash.update(part);
  const sourceDigest = hash.digest('hex');
  const demo = await replay(input,number);
  const rounds = demo.rounds?.filter(r => r.number === number) ?? [];
  if (rounds.length !== 1) throw Error('Expected exactly one matching round number in the replay');
  const { makeReview } = await engine();
  const doc = makeReview(demo,rounds[0],{
    id:basename(args.out,'.strat.json'), title:args.title, side:args.side, sourceDigest,
    anonymize:!args['keep-names'], en:!!args.en,
  });
  const review = doc.review;
  const identity = {sourceDigest,round:number,side:doc.side,map:doc.map,freezeTick:review.freezeTick};
  const roles = Object.fromEntries(doc.actors.map(actor => [actor.id,'']));
  const moments = Object.fromEntries(review.moments.map(m => [m.id,{
    at:m.at, fact:m.fact, opponent:m.opponent, context:m.context, reading:'', call:'',
  }]));
  if (args.annotations) {
    const data = JSON.parse((await readFile(args.annotations,'utf8')).replace(/^\uFEFF/,''));
    for (const [k,v] of Object.entries(identity)) if (data[k] !== v) throw Error('Wrong match, round or team in annotations · ' + k);
    for (const [id,role] of Object.entries(data.roles || {})) {
      if (!Object.hasOwn(roles,id) || typeof role !== 'string') throw Error('Unknown role or missing text · '+id);
      roles[id] = role.trim();
    }
    review.roles = roles;
    for (const [id,text] of Object.entries(data.moments || {})) {
      const m = review.moments.find(p => p.id === id);
      if (!m || !text || m.at !== text.at || m.fact !== text.fact || m.opponent !== text.opponent)
        throw Error('Stale evidence for ' + id + ' · regenerate the outline');
      for (const field of ['reading','call']) {
        if (typeof text[field] !== 'string') throw Error('Expected text at '+id+'.'+field);
        if (text[field].trim()) m[field] = text[field].trim();
      }
    }
  }
  const meta = JSON.parse(await readFile(resolveMapsMetaPath(),'utf8'));
  const errors = await validateStratDocument(doc,meta,{teaching:!!args.annotations});
  if (errors.length) throw Error(errors.join('\n'));
  const json = JSON.stringify(doc);
  if (/7656119\d{10}/.test(json)) throw Error('Steam64 data in board');
  if (Buffer.byteLength(json) > 512*1024) throw Error('Board exceeds the notes API limit of 512 KiB');
  if (args.outline) await writeFile(args.outline, JSON.stringify({...identity,roles,moments},null,2)+'\n',{flag:'wx'});
  await writeFile(args.out,json);
  console.log(args.annotations ? 'Annotated review' : 'Draft · needs tactical annotations',doc.map,doc.side,
    'R'+number,doc.actors.length+'v'+review.opponents.length,review.moments.length+' events',Buffer.byteLength(json)+' bytes');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
