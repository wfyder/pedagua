import { secretSchema } from '../shared/contracts.ts'
import { HttpError } from './http.ts'

// Limite por instância para o endpoint público que cria sessões faturáveis.
const sessions = new Map<string, number>()
let resetAt = 0
export function guardVoiceSession(req: Request, now = Date.now()) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') throw new HttpError(403, 'Abra a conversa no GeoCodesal+.')
  if (now >= resetAt) { sessions.clear(); resetAt = now + 60000 }
  const client = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || 'local'
  const count = sessions.get(client) ?? 0
  if (count >= 5) throw new HttpError(429, 'Muitas tentativas de voz. Aguarde um minuto ou digite.')
  sessions.set(client, count + 1)
}

export async function createVoiceSession(key = process.env.XAI_API_KEY, request: typeof fetch = fetch) {
  if (!key?.trim()) throw new HttpError(503, 'A voz do Grok está sem configuração. Você pode digitar.')
  let response: Response
  try {
    response = await request('https://api.x.ai/v1/realtime/client_secrets', {
      method: 'POST', redirect: 'error', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expires_after: { seconds: 60 } }), signal: AbortSignal.timeout(8000),
    })
  } catch (error) {
    const timeout = error instanceof Error && error.name === 'TimeoutError'
    throw new HttpError(timeout ? 504 : 502, 'A conexão com o serviço de voz falhou. Você pode tentar novamente.')
  }
  if (!response.ok) {
    if (response.status === 429) throw new HttpError(429, 'Limite de sessões de voz atingido. Tente novamente mais tarde.')
    throw new HttpError(502, 'O serviço de voz não autorizou ou não conseguiu iniciar a sessão. Você pode digitar.')
  }
  const secret = secretSchema.safeParse(await response.json().catch(() => null))
  if (!secret.success || secret.data.expires_at <= Date.now() / 1000 || secret.data.value === key) {
    throw new HttpError(502, 'O serviço de voz retornou uma sessão inválida.')
  }
  return secret.data
}
