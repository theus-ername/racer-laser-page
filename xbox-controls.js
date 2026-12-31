export const defaults={thrust:-1,boost:0,brake:1,special:2,lookBack:4,repair:5,camera:8,slide:-1,respawn:3,pause:9,left:14,right:15,pitchDown:12,pitchUp:13,rollLeft:-1,rollRight:-1};
export const mapping={...defaults};
try {const saved=JSON.parse(localStorage.getItem('xbox-mapping')||'{}');for(const k of Object.keys(defaults))if(Number.isInteger(saved[k])&&saved[k]>=-1&&saved[k]<16)mapping[k]=saved[k];}catch{}
try{if(!localStorage.getItem('xbox-custom-v2')){Object.assign(mapping,{special:2,respawn:3,camera:8,pause:9,left:14,right:15});localStorage.setItem('xbox-mapping',JSON.stringify(mapping));localStorage.setItem('xbox-custom-v2','1');}}catch{}
try{if(!localStorage.getItem('xbox-cross-v3')){Object.assign(mapping,{pitchDown:12,pitchUp:13});localStorage.setItem('xbox-mapping',JSON.stringify(mapping));localStorage.setItem('xbox-cross-v3','1');}}catch{}
export function setMapping(k,v){if(!(k in defaults)||!Number.isInteger(v)||v < -1||v>15)return;mapping[k]=v;try{localStorage.setItem('xbox-mapping',JSON.stringify(mapping));}catch{}}
// Custom Xbox configuration requested by the player. Keyboard bindings are independent.
export function xboxInput(p) {
 const axis=v=>!Number.isFinite(v)||Math.abs(v)<.12?0:(v-Math.sign(v)*.12)/.88;
 const button=i=>!!p.buttons[i]?.pressed;
 const digital=Object.fromEntries(Object.entries(mapping).map(([k,i])=>[k,i>=0&&button(i)]));
 const rt=Math.max(0,Math.min(1,p.buttons[7]?.value||0));
 return {steer:axis(p.axes[0])||(Number(digital.right)-Number(digital.left)),pitch:-axis(p.axes[1])||(Number(digital.pitchDown)-Number(digital.pitchUp)),lever:rt>.05?rt:0,
 ...digital,
 rollLeft:digital.rollLeft||axis(p.axes[2])<-.6,rollRight:digital.rollRight||axis(p.axes[2])>.6};
}
export function mergeXbox(pc,pad) {
 if(!pad)return pc;
 const result={...pc,padBoost:!!pad.boost,padCamera:!!pad.camera};
 for(const k of ['boost','brake','special','lookBack','repair','rollLeft','rollRight','camera','slide','respawn','thrust'])result[k]=pc[k]||pad[k];
 result.steer=pc.steer||pad.steer;result.pitch=pc.pitch||pad.pitch;
 if(!pc.thrust&&!pc.brake&&!pc.lever)result.lever=pad.lever;
 return result;
}
// The engine keeps a boost going until the thrust drops. With the pad it lasts only while its button is held:
// after the release the thrust is dropped until the engine says the boost is over, however late its state arrives.
export class BoostHold {
 constructor(){this.mine=false;this.quiet=0;}
 // c: the controls of this instant; boosting: what the engine last said. Answers whether the thrust must drop.
 cut(c,boosting) {
  if(c.padBoost){this.mine=true;this.quiet=0;return false;}
  if(c.boost)this.mine=false; // the keyboard has taken the boost over
  if(!this.mine)return false;
  if(boosting){this.quiet=0;return true;}
  if(++this.quiet>30)this.mine=false; // half a second without a boost: nothing left to stop
  return false;
 }
}
