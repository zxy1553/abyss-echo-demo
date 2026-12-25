import * as T from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import {RoomEnvironment} from "three/examples/jsm/environments/RoomEnvironment.js";
const el=s=>document.querySelector(s);
const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
el('main').appendChild(renderer.domElement);
const scene=new T.Scene(), camera=new T.PerspectiveCamera(32,1,.01,100);
const controls=new OrbitControls(camera,renderer.domElement);
controls.enableDamping=true;controls.enablePan=false;controls.minDistance=1.1;controls.maxDistance=10;
scene.environment=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;
scene.environmentIntensity=.67;
for (const [x,y,z,intensity,c] of [[-3,5,4,1.65,0xffecd1],[2,3,-4,2.25,0xbbdeff]]){
 const l=new T.DirectionalLight(c,intensity);l.position.set(x,y,z);scene.add(l);
}
const clay=new T.MeshStandardMaterial({color:0xc6bda9,roughness:.76,side:T.DoubleSide});
const loader=new GLTFLoader(),cache={};
let active,meshes=[],serial=0;
function resize(){
 const {clientWidth:w,clientHeight:h}=el('main');camera.aspect=w/h;camera.updateProjectionMatrix();
 renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(w,h);
}
function view(a){camera.position.set(Math.sin(a)*4.72,.14,Math.cos(a)*4.72).multiplyScalar(Math.max(1,.85/camera.aspect));controls.target.set(0,0,0);controls.update()}
function refresh(){
 if(active && active.userData.base)active.scale.setScalar(active.userData.base);

 for(const m of meshes){
  m.material=el('#clay').checked?clay:m.userData.raw;
  m.position.copy(m.userData.start).addScaledVector(m.userData.dir,Number(el('#exp').value)*.005/active.scale.x);
 }
 if(active){
   const factor=1/(1+Number(el('#exp').value)*.005);
   active.position.copy(active.userData.origin).multiplyScalar(factor);
   active.scale.setScalar(active.userData.base*factor);
 }
}
async function show(i){
 const job=++serial;
 const [name,data]=assets[i];
 el('small').textContent='正在读取网格…';
 if(!cache[i]){
  const raw=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
  const obj=(await loader.parseAsync(raw.buffer,'')).scene;
  const box=new T.Box3().setFromObject(obj),ctr=box.getCenter(new T.Vector3());
  const list=[];let triangles=0;
  obj.traverse(m=>{
   if(!m.isMesh)return;
   const dir=new T.Box3().setFromObject(m).getCenter(new T.Vector3()).sub(ctr).normalize();
   m.userData={raw:m.material,start:m.position.clone(),dir};list.push(m);
   triangles+=(m.geometry.index??m.geometry.attributes.position).count/3;
   if(!m.geometry.attributes.normal){m.geometry.computeVertexNormals();m.material.flatShading=false;}
   m.material.side=T.DoubleSide;
   if(m.material.vertexColors)m.material.color.setScalar(0.65);
  });
  obj.scale.setScalar(2/box.getSize(new T.Vector3()).y);obj.position.copy(ctr).multiplyScalar(-obj.scale.x);
  obj.userData.base=obj.scale.x;obj.userData.origin=obj.position.clone();
  cache[i]={obj,list,triangles};
 }
 if(job!==serial)return;
 if(active)scene.remove(active);
 const c=cache[i];active=c.obj;meshes=c.list;scene.add(active);
 dirty=true;el('small').textContent=c.triangles.toLocaleString()+' 三角面  ·  '+meshes.length+' 个网格';
 el('#split').hidden=meshes.length<2;el('#exp').value=0;
 for(const b of el('nav').children)b.classList.toggle('on',b.textContent===name);
 refresh();
}
window.addEventListener('resize',resize);resize();view(.23);
for(const [i,[name]] of assets.entries()){
 const b=document.createElement('button');b.textContent=name;b.onclick=()=>show(i);el('nav').appendChild(b);
}
document.querySelectorAll('[data-angle]').forEach(b=>b.onclick=()=>view(Number(b.dataset.angle)*Math.PI/180));
let dirty=true;
el('#clay').onchange=refresh;el('#exp').oninput=refresh;show(0).catch(e=>el('small').textContent=e.message);
controls.addEventListener('change',()=>dirty=true);
window.addEventListener('resize',()=>dirty=true);
document.addEventListener('input',()=>dirty=true);
renderer.setAnimationLoop(()=>{controls.update();if(dirty){renderer.render(scene,camera);dirty=false}});
el('#sheet').onclick=()=>{
 if(!active)return;
 const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=820;
 const ctx=canvas.getContext('2d'),cam=new T.OrthographicCamera(-.96,.96,1.23,-1.23,.1,16);
 const saveSize=renderer.getSize(new T.Vector2()),ratio=renderer.getPixelRatio();
 renderer.setPixelRatio(2);renderer.setSize(640,820,false);
 const bg=ctx.createLinearGradient(0,0,0,820);bg.addColorStop(0,'#1d2a35');bg.addColorStop(1,'#0d1319');
 ctx.fillStyle=bg;ctx.fillRect(0,0,1920,820);
 for(const [i,a] of [0,Math.PI/2,Math.PI].entries()){
   cam.position.set(Math.sin(a)*5,0,Math.cos(a)*5);cam.lookAt(0,0,0);
   renderer.render(scene,cam);
   ctx.drawImage(renderer.domElement,i*640,0,640,820);
   ctx.fillStyle='#ddbd84';ctx.font='bold 22px Microsoft YaHei';ctx.textAlign='center';
   ctx.fillText(['正面   /   0°','侧面   /   90°','背面   /   180°'][i],i*640+320,785);
 }
 renderer.setPixelRatio(ratio);renderer.setSize(saveSize.x,saveSize.y);dirty=true;
 const a=document.createElement('a');a.download='shell-views.png';a.href=canvas.toDataURL('image/png');a.click();
};

