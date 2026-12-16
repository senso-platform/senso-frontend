import { useEffect, useRef } from 'react'
import { Box } from '@mui/material'
import type { TelemetryPoint } from '../../../shared/api/platform'
import { formatNumber } from '../../../shared/ui/resource'

const axisTime = new Intl.DateTimeFormat('ru-RU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export function MeasurementChart({ points, metric, unit, from, to }: {
  points: TelemetryPoint[]; metric: string; unit?: string; from: string; to: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context || !points.length) return
    const start = Date.parse(from)
    const end = Date.parse(to)
    const min = Math.min(...points.map((point) => point.min ?? point.value))
    const max = Math.max(...points.map((point) => point.max ?? point.value))
    const padding = min === max ? Math.max(Math.abs(min) * 0.02, 0.01) : (max - min) * 0.04
    const minValue = min - padding
    const maxValue = max + padding

    function draw(width: number, height: number, surface: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
      if (width < 180 || height < 80) return
      const ratio = window.devicePixelRatio || 1
      surface.width = Math.round(width * ratio)
      surface.height = Math.round(height * ratio)
      ctx.scale(ratio, ratio)
      ctx.font = '12px Roboto, Arial, sans-serif'
      const left = Math.max(ctx.measureText(formatNumber(minValue)).width, ctx.measureText(formatNumber(maxValue)).width) + 15
      const right = width - 12
      const top = 14
      const bottom = height - 31
      const x = (ts: number) => left + (ts - start) / (end - start) * (right - left)
      const y = (value: number) => bottom - (value - minValue) / (maxValue - minValue) * (bottom - top)

      ctx.textBaseline = 'middle'
      ctx.textAlign = 'right'
      ctx.fillStyle = '#506079'
      ctx.strokeStyle = '#DCE2EA'
      for (let tick = 0; tick <= 4; tick++) {
        const value = minValue + (maxValue - minValue) * tick / 4
        const row = y(value)
        ctx.beginPath()
        ctx.moveTo(left, row)
        ctx.lineTo(right, row)
        ctx.stroke()
        ctx.fillText(formatNumber(value), left - 8, row)
      }

      const ticks = width > 490 ? 4 : 2
      for (let tick = 0; tick <= ticks; tick++) {
        const ts = start + (end - start) * tick / ticks
        ctx.textAlign = tick === 0 ? 'left' : tick === ticks ? 'right' : 'center'
        ctx.fillText(axisTime.format(ts), x(ts), bottom + 17)
      }

      ctx.save()
      ctx.beginPath()
      ctx.rect(left - 1, top, right - left + 2, bottom - top)
      ctx.clip()
      ctx.strokeStyle = '#A9C6F8'
      ctx.beginPath()
      for (const point of points) {
        if (point.min == null || point.max == null) continue
        const column = x(Date.parse(point.ts))
        ctx.moveTo(column, y(point.min))
        ctx.lineTo(column, y(point.max))
      }
      ctx.stroke()
      ctx.strokeStyle = '#2563EB'
      ctx.fillStyle = '#2563EB'
      ctx.lineWidth = 2
      ctx.beginPath()
      points.forEach((point, index) => {
        const column = x(Date.parse(point.ts))
        if (index === 0) ctx.moveTo(column, y(point.value))
        else ctx.lineTo(column, y(point.value))
      })
      ctx.stroke()
      if (points.length <= 60) {
        for (const point of points) {
          ctx.beginPath()
          ctx.arc(x(Date.parse(point.ts)), y(point.value), 3, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.restore()
    }

    const observer = new ResizeObserver(([entry]) => {
      if (entry) draw(entry.contentRect.width, entry.contentRect.height, element, context)
    })
    observer.observe(element)
    return () => { observer.disconnect() }
  }, [points, from, to])

  return <Box component="canvas" ref={canvas} role="img"
    aria-label={`График ${metric}${unit ? `, ${unit}` : ''}. Точек: ${points.length}. Значения также доступны в таблице.`}
    sx={{ display: 'block', width: '100%', height: { xs: 220, sm: 285 } }} />
}
