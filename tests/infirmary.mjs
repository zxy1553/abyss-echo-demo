import { chromium } from 'playwright-core'
import { safePage, assertVirtualLock } from './safe-page.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await safePage(browser, { viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(pathToFileURL('dist/index.html').href)
  await assertVirtualLock(page)
  await page.locator('#base').click()
  await page.locator('.recovery img').evaluate((image) => image.decode())
  assert.equal(await page.locator('#unspent').innerText(), '0')
  await page.keyboard.press('Escape')
  await page.evaluate(() =>
    localStorage.setItem(
      'abyss-echo:station:hq:1',
      JSON.stringify({ xp: 18, levels: { vitality: 1, focus: 1, sync: 0 }, wins: 1 })
    )
  )
  await page.reload()
  await assertVirtualLock(page)
  await page.locator('#base').click()
  await page.locator('.recovery img').evaluate((image) => image.decode())
  for (const [width, height] of [
    [1366, 768],
    [960, 540],
    [1024, 768],
    [1920, 1080],
    [2560, 1080],
    [820, 480]
  ]) {
    await page.setViewportSize({ width, height })
    const bounds = await page.locator('.medMenu').boundingBox()
    assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= height, JSON.stringify({ width, height, bounds }))
    if (width === 1366 || width === 960) {
      await page.locator('[data-learn=sync]').hover()
      await page.locator('[data-nerve=sync].lit').waitFor({ state: 'attached' })
      await page.waitForTimeout(720)
      await page.screenshot({ path: 'dist/lab/hq-' + width + '.jpg', quality: 94 })
    }
  }
  await page.locator('[data-learn=sync]').click()
  await page.locator('[data-learn=focus]').click()
  assert.equal(await page.locator('#unspent').innerText(), '0')
  await page.locator('#homeBase').click()
  await page.locator('#start').waitFor()
  assert.deepEqual(errors, [])
  console.log('Offline HQ asset, six viewport sizes, menu, previews, upgrades and Esc passed.')
} finally {
  await browser.close()
}
