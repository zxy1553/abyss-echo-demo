"""Controlled Hunyuan3D-2mv experiment. No reference files leave this machine."""
import argparse
import hashlib
import json
import os
import sys
import time

from inputs import LAB, OUT, views

sys.path.insert(0, str(LAB/'hunyuan'))
os.environ['HF_HUB_OFFLINE'] = '1'
os.environ['TRANSFORMERS_OFFLINE'] = '1'
import torch
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline
from hy3dgen.shapegen.models.autoencoders.volume_decoders import HierarchicalVolumeDecoding

p = argparse.ArgumentParser()
p.add_argument('--steps', type=int, default=50)
p.add_argument('--resolution', type=int, default=384)
p.add_argument('--seed', type=int, default=12345)
p.add_argument('--runs', nargs='+', default=['three', 'one'])
args = p.parse_args()
inputs = dict(views())
weight = LAB/'model/model.fp16.safetensors'
with weight.open('rb') as f:
    checksum = hashlib.file_digest(f, 'sha256').hexdigest()
if checksum != 'd36f5881bcdc56726b73e517cd444c13c60732431622da7268145355c8d38e9c':
    raise ValueError('Wrong or incomplete weight file')

print(torch.__version__, torch.cuda.get_device_name(), torch.cuda.mem_get_info(), flush=True)
torch.set_num_threads(8)
start = time.perf_counter()
pipe = Hunyuan3DDiTFlowMatchingPipeline.from_single_file(
    str(weight), str(LAB/'model/config.yaml'), use_safetensors=True,
    device='cuda', dtype=torch.float16)
pipe.vae.volume_decoder = HierarchicalVolumeDecoding()
print('Load:', time.perf_counter()-start, flush=True)
sets = {'one':['front'], 'two':['front','back'], 'three':['front','left','back']}
for run in args.runs:
    selected = {key: inputs[key] for key in sets[run]}
    torch.cuda.empty_cache()
    torch.cuda.reset_peak_memory_stats()
    start = time.perf_counter()
    mesh = pipe(image=selected, num_inference_steps=args.steps, octree_resolution=args.resolution,
                num_chunks=12000, guidance_scale=5., generator=torch.manual_seed(args.seed),
                output_type='trimesh', enable_pbar=False)[0]
    torch.cuda.synchronize()
    seconds = time.perf_counter()-start
    stats = dict(views=list(selected), seed=args.seed, steps=args.steps, resolution=args.resolution,
                 seconds=round(seconds,2), peak_allocated_MiB=round(torch.cuda.max_memory_allocated()/2**20),
                 gpu=torch.cuda.get_device_name(), vertices=len(mesh.vertices), faces=len(mesh.faces),
                 watertight=mesh.is_watertight, bounds=mesh.bounds.tolist())
    print(run, stats, flush=True)
    mesh.export(OUT/f'{run}-raw.glb')
    (OUT/f'{run}.json').write_text(json.dumps(stats, indent=2))

