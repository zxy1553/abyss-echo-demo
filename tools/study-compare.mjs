import { readFile, writeFile } from 'node:fs/promises'
const scenes = ['first', 'host', 'loose']
const sets = []
for (const scene of scenes) {
  const urls = []
  for (const variant of ['old', 'new']) {
    const image = await readFile('dist/lab/study-' + variant + '-' + scene + '.jpg')
    urls.push('data:image/jpeg;base64,' + image.toString('base64'))
  }
  sets.push(urls)
}
await writeFile(
  'art/station/intake-comparison.html',
  `<!doctype html><html lang="zh-CN">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>失联泵站 · 战斗画面对比</title>
<style>
*{box-sizing:border-box}
body{margin:0;display:grid;place-items:center;min-height:100svh;background:#04090b;color:#efe8da;font:15px "Microsoft Yahei",sans-serif}
main{width:min(96vw,148vh,1440px);margin:12px auto}
header,footer,nav{display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap}
header{margin-bottom:15px}
h1{font:bold clamp(20px,2.1vw,32px) SimSun,serif;margin:0;letter-spacing:.12em}
nav{gap:8px}
button{font:inherit;font-size:14px;background:none;padding:7px 12px;border:0;border-bottom:2px solid transparent;cursor:pointer;color:#b1c2bf}
button:hover,button[aria-pressed=true]{color:#ffc177;border-color:currentColor}
section{position:relative;aspect-ratio:16/9;--x:40%;isolation:isolate}
img,input{display:block;width:100%;height:100%;position:absolute;inset:0;margin:0}
img{pointer-events:none}
#prev{clip-path:inset(0 calc(100% - var(--x)) 0 0)}
i{position:absolute;left:var(--x);height:100%;width:1px;background:#ffe4aeaa;pointer-events:none}
i:after{content:'‹  ›';white-space:pre;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:#071619cb;color:#ffcd8f;border-radius:50%;border:1px solid;width:36px;line-height:36px;text-align:center;font:500 21px/36px Arial}
input{opacity:0;cursor:ew-resize;touch-action:none}
section:focus-within{outline:1px solid #ffc177}
footer{margin-top:12px;font-size:13px;color:#a0b5b4;gap:8px}
footer b{color:#78dcca}
p{margin:14px 0 0;text-align:center;letter-spacing:.05em;color:#d0dad6;font-size:14px}
@media(max-width:670px){footer{font-size:11px}button{padding:4px}p{font-size:12px;line-height:1.7}}
</style><main>
<header><h1>失联泵站　/　画面对比</h1><nav><button>初遇</button><button>开壳</button><button>空壳</button></nav></header>
<section><img id="next" alt="新版"><img id="prev" alt="原版"><i></i><input type="range" min="0" max="100" value="40" step=".1" aria-label="原版画面占比"></section>
<footer><span>左　原版</span><span>拖动分界线　·　双击居中</span><b>右　新版</b></footer>
<p></p></main>
<script>
const frames=${JSON.stringify(sets)}
const input=document.querySelector('input'),stage=document.querySelector('section')
function slide(){stage.style.setProperty('--x',input.value+'%')}
input.oninput=slide
stage.ondblclick=()=>{input.value=50;slide()}
const buttons=Array.from(document.querySelectorAll('button'))
buttons.forEach((b,i)=>b.onclick=()=>{
 buttons.forEach(x=>x.setAttribute('aria-pressed',String(x===b)))
 document.querySelector('#prev').src=frames[i][0]
 document.querySelector('#next').src=frames[i][1]
 document.querySelector('p').textContent=['先看肩囊能否从两盏工作灯之间跳出来，再看甲壳边缘和水纹。','试着在一秒内找到工人的头、伸出的手和被缠住的躯干。','观察口器周围的轮廓，以及水面与怪物足部的接触。'][i]
})
buttons[0].click()
</script></html>`
)
