export type Slot = "head"|"torso"|"hips"|"leftArm"|"rightArm"|"leftLeg"|"rightLeg";
export interface HeadPart { name:string; mass:number; hp:number; armour:number; draw:number; effect:string }
export interface TorsoPart { name:string; mass:number; hp:number; armour:number; supply:number; regen:number }
export interface LimbPart { name:string; mass:number; hp:number; armour:number; draw:number; torque:number; speed:number; reach:number }
export interface HipPart { name:string; mass:number; hp:number; armour:number; draw:number; turn:number; upright:number; capacity:number }
export interface LegPart { name:string; mass:number; hp:number; armour:number; draw:number; move:number; stance:number; kick:number }
export interface Loadout { head:string; torso:string; hips:string; leftArm:string; rightArm:string; leftLeg:string; rightLeg:string }

export const heads: Record<string,HeadPart> = {
  Visor:{name:"Visor",mass:6,hp:70,armour:.05,draw:14,effect:"strikeAim"},
  Dome:{name:"Dome",mass:10,hp:100,armour:.12,draw:12,effect:"stability"},
  Ram:{name:"Ram",mass:16,hp:150,armour:.25,draw:8,effect:"headDamage"}
};
export const torsos: Record<string,TorsoPart> = {
  Kestrel:{name:"Kestrel",mass:28,hp:220,armour:.10,supply:100,regen:1.20},
  Foreman:{name:"Foreman",mass:42,hp:300,armour:.20,supply:120,regen:1.00},
  Boiler:{name:"Boiler",mass:64,hp:420,armour:.32,supply:145,regen:.75}
};
export const arms: Record<string,LimbPart> = {
  Jab:{name:"Jab",mass:9,hp:90,armour:.08,draw:14,torque:.80,speed:1.35,reach:.85},
  Hydraulic:{name:"Hydraulic",mass:15,hp:130,armour:.15,draw:20,torque:1,speed:1,reach:.95},
  Maul:{name:"Maul",mass:28,hp:190,armour:.22,draw:30,torque:1.45,speed:.65,reach:1}
};
export const hips: Record<string,HipPart> = {
  Swivel:{name:"Swivel",mass:14,hp:130,armour:.10,draw:12,turn:1.35,upright:.80,capacity:70},
  Union:{name:"Union",mass:22,hp:180,armour:.18,draw:16,turn:1,upright:1,capacity:100},
  Anchor:{name:"Anchor",mass:36,hp:260,armour:.28,draw:20,turn:.70,upright:1.35,capacity:140}
};
export const legs: Record<string,LegPart> = {
  Sprinter:{name:"Sprinter",mass:11,hp:100,armour:.08,draw:14,move:1.30,stance:.80,kick:.80},
  Strider:{name:"Strider",mass:18,hp:150,armour:.15,draw:18,move:1,stance:1,kick:1},
  Pylon:{name:"Pylon",mass:30,hp:220,armour:.25,draw:24,move:.72,stance:1.30,kick:1.35}
};
export const presets: Record<string,Loadout> = {
  Wasp:{head:"Visor",torso:"Kestrel",hips:"Swivel",leftArm:"Jab",rightArm:"Jab",leftLeg:"Sprinter",rightLeg:"Sprinter"},
  Journeyman:{head:"Dome",torso:"Foreman",hips:"Union",leftArm:"Hydraulic",rightArm:"Hydraulic",leftLeg:"Strider",rightLeg:"Strider"},
  Foundry:{head:"Ram",torso:"Boiler",hips:"Anchor",leftArm:"Maul",rightArm:"Maul",leftLeg:"Pylon",rightLeg:"Pylon"},
  Lopsided:{head:"Dome",torso:"Foreman",hips:"Union",leftArm:"Maul",rightArm:"Jab",leftLeg:"Strider",rightLeg:"Strider"}
};
