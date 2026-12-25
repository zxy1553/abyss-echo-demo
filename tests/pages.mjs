import { safePage, assertVirtualLock } from './safe-page.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import assert from 'node:assert/strict'
const allowed = new Set(JSON.parse(await readFile('dist/pages-manifest.json', 'utf8')))
const prefix = '/abyss-echo-demo/'
const server = createServer(async (req, res) => {
  if (req.url === '/favicon.ico') return res.writeHead(204).end()
  const name = req.url.slice(prefix.length) || 'index.html'
  if (!req.url.startsWith(prefix) || !allowed.has(name)) return res.writeHead(404).end()
  const bytes = await readFile('dist/pages/' + name)
  res
    .writeHead(200, {
      'Content-Type':
        { '.js': 'application/javascript', '.html': 'text/html; charset=utf-8', '.png': 'image/png' }[
          extname(name)
        ] || 'application/octet-stream'
    })
    .end(bytes)
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader']
})
try {
  const page = await safePage(browser, { viewport: { width: 1100, height: 650 } })
  const errors = []
  page.on('response', (r) => {
    if (!r.ok()) console.log(r.status(), r.url().slice(0, 140))
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('favicon')) console.log(m.text().slice(-140))
  })
  await page.goto('http://127.0.0.1:' + server.address().port + prefix)
  await assertVirtualLock(page)
  await page.locator('#base').click({ timeout: 20000 })
  await page.locator('.recovery img').evaluate((img) => img.decode())
  await page.locator('#homeBase').click()
  await page.locator('#start').click({ timeout: 20000 })
  await page.locator('#prologue').waitFor({ state: 'visible' })
  await page.keyboard.press('Space')
  await page.locator('#hud').waitFor({ state: 'visible' })
  await page.waitForFunction(() => document.getElementById('objective').textContent.length > 1)
  console.log(await page.title(), await page.locator('#objective').innerText())
  await page.keyboard.press('Tab')
  await page.locator('#ok').waitFor({ state: 'visible' })
  assert.equal(await page.evaluate(() => document.pointerLockElement === null), true)
  assert.deepEqual(errors, [])
  console.log('Pages build path, startup and pause passed')
} finally {
  await browser.close()
  server.close()
}
