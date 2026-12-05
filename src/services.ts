import { z } from 'zod'
import { answerSchema, catalogSchema, errorSchema, occurrencesSchema, secretSchema } from '../shared/contracts'
import type { ConversationContext, District } from '../shared/contracts'

// Cópia gerada pelo servidor durante o build, disponível também sem rede.
declare const __SIMULATED_CATALOG__: z.infer<typeof catalogSchema>
declare const __MAP_LEGEND__: { rotulo: string; cor: string }[]
export const localCatalog = __SIMULATED_CATALOG__
export const mapLegend = __MAP_LEGEND__

async function api<T>(path: string, schema: z.ZodType<T>, body?: unknown, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(12000)
  let response: Response
  try {
    response = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST', headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch {
    if (signal?.aborted) throw signal.reason
    throw new Error(timeout.aborted ? 'O servidor demorou a responder. Tente novamente.' : 'Sem conexão com o servidor. Tente novamente.')
  }
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = errorSchema.safeParse(data)
    throw new Error(error.success ? error.data.erro : `Falha HTTP ${response.status}. Tente novamente.`)
  }
  const result = schema.safeParse(data)
  if (!result.success) throw new Error('O servidor retornou dados inválidos. Tente novamente.')
  return result.data
}

export const loadDistricts = () => api('/api/bairros', catalogSchema)
export const ask = (pergunta: string, bairro: string, signal?: AbortSignal, contexto?: ConversationContext) => api('/api/assistente', answerSchema, { pergunta, bairro, contexto }, signal)
export const openVoiceSession = (bairro: District['id'], signal: AbortSignal) => api('/api/voz/sessao', secretSchema, { bairro }, signal)

export const loadOccurrences = (id: string, signal: AbortSignal) => api('/api/bairros/' + encodeURIComponent(id) + '/ocorrencias', occurrencesSchema, undefined, signal)
