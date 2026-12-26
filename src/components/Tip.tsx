import { useEffect } from "react"

/**
 * The page's hover hints, in place of the browser's own `title` tooltip: that
 * one waits a second, is drawn by the system in its own font and colours, and
 * reads as a different program's. Any element with a `data-tip` gets this
 * one instead -- a small popover-coloured box above the element and flipped
 * below it near the top of the window.
 *
 * One box for the whole page, moved and refilled by hand on each hint, so a
 * hover redraws nothing in React. Shown after a short pause, or at once while
 * moving from one hinted thing to the next, as along a latency strip; hidden
 * on leaving, pressing, scrolling or a key. A mouse or pen only: a touch has no
 * hover, and the hinted things there either do something on a tap or repeat
 * what is already on screen. Keyboard focus shows it too.
 */
const WAIT = 350
/** Shorter delay for explicit info-hint triggers (`data-tip-fast`). */
const WAIT_FAST = 80
/** Within this long of the last hint closing, the next opens at once. */
const WARM = 400
/** Over nothing hinted, the hint waits this long before going: a pointer
 * crossing the hairline between two hinted things keeps it, unblinking. */
const LINGER = 120
const GAP = 8
const EDGE = 8

const BASE_CLASS =
  "pointer-events-none fixed top-0 left-0 z-50 max-w-80 rounded-[7px] border border-border/90 bg-popover/96 text-foreground backdrop-blur-md shadow-[0_10px_28px_-8px_rgb(24_22_18/18%),0_2px_6px_-2px_rgb(24_22_18/8%)] transition-opacity duration-150 dark:border-foreground/12 dark:shadow-[0_14px_34px_-8px_rgb(0_0_0/62%),0_2px_8px_-2px_rgb(0_0_0/38%)]"

function renderTipContent(box: HTMLDivElement, el: HTMLElement, text: string) {
  box.replaceChildren()
  if (el.dataset.tipLayout === "ledger") {
    box.className = `${BASE_CLASS} min-w-[11.5rem] px-3 py-2.5`
    const [body, foot] = text.split("\n---\n")
    const list = document.createElement("div")
    list.className = "space-y-1.5"
    for (const line of body.split("\n")) {
      if (!line) continue
      const [label, value] = line.split("\t")
      const row = document.createElement("div")
      row.className = "flex items-baseline justify-between gap-4 whitespace-nowrap"
      const k = document.createElement("span")
      k.className = "text-[11px] text-muted-foreground"
      k.textContent = label ?? ""
      const v = document.createElement("span")
      v.className = "tnum text-[11.5px] font-medium text-foreground"
      v.textContent = value ?? ""
      row.append(k, v)
      list.append(row)
    }
    box.append(list)
    if (foot) {
      const footer = document.createElement("div")
      footer.className = "tnum mt-2 border-t border-dashed border-border/80 pt-1.5 text-[11px] text-muted-foreground"
      footer.textContent = foot
      box.append(footer)
    }
    return
  }

  const lines = text.split("\n")
  if (lines.length === 1) {
    box.className = `${BASE_CLASS} px-2.5 py-1 text-[11.5px] leading-snug`
    box.textContent = text
    return
  }

  box.className = `${BASE_CLASS} space-y-0.5 px-3 py-2 text-[11.5px] leading-relaxed`
  lines.forEach((line, idx) => {
    const row = document.createElement("div")
    row.className = idx === 0 ? "tnum font-medium text-foreground" : "tnum text-[11px] text-muted-foreground"
    row.textContent = line
    box.append(row)
  })
}

export function TipLayer() {
  useEffect(() => {
    const box = document.createElement("div")
    box.setAttribute("role", "tooltip")
    box.id = "page-tip"
    box.className = BASE_CLASS
    box.hidden = true
    document.body.append(box)

    let target: HTMLElement | null = null
    let timer = 0
    let raf = 0
    let closedAt = 0

    const place = (el: HTMLElement) => {
      const r = el.getBoundingClientRect()
      const w = box.offsetWidth
      const h = box.offsetHeight
      const below = r.top - GAP - h < EDGE
      const rawX = el.dataset.tipAlign === "end" ? r.right - w : r.left + r.width / 2 - w / 2
      const x = Math.min(Math.max(rawX, EDGE), innerWidth - w - EDGE)
      const y = below ? r.bottom + GAP : r.top - GAP - h
      box.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`
    }
    const show = (el: HTMLElement, animate: boolean) => {
      const text = el.dataset.tip
      if (!text) return
      cancelAnimationFrame(raf)
      target = el
      renderTipContent(box, el, text)
      box.hidden = false
      place(el)
      if (animate) {
        box.style.opacity = "0"
        raf = requestAnimationFrame(() => {
          box.style.opacity = "1"
        })
      } else {
        box.style.opacity = "1"
      }
      el.setAttribute("aria-describedby", box.id)
    }
    const hide = () => {
      clearTimeout(timer)
      cancelAnimationFrame(raf)
      pending = null
      if (!target) return
      target.removeAttribute("aria-describedby")
      target = null
      closedAt = performance.now()
      box.hidden = true
    }
    // The thing waiting out the pause. Moving on to another hinted thing hands
    // the wait over rather than starting it again, so a pointer that keeps
    // moving along a strip still gets its hint, for wherever it then is.
    let pending: HTMLElement | null = null
    const want = (el: HTMLElement) => {
      if (pending) {
        pending = el
        return
      }
      // Back onto the hinted thing before it went: it stays.
      clearTimeout(timer)
      if (el === target) return
      const warm = target !== null || performance.now() - closedAt < WARM
      const wasOpen = target !== null
      if (target) hide()
      if (warm) show(el, !wasOpen)
      else {
        pending = el
        const delay = el.hasAttribute("data-tip-fast") ? WAIT_FAST : WAIT
        timer = window.setTimeout(() => {
          const next = pending
          pending = null
          if (next?.isConnected) show(next, true)
        }, delay)
      }
    }

    // Elements marked `data-tip-overflow` carry the full text of a truncated
    // label; when the label fits without clipping, no duplicate hint is shown.
    const tipOf = (node: Element | null) => {
      const el = node?.closest?.<HTMLElement>("[data-tip]")
      if (!el) return null
      if (el.hasAttribute("data-tip-overflow") && el.scrollWidth <= el.clientWidth + 1) return null
      return el
    }

    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      const el = tipOf(e.target as Element | null)
      if (el) want(el)
      else if (target) {
        clearTimeout(timer)
        timer = window.setTimeout(hide, LINGER)
      } else if (pending) {
        clearTimeout(timer)
        pending = null
      }
    }
    const out = (e: PointerEvent) => {
      // Leaving the window, or into something with no hint of its own.
      if (!e.relatedTarget) hide()
    }
    const focus = (e: FocusEvent) => {
      const el = e.target as HTMLElement
      if (el.dataset?.tip && el.matches(":focus-visible") && (!el.hasAttribute("data-tip-overflow") || el.scrollWidth > el.clientWidth + 1)) {
        want(el)
      }
    }
    const blur = (e: FocusEvent) => {
      if (e.target === target || e.target === pending) hide()
    }

    addEventListener("pointerover", over, { passive: true })
    document.addEventListener("pointerout", out, { passive: true })
    addEventListener("pointerdown", hide, { passive: true })
    addEventListener("keydown", hide)
    addEventListener("scroll", hide, { passive: true, capture: true })
    addEventListener("blur", hide)
    document.addEventListener("focusin", focus)
    document.addEventListener("focusout", blur)
    return () => {
      hide()
      box.remove()
      removeEventListener("pointerover", over)
      document.removeEventListener("pointerout", out)
      removeEventListener("pointerdown", hide)
      removeEventListener("keydown", hide)
      removeEventListener("scroll", hide, { capture: true })
      removeEventListener("blur", hide)
      document.removeEventListener("focusin", focus)
      document.removeEventListener("focusout", blur)
    }
  }, [])
  return null
}
