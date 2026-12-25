"""Single-image part reconstruction. Colors only identify separate meshes."""
import sys, os, json, time
from inputs import LAB, OUT, views, Image
sys.path.insert(0, str(LAB/'PartCrafter'))
os.environ['HF_HUB_OFFLINE'] = '1'
import torch, trimesh
from src.pipelines.pipeline_partcrafter import PartCrafterPipeline
torch.set_num_threads(8)
pipe = PartCrafterPipeline.from_pretrained(str(LAB/'parts'), local_files_only=True).to('cuda',torch.float16)
pipe.set_progress_bar_config(disable=True)
front = dict(views())['front']
im = Image.new("RGB",(820,820),"white")
im.paste(front, ((820-front.width)//2,0), front.getchannel('A'))
torch.cuda.reset_peak_memory_stats()
start = time.perf_counter()
n = 6
out = pipe(image=[im]*n, attention_kwargs={"num_parts":n}, num_tokens=1024,
    generator=torch.Generator(device=pipe.device).manual_seed(0), num_inference_steps=50,
    guidance_scale=7.0, max_num_expanded_coords=int(1e9),use_flash_decoder=False,
    dense_octree_depth=7,hierarchical_octree_depth=8).meshes
torch.cuda.synchronize()
stats = dict(seconds=round(time.perf_counter()-start,2), peak_allocated_MiB=round(torch.cuda.max_memory_allocated()/2**20), parts=[])
scene = trimesh.Scene()
for i,m in enumerate(out):
    if m is None:
        print(i,'failed')
        continue
    color = [(56,135,143),(195,82,52),(224,156,36),(95,108,209),(127,175,80),(177,80,144)][i]
    m.visual.vertex_colors = [*color,255]
    scene.add_geometry(m,node_name=f'part-{i}',geom_name=f'part-{i}')
    stats['parts'].append(dict(id=i,faces=len(m.faces),bounds=m.bounds.round(3).tolist()))
print(stats)
if not len(scene.geometry): raise ValueError('no decoded meshes')
scene.export(OUT/'parts.glb')
(OUT/'parts.json').write_text(json.dumps(stats,indent=2))
