import type RAPIER from "@dimforge/rapier3d-compat";

export interface InputState {
  moveX:number; moveZ:number; sprint:boolean; block:boolean;
  leftPunch:number; rightPunch:number; leftKick:number; rightKick:number;
  tackle:boolean; headbutt:boolean; grab:boolean; weaveLeft:boolean; weaveRight:boolean; mash:boolean;
}
export const neutralInput = ():InputState => ({ moveX:0,moveZ:0,sprint:false,block:false,leftPunch:0,rightPunch:0,leftKick:0,rightKick:0,tackle:false,headbutt:false,grab:false,weaveLeft:false,weaveRight:false,mash:false });

export function clampTorque(value:number, limit:number) {
  if(!Number.isFinite(value))return 0;
  const safeLimit=Number.isFinite(limit)?Math.max(0,limit):0;
  return Math.max(-safeLimit, Math.min(safeLimit, value));
}

export function pdTorque(
  _R: typeof RAPIER,
  body: RAPIER.RigidBody,
  target: RAPIER.RigidBody,
  kp:number,
  kd:number,
  dt:number
) {
  const rotation=body.rotation(),targetRotation=target.rotation();
  const bodyInverse={x:-rotation.x,y:-rotation.y,z:-rotation.z,w:rotation.w};
  let x=targetRotation.w*bodyInverse.x+targetRotation.x*bodyInverse.w+targetRotation.y*bodyInverse.z-targetRotation.z*bodyInverse.y;
  let y=targetRotation.w*bodyInverse.y-targetRotation.x*bodyInverse.z+targetRotation.y*bodyInverse.w+targetRotation.z*bodyInverse.x;
  let z=targetRotation.w*bodyInverse.z+targetRotation.x*bodyInverse.y-targetRotation.y*bodyInverse.x+targetRotation.z*bodyInverse.w;
  let w=targetRotation.w*bodyInverse.w-targetRotation.x*bodyInverse.x-targetRotation.y*bodyInverse.y-targetRotation.z*bodyInverse.z;
  if(w<0){x=-x;y=-y;z=-z;w=-w;}
  const sinHalf=Math.hypot(x,y,z);
  const angle=sinHalf>1e-8?2*Math.atan2(sinHalf,Math.max(0,w)):0;
  const errorScale=sinHalf>1e-8?angle/sinHalf:0;
  const av=body.angvel(),av2=target.angvel();
  const desiredX=clampTorque(x*errorScale*kp+(av2.x-av.x)*kd,240);
  const desiredY=clampTorque(y*errorScale*kp+(av2.y-av.y)*kd,240);
  const desiredZ=clampTorque(z*errorScale*kp+(av2.z-av.z)*kd,240);
  void _R;void dt;
  body.addTorque({x:desiredX,y:desiredY,z:desiredZ},true);
  target.addTorque({x:-desiredX,y:-desiredY,z:-desiredZ},true);
}
