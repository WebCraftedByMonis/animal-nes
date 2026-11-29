// If REDIS_URL is not set, skip everything — no import, no client, no
// connection attempts. The `redis` package is only loaded on first use.

const CONNECT_TIMEOUT_MS = 2000

let client: any | null = null
let connectPromise: Promise<void> | null = null
let createClientFn: typeof import('redis').createClient | null = null

async function loadRedisModule() {
  if (!createClientFn) {
    const mod = await import('redis')
    createClientFn = mod.createClient
  }
}

async function getClient(): Promise<any | null> {
  const redisUrl = process.env.REDIS_URL
  if (!redisUrl) return null

  if (!client) {
    await loadRedisModule()
    const [host, portStr] = redisUrl.split(':')
    client = createClientFn!({
      socket: {
        host,
        port: Number(portStr),
        connectTimeout: CONNECT_TIMEOUT_MS,
        reconnectStrategy: false,
      },
      password: process.env.REDIS_TOKEN,
    })
    client.on('error', (err: Error) => console.error('[Redis] client error:', err.message))
  }
  return client
}

export function withTimeout<T>(promise: Promise<T>, ms: number = CONNECT_TIMEOUT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Redis operation timed out after ${ms}ms`)), ms)
    promise.then(
      (value) => { clearTimeout(timer); resolve(value) },
      (err) => { clearTimeout(timer); reject(err) }
    )
  })
}

export async function getConnectedRedisClient(): Promise<any | null> {
  const c = await getClient()
  if (!c) return null

  if (!c.isOpen) {
    if (!connectPromise) {
      connectPromise = withTimeout(c.connect(), CONNECT_TIMEOUT_MS).then(
        () => undefined,
        (err: Error) => {
          console.error('[Redis] connect failed:', err.message)
          connectPromise = null
        }
      )
    }
    await connectPromise
  }

  return c.isOpen ? c : null
}
