import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { basename, extname } from 'node:path'

const dir = 'dist/pages'
await mkdir(dir, { recursive: true })
const names = new Set()
async function publish(name, bytes) {
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12)
  const ext = extname(name)
  const url = basename(name, ext) + '-' + hash + ext
  await writeFile(dir + '/' + url, bytes)
  names.add(url)
  return url
}
const manifest = {}
const bundle = await build({
  entryPoints: ['src/pump/main.ts'],
  bundle: true,
  minify: true,
  write: false,
  target: 'es2022',
  format: 'iife',
  legalComments: 'eof',
  plugins: [
    {
      name: 'preloaded-assets',
      setup(b) {
        b.onLoad({ filter: /\.(glb|png)$/ }, async ({ path }) => {
          const data = await readFile(path)
          const url = await publish(basename(path), data)
          manifest[url] = data.length
          return { contents: 'export default window.pumpAssets[' + JSON.stringify(url) + ']', loader: 'js' }
        })
      }
    }
  ]
})
const main = bundle.outputFiles[0].contents
const script = await publish('station.js', main)
const poster = await publish('station.png', await readFile('art/station/helmet.png'))
const css = await readFile('src/pump/ui.css', 'utf8')
const page = await readFile('src/pump/index.html', 'utf8')
const loader = await readFile('tools/pages-loader.js', 'utf8')
const html = page
  .replace('<title>', "<link rel='icon' href='data:,'><title>")
  .replace('/*style*/', () => css.replace('vault.png', poster))
  .replace(
    '<nav>',
    `<div id="loading" role="status" style="margin-top:6vh;color:var(--teal);font-size:16px;letter-spacing:.08em">
 <span id="status">正在连接泵站…</span>
 <div style="width:clamp(222px,19vw,358px);margin-top:14px;height:3px;background:#294344"><div id="meter" style="width:0;height:100%;background:var(--teal)"></div></div>
 <button id="retry" hidden style="padding:14px 0">重新加载</button></div><nav hidden>`
  )
  .replace('id="options"', 'id="options" hidden')
  .replace('/*game*/', () =>
    loader.replace('PUMP_FILES', JSON.stringify(manifest)).replace('PUMP_ENTRY', JSON.stringify(script))
  )
await writeFile(dir + '/index.html', html)
const third = await Promise.all(
  ['NOTICE.md', 'license.md'].map((f) => readFile('node_modules/@babylonjs/core/' + f, 'utf8'))
)
third.push('Cannon ES', await readFile('node_modules/cannon-es/LICENSE', 'utf8'))
third.push(
  'Run motion / DeepMimic — https://github.com/xbpeng/DeepMimic',
  await readFile('art/station/motion/LICENSE', 'utf8')
)
const sounds = (await readFile('art/station/audio/README.md', 'utf8'))
  .split(/\r?\n/)
  .filter((l) => l.startsWith('|'))
await writeFile(
  dir + '/credits.txt',
  [...third, ...sounds, 'Kenney — Impact Sounds, RPG Audio', 'artisticdude — Zombies Sound Pack'].join('\n')
)
names.add('index.html')
names.add('credits.txt')
await writeFile('dist/pages-manifest.json', JSON.stringify([...names].sort(), null, 2))
console.log(
  'Pages files:',
  names.size,
  'Game JS:',
  main.length,
  'Binary files:',
  Object.values(manifest).reduce((a, b) => a + b, 0)
)
