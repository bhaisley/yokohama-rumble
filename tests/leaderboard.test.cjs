const test=require('node:test');
const assert=require('node:assert/strict');
global.window=global;
require('../dist/campaign-data.js');
require('../dist/campaign.js');
require('../dist/leaderboard.js');

class MemoryStorage {
  items=new Map();
  get length(){return this.items.size;}
  key(index){return [...this.items.keys()][index]??null;}
  getItem(key){return this.items.get(key)??null;}
  setItem(key,value){this.items.set(key,String(value));}
  removeItem(key){this.items.delete(key);}
}
function lost(id,score,mode='solo',difficulty='normal',stage=0){
  const match=new YR.Match({runId:id,mode,difficulty,stage});
  match.score=score;
  match.status='lost';
  return match;
}

test('only game over and the final stage clear enter a board',()=>{
  const board=YR.Leaderboard.open(new MemoryStorage());
  const m=new YR.Match({runId:'first'});
  assert.equal(board.record(m),null);
  m.clear();assert.equal(board.record(m),null);
  const last=new YR.Match({stage:4,ranks:{preston:4,yuki:4},mode:'coop',difficulty:'hard',score:900,runId:'last'});
  last.clear();
  const win=board.record(last);
  assert.deepEqual([win.cleared,win.blackBelts,win.tag],[5,2,'2UP']);
  assert.equal(board.best(),last.score);
  assert.equal(board.list('solo','normal').length,0);
});

test('remembers ten scores per mode and difficulty and preserves unrelated storage',()=>{
  const storage=new MemoryStorage(), board=YR.Leaderboard.open(storage);
  storage.setItem('yokohama-rumble-v1-best',123);
  for(const mode of ['solo','coop'])for(const diff of ['easy','normal','hard']){
    for(let i=0;i<12;i++)board.record(lost(mode+diff+i,i,mode,diff),'abc',i);
    assert.deepEqual(board.list(mode,diff).map(e=>e.score),[11,10,9,8,7,6,5,4,3,2]);
  }
  assert.equal(storage.length,61);
  assert.equal(storage.getItem('yokohama-rumble-v1-best'),'123');
  const reload=YR.Leaderboard.open(storage);
  assert.equal(reload.list('coop','hard')[0].tag,'ABC');
});

test('one run keeps a single entry and edited initials across reloads and tabs',()=>{
  const storage=new MemoryStorage(),first=YR.Leaderboard.open(storage),second=YR.Leaderboard.open(storage);
  const run=lost('same',500);
  assert.equal(first.record(run,'',12).tag,'1UP');
  second.record(lost('separate',400),'x2');
  assert.equal(second.rename('same','?y!r7z').tag,'YR7');
  assert.equal(second.rename('same','!!'),null);
  assert.equal(first.record(run,'XYZ',50).endedAt,12);
  assert.deepEqual(first.list('solo','normal').map(e=>e.tag),['YR7','X2']);
  assert.equal(YR.Leaderboard.open(storage).list('solo','normal').length,2);
});

test('ties use stages cleared, belts earned, time and a stable final order',()=>{
  const board=YR.Leaderboard.open(new MemoryStorage());
  board.record(lost('late',50,'solo','normal',1),'L',40);
  board.record(lost('early',50,'solo','normal',1),'E',10);
  board.record(lost('deep',50,'solo','normal',3),'D',99);
  for(const id of ['z','a']){
    const game=new YR.Match({stage:4,ranks:{preston:4,yuki:4},runId:id});
    game.clear();game.score=50;board.record(game,'AA',20);
  }
  const partial=new YR.Match({stage:4,ranks:{preston:2,yuki:2},runId:'partial'});
  partial.clear();partial.score=50;board.record(partial,'P',2);
  assert.deepEqual(board.list('solo','normal').map(e=>e.id),['a','z','partial','deep','early','late']);
});

test('invalid stored rows are ignored and blocked storage still supports a session',()=>{
  const storage=new MemoryStorage();
  storage.setItem('yokohama-rumble-score-v1/x','{');
  storage.setItem('yokohama-rumble-score-v1/y','{"score":100}');
  assert.deepEqual(YR.Leaderboard.open(storage).list('solo','normal'),[]);
  const blocked=YR.Leaderboard.open({get length(){throw Error('Unavailable');},setItem(){throw Error('Unavailable');}});
  assert.equal(blocked.record(lost('local',36)).score,36);
  assert.equal(blocked.persistent,false);
  assert.equal(blocked.rename('local','AY').tag,'AY');
  assert.equal(blocked.best(),36);
});
