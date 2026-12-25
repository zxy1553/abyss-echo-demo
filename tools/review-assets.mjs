// Local art review only. Nothing from this entry point is bundled in the game.
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import validator from 'gltf-validator'

const files = process.argv.slice(2)
if (!files.length) files.push('art/station/worker-rigged.glb')
const assets = []
for (const path of files) {
  const bytes = await readFile(path)
  const { issues } = await validator.validateBytes(bytes, { maxIssues: 0 })
  const counts = {}
  for (const { severity, code } of issues.messages) {
    if (severity <= 1) counts[code] = (counts[code] ?? 0) + 1
  }
  console.log(path, issues.numErrors, 'errors,', issues.numWarnings, 'warnings', counts)
  if (issues.numErrors) {
    console.error(issues.messages.find(({ severity }) => severity === 0))
    process.exitCode = 1
  } else {
    assets.push([basename(path), bytes.toString('base64')])
  }
}
if (!process.exitCode) {
  const bundle = await build({
    entryPoints: ['@babylonjs/viewer'],
    write: false,
    bundle: true,
    minify: true,
    format: 'iife',
    legalComments: 'eof'
  })
  const html = (await readFile('tools/review-assets.html', 'utf8'))
    .replace('/*viewer*/', () => bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
    .replace('[] /*models*/', () => JSON.stringify(assets).replaceAll('<', '\\u003c'))
  await mkdir('dist', { recursive: true })
  await writeFile('dist/art-review.html', html)
  console.log('dist/art-review.html')
}
