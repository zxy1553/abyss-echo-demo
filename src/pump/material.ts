import { spray } from './air'
import { Vector2 } from '@babylonjs/core/Maths/math.vector'
import { lampPositions, wheelPhase } from './layout'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import enamelMap from '../../art/station/works.png'
import steelMap from '../../art/station/steel.png'
import tileMap from '../../art/station/tile.png'
import hallMap from '../../art/station/hall.png'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture'
import { Plane } from '@babylonjs/core/Maths/math.plane'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { Scene, Mat, DynamicTexture, V, Node, hex, Mesh } from '../graphics'

const vertexSource = `
precision highp float;
attribute vec3 position, normal;
uniform mat4 world,worldViewProjection;
varying vec3 point,face,model;
varying vec4 clip;
void main(){
 model=position;
 point=(world*vec4(position,1.)).xyz;
 face=normalize(mat3(world)*normal);
 clip=worldViewProjection*vec4(position,1.);
 gl_Position=clip;
}`
const lamps = lampPositions.map(({ x, y, z }) => 'vec3(' + [x, y, z].join(',') + ')')
const shared = `
precision highp float;
varying vec3 point,face,model;
varying vec4 clip;
uniform sampler2D grain;
uniform vec3 eye;
uniform float clock;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.54);}
float lightAt(vec3 p,vec3 l,float power){
 vec3 d=p-l;
 return power/(power+dot(d,d));
}`
// A small filament is seen through fluted, salt-stained glass.
// Derivatives fade the ridges at a distance, keeping the light stable in motion.
const glassSource =
  shared +
  `
void main(){
 vec3 p=model, v=normalize(eye-point),n=normalize(face);
 if(dot(n,v)<0.)n=-n;
 float a=atan(p.z,p.x);
 vec2 uv=vec2(a/6.2831853,p.y);
 vec3 grit=texture2D(grain,uv*vec2(2.,3.)).rgb;
 float dirt=texture2D(grain,uv*vec2(3.,.83)).b;
 float phase=a*44.+.36*grit.g;
 float amount=1.-smoothstep(.65,3.2,fwidth(phase));
 float rib=cos(phase)*amount;
 float groove=pow(.5-.5*rib,5.);
 vec3 normal=normalize(n+.22*sin(phase)*amount*normalize(vec3(-p.z,.001,p.x))+.1*(grit-.5));
 float edge=1.-max(0.,dot(n,v));
 // A finite glowing column behind the lens, projected along the viewing ray.
 vec3 ray=p-v*dot(p,v);
 float radius=length(vec3(ray.x,ray.y*.64,ray.z))+.009*rib+.014*(grit.g-.5);
 float hot=exp(-radius*radius*180.);
 float glow=exp(-radius*radius*38.);
 float soot=smoothstep(.071,.173,p.y+.055*(dirt-.5));
 float salt=smoothstep(.56,.76,grit.r*.44+.56*dirt);
 vec3 c=vec3(.34,.109,.028)+glow*vec3(1.09,.64,.21)+hot*vec3(.78,.54,.77);
 c*=1.-.54*soot-.55*salt;
 c*=1.-.53*groove-.46*edge+.25*(grit.r-.5)+.14*rib;
 vec3 r=reflect(-v,normal);
 float spec=pow(max(0.,1.-abs(r.y-.39)),16.)+pow(max(0.,1.-abs(r.x+.67)),25.);
 c+=vec3(1.,.76,.44)*(.22*spec+.25*pow(edge,3.)+.22*max(0.,rib)*glow);
 c+=vec3(.59,.84,.91)*.43*pow(max(0.,dot(r,normalize(vec3(.3,.4,.7)))),15.);
 gl_FragColor=vec4(c,1.);
}`
const fragmentSource =
  shared +
  `
uniform vec3 albedo;
uniform float gloss,tiling,gear,lum,studio,detail,ignition,ward;
uniform vec3 look;
uniform vec2 wheelAngles;
uniform mat4 world;
uniform sampler2D finish,service,vista;
vec3 triplanar(vec3 pos,vec3 axis){
 vec3 w=pow(abs(axis),vec3(6.));
 w/=max(dot(w,vec3(1.)),.001);
 return texture2D(finish,pos.zy).rgb*w.x+texture2D(finish,pos.xz).rgb*w.y+texture2D(finish,pos.xy).rgb*w.z;
}
void main(){
 vec3 p=point,n=normalize(face),v=normalize(eye-point);
 vec3 q=model*(gear>.5?.21:1.);
 vec2 st=vec2(q.x+.77*q.z,q.y+.16*q.x-.22*q.z);
 vec3 noise=texture2D(grain,st*.51).rgb;
 float patina=texture2D(grain,st*vec2(.13,.052)).g;
 vec3 base=albedo;
 float fleck=smoothstep(.585,.78,noise.b*.45+noise.r*.55);
 float stain=texture2D(grain,st*vec2(.3,.06)).b;
 base=mix(base,vec3(.37,.178,.085),(gear>.5?.14:.58)*smoothstep(.6,.82,stain*.7+noise.g*.3));
 if(tiling>1.5){
   vec2 tex=vec2(.47+p.x/31.,.09+p.y/13.);
   tex.x=.998-abs(mod(tex.x,1.996)-.998);
   vec3 farHall=texture2D(vista,clamp(tex,.002,.998)).rgb;
   float mist=texture2D(grain,tex*vec2(2.3,1.)+clock*vec2(.004,.002)).g;
   farHall=mix(farHall*(.85+.21*mist),vec3(.018,.042,.046),smoothstep(.956,1.012,tex.y));
   farHall+=vec3(.018,.069,.076)*(1.-smoothstep(0.,4.,p.y))*(.24+mist);
   gl_FragColor=vec4(farHall,1.);
   return;
 }
 vec3 pat=triplanar(gear>.5?model*.58:(detail==1.?model*.49:p*.272),detail==1.?n*mat3(world):n);
 float rough=.6;
 if(gear>.5){
  base*=clamp((pat-.44)*3.+.99,.26,1.64);
 }else{
  vec2 wallUV=vec2(abs(n.x)>.5?p.z:p.x,p.y)*.178;
  vec3 wall=texture2D(service,vec2(wallUV.x+.4,clamp(wallUV.y,.002,.995))).rgb;
  if(p.y>5.55)wall=texture2D(service,vec2(.4+wallUV.x,.65-.28*fract(wallUV.y))).rgb*.69;
  float deposit=smoothstep(.053,.178,pat.r-pat.g);
  float scrape=smoothstep(.355,.585,pat.r+.08*noise.g);
  vec3 exposed=vec3(.499,.235,.102)*(.32+1.9*pat.r);
  vec3 flakes=mix(base*(.23+2.52*pat.g),exposed,deposit);
  flakes=mix(flakes,vec3(.51,.49,.44),scrape*.58);
  float green=1.-smoothstep(.09,.27,albedo.r-albedo.g);
  flakes=mix(flakes,pat*vec3(.91,1.,.97),green*.48);
  float height;
  if(tiling>.5){
    base=wall;
    height=dot(base,vec3(.27,.57,.16))*.66;
    rough=.87-.31*height;
  }else{
    base=flakes;
    height=pat.g+.31*pat.b-.13*deposit;
    rough=clamp(.73-.28*gloss+.34*deposit-.31*scrape,.18,1.);
  }
  if(detail==1.){
    // Chipped red enamel and rubbed-through iron along the raised rim.
    float grip=smoothstep(.568,.664,length(model.xy));
    float scrapeMask=pat.r+.035*noise.r+.168*noise.b+.065*grip+.044*patina;
    float wear=smoothstep(.333,.441,scrapeMask);
    vec3 iron=mix(vec3(.219,.138,.09),vec3(.52,.49,.416),smoothstep(.369,.524,scrapeMask));
    base=mix(albedo*(.43+2.35*pat.g),iron,wear);
    rough=.61+.19*patina-.39*wear;
    height=pat.g*.43-.053*wear;
  }else if(detail>1.5){
    vec2 uv=model.xy/(detail==2.?vec2(.764,.797):vec2(.393))+.5;
    if(detail==3.&&length(uv-.5)>.5)discard;
    base=texture2D(service,uv).rgb;
    if(detail==2.){
      base=mix(base,exposed,.89*smoothstep(.34,.5,pat.r+noise.g*.04));
      base*=.58+1.11*pat.g;
      rough=.54;
    }else{
      rough=.24;
      height=0.;
    }
  }
  float damp=1.-smoothstep(.17,.54+stain*.54,p.y);
  base=mix(base,base*vec3(.31,.53,.51),damp);
  rough-=.21*damp;
  // Surface-gradient bump mapping keeps chipped enamel, oxide and grout
  // locked to the material at every viewing angle, including reflections.
  vec3 dpX=dFdx(p),dpY=dFdy(p);
  vec3 tx=cross(dpY,n),ty=cross(n,dpX);
  float det=dot(dpX,tx);
  height+=.031*noise.b+.014*noise.r;
  vec3 grad=(dFdx(height)*tx+dFdy(height)*ty)*sign(det)/max(abs(det),1.e-7);
  n=normalize(n-grad*min(.014,.29/max(length(grad),.001)));
 }
 float rim=pow(1.-max(0.,dot(n,v)),3.);
 if(lum>0.){
   float dotEye=max(0.,dot(n,v));
   float wave=.8+.09*sin(clock*5.7);
   float glow=lum*wave*(.38+.63*dotEye)*(.77+.46*noise.b)+.27*dot(n,normalize(vec3(-.73,.68,-.23)));
   vec3 amber=mix(vec3(.63,.18,.023),vec3(1.,.63,.023),smoothstep(.1,.7,glow));
   amber+=vec3(.25,.56,.31)*pow(glow*.96,3.);
   amber+=vec3(.43,.65,.31)*pow(max(0.,dot(n,normalize(v+vec3(-.48,.72,-.39)))),31.);
   amber+=vec3(.49,.44,.09)*smoothstep(.34,.93,rim);
   gl_FragColor=vec4(amber,1.);
   return;
 }
 vec3 key=normalize(vec3(-.44,.8,-.34));
 float diffuse=max(0.,dot(n,key));
 vec3 color;
 if(gear>.5){
   vec3 h=reflect(-v,n);
   vec3 lit=vec3(.075,.093,.11)+vec3(.24,.31,.35)*diffuse;
   lit+=vec3(.07,.22,.26)*max(0.,dot(n,vec3(.87,.45,.31)));
   lit+=vec3(.51,.221,.065)*max(0.,dot(n,vec3(-.86,.41,.14)));
   color=base*lit*(.72+.31*noise.r+.24*patina);
   float stripe=pow(max(0.,1.-abs(h.y-.48)),22.)+.61*pow(max(0.,1.-abs(h.x+.65)),31.);
   color+=gloss*(.18+pat.r)*stripe*vec3(.43,.67,.72);
   color+=gloss*vec3(.54,.207,.047)*pow(max(0.,-h.x),10.);
   color+=vec3(.16,.28,.32)*rim*gloss;
   color+=vec3(.74,.59,.44)*fleck*.085*(.18+gloss);
   // Blued steel gets a cool broken reflection along the machined bevels.
   vec2 machining=vec2(model.x+model.y*.72,model.z+model.y*.19);
   vec3 scoring=texture2D(grain,machining*vec2(2.9,.24)).rgb;
   float chips=smoothstep(.55,.79,.44*scoring.r+.41*noise.r+.25*pat.g);
   float skim=pow(1.-clamp(abs(dot(n,v)),0.,1.),2.);
   float bevel=smoothstep(.21,.69,abs(n.y))*(1.-smoothstep(.83,.99,abs(n.y)));
   float overhead=exp(-abs(h.y-.67)*6.)*max(0.,n.y);
   color*=vec3(.65,.76,.85)*(.71+.51*scoring.g);
   color+=gloss*(.39+pat.g)*vec3(.49,.78,.8)*(overhead*.93+.28*bevel);
   color+=gloss*vec3(.87,.65,.42)*chips*(.38+.38*bevel+.41*skim);
   color=mix(color,base*.56+color*.71,studio);
   vec3 flameDir=normalize(vec3(-.48,.53,.84));
   color+=ignition*vec3(1.,.51,.15)*(.045+max(0.,dot(n,flameDir))*(base+.23)+gloss*pow(max(dot(h,flameDir),0.),6.));
 } else {
   // Short local pools of light. The portable beam is tied to the camera axis.
   float d=length(p-eye);
   float beam=smoothstep(.84,.998,dot(-v,look))*lightAt(p,eye,9.);
   vec3 lamp=p.x<0.?${lamps[0]}:${lamps[1]};
   vec3 l=normalize(lamp-p);
   float a=lightAt(p,lamp,1.22)*mix(.91,.43,step(0.,p.x))*(.98+.016*sin(clock*7.));
   vec3 delta=p-lamp;
   float reach=length(delta.xz);
   float cutoff=delta.y-reach*(p.x<0.?.30:.41);
   float hood=1.-.94*smoothstep(-.052,.054,cutoff);
   float cage=pow(max(0.,cos(8.*atan(delta.z,delta.x)+.25)),9.);
   float castMask=smoothstep(.25,.6,reach)*(1.-smoothstep(1.1,2.1,reach));
   a*=hood*(1.-castMask*.33*cage);
   float reflector=(1.-smoothstep(.3,.455,reach))*smoothstep(.07,.126,delta.y)*(1.-smoothstep(.16,.245,delta.y));
   a+=reflector*1.45*max(0.,-n.y);
   float side=lightAt(p,vec3(sign(p.x)*8.84,3.1,floor((p.z+16.)/6.)*6.-13.),1.61);
   float pool=lightAt(p,vec3(1.9,3.52,9.8),21.);
   vec3 cold=normalize(vec3(.43,.57,.72));
   float fill=max(0.,dot(n,cold));
   float occlusion=.43+.57*smoothstep(.01,.64,p.y);
   // Broad contact shadows where plates, rings and pipework meet.
   vec2 hub=vec2(abs(p.x)-5.,p.y-1.56);
   float mount=length(hub+vec2(.018,.091));
   float pumpBay=(1.-smoothstep(.74,1.5,abs(p.z)))*smoothstep(-.735,-.41,p.z);
   occlusion*=1.-.75*pumpBay*(1.-smoothstep(.79,1.063,mount));
   occlusion*=1.-.57*pumpBay*exp(-abs(p.y-3.84)*7.);
   if(p.z>-.81 && p.z<-.36 && mount<1.1){
     vec2 projected=vec2(p.x-sign(p.x)*5.,hub.y)+vec2(-sign(p.x)*.041,.115);
     float radius=length(projected)/.78;
     float angle=atan(projected.y,projected.x)-(p.x<0.?wheelAngles.x:wheelAngles.y);
     float curve=clamp((.616-radius)/.508,0.,1.);
     float spoke=abs(sin(2.5*(angle-.37*curve*curve)))*radius*.4;
     float wheelShadow=1.-smoothstep(.023,.099,min(abs(radius-.618),spoke));
     occlusion*=1.-.66*wheelShadow*(1.-smoothstep(.634,.731,radius))*smoothstep(-.81,-.737,p.z);
   }
   occlusion*=1.-.46*exp(-abs(length(hub)-.816)*22.)*pumpBay;
   // Dark seams where the conduit and bracket sit proud of the wall.
   float tileFace=(1.-smoothstep(.005,.025,abs(p.z+.39)))*step(p.x,-3.63);
   float pipeGap=abs(mod(p.x+4.01+.075,.15)-.075);
   occlusion*=1.-tileFace*.71*(1.-smoothstep(.15,.235,abs(p.x+4.01)))*(1.-smoothstep(.01,.088,pipeGap));
   vec3 lit=vec3(.067,.095,.101)*(.81+.42*n.y)+vec3(.096,.137,.151)*diffuse;
   lit+=vec3(.22,.56,.56)*fill*(.56+pool);
   lit+=vec3(.52,.61,.63)*beam*max(.09,dot(v,n));
   lit+=vec3(1.81,.788,.241)*(a*(.15+.87*max(0.,dot(l,n)))+.35*side);
   lit+=vec3(.155,.338,.343)*pool*(.3+.65*abs(n.x));
   lit+=vec3(.16,.45,.49)*lightAt(p,vec3(sign(p.x)*2.36,4.36,3.27),3.15);
   lit+=vec3(.19,.42,.426)*lightAt(p,vec3(-.6,2.9,12.53),2.15)*max(.21,-n.z);
   lit+=vec3(.124,.264,.28)*lightAt(p,vec3(1.56,4.65,-13.),6.35);
   if(detail>1.5)lit+=vec3(.28,.21,.136);
   if(ward>.5){
     // Blue examination lamps over the bays, warm isolation indicators below.
     vec3 local=vec3(abs(p.x),p.y,p.z);
     float bay=lightAt(local,vec3(4.95,3.4,-3.12),2.7);
     float hospital=lightAt(local,vec3(4.95,3.65,2.44),8.);
     float row=lightAt(vec3(local.xy,mod(p.z+2.,4.)-2.),vec3(5.6,4.08,0.),6.);
     float radio=lightAt(p,vec3(0.,2.5,12.3),7.);
     lit=vec3(.105,.16,.17)*(.91+.5*n.y)+vec3(.36,.78,.81)*(.55*row+hospital+radio)*(.54+.38*diffuse);
     lit+=vec3(1.32,.46,.12)*bay+vec3(.53,.6,.59)*beam*max(.16,dot(v,n));
     lit+=vec3(.12,.44,.43)*lightAt(p,vec3(0.,2.9,-3.31),4.2);
     occlusion=.55+.45*smoothstep(.01,.78,p.y);
     a=bay;
   }
   lit*=occlusion;
   color=base*lit*(.63+.31*noise.r+.33*patina);
   vec3 sheen=vec3(1.,.57,.22)*a*pow(max(0.,dot(n,normalize(v+l))),mix(112.,12.,rough));
   sheen+=vec3(.42,.71,.76)*pow(max(0.,dot(n,normalize(v+cold))),mix(133.,16.,rough));
   sheen+=vec3(.28,.53,.56)*rim*fill;
   color+=sheen*(1.-rough)*(.24+noise.g)*occlusion;
   color+=vec3(.74,.59,.44)*fleck*.145*lit;
   if(detail==3.){
     vec3 dir=reflect(-v,normalize(n+vec3(model.xy*.82,0.)));
     float gleam=pow(max(0.,1.-abs(dir.y+.43*dir.x-.36)),14.);
     color+=vec3(.31,.419,.43)*gleam;
   }
   // Cold mist accumulates near the intake, with an unlit perimeter.
   float mist=smoothstep(4.,25.,d);
   float low=1.-smoothstep(.15,3.,p.y);
   float steam=texture2D(grain,p.xy*.069+p.z*.015+vec2(clock*.008,-clock*.013)).g;
   vec3 fog=vec3(.021,.048,.059)+vec3(.077,.195,.185)*pool*(.57+.84*steam);
   color=mix(color,fog,mist*.64);
   vec3 path=-v*clamp(dot(vec3(1.,2.65,6.)-eye,-v),0.,d)+eye;
   vec3 gap=(path-vec3(1.,2.65,6.))*vec3(.18,.29,.3);
   float haze=exp(-dot(gap,gap))*smoothstep(4.,16.,d);
   color+=vec3(.071,.161,.16)*haze*(.69+.39*steam);
   color+=vec3(.081,.199,.192)*pool*low*steam*smoothstep(2.,12.,d);
 }
 gl_FragColor=vec4(color,1.);
}`
const waterSource =
  shared +
  `
uniform sampler2D reflected;
uniform vec3 impactWave;
uniform vec4 wakes[4];
uniform vec4 palms[4];
uniform vec4 spill[2];
void main(){
 vec2 uv=clip.xy/clip.w*.5+.5;
 vec2 p=point.xz;

 vec2 shore=abs(p-vec2(sign(p.x)*5.,1.))-vec2(1.415,1.39);
 float edge=max(shore.x,shore.y);
 float wake=sin(edge*36.-clock*2.38+texture2D(grain,p*.58).b*2.)*exp(-abs(edge)*4.);
 float waves=texture2D(grain,p*vec2(.104,.61)+clock*vec2(.016,.033)).g;
 float wind=texture2D(grain,p*vec2(.081,.28)-clock*vec2(.013,.05)).b;
 float tide=texture2D(grain,p*.39+vec2(clock*-.018,clock*.016)).g;
 // Drips from the overhead cable trays, staggered so the surface never
 // reads as one uniform scrolling pattern.
 vec2 grid=p/vec2(2.4,2.8);
 vec2 local=fract(grid)-vec2(.5);
 float seed=hash(floor(grid));
 float ageDrop=fract(clock*(.29+.25*seed)+seed*28.);
 float circle=length((local-.29*vec2(sin(18.*seed),cos(13.*seed)))*vec2(2.4,2.8));
 float travel=circle-.88*ageDrop;
 float drops=sin(64.*travel)*exp(-16.*abs(travel))*(1.-smoothstep(.15,.68,ageDrop))*smoothstep(.18,.6,seed);
 float ripple=sin(dot(p,vec2(5.,32.))+wind*19.+tide*8.+clock*2.2)*.12+waves*.77+wind*.46+tide*.52-.875+.14*wake;
 vec2 off=vec2(.014,.081)*ripple+.018*drops*local;
 vec2 delta=p-impactWave.xy;
 float r=length(delta);
 float age=max(0.,clock-impactWave.z);
 float phase=r-1.47*age+.09*(wind-.5)+.046*(tide-.5);
 float crest=sin(phase*39.)*exp(-8.*abs(phase))*(1.-smoothstep(.06,.71,age));
 off+=.026*crest*delta/max(r,.002);
 // The leading rim bends around each moving body and spreads into broken wavelets.
 float foam=0.,shadow=0.;
 for(int i=0;i<4;i++){
   vec4 body=wakes[i];
   vec2 diff=p-body.xy;
   if(body.z>0. && dot(diff,diff)<15.){
     vec2 scaled=diff*vec2(.83,1.08);
     float radius=length(scaled);
     float front=(radius-body.z)+.34*(tide-.5)+.17*(wind-.5)+.09*sin(diff.x*5.+diff.y*2.+clock*.9);
     float band=exp(-abs(front)*3.6);
     float wave=sin(front*19.-clock*6.3+wind*3.);
     float energy=exp(-abs(front-.25)*2.28)*(.25+.53*body.w);
     float pulse=wave*.52+.29*sin(front*34.+tide*8.-clock*8.);
     off+=diff/max(radius,.1)*vec2(.022,.092)*pulse*energy;
     foam+=max(0.,pulse)*energy*smoothstep(.44,.77,wind*.77+.43*tide)+band*.32*smoothstep(.38,.76,waves);
     shadow=max(shadow,1.-smoothstep(-.37,.29,front));
   }
 }
 // A brief displaced wave and an occluded patch under each planted hand.
 for(int i=0;i<4;i++){
   vec4 hand=palms[i];
   vec2 d=p-hand.xy;
   if(hand.w>0. && dot(d,d)<1.){
     float radius=length(d);
     float pulse=radius-.067-.83*hand.z;
     float ring=exp(-21.*abs(pulse))*(1.-smoothstep(.1,.84,hand.z))*smoothstep(0.,.042,hand.z);
     off+=ring*.029*d/max(.02,radius);
     shadow=max(shadow,hand.w*(1.-smoothstep(.045,.21,radius)));
     foam+=hand.w*(.27*ring+.09*exp(-54.*abs(radius-.096)))*(.17+wind)*(.54+waves);
   }
 }
 vec3 reflection=texture2D(reflected,clamp(uv+off,.004,.996)).rgb;
 float grazing=1.-clamp(normalize(eye-point).y,0.,1.);
 vec3 col=mix(vec3(.009,.018,.029),reflection, .32+.51*grazing*grazing);
 col+=vec3(.15,.35,.41)*(max(0.,crest)*(.095+.49*wind*waves)+.16*max(0.,drops));
 col+=vec3(.085,.20,.25)*smoothstep(.48,.86,ripple);
 float warm=lightAt(point,vec3(-4.16,0.,-.48),1.3)+.38*lightAt(point,vec3(4.16,0.,-.48),1.3);
 col+=vec3(.22,.076,.019)*warm*(.24+waves*1.24);
 // Broken, view-dependent streaks on the shallow water below each caged lamp.
 vec3 lamp=p.x<0.?${lamps[0]}:${lamps[1]};
 vec3 mirrorDir=reflect(normalize(point-eye),normalize(vec3(.067*(tide-.5),1.,.175*ripple)));
 float glint=pow(max(0.,dot(mirrorDir,normalize(lamp-point))),78.);
 float prism=pow(max(0.,dot(mirrorDir,normalize(vec3(4.,9.,21.)-point))),43.);
 col+=vec3(.87,.354,.077)*glint*(.15+smoothstep(.41,.88,wind+tide*.19))*(p.x>0.?.52:1.);
 col+=vec3(.18,.49,.52)*(prism*.24+max(0.,wake)*.135)*smoothstep(.36,.74,wind);
 col+=vec3(.115,.281,.282)*exp(-abs(p.x)*.77)*(.32+.68*wind)*smoothstep(-6.,.55,p.y);
 col*=1.-.71*shadow;
 col+=foam*vec3(.36,.59,.57);
 for(int i=0;i<2;i++){
   vec4 hit=spill[i];
   if(hit.z>0.){
     vec2 d=(p-hit.xy)/hit.w;
     float pool=exp(-dot(d,d)*1.37);
     col+=vec3(.61,.39,.175)*hit.z*pool*(.25+.46*waves+.24*ripple);
   }
 }
 gl_FragColor=vec4(col,1.);
}`
function noiseMap(s: Scene) {
  const t = new DynamicTexture('salt', 512, s, true),
    c = t.getContext() as CanvasRenderingContext2D
  const data = c.createImageData(512, 512)
  for (let i = 0; i < data.data.length; i += 4) data.data[i + 3] = 255
  for (let step = 1; step <= 64; step *= 2) {
    const size = 512 / step,
      random = Float32Array.from({ length: size * size }, () => Math.random())
    const val = (x: number, y: number) => random[(y % size) * size + (x % size)]
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        const u = Math.floor(x / step),
          v = Math.floor(y / step),
          fx = (x % step) / step,
          fy = (y % step) / step
        const k =
          ((1 - fx) * val(u, v) + fx * val(u + 1, v)) * (1 - fy) +
          ((1 - fx) * val(u, v + 1) + fx * val(u + 1, v + 1)) * fy
        const i = (x + y * 512) * 4
        data.data[i] += k * (step === 1 ? 150 : 17)
        data.data[i + 1] += k * (step >= 2 && step <= 8 ? 73 : 9)
        data.data[i + 2] += k * (step >= 16 ? 75 : 7)
      }
  }
  c.putImageData(data, 0, 0)
  t.wrapU = t.wrapV = 1
  t.update()
  return t
}
export function surfaces(s: Scene, gear = false, studio = false) {
  const grain = noiseMap(s),
    cache = new Map<Mat, ShaderMaterial>()
  const shaders: ShaderMaterial[] = []
  const map = (name: string, data: Uint8Array) =>
    Texture.LoadFromDataString(
      name + '.png',
      data,
      s,
      true,
      false,
      true,
      Texture.TRILINEAR_SAMPLINGMODE,
      undefined,
      undefined,
      undefined,
      undefined,
      '.png'
    )
  const finish = gear ? map('steel', steelMap) : map('enamel', enamelMap)
  const service = gear ? finish : map('tiles', tileMap)
  const vista = gear ? finish : map('hall', hallMap)
  function make(code: string) {
    const m = new ShaderMaterial(
      'patina',
      s,
      { vertexSource, fragmentSource: code },
      {
        attributes: ['position', 'normal'],
        uniforms: [
          'world',
          'worldViewProjection',
          'clock',
          'impactWave',
          'eye',
          'albedo',
          'gloss',
          'ignition',
          'ward',
          'tiling',
          'gear',
          'studio',
          'look',
          'wheelAngles',
          'detail',
          'lum'
        ],
        samplers: ['grain', 'reflected', 'finish', 'service', 'vista']
      }
    )
    m.setTexture('grain', grain)
      .setTexture('finish', finish)
      .setTexture('service', service)
      .setTexture('vista', vista)
    shaders.push(m)
    return m
  }
  function apply() {
    for (const o of s.meshes) {
      const old = o.material
      if (
        !(old instanceof Mat) ||
        ((old.diffuseTexture || old.disableLighting) && old.name !== 'plate' && old.name !== 'dial') ||
        (old.emissiveColor.r + old.emissiveColor.g + old.emissiveColor.b > 0.01 &&
          !['core', 'amber'].includes(old.name))
      )
        continue
      let m = cache.get(old)
      if (!m) {
        m = make(old.name === 'prismGlass' ? glassSource : fragmentSource)
        const detail = old.name === 'handwheel' ? 1 : old.name === 'plate' ? 2 : old.name === 'dial' ? 3 : 0
        m.setFloat('detail', detail)
        if (detail >= 2) m.setTexture('service', old.diffuseTexture!)
        m.setFloat('lum', old.name === 'core' ? 1.11 : old.name === 'amber' ? 0.53 : 0)
        m.setColor3('albedo', old.diffuseColor)
        m.setFloat('gloss', old.specularColor.r)
        m.setFloat('tiling', old.name === 'turbineHall' ? 2 : old.name === 'porcelain' ? 1 : 0)
        m.setFloat('gear', gear ? 1 : 0).setFloat('studio', +studio)
        cache.set(old, m)
      }
      o.material = m
    }
  }
  const palms = new Array<number>(16).fill(0)
  const spill = new Array<number>(8).fill(0)
  const wakes = new Array<number>(16).fill(0)
  let waterMat: ShaderMaterial | undefined
  let atmosphere: ReturnType<typeof spray> | undefined
  function contacts(
    bodies: ReadonlyArray<{
      pos: V
      scale: number
      active: boolean
      gait: number
      dead: number
      escape: number
      worker?: { palms: V[]; lightSpot: V; handTimes: number[] }
    }>
  ) {
    palms.fill(0)
    spill.fill(0)
    let n = 0
    for (const a of bodies) {
      if (!a.worker || a.escape <= 0 || a.escape >= 1.68) continue
      const hit = a.worker.lightSpot
      const k = n * 4
      spill[k] = hit.x
      spill[k + 1] = hit.z
      spill[k + 2] = hit.y
      spill[k + 3] = 0.14 + 0.23 * (1 - hit.y)
      a.worker.palms.forEach((p, i) => {
        const j = k * 2 + 4 * i
        const touched = a.worker!.handTimes[i]
        if (touched < 0) return
        palms[j] = p.x
        palms[j + 1] = p.z
        palms[j + 2] = Math.max(0, a.escape - touched)
        palms[j + 3] = Math.min(1, Math.max(0, (0.165 - p.y) * 9))
      })
      if (++n === 2) break
    }
    waterMat?.setArray4('palms', palms).setArray4('spill', spill)
    wakes.fill(0)
    let j = 0
    for (const a of bodies) {
      if (!a.active || a.dead > 0.78 || a.pos.y < -2) continue
      wakes[j++] = a.pos.x
      wakes[j++] = a.pos.z
      wakes[j++] = a.scale * 1.23 * Math.min(1, Math.max(0, (a.pos.y + 2) * 0.78))
      wakes[j++] = a.gait
      if (j >= 16) break
    }
    waterMat?.setArray4('wakes', wakes)
  }
  const impactWave = new V(0, 0, -10)
  function splash(p: V, time: number) {
    impactWave.set(p.x, p.z, time)
  }
  function water() {
    const mirror = new MirrorTexture('flood', { width: 640, height: 360 }, s, false)
    mirror.mirrorPlane = new Plane(0, -1, 0, 0.012)
    mirror.renderList = s.meshes.filter((o) => o.metadata !== 'skip')
    s.customRenderTargets.push(mirror)
    const m = make(waterSource)
    waterMat = m
    m.setArray4('wakes', wakes).setArray4('palms', palms).setArray4('spill', spill)
    atmosphere = spray(s, grain)
    m.setVector3('impactWave', impactWave)
    m.setTexture('reflected', mirror)
    const floor = CreateGround('water', { width: 27, height: 48 }, s)
    floor.material = m
    return mirror
  }
  const wheelAngles = new Vector2()
  function frame(time: number, wheels?: Node[], ignition = 0, ward = false, arena = false) {
    atmosphere?.(time, !ward && !arena)
    const left = wheelPhase[0] + (wheels?.[0].rotation.z ?? 0)
    const right = wheelPhase[1] + (wheels?.[1].rotation.z ?? 0)
    wheelAngles.set(left, right)
    const look = s.activeCamera!.getDirection(new V(0, 0, 1))
    for (const m of shaders) {
      if (!gear) m.setVector2('wheelAngles', wheelAngles)
      m.setVector3('look', look)
      m.setFloat('clock', time).setFloat('ignition', ignition).setFloat('ward', +ward)
      m.setVector3('eye', s.activeCamera!.position)
    }
  }
  return { apply, water, frame, splash, contacts }
}
export function decal(
  parent: Node,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D) => void,
  finish: 'sign' | 'plate' | 'dial' = 'sign'
) {
  const s = parent.getScene(),
    t = new DynamicTexture('print', w / h > 6 ? { width: 1024, height: 128 } : 512, s, true),
    c = t.getContext() as CanvasRenderingContext2D
  if (w / h > 6) c.scale(2, 0.25)
  draw(c)
  t.hasAlpha = true
  t.update()
  const m = new Mat(finish, s)
  m.disableLighting = true
  m.emissiveTexture = m.diffuseTexture = t
  m.useAlphaFromDiffuseTexture = true
  const p = CreatePlane('sign', { width: w, height: h }, s)
  p.position.set(x, y, z)
  p.parent = parent
  p.material = m
  p.isPickable = false
  return p
}
export function halo(
  p: Node,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  col: string,
  strength = 0.47,
  billboard = true
) {
  const s = p.getScene(),
    key = 'halo' + col + strength
  let m = s.getMaterialByName(key) as Mat
  if (!m) {
    m = new Mat(key, s)
    const t = new DynamicTexture(key, 128, s, true),
      c = t.getContext() as CanvasRenderingContext2D
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'white')
    g.addColorStop(0.24, '#ffffff7f')
    g.addColorStop(0.56, '#ffffff25')
    g.addColorStop(1, '#ffffff00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
    t.update()
    m.opacityTexture = t
    m.alphaMode = col === '#000000' ? 2 : 1
    m.alpha = strength
    m.emissiveColor = hex(col)
    m.disableLighting = true
    m.backFaceCulling = false
    m.disableDepthWrite = true
  }
  const o = CreatePlane('bloom', { width: w, height: h }, s)
  o.parent = p
  o.position.set(x, y, z)
  o.material = m
  o.metadata = 'skip'
  o.isPickable = false
  if (billboard) o.billboardMode = Mesh.BILLBOARDMODE_ALL
  return o
}
