// Shape-preserving cubic key tracks. Time and each channel may have
// different spacing. Carry velocity through a key unless direction reverses.
export function poseCurve(rows: number[][]) {
  const last = rows.length - 1
  const velocity = rows.map((key, i) =>
    key.map((v, k) => {
      if (!i || i === last) return 0
      const prev = rows[i - 1],
        next = rows[i + 1]
      const a = key[0] - prev[0],
        b = next[0] - key[0]
      const l = (v - prev[k]) / a,
        r = (next[k] - v) / b
      return l * r <= 0 ? 0 : (3 * (a + b)) / ((a + 2 * b) / l + (2 * a + b) / r)
    })
  )
  return (time: number) => {
    if (time <= rows[0][0]) return rows[0].slice(1)
    if (time >= rows[last][0]) return rows[last].slice(1)
    const i = rows.findIndex((row) => row[0] > time) - 1
    const a = rows[i],
      b = rows[i + 1],
      dt = b[0] - a[0]
    const u = (time - a[0]) / dt,
      v = 1 - u
    return a
      .slice(1)
      .map(
        (x, j) =>
          x +
          (b[j + 1] - x) * u * u * (1 + 2 * v) +
          dt * u * v * (v * velocity[i][j + 1] - u * velocity[i + 1][j + 1])
      )
  }
}
export function ramp(t: number, a: number, b: number) {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
