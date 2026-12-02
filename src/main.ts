import "./styles.css";
import { UI } from "./ui/app";
import { MatchController } from "./sim/match";
import { InputManager } from "./input/input";
import { GameRenderer } from "./render/renderer";
import { tuning } from "./data/tuning";

const ui=new UI();
let match:MatchController|null=null;
let renderer:GameRenderer|null=null;
let input:InputManager|null=null;
let accumulator=0,last=performance.now(),hidden=false;

window.addEventListener("keydown",e=>{
  if(e.code==="Escape"&&match)match.paused=!match.paused;
});
document.addEventListener("visibilitychange",()=>{hidden=document.hidden;accumulator=0;});

async function startFight(){
  ui.showFight();
  match=new MatchController(Date.now()&0xffffffff,ui.loadout);
  await match.init();
  const canvas=document.getElementById("game") as HTMLCanvasElement;
  renderer=new GameRenderer(match.world,canvas);
  renderer.resize();
  input=new InputManager();
  window.addEventListener("resize",()=>renderer?.resize());
  loop(performance.now());
}

const originalGarage=ui.showGarage.bind(ui);
(ui as any).showGarage=()=>{originalGarage();setTimeout(()=>{
  const fight=document.getElementById("fight");if(fight)fight.onclick=startFight;
},0)};

function loop(now:number){
  if(hidden){last=now;requestAnimationFrame(loop);return;}
  const frame=Math.min(tuning.frameClamp,(now-last)/1000);last=now;accumulator+=frame;
  if(match&&input&&!match.paused){
    match.world.robots[0].input=input.consume(frame);
    while(accumulator>=tuning.fixedStep){match.step(tuning.fixedStep);accumulator-=tuning.fixedStep;}
  }
  renderer?.render();
  if(match){const [p,a]=match.world.robots;ui.updateHud(p,a,match.roundTime);}
  requestAnimationFrame(loop);
}
