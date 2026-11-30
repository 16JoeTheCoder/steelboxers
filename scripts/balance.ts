import { presets } from "../src/data/parts";
import { MatchController } from "../src/sim/match";

const names=Object.keys(presets);
const wins=new Map(names.map(name=>[name,0]));
const losses=new Map(names.map(name=>[name,0]));

async function runPair(seed:number,leftName:string,rightName:string) {
  const match=new MatchController(seed,presets[leftName],presets[rightName],"Champion");
  await match.init();
  for(let step=0;step<120*90&&!match.finished;step++)match.step(1/120);
  const result=match.result();
  if(result?.winner===0){
    wins.set(leftName,(wins.get(leftName)??0)+1);
    losses.set(rightName,(losses.get(rightName)??0)+1);
  }else if(result?.winner===1){
    wins.set(rightName,(wins.get(rightName)??0)+1);
    losses.set(leftName,(losses.get(leftName)??0)+1);
  }
  let nanFrames=0;
  for(const robot of match.world.robots)for(const body of Object.values(robot.bodies)){
    const p=body.translation(),q=body.rotation();
    if(![p.x,p.y,p.z,q.x,q.y,q.z,q.w].every(Number.isFinite))nanFrames++;
  }
  match.world.dispose();
  return nanFrames;
}

async function main() {
  let nanFrames=0;
  for(let i=0;i<names.length;i++)for(let j=i+1;j<names.length;j++){
    for(let seedOffset=0;seedOffset<3;seedOffset++){
      nanFrames+=await runPair(9001+i*101+j*37+seedOffset,names[i],names[j]);
    }
  }

  console.log("Preset balance (18 fixed-seed matches)");
  console.table(names.map(name=>{
    const won=wins.get(name)??0,totalFor=won+(losses.get(name)??0);
    return {preset:name,wins:won,losses:losses.get(name)??0,winRate:totalFor?`${(won/totalFor*100).toFixed(1)}%`:"0.0%"};
  }));
  console.log(`NaN body frames: ${nanFrames}`);
}

main().catch(error=>{
  console.error(error);
  throw error;
});
