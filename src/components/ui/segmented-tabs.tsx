import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"

export interface SegmentedTabItem<T extends string | number> {
  key: T
  label: ReactNode
}

/**
 * Segmented tab strip with a smoothly gliding active pill: measures the active
 * button's subpixel offset within the scroll track so transitions glide cleanly
 * without shifting neighbouring widths or clipping when horizontally scrolled.
 */
export function SegmentedTabs<T extends string | number>({
  ariaLabel,
  items,
  active,
  measureKey,
  onPick,
  className,
  trackClassName,
  pillClassName,
  buttonClassName,
  activeClassName = "text-foreground",
  inactiveClassName = "text-muted-foreground hover:text-foreground",
}: {
  ariaLabel: string
  items: readonly SegmentedTabItem<T>[]
  active: T
  /** Optional signature that triggers re-measuring when labels or counts change. */
  measureKey?: string
  onPick: (key: T) => void
  className?: string
  trackClassName?: string
  pillClassName?: string
  buttonClassName?: string
  activeClassName?: string
  inactiveClassName?: string
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const btnRefs = useRef<Map<T, HTMLButtonElement>>(new Map())
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null)
  const [animated, setAnimated] = useState(false)
  const prevKeyRef = useRef(active)

  useLayoutEffect(() => {
    const measure = () => {
      const track = trackRef.current
      const btn = btnRefs.current.get(active)
      if (!track || !btn) return
      const trackRect = track.getBoundingClientRect()
      const btnRect = btn.getBoundingClientRect()
      const left = btnRect.left - trackRect.left
      const width = btnRect.width
      setPill((prev) =>
        prev && Math.abs(prev.left - left) < 0.01 && Math.abs(prev.width - width) < 0.01
          ? prev
          : { left, width },
      )
    }

    measure()
    if (prevKeyRef.current !== active) {
      prevKeyRef.current = active
      btnRefs.current.get(active)?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" })
    }

    const track = trackRef.current
    if (!track) return
    const ro = new ResizeObserver(measure)
    ro.observe(track)
    return () => ro.disconnect()
  }, [active, measureKey])

  useEffect(() => {
    if (!pill || animated) return
    const id = requestAnimationFrame(() => setAnimated(true))
    return () => cancelAnimationFrame(id)
  }, [pill, animated])

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "max-w-full min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      <div ref={trackRef} className={cn("relative flex w-max gap-0.5", trackClassName)}>
        {pill && (
          <span
            aria-hidden
            style={{ width: `${pill.width}px`, transform: `translate3d(${pill.left}px, 0, 0)` }}
            className={cn(
              "pointer-events-none absolute inset-y-0 left-0 will-change-[transform,width]",
              animated && "transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              pillClassName,
            )}
          />
        )}
        {items.map((item) => {
          const selected = active === item.key
          return (
            <button
              key={String(item.key)}
              ref={(el) => {
                if (el) btnRefs.current.set(item.key, el)
                else btnRefs.current.delete(item.key)
              }}
              type="button"
              aria-pressed={selected}
              onClick={() => onPick(item.key)}
              className={cn(
                "relative z-10 inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap transition-colors duration-200",
                buttonClassName,
                selected ? activeClassName : inactiveClassName,
              )}
            >
              {item.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
