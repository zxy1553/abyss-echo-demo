import { rig } from './worker-rig'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh, Scene, Node, V } from '../graphics'
import { unpack } from './asset'

// Joint order follows the skin palette in worker-rigged.glb. Blend neighboring
// transforms through the cloth, leaving the lamp rigidly attached to the helmet.
const restoration = `uniform float repair;
uniform vec4 cleared;
float restored(vec3 q){
 float top=mix(cleared.x,cleared.y,smoothstep(-.15,.15,q.x));
 float lower=mix(cleared.w,cleared.z,smoothstep(.16,.43,q.x)*smoothstep(.65,1.02,q.y));
 return mix(lower,top,smoothstep(1.03,1.46,q.y-.34*max(q.x,0.)));
}`
const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec2 uv;
uniform mat4 world,worldViewProjection;
varying vec3 pt,norm,rest;
${restoration}
varying vec2 st;
#ifndef DEVICE
attribute float skyAccess;
varying float sky;
uniform vec4 realBones[${rig.length}], dualBones[${rig.length}];
vec3 rotateBone(vec4 q, vec3 p){
 return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);
}
attribute vec4 matricesIndices,matricesWeights;
#endif
void main(){
 vec3 p=position,n=normal;
 rest=p;
 #ifndef DEVICE
 sky=skyAccess;
 float y=p.y;
 // Dual quaternion skinning preserves sleeve volume on flexion. All
 // influences must use the same quaternion hemisphere before blending.
 ivec4 ids=ivec4(matricesIndices);
 vec4 ref=realBones[ids.x],q=vec4(0.),d=vec4(0.);
 for(int j=0;j<4;j++){
   vec4 r=realBones[ids[j]];
   float weight=matricesWeights[j]*(dot(ref,r)<0.?-1.:1.);
   q+=r*weight;
   d+=dualBones[ids[j]]*weight;
 }
 float inv=inversesqrt(max(dot(q,q),1e-8));
 q*=inv; d*=inv;
 p=rotateBone(q,p)+2.*(q.w*d.xyz-d.w*q.xyz+cross(q.xyz,d.xyz));
 n=rotateBone(q,n);
 // Part of the right arm and thigh has fused to the lining. Preserve the
 // skeleton underneath so the original glove reappears on the same limb.
 float graft=smoothstep(.07,.37,rest.x)*(1.-smoothstep(1.48,1.77,y));
 float pull=graft*(1.-smoothstep(.2,.91,restored(rest)))*(1.-step(.9999,repair));
 p+=pull*(vec3(.112,.097,.21)+normalize(n)*(.034+.017*sin(y*51.+rest.z*18.)));
 #endif
 st=uv;pt=(world*vec4(p,1.)).xyz;norm=normalize(mat3(world)*n);
 gl_Position=worldViewProjection*vec4(p,1.);
}`
const fragmentSource = `
precision highp float;
uniform float gear,energy,danger,studio,absorption;
uniform vec3 eye;
uniform sampler2D albedoMap,normalMap,packedMap;
varying vec3 pt,norm,rest;
${restoration}
varying vec2 st;
#ifndef DEVICE
varying float sky;
float grain(vec3 p){
 p=fract(p*.1031);
 p+=dot(p,p.zyx+31.32);
 return fract((p.x+p.y)*p.z);
}
float mottled(vec3 p){
 vec3 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec3 j=vec3(1.,0.,0.);
 return mix(mix(mix(grain(i),grain(i+j.xyy),f.x),mix(grain(i+j.yxy),grain(i+j.xxy),f.x),f.y),
            mix(mix(grain(i+j.yyx),grain(i+j.xyx),f.x),mix(grain(i+j.yxx),grain(i+j.xxx),f.x),f.y),f.z);
}
#endif
void main(){
 vec3 c=texture2D(albedoMap,st).rgb;
 vec3 a=texture2D(normalMap,st).xyz*2.-1.;
 vec2 mr=texture2D(packedMap,st).bg;
 vec3 n=normalize(norm);
 vec3 t=cross(dFdy(pt),n),b=cross(n,dFdx(pt));
 vec2 s=dFdx(st),v2=dFdy(st);
 vec3 T=t*s.x+b*v2.x,B=t*s.y+b*v2.y;
 float inv=inversesqrt(max(1.e-12,max(dot(T,T),dot(B,B))));
 #ifndef DEVICE
 // The loader reflects Z when converting the suit to the scene's handedness.
 inv*=sign(dot(cross(dFdx(pt),dFdy(pt)),n));
 #endif
 n=normalize(n*max(.28,a.z)+.8*inv*(T*a.x+B*a.y));
 vec3 v=normalize(eye-pt);
 vec3 key=normalize(vec3(-.54,.84,-.42));
 vec3 ref=reflect(-v,n);
 float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
 vec3 l=vec3(.42,.48,.51)+vec3(.8,.83,.83)*max(.0,dot(n,key));
 l+=vec3(.95,.41,.14)*max(0.,dot(n,vec3(-.78,.26,.52)));
 l+=vec3(.17,.58,.61)*max(0.,dot(n,vec3(.65,.48,.69)));
 float gleam=pow(max(0.,dot(n,normalize(key+v))),mix(122.,16.,mr.y));
 float strips=pow(max(0.,1.-abs(ref.y-.42)),18.)+.7*pow(max(0.,1.-abs(ref.x+.62)),22.);
 vec3 outCol=c*l+(gleam*.61+.46*strips*(1.-mr.y)+.33*rim)*vec3(.74,.9,.96)*(.54+.6*mr.x);
 if(gear>.5){
   outCol=outCol*.93/(1.+.22*max(outCol-vec3(.58),vec3(0.)));
   vec3 reflectedLight=vec3(.041,.119,.149)*max(0.,n.y)+vec3(.32,.14,.038)*max(0.,-n.x);
   vec3 shaded=c*(vec3(.092,.134,.151)+reflectedLight+.22*max(0.,dot(n,key)));
   shaded+=vec3(.38,.63,.67)*(.24*gleam+.42*strips*(1.-mr.y)+.15*rim);
   outCol=mix(shaded,outCol,studio);
   float glass=smoothstep(.14,.45,min(c.b,c.g)-c.r);
   outCol=mix(outCol,mix(vec3(.08,.94,.92),vec3(1.,.25,.06),danger)*(.44+.37*studio+energy*.72),glass);
 }else{
   #ifndef DEVICE
   // Bind-space dirt stays on the garment when the wearer gets back up.
   float stain=.66*mottled(rest*12.)+.34*mottled(rest*47.);
   float thread=grain(floor(rest*410.))-.5;
   float helmet=smoothstep(1.84,1.94,rest.y);
   float safety=smoothstep(.11,.36,c.r-c.b);
   float canvas=safety*(1.-helmet);
   float hardware=clamp(mr.x+.7*helmet+.26*(1.-safety),0.,1.);
   float rubber=1.-smoothstep(.11,.32,c.r);
   float open=smoothstep(.06,.99,sky);
   float salt=smoothstep(.62,.83,stain+.12*thread);
   float soaked=1.-smoothstep(.055,.32,pt.y+.19*(stain-.5));
   float wet=max(soaked,.65*(1.-smoothstep(.24,.62,stain))+.14*hardware);
   float luma=dot(c,vec3(.27,.58,.15));
   vec3 dye=mix(c,vec3(luma),.16*safety+.06);
   dye*=mix(vec3(1.),vec3(.85,.81,.89),canvas);
   dye*=.88+.22*stain+(.065+.066*canvas)*thread;
   dye=mix(dye,vec3(.44,.41,.334),.17*salt);
   dye*=1.-wet*(.21+.17*canvas);
   // Cool top light from the shaft, amber bounce from the pump and
   // a low glancing reflection from the flooded floor.
   vec3 overhead=normalize(vec3(.28,.82,.56));
   vec3 side=normalize(vec3(-.86,.32,-.31));
   vec3 window=normalize(vec3(.82,.46,-.24));
   float top=max(0.,dot(n,overhead));
   float bounce=max(0.,dot(n,side));
   float fill=max(0.,dot(n,window));
   vec3 irradiance=vec3(.16,.212,.233)+vec3(.47,.675,.72)*top+
                    vec3(.78,.36,.145)*bounce+vec3(.33,.38,.4)*fill;
   vec3 lit=dye*irradiance*(.455+.565*open);
   // Cloth has a broad soft nap, metal and water retain small bright highlights.
   float spec=pow(max(dot(n,normalize(overhead+v)),0.),mix(16.,102.,hardware));
   float edgeKey=pow(max(0.,dot(n,normalize(vec3(.69,.3,.71)))),3.);
   float glint=pow(max(0.,dot(n,normalize(window+v))),64.);
   vec3 sheen=vec3(.41,.69,.75)*(spec*(.08+.19*hardware+.10*wet)+
     (.08+.3*wet+.21*hardware)*rim*(.24+edgeKey)+(.028+.115*hardware+.11*wet)*strips);
   sheen+=vec3(.69,.82,.82)*glint*(.02+.25*hardware+.14*wet);
   sheen+=vec3(.92,.53,.21)*pow(max(0.,dot(n,normalize(side+v))),34.)*(.045+.16*hardware);
   lit+=sheen*(.19+.81*open)*(.85+.20*thread);
   lit+=vec3(.055,.105,.12)*rubber*max(0.,-n.y)*open;
   lit*=.57+.43*smoothstep(.0,.29,pt.y);
   lit*=1.-.28*smoothstep(.32,.86,absorption);
   // Fixed in the suit's bind space, including the advancing edge of the cure.
   if(repair<1.){
     vec3 q=rest;
     float wave=sin(q.y*23.+q.x*9.+sin(q.z*35.))+.43*sin(q.x*62.+q.y*48.);
     float tissue=q.x+.057*wave+.084*cos(5.*q.y)+.094*(1.1-q.y)
                    -.92*smoothstep(1.54,1.87,q.y)+.023*a.x;
     float shoulderGrowth=1.-smoothstep(.11,.29,length(q.xy-vec2(-.26,1.42)));
     tissue+=.66*shoulderGrowth;
     float healed=restored(q);
     float edge=tissue+.025-1.55*healed + absorption*(.64+.47*smoothstep(1.48,1.95,q.y));
     float ridges=sin(65.*q.y+41.*q.x+3.*wave+2.*a.y+q.z*59.);
     float veins=pow(max(0.,ridges),5.);
     vec3 shell=mix(vec3(.034,.024,.053),vec3(.14,.048,.033),.48+.42*wave);
     shell+=vec3(.10,.18,.21)*(.22+.63*rim+.62*gleam)*(.77+.38*ridges);
     shell+=veins*vec3(.34,.069,.027)*(.53+.4*abs(wave));
     lit=mix(lit,vec3(.60,.70,.77)*dot(lit,vec3(.30,.59,.11)),smoothstep(.66,1.,absorption));
     lit=mix(lit,shell,smoothstep(-.032,.023,edge));
     lit+=vec3(.054,.47,.42)*exp(-abs(edge)*21.)*smoothstep(0.,.09,healed);
     lit+=vec3(.012,.062,.056)*sin(3.14159*healed);
   }
   outCol=mix(mix(lit,vec3(.026,.071,.094),.8*smoothstep(5.,25.,distance(pt,eye))),lit*1.21+.066*dye,studio);
   #endif
   float doorway=smoothstep(.05,.64,abs(pt.x)-7.5)*smoothstep(12.13,12.94,abs(pt.z)-(pt.z<0.?.61:0.));
   outCol=mix(outCol,vec3(.008,.024,.031),doorway*(1.-studio));
 }
 gl_FragColor=vec4(outCol,1.);
}`
const resources = new WeakMap<Scene, Map<string, Texture[]>>()
export function equipment(parent: Node, model: ReturnType<typeof unpack>, name: string, gear = false) {
  const scene = parent.getScene()
  let cache = resources.get(scene)
  if (!cache) {
    cache = new Map()
    resources.set(scene, cache)
  }
  if (!cache.has(name))
    cache.set(
      name,
      model.images.map((img, i) =>
        Texture.LoadFromDataString(
          name + i + '.jpg',
          img,
          scene,
          true,
          false,
          false,
          Texture.TRILINEAR_SAMPLINGMODE,
          undefined,
          undefined,
          undefined,
          undefined,
          '.jpg'
        )
      )
    )
  const [albedo, mr, norm] = cache.get(name)!
  const mesh = new Mesh(name, scene)
  model.pieces[0].v.applyToMesh(mesh)
  if (!gear) {
    const visibility = model.pieces[0].visibility
    if (!visibility || visibility.length !== mesh.getTotalVertices()) throw Error('Missing suit visibility')
    mesh.setVerticesData('skyAccess', visibility, false, 1)
  }
  mesh.parent = parent
  mesh.isPickable = false
  mesh.alwaysSelectAsActiveMesh = true
  const mat = new ShaderMaterial(
    name,
    scene,
    { vertexSource, fragmentSource },
    {
      defines: gear ? ['#define DEVICE'] : [],
      attributes: [
        'position',
        'normal',
        'uv',
        ...(gear ? [] : ['matricesIndices', 'matricesWeights', 'skyAccess'])
      ],
      uniforms: [
        'world',
        'worldViewProjection',
        'gear',
        'eye',
        'realBones',
        'dualBones',
        'energy',
        'danger',
        'studio',
        'absorption',
        'cleared',
        'repair'
      ],
      samplers: ['albedoMap', 'packedMap', 'normalMap']
    }
  )
  mat
    .setFloat('gear', +gear)
    .setArray4('cleared', [1, 1, 1, 1])
    .setFloat('repair', 1)
    .setFloat('absorption', 0)
    .setTexture('albedoMap', albedo)
    .setTexture('normalMap', norm)
    .setTexture('packedMap', mr)
  mat.setVector3('eye', V.Zero())
  mesh.material = mat
  return { mesh, mat }
}
