import type { TelemetryPoint } from '../../../shared/api/platform'

export type TimeRange = { start: number; end: number }
export type PlotPoint = TelemetryPoint & { time: number; gapBefore: boolean }

const second = 1_000
const minute = 60 * second
const hour = 60 * minute
const day = 24 * hour

const timeSteps = [
  1, 2, 5, 10, 20, 50, 100, 200, 500,
  second, 2 * second, 5 * second, 10 * second, 15 * second, 30 * second,
  minute, 2 * minute, 5 * minute, 10 * minute, 15 * minute, 30 * minute,
  hour, 2 * hour, 3 * hour, 6 * hour, 12 * hour, day, 2 * day, 7 * day, 14 * day, 30 * day,
]

export function prepareSeries(points: TelemetryPoint[], resolution: string): PlotPoint[] {
  const timed = points.map((point) => ({ ...point, time: Date.parse(point.ts) }))
  const intervals = timed.slice(1).map((point, index) => point.time - (timed[index]?.time ?? point.time))
  const sorted = intervals.filter((duration) => duration > 0).sort((a, b) => a - b)
  const usualInterval = sorted.length >= 2 ? sorted[Math.floor((sorted.length - 1) / 2)] ?? 0 : 0
  const gap = resolution === '1m' ? minute * 1.5
    : resolution === '1h' ? 1.5 * hour
      : Math.max(5 * minute, 3 * usualInterval)
  return timed.map((point, index) => ({ ...point, gapBefore: index > 0 && (intervals[index - 1] ?? 0) > gap }))
}

export function clampRange(start: number, duration: number, limits: TimeRange): TimeRange {
  const width = Math.min(duration, limits.end - limits.start)
  const left = Math.max(limits.start, Math.min(start, limits.end - width))
  return { start: left, end: left + width }
}

export function fitMeasurements(first: number, last: number, limits: TimeRange, resolution: string): TimeRange {
  const bucket = resolution === '1h' ? hour : resolution === '1m' ? minute : second
  const measured = last - first
  const duration = Math.max(measured * 1.16, 2 * bucket)
  return clampRange(first - (duration - measured) / 2, duration, limits)
}

export function zoomTimeRange(range: TimeRange, factor: number, anchor: number, limits: TimeRange): TimeRange {
  const current = range.end - range.start
  const duration = Math.max(1, Math.round(current * factor))
  return clampRange(range.start + (current - duration) * anchor, duration, limits)
}

export function timeTicks(range: TimeRange, count: number) {
  const target = (range.end - range.start) / count
  const step = timeSteps.find((candidate) => candidate >= target) ?? Math.ceil(target / (30 * day)) * 30 * day
  const first = Math.ceil(range.start / step) * step
  const ticks = Array.from({ length: Math.floor((range.end - first) / step) + 1 }, (_, index) => first + step * index)
  const sameDay = new Date(range.start).toDateString() === new Date(range.end).toDateString()
  const format = new Intl.DateTimeFormat('ru-RU', {
    day: sameDay ? undefined : 'numeric',
    month: sameDay ? undefined : 'short',
    hour: step < day ? '2-digit' : undefined,
    minute: step < day ? '2-digit' : undefined,
    second: step < minute ? '2-digit' : undefined,
    fractionalSecondDigits: step < second ? 3 : undefined,
  })
  return { ticks: ticks.length >= 2 ? ticks : [range.start, range.end], format }
}

export function valueTicks(points: PlotPoint[]) {
  const min = Math.min(...points.map((point) => point.min ?? point.value))
  const max = Math.max(...points.map((point) => point.max ?? point.value))
  const padding = min === max ? Math.max(Math.abs(min) * 0.02, 0.01) : (max - min) * 0.04
  const target = (max - min + 2 * padding) / 4
  const magnitude = 10 ** Math.floor(Math.log10(target))
  const step = ([1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= target) ?? 10) * magnitude
  const first = Math.floor((min - padding) / step)
  const last = Math.ceil((max + padding) / step)
  const ticks = Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step)
  return { min: first * step, max: last * step, ticks }
}
