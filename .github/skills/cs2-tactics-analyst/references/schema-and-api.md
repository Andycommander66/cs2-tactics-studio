# CS2 Tactical Studio — Schemas, Embeds & Sync API

## 1. World <-> Radar Formula
```text
radarX = (worldX - pos_x) / scale
radarY = (pos_y - worldY) / scale

worldX = pos_x + radarX * scale
worldY = pos_y - radarY * scale
```
Multi-floor threshold (`z < lowerMaxZ` => `'lower'`):
- `de_nuke`: `-495`
- `de_vertigo`: `11700`
- `de_train`: `-50`

## 2. `.strat.json` v1 Contract
- `version`: `1`
- `id`: `/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,79}$/`
- `title`: non-empty string
- `map`: `'de_mirage' | 'de_dust2' | 'de_inferno' | 'de_nuke' | 'de_ancient' | 'de_anubis' | 'de_train' | 'de_overpass' | 'de_vertigo'`
- `side`: `'T' | 'CT'`
- `duration`: seconds (`5..180`)
- `phases`: `[{ id, title, start, end, note? }]`
- `actors`: `[{ id, side, slot, label, keyframes: [{ t, x, y, z, yaw? }] }]`
- `utilities`: `[{ id, type: 'smoke'|'flash'|'molotov'|'incendiary'|'he', actorId, tThrow, flightSec, durationSec, from: [x,y,z], to: [x,y,z], label }]`
- `lineups`: `[{ id, type, title, throwType, from: [x,y,z], to: [x,y,z], note }]`

### Recorded review and manual practice

Manual v1 boards may start with no actors and no phases. Allow up to five slots for each team. A recorded round keeps the focus team in actors and utilities. The optional review v1 object holds opponents, opposingUtilities, sourceName, sourceDigest (SHA256 of the input), round, tickRate, freezeTick, caveats, roles and time-sorted moments. An agent-authored teaching board requires the source digest and explicit role and decision notes.

Each measured actor has recording.from, optional exclusive until with reason kill, hp or track-end, and optional gaps of unavailable samples. Times are seconds since freeze end. Do not use auto-routing or smooth over gaps. Sampled flights carry [seconds,x,y,z] and an evidence value. Endpoints are schematic, and possible drops cannot establish a lineup.

Moments separate fact, opponent and context from automatic hypothesis, author reading and practice call. Support uses 3D distance immediately before a loss. Trade means the next eligible teammate killed the original attacker within five seconds. It cannot establish visibility. Practice snapshots carry practice.sourceId, round and at, contain only current visible positions at zero, and omit future events, recorded lifetimes and deaths.

## 3. MkDocs Embed HTML Attributes
```html
<div class="cs2-tactics-embed"
     data-mode="replay"
     data-src="./demos/mirage-real.cstec.json.gz"
     data-round="4"
     data-style="official"
     data-height="600px"></div>

<div class="cs2-tactics-embed"
     data-mode="strat"
     data-src="../assets/strats/custom-id.strat.json"
     data-present="1"
     data-style="official"
     data-t="8.0"
     data-height="580px"></div>
```

## 4. Notes Sync REST Endpoints
- `GET /assets/cs2-notes-capabilities.json` -> `{"syncApi": true | false}`
- `GET /api/notes/health` -> `{"ok": true, "writable": true, "authRequired": boolean}`
- `GET / PUT / DELETE /api/notes/:slug` (Header `X-Notes-Token` if auth enabled)
- `PUT /api/notes/strat/:id`
- `GET / POST / DELETE /api/notes/images`
