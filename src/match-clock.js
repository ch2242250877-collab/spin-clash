// Physics can be driven by animation frames or a timer. Both use one monotonic
// clock, so a timer and a paint scheduled for the same instant cannot double
// step a duel. A slow renderer consumes every impact once on its next paint.
export class MatchClock{
 constructor(room,duel,at){
   this.room=room;this.duel=duel;this.at=at;
   this.hits=[];this.air=[];this.finished=false;
 }
 advance(now){
   const d=this.duel;
   if(d.result||now-this.at<1000/180)return;
   let left=Math.min(now-this.at,1500);
   this.at=now;
   while(left>.0001&&!d.result&&this.room.duel===d){
     const span=left<=55.56?left:50;
     this.room.step(d,span*.001);
     if(d.events.length)this.hits.push(...d.events.splice(0));
     if(d.airEvents.length)this.air.push(...d.airEvents.splice(0));
     left-=span;
   }
 }
 draw(now){
   this.advance(now);
   // Only consume the queues from completed simulation steps. A dive
   // between ticks must remain on the duel until it has gone over the wire.
   const first=!!this.duel.result&&!this.finished;
   if(first)this.finished=true;
   return first;
 }
}
