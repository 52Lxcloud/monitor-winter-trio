/**
 * How one block of a latency strip is drawn (CardPing.tsx), in two parts.
 *
 * The colour says how fast the line is outright: green under 100 ms, amber to
 * 250, red past it or for a timeout. A person reads those at a glance, and a
 * route that is slow all day should look slow.
 *
 * The depth says how this block compares with the line's own usual latency:
 * faint where it is the line's normal, deeper where it runs slower than that.
 * Colour alone left a line that sits at 105 ms amber end to end, with its slow
 * hours no different from the rest -- and "which hours were slowest" is what
 * the strip is for (issue #2). Slower counts only by a margin a person would
 * feel as well as by share: on a 1 ms line, 2 ms is twice the usual and still
 * nothing.
 *
 * A block far enough above the usual also moves up a colour, as a spike on a
 * fast line is worth seeing even while it stays under 100 ms.
 */
export const MID_MS = 100
export const SLOW_MS = 250

export type Tone = "none" | "ok" | "warn" | "hot" | "timeout"
/** 0 the line's normal, 1 somewhat slower than it, 2 clearly slower. */
export type Depth = 0 | 1 | 2

export function blockTier(v: number | null | undefined, typical: number | null): { tone: Tone; depth: Depth } {
  if (v === undefined) return { tone: "none", depth: 0 }
  if (v === null) return { tone: "timeout", depth: 2 }
  const over = typical ? v - typical : 0
  const share = typical ? v / typical : 1
  const depth: Depth = share >= 1.25 && over >= 12 ? 2 : share >= 1.1 && over >= 5 ? 1 : 0
  if (v >= SLOW_MS) return { tone: "hot", depth }
  if (v >= MID_MS) return share >= 1.5 && over >= 50 ? { tone: "hot", depth: 2 } : { tone: "warn", depth }
  return share >= 1.8 && over >= 30 ? { tone: "warn", depth: 2 } : { tone: "ok", depth }
}

export function latencyTone(v: number | null | undefined): string {
  if (v === undefined) return "text-muted-foreground"
  if (v === null || v >= SLOW_MS) return "text-hot"
  if (v >= MID_MS) return "text-warn"
  return "[color:color-mix(in_srgb,var(--online)_80%,var(--foreground))]"
}

export function msNum(v: number): string {
  return v < 1 ? "<1" : String(Math.round(v))
}

export function formatMs(v: number | null | undefined): string {
  return v === undefined ? "—" : v === null ? "超时" : `${msNum(v)} ms`
}

export interface ProbeStats {
  latest: number | null | undefined
  min: number | null
  max: number | null
  avg: number | null
  p50: number | null
  p99: number | null
  jitter: number | null
  samples: number
  timeouts: number
}

/** Summary statistics across one probe's samples over the active window. */
export function probeStats(points: readonly { latency: number | null }[]): ProbeStats {
  const latest = points.at(-1)?.latency
  const answered = points.flatMap((p) => (p.latency === null ? [] : [p.latency]))
  const sorted = [...answered].sort((a, b) => a - b)
  const quantile = (q: number) =>
    sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * q))] : null
  let jitter: number | null = null
  if (answered.length >= 2) {
    let sum = 0
    for (let i = 1; i < answered.length; i++) sum += Math.abs(answered[i] - answered[i - 1])
    jitter = sum / (answered.length - 1)
  }
  return {
    latest,
    min: sorted.length ? sorted[0] : null,
    max: sorted.length ? sorted[sorted.length - 1] : null,
    avg: sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : null,
    p50: quantile(0.5),
    p99: quantile(0.99),
    jitter,
    samples: points.length,
    timeouts: points.length - answered.length,
  }
}
