const fs=require('node:fs'),path=require('node:path'),es=require('esbuild');
const dir='art/shell-lab/',libs=path.resolve('dist/lab/web/node_modules');
const js=es.buildSync({entryPoints:['tools/shell-lab/viewer.js'],nodePaths:[libs],bundle:true,minify:true,write:false,legalComments:'inline'}).outputFiles[0].text;
const files=[['三谦 · 混元 3.6','shell'],['混元 2mv · 单图','one-lite'],['混元 2mv · 三图','three-lite'],['PartCrafter · 六件','parts-lite']];
const assets=files.filter(([,f])=>fs.existsSync(dir+f+'.glb')).map(([label,f])=>[label,fs.readFileSync(dir+f+'.glb').toString('base64')]);
const lic=fs.readFileSync(path.join(libs,'three/LICENSE'),'utf8');
fs.writeFileSync(dir+'preview.html',`<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>深渊回响 · 寄生体试模</title>
<style>
*{box-sizing:border-box}body{margin:0;overflow:hidden;background:radial-gradient(ellipse at 50% 42%,#293844,#0e151b 72%);color:#f4e6d1;font:14px/1.5 "Microsoft YaHei",sans-serif;display:flex;flex-direction:column;height:100dvh}
header,footer,nav,section{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap}header,footer{padding:18px 3vw;justify-content:space-between}header{border-bottom:1px solid #ffffff17}h1{font-size:19px;letter-spacing:2px;margin:0}small,aside{color:#99afbd;font-size:13px}main{flex:1;min-height:0;position:relative}canvas{display:block;position:absolute;cursor:grab}button{font:inherit;cursor:pointer;color:#dce5e9;border:1px solid #455561;background:#17232b;border-radius:6px;padding:7px 13px}button.on,button:hover{color:#ffcb85;border-color:#e09b47;background:#342c23}input{vertical-align:middle;accent-color:#eeaa54}footer{background:#10171d;border-top:1px solid #ffffff17}label{cursor:pointer}aside{text-align:center;padding:6px}section{gap:6px}
</style><body><header><h1>深渊回响　/　寄生体</h1><nav></nav><small></small></header><main></main><aside>按住左键旋转 · 滚轮缩放 · 切换模型保留观察角度</aside>
<footer><section><button data-angle="0">正面</button><button data-angle="90">侧面</button><button data-angle="180">背面</button><button data-angle="-90">另一侧</button></section><button id="sheet">导出三视图</button><label id="split" hidden>分离部件 <input id="exp" type="range" min="0" max="100" value="0"></label><label><input id="clay" type="checkbox"> 统一白模</label></footer>
<!-- ${lic} --><script>const assets=${JSON.stringify(assets)};${js.replace(/<\/script/gi,'<\\/script')}</script></body></html>`);

