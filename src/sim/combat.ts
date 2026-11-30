import type { Loadout } from "../data/parts";
import { arms, heads, hips, legs, torsos } from "../data/parts";
import { tuning } from "../data/tuning";
import type { RobotState } from "./world";

export type AttackKind = "jab"|"hook"|"kick"|"tackle"|"headbutt";
export type AttackLimb = "lArm"|"rArm"|"lLeg"|"rLeg"|"head"|"hips";
export type HitPart = keyof RobotState["hp"];

function armourFor(loadout:Loadout,part:HitPart) {
  if(part==="head")return heads[loadout.head].armour;
  if(part==="torso")return torsos[loadout.torso].armour;
  if(part==="hips")return hips[loadout.hips].armour;
  if(part==="lArm")return arms[loadout.leftArm].armour;
  if(part==="rArm")return arms[loadout.rightArm].armour;
  if(part==="lLeg")return legs[loadout.leftLeg].armour;
  return legs[loadout.rightLeg].armour;
}

function weaponMass(attacker:RobotState,limb:AttackLimb) {
  if(limb==="head")return heads[attacker.loadout.head].mass;
  if(limb==="hips")return hips[attacker.loadout.hips].mass;
  if(limb==="lArm")return arms[attacker.loadout.leftArm].mass;
  if(limb==="rArm")return arms[attacker.loadout.rightArm].mass;
  if(limb==="lLeg")return legs[attacker.loadout.leftLeg].mass;
  return legs[attacker.loadout.rightLeg].mass;
}

export function applyPhysicalHit(
  attacker:RobotState,
  target:RobotState,
  limb:AttackLimb,
  kind:AttackKind,
  closingSpeed:number,
  targetPart:HitPart="torso"
) {
  if(attacker===target||attacker.attackWindows[limb]<=0)return 0;
  if(!Number.isFinite(closingSpeed)||closingSpeed<=0)return 0;

  const mass=weaponMass(attacker,limb);
  const targetMass=Math.max(.01,target.stats.totalMass);
  const effectiveMass=(mass*targetMass)/(mass+targetMass);
  const impulse=closingSpeed*effectiveMass*(attacker.stats.powerRatio<.9?.105:.13);
  const threshold=kind==="kick"?5:kind==="tackle"?4.5:kind==="headbutt"?3:3.5;
  const scale=kind==="hook"?2.1:kind==="kick"?2.7:kind==="tackle"?2.4:kind==="headbutt"?3:1;
  const cap=kind==="hook"?50:kind==="kick"?36:kind==="tackle"?42:kind==="headbutt"?30:16;
  const rawDamage=Math.min(cap,Math.max(0,(impulse-threshold)*scale));
  if(rawDamage<=.05)return 0;

  attacker.attackWindows[limb]=0;
  attacker.activeAttacks[limb]=null;
  attacker.attackCooldown[limb]=Math.max(attacker.attackCooldown[limb],tuning.hitCooldown);
  const damage=rawDamage*(1-armourFor(target.loadout,targetPart));
  target.hp[targetPart]=Math.max(0,target.hp[targetPart]-damage);
  target.stability=Math.max(0,target.stability-damage*(kind==="kick"||kind==="tackle"?1.5:1));
  target.sinceHit=0;
  if(target.stability<=0&&target.immunity<=0&&!target.knocked) {
    target.knocked=true;
    target.fallen=true;
    target.knockTimer=tuning.knockdown.min+attacker.stats.powerRatio*(tuning.knockdown.max-tuning.knockdown.min);
    target.knockdowns++;
  }
  return damage;
}
