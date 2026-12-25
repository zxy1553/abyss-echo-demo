import { safePage, assertVirtualLock } from './safe-page.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling']
})
try {
  const page = await safePage(browser, { viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  page.on('console', (msg) => {
    if (msg.type() !== 'warning') console.log(msg.text().slice(0, 350))
  })
  const snap = async (name) => {
    await page.waitForTimeout(600)
    await page.screenshot({ path: tmpdir() + '/echo-' + name + '.png' })
  }
  await page.goto(pathToFileURL(resolve('dist/armory.html')).href)
  await assertVirtualLock(page)
  await page.waitForTimeout(1000)
  await snap('home')
  assert.equal(await page.locator('.card').count(), 3)
  console.log(await page.locator('body').innerText())
  if (process.argv.includes('--play')) {
    await page.locator('#start').click()
    await page.waitForTimeout(1300)
    await snap('arena')
    assert.ok(await page.locator('#hud').isVisible())
    console.log(await page.locator('body').innerText())
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
