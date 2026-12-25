export const rooms = {
  pump: '泵房',
  hall: '进水机厅',
  ward: '隔离病区',
  aid: '急救区',
  radio: '电台',
  boss: '沉钟井',
  cache: '器械库',
  shop: '交换站',
  nest: '孵化池',
  shrine: '回声室'
}
export type Room = keyof typeof rooms
export type Site = 'cache' | 'shop' | 'shrine' | 'nest'
export const relics = {
  drum: ['双排弹巢', '左轮弹量从 6 发增至 10 发。'],
  echo: ['回流腔', '救赎命中后，自动装满左轮。'],
  tendon: ['弹力肌束', '闪避冷却缩短 40%。'],
  marrow: ['吞噬髓质', '左轮击杀恢复 12 点生命。'],
  prism: ['折光棱镜', '蓄力与剥离用时缩短 25%。'],
  frost: ['低温抑制剂', '正在被吞噬的人多争取 6 秒。'],
  heart: ['第二心室', '生命上限增加 30，立即恢复 30 点。'],
  spur: ['棘刺扳机', '左轮射速提高 50%。'],
  shell: ['活性甲片', '每次受击少损失 5 点生命。'],
  link: ['双重神经', '发动共生时，恢复 18 点生命并装满左轮。']
}
export type Relic = keyof typeof relics
export const training = {
  vitality: ['耐受', '每级增加 10 点初始生命'],
  focus: ['专注', '每级缩短 8% 蓄力与剥离用时'],
  sync: ['共生', '每级缩短 2 秒共生冷却']
}
export type Talent = keyof typeof training
export type Profile = { xp: number; levels: Record<Talent, number>; wins: number }
export const fresh = (): Profile => ({ xp: 0, levels: { vitality: 0, focus: 0, sync: 0 }, wins: 0 })
export const storageKey = 'abyss-echo:station:hq:1'
export function profileOf(raw: string | null): Profile {
  const p = fresh()
  try {
    const v = JSON.parse(raw || '{}')
    for (const key of ['xp', 'wins'] as const)
      if (Number.isSafeInteger(v?.[key]) && v[key] >= 0) p[key] = v[key]
    for (const key of Object.keys(training) as Talent[]) {
      const level = v?.levels?.[key]
      if (Number.isInteger(level) && level >= 0 && level <= 3 && level <= points(p)) p.levels[key] = level
    }
  } catch {}
  return p
}
export function points(p: Profile) {
  return Math.floor(p.xp / 4) - Object.values(p.levels).reduce((a, b) => a + b, 0)
}
export function learn(p: Profile, t: Talent) {
  if (points(p) < 1 || p.levels[t] >= 3) return false
  p.levels[t]++
  return true
}
export type NodeInfo = { room: Room; x: number; y: number; from?: Room }
export function network(seed: number): NodeInfo[] {
  const west: Site = seed & 1 ? 'nest' : 'cache'
  const east: Site = west === 'cache' ? 'nest' : 'cache'
  const branch = seed & 2 ? 1 : -1
  return [
    { room: 'pump', x: 2, y: 4 },
    { room: 'hall', x: 2, y: 3, from: 'pump' },
    { room: 'ward', x: 2, y: 2, from: 'hall' },
    { room: 'aid', x: 2, y: 1, from: 'ward' },
    { room: 'radio', x: 2, y: 0, from: 'aid' },
    { room: 'boss', x: 2 + (seed & 4 ? 1 : -1), y: 0, from: 'radio' },
    { room: west, x: 1, y: 3, from: 'hall' },
    { room: east, x: 3, y: 3, from: 'hall' },
    { room: 'shop', x: 2 + 2 * branch, y: 3, from: branch === 1 ? east : west },
    { room: 'shrine', x: 2 - branch, y: 2, from: branch === 1 ? west : east }
  ]
}
export type RunState = { seed: number; cleared: Room[]; items: Relic[]; parts: number }
export class Expedition {
  readonly sites: NodeInfo[]
  readonly offers: Record<Site, Relic[]>
  readonly state: RunState
  constructor(
    readonly levels: Profile['levels'],
    state?: RunState
  ) {
    this.state = state
      ? structuredClone(state)
      : { seed: Math.floor(Math.random() * 0x7fffffff), cleared: [], items: [], parts: 0 }
    let seed = this.state.seed
    this.sites = network(seed)
    const pool = Object.keys(relics) as Relic[]
    const draw = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return pool.splice(Math.floor((seed / 4294967296) * pool.length), 1)[0]
    }
    this.offers = {
      cache: [draw(), draw(), draw()],
      nest: [draw(), draw()],
      shop: [draw(), draw(), draw()],
      shrine: [draw(), draw()]
    }
  }
  cleared(id: Room) {
    return this.state.cleared.includes(id)
  }
  has(id: Relic) {
    return this.state.items.includes(id)
  }
  available(id: Room, saved: number) {
    const n = this.sites.find((a) => a.room === id)!
    return !this.cleared(id) && (!n.from || this.cleared(n.from)) && (id !== 'shrine' || saved >= 2)
  }
  clear(id: Room, parts = 0) {
    if (this.cleared(id)) return false
    this.state.cleared.push(id)
    this.state.parts += parts
    return true
  }
  take(site: Site, item: Relic, saved: number, wonNest: boolean) {
    const price = site === 'shop' ? 3 : 0
    if (
      !this.available(site, saved) ||
      !this.offers[site].includes(item) ||
      this.state.parts < price ||
      (site === 'nest' && !wonNest)
    )
      return false
    this.state.parts -= price
    this.state.items.push(item)
    this.clear(site, site === 'nest' ? 3 : 0)
    return true
  }
  get maxHP() {
    return 100 + 10 * this.levels.vitality + (this.has('heart') ? 30 : 0)
  }
  get rounds() {
    return this.has('drum') ? 10 : 6
  }
  get chargeFactor() {
    return (1 - this.levels.focus * 0.08) * (this.has('prism') ? 0.75 : 1)
  }
  get cooldown() {
    return 14 - 2 * this.levels.sync
  }
  get xp() {
    return this.state.cleared.filter((id) => ['hall', 'ward', 'aid', 'nest', 'radio', 'boss'].includes(id))
      .length
  }
}
