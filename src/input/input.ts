import { neutralInput, type InputState } from "../sim/controller";

export class InputManager {
  keys=new Set<string>(); buffer=new Map<string,number>();
  constructor(){window.addEventListener("keydown",e=>{
    if(["KeyW","KeyA","KeyS","KeyD","KeyJ","KeyK","KeyU","KeyI","KeyL","KeyH","Space","KeyQ","KeyE","KeyR","Tab","Escape","Backquote","ShiftLeft","ArrowLeft","ArrowRight"].includes(e.code))e.preventDefault();
    this.keys.add(e.code);
  });
  window.addEventListener("keyup",e=>this.keys.delete(e.code));
  window.addEventListener("blur",()=>{this.keys.clear();this.buffer.clear();});
  }
  consume(dt:number):InputState{
    const o=neutralInput();
    o.moveX=(this.keys.has("KeyD")?1:0)-(this.keys.has("KeyA")?1:0);
    o.moveZ=(this.keys.has("KeyW")?1:0)-(this.keys.has("KeyS")?1:0);
    o.sprint=this.keys.has("ShiftLeft");o.block=this.keys.has("Space");o.mash=this.keys.has("KeyR");
    o.leftPunch=this.keys.has("KeyJ")?1:0;o.rightPunch=this.keys.has("KeyK")?1:0;
    o.leftKick=this.keys.has("KeyU")?1:0;o.rightKick=this.keys.has("KeyI")?1:0;
    o.tackle=this.keys.has("KeyL");o.grab=this.keys.has("KeyH");o.weaveLeft=this.keys.has("KeyQ");o.weaveRight=this.keys.has("KeyE");
    return o;
  }
}
