from inputs import OUT, np
import trimesh,json,struct
from io import BytesIO
from PIL import Image
with (OUT/'shell.glb').open('rb') as f:
    f.seek(12)
    size=struct.unpack('<I',f.read(4))[0]
    f.read(4)
    d=json.loads(f.read(size))
    f.read(8)
    b=f.read()
print({k:len(v) for k,v in d.items() if isinstance(v,list)})
print(str(d.get('materials'))[:550])
print(d['meshes'][0]['primitives'][0])
print(d.get('extensionsUsed'))
for im in d['images']:
    buf=d['bufferViews'][im['bufferView']]
    start=buf.get('byteOffset',0)
    img=Image.open(BytesIO(b[start:start+buf['byteLength']]))
    print(im['mimeType'],img.size,img.mode)
scene=trimesh.load_scene(OUT/'shell.glb',process=False)
print(scene.bounds)
for m in scene.dump():
    print(len(m.faces),len(m.vertices),m.visual.kind)
    m=trimesh.Trimesh(m.vertices,m.faces,process=True)
    print(len(m.vertices),'welded',m.is_watertight)
    groups=trimesh.graph.connected_components(m.face_adjacency,nodes=np.arange(len(m.faces)))
    print(len(groups),'shells')
    for g in sorted(groups,key=len,reverse=True)[:9]:
        v=m.vertices[m.faces[g]].reshape(-1,3)
        print(len(g),v.min(0).round(3),v.max(0).round(3))
