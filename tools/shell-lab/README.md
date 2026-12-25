# 寄生体试模工具

模型、实测记录和独立查看器保存在 [art/shell-lab](../../art/shell-lab/README.md)。双击 preview.html 即可查看，不需要 Python、Node 或服务端。查看器内嵌四个 GLB，场景用 Three.js 0.180.0 渲染，点击导出三视图会在浏览器下载 PNG。

## 本机复跑

从项目根目录运行。推理依赖、权重、渲染器依赖均隔离在 dist/lab，不影响游戏运行时。清空 dist 后需要重新部署它们。要保留现有对照结果，先备份 art/shell-lab。

~~~powershell
$py = 'dist/lab/.venv/Scripts/python.exe'
$env:PYTHONUTF8 = '1'
& $py tools/shell-lab/inputs.py
& $py tools/shell-lab/infer.py
& $py tools/shell-lab/parts.py
& $py tools/shell-lab/clean.py one-raw three-raw parts
& $py tools/shell-lab/inspect_glb.py
fnm exec --using 22 node tools/shell-lab/build.cjs
~~~

- inputs.py 为模型加载已有设定稿，按画面分区取样，忽略纸张、标线及边缘文字。本地脚本不联网。shell.glb 由三谦独立导出，放到 art/shell-lab 后再构建。
- [混元代码](https://github.com/Tencent-Hunyuan/Hunyuan3D-2/tree/f8db63096c8282cb27354314d896feba5ba6ff8a) 位于 dist/lab/hunyuan。[权重目录](https://huggingface.co/tencent/Hunyuan3D-2mv/tree/main/hunyuan3d-dit-v2-mv) 中的 config.yaml 和 model.fp16.safetensors 位于 dist/lab/model。当前本地副本已修正 hy3dgen/shapegen/models/autoencoders/volume_decoders.py 中 resolution 和 bbox_min 构造张量的 dtype，将 dtype=next_points.dtype 改为 dtype=torch.float32，避免整型索引将体素步长截断为零。
- [PartCrafter 代码](https://github.com/wgsxm/PartCrafter/tree/3d773bf02fad51c7ab31a5615573fec93b287b30) 位于 dist/lab/PartCrafter。[权重](https://huggingface.co/wgsxm/PartCrafter) 位于 dist/lab/parts。
- Python 3.12 环境见 versions.txt。PyTorch 用 cu128，torch-cluster 用 [PyG 对应的编译包](https://data.pyg.org/whl/torch-2.8.0+cu128.html)。项目自身提供 esbuild，Three.js 单独安装在 dist/lab/web/node_modules。
- one-raw.glb 和 three-raw.glb 包含提取表面时生成的退化三角形。clean.py 在减面前剔除零面积面。JSON 对应减面前的原始结果。PartCrafter 的分件色仅用于观察网格边界。
- render.py 可用独立 OpenGL 上下文渲染检查图。comparison.png 用统一光照对比几何，shell-views.png 通过网页查看器从原始带材质 GLB 导出。

## 寄生怪的游戏模型

在项目根目录运行 `dist/lab/.venv/Scripts/python.exe tools/shell-lab/rig.py`，从原始 shell.glb 重新生成 [shell-puppet.glb](../../art/shell-puppet.glb)。再用 Node 22 运行 `npm run build` 将它嵌进单文件泵站。重新打包游戏不需要推理环境。

rig.py 只适用于本次三谦网格。按三角面相邻关系与凹槽位置划分部件。原图的三张 JPEG 不变。闭壳状态下总面数和原模型相同，开口边没有逐片封底。用分件局部坐标做刚性动画，导出了 Break_and_open、Hook_strike、Signal 和 Scuttle 四个片段。GLB 只包含寄生体外层，内壁、伤口、补出的第四条腿、工人和粒子效果在游戏中生成。游戏使用相同的旋转支点，按实时状态驱动动作，GLB 中预设的动作片段供外部预览。

游戏的 GLB 读取器只支持此脚本输出的静态网格布局。替换来源或修改导出格式后请重新校准支点、命中区、手套位置与材质通道。旧版游戏备份独立保留，构建不会重写它。

