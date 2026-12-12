// The gameplay timeline remains authoritative even if a frame stalls. The
// recent effects feed is deliberately not the source of request accounting.
export const CHARGE_RELEASE = 85 / 60;
export class ChargeLifecycle {
 constructor(){this.serial=0;this.byActor=new Map();this.history=[];this.epoch=0;}
 request(actor,result,action,now){
  const status=result?.status??'rejected',id=++this.serial;
  const row={id,actor,epoch:this.epoch,requestedAt:now,request:status,detail:result?.detail??'missing motion result',state:status};
  if(!['accepted','buffered'].includes(status)){row.state='rejected';}
  else if(status==='accepted'&&action?.entry.id!=='charge'){row.state='cancelled';row.reason='motion controller did not install charge';}
  else{
   this.cancel(actor,'superseded by a new charge',now);
   this.byActor.set(actor,{row,action:status==='accepted'?action:null});
  }
  this.history.push(row);
  if(this.history.length>512)this.history.splice(0,this.history.length-512);
  return row;
 }
 observe(actor,action,now){
  const q=this.byActor.get(actor);if(!q)return null;
  if(!q.action&&action?.entry.id==='charge')q.action=action;
  if(q.action&&q.action!==action){this.cancel(actor,'interrupted before release'+(action?.entry.id?' by '+action.entry.id:''),now);return null;}
  if(!q.action&&now-q.row.requestedAt>1){this.cancel(actor,'input buffer expired',now);return null;}
  if(!q.action)return null;
  if(!('startedAt' in q.row)){q.row.state='started';q.row.startedAt=now;q.row.startClipSeconds=action.t;}
  return q.row;
 }
 release(actor,action,socket,now){
  const row=this.observe(actor,action,now);
  if(row){row.state='released';row.releaseAt=now;row.releaseClipSeconds=action.t;row.socket=socket;this.byActor.delete(actor);}
  return row?.id??null;
 }
 finish(id,outcome,now){
  if(id==null)return;
  const row=this.history.findLast(x=>x.id===id);if(!row||row.state!=='released')return;
  row.state='resolved';row.outcome=outcome;row.completedAt=now;
 }
 cancel(actor,reason,now){
  const q=this.byActor.get(actor);if(!q)return;
  q.row.state='cancelled';q.row.reason=reason;q.row.completedAt=now;this.byActor.delete(actor);
 }
 reset(reason,now){
  for(const actor of this.byActor.keys())this.cancel(actor,reason,now);
  for(const row of this.history)if(row.state==='released'){row.state='cancelled';row.reason=reason;row.completedAt=now;}
  this.epoch++;
 }
 inspect({all=false}={}){return this.history.filter(x=>all||x.epoch===this.epoch).map(x=>({...x,socket:x.socket?.slice()}));}
}
// Only undisplayed inflection points get sampled when the compositor stalls.
// Real elapsed time is preserved, and drawing still happens once per rAF.
export function chargeTimelineSlice(actors,orbs,remaining){
 if(!(remaining>.085))return remaining;
 let at=orbs.length?Math.min(.13,remaining):remaining;
 for(const a of actors){
  const q=a.motionController?.action;
  if(q?.entry.id!=='charge'||q.t>=CHARGE_RELEASE)continue;
  if(q.t<.16)at=Math.min(at,.175-q.t);
  else if(q.t<CHARGE_RELEASE)at=Math.min(at,CHARGE_RELEASE-q.t+1/100);
 }
 return Math.min(remaining,Math.max(1/60,at));
}
