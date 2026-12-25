// Field notes are printed in two inks over the paper texture.
const wing = `<path fill="#493c2d" d="M51 13Q33 10 17 33l7-2Q13 37 11 57l6-5-6 22 9-7-2 10 13-8 6-15-3-10 6-15 12-10Z"/>
<path stroke="#ffeabe" d="M42 17Q22 31 16 48l10-8-10 20 9-6-5 10M29 61q-1-19 8-29m-10 8 6-12m-13 3 8-6M17 70l8-9"/>
<path d="M10 64q-2-20 12-33M6 70l6-9M17 35Q17 22 32 20M21 76l12-8M24 22Q11 8 23 4l6 1q-11 1-1 13L46 12 38 9l12 1"/>`
const helmet = `<path fill="#ffedc9" d="M-9 1Q-9-10 0-10 9-10 9 1L6 7 2 9H-4Z"/>
<path fill="#2d2a22" d="M-7-1H7L5 4 0 6-5 4Z"/>
<path d="M-11-2H11M-4 6h8M-7-5q3-4 7-3"/>`
const rescued = `<path fill="#f6dca4" d="M45 73l1-17-4-12-9 10-11-17 4-4 8 10 8-8 17-2 9 6 7-10 5 3-10 18-9-6-1 14 5 14-10 2-5-12-1 11Z"/>
<path d="M46 39l2 14m10-14-2 14M45 55h15m-14 3h14M23 36l-4-8 4 2 1-7 3 11M76 30l1-9 3 6 5-1-5 7M34 44l-3 4m5-5 3 2M66 41l5 5"/>
<g transform="translate(51 29) rotate(-12)">${helmet}<circle cy="-5" r="2.7" fill="#edb365"/></g>
<path stroke="#ae321a" stroke-width="2.2" d="M44 23l-8-4m8 8-6 1m9-8-4-6M9 38l-3-9m85-4 3-8M85 30l4-10"/>`
const fused = `<path fill="#c6ac7d" d="M43 34L34 43 30 68h5l6-18 4 5-4 19 9 1 2-13 2 13h8l-3-21 4-6 4 20 5-1-3-25-9-9Z"/>
<path d="M44 38l5 15m9-15-4 16m-11-1h17m-20-9-6 14m30-15 6 18M44 59l-5 10M56 62l8 7"/>
<g transform="translate(50 32) rotate(35)">${helmet}<circle cy="-5" r="2" fill="#292119"/></g>
<path stroke="#8d2618" stroke-width="2" d="M23 30q8 7 17 12t8 22M78 32Q59 38 62 55T45 69M23 57Q42 68 51 50l13-7M74 63Q57 67 56 56"/>`
const shell = `<ellipse cx="51" cy="45" rx="22" ry="30" fill="#2b211b"/>
${Array.from({ length: 22 }, (_, i) => `<path fill="#ffefcf" stroke-width="1" transform="translate(51 45) scale(.73 1) rotate(${(i * 360) / 22})" d="M-3-29Q-3-22 2 ${-14 - (i % 4) * 2}L3-29Z"/>`).join('')}`
const sacs = `<path fill="#3d352b" d="M28 58L35 23 49 8l19 6 11 32-14 27-25-4Z"/>
<path stroke="#ebd29a" d="M54 12Q31 26 30 58l9-15-1 16 6-28 3 10 1-18 8-8m-12 49 10-36 1 18 7-25 1 12m-6 30 8-24 2 16 6-25"/>
<g stroke="#a12d14"><circle cx="73" cy="22" r="11" fill="#ffb45e"/><path d="M63 22l6 2 6-7-2-6m-5 13 4 9m3-16 7 4M55 30Q66 1 82 6T80 36Q48 46 61 14M83 9l14-7" stroke-width="1.8"/></g>`
export function sketch(n: number) {
  return `<svg class="sketch" aria-hidden="true" viewBox="0 0 102 82" stroke-linecap="round" stroke-linejoin="round">
  ${wing}<g transform="translate(102 0) scale(-1 1)">${wing}</g>${[sacs, rescued, fused, shell][n]}</svg>`
}
