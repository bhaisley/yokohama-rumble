const test=require('node:test');
const assert=require('node:assert/strict');
global.window=global;
require('../dist/controllers.js');
const {buttons,labels,isDown,combat,MenuLatch,Seats}=YR.Controllers;
const xbox='Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)';
const sony='Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
function pad(id,index){
  return {id,index,connected:true,mapping:'standard',axes:[0,0,0,0],
    buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
}
function press(p,n,value=1){p.buttons[n]={pressed:value===1,value};}

test('Xbox and PlayStation use the classic face and shoulder positions',()=>{
  const moves={0:'jump',1:'throw',2:'punch',3:'kick',4:'guard',5:'special',7:'super'};
  for(const id of [xbox,sony])for(const [physical,expected] of Object.entries(moves)){
    const p=pad(id,0);
    press(p,physical,physical==='7'?.7:1);
    const actions=combat(p);
    for(const name of Object.values(moves))assert.equal(actions[name],name===expected);
  }
  assert.equal(labels(xbox).punch,'X');assert.equal(labels(sony).punch,'□');
  assert.equal(labels(xbox).back,'B');assert.equal(labels(sony).back,'○');
  assert.equal(labels('Generic Standard Gamepad').jump,'A / ×');
});

test('stick drift stays still and the D-pad overrides each movement axis',()=>{
  const p=pad(sony,0);
  p.axes=[.1,-.1,1,-1];assert.equal(combat(p).x,0);assert.equal(Math.abs(combat(p).z),0);
  p.axes=[.8,0,0,0];assert.ok(combat(p).x>.7);
  press(p,buttons.left);assert.equal(combat(p).x,-1);
  press(p,buttons.up);assert.equal(combat(p).z,-1);
  press(p,buttons.right);assert.equal(combat(p).x,0);
});

test('menu presses and sticks must release before controlling the arena',()=>{
  const p=pad(xbox,2),latch=new MenuLatch();
  for(const n of [buttons.jump,buttons.throw,buttons.special,buttons.super,buttons.right])press(p,n);
  p.axes[1]=-.85;latch.update(p,p.buttons.map(isDown),true);
  latch.update(p,p.buttons.map(isDown),false);
  const input=combat(p,latch);
  for(const action of ['jump','throw','special','super'])assert.equal(input[action],false);
  assert.equal(input.x,0);assert.equal(input.z,0);
  // A different button can be used as soon as the menu closes.
  press(p,buttons.kick);assert.equal(combat(p,latch).kick,true);
  for(const n of [buttons.throw,buttons.right])press(p,n,0);
  p.axes[1]=0;latch.update(p,p.buttons.map(isDown),false);
  press(p,buttons.throw);press(p,buttons.right);p.axes[1]=-.85;
  latch.update(p,p.buttons.map(isDown),false);
  assert.equal(combat(p,latch).throw,true);assert.equal(combat(p,latch).x,1);assert.ok(combat(p,latch).z<-.7);
  assert.equal(combat(p,latch).jump,false);
});

test('mixed co-op seats follow the device that started the run, even at a sparse index',()=>{
  const p=pad(sony,4),seats=new Seats();
  seats.start('keyboard','coop',[p],null);
  assert.equal(seats.get(0,[p]),null);assert.equal(seats.get(1,[p]),p);
  seats.start('controller','coop',[p],4);
  assert.equal(seats.get(0,[p]),p);assert.equal(seats.get(1,[p]),null);
  const second=pad(xbox,0);assert.equal(seats.claim(second,'coop'),1);
  // Selecting the next stage with a different device must preserve both players.
  seats.start('controller','coop',[second,p],0);
  assert.equal(seats.get(0,[second,p]),p);assert.equal(seats.get(1,[second,p]),second);
});

test('unplugging player one pauses once and preserves player two across reconnection',()=>{
  const a=pad(xbox,1),b=pad(sony,4),seats=new Seats();
  seats.start('run','coop',[a,b],1);
  assert.deepEqual(seats.refresh([b]),[0]);assert.deepEqual(seats.refresh([b]),[]);
  assert.equal(seats.get(1,[b]),b);assert.equal(seats.get(0,[b]),undefined);
  const reconnected=pad(xbox,7);
  assert.equal(seats.claim(reconnected,'coop'),0);
  assert.deepEqual(seats.refresh([b,reconnected]),[]);
  assert.equal(seats.get(0,[b,reconnected]),reconnected);assert.equal(seats.get(1,[b,reconnected]),b);
  // A replacement may reuse an index. The original pad's seat does not match an unrelated device.
  const replacement=pad(sony,7);assert.deepEqual(seats.refresh([b,replacement]),[0]);
  assert.equal(seats.slotOf(replacement),-1);assert.equal(seats.claim(replacement,'coop'),0);
});

test('solo can switch from the keyboard to a pad, or reserve it for a drop-in partner',()=>{
  const a=pad(xbox,0),b=pad(sony,3),seats=new Seats();
  seats.start('solo','solo',[a,b],null);
  assert.equal(seats.slotOf(a),-1);assert.equal(seats.claim(a,'solo'),0);
  assert.equal(seats.claim(b,'solo'),-1);assert.equal(seats.bind(1,b),1);
  assert.equal(seats.get(0,[a,b]),a);assert.equal(seats.get(1,[a,b]),b);
  seats.start('solo-keyboard','solo',[b],null);
  seats.bind(1,b);assert.equal(seats.get(0,[b]),null);assert.equal(seats.get(1,[b]),b);
});
