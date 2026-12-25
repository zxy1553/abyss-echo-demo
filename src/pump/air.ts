import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { Mesh, Scene } from '../graphics'
import type { DynamicTexture } from '../graphics'

// Slabs of suspended spray cross the machinery at different depths. Opaque
// objects cut into each slab, so the gaps between the shutters stay readable.
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
uniform vec3 eye;
uniform float clock;
varying vec2 st;
varying vec3 pt;
void main(){
 vec3 p=position;
 st=uv;
 if(uv.y>=2.){
   float id=floor(uv.y),k=fract(id*.314159);
   p.y=mod(p.y-clock*(.04+k*.12),5.6);
   p.x+=.16*sin(clock*.55+id);
   p.z+=.11*cos(.7*clock+id);
   vec3 side=normalize(cross(vec3(0.,1.,0.),eye-p+vec3(.001)));
   vec2 offset=vec2(uv.x,fract(uv.y)*2.)*2.-1.;
   p+=(side*offset.x+vec3(0.,offset.y,0.))*(.004+.014*k);
 }
 pt=p;
 gl_Position=worldViewProjection*vec4(p,1.);
}`
const fragmentSource = `
precision highp float;
uniform sampler2D grain;
uniform vec3 eye;
uniform float clock;
varying vec2 st;
varying vec3 pt;
void main(){
 float d=length(pt-eye);
 float fade=smoothstep(1.1,3.5,d)*(1.-smoothstep(15.,23.,d));
 if(st.y>=2.){
   vec2 disk=vec2(st.x,fract(st.y)*2.)*2.-1.;
   float light=max(0.,1.-dot(disk,disk));
   float flicker=.45+.36*sin(clock*1.2+floor(st.y)*31.);
   vec3 color=mix(vec3(.63,.89,.87),vec3(1.,.61,.28),smoothstep(2.2,4.,abs(pt.x)));
   gl_FragColor=vec4(color,light*light*fade*flicker*smoothstep(0.,.7,pt.y)*(1.-smoothstep(4.5,5.5,pt.y)));
   return;
 }
 vec2 p=pt.xy;
 float z=pt.z;
 float high=texture2D(grain,p*vec2(.14,.21)+vec2(z*.3-clock*.013,clock*.008)).b;
 float low=texture2D(grain,p*vec2(.046,.17)+vec2(z*.4+clock*.006,-clock*.019)).b;
 float haze=clamp(high*.84+low*.79-.3,.09,1.);
 float h=p.y;
 float beam=p.x-.55*h+.8+.14*z;
 float lobe=exp(-beam*beam*.39);
 float shafts=.62+.18*sin(beam*8.+.25*z)+.17*sin(beam*16.+.52*z)+.08*sin(beam*49.+z);
 float rays=lobe*shafts*(.3+.7*smoothstep(.2,3.,h))*(.54+.62*haze);
 float drift=(1.-smoothstep(-.29,.42+low*.8,h))*haze;
 float edge=1.-smoothstep(2.15,4.5,abs(p.x));
 float hood=1.-smoothstep(4.7,6.6,h);
 float density=(.205*rays+.061*haze+.22*drift)*edge*hood;
 float warm=exp(-2.2*pow(abs(p.x+4.44),2.)-.98*pow(abs(h-3.2),2.));
 gl_FragColor=vec4(mix(vec3(.37,.71,.72),vec3(.98,.41,.1),warm),fade*(density+.085*warm*haze));
}`
export function spray(s: Scene, grain: DynamicTexture) {
  const mesh = new Mesh('intake spray', s)
  mesh.metadata = 'skip'
  mesh.isPickable = false
  mesh.alwaysSelectAsActiveMesh = true
  const material = new ShaderMaterial(
    'backlit spray',
    s,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'uv'],
      uniforms: ['worldViewProjection', 'eye', 'clock'],
      samplers: ['grain'],
      needAlphaBlending: true
    }
  )
  material.backFaceCulling = false
  material.disableDepthWrite = true
  material.setTexture('grain', grain)
  mesh.material = material
  mesh.alphaIndex = -5
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = []
  function sheet(x: number, y: number, z: number, w: number, h: number, id: number) {
    const start = positions.length / 3
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ]) {
      positions.push(x + (u - 0.5) * w, y + v * h, z)
      uvs.push(u, id + v * 0.5)
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  for (const z of [7.7, 4.5, 2.15, 0.42]) sheet(0, -0.08, z, 12, 6.92, 0)
  for (let i = 0; i < 460; i++)
    sheet(5.3 * Math.sin(i * 52.134), 5.6 * ((i * 0.718) % 1), 1 + Math.cos(i * 7.8) * 6, 0, 0, i + 2)
  const data = new VertexData()
  Object.assign(data, { positions, uvs, indices })
  data.applyToMesh(mesh)
  return (time: number, show: boolean) => {
    mesh.setEnabled(show)
    material.setFloat('clock', time).setVector3('eye', s.activeCamera!.position)
  }
}
