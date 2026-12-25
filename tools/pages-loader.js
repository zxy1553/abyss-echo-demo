;(async function () {
  const files = PUMP_FILES
  const entry = PUMP_ENTRY
  const status = document.getElementById('status')
  const meter = document.getElementById('meter')
  const retry = document.getElementById('retry')
  const total = Object.values(files).reduce((a, b) => a + b, 0)
  let loaded = 0
  window.pumpAssets = {}
  function update() {
    const pct = Math.floor((loaded / total) * 100)
    status.textContent = '载入泵站　' + pct + '%'
    meter.style.width = pct + '%'
  }
  if (matchMedia('(pointer:coarse) and (hover:none)').matches) {
    status.textContent = '请用电脑浏览器和键鼠打开试玩'
    return
  }
  try {
    update()
    const script = document.createElement('link')
    script.rel = 'preload'
    script.as = 'script'
    script.href = entry
    document.head.append(script)
    const controller = new AbortController()
    await Promise.all(
      Object.entries(files)
        .map(async ([name, size]) => {
          const response = await fetch(name, { signal: controller.signal })
          if (!response.ok) throw Error(name)
          const reader = response.body.getReader()
          const bytes = new Uint8Array(size)
          let offset = 0
          for (;;) {
            const { done, value } = await reader.read()
            if (done) break
            bytes.set(value, offset)
            offset += value.length
            loaded += value.length
            update()
          }
          if (size !== offset) throw Error(name)
          window.pumpAssets[name] = bytes
        })
        .map((p) =>
          p.catch((e) => {
            controller.abort()
            throw e
          })
        )
    )
    status.textContent = '正在启动救援系统…'
    await new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = entry
      s.onload = () => (document.getElementById('start').onclick ? resolve() : reject(Error('startup')))
      s.onerror = reject
      document.body.append(s)
    })
    delete window.pumpAssets
    document.getElementById('loading').hidden = true
    document.querySelector('nav').hidden = false
    document.getElementById('options').hidden = false
  } catch (e) {
    console.error(e)
    status.textContent = '加载中断，请检查网络后重试'
    retry.hidden = false
    retry.onclick = () => location.reload()
  }
})()
