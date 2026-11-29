(() => {
  'use strict';
  const YR=window.YR=window.YR||{};
  const prefix='yokohama-rumble-score-v1/';
  const limit=10;
  const tag=value=>String(value??'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,3);
  const validId=id=>typeof id==='string' && /^[A-Za-z0-9_-]{1,96}$/.test(id);
  const matches=(e,mode,difficulty)=>e.mode===mode && e.difficulty===difficulty;
  const compare=(a,b)=>b.score-a.score || b.cleared-a.cleared || b.blackBelts-a.blackBelts ||
    a.endedAt-b.endedAt || a.id.localeCompare(b.id);
  function valid(e) {
    return e && validId(e.id) && ['solo','coop'].includes(e.mode) &&
      ['easy','normal','hard'].includes(e.difficulty) && Number.isSafeInteger(e.score) && e.score>=0 &&
      Number.isInteger(e.cleared) && e.cleared>=0 && e.cleared<=5 &&
      Number.isInteger(e.blackBelts) && e.blackBelts>=0 && e.blackBelts<=2 &&
      Number.isFinite(e.endedAt) && typeof e.tag==='string' && e.tag===tag(e.tag) && e.tag.length>0;
  }
  function open(storage) {
    const session=new Map();
    let persistent=!!storage;
    function all(){
      const entries=new Map();
      if(storage)try{
        for(let i=0;i<storage.length;i++){
          const key=storage.key(i);
          if(!key?.startsWith(prefix))continue;
          let e;try{e=JSON.parse(storage.getItem(key));}catch{continue;}
          if(valid(e) && key===prefix+e.id)entries.set(e.id,e);
        }
      }catch{persistent=false;}
      for(const [id,e] of session)entries.set(id,e);
      return [...entries.values()];
    }
    function put(e){
      if(storage)try{
        storage.setItem(prefix+e.id,JSON.stringify(e));
        session.delete(e.id);persistent=true;return;
      }catch{persistent=false;}
      session.set(e.id,e);
    }
    function list(mode,difficulty){return all().filter(e=>matches(e,mode,difficulty)).sort(compare).slice(0,limit);}
    function record(match,initials,now=Date.now()) {
      const victory=match.status==='clear' && match.stage===YR.route.length-1;
      if(!victory && match.status!=='lost')return null;
      const existing=all().find(e=>e.id===match.runId);
      if(existing)return existing;
      const entry={id:match.runId,mode:match.mode,difficulty:match.difficulty,
        score:Math.floor(match.score),cleared:match.stage+(victory?1:0),
        blackBelts:match.team.filter(p=>p.rank===5).length,
        endedAt:now,tag:tag(initials)||(match.mode==='coop'?'2UP':'1UP')};
      if(!valid(entry))return null;
      put(entry);
      const ranked=all().filter(e=>matches(e,entry.mode,entry.difficulty)).sort(compare);
      for(const e of ranked.slice(limit)){
        session.delete(e.id);
        try{storage?.removeItem(prefix+e.id);}catch{persistent=false;}
      }
      return entry;
    }
    function rename(id,initials){
      const name=tag(initials), e=all().find(row=>row.id===id);
      if(!e||!name)return null;
      const updated={...e,tag:name};put(updated);return updated;
    }
    return {list,record,rename,best:()=>all().reduce((best,e)=>Math.max(best,e.score),0),get persistent(){return persistent;}};
  }
  YR.Leaderboard={open,tag};
})();
