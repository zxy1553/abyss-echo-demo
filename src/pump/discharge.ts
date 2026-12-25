import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { Engine, Scene, V, Node } from '../graphics'
import { muzzle } from './sidearm'

// The firing point stays in the overlay camera's space while the barrel kicks back.
const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec2 xy;
void main(){
 xy=position.xy/ .147;
 gl_Position=worldViewProjection*vec4(position,1.);
}`
const fragmentSource = `
precision highp float;
varying vec2 xy;
uniform float age,seed;
float hash(vec2 p){
 vec3 v=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 v+=dot(v,v.yxz+33.33+seed);
 return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
 vec2 f=fract(p),i=floor(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float eddies(vec2 p){
 return .55*noise(p)+.29*noise(p*2.27+16.)+.16*noise(p*5.14);
}
void main(){
 float t=clamp(age*12.,0.,1.);
 vec2 p=xy;
 vec2 jet=vec2(dot(p,vec2(-.82,.572)),dot(p,vec2(.572,.82)));
 float f=eddies(jet*8.-vec2(t*2.,0.));
 float a=atan(jet.y,jet.x)+seed;
 float r=length(jet);
 float crown=pow(max(0.,cos(5.*a+2.*f)),5.)+.46*pow(max(0.,cos(9.*a)),7.);
 float d=r/(.24+.31*crown+.27*f);
 float flame=min(d,length((jet-vec2(.26+.18*t,0.))*vec2(1.61,4.7)));
 float heat=clamp(1.-flame+.83*(f-.44)-t*.59,0.,1.);
 vec3 fire=vec3(1.,.224,.026)*smoothstep(.01,.26,heat)+vec3(1.,.91,.32)*smoothstep(.2,.57,heat)+vec3(.5,.75,1.)*smoothstep(.44,.82,heat);
 fire+=vec3(1.,.32,.035)*exp(-r*3.9)*1.23;
 fire*=1.-smoothstep(.09,.98,t);
 float smokeTime=age*2.;
 vec2 q=p+vec2(.18+.19*smokeTime,-.14-.56*smokeTime);
 float n=eddies(q*5.-vec2(0.,smokeTime*1.5));
 float haze=eddies(q*7.+vec2(2.9*n,-n));
 float smoke=smoothstep(.19,.68,haze)*exp(-dot(q,q)*mix(10.,3.,smokeTime))*(1.-smoothstep(.08,1.,smokeTime));
 vec3 vapor=mix(vec3(.77,.4,.22),vec3(.38,.46,.52),t)*smoke*.62;
 gl_FragColor=vec4((fire+vapor)*(1.-smoothstep(.79,.99,r)),1.);
}`
export function discharge(scene: Scene, root: Node) {
  const material = new ShaderMaterial(
    'powder',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position'],
      uniforms: ['worldViewProjection', 'age', 'seed'],
      needAlphaBlending: true
    }
  )
  material.backFaceCulling = false
  material.disableDepthWrite = true
  material.alphaMode = Engine.ALPHA_ADD
  const flare = CreatePlane('ignition', { size: 0.294 }, scene)
  flare.material = material
  flare.isPickable = false
  material.isReady(flare)
  flare.setEnabled(false)
  return (age: number, shot: number, aim: number) => {
    flare.setEnabled(age < 0.5)
    if (age >= 0.5) return
    if (age === 0) {
      flare.position.copyFrom(V.TransformCoordinates(muzzle, root.computeWorldMatrix(true)))
      flare.position.z -= 0.013
      flare.scaling.setAll(0.89 - 0.23 * aim)
      material.setFloat('seed', shot % 73)
    }
    material.setFloat('age', age)
  }
}
