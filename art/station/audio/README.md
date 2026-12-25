# 失联泵站音效

[怪物逼近，12 秒](../approach.mp4) · [破囊与救赎，15 秒](../impact.mp4) · [立体声试听](combat.mp3) · [壳内抓挠，三种变化](struggle.mp3) · [分项试听](../../../dist/sounds.html)

游戏包含 30 类共 53 段声音，全部打包在离线页面内。通风和进水口各自循环，滴水与管道震动间隔出现。转动视角和走近声源会改变左右声像与音量。仅在游玩期间启用环境声，M 键切换静音，无背景音乐。

工人从壳缝伸手时，会听见抓挠、衣袖摩擦和微弱的吸气声。三种采样交替出现，间隔不固定，外壳打开后停止。

按住救赎枪时玻璃共鸣持续播放，松手即停。每处缠绕断开时响起撕裂声，工人扑倒在水里后才会出现救援成功的共鸣和吸气声。寄生体有呼吸、移动、受击、蓄势、挥击和死亡声音。试听页每次播放一个片段，环境声只播放一遍。

## 构建

常规构建只需仓库中的 bank.json 和 Node.js 22。执行 `npm run build` 即可打包。bank.json 存储 32 kHz 单声道、16 位小端 PCM。替换源素材时，在项目根目录运行 `python tools/pump-sound.py` 后重新构建。需要 NumPy、SciPy、FFmpeg。编辑步骤包含截取、叠层、调速、滤波、反向、淡化、软削峰和响度调整。

## 采样来源

以下源页面的许可均标为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。Freesound 采用页面对应的高质量 MP3 预览，重制时在 dist/lab/sfx 下按数字编号保存为 .mp3。游戏及视频只使用处理后的混音。

| 编号 | 作品 | 作者 |
|---|---|---|
| 185515 | [Air compressor valve](https://freesound.org/people/soneproject/sounds/185515/) | soneproject |
| 222523 | [Deep Monster Growl](https://freesound.org/people/uagadugu/sounds/222523/) | uagadugu |
| 240698 | [Revolver Cocking.wav](https://freesound.org/people/ajoyce86/sounds/240698/) | ajoyce86 |
| 265582 | [Footsteps Water 01](https://freesound.org/people/aglinder/sounds/265582/) | aglinder |
| 328816 | [blood and guts 2.wav](https://freesound.org/people/SAMAMM101/sounds/328816/) | SAMAMM101 |
| 402790 | [Cocking a revolver](https://freesound.org/people/acidsnowflake/sounds/402790/) | acidsnowflake |
| 404829 | [Water splash](https://freesound.org/people/nilbul/sounds/404829/) | nilbul |
| 453362 | [metal shop hoist chains thick rattle pull on track slow softer.flac](https://freesound.org/people/kyles/sounds/453362/) | kyles |
| 500912 | [Squish impact](https://freesound.org/people/Bertsz/sounds/500912/) | Bertsz |
| 583348 | [Rock Splash](https://freesound.org/people/Fission9/sounds/583348/) | Fission9 |
| 594382 | [Branch Cracking.wav](https://freesound.org/people/Elandre01/sounds/594382/) | Elandre01 |
| 621660 | [Beast Roar](https://freesound.org/people/fennelliott/sounds/621660/) | fennelliott |
| 621977 | [Multiple Bones Cracking](https://freesound.org/people/rydra_wong/sounds/621977/) | rydra_wong |
| 683175 | [357 Magnum Revolver Gunshot with Tail](https://freesound.org/people/Shark_Anthony/sounds/683175/) | Shark_Anthony |
| 687398 | [9mm _Gunshot.mp3](https://freesound.org/people/ONgiaunbg/sounds/687398/) | ONgiaunbg |
| 760469 | [Revolver and Shotgun sounds](https://freesound.org/people/steprock/sounds/760469/) | steprock |
| 861370 | [Splashing Stomps Impacts Shallow Water](https://freesound.org/people/ChristopherJngs/sounds/861370/) | ChristopherJngs |

另外叠加了 Kenney 的 [Impact Sounds](https://kenney.nl/assets/impact-sounds) 和 [RPG Audio](https://kenney.nl/assets/rpg-audio) 中的击打、机关、布料、皮革及门轴声。使用 [开源镜像的来源清单](https://github.com/Mcamento8/open-game-sfx-index/blob/main/SOURCES.md) 对照，重制用[镜像压缩包](https://codeload.github.com/Mcamento8/open-game-sfx-index/zip/refs/heads/main)保存在 dist/lab/sfx/source.zip。

新增的吸气、呼吸和受击声音用 artisticdude 的 [Zombies Sound Pack](https://opengameart.org/content/zombies-sound-pack) 中 zombie-19.wav 和 zombie-20.wav 与上表素材混合。通风声由滤波噪声和机械录音混合而成，水流由水花录音和滤波噪声交叠合成，玻璃共鸣通过多组共振滤波器生成。

使用的 OGG 文件为 impactSoft_heavy_001、impactPlate_heavy_000、impactPunch_heavy_002、impactWood_heavy_001、impactBell_heavy_000、impactPlate_medium_003、metalLatch、creak1、cloth2、cloth3、handleSmallLeather2。
