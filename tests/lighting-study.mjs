import { safePage, assertVirtualLock } from './safe-page.mjs'
// Simulate positioning and firing in a separate diagnostic bundle, without shipping debugging hooks.
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const source = await readFile('src/pump/main.ts', 'utf8')
const script = (
  await build({
    stdin: {
      loader: 'ts',
      resolveDir: process.cwd() + '/src/pump',
      contents:
        source.replace(
          'engine.runRenderLoop(() => {',
          'engine.runRenderLoop(() => { if (!window.step) return;window.step=false;game.prev=performance.now()-(window.frameTime||16);'
        ) + '\nwindow.session=()=>game'
    },
    bundle: true,
    loader: { '.glb': 'binary', '.png': 'binary' },
    write: false
  })
).outputFiles[0].text
const pageText = (await readFile('src/pump/index.html', 'utf8'))
  .replace('/*style*/', await readFile('src/pump/ui.css', 'utf8'))
  .replace('/*game*/', () => script.replace(/<\/script/gi, '<\\/script'))
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader']
})
try {
  const page = await safePage(browser, { viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route('https://station.test/', (route) =>
    route.fulfill({ body: pageText, contentType: 'text/html' })
  )
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-300))
  })
  await page.addInitScript(() => {
    let s = 85
    Math.random = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
  })
  await page.route('https://station.test/vault.png', (r) =>
    r.fulfill({ path: 'art/station/helmet.png' })
  )
  await page.route('https://station.test/favicon.ico', (r) => r.fulfill({ status: 204 }))
  await page.goto('https://station.test/')
  await assertVirtualLock(page)
  const shot = async (name) =>
    page.screenshot({
      path: 'dist/lab/study-' + (process.argv[2] || 'new') + '-' + name + '.jpg',
      type: 'jpeg',
      quality: 93
    })
  await page.locator('#start').click()
  await page.keyboard.press('Space')
  const frames = async (n) =>
    page.evaluate(async (n) => {
      for (let k = 0; k < n; k++) {
        window.step = true
        while (window.step) await new Promise(requestAnimationFrame)
      }
    }, n)
  if (process.argv[2] === 'clip') {
    const view = page.locator('#view')
    await frames(4)
    await page.waitForTimeout(620)
    await page.evaluate(() => {
      window.frameTime = 1000 / 24
    })
    for (let i = 0; i < 175; i++) {
      await page.evaluate((i) => {
        const g = window.session()
        const a = g.actors[0]
        const mix = (x) => Math.max(0, Math.min(1, x))
        const smooth = (x) => mix(x) ** 2 * (3 - 2 * mix(x))
        const aim = smooth((i - 12) / 14) * (1 - smooth((i - 35) / 16))
        g.yaw = 0.188 * aim
        g.pitch =
          -0.144 * aim +
          0.051 * smooth((i - 35) / 16) +
          0.15 * smooth((i - 109) / 29) -
          0.13 * smooth((i - 144) / 25)
        if (i === 127) console.log(a.rule.outcome)
      }, i)
      if (i === 29 || i === 55) await view.dispatchEvent('mousedown', { button: 0, bubbles: true })
      if (i === 30 || i === 89) await view.dispatchEvent('mouseup', { button: 0, bubbles: true })
      if (i === 43) await page.keyboard.press('q')
      if (i === 143) await page.keyboard.press('q')
      await frames(1)
      await page.screenshot({
        path: 'dist/lab/lookclip/' + String(i).padStart(3, '0') + '.jpg',
        type: 'jpeg',
        quality: 94
      })
      if (i % 30 === 0) console.log(i)
    }
    assert.equal(await page.evaluate(() => window.session().saved), 1)
    assert.deepEqual(errors, [])
  } else {
    await frames(4)
    await page.waitForTimeout(600)
    await frames(3)
    await page.evaluate(() => {
      const g = window.session()
      g.t = 0.38
      g.actors[0].pos.set(0, 0, -1.83)
    })
    await frames(2)
    await shot('first')
    await page.evaluate(() => {
      const g = window.session(),
        a = g.actors[0]
      a.rule.phase = 'exposed'
      a.model.sac.setEnabled(false)
      a.open = 1
      a.pos.z = -2.6
      g.rescue = true
      g.t = 1.15
      g.messageTime = -1
      g.radio('他的手还连着壳。七号，把他拉出来！', 3)
    })
    await frames(2)
    await page.waitForTimeout(700)
    await frames(3)
    await shot('host')
    await page.evaluate(() => {
      const g = window.session(),
        a = g.actors[0]
      a.rule.phase = 'loose'
      a.rule.outcome = 'saved'
      a.worker.root.setEnabled(false)
      a.model.jaw.setEnabled(true)
      a.open = 0.65
      a.pos.z = -3.5
      g.rescue = false
      g.t = 2.54
      g.messageTime = -1
      g.yaw = -0.13
    })
    await frames(2)
    await shot('loose')
    assert.deepEqual(errors, [])
    console.log('Three study frames captured')
  }
} finally {
  await browser.close()
}
