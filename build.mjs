import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createServer } from 'node:http'
async function pack(legacy = false, gallery = false) {
  const base = legacy ? 'src' : 'src/pump'
  const bundle = await build({
    entryPoints: [base + (gallery ? '/gallery.ts' : '/main.ts')],
    write: false,
    bundle: true,
    loader: { '.glb': 'binary', '.png': 'binary' },
    minify: true,
    target: 'es2022',
    format: 'iife',
    legalComments: 'eof'
  })
  const script = () => bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
  await mkdir('dist', { recursive: true })
  if (gallery) {
    const html = (await readFile(base + '/gallery.html', 'utf8')).replace('/*game*/', script)
    await writeFile('dist/assets.html', html)
    return html
  }
  const [page, css, image] = await Promise.all([
    readFile(base + '/index.html', 'utf8'),
    readFile(base + '/ui.css', 'utf8'),
    readFile(legacy ? 'art/vault.png' : 'art/station/helmet.png')
  ])
  const html = page
    .replace('/*style*/', () => css.replace('vault.png', 'data:image/png;base64,' + image.toString('base64')))
    .replace('/*game*/', script)
  await writeFile(legacy ? 'dist/armory.html' : 'dist/index.html', html)
  return html
}
async function soundPreview() {
  const { outputFiles } = await build({
    entryPoints: ['src/pump/sounds.ts'],
    bundle: true,
    minify: true,
    write: false,
    target: 'es2022'
  })
  const html = await readFile('src/pump/sounds.html', 'utf8')
  await mkdir('dist', { recursive: true })
  await writeFile(
    'dist/sounds.html',
    html.replace('/*game*/', () => outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
  )
}
await Promise.all([pack(), pack(true), pack(false, true), soundPreview()])
if (process.argv.includes('--serve')) {
  createServer(async (req, res) => {
    if (req.url === '/favicon.ico') return res.writeHead(204).end()
    try {
      const html = await pack(req.url === '/armory.html', req.url === '/assets.html')
      res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Cache-Control': 'no-store' }).end(html)
    } catch (e) {
      res.writeHead(500).end(String(e))
    }
  }).listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173'))
}
