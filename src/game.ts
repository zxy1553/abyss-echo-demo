export const guns = [
  {
    name: '左轮手枪',
    en: 'Revolver',
    mode: '半自动',
    role: '中远距离 · 精准重击',
    ammo: 6,
    damage: 42,
    pellets: 1,
    delay: 0.36,
    reload: 1.45,
    spread: 0.005
  },
  {
    name: '双管霰弹枪',
    en: 'Double barrel',
    mode: '双管',
    role: '近距离 · 扇形爆发',
    ammo: 2,
    damage: 16,
    pellets: 9,
    delay: 0.32,
    reload: 1.65,
    spread: 0.135
  },
  {
    name: '冲锋枪',
    en: 'Submachine gun',
    mode: '全自动',
    role: '中近距离 · 持续压制',
    ammo: 30,
    damage: 12,
    pellets: 1,
    delay: 0.092,
    reload: 1.75,
    spread: 0.035
  }
]
export const stages = [
  {
    name: '血肉巨兽',
    color: '#ff515b',
    gift: '吸血',
    effect: '命中回复 3 点生命，每次扣动扳机最多回复一次。',
    tell: '躲开血球，阻止巨兽汲取生命。'
  },
  {
    name: '千眼怪物',
    color: '#bf8bff',
    gift: '追踪',
    effect: '弹道会向准星附近的敌人偏转。',
    tell: '追踪光球会转向，利用石柱阻挡。'
  },
  {
    name: '孢子女王',
    color: '#b5ed62',
    gift: '分裂',
    effect: '每颗弹丸命中后分裂出两发次级弹，造成 45% 伤害。',
    tell: '孢子会炸开，留意散开的弹幕。'
  },
  {
    name: '水晶魔像',
    color: '#54e6ff',
    gift: '反弹',
    effect: '撞到墙面或掩体的弹丸能反弹一次。',
    tell: '晶弹能反弹一次，小心身后。'
  },
  { name: '深渊之心', color: '#ff983f', gift: '', effect: '', tell: '核心会轮流施放四种能力。' }
]
export const perks = ['生命上限', '枪械伤害', '移动速度', '换弹速度', '切枪速度', '闪避恢复']
export const bonuses = [10, 5, 3, 6, 10, 8]
export type Profile = { xp: number; assigned: number[] }
export const fresh = (): Profile => ({ xp: 0, assigned: perks.map(() => 0) })
export const level = (p: Profile) => Math.min(50, 1 + Math.floor(p.xp / 100))
export const points = (p: Profile) => level(p) - 1 - p.assigned.reduce((a, b) => a + b, 0)
export function readProfile(s: string | null) {
  try {
    const p = JSON.parse(s || 'null')
    if (
      p &&
      Number.isSafeInteger(p.xp) &&
      p.xp >= 0 &&
      Array.isArray(p.assigned) &&
      p.assigned.length === perks.length &&
      p.assigned.every((v: number) => Number.isInteger(v) && v >= 0 && v <= 10) &&
      points(p) >= 0
    )
      return p as Profile
  } catch {}
  return fresh()
}
export class Weapon {
  slots: number[] = []
  ammo: number
  cooldown = 0
  get spec() {
    return guns[this.id]
  }
  get evolved() {
    return [0, 1, 2].every((i) => this.slots.includes(i))
  }
  constructor(public id: number) {
    this.ammo = this.spec.ammo
  }
}
export class Run {
  weapons: Weapon[]
  current = 0
  stage = 0
  xp = 0
  kills = 0
  switches = 0
  emptySwitches = 0
  reloads = 0
  settled = false
  hp: number
  reload = 0
  swap = 0
  dash = 0
  invulnerable = 0
  get gun() {
    return this.weapons[this.current]
  }
  get maxHp() {
    return 100 + 10 * this.profile.assigned[0]
  }
  scale(i: number) {
    return 1 + (this.profile.assigned[i] * bonuses[i]) / 100
  }
  constructor(
    ids: number[],
    public profile: Profile
  ) {
    this.weapons = ids.map((i) => new Weapon(i))
    this.hp = this.maxHp
  }
  switch() {
    if (this.swap > 0) return
    if (!this.gun.ammo) this.emptySwitches++
    this.switches++
    this.reload = 0
    this.current = 1 - this.current
    this.swap = 0.26 / this.scale(4)
  }
  startReload() {
    if (!this.swap && !this.reload && this.gun.ammo < this.gun.spec.ammo) {
      this.reload = this.gun.spec.reload / this.scale(3)
      this.reloads++
    }
  }
  tick(dt: number) {
    for (const w of this.weapons) w.cooldown = Math.max(0, w.cooldown - dt)
    this.invulnerable = Math.max(0, this.invulnerable - dt)
    this.swap = Math.max(0, this.swap - dt)
    this.dash = Math.max(0, this.dash - dt)
    if (this.reload > 0) {
      this.reload = Math.max(0, this.reload - dt)
      if (!this.reload) this.gun.ammo = this.gun.spec.ammo
    }
  }
  fire() {
    if (this.reload || this.swap || this.gun.cooldown || !this.gun.ammo) return false
    this.gun.ammo--
    this.gun.cooldown = this.gun.spec.delay
    return true
  }
  grant(index: number) {
    const weapon = this.weapons[index]
    if (this.settled || !weapon || weapon.slots.length >= 3 || this.stage >= 4) return false
    weapon.slots.push(this.stage++)
    return true
  }
  settle() {
    if (this.settled) return false
    this.settled = true
    this.profile.xp += this.xp
    return true
  }
}
