import { safePage, assertVirtualLock } from './safe-page.mjs'
// Simulate positioning and firing in a separate diagnostic bundle, without shipping debugging hooks.
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const source = await readFile('src/pump/main.ts', 'utf8')
const script = (
  await build({
    stdin: {
      loader: 'ts',
      resolveDir: process.cwd() + '/src/pump',
      contents: source + '\nwindow.session=()=>game'
    },
    bundle: true,
    loader: { '.glb': 'binary', '.png': 'binary' },
    write: false
  })
).outputFiles[0].text
const pageText = (await readFile('src/pump/index.html', 'utf8')).replace('/*game*/', () =>
  script.replace(/<\/script/gi, '<\\/script')
)
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader']
})
try {
  const page = await safePage(browser, { viewport: { width: 960, height: 540 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.setContent(pageText)
  await assertVirtualLock(page)
  for (const save of [true, false]) {
    await page.locator('#start').click()
    if (save) {
      await page.keyboard.press('q')
      await page.keyboard.press('Tab')
      const hold = await page.evaluate(() => window.session().opening.time)
      await page.getByRole('button', { name: '继续救援' }).waitFor()
      assert.equal(await page.evaluate(() => window.session().opening.time), hold)
      await page.getByRole('button', { name: '继续救援' }).click()
      await page.evaluate(() => {
        const g = window.session(),
          intro = g.opening
        if (g.rescue || !intro || g.actors[0].model.root.isEnabled()) throw Error('Combat during opening')
        const until = (t) => {
          while (intro.time < t) intro.render(0.05)
        }
        until(5.7)
        if (+document.getElementById('blink').style.opacity < 0.99) throw Error('Missing blackout')
        until(10)
        if (intro.animal.root.isEnabled() || g.pos.y > 1 || g.health !== 100 || g.seconds)
          throw Error('Wrong recovery')
        until(17.02)
        g.prev = performance.now() - 60
        g.frame()
        if (g.opening || g.pos.z !== -8.16 || g.pos.y !== 1.62 || g.view.rotation.z || !g.actors[0].emerge)
          throw Error('No handover')
        const a = g.actors[0]
        while (a.emerge > 0) g.tickActor(a, 0.05)
      })
    } else await page.keyboard.press('Space')
    const result = await page.evaluate((save) => {
      const g = window.session()
      const first = g.actors[0]
      const shell = first.model
      if (save) {
        const spawn = first.pos.clone()
        for (let k = 0; k < 20; k++) g.tickActor(first, 0.05)
        if (spawn.z - first.pos.z < 0.72 || !first.stride || !first.signalTime)
          throw Error('Opening charge or distress signal missing')
        for (let k = 0; k < 95 && g.health === 100; k++) g.tickActor(first, 0.05)
        if (g.health !== 82) throw Error('Opening shell must reach an idle player')
        first.pos.copyFrom(spawn)
        first.gait = first.stride = 0
        g.health = 100
        g.immune = 0
        // Hold the hook's heading past the windup. Both a lateral step and
        // the invulnerable part of a dash must avoid that same swing.
        for (const [x, dash, expected] of [
          [1.8, 0, 100],
          [0, 0.12, 100],
          [0, 0, 82]
        ]) {
          first.cycle = 1.155
          first.attacked = false
          first.wait = 0
          first.yaw = 0
          g.pos.set(x, 1.62, first.pos.z - 2.45)
          g.dashTime = dash
          g.tickActor(first, 0.03)
          if (g.health !== expected) throw Error('Unexpected claw hit at ' + x + ' dash ' + dash)
        }
        first.wait = 0
        first.cycle = 0
        first.attacked = false
        g.health = 100
        g.immune = 0
      }
      const byName = Object.fromEntries(shell.body.getChildMeshes().map((m) => [m.name, m]))
      for (const id of [
        'mantle',
        'gullet',
        'Spine',
        'Hook',
        'Bladder',
        'Sleeve',
        'ValveL',
        'ValveR',
        'LegLF',
        'LegRF',
        'LegLB',
        'LegRB'
      ]) {
        if (!byName[id]?.getTotalVertices()) throw Error('Missing mesh ' + id)
      }
      // Rotate and lunge before aiming, to catch any old world-space shoulder constants.
      for (const angle of [-0.45, 0, 0.46]) {
        first.model.root.rotation.y = angle
        shell.pose(1.3, 0.11, 0.5, 0.65, 0, 0.2, 1.2)
        const sac = shell.sac.computeWorldMatrix(true).getTranslation()
        g.pos.set(first.pos.x - 5.5 * Math.sin(angle), 1.62, first.pos.z - 5.5 * Math.cos(angle))
        if (g.target(sac.subtract(g.pos).normalize()).hit?.part !== 'sac')
          throw Error('Sac misses at yaw ' + angle)
      }
      shell.root.rotation.y = 0
      shell.pose(0, 0, 0, 0, 0, 0, 0)
      if (save) {
        // Verify two real hits on opposite plates, plus a shot into the ceiling.
        g.pos.set(first.pos.x, 1.62, first.pos.z - 6.35)
        g.yaw = 0
        g.pitch = -1.1
        g.fire()
        if (first.flinch || g.hit > 0 || first.rule.hp !== 6) throw Error('False hit on miss')
        for (const side of [-1, 1]) {
          g.yaw = side * 0.106
          g.pitch = 0.05
          g.cd = 0
          g.fire()
          if (g.hit <= 0 || document.getElementById('marker').dataset.kind !== 'shell')
            throw Error(
              'Missing armor hit marker ' + side + ' ' + document.getElementById('marker').dataset.kind
            )
          g.tickActor(first, 0.06)
          if (shell.body.rotation.z * side < 0.04 || shell.body.position.z < 0.09)
            throw Error('Wrong recoil direction')
          for (let k = 0; k < 8; k++) g.tickActor(first, 0.05)
          if (first.flinch <= 0 || Math.abs(shell.body.rotation.z) < 0.018)
            throw Error('Missing weight in the recovery')
          for (let k = 0; k < 9; k++) g.tickActor(first, 0.05)
          const strideRoll = first.gait * 0.036 * Math.sin(first.stride)
          if (first.flinch !== 0 || Math.abs(shell.body.rotation.z - strideRoll) > 0.015)
            throw Error('Recoil did not settle')
        }
        if (first.rule.hp !== 4) throw Error('Unexpected damage from two hits')
      }
      const shot = (i, pulse, part) => {
        const a = g.actors[i]
        g.pos.set(a.pos.x, 1.62, a.pos.z - (g.sentries.includes(a) ? 2.01 : 5.8))
        a.yaw = 0
        a.open = 1
        a.model.root.rotation.y = 0
        g.yaw = 0
        g.pitch = a.skimmer ? Math.atan2(0.9, a.pos.z - g.pos.z) : 0.082
        if (part === 'sac') {
          const dir = a.model.sac.computeWorldMatrix(true).getTranslation().subtract(g.pos).normalize()
          g.yaw = Math.atan2(dir.x, dir.z)
          g.pitch = -Math.asin(dir.y)
        }
        if (part === 'body' && a.rule.occupied) {
          a.worker.pose(1, 1)
          const torso = a.worker.chest.constructor.TransformCoordinates(
            a.worker.chest,
            a.worker.root.computeWorldMatrix(true)
          )
          const aim = torso.subtract(g.pos).normalize()
          g.yaw = Math.atan2(aim.x, aim.z)
          g.pitch = -Math.asin(aim.y)
          if (g.target(aim).hit?.part !== 'person') throw Error('Bent torso occluded by shell')
        }
        g.rescue = pulse
        g.cd = 0
        g.charge = 1
        g.fire()
      }
      const separate = (a) => {
        g.rescue = true
        g.cell.start()
        g.cell.advance(1.2, 1.2)
        g.cell.release()
        g.cd = g.swap = 0
        a.open = 1
        a.stun = 3
        g.pos.set(a.pos.x, 1.62, a.pos.z - (g.bayActors.includes(a) ? 2.1 : 4.6))
        const count = g.saved
        const tick = () => {
          g.t += 0.04
          g.tickActor(a, 0.04)
        }
        tick()
        for (const index of [3, 1, 0, 2]) {
          for (let t = 0; t < 22 && a.rule.bonds[index] < 1; t++) {
            const p = a.restraints.knots[index].root.computeWorldMatrix(true).getTranslation()
            const aim = p.subtract(g.pos).normalize()
            g.yaw = Math.atan2(aim.x, aim.z)
            g.pitch = -Math.asin(aim.y)
            g.stream(0.04)
            tick()
          }
          if (a.rule.bonds[index] !== 1)
            throw Error('Unreachable graft ' + index + ' ' + a.rule.bonds + ' ' + a.rule.phase)
          if (index === 3 && a.freeing) throw Error('One hit released the whole worker')
        }
        if (g.saved !== count || a.rule.outcome !== 'falling') throw Error('Rescue before floor contact')
      }
      const destroyFused = (a) => {
        const i = g.actors.indexOf(a)
        if (a.rule.phase !== 'fused' || a.model.sac.isEnabled() || !a.worker) throw Error('Not fused')
        shot(i, true, 'body')
        if (!a.rule.alive || a.freeing || a.stun <= 0) throw Error('Pulse should only stun')
        g.ammo = 6
        for (let k = 0; k < 4 && a.rule.alive; k++) shot(i, false, 'body')
        if (a.rule.alive) throw Error('Fused survived')
      }
      const feeding = (a) => {
        if (a.rule.phase !== 'feeding' || a.model.sac.isEnabled()) throw Error('Unexpected shoulder')
        if (save) {
          separate(a)
          if (!a.freeing || !a.rule.alive) throw Error('Rescue should start immediately')
          for (let k = 0; k < 38; k++) g.tickActor(a, 0.05)
          if (a.worker.root.parent || a.rule.alive || !a.escape)
            throw Error('Interrupted parasite should collapse')
        } else {
          for (let k = 0; k < 290 && a.rule.occupied; k++) g.tickActor(a, 0.05)
          if (a.rule.outcome !== 'lost' || !a.worker.root.isEnabled()) throw Error('Missing absorption')
          destroyFused(a)
        }
      }
      const prisoner = (i) => {
        if (save) {
          shot(i, false, 'sac')
          if (document.getElementById('marker').dataset.kind !== 'weak') throw Error('No shoulder feedback')
          if (g.actors[i].rule.phase === 'bound') shot(i, false, 'sac')
          const a = g.actors[i]
          if (a.model.sac.isEnabled() || a.rule.phase !== 'exposed') throw Error('Sac did not burst')
          a.model.pose(1, 1, 0, 0, 0, 0, 0)
          const panels = a.model.body.getChildMeshes().filter((m) => m.name.startsWith('Valve'))
          if (panels.length !== 2 || panels.some((m) => Math.abs(m.rotation.y) < 0.7))
            throw Error('Shell did not open')
          separate(a)
          if (!a.worker.root.parent || !a.freeing || a.model.jaw.isEnabled())
            throw Error('Instant detachment')
          const cords = a.model.body.getChildMeshes().filter((m) => m.name === 'graft')
          for (let n = 0; n < 6 && !a.worker.dynamics; n++) {
            g.t += 0.05
            g.tickActor(a, 0.05)
          }
          if (a.rule.outcome !== 'falling') throw Error('Early rescue credit')
          if (cords.some((m) => m.isEnabled())) throw Error('Lingering restraint')
          if (a.worker.root.parent || !a.model.jaw.isEnabled()) throw Error('Miner did not separate')
          const rig = a.worker.dynamics
          if (!rig || rig.landed >= 0) throw Error('Expected physical release before landing')
          const before = a.worker.root.position.clone()
          const height = rig.pivot(14).y
          for (let n = 0; n < 13; n++) g.tickActor(a, 0.05)
          if (a.rule.outcome !== 'saved' || rig.landed <= 0 || !rig.hands.every((t) => t > 0))
            throw Error('Missed landing')
          if (rig.surfaces.has(1)) throw Error('Helmet struck floor')
          const forward = before.z - a.worker.root.position.z
          if (
            a.worker.head.y > 0.72 ||
            a.worker.chest.y > 0.53 ||
            forward < 0.33 ||
            forward > 0.65 ||
            height - rig.pivot(14).y < 0.55
          )
            throw Error('Expected a forward fall onto hands and knees')
          for (let n = 0; n < 27; n++) g.tickActor(a, 0.05)
          if (a.worker.dynamics) throw Error('Solver was not released after recovery')
          if (a.worker.head.y < 1.57) throw Error('Expected worker to stand before retreat')
        } else {
          shot(i, false, 'body')
          shot(i, false, 'body')
        }
        shot(i, true, 'body')
        const dead = g.actors[i]
        if (dead.rule.alive || document.getElementById('marker').dataset.kind !== 'kill')
          throw Error('No kill feedback')
        g.tickActor(dead, 0.06)
        if (dead.model.body.rotation.x < 0.1 || dead.pos.y < 0)
          throw Error('Missing final stagger before sinking')
        for (let k = 0; k < 29; k++) g.tickActor(dead, 0.05)
        if (dead.model.root.isEnabled()) throw Error('Shell did not sink')
      }
      prisoner(0)
      if (g.threat) throw Error('First chamber')
      const side = save ? -5 : 5
      g.pos.set(side, 1.62, -2.6)
      g.use()
      if (g.supply !== (save ? 'resonance' : 'magnum')) throw Error('Wrong supply')
      g.pos.set(-side, 1.62, -2.6)
      g.use()
      if (g.valves.filter(Boolean).length !== 1) throw Error('Valve stacking')
      for (let k = 0; k < 42; k++) g.advance(0.05)
      if (g.gate.position.y < 4 || g.threat) throw Error('Door opened out of sequence')
      g.pos.set(0, 1.62, 3.75)
      g.advance(0.05)
      for (let k = 0; k < 19; k++) for (const a of g.actors.slice(1, 3)) g.tickActor(a, 0.05)
      if (g.actors[1].model.sac.isEnabled() || g.actors[1].worker || !g.actors[1].model.jaw.isEnabled())
        throw Error('Missing empty shell')
      const runner = g.actors[1]
      if (!runner.skimmer || runner.model.root.scaling.y >= 0.6) throw Error('Missing low silhouette')
      const orig = runner.pos.clone()
      const originalPlayer = g.pos.clone()
      for (const [side, expected] of [
        [2.25, 100],
        [0, 82]
      ]) {
        runner.pos.copyFrom(orig)
        runner.wait = runner.cycle = 0
        runner.attacked = false
        g.health = 100
        g.immune = 0
        g.pos.set(orig.x, 1.62, orig.z - 4.8)
        for (let n = 0; n < 15; n++) g.tickActor(runner, 0.05)
        if (Math.abs(orig.z - runner.pos.z) > 0.05 || g.health !== 100) throw Error('Pounce before windup')
        g.pos.x += side
        for (let n = 0; n < 16; n++) g.tickActor(runner, 0.05)
        if (g.health !== expected || runner.pos.z > orig.z - 2.6)
          throw Error('Sidestep test ' + side + ' ' + g.health)
      }
      g.health = 100
      g.immune = 0
      g.pos.copyFrom(originalPlayer)
      runner.pos.copyFrom(orig)
      shot(1, true, 'body')
      if (g.actors[1].rule.alive) throw Error('Empty shell survived')
      feeding(g.actors[2])
      if (!g.done) throw Error('Second encounter')
      g.pos.set(0, 1.62, 12.3)
      g.use()
      if (!g.routing || !g.run.cleared('hall') || g.run.state.parts !== 3)
        throw Error('Missing route selection')
      if (save) {
        if (!g.travel('nest')) throw Error('Nest unavailable')
        for (let i = 0; i < 18; i++) for (const a of g.swarm) if (a.emerge) g.tickActor(a, 0.05)
        for (const a of g.swarm) {
          if (a.rule.phase === 'fused') destroyFused(a)
          else shot(g.actors.indexOf(a), true, 'body')
        }
        if (!g.nestWon) throw Error('Nest still locked')
        if (g.travel('ward') || g.travel('nest')) throw Error('Can abandon unclaimed room')
        if (!g.take('nest', g.run.offers.nest[0])) throw Error('Missing nest reward')
        if (g.take('nest', g.run.offers.nest[1])) throw Error('Duplicate reward')
        if (!g.take('cache', g.run.offers.cache[0])) throw Error('Missing cache')
        if (!g.take('shop', g.run.offers.shop[0]) || g.run.state.parts !== 3) throw Error('Trade')
        if (!g.take('shrine', g.run.offers.shrine[0])) throw Error('No sanctuary')
      }
      if (!g.travel('ward') || !g.transit || g.link) throw Error('Ward unavailable')
      document.getElementById('returnMap').click()
      for (let n = 0; n < 30; n++) g.advance(0.05)
      if (g.zone !== '隔离病区' || g.threat || g.checkpoint.supply !== g.supply || g.ammo !== g.run.rounds)
        throw Error('Missing ward')
      const bay = g.interlock.occupiedBay
      const pick = save ? bay : 1 - bay
      const x = pick === 0 ? -4.95 : 4.95
      g.use()
      if (g.interlock.selected !== undefined) throw Error('Remote door open')
      g.pos.set(x, 1.62, -4.55)
      g.use()
      g.use()
      for (let k = 0; k < 26; k++) g.advance(0.05)
      const host = g.bayActors[bay],
        fused = g.bayActors[1 - bay]
      if (!host.active || fused.active === save || g.doors[2] !== 0) throw Error('Interlock failed')
      if (!save) destroyFused(fused)
      prisoner(g.actors.indexOf(host))
      if (g.zone !== '隔离病区' || g.threat) throw Error('Could not clear ward')
      for (let k = 0; k < 26; k++) g.advance(0.05)
      if (g.doors[2] !== 1 || g.blocks.some((b) => !b.x)) throw Error('Passage obstructed')
      g.pos.set(0, 1.62, 4.2)
      g.advance(0.05)
      if (g.zone !== '急救区' || g.sentries[1].active) throw Error('Emergency room triggers')
      const surface = () => {
        for (let k = 0; k < 18; k++)
          for (const a of [g.patient, ...g.sentries]) if (a.active && a.emerge) g.tickActor(a, 0.05)
      }
      surface()
      destroyFused(g.sentries[0])
      feeding(g.patient)
      if (!g.sentries[1].active || g.done) throw Error('Missing flank attack')
      surface()
      shot(g.actors.indexOf(g.sentries[1]), true, 'body')
      if (!g.done) throw Error('Radio not unlocked')
      g.pos.set(0, 1.62, 12.3)
      g.use()
      if (g.ending || !g.link) throw Error('Bypassed radio defense')
      g.pos.set(0, 1.62, 7)
      g.advance(0.05)
      if (g.link.elapsed) throw Error('Upload out of range')
      g.pos.set(0, 1.62, 12.3)
      for (let n = 0; n < 450 && !g.ending; n++) {
        g.advance(0.05)
        for (const a of g.defenders) {
          if (!a.active || !a.rule.alive) continue
          g.tickActor(a, 0.05)
          if (a.emerge > 0) continue
          const dir = a.pos.subtract(g.pos)
          dir.y += a.skimmer ? 0.72 : 1.1
          dir.normalize()
          g.yaw = Math.atan2(dir.x, dir.z)
          g.pitch = -Math.asin(dir.y)
          g.cd = 0
          g.rescue = true
          g.charge = 1
          g.fire()
          if (a.rule.alive) throw Error('Could not defend from terminal')
        }
      }
      if (g.link.sent !== 4 || !g.link.complete) throw Error('Incomplete defense')
      if (!g.routing || g.ending || !g.run.cleared('radio')) throw Error('Missing final room')
      if (!g.travel('boss')) throw Error('Boss unreachable')
      document.getElementById('returnMap').click()
      const king = g.crown
      for (let n = 0; n < 19; n++) g.tickActor(king, 0.05)
      for (let n = 0; n < 3; n++) shot(g.actors.indexOf(king), true, 'body')
      if (g.molt !== 'armored') throw Error('Missing armor')
      const hp = king.rule.hp
      g.ammo = 6
      shot(g.actors.indexOf(king), false, 'body')
      if (king.rule.hp !== hp) throw Error('Broken armor')
      shot(g.actors.indexOf(king), true, 'body')
      if (g.molt !== 'broken' || !g.guard.active) throw Error('Missing summon')
      for (let n = 0; n < 19; n++) g.tickActor(g.guard, 0.05)
      shot(g.actors.indexOf(g.guard), true, 'body')
      shot(g.actors.indexOf(king), true, 'body')
      if (king.rule.hp !== hp) throw Error('Crown failed to adapt')
      for (let n = 0; n < 10 && king.rule.alive; n++) {
        g.ammo = 6
        shot(g.actors.indexOf(king), false, 'body')
      }
      return [g.saved, g.lost, g.ending]
    }, save)
    console.log('Saved, lost, reached terminal:', result)
    assert.deepEqual(result, save ? [4, 0, true] : [0, 4, true])
    await page.locator('#ok').click()
    await page.locator('#homeBase').click()
  }
  // Even with both survivors' codes a player who stands idle at the radio must lose.
  await page.locator('#start').click()
  await page.keyboard.press('Space')
  const idle = await page.evaluate(() => {
    const g = window.session()
    g.actors[0].active = false
    g.actors[0].rule.outcome = g.actors[2].rule.outcome = 'saved'
    g.health = 42
    g.supply = 'magnum'
    g.enterWard()
    g.wave = 8
    g.pos.set(0, 1.62, 12.1)
    g.use()
    for (let k = 0; k < 400 && !g.ending; k++) {
      g.immune -= 0.05
      g.advance(0.05)
      if (!g.ending) for (const a of g.defenders) g.tickActor(a, 0.05)
    }
    return [g.health, g.link.complete, g.ending]
  })
  console.log('Idle at radio, health, uploaded, ended:', idle)
  assert.deepEqual(idle, [0, false, true])
  await page.getByRole('button', { name: '从隔离病区重试' }).click()
  const resumed = await page.evaluate(() => {
    const g = window.session()
    return [g.zone, g.saved, g.link == null, g.health, g.interlock.selected == null, g.supply, !!g.opening]
  })
  assert.deepEqual(resumed, ['隔离病区', 2, true, 72, true, 'magnum', false])
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
