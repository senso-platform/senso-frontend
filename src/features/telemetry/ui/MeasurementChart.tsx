import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { Box, Button, ButtonGroup, Paper, Stack, Typography } from '@mui/material'
import type { TelemetryPoint } from '../../../shared/api/platform'
import { formatDate, formatNumber } from '../../../shared/ui/resource'
import { clampRange, fitMeasurements, prepareSeries, zoomTimeRange } from '../model/measurementChart'
import type { TimeRange } from '../model/measurementChart'
import { drawMeasurementPlot } from './measurementPlot'
import type { Plot, PlotMarker, PlotSize } from './measurementPlot'

type View = TimeRange | 'period' | 'measurements'
type Hover = PlotMarker & { range: TimeRange; size: PlotSize }
type Pan = { pointerId: number; x: number; width: number; range: TimeRange; moved: boolean }

const preciseTime = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3,
})

export function MeasurementChart({ points, metric, unit, from, to, resolution }: {
  points: TelemetryPoint[]; metric: string; unit?: string; from: string; to: string; resolution: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const plot = useRef<Plot>(undefined)
  const pan = useRef<Pan>(undefined)
  const [size, setSize] = useState<PlotSize>()
  const [view, setView] = useState<View>('measurements')
  const [hovered, setHovered] = useState<Hover>()
  const series = useMemo(() => prepareSeries(points, resolution), [points, resolution])
  const limits = useMemo(() => ({ start: Date.parse(from), end: Date.parse(to) }), [from, to])
  const first = series[0]
  const last = series.at(-1)
  const measured = useMemo(
    () => fitMeasurements(first?.time ?? limits.start, last?.time ?? limits.end, limits, resolution),
    [first, last, limits, resolution],
  )
  const range = view === 'period' ? limits : view === 'measurements' ? measured : view
  const duration = range.end - range.start
  const canZoomOut = duration < limits.end - limits.start
  const visible = useMemo(() => series.filter(({ time }) => time >= range.start && time <= range.end), [series, range])
  const active = hovered?.range === range && hovered.size === size && visible.includes(hovered.point) ? hovered : undefined

  function zoom(factor: number, anchor = 0.5) {
    setHovered(undefined)
    setView((current) => zoomTimeRange(
      current === 'period' ? limits : current === 'measurements' ? measured : current, factor, anchor, limits,
    ))
  }

  function selectView(next: View) {
    setHovered(undefined)
    setView(next)
  }

  const wheel = useEffectEvent((event: WheelEvent) => {
    const bounds = plot.current
    const element = canvas.current
    if (!bounds || !element || !event.ctrlKey || !event.deltaY) return
    const x = event.clientX - element.getBoundingClientRect().left
    if (x < bounds.left || x > bounds.right) return
    event.preventDefault()
    zoom(event.deltaY < 0 ? 0.8 : 1.25, (x - bounds.left) / (bounds.right - bounds.left))
  })

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    const onWheel = (event: WheelEvent) => { wheel(event) }
    observer.observe(element)
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      observer.disconnect()
      element.removeEventListener('wheel', onWheel)
    }
  }, [])

  useEffect(() => {
    const element = canvas.current
    if (element && size) plot.current = drawMeasurementPlot(element, size, range, visible)
  }, [range, size, visible])

  function inspect(event: PointerEvent<HTMLCanvasElement>) {
    const bounds = plot.current
    if (!bounds || !size) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    if (y < bounds.top - 4 || y > bounds.bottom + 4) {
      setHovered(undefined)
      return
    }
    const positions = bounds.markers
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
    setHovered(nearest && Math.abs(nearest.x - x) <= 24 ? { ...nearest, range, size } : undefined)
  }

  function startPan(event: PointerEvent<HTMLCanvasElement>) {
    if (!event.isPrimary || event.button !== 0) return
    inspect(event)
    const bounds = plot.current
    if (!bounds || !canZoomOut) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return
    pan.current = { pointerId: event.pointerId, x: event.clientX, width: bounds.right - bounds.left, range, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function movePointer(event: PointerEvent<HTMLCanvasElement>) {
    const drag = pan.current
    if (!drag || drag.pointerId !== event.pointerId) {
      inspect(event)
      return
    }
    const distance = event.clientX - drag.x
    if (!drag.moved && Math.abs(distance) < 4) return
    drag.moved = true
    const span = drag.range.end - drag.range.start
    selectView(clampRange(drag.range.start - distance / drag.width * span, span, limits))
  }

  function navigate(event: KeyboardEvent<HTMLCanvasElement>) {
    switch (event.key) {
      case 'ArrowLeft':
        selectView(clampRange(range.start - duration / 4, duration, limits))
        break
      case 'ArrowRight':
        selectView(clampRange(range.start + duration / 4, duration, limits))
        break
      case '+':
      case '=':
        zoom(0.5)
        break
      case '-':
        zoom(2)
        break
      default:
        return
    }
    event.preventDefault()
  }

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        {first && last && (
          <Typography variant="body2" color="text.secondary">
            {first === last ? `Измерение ${formatDate(first.ts)}` : `Измерения с ${formatDate(first.ts)} по ${formatDate(last.ts)}`}
          </Typography>
        )}
        <Stack role="group" aria-label="Масштаб графика" direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <ButtonGroup size="small">
            <Button aria-label="Уменьшить масштаб" title="Уменьшить масштаб" disabled={!canZoomOut} onClick={() => { zoom(2) }}>−</Button>
            <Button aria-label="Увеличить масштаб" title="Увеличить масштаб" disabled={duration <= 1} onClick={() => { zoom(0.5) }}>+</Button>
          </ButtonGroup>
          <Button size="small" variant={view === 'measurements' ? 'outlined' : 'text'} aria-pressed={view === 'measurements'}
            onClick={() => { selectView('measurements') }}>По измерениям</Button>
          <Button size="small" variant={view === 'period' ? 'outlined' : 'text'} aria-pressed={view === 'period'}
            onClick={() => { selectView('period') }}>Весь период</Button>
        </Stack>
      </Stack>
      <Box sx={{ position: 'relative' }}>
        <Box component="canvas" ref={canvas} role="img" tabIndex={0} onKeyDown={navigate}
          onPointerDown={startPan} onPointerMove={movePointer}
          onPointerLeave={() => { setHovered(undefined) }}
          onLostPointerCapture={() => { pan.current = undefined }}
          aria-label={`График ${metric}${unit ? `, ${unit}` : ''}. В окне ${visible.length} из ${points.length} точек. Стрелки сдвигают окно, плюс и минус меняют масштаб.`}
          sx={{
            display: 'block', width: '100%', height: { xs: 220, sm: 285 }, touchAction: 'pan-y',
            cursor: canZoomOut ? 'grab' : 'crosshair', '&:active': { cursor: canZoomOut ? 'grabbing' : 'crosshair' },
            '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
          }} />
        {!visible.length && (
          <Typography variant="body2" color="text.secondary" sx={{ position: 'absolute', top: '45%', width: '100%', textAlign: 'center', pointerEvents: 'none' }}>
            В этом окне нет измерений
          </Typography>
        )}
        {active && <>
          <Box sx={{ pointerEvents: 'none', position: 'absolute', top: 14, bottom: 31, left: active.x, borderLeft: '1px dashed', borderColor: 'primary.main' }} />
          <Box sx={{
            pointerEvents: 'none', position: 'absolute', left: active.x, top: active.y, width: 10, height: 10,
            transform: 'translate(-50%, -50%)', border: '2px solid', borderColor: 'primary.main', borderRadius: '50%', bgcolor: 'background.paper',
          }} />
          <Paper role="tooltip" sx={{
            pointerEvents: 'none', position: 'absolute', top: 8, p: 1, boxShadow: 2,
            left: `clamp(0px, calc(${active.x}px - 88px), calc(100% - 195px))`,
          }}>
            <Typography variant="caption" component="p">
              {duration < 10_000 ? preciseTime.format(active.point.time) : formatDate(active.point.ts)}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {resolution === 'raw' ? metric : 'Среднее'} · {formatNumber(active.point.value)} {unit}
            </Typography>
            {active.point.samples != null &&
              <Typography variant="caption" component="p">
                Мин. {formatNumber(active.point.min)} · макс. {formatNumber(active.point.max)} · отсчётов {formatNumber(active.point.samples)}
              </Typography>}
          </Paper>
        </>}
      </Box>
      <Typography variant="caption" color="text.secondary">
        Ctrl + колесо меняет масштаб. Перетаскивание сдвигает окно внутри выбранного периода.
        {visible.some((point, index) => index > 0 && point.gapBefore) ? ' Разрывы показывают интервалы без измерений.' : ''}
      </Typography>
    </Stack>
  )
}
