import { box, moveBody, segmentBox, segmentHitsAny } from '../public/js/physics.js';
import assert from 'node:assert/strict';
const floor = box(-300,-20,-300,300,0,300);
const wall = box(10,0,-50,20,100,50);
const step = box(-20,0,-5,-10,3,5);   // 3 high: should auto-step
const ledge = box(-20,0,20,-10,12,30); // 12 high: blocks
const mk = (x,y,z)=>({pos:{x,y,z},vel:{x:0,y:0,z:0},radius:1.8,height:10,onGround:false});
// falls and lands
let b = mk(0,20,0); for(let i=0;i<120;i++) moveBody(b,[floor],1/60); assert.ok(Math.abs(b.pos.y)<1e-6 && b.onGround,'lands');
// wall blocks
b = mk(0,0,0); let blocked=false; for(let i=0;i<120;i++){ b.vel.x=55; blocked = moveBody(b,[floor,wall],1/60,{stepHeight:3.5}).blocked || blocked; }
assert.ok(Math.abs(b.pos.x-(10-1.8))<1e-6 && blocked,'wall stops at '+b.pos.x);
// auto step
b = mk(0,0,0); b.onGround=true; for(let i=0;i<60;i++){ b.vel.x=-55; moveBody(b,[floor,step],1/60,{stepHeight:3.5}); if(b.pos.x<-15) break;}
assert.ok(b.pos.y===3,'stepped up to '+b.pos.y);
// ledge blocks
b = mk(-15,0,10); b.onGround=true; for(let i=0;i<60;i++){ b.vel.z=55; moveBody(b,[floor,ledge],1/60,{stepHeight:3.5}); }
assert.ok(Math.abs(b.pos.z-(20-1.8))<1e-6,'ledge blocks '+b.pos.z);
// jump onto 12-high ledge with v=92
b = mk(-15,0,10); b.onGround=true; let jumped=false;
for(let i=0;i<120;i++){ b.vel.z=(jumped&&b.onGround)?0:55; if(b.onGround && !jumped){b.vel.y=92; jumped=true;} moveBody(b,[floor,ledge],1/60,{stepHeight:3.5}); }
assert.ok(b.pos.y===12,'jumped onto ledge, y='+b.pos.y);
// high fast motion no tunnelling
b = mk(0,0,0); b.vel.x=2000; moveBody(b,[floor,wall],0.05); assert.ok(b.pos.x<=10-1.8+1e-6,'no tunnel');
// segments
assert.equal(segmentBox({x:0,y:5,z:0},{x:30,y:5,z:0},wall), 1/3);
assert.equal(segmentBox({x:0,y:200,z:0},{x:30,y:200,z:0},wall), null);
assert.equal(segmentHitsAny({x:0,y:5,z:0},{x:5,y:5,z:0},[wall]), null);
console.log('physics: all tests passed');
// Regression: body shoved 2 units into a wall, then jumps while moving away/along it.
{
  const leftWall = box(-320,0,-300,-300,460,300);
  for (const vx of [30,-30,0]) {
    const b2 = {pos:{x:-300+3.6-2,y:0,z:0},vel:{x:vx,y:95,z:20},radius:3.6,height:7,onGround:true};
    for(let i=0;i<30;i++){ moveBody(b2,[floor,leftWall],1/60,{stepHeight:3.5}); b2.vel.x=vx; }
    assert.ok(b2.pos.x >= -300+3.6-1e-6 && b2.pos.y >= 0, `stays in room vx=${vx}: x=${b2.pos.x} y=${b2.pos.y}`);
  }
  console.log('physics: wall regression passed');
}
