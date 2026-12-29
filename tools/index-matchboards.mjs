// Local only. Validate the round identity before pairing any legacy viewpoint.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [dir, out] = process.argv.slice(2);
if (!dir || !out) throw Error('Usage: node tools/index-matchboards.mjs <directory> <pairs.json>');
const groups = new Map();
for (const name of (await readdir(dir)).sort()) {
  if (!/^v3-round-[a-z0-9]+-(ct|t)-[pehr]-\d+\.strat\.json$/.test(name)) continue;
  const doc = JSON.parse(await readFile(join(dir, name), 'utf8'));
  const key = doc.description.match(/^(.+? R\d+) · /)?.[1];
  if (!key || name !== doc.id + '.strat.json' || !['CT', 'T'].includes(doc.side) ||
      !doc.id.startsWith('v3-round-' + doc.map.slice(3) + '-' + doc.side.toLowerCase() + '-') ||
      !doc.actors.every(a => a.side === doc.side)) throw Error('Invalid source for ' + name);
  const identity = JSON.stringify([doc.map, key, doc.duration]);
  const group = groups.get(identity) || {};
  if (group[doc.side]) throw Error('Ambiguous match: ' + name);
  group[doc.side] = doc.id;
  groups.set(identity, group);
}
const pairs = [...groups.values()].filter(p => p.CT && p.T).map(p => [p.CT, p.T]);
if (!pairs.length || pairs.length !== groups.size) throw Error('Missing opposite viewpoint');
await writeFile(out, '[\n' + pairs.map(p => '  ' + JSON.stringify(p)).join(',\n') + '\n]\n');
console.log('Verified pairs:', pairs.length);
