from inputs import OUT, np
import trimesh,sys,json
for stem in sys.argv[1:]:
    src=trimesh.load_scene(OUT/(stem+'.glb'),process=False)
    groups=src.dump()
    target=trimesh.Scene()
    total=sum(len(g.faces) for g in groups)
    for i,m in enumerate(groups):
        color=m.visual.vertex_colors[0] if m.visual.kind=='vertex' else None
        m.update_faces(m.nondegenerate_faces())
        m.remove_unreferenced_vertices()
        print(stem,i,'nondegenerate',len(m.faces))
        budget=max(2200,round(80000*len(m.faces)/total)) if len(groups)>1 else 80000
        if len(m.faces)>budget:
            m=m.simplify_quadric_decimation(face_count=budget,aggression=6)
        m.update_faces(m.nondegenerate_faces())
        m.remove_unreferenced_vertices()
        if color is not None:m.visual.vertex_colors=color
        print(stem,i,len(m.faces),m.bounds.round(3),flush=True)
        target.add_geometry(m,node_name='surface-'+str(i),geom_name='surface-'+str(i))
    target.export(OUT/(stem.replace('-raw','')+'-lite.glb'))
