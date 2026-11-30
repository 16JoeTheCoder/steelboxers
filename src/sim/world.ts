import RAPIER from "@dimforge/rapier3d-compat";
import { heads, legs, torsos, arms, hips, type Loadout } from "../data/parts";
import { tuning } from "../data/tuning";
import { deriveStats } from "./stats";
import { neutralInput, type InputState } from "./controller";
import { applyPhysicalHit, type AttackKind, type AttackLimb } from "./combat";

export type BodyKey = "head"|"torso"|"pelvis"|"lUpper"|"rUpper"|"lFore"|"rFore"|"lThigh"|"rThigh"|"lShin"|"rShin";
export type AttackTimers = Record<AttackLimb, number>;
export type ActiveAttacks = Record<AttackLimb, AttackKind | null>;

export interface RobotState {
  id:number; loadout:Loadout; stats:ReturnType<typeof deriveStats>;
  bodies:Record<BodyKey,RAPIER.RigidBody>;
  hp:Record<"head"|"torso"|"hips"|"lArm"|"rArm"|"lLeg"|"rLeg",number>;
  stability:number; energy:number; knocked:boolean; knockTimer:number; immunity:number;
  knockdowns:number; fallen:boolean; getUpTimer:number; grabTimer:number;
  attackCooldown:AttackTimers; attackWindows:AttackTimers; attackSpeed:AttackTimers; activeAttacks:ActiveAttacks;
  heading:number; sinceHit:number; spawnX:number; spawnZ:number;
  input:InputState;
}

const attackLimbs:AttackLimb[]=["lArm","rArm","lLeg","rLeg","head","hips"];

function yawRotation(heading:number):RAPIER.Rotation {
  return {x:0,y:Math.sin(heading/2),z:0,w:Math.cos(heading/2)};
}

function rotateVector(v:RAPIER.Vector,q:RAPIER.Rotation):RAPIER.Vector {
  const tx=2*(q.y*v.z-q.z*v.y),ty=2*(q.z*v.x-q.x*v.z),tz=2*(q.x*v.y-q.y*v.x);
  return {x:v.x+q.w*tx+(q.y*tz-q.z*ty),y:v.y+q.w*ty+(q.z*tx-q.x*tz),z:v.z+q.w*tz+(q.x*ty-q.y*tx)};
}

function localAnchor(body:RAPIER.RigidBody,point:RAPIER.Vector):RAPIER.Vector {
  const position=body.translation(),rotation=body.rotation();
  return rotateVector(
    {x:point.x-position.x,y:point.y-position.y,z:point.z-position.z},
    {x:-rotation.x,y:-rotation.y,z:-rotation.z,w:rotation.w}
  );
}

function orientationError(rotation:RAPIER.Rotation,heading:number):RAPIER.Vector {
  const target=yawRotation(heading);
  let x=target.w*(-rotation.x)+target.x*rotation.w+target.y*(-rotation.z)-target.z*(-rotation.y);
  let y=target.w*(-rotation.y)-target.x*(-rotation.z)+target.y*rotation.w+target.z*(-rotation.x);
  let z=target.w*(-rotation.z)+target.x*(-rotation.y)-target.y*(-rotation.x)+target.z*rotation.w;
  let w=target.w*rotation.w-target.x*(-rotation.x)-target.y*(-rotation.y)-target.z*(-rotation.z);
  if(w<0){x=-x;y=-y;z=-z;w=-w;}
  const length=Math.hypot(x,y,z);
  if(length<1e-8)return {x:0,y:0,z:0};
  const angle=2*Math.atan2(length,Math.max(0,w));
  const scale=angle/length;
  return {x:x*scale,y:y*scale,z:z*scale};
}

function zeroAttackTimers():AttackTimers {
  return {lArm:0,rArm:0,lLeg:0,rLeg:0,head:0,hips:0};
}

function zeroActiveAttacks():ActiveAttacks {
  return {lArm:null,rArm:null,lLeg:null,rLeg:null,head:null,hips:null};
}

function finiteVector(v:RAPIER.Vector):boolean {
  return Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.z);
}

export class SimWorld {
  R!: typeof RAPIER;
  world!: RAPIER.World;
  robots:RobotState[] = [];
  time=0;
  eventQueue!:RAPIER.EventQueue;
  seed:number;
  rngState:number;

  constructor(seed=1337) {
    this.seed=seed>>>0;
    this.rngState=this.seed;
  }

  random() {
    this.rngState=(Math.imul(1664525,this.rngState)+1013904223)>>>0;
    return this.rngState/4294967296;
  }

  async init() {
    await RAPIER.init();
    this.R=RAPIER;
    this.world=new RAPIER.World({x:0,y:-9.81,z:0});
    this.world.numSolverIterations=12;
    this.eventQueue=new RAPIER.EventQueue(true);
  }

  addArena() {
    const R=this.R;
    this.world.createCollider(R.ColliderDesc.cuboid(12,.08,12).setTranslation(0,-.08,0).setFriction(.9), undefined);
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4,r=11.3;
      const x=Math.cos(a)*r,z=Math.sin(a)*r;
      const wall=R.ColliderDesc.cuboid(.35,2.2,3.3)
        .setTranslation(x,2,z)
        .setRotation({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)});
      this.world.createCollider(wall,undefined);
    }
  }

  spawnRobot(loadout:Loadout,id:number,x:number,z=0) {
    if(!this.world)throw new Error("Initialize the simulation before spawning robots");
    if(!Number.isSafeInteger(id)||this.robots.some(robot=>robot.id===id))throw new RangeError("Robot IDs must be unique safe integers");
    if(this.robots.length>=15)throw new RangeError("Rapier collision groups support at most 15 robots in this arena");
    if(!Number.isFinite(x)||!Number.isFinite(z))throw new RangeError("Robot spawn coordinates must be finite");
    const R=this.R,stats=deriveStats(loadout);
    const heading=id===0?-Math.PI/2:Math.PI/2;
    const rotation=yawRotation(heading);
    const positions:Record<BodyKey,RAPIER.Vector>={
      pelvis:{x,y:1.75,z},torso:{x,y:2.35,z},head:{x,y:3.15,z},
      lUpper:{x:x-.58,y:2.35,z},rUpper:{x:x+.58,y:2.35,z},
      lFore:{x:x-.58,y:1.65,z},rFore:{x:x+.58,y:1.65,z},
      lThigh:{x:x-.25,y:1.15,z},rThigh:{x:x+.25,y:1.15,z},
      lShin:{x:x-.25,y:.41,z},rShin:{x:x+.25,y:.41,z}
    };
    const descriptors:Record<BodyKey,{mass:number;half:[number,number,number]}>={
      pelvis:{mass:hips[loadout.hips].mass,half:[.38,.22,.28]},
      torso:{mass:torsos[loadout.torso].mass,half:[.42,.52,.30]},
      head:{mass:heads[loadout.head].mass,half:[.30,.28,.28]},
      lUpper:{mass:arms[loadout.leftArm].mass*.4,half:[.13,.34,.13]},
      rUpper:{mass:arms[loadout.rightArm].mass*.4,half:[.13,.34,.13]},
      lFore:{mass:arms[loadout.leftArm].mass*.6,half:[.14,.38,.14]},
      rFore:{mass:arms[loadout.rightArm].mass*.6,half:[.14,.38,.14]},
      lThigh:{mass:legs[loadout.leftLeg].mass*.55,half:[.16,.38,.16]},
      rThigh:{mass:legs[loadout.rightLeg].mass*.55,half:[.16,.38,.16]},
      lShin:{mass:legs[loadout.leftLeg].mass*.45,half:[.16,.38,.16]},
      rShin:{mass:legs[loadout.rightLeg].mass*.45,half:[.16,.38,.16]}
    };
    const membership=1<<(this.robots.length+1);
    const collisionGroups=(membership<<16)|((0xffff^membership)|1);
    const bodies={} as Record<BodyKey,RAPIER.RigidBody>;
    for(const key of Object.keys(positions) as BodyKey[]) {
      const p=positions[key],part=descriptors[key];
      const body=this.world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(p.x,p.y,p.z)
          .setRotation(rotation)
          .setLinearDamping(.35)
          .setAngularDamping(.7)
          .setCanSleep(false)
          .setCcdEnabled(true)
      );
      body.userData={robotId:id,key};
      const collider=R.ColliderDesc.cuboid(...part.half)
        .setMass(part.mass)
        .setFriction(.85)
        .setCollisionGroups(collisionGroups)
        .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
      this.world.createCollider(collider,body);
      bodies[key]=body;
    }

    const addJoint=(a:BodyKey,b:BodyKey,point:RAPIER.Vector)=>{
      this.world.createImpulseJoint(
        R.JointData.spherical(localAnchor(bodies[a],point),localAnchor(bodies[b],point)),
        bodies[a],bodies[b],true
      );
    };
    addJoint("pelvis","torso",{x,y:1.90,z});
    addJoint("torso","head",{x,y:2.87,z});
    addJoint("torso","lUpper",{x:x-.435,y:2.35,z});
    addJoint("torso","rUpper",{x:x+.435,y:2.35,z});
    addJoint("lUpper","lFore",{x:x-.58,y:2.02,z});
    addJoint("rUpper","rFore",{x:x+.58,y:2.02,z});
    addJoint("pelvis","lThigh",{x:x-.25,y:1.53,z});
    addJoint("pelvis","rThigh",{x:x+.25,y:1.53,z});
    addJoint("lThigh","lShin",{x:x-.25,y:.79,z});
    addJoint("rThigh","rShin",{x:x+.25,y:.79,z});

    const state:RobotState={
      id,loadout,stats,bodies,hp:{
        head:heads[loadout.head].hp,torso:torsos[loadout.torso].hp,hips:hips[loadout.hips].hp,
        lArm:arms[loadout.leftArm].hp,rArm:arms[loadout.rightArm].hp,
        lLeg:legs[loadout.leftLeg].hp,rLeg:legs[loadout.rightLeg].hp
      },
      stability:stats.maxStability,energy:100,knocked:false,knockTimer:0,immunity:0,
      knockdowns:0,fallen:false,getUpTimer:0,grabTimer:0,
      attackCooldown:zeroAttackTimers(),attackWindows:zeroAttackTimers(),attackSpeed:zeroAttackTimers(),activeAttacks:zeroActiveAttacks(),
      heading,sinceHit:99,spawnX:x,spawnZ:z,input:neutralInput()
    };
    this.robots.push(state);
    return state;
  }

  step(dt:number) {
    if(!this.world||!Number.isFinite(dt)||dt<=0)return;
    dt=Math.min(dt,tuning.fixedStep);
    for(const robot of this.robots)this.recoverInvalidPose(robot);
    for(const robot of this.robots)this.control(robot,dt);
    this.world.timestep=dt;
    this.world.step(this.eventQueue);
    for(const robot of this.robots) {
      for(const body of Object.values(robot.bodies)) {
        body.resetForces(true);
        body.resetTorques(true);
      }
    }
    this.resolveCollisionEvents();
    for(const robot of this.robots)this.recoverInvalidPose(robot);
    this.time+=dt;
  }

  private control(r:RobotState,dt:number) {
    const values=Object.values(r.bodies);
    for(const limb of attackLimbs) {
      r.attackCooldown[limb]=Math.max(0,(Number.isFinite(r.attackCooldown[limb])?r.attackCooldown[limb]:0)-dt);
      r.attackWindows[limb]=Math.max(0,(Number.isFinite(r.attackWindows[limb])?r.attackWindows[limb]:0)-dt);
      if(r.attackWindows[limb]===0){r.activeAttacks[limb]=null;r.attackSpeed[limb]=0;}
    }
    r.immunity=Math.max(0,(Number.isFinite(r.immunity)?r.immunity:0)-dt);
    r.stability=Math.max(0,Math.min(r.stats.maxStability,Number.isFinite(r.stability)?r.stability:r.stats.maxStability));
    r.energy=Math.max(0,Math.min(100,Number.isFinite(r.energy)?r.energy:100));
    r.sinceHit=Number.isFinite(r.sinceHit)?r.sinceHit+dt:0;
    r.heading=Number.isFinite(r.heading)?r.heading:0;

    if(r.knocked) {
      r.knockTimer=Number.isFinite(r.knockTimer)?r.knockTimer-dt:0;
      for(const body of values) {
        const v=body.linvel(),w=body.angvel();
        body.setLinvel({x:v.x*.995,y:v.y*.995,z:v.z*.995},true);
        body.setAngvel({x:w.x*.995,y:w.y*.995,z:w.z*.995},true);
      }
      if(r.knockTimer<=0) {
        r.knocked=false;
        r.fallen=true;
        r.getUpTimer=4;
        r.immunity=tuning.knockdown.immunity;
        r.stability=Math.max(r.stats.maxStability*.5,r.stability);
      } else {
        return;
      }
    }

    if(r.sinceHit>tuning.stabilityRegenDelay) {
      r.stability=Math.min(r.stats.maxStability,r.stability+r.stats.regen*dt);
    }
    r.energy=Math.min(100,r.energy+r.stats.regen*dt*4);
    this.faceNearestOpponent(r,dt);

    const input=r.input;
    const moveX=Number.isFinite(input.moveX)?Math.max(-1,Math.min(1,input.moveX)):0;
    const moveZ=Number.isFinite(input.moveZ)?Math.max(-1,Math.min(1,input.moveZ)):0;
    const magnitude=Math.hypot(moveX,moveZ);
    const moveScale=magnitude>1?1/magnitude:1;
    const canMove=!r.fallen;
    const desiredSpeed=r.stats.moveSpeed*(input.sprint?1.3:1);
    const desiredX=canMove?moveX*moveScale*desiredSpeed:0;
    const desiredZ=canMove?moveZ*moveScale*desiredSpeed:0;
    const pelvis=r.bodies.pelvis,pelvisVelocity=pelvis.linvel();
    const horizontalAccelX=Math.max(-tuning.movement.maxAcceleration,Math.min(tuning.movement.maxAcceleration,(desiredX-pelvisVelocity.x)*5));
    const horizontalAccelZ=Math.max(-tuning.movement.maxAcceleration,Math.min(tuning.movement.maxAcceleration,(desiredZ-pelvisVelocity.z)*5));
    const targetHeights:Record<BodyKey,number>={
      pelvis:1.75,torso:2.35,head:3.15,lUpper:2.35,rUpper:2.35,
      lFore:1.65,rFore:1.65,lThigh:1.15,rThigh:1.15,lShin:.41,rShin:.41
    };
    for(const [key,body] of Object.entries(r.bodies) as [BodyKey,RAPIER.RigidBody][]) {
      const mass=body.mass(),velocity=body.linvel();
      const damping=input.block?2:0;
      const verticalAccel=clamp(
        (targetHeights[key]-body.translation().y)*(tuning.hipSpring.kp/100)-
        velocity.y*(tuning.hipSpring.kd/40),
        tuning.movement.maxAcceleration
      );
      body.addForce({
        x:mass*(horizontalAccelX-velocity.x*damping),
        y:mass*(9.81+verticalAccel),
        z:mass*(horizontalAccelZ-velocity.z*damping)
      },true);
    }

    if(canMove) {
      this.startAttack(r,"lArm","jab",input.leftPunch);
      this.startAttack(r,"rArm","jab",input.rightPunch);
      this.startAttack(r,"lLeg","kick",input.leftKick);
      this.startAttack(r,"rLeg","kick",input.rightKick);
      this.startAttack(r,"head","headbutt",input.headbutt?1:0);
      this.startTackle(r,input.tackle);
    }

    const stability=Math.max(.15,r.stability/r.stats.maxStability);
    const assist=.55+.45*r.stats.loadFactor*r.stats.powerRatio*(.35+.65*stability);
    const kp=tuning.uprightPD.kp*assist*(r.fallen?1.8:1);
    const kd=tuning.uprightPD.kd*(r.fallen?1.5:1);
    for(const body of values) {
      const error=orientationError(body.rotation(),r.heading),angular=body.angvel();
      body.addTorque({
        x:clamp(-angular.x*kd+error.x*kp,tuning.torqueLimit),
        y:clamp(-angular.y*kd+error.y*kp,tuning.torqueLimit),
        z:clamp(-angular.z*kd+error.z*kp,tuning.torqueLimit)
      },true);
    }

    if(r.fallen) {
      r.getUpTimer-=dt;
      const torsoError=orientationError(r.bodies.torso.rotation(),r.heading);
      if(pelvis.translation().y>1.3&&Math.hypot(torsoError.x,torsoError.y,torsoError.z)<.75) {
        r.fallen=false;
        r.getUpTimer=0;
      } else if(r.getUpTimer<=0) {
        this.placeRobotPose(r,r.spawnX,r.spawnZ);
        r.fallen=false;
        r.getUpTimer=0;
      }
    }
  }

  private faceNearestOpponent(r:RobotState,dt:number) {
    const position=r.bodies.pelvis.translation();
    let opponent:RobotState|undefined,bestDistance=Infinity;
    for(const candidate of this.robots) {
      if(candidate===r)continue;
      const p=candidate.bodies.pelvis.translation();
      const distance=Math.hypot(p.x-position.x,p.z-position.z);
      if(distance<bestDistance){bestDistance=distance;opponent=candidate;}
    }
    if(!opponent||bestDistance<1e-6)return;
    const target=opponent.bodies.pelvis.translation();
    const desired=Math.atan2(-(target.x-position.x),-(target.z-position.z));
    const delta=Math.atan2(Math.sin(desired-r.heading),Math.cos(desired-r.heading));
    r.heading+=Math.max(-r.stats.turnRate*dt,Math.min(r.stats.turnRate*dt,delta));
  }

  private startAttack(r:RobotState,limb:AttackLimb,kind:AttackKind,strength:number) {
    if(!Number.isFinite(strength)||strength<=.05||r.attackCooldown[limb]>0)return;
    const power=Math.max(.1,Math.min(1,strength));
    r.attackCooldown[limb]=tuning.hitCooldown;
    r.attackWindows[limb]=tuning.attackWindow;
    r.activeAttacks[limb]=kind;
    const forward={x:-Math.sin(r.heading),y:0,z:-Math.cos(r.heading)};
    if(limb==="head") {
      const head=r.bodies.head;
      const impulse=head.mass()*4.5*power;
      r.attackSpeed[limb]=4.5*power;
      head.applyImpulse({x:forward.x*impulse,y:0,z:forward.z*impulse},true);
      r.bodies.torso.applyImpulse({x:-forward.x*impulse,y:0,z:-forward.z*impulse},true);
      return;
    }
    if(limb==="hips")return;
    const body=limb==="lArm"?r.bodies.lUpper:limb==="rArm"?r.bodies.rUpper:limb==="lLeg"?r.bodies.lThigh:r.bodies.rThigh;
    const strikingBody=limb==="lArm"?r.bodies.lFore:limb==="rArm"?r.bodies.rFore:limb==="lLeg"?r.bodies.lShin:r.bodies.rShin;
    const strikeSpeed=(kind==="kick"?7:5.5)*power*(limb==="lArm"||limb==="rArm"?1:1);
    r.attackSpeed[limb]=strikeSpeed;
    const impulse=strikingBody.mass()*strikeSpeed;
    strikingBody.applyImpulse({x:forward.x*impulse,y:0,z:forward.z*impulse},true);
    r.bodies.torso.applyImpulse({x:-forward.x*impulse,y:0,z:-forward.z*impulse},true);
    const axis={x:Math.cos(r.heading),y:0,z:-Math.sin(r.heading)};
    const torque=(kind==="kick"?220:kind==="hook"?180:140)*power;
    body.addTorque({x:axis.x*torque,y:0,z:axis.z*torque},true);
  }

  private startTackle(r:RobotState,active:boolean) {
    if(!active||r.attackCooldown.hips>0||r.energy<18||r.fallen)return;
    r.attackCooldown.hips=tuning.tackleCooldown;
    r.attackWindows.hips=tuning.attackWindow;
    r.activeAttacks.hips="tackle";
    r.attackSpeed.hips=3.5;
    r.energy-=18;
    r.stability=Math.max(0,r.stability-8);
    const pelvis=r.bodies.pelvis;
    const impulse=pelvis.mass()*3.5;
    pelvis.applyImpulse({x:-Math.sin(r.heading)*impulse,y:0,z:-Math.cos(r.heading)*impulse},true);
  }

  private resolveCollisionEvents() {
    this.eventQueue.drainCollisionEvents((handle1,handle2,started)=>{
      if(!started)return;
      const collider1=this.world.getCollider(handle1),collider2=this.world.getCollider(handle2);
      const body1=collider1.parent(),body2=collider2.parent();
      if(!body1||!body2)return;
      this.tryPhysicalHit(body1,body2);
      this.tryPhysicalHit(body2,body1);
    });
    for(const attacker of this.robots) {
      for(const limb of attackLimbs) {
        if(attacker.attackWindows[limb]<=0)continue;
        const keys=attackingBodies(limb);
        for(const target of this.robots) {
          if(target===attacker)continue;
          for(const attackerKey of keys) {
            const attackerBody=attacker.bodies[attackerKey];
            for(const targetBody of Object.values(target.bodies)) {
              let touching=false;
              this.world.contactPair(attackerBody.collider(0),targetBody.collider(0),()=>{touching=true;});
              if(touching)this.tryPhysicalHit(attackerBody,targetBody);
              if(attacker.attackWindows[limb]<=0)break;
            }
            if(attacker.attackWindows[limb]<=0)break;
          }
        }
      }
    }
  }

  private tryPhysicalHit(attackerBody:RAPIER.RigidBody,targetBody:RAPIER.RigidBody) {
    const attackerData=attackerBody.userData as {robotId?:number;key?:BodyKey}|undefined;
    const targetData=targetBody.userData as {robotId?:number;key?:BodyKey}|undefined;
    if(!attackerData||!targetData||attackerData.robotId===targetData.robotId||!attackerData.key||!targetData.key)return;
    const attacker=this.robots.find(robot=>robot.id===attackerData.robotId);
    const target=this.robots.find(robot=>robot.id===targetData.robotId);
    if(!attacker||!target)return;
    const bodyKey=attackerData.key;
    const limb:AttackLimb|null=bodyKey==="lUpper"||bodyKey==="lFore"?"lArm"
      :bodyKey==="rUpper"||bodyKey==="rFore"?"rArm"
      :bodyKey==="lThigh"||bodyKey==="lShin"?"lLeg"
      :bodyKey==="rThigh"||bodyKey==="rShin"?"rLeg"
      :bodyKey==="head"?"head"
      :bodyKey==="pelvis"?"hips":null;
    if(!limb||attacker.attackWindows[limb]<=0)return;
    const kind=attacker.activeAttacks[limb];
    if(!kind)return;
    const va=attackerBody.linvel(),vb=targetBody.linvel();
    const closingSpeed=Math.max(attacker.attackSpeed[limb],Math.hypot(va.x-vb.x,va.y-vb.y,va.z-vb.z));
    const targetPart=bodyPart(targetData.key);
    applyPhysicalHit(attacker,target,limb,kind,closingSpeed,targetPart);
  }

  damage(r:RobotState,part:keyof RobotState["hp"],amount:number) {
    if(!Number.isFinite(amount)||amount<=0)return 0;
    const armour=partArmour(r.loadout,part);
    const applied=amount*(1-armour);
    r.hp[part]=Math.max(0,r.hp[part]-applied);
    r.sinceHit=0;
    r.stability=Math.max(0,r.stability-applied*(part==="head"||part==="torso"?1.2:.8));
    if(r.stability<=0&&r.immunity<=0&&!r.knocked) {
      r.knocked=true;
      r.fallen=true;
      r.knockTimer=tuning.knockdown.min+this.random()*(tuning.knockdown.max-tuning.knockdown.min);
      r.knockdowns++;
    }
    return applied;
  }

  rayGround(r:RobotState) {
    const p=r.bodies.pelvis.translation();
    const hit=this.world.castRay(
      new this.R.Ray({x:p.x,y:p.y+2,z:p.z},{x:0,y:-1,z:0}),8,false,
      undefined,undefined,undefined,undefined,
      collider=>{
        const owner=collider.parent()?.userData as {robotId?:number}|undefined;
        return owner?.robotId===undefined;
      }
    );
    return hit?hit:null;
  }

  resetPose() {
    for(const r of this.robots) {
      this.placeRobotPose(r,r.spawnX,r.spawnZ);
      r.stability=r.stats.maxStability;r.energy=100;r.knocked=false;r.knockTimer=0;
      r.immunity=0;r.knockdowns=0;r.fallen=false;r.getUpTimer=0;r.grabTimer=0;
      r.sinceHit=99;
      r.attackCooldown=zeroAttackTimers();r.attackWindows=zeroAttackTimers();r.attackSpeed=zeroAttackTimers();r.activeAttacks=zeroActiveAttacks();
      r.input=neutralInput();
    }
    this.time=0;
  }

  private placeRobotPose(r:RobotState,x:number,z:number) {
    if(!Number.isFinite(r.heading))r.heading=r.id===0?-Math.PI/2:Math.PI/2;
    const positions:Record<BodyKey,RAPIER.Vector>={
      pelvis:{x,y:1.75,z},torso:{x,y:2.35,z},head:{x,y:3.15,z},
      lUpper:{x:x-.58,y:2.35,z},rUpper:{x:x+.58,y:2.35,z},
      lFore:{x:x-.58,y:1.65,z},rFore:{x:x+.58,y:1.65,z},
      lThigh:{x:x-.25,y:1.15,z},rThigh:{x:x+.25,y:1.15,z},
      lShin:{x:x-.25,y:.41,z},rShin:{x:x+.25,y:.41,z}
    };
    const rotation=yawRotation(r.heading);
    for(const [key,body] of Object.entries(r.bodies) as [BodyKey,RAPIER.RigidBody][]) {
      body.resetForces(true);body.resetTorques(true);
      body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true);
      body.setTranslation(positions[key],true);body.setRotation(rotation,true);
    }
  }

  private recoverInvalidPose(r:RobotState) {
    const invalid=Object.values(r.bodies).some(body=>
      !finiteVector(body.translation())||!finiteVector(body.linvel())||!finiteVector(body.angvel())||
      !Object.values(body.rotation()).every(Number.isFinite)
    );
    if(!invalid)return;
    this.placeRobotPose(r,r.spawnX,r.spawnZ);
    r.knocked=false;r.fallen=false;r.getUpTimer=0;r.knockTimer=0;
    r.stability=Math.max(1,r.stats.maxStability*.5);
    r.energy=Math.max(0,Math.min(100,Number.isFinite(r.energy)?r.energy:100));
  }

  dispose() {
    if(this.eventQueue)this.eventQueue.free();
    if(this.world)this.world.free();
    this.robots=[];
  }
}

function clamp(value:number,limit:number) {
  return Math.max(-limit,Math.min(limit,value));
}

function bodyPart(body:BodyKey):keyof RobotState["hp"] {
  if(body==="head")return "head";
  if(body==="torso")return "torso";
  if(body==="pelvis")return "hips";
  if(body==="lUpper"||body==="lFore")return "lArm";
  if(body==="rUpper"||body==="rFore")return "rArm";
  if(body==="lThigh"||body==="lShin")return "lLeg";
  return "rLeg";
}

function attackingBodies(limb:AttackLimb):BodyKey[] {
  if(limb==="lArm")return ["lUpper","lFore"];
  if(limb==="rArm")return ["rUpper","rFore"];
  if(limb==="lLeg")return ["lThigh","lShin"];
  if(limb==="rLeg")return ["rThigh","rShin"];
  if(limb==="head")return ["head"];
  return ["pelvis"];
}

function partArmour(loadout:Loadout,part:keyof RobotState["hp"]) {
  if(part==="head")return heads[loadout.head].armour;
  if(part==="torso")return torsos[loadout.torso].armour;
  if(part==="hips")return hips[loadout.hips].armour;
  if(part==="lArm")return arms[loadout.leftArm].armour;
  if(part==="rArm")return arms[loadout.rightArm].armour;
  if(part==="lLeg")return legs[loadout.leftLeg].armour;
  return legs[loadout.rightLeg].armour;
}
