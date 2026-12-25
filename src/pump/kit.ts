import face from '../../art/station/porthole.png'
import { instruments } from './instruments'
import { sketch } from './field-sketch'
import desk from '../../art/station/chart-table.png'
import icons from '../../art/station/salvage.png'
import { relics, type Relic } from './expedition'

export function instrumentPanel() {
  const resource = (asset: Uint8Array) =>
    'url(' + URL.createObjectURL(new Blob([new Uint8Array(asset)], { type: 'image/png' })) + ')'
  const theme = document.documentElement.style
  theme.setProperty('--table', resource(desk))
  theme.setProperty('--salvage', resource(icons))
  theme.setProperty('--brass-face', resource(face))
  instruments()
}
const order: Relic[] = [
  'drum',
  'echo',
  'tendon',
  'marrow',
  'prism',
  'frost',
  'heart',
  'spur',
  'shell',
  'link'
]
export function itemArt(code: Relic) {
  const index = order.indexOf(code)
  return `<i aria-hidden="true" class="salvage" style="background-position:${((index % 4) * 100) / 3}% ${[0, 47.2, 93.5][Math.floor(index / 4)]}%"></i>`
}
export function equipped(items: Relic[]) {
  return items.map((k) => `<span class="carried">${itemArt(k)}<span>${relics[k][0]}</span></span>`).join('')
}
export function clockText(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((v) => String(v).padStart(2, '0')).join(' ∶ ')
}
export function manualPage(paused: boolean) {
  const cases = [
    [
      '肩囊发光',
      '用左轮打破肩囊，按 Q 换救赎枪。按住左键蓄满，松开后自动出束 4 秒。逐处震开橙色缠绕。等工人扑倒后再清壳。'
    ],
    ['仍在挣扎', '没有肩囊，直接扫过缠绕点。按 F 压制九米内的寄生体，暂时阻止吞噬。'],
    ['头灯熄灭', '头灯熄灭、四肢垂落，说明宿主已和寄生体融合。用左轮击杀，救赎枪只能让它眩晕。'],
    ['只见牙齿', '空壳里没有活人，两把枪都能清除。低伏的空壳会直线扑来，看到镰爪张开就向侧面闪避。']
  ]
  const keys = [
    ['移动 · 转向', 'WASD / 鼠标'],
    ['开火 · 蓄满松开', '左键'],
    ['瞄准', '按住右键'],
    ['切换双枪', 'Q / 滚轮 / 1、2'],
    ['换弹 · 闪避', 'R / Shift'],
    ['操作设备', 'E'],
    ['共生压制', 'F'],
    ['区域图', 'M'],
    ['跳过开场', '空格'],
    ['音效开关', 'V'],
    ['暂停', 'Tab / Esc']
  ]
  return `<section class="desk handbook"><article class="folio"><small>深海救援局　 /　 外勤须知　07</small><h2>宿主识别手册</h2>
 ${cases.map(([title, body], i) => `<div class="case">${sketch(i)}<div><h3><b>0${i + 1}</b>　${title}</h3><p>${body}</p></div></div>`).join('')}
 <div class="inknote">机厅清场后，按 M 选路。每救一人，电台上传缩短两秒。</div></article>
 <aside class="instructions"><small>第七小队　 /　 F1</small><h3>操作指南</h3>${keys.map(([act, key]) => `<div><span>${act}</span><b>${key}</b></div>`).join('')}</aside>
 <button id="ok" class="leave"><kbd>Esc</kbd>返回${paused ? '暂停菜单' : '标题'}</button></section>`
}
