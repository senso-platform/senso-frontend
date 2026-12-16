const metricLabels = new Map([
  ['temperature', 'Температура'],
  ['humidity', 'Влажность'],
  ['co2_ppm', 'CO₂'],
  ['illuminance', 'Освещённость'],
  ['pressure', 'Давление'],
])

const unitLabels = new Map([
  ['CEL', '°C'],
  ['PCT', '%'],
  ['PPM', 'ppm'],
])

export function metricLabel(metric: string) {
  return metricLabels.get(metric) ?? metric
}

export function unitLabel(unit?: string) {
  return unit ? unitLabels.get(unit) ?? unit : undefined
}
