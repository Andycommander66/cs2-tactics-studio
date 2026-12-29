import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { makeReview, simplifyTrack } from '../engine/roundReview';
import { boardActors, measuredPosition, trainingActors, visibleAt } from '../engine/reviewTracks';
import { newBoard } from '../engine/boardSetup';
import { evaluateActorAtTime, flightPosition } from '../engine/StratAnimator';
import { worldToRadar } from '../engine/CoordMapper';
import { MAP_LIST } from '../data/maps';
import { STATIC_DEMO_CATALOG } from '../data/demoCatalog';
import { useStudioStore } from '../store/useStudioStore';
import { readGzipJson, validateReplay, validateStratDocument as validateImport } from '../utils/demoLoader';
// @ts-ignore - canonical skill scripts are intentionally absent in the Docker frontend stage
import { validateStratDocument } from '../../.agents/skills/cs2-tactics-analyst/scripts/validate-strat.mjs';
import type { ReplayDemo, ReplayEvent, CompactPlayerFrame } from '../types/replay';

const metadata = JSON.parse(fs.readFileSync('public/maps/metadata.json','utf8'));
const kill = (t: number, attackerId: number, victimId: number): ReplayEvent => ({
  type:'kill',tick:64*(100+t),attackerId,victimId,weapon:'usp_silencer',vx:10,vy:20,vz:5,
});
function fixture(events: ReplayEvent[] = []): ReplayDemo {
  return {
    version:1, id:'fixture',title:'7656119'+'0'.repeat(10),meta:{
      map:'de_dust2',tickRate:64,sampleRate:4,teams:{ct:'A',t:'B'},
      players:[0,1,2,3,4,5].map(id => ({id,name:'Player '+id,initialSide:id<3?'T':'CT',slot:id%3+1})),
    },
    rounds:[{number:15,score:[8,7],winner:'T',reason:'elimination',economy:{ctEquip:15000,tEquip:13000},
      startTick:6000,freezeEndTick:6400,endTick:7232,roundEndTick:7040,events,
      frames:Array.from({length:53},(_,i)=>[6400+16*i,
        [0,1,2,3,4,5].map((id): CompactPlayerFrame=>[id,id*40+i,12,5,i?1:359,100,0,0,0,'usp',0,257+(id<3?128:0),0,0])]),
    }],
  };
}
const review = (demo: ReplayDemo) => makeReview(demo,demo.rounds[0],{side:'CT',id:'review-test'});

describe('Manual boards',()=>{
  it('starts every map on the chosen side, either with five, ten or zero players and no plan',()=>{
    for(const map of MAP_LIST) for(const side of ['CT','T'] as const) {
      const doc = newBoard(map.id,{side});
      expect(doc.actors.length).toBe(5);
      expect(doc.actors.every(a=>a.side===side && a.keyframes.length===1)).toBe(true);
      expect([doc.drawings,doc.lineups,doc.phases,doc.utilities].every(group=>!group.length)).toBe(true);
      const both = newBoard(map.id,{side,deployment:'both'});
      expect(new Set(both.actors.map(a=>a.id)).size).toBe(10);
      for(const a of both.actors){
        const p=a.keyframes[0];
        expect(worldToRadar(p.x,p.y,map).every(x=>x>=0&&x<=1024)).toBe(true);
      }
      const empty=newBoard(map.id,{side,deployment:'empty'});
      expect(empty.actors).toEqual([]);
      expect(empty.id).not.toEqual(doc.id);
    }
  });

  it('reuses a vacated slot, enforces each team capacity, and supports undo from blank',()=>{
    const state=useStudioStore.getState;
    const before=state();
    try {
      const blank=state().createNewStrat('de_dust2',{side:'CT',deployment:'empty'});
      const actors=()=>state().strats.find(d=>d.id===blank.id)!.actors;
      state().addStratActor('CT');
      state().undoStrat();
      expect(actors()).toEqual([]);
      for(let i=0;i<6;i++) { state().addStratActor('CT'); state().addStratActor('T'); }
      expect(actors()).toHaveLength(10);
      state().removeStratActor(actors()[2].id);
      state().addStratActor('CT');
      expect(actors().at(-1)?.slot).toBe(2);
      expect(new Set(actors().map(a=>a.id)).size).toBe(10);
    } finally {useStudioStore.setState(before,true);}
  });
});

describe('A teaching board preserves the two sides and the evidence clock',()=>{
  it('cuts off dead players exactly and rewinds without changing the source',()=>{
    const d=fixture([kill(2,3,0),kill(4,1,3),kill(12,2,4)]);
    const doc=review(d), a=doc.actors[0], r=doc.review!;
    expect(doc.duration).toBe(10);
    expect(r.moments.filter(m=>m.kind==='kill')).toHaveLength(2);
    expect(r.moments.find(m=>m.kind==='kill')?.trade).toEqual({actor:'ct2',delay:2});
    expect(a.recording?.until).toBe(2);
    expect(evaluateActorAtTime(a,2)).toBeNull();
    expect(evaluateActorAtTime(a,1.999)).not.toBeNull();
    const fork=trainingActors(doc,3,'both');
    expect(fork).toHaveLength(5);
    expect(fork.every(p=>p.keyframes.length===1&&p.keyframes[0].t===0&&!('recording' in p))).toBe(true);
    expect(trainingActors(doc,5,'T')).toHaveLength(2);
    expect(trainingActors(doc,1,'CT')).toHaveLength(3);
    expect(d.rounds[0].endTick).toBe(7232);
    expect(JSON.stringify(doc)).not.toMatch(/7656119\d{10}|Player \d/);
  });

  it('assigns one return kill only to the last qualifying defeat within five seconds',()=>{
    const r=review(fixture([kill(1,3,0),kill(2,3,1),kill(7,2,3)])).review!;
    expect(r.moments.filter(m=>m.trade).map(m=>[m.at,m.trade?.delay])).toEqual([[2,5]]);
    for(const events of [[kill(1,3,0),kill(6.25,1,3)],[kill(1,1,0),kill(2,2,1)],[kill(1,3,0),kill(3,0,3)]]) {
      expect(review(fixture(events)).review?.moments.some(m=>m.trade)).toBe(false);
    }
  });

  it('distinguishes missing samples, health-based deaths and missing data at the end',()=>{
    const d=fixture();
    d.rounds[0].frames.forEach(([,frame],i)=>{
      if(i>=24)frame[0][5]=0;
      if(i>=28)frame.splice(2,1);
      if(i>4&&i<12)frame.splice(1,1);
    });
    const [dead,interrupted,stopped]=review(d).actors;
    expect(dead.recording).toMatchObject({until:6,reason:'hp'});
    expect(measuredPosition(interrupted,2)).toBeNull();
    expect(measuredPosition(interrupted,3)).not.toBeNull();
    expect(stopped.recording?.reason).toBe('track-end');
    expect(visibleAt(stopped,9)).toBe(false);
  });

  it('retains sharp turns and interpolates recorded flights',()=>{
    const keys=[0,10,200,10,0].map((y,i)=>({t:i,x:i,y,z:0}));
    expect(simplifyTrack(keys)).toContain(keys[2]);
    expect(flightPosition({id:'u',type:'he',label:'',actorId:'ct1',tThrow:0,flightSec:1,durationSec:.5,from:[0,0,0],to:[10,0,0],
      samples:[[0,0,0,0],[.5,5,20,5],[1,10,0,0]]},.25,.25)).toEqual([2.5,10,2.5]);
  });

  it('rejects invalid uploads and distinguishes a draft from a reviewed lesson',async()=>{
    const lesson=JSON.parse(fs.readFileSync('public/lessons/dust2-lesson.strat.json','utf8'));
    expect(validateImport(lesson)).toEqual(lesson);
    expect(await validateStratDocument(lesson,metadata,{teaching:true})).toEqual([]);
    expect((await validateStratDocument(review(fixture()),metadata,{teaching:true})).length).toBeGreaterThan(0);
    expect(()=>validateReplay({rounds:[]})).toThrow();
    const death=lesson.review.moments.find((m:{victim?:string})=>m.victim);
    death.at+=.25;
    expect((await validateStratDocument(lesson,metadata)).join(' ')).toContain('Death time mismatch');
    lesson.review.opponents=[];
    expect(()=>validateImport(lesson)).toThrow();
  });

  it('loads both auto-decoded and binary gzip demos',async()=>{
    const data=fs.readFileSync('public/demos/real-match.cstec.json.gz');
    for(const raw of [data,gunzipSync(data)]){
      expect((await readGzipJson<ReplayDemo>(new Uint8Array(raw as unknown as Uint8Array).buffer)).rounds).toHaveLength(10);
    }
  });

  it('converts every bundled match from both perspectives, including Wingman and halftime',()=>{
    let n=0;
    for(const entry of STATIC_DEMO_CATALOG){
      const json=gunzipSync(fs.readFileSync('public/'+entry.url)).toString('utf8');
      expect(json).not.toMatch(/7656119\d{10}/);
      const d=validateReplay(JSON.parse(json));
      for(const round of d.rounds){
        for(const side of ['CT','T'] as const) {
          const doc=makeReview(d,round,{side,id:'round-test'});
          const actors=boardActors(doc);
          expect(doc.actors.every(a=>a.side===side)).toBe(true);
          expect(doc.review!.opponents.every(a=>a.side!==side)).toBe(true);
          expect(new TextEncoder().encode(JSON.stringify(doc)).length).toBeLessThan(512*1024);
          for(const a of actors) if(a.recording?.until !== undefined){
            expect(visibleAt(a,a.recording.until)).toBe(false);
            expect(a.keyframes.at(-1)!.t).toBeLessThan(a.recording.until);
          }
        }
        n++;
      }
    }
    expect(n).toBeGreaterThanOrEqual(88);
  },30000);
});
