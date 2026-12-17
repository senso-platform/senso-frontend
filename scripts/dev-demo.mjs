import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'
import { createServer } from 'vite'

const frontend = fileURLToPath(new URL('../', import.meta.url))
const backend = join(frontend, '..', 'senso-backend')
const envFile = existsSync(join(backend, 'deploy/.env')) ? 'deploy/.env' : 'deploy/.env.example'
const composeArgs = ['compose', '--env-file', envFile, '-f', 'deploy/docker-compose.yml', '-f', 'deploy/docker-compose.mqtt-auth.yml']
const stateFile = join(frontend, '.senso-demo.local')
const emulatorName = `senso-demo-${process.pid}-${randomBytes(3).toString('hex')}`
const shutdown = new AbortController()
const { signal } = shutdown
const core = 'http://localhost:8080'
const services = [
  { module: 'core-app', name: 'Core', url: core, role: 'CORE', args: ['--senso.devices.mqtt-auth.enabled=true'] },
  { module: 'ingest-app', name: 'Ingest', url: 'http://localhost:8082', role: 'INGEST', args: [] },
]
let vite
let emulatorStarted = false

process.once('SIGINT', () => shutdown.abort())
process.once('SIGTERM', () => shutdown.abort())

function run(command, args, { env = process.env, capture = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: backend, env, signal, stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    })
    let stdout = ''
    let stderr = ''
    child.stdout?.setEncoding('utf8').on('data', (chunk) => { stdout = (stdout + chunk).slice(-64_000) })
    child.stderr?.setEncoding('utf8').on('data', (chunk) => { stderr = (stderr + chunk).slice(-8_000) })
    child.once('error', reject)
    child.once('close', (code) => {
      if (code === 0) resolve(stdout)
      else reject(new Error(`${command} ${args[0]} завершился с кодом ${code ?? 'остановлен'}${stderr ? `\n${stderr.trim()}` : ''}`))
    })
  })
}

async function waitFor(description, check, timeout = 25_000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    signal.throwIfAborted()
    const result = await check()
    if (result) return result
    await delay(350, undefined, { signal })
  }
  throw new Error(`Не удалось дождаться ${description}.`)
}

async function ready(url) {
  try {
    const response = await fetch(`${url}/actuator/health/readiness`, { signal: AbortSignal.any([signal, AbortSignal.timeout(1_500)]) })
    return response.ok && (await response.json()).status === 'UP'
  } catch {
    return false
  }
}

function builtJar(module) {
  const target = join(backend, module, 'target')
  const jars = readdirSync(target)
    .filter((name) => name.startsWith(`${module}-`) && name.endsWith('.jar.original'))
    .map((name) => join(target, name.replace(/\.original$/, '')))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
  if (!jars.length) throw new Error(`Сборка не создала исполняемый JAR в ${module}/target.`)
  return jars[0]
}

async function startBackend() {
  const running = await Promise.all(services.map(({ url }) => ready(url)))
  const missing = services.filter((_, index) => !running[index])
  let java
  let javaEnv
  if (missing.length) {
    const javaHome = process.env.SENSO_DEMO_JAVA_HOME ?? process.env.JAVA_HOME
    const executable = process.platform === 'win32' ? 'java.exe' : 'java'
    java = javaHome ? join(javaHome, 'bin', executable) : executable
    javaEnv = javaHome ? { ...process.env, JAVA_HOME: javaHome, PATH: `${join(javaHome, 'bin')}${delimiter}${process.env.PATH}` } : process.env
    await run(java, ['-version'], { env: javaEnv, capture: true }).catch((error) => {
      signal.throwIfAborted()
      throw new Error('Для запуска Core и Ingest нужен JDK 21. Укажите JAVA_HOME или SENSO_DEMO_JAVA_HOME.', { cause: error })
    })
  }

  console.log('Запускаю PostgreSQL и RabbitMQ…')
  await run('docker', [...composeArgs, 'up', '-d', '--wait', 'postgres', 'rabbitmq'])
  if (!missing.length) return

  if (!existsSync(join(backend, 'contracts/openapi/senso-api.v1.yaml'))) {
    await run('git', ['submodule', 'update', '--init', '--', 'contracts'])
  }
  console.log('Собираю бэкенд…')
  const buildArgs = ['-B', '-ntp', '-pl', missing.map(({ module }) => module).join(','), '-am', '-DskipTests', 'package']
  const build = process.platform === 'win32'
    ? run(process.env.ComSpec ?? 'cmd.exe', ['/d', '/c', `mvnw.cmd ${buildArgs.join(' ')}`], { env: javaEnv })
    : run('./mvnw', buildArgs, { env: javaEnv })
  await build

  const { services: config } = JSON.parse(await run('docker', [...composeArgs, 'config', '--format', 'json'], { capture: true }))
  const localEnv = { ...parseEnv(readFileSync(join(backend, envFile), 'utf8')), ...process.env }
  const db = config.postgres.environment
  const port = (service, internal) => config[service].ports.find(({ target }) => target === internal).published
  for (const service of missing) {
    const env = {
      ...javaEnv,
      SENSO_DB_URL: `jdbc:postgresql://localhost:${port('postgres', 5432)}/${db.POSTGRES_DB}`,
      SENSO_DB_USER: db.POSTGRES_USER,
      SENSO_DB_PASSWORD: db.POSTGRES_PASSWORD,
      SENSO_RABBIT_HOST: 'localhost',
      SENSO_RABBIT_AMQP_PORT: String(port('rabbitmq', 5672)),
      SENSO_RABBIT_USER: localEnv[`SENSO_RABBIT_${service.role}_USER`],
      SENSO_RABBIT_PASSWORD: localEnv[`SENSO_RABBIT_${service.role}_PASSWORD`],
    }
    console.log(`Запускаю ${service.name}…`)
    void run(java, ['-jar', builtJar(service.module), '--spring.profiles.active=local',
      '--logging.level.dev.senso=INFO', ...service.args], { env }).then(
      () => shutdown.abort(new Error(`${service.name} остановился.`)),
      (error) => shutdown.abort(error),
    )
  }
  await Promise.all(missing.map((service) => waitFor(`готовности ${service.name}`, () => ready(service.url), 60_000)))
}

function saveState(state) {
  const temporary = `${stateFile}-${process.pid}.local`
  writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 })
  renameSync(temporary, stateFile)
}

function readState() {
  if (existsSync(stateFile)) return JSON.parse(readFileSync(stateFile, 'utf8'))
  const state = {
    email: `senso-demo-${randomBytes(4).toString('hex')}@example.test`,
    password: `Senso-${randomBytes(12).toString('base64url')}`,
  }
  saveState(state)
  return state
}

async function api(path, { body, token, accept = [] } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${core}/api/v1${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers, body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
  })
  if (accept.includes(response.status)) return undefined
  if (!response.ok) throw new Error(`${path} вернул HTTP ${response.status}.`)
  return response.json()
}

async function setupGateway() {
  const state = readState()
  const body = { email: state.email, password: state.password }
  let login = await api('/auth/login', { body, accept: [401] })
  if (!login) {
    await api('/auth/register', { body: { ...body, displayName: 'Senso Demo' } })
    login = await api('/auth/login', { body })
  }
  const { accessToken: token } = login
  if (!state.gateway || !await api(`/gateways/${state.gateway.id}`, { token, accept: [404] })) {
    const { gateway, mqttPassword } = await api('/gateways', { token, body: { name: 'Демо-шлюз' } })
    state.gateway = { id: gateway.id, externalId: gateway.externalId, mqttPassword }
    saveState(state)
  }
  return { state, token }
}

function emulate(gateway, ...command) {
  emulatorStarted = true
  return run('docker', [...composeArgs, '--profile', 'emulator', 'run', '--rm', '--no-deps', '-T',
    '--name', emulatorName, 'emulator', ...command], {
    capture: true,
    env: { ...process.env, SENSO_EMULATOR_GATEWAY_ID: gateway.externalId, SENSO_EMULATOR_PASSWORD: gateway.mqttPassword },
  }).catch((error) => {
    signal.throwIfAborted()
    throw new Error(`Эмулятор не выполнил ${command[0]}. Проверьте запуск Core с --senso.devices.mqtt-auth.enabled=true.\n${error.message}`)
  })
}

async function main() {
  if (!existsSync(join(backend, 'deploy/docker-compose.yml'))) {
    throw new Error('Поместите senso-backend рядом с senso-frontend.')
  }
  // Отдельный порт позволяет одновременно использовать обычный npm run dev.
  vite = await createServer({ root: frontend, cacheDir: 'node_modules/.vite-demo',
    server: { host: 'localhost', port: 5174, strictPort: true } })
  await vite.listen()

  await startBackend()
  console.log('Готовлю MQTT-эмулятор…')
  await run('docker', [...composeArgs, '--profile', 'emulator', 'build', 'emulator'], { capture: true })

  const { state, token } = await setupGateway()
  const { gateway } = state
  await emulate(gateway, 'discover')
  const sensor = await waitFor('обнаружения sensor-001', async () => {
    const { items } = await api(`/devices?gatewayId=${gateway.id}`, { token })
    return items.find((device) => device.externalId === 'sensor-001' && device.status !== 'REJECTED')
  })
  if (sensor.status === 'PENDING') await api(`/devices/${sensor.id}:approve`, { token, body: {} })
  if (sensor.status === 'DISABLED') await api(`/devices/${sensor.id}:enable`, { token, body: {} })
  await emulate(gateway, 'anomaly')

  let firstSession = true
  const start = Date.now()
  while (!signal.aborted) {
    const session = emulate(gateway, 'normal', '--duration', '3600', '--interval', '2')
    if (firstSession) {
      await Promise.race([
        waitFor('свежих измерений', async () => {
          const measurements = await api(`/devices/${sensor.id}/latest`, { token })
          return measurements.some(({ ts }) => Date.parse(ts) >= start)
        }),
        session.then(() => { throw new Error('Эмулятор завершился до получения измерений.') }),
      ])
      const url = vite.resolvedUrls.local[0]
      console.log(`\nДемо открыто на ${url}\nПочта ${state.email}\nПароль ${state.password}`)
      console.log(`График ${new URL(`devices/${sensor.id}`, url)}\nЭмулятор отправляет измерения каждые 2 секунды. Для остановки нажмите Ctrl+C.\n`)
      firstSession = false
    }
    await session
  }
}

try {
  await main()
} catch (error) {
  const cause = signal.aborted ? signal.reason : error
  if (cause?.name !== 'AbortError') {
    console.error(`\nДемо Senso: ${cause?.message ?? cause}`)
    process.exitCode = 1
  }
} finally {
  shutdown.abort()
  if (emulatorStarted) {
    await new Promise((resolve) => {
      const stop = spawn('docker', ['stop', '--time', '2', emulatorName], { stdio: 'ignore' })
      stop.once('error', resolve)
      stop.once('close', resolve)
    })
  }
  await vite?.close()
}
