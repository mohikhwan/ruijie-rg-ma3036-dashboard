import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'

interface UseSortableGridOptions<T extends { id: string }> {
  items: T[]
  enabled?: boolean
  onCommitOrder: (orderedIds: string[]) => void
}

export function useSortableGrid<T extends { id: string }>({
  items,
  enabled = true,
  onCommitOrder,
}: UseSortableGridOptions<T>) {
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [previewIds, setPreviewIds] = useState<string[] | null>(null)

  const nodeMapRef = useRef<Map<string, HTMLElement>>(new Map())
  const prevRectsRef = useRef<Map<string, DOMRect>>(new Map())
  const lastSwapRef = useRef<{ targetId: string; at: number }>({ targetId: '', at: 0 })
  const committedRef = useRef(false)
  const previewIdsRef = useRef<string[] | null>(null)
  previewIdsRef.current = previewIds

  const registerRef = useCallback((id: string) => {
    return (el: HTMLElement | null) => {
      if (el) {
        nodeMapRef.current.set(id, el)
      } else {
        nodeMapRef.current.delete(id)
      }
    }
  }, [])

  const captureRects = useCallback(() => {
    const rects = new Map<string, DOMRect>()
    nodeMapRef.current.forEach((el, id) => {
      rects.set(id, el.getBoundingClientRect())
    })
    prevRectsRef.current = rects
  }, [])

  const orderedItems = useMemo(() => {
    if (!previewIds) return items
    const byId = new Map(items.map((item) => [item.id, item]))
    const ordered: T[] = []
    for (const id of previewIds) {
      const found = byId.get(id)
      if (found) {
        ordered.push(found)
        byId.delete(id)
      }
    }
    byId.forEach((item) => ordered.push(item))
    return ordered
  }, [items, previewIds])

  // FLIP animation whenever preview order changes
  useLayoutEffect(() => {
    const prevRects = prevRectsRef.current
    if (prevRects.size === 0) return

    const cleanupTimers: number[] = []

    nodeMapRef.current.forEach((el, id) => {
      const prev = prevRects.get(id)
      if (!prev) return
      const next = el.getBoundingClientRect()
      const dx = prev.left - next.left
      const dy = prev.top - next.top

      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return

      el.style.transition = 'none'
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`
      el.style.willChange = 'transform'

      // Force synchronous reflow so the browser registers the inverted start position
      void el.getBoundingClientRect()

      requestAnimationFrame(() => {
        el.style.transition = 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)'
        el.style.transform = 'translate3d(0, 0, 0)'
      })

      const timer = window.setTimeout(() => {
        el.style.transition = ''
        el.style.transform = ''
        el.style.willChange = ''
      }, 260)
      cleanupTimers.push(timer)
    })

    prevRectsRef.current = new Map()

    return () => {
      cleanupTimers.forEach((t) => window.clearTimeout(t))
    }
  }, [previewIds, items])

  const handleDragStart = useCallback(
    (id: string) => {
      if (!enabled || items.length < 2) return
      committedRef.current = false
      lastSwapRef.current = { targetId: '', at: 0 }
      setDraggedId(id)
      setPreviewIds(items.map((item) => item.id))
    },
    [enabled, items]
  )

  const handleDragOver = useCallback(
    (targetId: string) => {
      if (!draggedId || draggedId === targetId) return
      const now = Date.now()
      if (lastSwapRef.current.targetId === targetId && now - lastSwapRef.current.at < 260) {
        return
      }

      const currentIds = previewIdsRef.current ?? items.map((i) => i.id)
      const fromIdx = currentIds.indexOf(draggedId)
      const toIdx = currentIds.indexOf(targetId)
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return

      captureRects()
      const nextIds = [...currentIds]
      const [moved] = nextIds.splice(fromIdx, 1)
      nextIds.splice(toIdx, 0, moved)

      lastSwapRef.current = { targetId, at: now }
      setPreviewIds(nextIds)
    },
    [captureRects, draggedId, items]
  )

  const handleDrop = useCallback(() => {
    const finalIds = previewIdsRef.current
    const initialIds = items.map((i) => i.id)
    committedRef.current = true
    setDraggedId(null)
    setPreviewIds(null)

    if (finalIds && finalIds.join(',') !== initialIds.join(',')) {
      onCommitOrder(finalIds)
    }
  }, [items, onCommitOrder])

  const handleDragEnd = useCallback(() => {
    if (!committedRef.current && previewIdsRef.current) {
      // Animate smoothly back if drag was cancelled outside valid targets
      captureRects()
    }
    committedRef.current = false
    setDraggedId(null)
    setPreviewIds(null)
  }, [captureRects])

  const moveItem = useCallback(
    (id: string, delta: -1 | 1) => {
      if (!enabled || items.length < 2) return
      const ids = items.map((i) => i.id)
      const idx = ids.indexOf(id)
      const nextIdx = idx + delta
      if (idx < 0 || nextIdx < 0 || nextIdx >= ids.length) return
      captureRects()
      const nextIds = [...ids]
      const [moved] = nextIds.splice(idx, 1)
      nextIds.splice(nextIdx, 0, moved)
      onCommitOrder(nextIds)
    },
    [captureRects, enabled, items, onCommitOrder]
  )

  return {
    orderedItems,
    draggedId,
    registerRef,
    handleDragStart,
    handleDragOver,
    handleDrop,
    handleDragEnd,
    moveItem,
  }
}
