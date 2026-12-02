import * as THREE from "three";
import type { SimWorld, RobotState, BodyKey } from "../sim/world";

export class GameRenderer {
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(50,1,.1,100);
  renderer:THREE.WebGLRenderer; meshes=new Map<number,THREE.Object3D>();
  constructor(public world:SimWorld,canvas:HTMLCanvasElement){
    this.scene.background=new THREE.Color(0x090b0d);this.scene.fog=new THREE.Fog(0x090b0d,18,38);
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance"});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));
    this.renderer.shadowMap.enabled=true;    this.renderer.shadowMap.type=THREE.PCFShadowMap;
    const hemi=new THREE.HemisphereLight(0xaab8c8,0x17120d,1.2);this.scene.add(hemi);
    const light=new THREE.DirectionalLight(0xffd2a1,3);light.position.set(8,14,8);light.castShadow=true;
    light.shadow.mapSize.set(1024,1024);light.shadow.camera.left=-14;light.shadow.camera.right=14;light.shadow.camera.top=14;light.shadow.camera.bottom=-14;this.scene.add(light);
    this.addArena();
  }
  addArena(){
    const floor=new THREE.Mesh(new THREE.CylinderGeometry(11.2,11.2,.12,8),new THREE.MeshStandardMaterial({color:0x25272a,roughness:.7,metalness:.5,flatShading:true}));
    floor.position.y=-.06;floor.receiveShadow=true;this.scene.add(floor);
    const cageMat=new THREE.MeshStandardMaterial({color:0x4a5055,roughness:.45,metalness:.8,flatShading:true});
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,r=11.2,x=Math.cos(a)*r,z=Math.sin(a)*r;
      const post=new THREE.Mesh(new THREE.BoxGeometry(.22,4.4,.22),cageMat);post.position.set(x,2,z);post.castShadow=true;this.scene.add(post);
    }
    for(let i=0;i<18;i++){
      const crowd=new THREE.Mesh(new THREE.BoxGeometry(.5,1.4,.35),new THREE.MeshBasicMaterial({color:i%3?0x15171a:0x202226}));
      const a=i/18*Math.PI*2,r=14;crowd.position.set(Math.cos(a)*r,.7,Math.sin(a)*r);crowd.lookAt(0,.7,0);this.scene.add(crowd);
    }
  }
  sync(){
    for(const r of this.world.robots){
      const color=r.id===0?0xd8a33d:0x6e98a8;
      for(const [key,b] of Object.entries(r.bodies) as [BodyKey,typeof r.bodies[BodyKey]][]){
        let mesh=this.meshes.get(Number(`${r.id}${Object.keys(r.bodies).indexOf(key)+1}`));
        if(!mesh){
          let geo:THREE.BufferGeometry;
          if(key==="head")geo=new THREE.SphereGeometry(.32,8,6);
          else if(key==="torso")geo=new THREE.BoxGeometry(.84,1.04,.60);
          else if(key==="pelvis")geo=new THREE.BoxGeometry(.76,.44,.56);
          else geo=new THREE.CapsuleGeometry(.14,key.includes("Upper")||key.includes("Thigh")||key.includes("Shin")?.48:.56,4,6);
          mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,roughness:.42,metalness:.72,flatShading:true}));
          (mesh as THREE.Mesh).castShadow=true;(mesh as THREE.Mesh).receiveShadow=true;
          this.scene.add(mesh);this.meshes.set(Number(`${r.id}${Object.keys(r.bodies).indexOf(key)+1}`),mesh);
        }
        const p=b.translation();mesh.position.set(p.x,p.y,p.z);const q=b.rotation();mesh.quaternion.set(q.x,q.y,q.z,q.w);
      }
    }
  }
  resize(){
    const w=innerWidth,h=innerHeight;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h,false);
  }
  updateCamera(){
    if(!this.world.robots.length)return;
    const a=this.world.robots[0].bodies.pelvis.translation(),b=this.world.robots[1].bodies.pelvis.translation();
    const mid=new THREE.Vector3((a.x+b.x)*.5,a.y+b.y*.1,(a.z+b.z)*.5);
    const target=new THREE.Vector3(mid.x,mid.y+1,mid.z);
    const dist=Math.max(7,Math.hypot(a.x-b.x,a.z-b.z)*.55+5);
    const desired=new THREE.Vector3(target.x,target.y+4.2,target.z+dist);
    this.camera.position.lerp(desired,.07);this.camera.lookAt(target);
  }
  render(){this.sync();this.updateCamera();this.renderer.render(this.scene,this.camera);}
}
