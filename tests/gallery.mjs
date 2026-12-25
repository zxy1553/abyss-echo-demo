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
  const page = await safePage(browser, { viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-350))
  })
  await page.goto(pathToFileURL(resolve('dist/assets.html')).href)
  await assertVirtualLock(page)
  for (const [i, name] of ['worker', 'revolver', 'resonator', 'station'].entries()) {
    await page.locator('nav button').nth(i).click()
    await page.waitForTimeout(1150)
    assert.equal(await page.locator('nav button').nth(i).getAttribute('aria-pressed'), 'true')
    await page.screenshot({ path: tmpdir() + '/echo-gallery-' + name + '.png' })
    await page.locator('#action').click()
    await page.waitForTimeout(350)
    assert.equal(await page.evaluate(() => document.pointerLockElement === null), true)
    console.log('Checked', name)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
