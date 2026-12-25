# 失联泵站 · 美术资产

## 在 Babylon 里单独检查新资产

[打开本地 Babylon Viewer](../../dist/art-review.html)，右上角选「打开本地 GLB」。底栏可以切换动画、调速和拖动时间轴。预览只在本地运行，默认展示带骨骼的工人。这里播放文件内的动画，不包含泵站里的物理、异化特效和任务逻辑。

在项目根目录运行 `npm run art:review` 可重建预览。也可以一次传入多个文件，先用 Khronos 的 glTF Validator 检查，再将通过检查的资产放进同一个离线预览页。命令会输出警告，遇到错误时保留上次成功的页面。页面内临时打开的文件仅做播放预览。

```sh
npm run art:review -- art/station/worker-rigged.glb art/shell-puppet.glb
```

**新角色交付约定**  
保留可编辑的源工程。在 [Blender](https://docs.blender.org/manual/en/5.1/addons/import_export/scene_gltf2.html) 中整理模型、权重、材质和命名动作，导出内嵌贴图的 GLB。相同体型优先共用骨架与动作库，换骨架时在制作端完成动作重定向，检查脚底滑动和握持位置。第一人称的手和武器在同一时间轴制作，按游戏视角检查接触和遮挡。

文件能播放只代表导入成功。进入战斗前还要验证动作切换、碰撞和交互挂点。当前战斗仍用工人专用的 `unpack` 与 `workerMotion`，本预览独立使用 [Babylon Viewer](https://doc.babylonjs.com/features/featuresDeepDive/babylonViewer/)，没有改动发行包。

## 试玩版资产

[单独查看角色、双枪和场景](../../dist/assets.html) · [进游戏](../../dist/index.html) · [受击与挣脱演示](restoration.mp4) · [工人脱离与奔跑，侧面跟拍](../../dist/Push-off-side.mp4) · [追逐开场](prologue.mp4) · [低伏型空壳](pounce.mp4) · [上一版吞噬与融合实录（含剧透）](feeding.mp4) · [早期四人救援版](mvp.mp4) · [早期两人版实录](mission.mp4)

用桌面浏览器打开预览页。拖动旋转、滚轮缩放。右上角可以切换动作、暂停或重置视角。场景可以从入口和电台两个位置观察。预览与游戏各自独立，离线可用。

| 资产 | 来源及文件 | 游戏内处理 |
| --- | --- | --- |
| 泵站工人 | [原图](worker.png) · [原始网格](worker.glb) · [带骨骼和动作的 GLB](worker-rigged.glb) · 42,212 三角面 | 局部异化沿防护服退去，随骨骼运动的束缚逐条断裂。工人挣脱后扑入水中，撑地起身，向出口撤离 |
| 救赎枪 | [原图](resonator.png) · [GLB](resonator.glb) · 39,070 三角面 | 在模型上另加可动表针、七段蓄力灯和危险警示 |
| 毁灭枪 | [泵站左轮](../../src/pump/sidearm.ts) · [枪口特效](../../src/pump/discharge.ts) · [开火实机画面](discharge.jpg) · [换弹慢放](../../dist/Handwork-reload.mp4) | 带凹槽的转轮逐发旋转，击锤复位，换弹时左掌推回弹巢。火光照亮枪身，烟雾逐渐消散 |
| 泵站 | [涡轮大厅远景](hall.png) · [破损瓷砖](tile.png) · [工业搪瓷](works.png) · [钢材](steel.png) | [主体场景](../../src/pump/station.ts) 与 [机组、管路和风机](../../src/pump/fittings.ts) 实时建模，水面反射和灯光由游戏渲染 |

参考图与材质用内置 imagegen 生成，见[提示词和未采用记录](prompts.md)。工人、共振仪两张参考图用于三谦的混元 3D 生成，选择 2K PBR。两项任务提交时均显示 0 点，完成后页面显示余额 200 点。

工人和共振仪的原始模型保留在目录中。游戏与展厅加载新版工人模型。互动灯光、异化效果和活动表针由游戏实时驱动。左轮和泵站以项目源码交付。

## 淹水机房

[拖动比较改造前后](station-compare.html) · [入口](entrance.png) · [A 阀](valve-a.png) · [B 阀](valve-b.png) · [电台](radio.png)

栏杆以内使用三维场景，尽头的涡轮大厅采用固定远景图，不能穿过栏杆进入。瓷砖和上漆铸铁的凹凸感由材质着色器计算。水面实时反射机房，滴水和工人落水会产生涟漪。泵站有通风、水流、滴水和管道震动声，怪物有方位可辨的呼吸与涉水声。无背景音乐。按 M 可开关音效。

## 实机画面

[拖动对比两版渲染](compare.html) · [空壳口器近景](maw.png)

泵站使用局部暖灯和进水口的冷色雾光，展厅单品保留较亮的展示光。游戏里的口器由 [maw.ts](../../src/pump/maw.ts) 在运行时生成，外层倒钩在开壳时出现，内层喉齿在宿主脱离后露出。单独打开寄生壳 GLB 时不会显示这两层。

[闭壳](play-pump.png) · [观察求救](play-observe.png) · [切枪](play-device.png) · [蓄满](play-charged.png) · [落水](play-freed.png) · [起身](recover.jpg) · [撤离](run.jpg) · [泵站环境](gallery-station.png)

在项目根目录用 Node.js 22 运行 `npm run build` 可重新生成两个离线文件。运行 `npm run test:gallery` 检查预览，运行 `npm run test:browser` 检查救援流程和结局。测试通过页面内模拟隔离系统指针锁定。

## 灯具、手轮和工人落水

[拖动查看同机位对比](lighting-compare.html) · [工人撑地](brace.jpg) · [实机短片](rescue.mp4)

灯具的弯管、反光罩和护笼采用三维网格，压纹玻璃和灯芯用着色器模拟。手轮的红漆磨损跟随轮体转动，轮辐在背板上的阴影根据转角近似计算。工人低头时头灯减弱，湿衣和金属扣使用不同的反光强度。

## 左轮和共振仪持枪动作

[第一人称实机](../../dist/Handwork.mp4) · [同一组操作的半速对比](../../dist/Handwork-compare.mp4) · [持枪动作](../../src/pump/weapon-motion.ts)

探索时双手收低。怪物进入前方视野且无遮挡时举枪，短暂移开视线会保持姿势。连续开火时支撑手继续前伸，闪避时把枪收近身体。按住右键后，照门和准星对齐，抑制走动和转身造成的摆动。命中判定始终沿相机射线进行。

共振仪蓄力时左手沿侧轨拉回握把，右腕随后转动。蓄满松开时握把回弹，双臂承受一次反冲，向前稳住机身。蓄力不足时松开，握把复位。转身、走动和闪避会影响手臂，表盘始终留在准星下方。左轮的[换弹动作](../../src/pump/reload-motion.ts)持续 1.23 秒。右腕带动枪身退壳，左手握住装弹器送入新弹。手指松开后空装弹器独立下落，左掌推回弹巢，再回到握把。普通和双排弹巢的[装弹器和弹壳](../../src/pump/reload-props.ts)使用对应的 6 孔和 10 孔排列。换弹完成前切枪会取消装填，保留原有弹量。

## 工人网格

[布线对比](../../dist/Worker-topology.png) · [可编辑的 OBJ 和贴图](../../dist/Worker-retopo-OBJ.zip) · [绑定前的 GLB](worker-retopo.glb)

防护服的腰腹、左右袖和两条裤腿由 7,936 个四边面组成。肩部和胯部补了沿关节变形的三角面，保留头盔、手套和靴子的细节。OBJ 有 21,018 个焊接顶点，另有 26,340 个三角面。导入时保持平滑法线，把 metal-rough.jpg 的绿色通道接粗糙度、蓝色通道接金属度，法线和金属粗糙度贴图按非彩色数据读取。GLB 会拆分 UV 接缝并三角化。游戏及展厅共用带骨骼的版本。

在项目根目录用安装了 NumPy 和 Pillow 的 Python 3.10 或更高版本运行 `python tools/retopo-worker.py`，从原始 worker.glb 重新生成基础模型、贴图和 OBJ 包。再用 Node.js 22 运行 `node tools/rig-worker.mjs` 和 `npm run build`。重新生成会覆盖派生文件，手动修改的 OBJ 请另存。

## 工人动作

[工人模型](worker-rigged.glb) 包含 32 根骨骼、30,696 个顶点的蒙皮权重，以及 Break free、Fall and recover 和 Run 三段动画。起身片段包含加速的前几步，末帧接上 Run 的首帧。原地跑步可循环。根节点在泵站内的移动由游戏控制。

[对比上版和新版动作](../../dist/Push-off-compare.mp4) · [第一人称救援实录](../../dist/Push-off.mp4)

[工人骨架](../../src/pump/worker-rig.ts)将腰椎、上背、胸廓、颈部和左右锁骨分开。手套能握拢，靴子从前掌弯曲。袖子有独立的扭转骨，护肘和护膝随关节弯曲。起身时左手从膝侧绕上来，右手护住刚脱离寄生体的一侧，前两步后恢复摆臂。修改骨架或动画后运行 `node tools/rig-worker.mjs` 重建权重与 GLB 动画，再运行 `npm run build`。

游戏在工人脱离时启动[物理模拟](../../src/pump/worker-dynamics.ts)。Cannon ES 用 15 个刚体和 14 个关节模拟重力、肢体碰撞和着地缓冲，每秒计算 180 步。手套和护膝碰到地面时触发水花。双手撑地后限制向后回弹，屈膝卸力的同时逐渐转入[撑地起身和跑动](../../src/pump/worker-motion.ts)。头灯跟随头盔。起身时提前[选择绕开泵体和立柱的路线](../../src/pump/evacuation.ts)，前脚踩稳后屈膝蹬地，后脚收拢接一个短步。大角度转身分两次落脚完成，随后逐步拉开步幅。转向、加速和落脚会影响上身姿态，脚步声与水纹跟随实际移动距离。水面使用视觉特效，防护服采用双四元数蒙皮。

跑步使用 [DeepMimic 的 humanoid3d_run 动作](https://github.com/xbpeng/DeepMimic/blob/master/data/motions/humanoid3d_run.txt)，作者为 Xue Bin Peng，随附 [MIT 许可](motion/LICENSE)。[转换脚本](../../tools/retarget-run.mjs) 将动捕的关节方向、骨盆高度和脚踝轨迹转到工人坐标系。游戏在[步态代码](../../src/pump/worker-run.ts)中按步幅采样，再对防护服、工靴和地面做适配。

在项目根目录用 Node.js 22 依次运行 `node tools/retarget-run.mjs` 和 `node tools/rig-worker.mjs`，重新生成动捕数据和模型。工具沿网格表面平滑蒙皮权重，并把一次空旷场地的模拟烘进原地动作，供建模软件预览。实机根据场景碰撞重新计算。可对照[原速跟拍](../../dist/Push-off-side.mp4)、[起跑四分之一速回放](../../dist/Push-off-compare.mp4)与[第一人称实机](../../dist/Push-off.mp4)。

## 寄生体受击

[新版开场追击与救援](restoration.mp4) · [旧版音效演示](impact.mp4) · [分项试听](../../dist/sounds.html) · [音效制作和来源](audio/README.md)

左轮先打左侧甲片，再击破右侧肩囊。救出工人后，连续命中空壳，观察口器收缩和倒下入水。普通命中会短暂减慢敌人的动作，攻击计时继续推进。准星的白色短线表示普通命中，琥珀色表示命中肩囊，青色表示共振，橙红色提示危险操作，红色表示击杀。
