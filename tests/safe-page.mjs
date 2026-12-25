import assert from 'node:assert/strict'

// Never forward pointer lock requests from a headless FPS to the desktop.
// Install in every new realm and also on about:blank for page.setContent().
function virtualPointerLock() {
  let target = null
  const change = (next) => {
    target = next
    queueMicrotask(() => document.dispatchEvent(new Event('pointerlockchange')))
  }
  const request = async function () {
    change(this)
  }
  Object.defineProperty(Element.prototype, 'requestPointerLock', {
    value: request,
    configurable: false,
    writable: false
  })
  Object.defineProperties(Document.prototype, {
    pointerLockElement: { get: () => target, configurable: false },
    exitPointerLock: { value: () => change(null), configurable: false, writable: false }
  })
  Object.defineProperty(window, '__testLock', { value: request })
}
export async function assertVirtualLock(page) {
  // Fail closed before any click, even if navigation or setContent reset the realm.
  assert.ok(
    await page.evaluate(
      () =>
        typeof window.__testLock === 'function' &&
        document.createElement('canvas').requestPointerLock === window.__testLock &&
        document.getElementById('view')?.requestPointerLock === window.__testLock
    ),
    'Missing virtual pointer lock. Refusing to start the game.'
  )
}
export async function safePage(browser, options) {
  const page = await browser.newPage(options)
  await page.addInitScript(virtualPointerLock)
  await page.evaluate(virtualPointerLock)
  return page
}
