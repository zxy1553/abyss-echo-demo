import { safePage, assertVirtualLock } from './safe-page.mjs'
// Simulate positioning and firing in a separate diagnostic bundle, without shipping debugging hooks.
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { readFile, writeFile, unlink } from 'node:fs/promises'
import assert from 'node:assert/strict'
const source = await readFile('src/pump/main.ts', 'utf8')
const script = (
  await build({
    stdin: {
      loader: 'ts',
      resolveDir: process.cwd() + '/src/pump',
      contents: source + '\nwindow.session=()=>game;window.debrief=finish'
    },
    bundle: true,
    loader: { '.glb': 'binary', '.png': 'binary' },
    write: false
  })
).outputFiles[0].text
const pageText = (await readFile('src/pump/index.html', 'utf8'))
  .replace('/*style*/', await readFile('src/pump/ui.css', 'utf8'))
  .replace('/*game*/', () => script.replace(/<\/script/gi, '<\\/script'))
const diagnostic = 'dist/lab/floor-diagnostic-' + process.pid + '.html'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader']
})
try {
  const page = await safePage(browser, { viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await writeFile(diagnostic, pageText.replace('vault.png', '../../art/station/helmet.png'))
  await page.goto(pathToFileURL(diagnostic).href)
  await assertVirtualLock(page)
  const shot = async (name) =>
    page.screenshot({ path: 'dist/lab/floor-' + name + '.jpg', type: 'jpeg', quality: 93 })
  await shot('title')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await page.locator('.handbook').waitFor()
  await shot('manual')
  await page.keyboard.press('Escape')
  await page.locator('#start').click()
  await page.keyboard.press('Space')
  await page.locator('#guide span').waitFor()
  await shot('first')
  assert.deepEqual(
    await page.evaluate(() => window.session().hands.s.skeletons.map((s) => s.bones.length)),
    [17, 17]
  )
  await page.keyboard.press('Tab')
  await page.locator('.halt').waitFor()
  await shot('pause')
  await page.locator('#book').click()
  await page.keyboard.press('Escape')
  await page.locator('.halt').waitFor()
  await page.keyboard.press('Enter')
  for (const [width, height] of [
    [960, 540],
    [820, 480],
    [1920, 1080],
    [1280, 720]
  ]) {
    await page.setViewportSize({ width, height })
    const bounds = await page.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect()
      const radio = rect('#radio'),
        life = rect('.life'),
        ammo = rect('.ammo')
      return [
        rect('#skill').left > rect('.gauge').right,
        rect('#cool').top >= rect('#skill').bottom,
        life.x > 0,
        ammo.right <= innerWidth,
        radio.left >= life.right,
        radio.right <= ammo.left,
        rect('.mission').right < rect('#mini').left
      ]
    })
    if (width === 820) await shot('compact')
    assert.ok(bounds.every(Boolean), JSON.stringify({ width, height, bounds }))
  }
  await page.evaluate(() => {
    const g = window.session()
    g.health = 22
    g.ammo = 3
  })
  await page.waitForFunction(() => document.querySelector('.gauge').dataset.low === 'yes')
  await page.keyboard.press('r')
  await page.waitForFunction(() => document.getElementById('reticle').dataset.state === 'reload')
  await page.waitForFunction(() => document.querySelectorAll('.shellBase.live').length === 6)
  await page.evaluate(() => {
    window.session().health = 100
  })
  await page.keyboard.press('f')
  await page.waitForFunction(() => document.getElementById('skill').dataset.cooling === 'yes')
  assert.ok(await page.evaluate(() => window.session().callCooldown > 10))
  await page.keyboard.press('m')
  await page.locator('#returnMap').waitFor()
  assert.equal(await page.locator('#travel').count(), 0)
  await page.keyboard.press('m')
  await page.evaluate(() => {
    const g = window.session()
    g.actors[0].active = false
    g.actors[0].rule.outcome = g.actors[2].rule.outcome = 'saved'
    g.run.clear('pump', 1)
    g.supply = 'resonance'
    g.wave = 2
    g.clearRoom()
  })
  await page.keyboard.press('m')
  await page.locator('[data-choose]').first().waitFor()
  await shot('map')
  const right = (await page.locator('#dialog [data-room=cache]').getAttribute('data-x')) === '1'
  await page.keyboard.press(right ? 'ArrowRight' : 'ArrowLeft')
  assert.equal(await page.locator('.chart .chosen').getAttribute('data-room'), 'hall')
  await page.keyboard.press(right ? 'ArrowLeft' : 'ArrowRight')
  assert.equal(await page.locator('.chart .chosen').getAttribute('data-room'), 'cache')
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  assert.equal(
    await page
      .locator('[data-choose]')
      .nth(1)
      .evaluate((b) => b === document.activeElement),
    true
  )
  await page.keyboard.press('Enter')
  await page.waitForTimeout(700)
  await shot('taken')
  assert.equal(await page.evaluate(() => window.session().run.state.items.length), 1)
  await page.locator('#dialog [data-room=nest]').click()
  await page.keyboard.press('Enter')
  assert.ok(await page.locator('#travel').evaluate((b) => b === document.activeElement))
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.session().swarm[0].emerge === 0)
  await shot('nest')
  await page.evaluate(() => {
    const g = window.session()
    g.hideRooms()
    g.wave = 12
    g.location = 'radio'
    g.run.clear('radio')
    g.run.clear('ward')
    g.run.clear('aid')
  })
  await page.keyboard.press('m')
  await page.locator('#dialog [data-room=boss]').click()
  await page.locator('#travel').click()
  await page.waitForFunction(() => window.session().crown.emerge === 0)
  await page.waitForFunction(() => window.session().crown.pos.z < 1)
  await shot('boss')
  await page.evaluate(() => {
    const g = window.session()
    g.health = 1
    g.immune = 0
    g.hurt()
  })
  await shot('death')
  await page.locator('#back').click()
  await page.locator('[data-learn=vitality]').click()
  await page.locator('.recovery img').evaluate((img) => img.decode())
  await page.mouse.move(4, 5)
  await page.waitForTimeout(650)
  await shot('base')
  await page.reload()
  await assertVirtualLock(page)
  await page.locator('#base').click()
  assert.match(await page.locator('[data-learn=vitality]').innerText(), /1 \/ 3/)
  await page.locator('#depart').click()
  assert.deepEqual(
    await page.evaluate(() => [
      window.session().health,
      window.session().run.state.items.length,
      window.session().run.state.parts
    ]),
    [110, 0, 0]
  )
  await page.evaluate(() => {
    const g = window.session()
    g.link = { duration: 12 }
    g.supply = 'resonance'
    window.debrief(true)
  })
  await shot('report')
  const record = await page.locator('.record').boundingBox()
  assert.ok(record.y + record.height < 650)
  console.log('Map lock, F, loot, side encounter, arena, settlement, persistence and new run verified')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await unlink(diagnostic)
}
