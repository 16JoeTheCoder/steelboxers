import { presets, type Loadout, heads, torsos, hips, arms, legs } from "../data/parts";
import { deriveStats } from "../sim/stats";

export type Screen="title"|"garage"|"fight";
export class UI {
  root=document.getElementById("app")!;
  loadout:Loadout={...presets.Journeyman};
  screen:Screen="title";
  constructor(){this.loadSaved();this.showTitle();}
  loadSaved(){try{const v=localStorage.getItem("iron-sway-loadout");if(v)this.loadout=JSON.parse(v);}catch{}}
  save(){try{localStorage.setItem("iron-sway-loadout",JSON.stringify(this.loadout));}catch{}}
  showTitle(){
    this.screen="title";
    this.root.innerHTML=`<main class="screen"><div class="title-mark">IRON<br><span>SWAY</span></div><p>STEEL CAGE COMBAT</p><button id="garage">ENTER GARAGE</button></main>`;
    document.getElementById("garage")?.addEventListener("click",()=>this.showGarage());
  }
  showGarage(){
    this.screen="garage";
    this.root.innerHTML=`<main class="garage"><section><h1>GARAGE</h1><div id="presetList"></div><div id="slots"></div></section><section class="bars"><h2>LIVE BUILD</h2><div id="stats"></div><button id="fight">ENTER CAGE</button></section></main>`;
    const presetList=document.getElementById("presetList")!;
    for(const [name,loadout] of Object.entries(presets)){const b=document.createElement("button");b.textContent=name;b.onclick=()=>{this.loadout={...loadout};this.save();this.showGarage();};presetList.appendChild(b);}
    const groups:Record<string,Record<string,unknown>>={head:heads,torso:torsos,hips,leftArm:arms,rightArm:arms,leftLeg:legs,rightLeg:legs};
    const slots=document.getElementById("slots")!;
    for(const [slot,catalogue] of Object.entries(groups)){
      const row=document.createElement("label");row.innerHTML=`<span>${slot.replace(/([A-Z])/g," $1").toUpperCase()}</span>`;
      const select=document.createElement("select");
      for(const name of Object.keys(catalogue)){const option=document.createElement("option");option.value=name;option.textContent=name;select.appendChild(option);}
      select.value=(this.loadout as unknown as Record<string,string>)[slot];
      select.onchange=()=>{(this.loadout as unknown as Record<string,string>)[slot]=select.value;this.save();this.showGarage();};
      row.appendChild(select);slots.appendChild(row);
    }
    document.getElementById("fight")?.addEventListener("click",()=>this.showFight());
    const stats=deriveStats(this.loadout);
    const statsElement=document.getElementById("stats");
    if(statsElement)statsElement.innerHTML=`
      <dl><dt>Mass</dt><dd>${stats.totalMass} kg</dd>
      <dt>Move</dt><dd>${stats.moveSpeed.toFixed(1)} m/s</dd>
      <dt>Turn</dt><dd>${stats.turnRate.toFixed(1)} rad/s</dd>
      <dt>Stability</dt><dd>${stats.maxStability.toFixed(0)}</dd>
      <dt>Power</dt><dd>${stats.supply} / ${stats.totalDraw}${stats.overload?" - OVERLOAD":""}</dd>
      <dt>Load</dt><dd>${(stats.loadRatio*100).toFixed(0)}%</dd></dl>`;
  }
  showFight(){this.screen="fight";this.root.innerHTML=`<canvas id="game"></canvas><div id="hud"><div id="playerHud" class="hud"><b>YOU</b><div class="bar"><i id="pStability"></i></div><div class="bar energy"><i id="pEnergy"></i></div></div><div id="timer">120</div><div id="aiHud" class="hud"><b>AI</b><div class="bar"><i id="aStability"></i></div><div class="bar energy"><i id="aEnergy"></i></div></div></div><div id="controls">WASD move · Shift sprint · J/K punch · U/I kick · L tackle · H grab · Space block · Q/E weave · Esc pause · `+ "`"+` debug</div>`;}
  updateHud(p:any,a:any,time:number){document.getElementById("pStability")?.style.setProperty("width",`${Math.max(0,p.stability/p.stats.maxStability*100)}%`);document.getElementById("pEnergy")?.style.setProperty("width",`${p.energy}%`);document.getElementById("aStability")?.style.setProperty("width",`${Math.max(0,a.stability/a.stats.maxStability*100)}%`);document.getElementById("aEnergy")?.style.setProperty("width",`${a.energy}%`);const el=document.getElementById("timer");if(el)el.textContent=String(Math.ceil(time));}
}
