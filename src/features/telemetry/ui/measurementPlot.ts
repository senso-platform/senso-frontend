import { timeTicks, valueTicks } from '../model/measurementChart'
import type { PlotPoint, TimeRange } from '../model/measurementChart'
import { formatNumber } from '../../../shared/ui/resource'

export type PlotMarker = { point: PlotPoint; x: number; y: number }
export type PlotSize = { width: number; height: number }
export type Plot = { left: number; right: number; top: number; bottom: number; markers: PlotMarker[] }

export function drawMeasurementPlot(
  surface: HTMLCanvasElement, { width, height }: PlotSize, range: TimeRange, points: PlotPoint[],
): Plot | undefined {
  const ctx = surface.getContext('2d')
  if (!ctx || width < 140 || height < 80) return

  const ratio = window.devicePixelRatio || 1
  surface.width = Math.round(width * ratio)
  surface.height = Math.round(height * ratio)
  ctx.scale(ratio, ratio)
  ctx.font = '12px Roboto, Arial, sans-serif'
  ctx.textBaseline = 'middle'
  const values = points.length ? valueTicks(points) : undefined
  const labels = values?.ticks.map(formatNumber) ?? []
  const left = Math.max(16, ...labels.map((label) => ctx.measureText(label).width + 13))
  const right = width - 12
  const top = 14
  const bottom = height - 31
  const x = (ts: number) => left + (ts - range.start) / (range.end - range.start) * (right - left)

  const time = timeTicks(range, Math.max(2, Math.floor((right - left) / 112)))
  ctx.textAlign = 'center'
  ctx.fillStyle = '#506079'
  ctx.strokeStyle = '#EDF1F6'
  for (const tick of time.ticks) {
    const column = x(tick)
    const label = time.format.format(tick)
    const half = ctx.measureText(label).width / 2
    ctx.beginPath()
    ctx.moveTo(column, top)
    ctx.lineTo(column, bottom)
    ctx.stroke()
    ctx.fillText(label, Math.max(half, Math.min(column, width - half)), bottom + 17)
  }
  const plot = { left, right, top, bottom }
  if (!values) return { ...plot, markers: [] }

  const { min, max, ticks } = values
  const y = (value: number) => bottom - (value - min) / (max - min) * (bottom - top)
  ctx.textAlign = 'right'
  ctx.strokeStyle = '#DCE2EA'
  ticks.forEach((value, index) => {
    const row = y(value)
    ctx.beginPath()
    ctx.moveTo(left, row)
    ctx.lineTo(right, row)
    ctx.stroke()
    ctx.fillText(labels[index] ?? '', left - 8, row)
  })

  const markers = points.map((point) => ({ point, x: x(point.time), y: y(point.value) }))
  ctx.save()
  ctx.beginPath()
  ctx.rect(Math.max(0, left - 4), top - 4, right - left + 8, bottom - top + 8)
  ctx.clip()
  ctx.strokeStyle = '#A9C6F8'
  ctx.beginPath()
  for (const { point, x: column } of markers) {
    if (point.min == null || point.max == null) continue
    ctx.moveTo(column, y(point.min))
    ctx.lineTo(column, y(point.max))
  }
  ctx.stroke()
  ctx.strokeStyle = '#2563EB'
  ctx.fillStyle = '#2563EB'
  ctx.lineWidth = 2
  ctx.beginPath()
  markers.forEach(({ point, x: column, y: row }, index) => {
    if (index === 0 || point.gapBefore) ctx.moveTo(column, row)
    else ctx.lineTo(column, row)
  })
  ctx.stroke()
  markers.forEach(({ point, x: column, y: row }, index) => {
    if (markers.length <= 60 || ((index === 0 || point.gapBefore) && (markers[index + 1]?.point.gapBefore ?? true))) {
      ctx.beginPath()
      ctx.arc(column, row, 3, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  ctx.restore()
  return { ...plot, markers }
}
