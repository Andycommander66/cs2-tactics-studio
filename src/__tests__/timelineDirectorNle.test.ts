import { describe, expect, it } from 'vitest';
import { CS_MAPS } from '../data/maps';
import { MIRAGE_A_EXEC_STRAT } from '../data/strats/mirageAExec';
import {
  applyTeamLoadoutPreset,
  buildTimelineClipboard,
  cutTimelineClips,
  moveOrDuplicateHoldToTrack,
  moveOrDuplicateUtilityToTrack,
  pasteBuddyTradeRoute,
  pasteTimelineClips,
  recordDirectorActorMove,
  rippleDeleteTimelineClips,
  splitActorMovementAtTime,
} from '../engine/timelineClips';
import type { StratDocument } from '../types/strat';

const MIRAGE = CS_MAPS.de_mirage;
const OPTS = { map: MIRAGE, autoNav: false, smoothPaths: false };

function cloneMirage(): StratDocument {
  return structuredClone(MIRAGE_A_EXEC_STRAT);
}

describe('Nonlinear Video-Editor ("Director") Timeline Clips Engine', () => {
  it('splits an actor corridor route at arbitrary playhead timestamp and optionally inserts a hold gap', () => {
    const base = cloneMirage();
    const actor = base.actors[0];
    const k0 = actor.keyframes[0];
    const k1 = actor.keyframes[1];
    const midT = Math.round(((k0.t + k1.t) / 2) * 10) / 10;
    const origCount = actor.keyframes.length;

    const split = splitActorMovementAtTime(base, actor.id, midT, {
      ...OPTS,
      insertHoldSec: 2.0,
      action: 'hold',
      ripple: true,
    });
    const nextActor = split.strat.actors.find((a) => a.id === actor.id)!;
    expect(nextActor.keyframes).toHaveLength(origCount + 1);
    expect(nextActor.keyframes[split.kIdx].t).toBeCloseTo(midT, 1);
    expect(nextActor.keyframes[split.kIdx].holdSec).toBe(2);
    expect(nextActor.keyframes[split.kIdx + 1].t).toBeGreaterThan(k1.t);
  });

  it('copies, cuts, and pastes utilities across actor tracks shifted to the target playhead', () => {
    const base = cloneMirage();
    const smoke = base.utilities.find((u) => u.type === 'smoke')!;
    const targetActor = base.actors.find((a) => a.id !== smoke.actorId)!;

    const cutRes = cutTimelineClips(base, [`u:${smoke.id}`], { ripple: true });
    expect(cutRes.clipboard).not.toBeNull();
    expect(cutRes.strat.utilities.some((u) => u.id === smoke.id)).toBe(false);

    const pasteRes = pasteTimelineClips(cutRes.strat, cutRes.clipboard, 11.5, targetActor.id, {
      ...OPTS,
      autoRouteUtilities: false,
    });
    expect(pasteRes.newSelKeys).toHaveLength(1);
    const pastedId = pasteRes.newSelKeys[0].slice(2);
    const pasted = pasteRes.strat.utilities.find((u) => u.id === pastedId)!;
    expect(pasted).toBeDefined();
    expect(pasted.tThrow).toBeCloseTo(11.5, 1);
    expect(pasted.actorId).toBe(targetActor.id);
    expect(pasteRes.strat.actors.find((a) => a.id === targetActor.id)?.loadout?.utilities).toContain('smoke');
  });

  it('pastes single hold stance onto another actor without teleporting their map coordinates', () => {
    const base = cloneMirage();
    const a1 = base.actors[0];
    const a2 = base.actors[1];
    // Give a1 a 3s hold on keyframe 1
    a1.keyframes[1].holdSec = 3.0;
    a1.keyframes[1].action = 'hold';
    const origA2Pos = { x: a2.keyframes[0].x, y: a2.keyframes[0].y };

    const clip = buildTimelineClipboard(base, [`kf:${a1.id}:1`]);
    const res = pasteTimelineClips(base, clip, 2.0, a2.id, { ...OPTS, pasteMode: 'auto' });
    const nextA2 = res.strat.actors.find((a) => a.id === a2.id)!;
    const inserted = nextA2.keyframes.find((k) => Math.abs(k.t - 2.0) <= 0.2)!;
    expect(inserted.holdSec).toBe(3.0);
    // Still close to a2's own starting side (not snapped to a1's far coordinate)
    expect(Math.hypot(inserted.x - a1.keyframes[1].x, inserted.y - a1.keyframes[1].y)).toBeGreaterThan(20);
    expect(nextA2.keyframes[0].x).toBe(origA2Pos.x);
    expect(nextA2.keyframes[0].y).toBe(origA2Pos.y);
  });

  it('moves or Alt-duplicates utilities and hold clips across tracks', () => {
    const base = cloneMirage();
    const u = base.utilities[0];
    const dest = base.actors.find((a) => a.id !== u.actorId)!;

    // Cross-track move clears old actor ownership
    const moved = moveOrDuplicateUtilityToTrack(base, u.id, 9.2, dest.id, {
      ...OPTS,
      duplicate: false,
    });
    const mUtil = moved.strat.utilities.find((x) => x.id === u.id)!;
    expect(mUtil.actorId).toBe(dest.id);
    expect(mUtil.tThrow).toBeCloseTo(9.2, 1);

    // Alt-drag duplicate keeps original AND creates clone on dest track
    const duped = moveOrDuplicateUtilityToTrack(base, u.id, 13.4, dest.id, {
      ...OPTS,
      duplicate: true,
    });
    expect(duped.strat.utilities.length).toBe(base.utilities.length + 1);
    const clone = duped.strat.utilities.find((x) => x.id === duped.utilId)!;
    expect(clone.actorId).toBe(dest.id);
    expect(clone.tThrow).toBeCloseTo(13.4, 1);

    // Hold clip duplicate across tracks
    base.actors[0].keyframes[1].holdSec = 2.5;
    const holdDup = moveOrDuplicateHoldToTrack(base, base.actors[0].id, 1, 5.0, dest.id, {
      ...OPTS,
      duplicate: true,
      ripple: true,
    });
    expect(holdDup.strat.actors.find((a) => a.id === base.actors[0].id)!.keyframes[1].holdSec).toBe(2.5);
    expect(holdDup.strat.actors.find((a) => a.id === dest.id)!.keyframes[holdDup.kIdx].holdSec).toBe(2.5);
  });

  it('generates buddy trade routes (+0.8s with lateral spacing) and ripple-deletes gaps', () => {
    const base = cloneMirage();
    const leader = base.actors[0];
    const follower = base.actors[1];

    const traded = pasteBuddyTradeRoute(base, leader.id, follower.id, 0.8, OPTS);
    const nextFollower = traded.actors.find((a) => a.id === follower.id)!;
    expect(nextFollower.keyframes.length).toBeGreaterThanOrEqual(leader.keyframes.length);
    // Offset ensures tokens never stack directly on top of each other
    const midL = leader.keyframes[1];
    const midF = nextFollower.keyframes[1];
    expect(Math.hypot(midF.x - midL.x, midF.y - midL.y)).toBeGreaterThan(15);

    // Ripple delete removes hold/keyframe gap and pulls downstream keyframes earlier
    const withHold = structuredClone(base);
    withHold.actors[0].keyframes[1].holdSec = 4.0;
    withHold.actors[0].keyframes[2].t += 4.0;
    const afterT = withHold.actors[0].keyframes[2].t;
    const rippled = rippleDeleteTimelineClips(withHold, [`kf:${withHold.actors[0].id}:1`]);
    const newNext = rippled.actors[0].keyframes[1];
    expect(newNext.t).toBeLessThan(afterT);
  });

  it('applies full-team buy presets and records Director Auto-Key blocking without overwriting 0.0s spawn', () => {
    const base = cloneMirage();
    const standard = applyTeamLoadoutPreset(base, 'T', 'standard_1awp4rifle');
    const awper = standard.actors.find((a) => a.slot === 5)!;
    expect(awper.loadout?.primary).toBe('awp');
    expect(standard.actors.find((a) => a.slot === 3)?.loadout?.hasC4).toBe(true);

    const a1 = base.actors[0];
    const origSpawn = { x: a1.keyframes[0].x, y: a1.keyframes[0].y, z: a1.keyframes[0].z, t: a1.keyframes[0].t };
    const blocked = recordDirectorActorMove(
      base,
      a1.id,
      0,
      [origSpawn.x + 500, origSpawn.y + 100, origSpawn.z || 0],
      OPTS
    );
    const nextA1 = blocked.strat.actors.find((a) => a.id === a1.id)!;
    // 0.0s spawn preserved intact!
    expect(nextA1.keyframes[0].x).toBe(origSpawn.x);
    expect(nextA1.keyframes[0].y).toBe(origSpawn.y);
    expect(blocked.arrivalT).toBeGreaterThan(1.0);
    expect(nextA1.keyframes[blocked.kIdx].t).toBeCloseTo(blocked.arrivalT, 1);
  });
});
