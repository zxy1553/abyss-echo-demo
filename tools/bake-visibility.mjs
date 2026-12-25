// Offline, cosine-weighted sky visibility at each vertex. Rasterizing the
// bind pose from a Fibonacci sphere keeps this portable and deterministic.
export function bakeVisibility(p, normals, triangles) {
  const size = 1024,
    samples = 192,
    count = p.length / 3
  const buffer = new Float32Array(size * size)
  const x = new Float32Array(count),
    y = x.slice(),
    z = x.slice()
  const total = x.slice(),
    visible = x.slice()
  const project = (i, a, b, c) => p[i] * a + (p[i + 1] - 1) * b + p[i + 2] * c
  for (let k = 0; k < samples; k++) {
    const h = 1 - (2 * (k + 0.5)) / samples,
      r = Math.sqrt(1 - h * h)
    const a = k * 2.399963229728653,
      u = Math.cos(a),
      v = Math.sin(a)
    buffer.fill(-Infinity)
    for (let i = 0; i < count; i++) {
      x[i] = size * 0.5 + 440 * project(3 * i, v, 0, -u)
      y[i] = size * 0.5 + 440 * project(3 * i, -u * h, r, -v * h)
      z[i] = project(3 * i, u * r, h, v * r)
    }
    for (let j = 0; j < triangles.length; j += 3) {
      const i = triangles[j],
        b = triangles[j + 1],
        c = triangles[j + 2]
      const bx = x[b] - x[i],
        by = y[b] - y[i],
        cx = x[c] - x[i],
        cy = y[c] - y[i]
      const inv = 1 / (bx * cy - cx * by)
      if (!Number.isFinite(inv)) continue
      const x0 = Math.ceil(Math.min(x[i], x[b], x[c])),
        x1 = Math.max(x[i], x[b], x[c])
      const y0 = Math.ceil(Math.min(y[i], y[b], y[c])),
        y1 = Math.max(y[i], y[b], y[c])
      for (let row = y0; row <= y1; row++)
        for (let col = x0; col <= x1; col++) {
          const dx = col - x[i],
            dy = row - y[i],
            s = (dx * cy - dy * cx) * inv,
            t = (dy * bx - dx * by) * inv
          if (s < 0 || t < 0 || s + t > 1) continue
          const at = row * size + col
          buffer[at] = Math.max(buffer[at], z[i] + s * (z[b] - z[i]) + t * (z[c] - z[i]))
        }
    }
    for (let i = 0; i < count; i++) {
      const w = normals[3 * i] * u * r + normals[3 * i + 1] * h + normals[3 * i + 2] * v * r
      if (w <= 0) continue
      const gap = buffer[Math.round(y[i]) * size + Math.round(x[i])] - z[i]
      total[i] += w
      visible[i] += w * (gap < 0.0035 / Math.max(0.3, w) ? 1 : Math.min(0.82, gap * 1.55))
    }
  }
  return visible.map((n, i) => (total[i] ? n / total[i] : 1))
}
