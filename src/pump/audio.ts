import bank from '../../art/station/audio/bank.json' with { type: 'json' }

export type Cue = keyof typeof bank.cues
type Voice = { source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode; at?: Position }
type Position = { x: number; z: number }

// Short stereo reflections off concrete and pipework, with a darker diffuse tail.
// Only incoming sound excites this impulse. There is no ambient loop.
function room(c: AudioContext) {
  const ir = c.createBuffer(2, Math.round(c.sampleRate * 1.32), c.sampleRate)
  for (let side = 0; side < 2; side++) {
    const data = ir.getChannelData(side)
    let low = 0
    for (let i = Math.round(0.031 * c.sampleRate); i < data.length; i++) {
      low += (Math.random() * 2 - 1 - low) * 0.26
      data[i] = low * Math.exp((-5.37 * i) / c.sampleRate) * 0.025 * Math.sqrt(48000 / c.sampleRate)
    }
    for (const [time, amp] of [
      [0.017, 0.27],
      [0.034, -0.19],
      [0.053, 0.16],
      [0.087, -0.13],
      [0.125, 0.085]
    ]) {
      data[Math.round(c.sampleRate * (time + side * 0.0037))] += amp
    }
  }
  const verb = c.createConvolver()
  verb.normalize = false
  verb.buffer = ir
  return verb
}

export class AudioBus {
  private ctx?: AudioContext
  private master?: GainNode
  private verb?: ConvolverNode
  private samples = new Map<Cue, AudioBuffer[]>()
  private last = new Map<Cue, number>()
  private active = new Map<Voice, Cue>()
  private nextDrip = 2.24
  private nextPipe = 5.3
  private spatialUpdate = 0
  private listener = { x: 0, z: 0, yaw: 0 }
  muted = false
  start() {
    if (!window.AudioContext) return
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    const c = (this.ctx = new AudioContext())
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -5
    limiter.knee.value = 4
    limiter.ratio.value = 6
    limiter.attack.value = 0.002
    limiter.release.value = 0.16
    this.master = c.createGain()
    this.master.gain.value = this.muted ? 0 : 0.57
    this.master.connect(limiter).connect(c.destination)
    this.verb = room(c)
    this.verb.connect(this.master)
    // Unpack PCM synchronously on first input so no startup cue races a decode.
    for (const cue of Object.keys(bank.cues) as Cue[]) {
      this.samples.set(
        cue,
        bank.cues[cue].map((data) => {
          const bytes = atob(data)
          const buf = c.createBuffer(1, bytes.length / 2, bank.rate)
          const dst = buf.getChannelData(0)
          for (let i = 0; i < dst.length; i++) {
            const v = bytes.charCodeAt(i * 2) | (bytes.charCodeAt(i * 2 + 1) << 8)
            dst[i] = ((v << 16) >> 16) / 32768
          }
          return buf
        })
      )
    }
  }
  listen(at: Position, yaw: number) {
    this.listener = { x: at.x, z: at.z, yaw }
  }
  // Only called from the running level. Preview buttons still play a single pass.
  station(dt: number, wave: number) {
    if (!this.ctx || this.muted) return
    const t = this.ctx.currentTime
    const update = t >= this.spatialUpdate
    if (update) this.spatialUpdate = t + 0.045
    let vent = false,
      intake = false
    for (const [voice, cue] of this.active) {
      if (voice.source.loop) {
        if (cue === 'vent') vent = true
        if (cue === 'intake') intake = true
      }
      if (update && voice.at) this.position(voice, true, wave)
    }
    if (!vent) this.emit('vent', { x: -6.3, z: -2 }, true)
    if (!intake) this.emit('intake', { x: 4, z: 8.3 }, true)
    this.nextDrip -= dt
    this.nextPipe -= dt
    if (this.nextDrip <= 0) {
      this.nextDrip = 1.84 + Math.random() * 3.68
      this.play('drip', { x: Math.random() * 13 - 6.5, z: this.listener.z + Math.random() * 10 - 4 })
    }
    if (this.nextPipe <= 0) {
      this.nextPipe = 6.5 + Math.random() * 7.3
      this.play('pipe', { x: Math.random() < 0.5 ? -5 : 5, z: 1 })
    }
  }
  private position(voice: Voice, smooth: boolean, wave = 0) {
    const { x, z, yaw } = this.listener
    const dx = voice.at!.x - x,
      dz = voice.at!.z - z
    const distance = Math.hypot(dx, dz)
    const bed = voice.source.loop
    const pan = ((bed ? 0.48 : 0.77) * (dx * Math.cos(yaw) - dz * Math.sin(yaw))) / Math.max(1, distance)
    const volume = bed
      ? 0.23 + 0.27 / (1 + distance * 0.18) + 0.045 * Math.min(wave, 2)
      : 1 / (1 + 0.067 * Math.max(0, distance - 4))
    if (smooth) {
      const t = this.ctx!.currentTime
      voice.pan.pan.setTargetAtTime(pan, t, 0.051)
      voice.gain.gain.setTargetAtTime(volume, t, bed ? 0.24 : 0.055)
    } else {
      voice.pan.pan.value = pan
      voice.gain.gain.value = bed ? 0 : volume
      if (bed) voice.gain.gain.setTargetAtTime(volume, this.ctx!.currentTime, 0.21)
    }
    return distance
  }
  toggle() {
    this.muted = !this.muted
    if (this.muted) this.stop()
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.57
  }
  stop(only?: Cue, at?: Position) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    for (const [voice, cue] of this.active) {
      if ((only && only !== cue) || (at && at !== voice.at)) continue
      voice.gain.gain.setTargetAtTime(0, t, 0.007)
      voice.source.stop(t + 0.035)
      this.active.delete(voice)
    }
  }
  sustain() {
    this.stop('charge')
    this.emit('charge', undefined, true)
  }
  play(cue: Cue, at?: Position, delay = 0) {
    this.emit(cue, at, false, delay)
  }
  private emit(cue: Cue, at: Position | undefined, loop: boolean, delay = 0) {
    const c = this.ctx
    if (!c || this.muted) return
    const clips = this.samples.get(cue)!
    const previous = this.last.get(cue)
    let index = Math.floor(Math.random() * clips.length)
    if (index === previous) index = (index + 1) % clips.length
    this.last.set(cue, index)
    const source = c.createBufferSource()
    source.buffer = clips[index]
    const scatter =
      cue === 'shot' ? 0.025 : cue === 'charge' || cue === 'reload' || cue === 'ready' ? 0 : 0.055
    source.playbackRate.value = 1 + (Math.random() * 2 - 1) * scatter
    source.loop = loop
    if (loop || cue === 'save' || cue === 'release') source.playbackRate.value = 1
    const gain = c.createGain()
    if (loop && cue === 'charge') gain.gain.value = 0.57
    const pan = c.createStereoPanner()
    const send = c.createGain()
    const impact =
      cue === 'plate' || cue === 'flesh' || cue === 'shatter' || cue === 'rupture' || cue === 'break'
    delay += impact ? 0.079 : cue === 'save' ? 0.085 : 0
    const voice = { source, gain, at, pan }
    if (at) delay += Math.min(0.036, this.position(voice, false) / 343)
    if (cue === 'recoil') delay += 0.127
    send.gain.value = loop
      ? 0.16
      : cue === 'drip' || cue === 'pipe' || cue === 'save' || cue === 'release'
        ? 0.91
        : cue === 'shot'
          ? 0.39
          : at
            ? 0.49
            : 0.24
    source.connect(gain)
    gain.connect(pan).connect(this.master!)
    gain.connect(send).connect(this.verb!)
    this.active.set(voice, cue)
    source.onended = () => {
      this.active.delete(voice)
      source.disconnect()
      gain.disconnect()
      pan.disconnect()
      send.disconnect()
    }
    source.start(c.currentTime + delay)
  }
}
