import { presets, type Loadout, heads, torsos, hips, arms, legs } from "../data/parts";
import { tuning } from "../data/tuning";
import { FighterAI, type Difficulty } from "./ai";
import { SimWorld } from "./world";

export interface MatchResult { winner:number|null; reason:string; playerHp:number; aiHp:number }
export class MatchController {
  world:SimWorld; playerLoadout:Loadout; aiLoadout:Loadout;
  ai:FighterAI; round=1; playerScore=0; aiScore=0; roundTime=tuning.roundSeconds; paused=false; finished=false;
  lastReason="match";
  constructor(seed=1337,playerLoadout:Loadout=presets.Journeyman,aiLoadout:Loadout=presets.Foundry,difficulty:Difficulty="Contender"){
    this.world=new SimWorld(seed);this.playerLoadout=playerLoadout;this.aiLoadout=aiLoadout;this.ai=new FighterAI(difficulty,seed^0x9e3779b9);
  }
  async init(){await this.world.init();this.world.addArena();this.world.spawnRobot(this.playerLoadout,0,-4);this.world.spawnRobot(this.aiLoadout,1,4);}
  step(dt:number){
    if(this.paused||this.finished||!Number.isFinite(dt)||dt<=0)return;
    dt=Math.min(dt,tuning.fixedStep);
    const player=this.world.robots[0],ai=this.world.robots[1];
    ai.input=this.ai.decide(ai,player,dt);
    this.world.step(dt);this.roundTime=Math.max(0,this.roundTime-dt);
    if(player.knocked||player.bodies.pelvis.translation().y<-.4||ai.knocked||ai.bodies.pelvis.translation().y<-.4)this.checkKnock();
    if(!this.finished&&this.roundTime<=0)this.endRound(this.hpPercent(player)>=this.hpPercent(ai)?0:1,"time");
  }
  hpPercent(r:{loadout:Loadout;hp:Record<"head"|"torso"|"hips"|"lArm"|"rArm"|"lLeg"|"rLeg",number>}){
    const maximum={
      head:heads[r.loadout.head].hp,torso:torsos[r.loadout.torso].hp,hips:hips[r.loadout.hips].hp,
      lArm:arms[r.loadout.leftArm].hp,rArm:arms[r.loadout.rightArm].hp,
      lLeg:legs[r.loadout.leftLeg].hp,rLeg:legs[r.loadout.rightLeg].hp
    };
    const current=Object.values(r.hp).reduce((total,hp)=>total+Math.max(0,hp),0);
    const total=Object.values(maximum).reduce((sum,hp)=>sum+hp,0);
    return total>0?current/total*100:0;
  }
  checkKnock(){
    const p=this.world.robots[0],a=this.world.robots[1];
    if(p.hp.head<=0||p.hp.torso<=0||p.knockdowns>=3){this.endRound(1,"knockout");return;}
    if(a.hp.head<=0||a.hp.torso<=0||a.knockdowns>=3)this.endRound(0,"knockout");
  }
  endRound(winner:number,reason:string){
    this.lastReason=reason;
    if(winner===0)this.playerScore++;else this.aiScore++;
    if(this.playerScore===2||this.aiScore===2||this.round>=3){this.finished=true;return;}
    this.round++;this.roundTime=tuning.roundSeconds;
    for(const robot of this.world.robots) {
      robot.hp.head=heads[robot.loadout.head].hp;robot.hp.torso=torsos[robot.loadout.torso].hp;
      robot.hp.hips=hips[robot.loadout.hips].hp;robot.hp.lArm=arms[robot.loadout.leftArm].hp;
      robot.hp.rArm=arms[robot.loadout.rightArm].hp;robot.hp.lLeg=legs[robot.loadout.leftLeg].hp;
      robot.hp.rLeg=legs[robot.loadout.rightLeg].hp;
    }
    this.world.resetPose();
  }
  result():MatchResult|null{
    if(!this.finished)return null;
    return {winner:this.playerScore>this.aiScore?0:this.aiScore>this.playerScore?1:null,reason:this.lastReason,playerHp:this.hpPercent(this.world.robots[0]),aiHp:this.hpPercent(this.world.robots[1])};
  }
}
