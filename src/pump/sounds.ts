import { AudioBus, type Cue } from './audio'
import bank from '../../art/station/audio/bank.json' with { type: 'json' }

const groups: [string, Partial<Record<Cue, string>>][] = [
  [
    '双枪',
    {
      shot: '左轮开火',
      click: '空膛',
      reload: '换弹',
      latch: '弹巢闭合',
      lock: '切换武器',
      charge: '共振蓄力',
      ready: '蓄力完成',
      release: '共振释放',
      save: '救赎成功'
    }
  ],
  [
    '寄生体',
    {
      breath: '潜伏呼吸',
      crawl: '爪足涉水',
      snarl: '空壳嘶吼',
      recoil: '受击闷吼',
      plate: '硬壳受击',
      break: '外囊开裂',
      rupture: '肩囊破裂',
      flesh: '空壳受击',
      growl: '蓄势低吼',
      swing: '钩爪挥击',
      shatter: '空壳崩解'
    }
  ],
  [
    '泵站与行动',
    {
      vent: '通风管道',
      intake: '进水口',
      drip: '滴水回声',
      pipe: '管道震动',
      sink: '空壳沉水',
      splash: '落水',
      step: '涉水脚步',
      hurt: '玩家受伤',
      valve: '阀门启动',
      struggle: '壳内抓挠'
    }
  ]
]
const audio = new AudioBus()
const status = document.querySelector('output')!
const totals = (status.value =
  Object.keys(bank.cues).length + ' 类音效　/　' + Object.values(bank.cues).flat().length + ' 段采样')
let current: HTMLButtonElement | undefined
let timer = 0
function stop() {
  audio.stop()
  clearTimeout(timer)
  current?.setAttribute('aria-pressed', 'false')
  status.value = totals
}
document.getElementById('stop')!.onclick = stop
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') stop()
})
for (const [i, [title, cues]] of groups.entries()) {
  const article = document.createElement('article')
  article.innerHTML = '<h2><b>0' + (i + 1) + '</b>' + title + '</h2>'
  document.querySelector('section')!.append(article)
  for (const cue of Object.keys(cues) as Cue[]) {
    const button = document.createElement('button')
    const versions = bank.cues[cue]
    const label = cues[cue]!
    button.innerHTML =
      label + '<canvas width="256" height="56" aria-hidden="true"></canvas><em>×' + versions.length + '</em>'
    article.append(button)
    const g = button.querySelector('canvas')!.getContext('2d')!
    const data = atob(versions[0])
    const step = Math.floor(data.length / 128)
    g.fillStyle = '#80d7c9'
    for (let j = 0; j < 64; j++) {
      let peak = 0
      for (let k = j * step; k < (j + 1) * step; k++)
        peak = Math.max(peak, Math.abs((data.charCodeAt(2 * k + 1) << 24) >> 24))
      const h = 1 + Math.sqrt(peak / 128) * 26
      g.fillRect(j * 4, 28 - h, 2, h * 2)
    }
    button.onclick = () => {
      stop()
      audio.start()
      audio.play(cue, i === 0 ? undefined : { x: 0, z: 4 })
      current = button
      current.setAttribute('aria-pressed', 'true')
      status.value = '正在播放　' + label
      timer = window.setTimeout(
        () => {
          button.setAttribute('aria-pressed', 'false')
          status.value = '刚刚播放　' + label
        },
        (Math.max(...versions.map((v) => v.length)) * 375) / bank.rate + 200
      )
    }
  }
}
