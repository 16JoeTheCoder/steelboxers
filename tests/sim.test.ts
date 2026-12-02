import { afterEach, describe, expect, it } from "vitest";
import { presets } from "../src/data/parts";
import { deriveStats } from "../src/sim/stats";
import { applyPhysicalHit } from "../src/sim/combat";
import { SimWorld } from "../src/sim/world";

const worlds:SimWorld[]=[];

async function createWorld(seed=1337,arena=false) {
  const world=new SimWorld(seed);
  worlds.push(world);
  await world.init();
  if(arena)world.addArena();
  return world;
}

afterEach(()=>{
  for(const world of worlds.splice(0))world.dispose();
});

describe("robot simulation",()=>{
  it("derives finite stats for every preset and rejects unknown parts",()=>{
    for(const loadout of Object.values(presets)) {
      const stats=deriveStats(loadout);
      expect(Object.values(stats).filter(value=>typeof value==="number").every(Number.isFinite)).toBe(true);
      expect(typeof stats.overload).toBe("boolean");
      expect(stats.totalMass).toBeGreaterThan(0);
      expect(stats.maxStability).toBeGreaterThan(0);
    }
    expect(()=>deriveStats({...presets.Journeyman,head:"missing"})).toThrow(/unknown robot part/i);
  });

  it("spawns articulated bodies with the configured total mass and a clear ground ray",async()=>{
    const world=await createWorld(1,true);
    const robot=world.spawnRobot(presets.Journeyman,0,-4);
    const bodyMass=Object.values(robot.bodies).reduce((sum,body)=>sum+body.mass(),0);
    expect(Object.keys(robot.bodies)).toHaveLength(11);
    expect(bodyMass).toBeCloseTo(robot.stats.totalMass,5);
    world.step(1/120);
    expect(world.rayGround(robot)).not.toBeNull();
  });

  it("balances at rest and responds to movement without non-finite transforms",async()=>{
    const world=await createWorld(2,true);
    const robot=world.spawnRobot(presets.Journeyman,0,-4);
    for(let i=0;i<240;i++)world.step(1/120);
    expect(robot.bodies.pelvis.translation().y).toBeCloseTo(1.75,2);
    const startX=robot.bodies.pelvis.translation().x;
    robot.input.moveX=1;
    for(let i=0;i<120;i++)world.step(1/120);
    expect(robot.bodies.pelvis.translation().x).toBeGreaterThan(startX+1);
    robot.input.moveX=Number.NaN;
    robot.input.moveZ=Number.POSITIVE_INFINITY;
    robot.input.leftPunch=Number.NaN;
    world.step(1/120);
    for(const body of Object.values(robot.bodies)) {
      expect([...Object.values(body.translation()),...Object.values(body.rotation()),...Object.values(body.linvel()),...Object.values(body.angvel())].every(Number.isFinite)).toBe(true);
    }
  });

  it("applies armor-scaled damage once for an active physical hit",async()=>{
    const world=await createWorld(3);
    const attacker=world.spawnRobot(presets.Journeyman,0,-4);
    const target=world.spawnRobot(presets.Foundry,1,4);
    attacker.attackWindows.lArm=1;
    attacker.activeAttacks.lArm="jab";
    const before=target.hp.head;
    const damage=applyPhysicalHit(attacker,target,"lArm","jab",20,"head");
    expect(damage).toBeGreaterThan(0);
    expect(target.hp.head).toBeCloseTo(before-damage);
    expect(applyPhysicalHit(attacker,target,"lArm","jab",20,"head")).toBe(0);
  });

  it("routes an active limb collision through the damage hook",async()=>{
    const world=await createWorld(4,true);
    const attacker=world.spawnRobot(presets.Journeyman,0,0);
    const target=world.spawnRobot(presets.Foundry,1,1.1);
    attacker.input.rightPunch=1;
    const before=Object.values(target.hp).reduce((sum,hp)=>sum+hp,0);
    for(let i=0;i<8;i++)world.step(1/120);
    expect(Object.values(target.hp).reduce((sum,hp)=>sum+hp,0)).toBeLessThan(before);
  });

  it("limits held tackles to the cooldown instead of spending energy every frame",async()=>{
    const world=await createWorld(5);
    const robot=world.spawnRobot(presets.Journeyman,0,-4);
    robot.input.tackle=true;
    for(let i=0;i<240;i++)world.step(1/120);
    expect(robot.energy).toBeGreaterThan(20);
    expect(robot.energy).toBeLessThan(100);
    expect(robot.attackCooldown.hips).toBeGreaterThan(0);
  });

  it("knocks down and reliably recovers without non-finite body state",async()=>{
    const world=await createWorld(7,true);
    const robot=world.spawnRobot(presets.Journeyman,0,-4);
    world.damage(robot,"torso",10_000);
    expect(robot.knocked).toBe(true);
    expect(robot.knockdowns).toBe(1);
    for(let i=0;i<1_000;i++)world.step(1/120);
    expect(robot.knocked).toBe(false);
    expect(robot.fallen).toBe(false);
    expect(robot.bodies.pelvis.translation().y).toBeCloseTo(1.75,2);
    for(const body of Object.values(robot.bodies)) {
      expect([...Object.values(body.translation()),...Object.values(body.rotation()),...Object.values(body.linvel()),...Object.values(body.angvel())].every(Number.isFinite)).toBe(true);
    }
  });

  it("replays the same seeded knockdown and physics state",async()=>{
    const replay=async()=>{
      const world=await createWorld(91);
      const robot=world.spawnRobot(presets.Journeyman,0,-4);
      world.damage(robot,"torso",900);
      for(let i=0;i<90;i++)world.step(1/120);
      return {
        rng:world.rngState,
        knocked:robot.knocked,
        knockTimer:robot.knockTimer,
        pose:Object.values(robot.bodies).flatMap(body=>[
          body.translation().x,body.translation().y,body.translation().z,
          body.rotation().x,body.rotation().y,body.rotation().z,body.rotation().w
        ])
      };
    };
    expect(await replay()).toEqual(await replay());
  });
});
