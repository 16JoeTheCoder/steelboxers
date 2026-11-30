import { arms, heads, hips, legs, torsos, type Loadout } from "../data/parts";

export function deriveStats(loadout: Loadout) {
  const head = heads[loadout.head], torso = torsos[loadout.torso], hip = hips[loadout.hips];
  const leftArm = arms[loadout.leftArm], rightArm = arms[loadout.rightArm];
  const leftLeg = legs[loadout.leftLeg], rightLeg = legs[loadout.rightLeg];
  if (!head || !torso || !hip || !leftArm || !rightArm || !leftLeg || !rightLeg) {
    throw new Error("Loadout references an unknown robot part");
  }
  const totalMass = head.mass + torso.mass + hip.mass + leftArm.mass + rightArm.mass + leftLeg.mass + rightLeg.mass;
  const totalDraw = head.draw + leftArm.draw + rightArm.draw + hip.draw + leftLeg.draw + rightLeg.draw;
  const supply = torso.supply;
  const powerRatio = totalDraw > 0 ? Math.max(0, Math.min(1, supply / totalDraw)) : 0;
  const loadRatio = (head.mass + torso.mass + leftArm.mass + rightArm.mass) / hip.capacity;
  const loadFactor = Math.max(.55, Math.min(1, 1 - Math.max(0, loadRatio - 1) * .6));
  const moveSpeed = 4.5 * ((leftLeg.move + rightLeg.move) / 2) * loadFactor * powerRatio * Math.max(.8, Math.min(1.15, (140 / totalMass) ** .25));
  const turnRate = 4 * hip.turn * loadFactor * powerRatio;
  const maxStability = 100 * hip.upright * ((leftLeg.stance + rightLeg.stance) / 2);
  const regen = torso.regen * (totalDraw > 0 && supply / totalDraw > 1 ? 1 + Math.min(.2, (supply / totalDraw - 1) * .2) : 1);
  const overload = totalDraw > supply;
  return { totalMass, totalDraw, supply, powerRatio, loadRatio, loadFactor, moveSpeed, turnRate, maxStability, regen, overload };
}
