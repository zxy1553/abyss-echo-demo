"""Split Sanqian shell into pivoted rigid parts; keep original UVs and JPEG streams."""
from inputs import OUT, ROOT, np
import json,struct
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from PIL import Image
from io import BytesIO
import trimesh
data=(OUT/'shell.glb').read_bytes()
n=struct.unpack_from('<I',data,12)[0]
doc=json.loads(data[20:20+n])
buf=memoryview(data)[28+n:]
original=doc['bufferViews']
def view(i):
    b=original[i]
    return buf[b['byteOffset']:b['byteOffset']+b['byteLength']]
faces=np.frombuffer(view(0),'<u4').reshape(-1,3)
raw=np.frombuffer(view(1),'<f4').reshape(-1,3)
uv=np.frombuffer(view(2),'<f4').reshape(-1,2)
normals=np.frombuffer(view(3),'<f4').reshape(-1,3)
tex=Image.open(BytesIO(view(4)))
p=raw*4.24+np.array([.025,0,.10])
m=trimesh.Trimesh(p,faces,process=True)
centers=p[faces].mean(1)
x,y,z=centers.T
rgb=np.asarray(tex)[tuple((uv[faces].mean(1)[:,::-1]*4095).astype(int).T)]/255.
r,g,b=rgb.T
def describe(mask):
    sel=centers[mask]
    if len(sel):print(len(sel),sel.min(0).round(2),sel.mean(0).round(2),sel.max(0).round(2))
if __name__=='__main__' and 'survey' in __import__('sys').argv:
    print('amber')
    describe((r>.71)&(r>g*1.2)&(g>b*1.55)&(y>2.))
    describe((r>.61)&(r>g*1.2)&(g>b*1.55)&(y<2.)&(z>.55))
    a=m.face_adjacency
    for yy in [.13,.56,1.05,1.4,1.62,1.88,2.15,2.45,2.74,3.05,3.34,3.65]:
        mask=abs(y-yy)<.115
        sub=a[mask[a].all(1)]
        c,lab=connected_components(coo_matrix((np.ones(len(sub)),sub.T),shape=(len(x),len(x))),directed=False)
        print(yy,' '.join(f'({x[l].mean():.2f},{z[l].mean():.2f})' for i in np.argsort(-np.bincount(lab))[:9] if (l:=(lab==i)).sum()>18))
    quit()

# Prefer a short cut along a concave fold between the mandatory inside and outside.
from scipy.sparse.csgraph import maximum_flow, breadth_first_order
adj=m.face_adjacency
L=np.linalg.norm(m.vertices[m.face_adjacency_edges[:,0]]-m.vertices[m.face_adjacency_edges[:,1]],axis=1)
cost=np.maximum(1,(1000*L*np.where(m.face_adjacency_convex,1,.27)).astype(int))
N=len(faces)
labels=np.full(N,'Spine',dtype='<U18')
pivots={'Spine':[0,0,0]}
def cut(name,pivot,inside,allowed):
    free=labels=='Spine'
    src=np.flatnonzero(inside&free)
    dst=np.flatnonzero(~allowed&free)
    assert not np.any(inside&~allowed),name
    idx=free[adj].all(axis=1)
    i,j=adj[idx].T
    huge=100000
    mat=coo_matrix((np.r_[cost[idx],cost[idx],np.full(len(src)+len(dst),huge)],
        (np.r_[i,j,src*0+N,dst],np.r_[j,i,src,dst*0+N+1])),shape=(N+2,N+2)).tocsr()
    residual=mat-maximum_flow(mat,N,N+1).flow
    residual.eliminate_zeros()
    chosen=breadth_first_order(residual,N,return_predecessors=False)
    labels[chosen[chosen<N]]=name
    pivots[name]=pivot

cut('Hook',[-.68,2.27,-.18],
    ((y>3.51)&(x<.25))|((x<-.88)&(y>2.34))|((x<-.56)&(y>3.14)),
    ((x<-.58)&(y>1.68)&(z<.51))|((x<-.18)&(y>3.11))|(y>3.46))
# The last section of the hook crosses the body centerline. Keep its tip
# attached to the hinge during both recoil and the downward strike.
labels[(labels=='Spine')&(y>3.30)&(z>.745)&(abs(x)<.13)]='Hook'
sac=[1.06,2.73,.21]
rho=np.linalg.norm((centers-sac)/[.39,.46,.44],axis=1)
cut('Bladder',sac,(rho<.82)&(x>.89),(rho<1.27)&(x>.73))
cut('Sleeve',[.30,1.01,1.015],(x>.233)&(x<.381)&(y>.414)&(y<.90)&(z>1.045),
    (x>.135)&(x<.469)&(y>.24)&(y<1.10)&(z>.82))
for sign,side in [(-1,'L'),(1,'R')]:
    for d,zone in [(1,'F'),(-1,'B')]:
        if sign<0 and d<0: continue
        xo=sign*x
        zo=d*z
        cut('Leg'+side+zone,[.91*sign,1.41,d*.34],
            (xo>1.255)&(y<1.67)&(zo>.21),
            (xo>.815)&(y<1.91)&(zo>-.095))
    name='Valve'+side
    pivots[name]=[sign*.891,1.52,.383]
    boundary=.22+.20*np.maximum(0,y-2)+.12*np.cos(7*y+sign*.7)
    seam=.032*np.sin(11*y)+.028*np.cos(6*y)
    labels[(labels=='Spine')&(z>boundary)&(sign*(x-seam)>=0)&(y<2.93-.11*abs(x))]=name

palette=dict(zip(pivots,[[53,69,84],[231,92,56],[254,190,45],[80,255,255],[111,198,86],[46,136,169],[111,198,86],[150,117,205],[199,82,133]]))
scene=trimesh.Scene()
for name in pivots:
    sel=labels==name
    print(name,end=' ')
    describe(sel)
    g=trimesh.Trimesh(p,faces[sel],process=False)
    g.remove_unreferenced_vertices()
    g.visual.vertex_colors=palette[name]+[255]
    scene.add_geometry(g)
scene.export(OUT/'segments.glb')


# Reconstruct missing normals, then orthonormalize a UV tangent frame per split vertex.
def unit(a):
    return a/np.maximum(1e-15,np.linalg.norm(a,axis=1,keepdims=True))
def sum_at_faces(values):
    result=np.zeros(p.shape)
    for corner in faces.T:np.add.at(result,corner,values)
    return result
def basis():
    v0,v1,v2=p[faces].transpose(1,0,2)
    e1,e2=v1-v0,v2-v0
    n=unit(normals.astype(float))
    invalid=np.linalg.norm(n,axis=1)<.5
    n[invalid]=unit(sum_at_faces(np.cross(e1,e2)))[invalid]
    n[np.linalg.norm(n,axis=1)<.5]=[0.,1.,0.]
    uv0,uv1,uv2=uv[faces].transpose(1,0,2).astype(float)
    (du,dv),(su,sv)=(uv1-uv0).T,(uv2-uv0).T
    det=np.sign(du*sv-su*dv)[:,None]
    tx=sum_at_faces(unit((e1*sv[:,None]-e2*dv[:,None])*det))
    ty=sum_at_faces(unit((e2*du[:,None]-e1*su[:,None])*det))
    tangent=tx-n*np.sum(n*tx,axis=1,keepdims=True)
    bad=np.linalg.norm(tangent,axis=1)<1e-7
    tangent[bad]=np.cross(n[bad],np.eye(3)[abs(n[bad]).argmin(axis=1)])
    tangent=unit(tangent)
    w=np.where(np.sum(np.cross(n,tangent)*ty,axis=1)<0,-1.,1.)
    return n,np.column_stack([tangent,w])
normals,tangents=basis()

# GLB 2.0 with one named node per segment and local origins at the hinges.
from scipy.spatial.transform import Rotation
doc.update(nodes=[],meshes=[],accessors=[],bufferViews=[],animations=[],scenes=[{'nodes':list(range(len(pivots)))}],scene=0)
doc['asset']={'version':'2.0','generator':'Abyss Echo / rigid shell'}
doc['materials'][0]['doubleSided']=True
binchunk=bytearray()
def chunk(blob,target=None):
    entry=dict(buffer=0,byteOffset=len(binchunk),byteLength=len(blob))
    if target: entry['target']=target
    doc['bufferViews'].append(entry)
    binchunk.extend(blob)
    binchunk.extend(bytes(-len(binchunk)%4))
    return len(doc['bufferViews'])-1
def field(arr,target=None):
    shape=arr.shape
    a=np.ascontiguousarray(arr,dtype='<u4' if target==34963 else '<f4').reshape(len(arr),-1)
    doc['accessors'].append(dict(bufferView=chunk(a.tobytes(),target),componentType=5125 if target==34963 else 5126,
        count=len(a),type=['','SCALAR','VEC2','VEC3','VEC4'][a.shape[1]],min=a.min(0).tolist(),max=a.max(0).tolist()))
    return len(doc['accessors'])-1
for im,idx in zip(doc['images'],range(4,7)):
    im['bufferView']=chunk(view(idx))
for name,pivot in pivots.items():
    sel,idx=np.unique(faces[labels==name].ravel(),return_inverse=True)
    attrs=dict(POSITION=field(p[sel]-pivot,34962),NORMAL=field(normals[sel],34962),TANGENT=field(tangents[sel],34962),TEXCOORD_0=field(uv[sel],34962))
    doc['nodes'].append(dict(name=name,mesh=len(doc['meshes']),translation=pivot))
    doc['meshes'].append(dict(name=name,primitives=[dict(attributes=attrs,indices=field(idx,34963),material=0,mode=4)]))
def clip(name):
    doc['animations'].append(dict(name=name,samplers=[],channels=[]))
def track(name,kind,times,values):
    anim=doc['animations'][-1]
    if kind=='rotation': values=Rotation.from_euler('xyz',values).as_quat()
    if kind=='translation':values=np.array(values)+pivots[name]
    if kind=='scale':values=np.repeat(np.array(values)[:,None],3,axis=1)
    anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=list(pivots).index(name),path=kind)))
    anim['samplers'].append(dict(input=field(np.array(times)),output=field(np.array(values)),interpolation='LINEAR'))
zero=[0,0,0]
clip('Break_and_open')
track('Bladder','scale',[0,.08,.2,1],[1,1.21,.001,.001])
track('Sleeve','translation',[0,.18,.34,1],[zero,zero,[0,0,-.65],[0,0,-.65]])
for side,d in [('L',-1),('R',1)]:
    track('Valve'+side,'rotation',[0,.12,.55,.88],[zero,zero,[0,d*.96,-d*.05],[0,d*.82,-d*.03]])
    track('Valve'+side,'translation',[0,.12,.55,.88],[zero,zero,[d*.23,.06,0],[d*.18,.04,0]])
clip('Hook_strike')
track('Hook','rotation',[0,.72,1.02,1.18,1.37,1.9,2.4],[zero,[-.34,0,.22],[-.34,0,.22],[1.22,.35,-.3],[1.10,.34,-.23],zero,zero])
clip('Scuttle')
for name,d in [('LegLF',1),('LegRF',-1),('LegRB',1)]:
    t=np.linspace(0,1,13)
    track(name,'rotation',t,[[.26*d*np.sin(2*np.pi*k),0,0] for k in t])
    track(name,'translation',t,[[0,.13*max(0,d*np.sin(2*np.pi*k)),0] for k in t])
clip('Signal')
track('Sleeve','rotation',[0,.3,.43,.56,.69,1.3],[zero,[-.45,0,.12],[-.12,0,.07],[-.48,0,.15],[-.18,0,.09],zero])
doc['buffers']=[dict(byteLength=len(binchunk))]
js=json.dumps(doc,separators=(',',':')).encode()
js+=b' '*(-len(js)%4)
dst=ROOT/'art'/'shell-puppet.glb'
dst.write_bytes(struct.pack('<4s4I',b'glTF',2,28+len(js)+len(binchunk),len(js),0x4E4F534A)+js+struct.pack('<II',len(binchunk),0x004E4942)+binchunk)
check=trimesh.load_scene(dst,process=False)
assert len(check.geometry)==len(pivots) and sum(len(g.faces) for g in check.geometry.values())==len(faces)
assert np.allclose(check.bounds,[p.min(0),p.max(0)],atol=.00001)


