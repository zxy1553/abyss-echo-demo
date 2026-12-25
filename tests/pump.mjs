import { safePage, assertVirtualLock } from './safe-page.mjs'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader']
})
try {
  const page = await safePage(browser, { viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e)
    console.log(e)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.log(m.text().slice(-640))
    }
  })
  const snap = async (name) => page.screenshot({ path: tmpdir() + '/echo-' + name + '.png' })
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await assertVirtualLock(page)
  await page.waitForTimeout(320)
  await snap('menu2')
  await page.locator('#start').click()
  await page.locator('#prologue').waitFor({ state: 'visible' })
  assert.equal(await page.locator('#hud').isHidden(), true)
  await page.keyboard.press('Space')
  await page.waitForTimeout(1350)
  await page.locator('#guide[data-stage="sac"] span').waitFor({ state: 'visible' })
  await snap('pump')
  assert.equal(await page.locator('#rounds .shellBase.live').count(), 6)
  assert.equal(await page.locator('#crew .pending').count(), 4)
  assert.equal(await page.locator('#reticle').getAttribute('data-state'), 'shot')
  assert.equal(await page.locator('#lesson').getAttribute('data-step'), '1')
  console.log(await page.locator('body').innerText())
  console.log('Virtual pointer lock:', await page.evaluate(() => !!document.pointerLockElement))
  const turn = async (x, y) =>
    page.evaluate(
      ([dx, dy]) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: dy })),
      [x, y]
    )
  const waitText = async (id, pattern) =>
    page.waitForFunction(
      ([id, pattern]) => document.getElementById(id)?.textContent.includes(pattern),
      [id, pattern],
      { timeout: 18000 }
    )
  await page.waitForTimeout(980)
  await snap('observe')
  await turn(90, -69)
  await page.locator('#view').dispatchEvent('mousedown', { button: 0, bubbles: true })
  await page.locator('#view').dispatchEvent('mouseup', { button: 0, bubbles: true })
  await page.waitForTimeout(650)
  await snap('shot')
  assert.equal(await page.locator('#rounds .shellBase.live').count(), 5)
  assert.notEqual(
    await page.locator('#rounds').evaluate((node) => node.style.getPropertyValue('--turn')),
    '0.000deg'
  )
  console.log(await page.locator('body').innerText())
  await waitText('objective', '切至救赎枪')
  await turn(-90, 69)
  await page.keyboard.press('q')
  await waitText('objective', '逐处震开')
  await page.waitForTimeout(520)
  await snap('device')
  const hold = () => page.locator('#view').dispatchEvent('mousedown', { button: 0, bubbles: true })
  const release = () => page.locator('#view').dispatchEvent('mouseup', { button: 0, bubbles: true })
  assert.equal(await page.locator('#lesson').getAttribute('data-step'), '2')
  const track = async (n) => {
    await page.waitForFunction(
      (n) => {
        const objective = document.getElementById('objective').textContent
        if (!objective.includes(n + ' 处')) return true
        const tag = document.getElementById('guide')
        if (tag.hidden || document.getElementById('reticle').dataset.state === 'ready') return false
        const target = tag.getBoundingClientRect()
        const scale = innerHeight * 0.00225
        document.dispatchEvent(
          new MouseEvent('mousemove', {
            movementX: Math.round(((target.x - innerWidth / 2) / scale) * 0.66),
            movementY: Math.round(((target.y - innerHeight / 2) / scale) * 0.66)
          })
        )
        return false
      },
      n,
      { timeout: 8000 }
    )
  }
  const full = async () => {
    await hold()
    await waitText('amount', '100%')
  }
  await hold()
  await page.waitForTimeout(410)
  assert.match(await page.locator('#amount').innerText(), /^[1-9]\d?%$/)
  assert.match(await page.locator('#weaponHint').innerText(), /正在蓄力/)
  await release()
  await waitText('amount', '0%')
  await full()
  await page.waitForTimeout(300)
  assert.equal(await page.locator('#amount').innerText(), '100%')
  assert.match(await page.locator('#weaponHint').innerText(), /松开左键/)
  assert.match(await page.locator('#objective').innerText(), /4 处/)
  await release()
  await page.waitForFunction(() => document.getElementById('amount').textContent.endsWith('s'))
  await snap('beam')
  await track(4)
  await page.keyboard.press('q')
  await page.waitForTimeout(320)
  await page.keyboard.press('q')
  await page.waitForTimeout(260)
  assert.match(await page.locator('#objective').innerText(), /3 处/)
  assert.equal(await page.locator('#crew .saved').count(), 0)
  await snap('partial')
  await full()
  await release()
  for (const n of [3, 2, 1]) await track(n)
  assert.equal(await page.locator('#crew .saved').count(), 0)
  await waitText('objective', '清除寄生体')
  await snap('freed')
  assert.equal(await page.locator('#crew .saved').count(), 1)
  assert.equal(await page.locator('#guide span').isHidden(), true)
  assert.equal(await page.locator('#lesson').getAttribute('data-step'), '3')
  await page.waitForTimeout(650)
  await snap('recovered')
  await page.keyboard.press('f')
  await full()
  await release()
  await waitText('objective', '阀门')
  await page.waitForFunction(() => document.getElementById('amount').textContent === '0%')
  await page.waitForTimeout(240)
  assert.equal(await page.locator('#amount').innerText(), '0%')
  assert.equal(await page.locator('#lesson').isHidden(), true)
  console.log('Saved first miner, cleared shell via pointer controls')
  await page.keyboard.press('Tab')
  await page.locator('#ok').waitFor({ timeout: 3000 })
  assert.deepEqual(errors, [])
} catch (e) {
  const page = browser.contexts()[0].pages()[0]
  console.log((await page.locator('#hud').innerText()).slice(0, 380))
  await page.screenshot({ path: tmpdir() + '/echo-issue.png' })
  throw e
} finally {
  await browser.close()
}
