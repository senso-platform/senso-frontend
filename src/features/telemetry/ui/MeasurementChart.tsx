import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { Box, Paper, Typography } from '@mui/material'
import type { TelemetryPoint } from '../../../shared/api/platform'
import { formatDate, formatNumber } from '../../../shared/ui/resource'

const axisTime = new Intl.DateTimeFormat('ru-RU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

const minute = 60_000

type PlotPoint = TelemetryPoint & { time: number; gapBefore: boolean }
type Marker = { point: PlotPoint; x: number }

function prepareSeries(points: TelemetryPoint[], resolution: string): PlotPoint[] {
  const timed = points.map((point) => ({ ...point, time: Date.parse(point.ts) }))
  const intervals = timed.slice(1).map((point, index) => point.time - (timed[index]?.time ?? point.time))
  const sorted = intervals.filter((duration) => duration > 0).sort((a, b) => a - b)
  const usualInterval = sorted.length >= 2 ? sorted[Math.floor((sorted.length - 1) / 2)] ?? 0 : 0
  const gap = resolution === '1m' ? minute * 1.5
    : resolution === '1h' ? 90 * minute
      : Math.max(5 * minute, 3 * usualInterval)
  return timed.map((point, index) => ({ ...point, gapBefore: index > 0 && (intervals[index - 1] ?? 0) > gap }))
}

export function MeasurementChart({ points, metric, unit, from, to, resolution }: {
  points: TelemetryPoint[]; metric: string; unit?: string; from: string; to: string; resolution: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const markers = useRef<Marker[]>([])
  const [hovered, setHovered] = useState<Marker>()
  const series = useMemo(() => prepareSeries(points, resolution), [points, resolution])
  const active = hovered && series.includes(hovered.point) ? hovered : undefined

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context || !points.length) return
    const start = Date.parse(from)
    const end = Date.parse(to)
    const min = Math.min(...series.map((point) => point.min ?? point.value))
    const max = Math.max(...series.map((point) => point.max ?? point.value))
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
      const positions = series.map((point) => ({ point, x: x(point.time) }))
      markers.current = positions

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
      for (const { point, x: column } of positions) {
        if (point.min == null || point.max == null) continue
        ctx.moveTo(column, y(point.min))
        ctx.lineTo(column, y(point.max))
      }
      ctx.stroke()
      ctx.strokeStyle = '#2563EB'
      ctx.fillStyle = '#2563EB'
      ctx.lineWidth = 2
      ctx.beginPath()
      positions.forEach(({ point, x: column }, index) => {
        if (index === 0 || point.gapBefore) ctx.moveTo(column, y(point.value))
        else ctx.lineTo(column, y(point.value))
      })
      ctx.stroke()
      positions.forEach(({ point, x: column }, index) => {
        if (positions.length <= 60 || ((index === 0 || point.gapBefore) && (positions[index + 1]?.point.gapBefore ?? true))) {
          ctx.beginPath()
          ctx.arc(column, y(point.value), 3, 0, Math.PI * 2)
          ctx.fill()
        }
      })
      ctx.restore()
    }

    const observer = new ResizeObserver(([entry]) => {
      if (entry) draw(entry.contentRect.width, entry.contentRect.height, element, context)
    })
    observer.observe(element)
    return () => { observer.disconnect() }
  }, [points.length, series, from, to])

  function inspect(event: PointerEvent<HTMLCanvasElement>) {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left
    const positions = markers.current
    let low = 0
    let high = positions.length
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      if ((positions[middle]?.x ?? Infinity) < x) low = middle + 1
      else high = middle
    }
    const before = positions[low - 1]
    const after = positions[low]
    const nearest = before && (!after || x - before.x < after.x - x) ? before : after
    setHovered(nearest && Math.abs(nearest.x - x) <= 24 ? nearest : undefined)
  }

  return (
    <>
      <Box sx={{ position: 'relative' }}>
        <Box component="canvas" ref={canvas} role="img" onPointerMove={inspect} onPointerDown={inspect}
          onPointerLeave={() => { setHovered(undefined) }}
          aria-label={`График ${metric}${unit ? `, ${unit}` : ''}. Точек: ${points.length}. Значения также доступны в таблице.`}
          sx={{ display: 'block', width: '100%', height: { xs: 220, sm: 285 } }} />
        {active && <>
          <Box sx={{ pointerEvents: 'none', position: 'absolute', top: 14, bottom: 31, left: active.x, borderLeft: '1px dashed', borderColor: 'primary.main' }} />
          <Paper role="tooltip" sx={{
            pointerEvents: 'none', position: 'absolute', top: 8, p: 1, boxShadow: 2,
            left: `clamp(0px, calc(${active.x}px - 88px), calc(100% - 195px))`,
          }}>
            <Typography variant="caption" component="p">{formatDate(active.point.ts)}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatNumber(active.point.value)} {unit}</Typography>
            {active.point.samples != null &&
              <Typography variant="caption" component="p">
                Мин. {formatNumber(active.point.min)} · макс. {formatNumber(active.point.max)} · отсчётов {formatNumber(active.point.samples)}
              </Typography>}
          </Paper>
        </>}
      </Box>
      {series.some((point) => point.gapBefore) &&
        <Typography variant="caption" color="text.secondary">Разрывы на графике показывают интервалы без измерений.</Typography>}
    </>
  )
}
