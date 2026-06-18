import { useEffect, useMemo, useRef, useState } from 'react'
import type { VaultGraphData } from '../../shared/agent'

interface Props {
  data: VaultGraphData
  current: string
  onOpen: (id: string) => void
}

// Farbe nach area (Frontmatter), Fallback nach Ordner/Typ.
const AREA_COLOR: Record<string, string> = {
  ui: '#3bc9f0',
  engine: '#ffd23f',
  art: '#ff5da2',
  training: '#6a994e',
  infra: '#9b5de5',
  general: '#9aa6bf'
}
const DIR_COLOR: Record<string, string> = {
  decisions: '#ffd23f',
  lessons: '#ff5da2',
  entities: '#3bc9f0',
  concepts: '#6a994e',
  sources: '#9b5de5',
  daily: '#f0894b',
  '': '#cfd6e6'
}
function nodeColor(area: string | undefined, dir: string): string {
  if (area && AREA_COLOR[area]) return AREA_COLOR[area]
  return DIR_COLOR[dir] ?? '#9aa6bf'
}

interface Pos {
  x: number
  y: number
}

/**
 * Vault als Kraftgraph (G3) — Knoten = Seiten, Kanten = Wikilinks. Dependency-frei:
 * einmalige Fruchterman-Reingold-Simulation (deterministische Kreis-Init), statisches
 * Canvas-Rendering, Hover hebt Nachbarn hervor, Klick öffnet die Seite.
 */
export function VaultGraph({ data, current, onOpen }: Props): JSX.Element {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 800, h: 500 })

  // Nachbarschaft (für Hover-Highlight).
  const neighbors = useMemo(() => {
    const m = new Map<string, Set<string>>()
    for (const n of data.nodes) m.set(n.id, new Set())
    for (const e of data.edges) {
      m.get(e.source)?.add(e.target)
      m.get(e.target)?.add(e.source)
    }
    return m
  }, [data])

  // Layout EINMAL je Datensatz berechnen (Modellkoordinaten ~[0..SPACE]).
  const layout = useMemo(() => {
    const SPACE = 1000
    const nodes = data.nodes
    const n = nodes.length
    const pos: Record<string, Pos> = {}
    if (n === 0) return pos
    // Deterministische Kreis-Init (kein Math.random).
    nodes.forEach((nd, i) => {
      const a = (2 * Math.PI * i) / n
      pos[nd.id] = { x: SPACE / 2 + Math.cos(a) * SPACE * 0.35, y: SPACE / 2 + Math.sin(a) * SPACE * 0.35 }
    })
    if (n === 1) return pos
    const k = 0.9 * Math.sqrt((SPACE * SPACE) / n) // ideale Kantenlänge
    const ids = nodes.map((nd) => nd.id)
    let temp = SPACE * 0.1
    const iters = 300
    for (let it = 0; it < iters; it++) {
      const disp: Record<string, Pos> = {}
      for (const id of ids) disp[id] = { x: 0, y: 0 }
      // Abstoßung (alle Paare)
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = pos[ids[i]]
          const b = pos[ids[j]]
          let dx = a.x - b.x
          let dy = a.y - b.y
          const d = Math.hypot(dx, dy) || 0.01
          const f = (k * k) / d
          dx = (dx / d) * f
          dy = (dy / d) * f
          disp[ids[i]].x += dx
          disp[ids[i]].y += dy
          disp[ids[j]].x -= dx
          disp[ids[j]].y -= dy
        }
      }
      // Anziehung (entlang Kanten)
      for (const e of data.edges) {
        const a = pos[e.source]
        const b = pos[e.target]
        if (!a || !b) continue
        let dx = a.x - b.x
        let dy = a.y - b.y
        const d = Math.hypot(dx, dy) || 0.01
        const f = (d * d) / k
        dx = (dx / d) * f
        dy = (dy / d) * f
        disp[e.source].x -= dx
        disp[e.source].y -= dy
        disp[e.target].x += dx
        disp[e.target].y += dy
      }
      // Bewegung begrenzen (cooling) + leichter Zug zur Mitte
      for (const id of ids) {
        const dp = disp[id]
        const d = Math.hypot(dp.x, dp.y) || 0.01
        const p = pos[id]
        p.x += (dp.x / d) * Math.min(d, temp)
        p.y += (dp.y / d) * Math.min(d, temp)
        p.x += (SPACE / 2 - p.x) * 0.005
        p.y += (SPACE / 2 - p.y) * 0.005
      }
      temp *= 0.97
    }
    return pos
  }, [data])

  // Container-Größe verfolgen. Nur echte (>0) Größen übernehmen — ein 0er-Messwert (Container noch
  // nicht gelayoutet) darf den 800×500-Default nicht durch eine kaputte 0-Größe ersetzen.
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const measure = (): void => {
      const w = el.clientWidth
      const h = el.clientHeight
      if (w > 0 && h > 0) setSize({ w, h })
    }
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    measure()
    return () => ro.disconnect()
  }, [])

  // Transform Modell→Canvas (einpassen mit Rand).
  const transform = useMemo(() => {
    const ids = Object.keys(layout)
    if (ids.length === 0) return { s: 1, ox: 0, oy: 0 }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const id of ids) {
      const p = layout[id]
      minX = Math.min(minX, p.x)
      minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x)
      maxY = Math.max(maxY, p.y)
    }
    const pad = 48
    const bw = maxX - minX || 1
    const bh = maxY - minY || 1
    const s = Math.min((size.w - 2 * pad) / bw, (size.h - 2 * pad) / bh)
    const ox = pad - minX * s + (size.w - 2 * pad - bw * s) / 2
    const oy = pad - minY * s + (size.h - 2 * pad - bh * s) / 2
    return { s, ox, oy }
  }, [layout, size])

  const radius = (deg: number): number => 5 + Math.sqrt(deg) * 3.5

  // Zeichnen (statisch, neu bei Layout/Hover/current/Größe).
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.max(1, Math.floor(size.w * dpr))
    canvas.height = Math.max(1, Math.floor(size.h * dpr))
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size.w, size.h)
    const { s, ox, oy } = transform
    const X = (p: Pos): number => p.x * s + ox
    const Y = (p: Pos): number => p.y * s + oy

    const rStyle = getComputedStyle(document.documentElement)
    const gEdgeActive = rStyle.getPropertyValue('--graph-edge-active').trim()
    const gEdgeDim = rStyle.getPropertyValue('--graph-edge-dim').trim()
    const gEdgeBase = rStyle.getPropertyValue('--graph-edge-base').trim()
    const gNodeRing = rStyle.getPropertyValue('--graph-node-ring').trim()
    const gLabelBg = rStyle.getPropertyValue('--graph-label-bg').trim()
    const gLabelText = rStyle.getPropertyValue('--graph-label-text').trim()

    const hl = hovered
    const hlSet = hl ? neighbors.get(hl) ?? new Set<string>() : null

    // Kanten
    for (const e of data.edges) {
      const a = layout[e.source]
      const b = layout[e.target]
      if (!a || !b) continue
      const active = hl && (e.source === hl || e.target === hl)
      ctx.strokeStyle = active ? gEdgeActive : hl ? gEdgeDim : gEdgeBase
      ctx.lineWidth = active ? 1.6 : 1
      ctx.beginPath()
      ctx.moveTo(X(a), Y(a))
      ctx.lineTo(X(b), Y(b))
      ctx.stroke()
    }

    // Knoten
    for (const nd of data.nodes) {
      const p = layout[nd.id]
      if (!p) continue
      const isHl = hl === nd.id
      const isNb = hlSet?.has(nd.id)
      const isCur = nd.id === current
      const dim = hl ? !isHl && !isNb : false
      ctx.globalAlpha = dim ? 0.25 : 1
      ctx.beginPath()
      ctx.arc(X(p), Y(p), radius(nd.degree), 0, Math.PI * 2)
      ctx.fillStyle = nodeColor(nd.area, nd.dir)
      ctx.fill()
      if (isCur || isHl) {
        ctx.lineWidth = 2.5
        ctx.strokeStyle = gNodeRing
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    }

    // Labels: current, hovered + Nachbarn, sonst Top-Grad-Knoten
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    const topIds = new Set(
      [...data.nodes].sort((a, b) => b.degree - a.degree).slice(0, 6).map((nd) => nd.id)
    )
    for (const nd of data.nodes) {
      const p = layout[nd.id]
      if (!p) continue
      const show = nd.id === current || nd.id === hl || hlSet?.has(nd.id) || (!hl && topIds.has(nd.id))
      if (!show) continue
      const label = nd.name.length > 22 ? nd.name.slice(0, 21) + '…' : nd.name
      const tx = X(p)
      const ty = Y(p) + radius(nd.degree) + 3
      ctx.fillStyle = gLabelBg
      const w = ctx.measureText(label).width
      ctx.fillRect(tx - w / 2 - 3, ty - 1, w + 6, 14)
      ctx.fillStyle = gLabelText
      ctx.fillText(label, tx, ty)
    }
  }, [data, layout, transform, hovered, current, size, neighbors])

  // Maus → nächster Knoten (Hit-Test).
  function nodeAt(clientX: number, clientY: number): string | null {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const mx = clientX - rect.left
    const my = clientY - rect.top
    const { s, ox, oy } = transform
    let best: string | null = null
    let bestD = Infinity
    for (const nd of data.nodes) {
      const p = layout[nd.id]
      if (!p) continue
      const dx = p.x * s + ox - mx
      const dy = p.y * s + oy - my
      const d = Math.hypot(dx, dy)
      const r = radius(nd.degree) + 6
      if (d <= r && d < bestD) {
        bestD = d
        best = nd.id
      }
    }
    return best
  }

  // Container (mit wrapRef) IMMER rendern — sonst hängt sich der ResizeObserver beim Start mit noch
  // leeren Daten (Ref am Leer-Div fehlt) nie an und die Größe bliebe auf dem 800×500-Default hängen.
  return (
    <div ref={wrapRef} className="vgraph">
      {data.nodes.length === 0 ? (
        <div className="vgraph__empty">Kein Graph (Vault leer?).</div>
      ) : (
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', cursor: hovered ? 'pointer' : 'default' }}
          onMouseMove={(e) => setHovered(nodeAt(e.clientX, e.clientY))}
          onMouseLeave={() => setHovered(null)}
          onClick={(e) => {
            const id = nodeAt(e.clientX, e.clientY)
            if (id) onOpen(id)
          }}
        />
      )}
    </div>
  )
}
