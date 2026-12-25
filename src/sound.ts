export const audio = { on: true }
let ctx: AudioContext | undefined
const sounds = {
  click: [660, 320, 0.07],
  shot: [136, 32, 0.28],
  blast: [102, 25, 0.48],
  auto: [178, 48, 0.14],
  heal: [430, 1030, 0.32],
  hurt: [137, 41, 0.34],
  swap: [325, 104, 0.13],
  hit: [777, 352, 0.075],
  dash: [220, 47, 0.25],
  enemy: [370, 117, 0.36]
}
export function sound(name: keyof typeof sounds) {
  if (!audio.on || !window.AudioContext) return
  const c = (ctx ??= new AudioContext())
  if (c.state === 'suspended') void c.resume()
  const now = c.currentTime,
    [from, to, len] = sounds[name]
  const o = c.createOscillator(),
    g = c.createGain()
  o.type = 'triangle'
  o.frequency.setValueAtTime(from, now)
  o.frequency.exponentialRampToValueAtTime(to, now + len)
  g.gain.setValueAtTime(0.13, now)
  g.gain.exponentialRampToValueAtTime(0.0001, now + len)
  o.connect(g).connect(c.destination)
  o.start()
  o.stop(now + len)
  if (['auto', 'blast', 'shot', 'swap', 'hurt', 'dash'].includes(name)) {
    const b = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate),
      data = b.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() - 0.5) * 2
    const src = c.createBufferSource(),
      filter = c.createBiquadFilter()
    filter.frequency.setValueAtTime(name === 'dash' ? 780 : 5500, now)
    filter.frequency.exponentialRampToValueAtTime(160, now + len)
    src.buffer = b
    src.connect(filter).connect(g)
    src.start()
  }
}
