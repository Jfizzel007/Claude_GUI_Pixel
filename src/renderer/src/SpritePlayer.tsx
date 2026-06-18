import { useEffect, useRef } from 'react'
import { framesForState, selectFrameIndex } from './sprite/frame-select'
import type { CharacterState, SpriteSheetData } from './sprite/types'
import type { Mood } from './sprite/mood-state'

interface SpritePlayerProps {
  sheetUrl: string
  data: SpriteSheetData
  state: CharacterState
  scale?: number
  mood?: Mood // 7.26a: dezenter Stimmungs-Tint (CSS-Filter via data-mood), default 'neutral'
}

/**
 * Canvas-basierter Sprite-Animator (5.1).
 * Lädt das Sheet einmal, zeichnet per rAF-Loop den aktuellen Frame pixelscharf.
 * Bei State-Wechsel wird die Animation von vorne gestartet.
 */
export function SpritePlayer({ sheetUrl, data, state, scale = 3, mood = 'neutral' }: SpritePlayerProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const imgReadyRef = useRef(false)
  const startRef = useRef<number>(0)
  const rafRef = useRef<number>(0)

  // Canvas-Größe aus dem ersten Frame des aktuellen Tags (oder frames[0])
  const frames = framesForState(data, state)
  const frameSize = frames.length > 0 ? frames[0].frame : (data.frames[0]?.frame ?? { x: 0, y: 0, w: 32, h: 32 })
  const canvasW = frameSize.w * scale
  const canvasH = frameSize.h * scale

  // Sheet einmal laden — neu laden nur wenn sheetUrl wechselt
  useEffect(() => {
    imgReadyRef.current = false
    const img = new Image()
    img.src = sheetUrl
    img.onload = () => {
      imgRef.current = img
      imgReadyRef.current = true
    }
  }, [sheetUrl])

  // rAF-Loop — wird bei State-/Sheet-/Scale-Wechsel neu aufgesetzt. `state` MUSS in den Deps stehen:
  // sonst läse die Loop-Closure einen veralteten state und die Animation würde nie umschalten.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    startRef.current = performance.now() // neuer State: Animation von vorne

    function loop(now: number): void {
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      if (imgReadyRef.current && imgRef.current) {
        const elapsed = now - startRef.current
        const currentFrames = framesForState(data, state)
        const i = selectFrameIndex(currentFrames, elapsed)
        const f = currentFrames[i]
        if (f) {
          ctx.clearRect(0, 0, canvas.width, canvas.height)
          ctx.imageSmoothingEnabled = false
          ctx.drawImage(
            imgRef.current,
            f.frame.x, f.frame.y, f.frame.w, f.frame.h,
            0, 0, f.frame.w * scale, f.frame.h * scale,
          )
        }
      }

      rafRef.current = requestAnimationFrame(loop)
    }

    rafRef.current = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(rafRef.current)
    }
  }, [data, scale, state])

  return (
    <canvas
      ref={canvasRef}
      width={canvasW}
      height={canvasH}
      className="sprite-player__canvas"
      data-mood={mood}
    />
  )
}
