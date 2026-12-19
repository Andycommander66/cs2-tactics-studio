"""Read-only audit of five-player CS2 Studio v1 boards. Optional V3 ID and HTTPS readback checks."""
from pathlib import Path
import argparse, json, math, re, sys
from collections import Counter
from urllib.request import build_opener, HTTPRedirectHandler
from urllib.parse import urlsplit

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

def require(test, reason):
    if not test:
        raise ValueError(reason)

def num(v):
    return type(v) in (float,int) and math.isfinite(v)

def xyz(v):
    return isinstance(v,list) and len(v)==3 and all(map(num,v))

def unique(rows):
    keys=[r['id'] for r in rows]
    require(all(isinstance(k,str) and k for k in keys) and len(set(keys))==len(keys),'invalid or duplicate id')
    return set(keys)

def audit(doc, args):
    key=doc['id']
    require(re.fullmatch('[a-z0-9][a-z0-9-]{0,63}', key),'id')
    require(doc['version']==1 and doc['side'] in ('CT','T') and doc['map'].startswith('de_'),'version/map/side')
    end=doc['duration']
    require(num(end) and end>0 and doc['phases'],'duration/phases')
    for ph in doc['phases']:
        require(0<=ph['start']<=ph['end']<=end,'phase timing')
    players=doc['actors']
    ids=unique(players)
    require(len(players)==5 and {p['slot'] for p in players}==set(range(1,6)),'five player slots')
    for p in players:
        require(p['side']==doc['side'] and p['keyframes'],'actor side/frames')
        last=-1
        for frame in p['keyframes']:
            t=frame['t']
            require(num(t) and last<t<=end and t>=0 and all(num(frame[k]) for k in ('x','y','z','yaw')),'frame time or position')
            last=t
    utilities=doc['utilities']
    unique(utilities)
    unique(doc['lineups'])
    pins={p['id']:p for p in doc['lineups']}
    for pin in pins.values():
        require(xyz(pin['from']) and xyz(pin['to']),'pin position')
    counts=Counter(boards=1,tracks=len(utilities),lineups=len(pins))
    if args.v3:
        m=re.fullmatch(r'(?:v3-)?round-([a-z0-9_]+)-(ct|t)-([pehr])-[0-9]+',key)
        require(m and doc['map']=='de_'+m[1] and doc['side']==m[2].upper(),'V3 group mismatch')
        counts['group/'+ '/'.join(m.groups())]+=1
    for g in utilities:
        require(g['actorId'] in ids and xyz(g['from']) and xyz(g['to']),'utility actor/position')
        require(all(num(g[k]) and g[k]>=0 for k in ('tThrow','flightSec','durationSec')) and g['tThrow']<=end,'utility timing')
        counts['late']+=g['tThrow']+g['flightSec']>end
        if args.v3:
            pin=pins.pop(g['id']+'-pin',None)
            if '阵亡掉烟' in g.get('label',''):
                require(pin is None,'death drop used as lineup')
                counts['drops']+=1
                continue
            require(pin and pin['type']==g['type'] and pin['to']==g['to'] and pin.get('note'),'missing or mismatched pin')
    if args.v3:
        require(not pins,'orphan pin')
    counts['without_image']=sum(not p.get('imageUrl') for p in doc['lineups'])
    require(not (args.require_images and counts['without_image']),'missing imageUrl')
    if args.site:
        url=args.site.rstrip('/')+'/assets/strats/'+key+'.strat.json'
        with build_opener(NoRedirect()).open(url,timeout=35) as response:
            require(response.status==200 and json.loads(response.read(8388608))==doc,'remote mismatch')
        counts['readback']=1
    return counts

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('path',type=Path)
    p.add_argument('--v3',action='store_true',help='Require V3 naming and one pin per active throw')
    p.add_argument('--require-images',action='store_true',help='Require imageUrl fields. Does not verify image content.')
    p.add_argument('--site',help='Optional approved public HTTPS origin for anonymous GET only')
    args=p.parse_args()
    if args.site:
        u=urlsplit(args.site)
        if u.scheme!='https' or not u.hostname or u.username is not None or u.query or u.fragment or u.path not in ('','/'):
            p.error('Expected https://host')
    files=sorted(args.path.glob('*.strat.json')) if args.path.is_dir() else [args.path]
    if not files:
        p.error('No *.strat.json found')
    errors=[]; counts=Counter()
    for f in files:
        try:
            require(f.stat().st_size<=524288,'over 512 KiB target')
            board=json.loads(f.read_bytes())
            require(f.name==board['id']+'.strat.json','filename mismatch')
            counts.update(audit(board,args))
        except Exception as e:
            errors.append([f.name,str(e)[:160]])
    print(json.dumps(dict(files=len(files),passed=dict(counts),errors=errors),ensure_ascii=False,indent=2))
    return int(bool(errors))

if __name__=='__main__':
    sys.exit(main())
