(() => {
  'use strict';
  const YR=window.YR=window.YR||{};

  // Physical positions in the browser's Standard Gamepad mapping, shared by both controller families.
  const buttons={jump:0,throw:1,punch:2,kick:3,guard:4,special:5,super:7,swap:8,pause:9,stickClick:10,
    up:12,down:13,left:14,right:15};
  const xbox={confirm:'A',back:'B',punch:'X',kick:'Y',jump:'A',throw:'B',guard:'LB',special:'RB',super:'RT',pause:'Menu',swap:'View or L3'};
  const playstation={confirm:'×',back:'○',punch:'□',kick:'△',jump:'×',throw:'○',guard:'L1',special:'R1',super:'R2',pause:'Options',swap:'L3'};
  const both={confirm:'A / ×',back:'B / ○',punch:'X / □',kick:'Y / △',jump:'A / ×',throw:'B / ○',guard:'LB / L1',special:'RB / R1',super:'RT / R2',pause:'Menu / Options',swap:'L3'};
  function labels(id=''){
    if(/xbox|xinput|045e/i.test(id))return xbox;
    if(/dualsense|dualshock|playstation|sony|054c|^wireless controller\b/i.test(id))return playstation;
    return both;
  }
  function isDown(button){return !!button && (button.pressed || button.value>.5);}
  function stick(pad){
    const x=pad?.axes[0]||0, y=pad?.axes[1]||0;
    const radius=Math.hypot(x,y);
    const scale=radius>.2?(Math.min(1,radius)-.2)/(.8*radius):0;
    return [x*scale,y*scale];
  }
  class MenuLatch {
    constructor(){this.buttons=new Set();this.stick=false;}
    update(pad,down,inMenu){
      for(const button of this.buttons)if(!down[button])this.buttons.delete(button);
      if(inMenu)down.forEach((pressed,i)=>{if(pressed)this.buttons.add(i);});
      const moving=Math.hypot(pad.axes[0]||0,pad.axes[1]||0)>.2;
      this.stick=moving && (this.stick || inMenu);
    }
  }
  function combat(pad,latch){
    const down=n=>isDown(pad?.buttons[n]) && !latch?.buttons.has(n);
    const [stickX,stickY]=latch?.stick?[0,0]:stick(pad);
    const left=down(buttons.left),right=down(buttons.right),up=down(buttons.up),back=down(buttons.down);
    return {x:left||right?Number(right)-Number(left):stickX,z:up||back?Number(back)-Number(up):stickY,
      jump:down(buttons.jump),throw:down(buttons.throw),punch:down(buttons.punch),kick:down(buttons.kick),
      guard:down(buttons.guard),special:down(buttons.special),super:down(buttons.super)};
  }

  class Seats {
    constructor(){this.slots=[null,null];this.runId=null;this.keyboardHost=true;}
    bind(slot,pad){this.slots[slot]={index:pad.index,id:pad.id,connected:true};return slot;}
    slotOf(pad){return this.slots.findIndex(s=>s && s.index===pad.index && s.id===pad.id);}
    get(slot,pads){
      const assigned=this.slots[slot];
      return assigned && pads.find(p=>p.index===assigned.index && p.id===assigned.id);
    }
    start(runId,mode,pads,starterIndex){
      if(this.runId===runId)return;
      this.runId=runId;this.slots=[null,null];
      const starter=pads.find(p=>p.index===starterIndex);
      this.keyboardHost=!starter;
      if(starter)this.bind(0,starter);
      else if(mode==='coop' && pads.length>1)this.bind(0,pads[0]);
      if(mode==='coop'){
        const partner=pads.find(p=>this.slotOf(p)<0);
        if(partner)this.bind(1,partner);
      }
    }
    refresh(pads){
      const lost=[];
      this.slots.forEach((assigned,slot)=>{
        if(!assigned)return;
        const connected=!!this.get(slot,pads);
        if(assigned.connected && !connected)lost.push(slot);
        assigned.connected=connected;
      });
      return lost;
    }
    claim(pad,mode){
      const owned=this.slotOf(pad);
      if(owned>=0)return owned;
      const order=mode==='solo'?[0]:this.keyboardHost?[1,0]:[0,1];
      // Reconnect a missing player's pad before offering an unused seat.
      const free=order.filter(i=>!this.slots[i]?.connected);
      const slot=free.find(i=>this.slots[i]?.id===pad.id) ?? free.find(i=>this.slots[i]) ?? free[0];
      return slot===undefined?-1:this.bind(slot,pad);
    }
  }
  YR.Controllers={buttons,labels,isDown,combat,MenuLatch,Seats};
})();
