import { neutralInput, type InputState } from "./controller";
import type { RobotState } from "./world";

export type Difficulty="Rookie"|"Contender"|"Champion";
export class FighterAI {
  reaction:number; state="approach"; timer=0; rngState:number;
  constructor(public difficulty:Difficulty,seed:number){this.reaction=difficulty==="Rookie"?.4:difficulty==="Contender"?.25:.16;this.rngState=seed>>>0;}
  random(){this.rngState=(Math.imul(1664525,this.rngState)+1013904223)>>>0;return this.rngState/4294967296;}
  decide(self:RobotState,enemy:RobotState,dt:number):InputState {
    const out=neutralInput();
    if(!Number.isFinite(dt)||dt<=0)return out;
    this.timer-=dt;
    const dx=enemy.bodies.pelvis.translation().x-self.bodies.pelvis.translation().x;
    const dz=enemy.bodies.pelvis.translation().z-self.bodies.pelvis.translation().z;
    const dist=Math.hypot(dx,dz);
    if(!Number.isFinite(dist))return out;
    const aim=this.random()-.5;
    const towardX=dist>1e-6?dx/dist:0;
    const towardZ=dist>1e-6?dz/dist:0;
    if(self.knocked){out.mash=this.random()<.8;return out;}
    if(self.stability<35){out.moveX=towardX*.35;out.moveZ=towardZ*.35;out.block=this.random()<.45;return out;}
    if(this.timer<=0){
      const scores={
        approach:Math.max(0,dist-1.7)*.8,
        retreat:dist<1.2?1.2-dist:0,
        strike:dist<2.3?2.2+self.stats.moveSpeed*.1:0,
        block:enemy.energy>70?.8:0,
        tackle:dist<3&&dist>.8&&self.energy>=18?1.1:0,
        weave:enemy.stability<35?.9:0
      };
      this.state=(Object.entries(scores).sort((a,b)=>b[1]-a[1])[0]?.[0]??"approach");
      this.timer=this.reaction*(1.5+this.random());
    }
    if(this.state==="approach"||this.state==="strike"){out.moveX=towardX*.8;out.moveZ=towardZ*.8;}
    if(this.state==="retreat"){out.moveX=-towardX*.65;out.moveZ=-towardZ*.65;}
    if(this.state==="block")out.block=true;
    if(this.state==="tackle")out.tackle=true;
    if(this.state==="weave")out.moveX=this.random()<.5?-.9:.9;
    if(this.state==="strike"&&dist<2.4){
      if(this.random()<.75)out.rightPunch=this.difficulty==="Rookie"?.1:.55+aim*.2;
      else out.leftKick=.3;
    }
    return out;
  }
}
