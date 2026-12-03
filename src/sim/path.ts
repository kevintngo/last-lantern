/**
 * A road, stored twice: in ground metres (what the simulation measures with) and implicitly in map pixels
 * (x * ppu, y * ppu * k). Distance along it is always ground metres.
 */
export interface PathSample {
  x: number;
  y: number;
  /** Unit tangent on the ground. */
  tx: number;
  ty: number;
}

export class Path {
  readonly xs: Float32Array;
  readonly ys: Float32Array;
  readonly cum: Float32Array;
  readonly length: number;
  private readonly n: number;

  constructor(px: number[][], readonly ppu: number, readonly k: number) {
    const n = px.length;
    this.n = n;
    this.xs = new Float32Array(n);
    this.ys = new Float32Array(n);
    this.cum = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.xs[i] = px[i][0] / ppu;
      this.ys[i] = px[i][1] / (ppu * k);
      if (i > 0) this.cum[i] = this.cum[i - 1] + Math.hypot(this.xs[i] - this.xs[i - 1], this.ys[i] - this.ys[i - 1]);
    }
    this.length = this.cum[n - 1];
  }

  private seg(d: number): number {
    // binary search for the segment containing distance d
    let lo = 0;
    let hi = this.n - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.cum[mid] <= d) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  /** Centre line at distance d. */
  at(d: number, out: PathSample): PathSample {
    const dd = d < 0 ? 0 : d > this.length ? this.length : d;
    const i = this.seg(dd);
    const l = this.cum[i + 1] - this.cum[i] || 1e-6;
    const t = (dd - this.cum[i]) / l;
    const ax = this.xs[i];
    const ay = this.ys[i];
    const bx = this.xs[i + 1];
    const by = this.ys[i + 1];
    out.x = ax + (bx - ax) * t;
    out.y = ay + (by - ay) * t;
    // tangent smoothed over a short window so sprites do not snap round the facets of the polyline
    const j0 = Math.max(0, i - 1);
    const j1 = Math.min(this.n - 1, i + 2);
    let tx = this.xs[j1] - this.xs[j0];
    let ty = this.ys[j1] - this.ys[j0];
    const m = Math.hypot(tx, ty) || 1;
    tx /= m;
    ty /= m;
    out.tx = tx;
    out.ty = ty;
    // beyond the ends keep going straight, so things can walk in from off the road and out through the gate
    if (d < 0) {
      out.x += tx * d;
      out.y += ty * d;
    } else if (d > this.length) {
      out.x += tx * (d - this.length);
      out.y += ty * (d - this.length);
    }
    return out;
  }

  /**
   * Position at distance d, pushed sideways by `lanePx` pixels measured on screen (roads are painted with one
   * on-screen width whichever way they run, so lanes have to be laid out in screen space too).
   */
  sample(d: number, lanePx: number, out: PathSample): PathSample {
    this.at(d, out);
    if (lanePx !== 0) {
      const sx = out.tx;
      const sy = out.ty * this.k;
      const m = Math.hypot(sx, sy) || 1;
      const nx = -sy / m;
      const ny = sx / m;
      out.x += (nx * lanePx) / this.ppu;
      out.y += (ny * lanePx) / (this.ppu * this.k);
    }
    return out;
  }

  /** Closest point of the centre line to (x, y): distance along the road and how far away it is. */
  nearest(x: number, y: number): { d: number; dist: number } {
    let best = Infinity;
    let bd = 0;
    for (let i = 0; i < this.n - 1; i++) {
      const ax = this.xs[i];
      const ay = this.ys[i];
      const vx = this.xs[i + 1] - ax;
      const vy = this.ys[i + 1] - ay;
      const l2 = vx * vx + vy * vy || 1e-9;
      let t = ((x - ax) * vx + (y - ay) * vy) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + vx * t;
      const py = ay + vy * t;
      const dd = (x - px) * (x - px) + (y - py) * (y - py);
      if (dd < best) {
        best = dd;
        bd = this.cum[i] + Math.sqrt(l2) * t;
      }
    }
    return { d: bd, dist: Math.sqrt(best) };
  }
}
