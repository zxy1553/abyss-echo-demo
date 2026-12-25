import { safePage, assertVirtualLock } from './safe-page.mjs'
import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

// The diagnostic handle exists only in this in-memory test bundle.
const source = await readFile('src/main.ts', 'utf8')
const js = (
  await build({
    stdin: {
      loader: 'ts',
      resolveDir: process.cwd() + '/src',
      contents: source + '\nwindow.inspectRun=()=>({arena,run,phase,profile})'
    },
    bundle: true,
    write: false
  })
).outputFiles[0].text
const html = (await readFile('src/index.html', 'utf8'))
  .replace('/*style*/', await readFile('src/ui.css', 'utf8'))
  .replace('/*game*/', () => js.replace(/<\/script/gi, '<\\/script'))
const balanced = process.argv.includes('--balanced')
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader']
})
try {
  const page = await safePage(browser, { viewport: { width: 1152, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  await page.route('http://127.0.0.1:4173/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: html })
  )
  await page.goto('http://127.0.0.1:4173/')
  await assertVirtualLock(page)
  const state = async (phase) =>
    page.waitForFunction((phase) => window.inspectRun().phase === phase, phase, { timeout: 8000 })
  const snap = async (name) => {
    await page.waitForTimeout(460)
    await page.screenshot({ path: tmpdir() + '/echo-' + name + '.png' })
  }
  await state('home')
  if (!balanced) await page.keyboard.press('3')
  await page.keyboard.press('Enter')
  await state('play')
  await snap('updated')
  console.log('Virtual pointer lock:', await page.evaluate(() => !!document.pointerLockElement))
  await page.locator('#view').dispatchEvent('mousedown', { button: 0, bubbles: true })
  await page.waitForTimeout(260)
  await page.locator('#view').dispatchEvent('mouseup', { button: 0, bubbles: true })
  await page.keyboard.press('q')
  assert.deepEqual(await page.evaluate(() => window.inspectRun().run.weapons.map((w) => w.ammo)), [
    5,
    balanced ? 2 : 30
  ])
  await page.keyboard.press('Tab')
  await state('pause')
  await page.keyboard.press('Tab')
  await state('play')
  await page.keyboard.press('Shift')
  assert.ok(await page.evaluate(() => window.inspectRun().run.dash > 0))
  // Accelerate combat while preserving actual firing, ray intersection and room transitions.
  async function clear() {
    const count = await page.evaluate(() => {
      const { arena: a, run: r } = window.inspectRun()
      const count = a.enemies.length
      for (let k = 0; k < 320 && a.enemies.length > 0; k++) {
        const e = a.enemies[0]
        const p = e.root.position
        a.pos.set(p.x, p.y, p.z - 2.7)
        a.yaw = a.pitch = 0
        r.tick(2)
        if (!r.gun.ammo) {
          r.startReload()
          r.tick(2)
        }
        a.shoot()
        a.removeDead()
      }
      return [count, a.enemies.length]
    })
    assert.ok(count[0] > 0 && count[1] === 0)
  }
  for (let i = 0; i < 4; i++) {
    await clear()
    await page.evaluate(() => window.inspectRun().arena.pos.set(0, 1.64, 14))
    await page.keyboard.press('e')
    assert.ok(await page.evaluate(() => window.inspectRun().arena.boss))
    if (i === 0) await snap('boss')
    await clear()
    await state('reward')
    if (balanced && i % 2 === 1) await page.locator('.reward .card').nth(1).click()
    if (i === 2) await snap('reward')
    await page.locator('#confirm').click()
    await state('play')
    if (i === 2) await snap('evolved')
    console.log(
      'stage',
      i + 1,
      await page.evaluate(() => window.inspectRun().run.weapons.map((w) => w.slots))
    )
  }
  assert.equal(await page.evaluate(() => window.inspectRun().run.weapons[0].evolved), !balanced)
  assert.deepEqual(
    await page.evaluate(() => window.inspectRun().run.weapons.map((w) => w.slots.length)),
    balanced ? [2, 2] : [3, 1]
  )
  await snap('final')
  await clear()
  await state('end')
  const xp = await page.evaluate(() => window.inspectRun().profile.xp)
  assert.ok(xp > 400)
  await page.reload()
  await assertVirtualLock(page)
  await state('home')
  assert.equal(await page.evaluate(() => window.inspectRun().profile.xp), xp)
  await page.locator('#stats').click()
  await page.locator('#plus0').click()
  await page.locator('#back').click()
  await page.locator('#start').click()
  await state('play')
  assert.ok(
    await page.evaluate(() => {
      const r = window.inspectRun().run
      return r.hp === 110 && r.weapons.every((w) => !w.slots.length)
    })
  )
  await page.evaluate(() => {
    const { arena: a, run: r } = window.inspectRun()
    r.invulnerable = 0
    r.xp = 12
    a.damage(150)
  })
  await state('end')
  await page.reload()
  await assertVirtualLock(page)
  await state('home')
  assert.equal(await page.evaluate(() => window.inspectRun().profile.xp), xp + 12)
  console.log('Victory, reload, permanent stats, death and refresh passed. XP:', xp + 12)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
