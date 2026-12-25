import { equipped, itemArt } from './kit'
import { rooms, relics, type Room, type Site, type Expedition } from './expedition'
import type { Mission } from './mission'

const icon: Record<Room, string> = {
  pump: 'M4 11 12 4l8 7v9h-6v-6h-4v6H4z',
  hall: 'M2 8q3-4 6 0t6 0 7 0M2 14q3-4 6 0t6 0 7 0M3 19h18',
  ward: 'M4 21V4h16v17M9 4v17M15 4v17',
  aid: 'M9 3v6H3v6h6v6h6v-6h6V9h-6V3z',
  radio: 'M12 9v12M8 21h8M8 13a6 6 0 0 1 0-9M16 4a6 6 0 0 1 0 9M5 16A10 10 0 0 1 5 1M19 1a10 10 0 0 1 0 15',
  boss: 'M2 5l6 6 4-8 4 8 6-6-3 13H5zM6 21h12',
  cache: 'M3 6h18v14H3zM3 12h18M9 10v4h6v-4zM8 6V3h8v3',
  shop: 'M4 8h16l-4-4M20 16H4l4 4',
  shrine: 'M12 2l8 10-8 10-8-10zM12 8v8M9 12h6',
  nest: 'M12 2C7 9 5 10 5 14a7 7 0 0 0 14 0c0-4-2-5-7-12zM9 14q1 4 4 3'
}
const glyph = (id: Room) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icon[id] + '"/></svg>'
const position = (v: number) => 10 + v * 20
function diagram(run: Expedition, current: Room, saved: number, mini: boolean, select?: Room) {
  const nodes = run.sites
  const min = Math.min(...nodes.map((n) => n.x)),
    max = Math.max(...nodes.map((n) => n.x))
  const x = (v: number) => 50 + (v - (min + max) / 2) * (mini ? 21 : 23)
  const y = (v: number) => (mini ? position(v) : 9 + v * 20.5)
  const pipes = nodes
    .map((n) => {
      if (!n.from) return ''
      const from = nodes.find((v) => v.room === n.from)!
      return `<line x1="${x(from.x)}" y1="${y(from.y)}" x2="${x(n.x)}" y2="${y(n.y)}" class="${run.cleared(n.from) ? 'power' : ''}"/>`
    })
    .join('')
  const tags = nodes
    .map((n) => {
      const id = n.room
      const state =
        id === current ? 'here' : run.cleared(id) ? 'done' : run.available(id, saved) ? 'next' : 'locked'
      const tag = mini ? 'i' : 'button'
      return `<${tag} data-room="${id}" class="station ${state} ${select === id ? 'chosen' : ''}" style="left:${x(n.x)}%;top:${y(n.y)}%" ${mini ? '' : 'aria-pressed="' + (select === id) + '" data-x="' + n.x + '" data-y="' + n.y + '"'}>${mini ? '' : '<i>' + glyph(id) + '</i><span>' + rooms[id] + '</span>'}</${tag}>`
    })
    .join('')
  return `<div class="sonar"><svg class="pipes" viewBox="0 0 100 100" preserveAspectRatio="none"><g>${pipes}</g></svg>${tags}</div>`
}
export const drawMini = (run: Expedition, current: Room, saved: number) =>
  '<div class="scope">' +
  diagram(run, current, saved, true) +
  '</div><small><kbd>M</kbd> 地图　<kbd>Tab</kbd> 暂停</small>'
const notes: Record<Room, string> = {
  pump: '救下第一名工人，给一条管线供压。',
  hall: '接通线路台，解锁支路。',
  ward: '两扇门后都有人的轮廓，只有一人还活着。进入时补充弹药并恢复 30 点生命。',
  aid: '寻找最后一名工人，留意身侧的伏击。',
  radio: '上传记录。每救一人，防守时间缩短两秒。',
  boss: '上传引来了另一只冠体。进入后无法返回支路，带齐装备再出发。',
  cache: '从遗留的器械中免费选取一件。',
  shop: '消耗 3 个零件，换取一件装备。',
  nest: '清除三只寄生体，回收 3 个零件，再选一个器官。',
  shrine: '两名幸存者的声音唤醒了这间房。免费选取一个器官。'
}
export function mapView(g: Mission, id: Room) {
  const r = g.run
  const active = r.available(id, g.saved) && g.routing && (!g.needsLoot || id === 'nest')
  const done = r.cleared(id)
  const isReward = id === 'nest' && g.nestWon && !done
  const site = id === 'cache' || id === 'shop' || id === 'shrine' || isReward
  const parent = r.sites.find((s) => s.room === id)!.from
  const state = done
    ? '已完成'
    : !g.routing
      ? '地图查看中　·　返回继续行动'
      : g.needsLoot && id !== 'nest'
        ? '先去孵化池领取器官'
        : parent && !r.cleared(parent)
          ? '先完成' + rooms[parent]
          : id === 'shrine' && g.saved < 2
            ? '需要救出两人　' + g.saved + ' / 2'
            : id === 'shop' && r.state.parts < 3
              ? '还缺 ' + (3 - r.state.parts) + ' 个零件'
              : ''
  let controls = ''
  if (active && site)
    controls = r.offers[id as Site]
      .map(
        (v) =>
          `<button class="organ" data-choose="${v}" ${state ? 'disabled' : ''}>${itemArt(v)}<span><strong>${relics[v][0]}</strong>${relics[v][1]}</span></button>`
      )
      .join('')
  else if (active && ['nest', 'ward', 'boss'].includes(id))
    controls = `<button class="command" id="travel">进入${rooms[id]}　→</button>`
  const supply = g.supply === 'magnum' ? '增压左轮' : g.supply === 'resonance' ? '快速共振' : ''
  const head = isReward
    ? '回收完成'
    : active
      ? site
        ? '选择一件带走'
        : '路线已接通'
      : done
        ? '行动记录'
        : '区域情报'
  return `<section class="desk route">
  <article class="chart">
    <header><small>深海救援局　/　07</small><h2>泵站线路图</h2></header>
    <div class="seal">地下壹层</div>
    <div class="mapbody">${diagram(r, g.room, g.saved, false, id)}</div>
    <div class="mapkey"><span>◉  所在地</span><b>◆  可前往</b><span>✓  已完成</span><span>┄  未接通</span></div>
  </article>
  <aside class="options">
  <div class="resources">生命 <b>${g.health}/${r.maxHP}</b>　零件 <b>${r.state.parts}</b>　获救 <b>${g.saved}/4</b></div>
  <div class="site"><small>${head}</small>
  <h3>${rooms[id]}</h3><p>${isReward ? '选一个器官，同时回收 3 个零件。' : notes[id]}</p>
  ${state ? '<strong class="condition">' + state + '</strong>' : ''}${controls}</div>
  <div class="cargo"><small>随身装备　/　${supply || '未强化'}</small><div>${equipped(r.state.items)}</div></div>
  </aside>
  <div class="mapControls"><span><kbd>↑ ↓ ← →</kbd> 选路　${controls && !state ? '<kbd>Enter</kbd> 查看' : ''}</span><span><kbd>←</kbd> 返回图纸　${site ? '<kbd>↑ ↓</kbd> 选择　' : ''}<kbd>Enter</kbd> 确认</span></div>
  <button class="leave" id="returnMap"><kbd>M</kbd> 返回现场</button></section>`
}
