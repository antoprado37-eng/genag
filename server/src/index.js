/**
 * GENAG IA — Etapa 7: servidor intermedio (Cloudflare Worker, plan gratuito).
 *
 * La app pide el diseño acá y este servidor llama a los proveedores con
 * claves que viven SOLO como secretos de Cloudflare (nunca en el repo
 * ni en el navegador de la gente):
 *
 *   wrangler secret put GEMINI_API_KEY
 *   wrangler secret put GROQ_API_KEY
 *   wrangler secret put OPENROUTER_API_KEY
 *
 * Cadena con reintentos: si un modelo responde 503/429, se espera y se
 * reintenta; si sigue caído, salta al siguiente proveedor. Así un
 * proveedor saturado no se traduce en un error para el usuario.
 *
 * Contrato: POST /api/plan  { messages, temperature?, maxTokens? }
 *           -> 200 con el JSON del modelo ({ proposals: [...] })
 *           -> 503 { error } si todos los proveedores fallaron
 *           GET  /api/health -> { ok, providers: [...] } (sin claves)
 *
 * Despliegue: ver PUBLICAR.md en la raíz del repo.
 */

const PROVIDER_DEFS = [
  {
    name: 'gemini',
    envKey: 'GEMINI_API_KEY',
    envModel: 'GEMINI_MODEL',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-3.5-flash-lite',
  },
  {
    name: 'groq',
    envKey: 'GROQ_API_KEY',
    envModel: 'GROQ_MODEL',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
  },
  {
    name: 'openrouter',
    envKey: 'OPENROUTER_API_KEY',
    envModel: 'OPENROUTER_MODEL',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/free',
  },
]

const MAX_BODY_BYTES = 200_000
const PROVIDER_TIMEOUT_MS = 25_000
const RATE_LIMIT_PER_MINUTE = 20
const hitsByIp = new Map()

const espera = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function corsHeaders(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  }
}

function jsonResponse(env, body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(env) },
  })
}

function configuredProviders(env) {
  return PROVIDER_DEFS.filter((def) => env[def.envKey]).map((def) => ({
    name: def.name,
    baseUrl: def.baseUrl,
    model: env[def.envModel] || def.defaultModel,
    apiKey: env[def.envKey],
  }))
}

function rateLimited(request) {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For') ||
    'desconocida'
  const now = Date.now()
  const windowStart = now - 60_000
  const hits = (hitsByIp.get(ip) ?? []).filter((t) => t > windowStart)
  hits.push(now)
  hitsByIp.set(ip, hits)
  if (hitsByIp.size > 5000) hitsByIp.clear()
  return hits.length > RATE_LIMIT_PER_MINUTE
}

function extractJson(content) {
  try {
    return JSON.parse(content)
  } catch {
    const start = content.indexOf('{')
    const end = content.lastIndexOf('}')
    if (start < 0 || end <= start) throw new Error('invalid-json')
    return JSON.parse(content.slice(start, end + 1))
  }
}

async function callProvider(provider, payload) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS)
  try {
    const response = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${provider.apiKey}`,
        'X-Title': 'GENAG Studio',
      },
      body: JSON.stringify({
        model: provider.model,
        messages: payload.messages,
        temperature: payload.temperature,
        max_tokens: payload.maxTokens,
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    })
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status}`)
      error.status = response.status
      throw error
    }
    const data = await response.json()
    const content = data.choices?.[0]?.message?.content
    if (!content) throw new Error('empty')
    return extractJson(content)
  } finally {
    clearTimeout(timer)
  }
}

const isRetryable = (error) =>
  error?.status === 429 ||
  error?.status === 503 ||
  (typeof error?.status === 'number' && error.status >= 500) ||
  error?.name === 'AbortError' ||
  error instanceof TypeError

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env) })
    }

    if (url.pathname === '/api/health') {
      return jsonResponse(env, {
        ok: true,
        providers: configuredProviders(env).map((p) => p.name),
      })
    }

    if (url.pathname !== '/api/plan' || request.method !== 'POST') {
      return jsonResponse(env, { error: 'Ruta no encontrada' }, 404)
    }

    if (rateLimited(request)) {
      return jsonResponse(
        env,
        { error: 'Demasiadas solicitudes. Esperá un minuto y probá de nuevo.' },
        429,
      )
    }

    const declaredLength = Number(request.headers.get('Content-Length') ?? 0)
    if (declaredLength > MAX_BODY_BYTES) {
      return jsonResponse(env, { error: 'Pedido demasiado grande' }, 413)
    }

    let body
    try {
      body = await request.json()
    } catch {
      return jsonResponse(env, { error: 'JSON inválido' }, 400)
    }

    const messages = Array.isArray(body?.messages)
      ? body.messages.filter(
          (m) => m && typeof m.content === 'string' && typeof m.role === 'string',
        )
      : []
    if (messages.length === 0) {
      return jsonResponse(env, { error: 'Faltan los mensajes' }, 400)
    }
    const payload = {
      messages,
      temperature: Math.min(1, Math.max(0, Number(body.temperature ?? 0.7))),
      maxTokens: Math.min(8192, Math.max(256, Number(body.maxTokens ?? 4096))),
    }

    const providers = configuredProviders(env)
    if (providers.length === 0) {
      return jsonResponse(
        env,
        { error: 'Servidor de IA sin proveedor configurado' },
        503,
      )
    }

    let lastError
    for (const provider of providers) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          return jsonResponse(env, await callProvider(provider, payload))
        } catch (error) {
          lastError = error
          if (isRetryable(error) && attempt === 1) {
            await espera(1200)
            continue
          }
          break
        }
      }
    }

    return jsonResponse(
      env,
      {
        error: 'Todos los proveedores de IA están ocupados ahora mismo',
        detail: lastError?.status ? `HTTP ${lastError.status}` : String(lastError ?? ''),
      },
      503,
    )
  },
}
