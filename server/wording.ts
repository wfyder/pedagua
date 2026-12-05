import { introductions, parseIntroduction } from './assistant.ts'

export async function generateIntroduction() {
  const endpoint = process.env.PEDAGUA_LLM_URL || process.env.GEOCODESAL_LLM_URL
  const token = process.env.PEDAGUA_LLM_TOKEN || process.env.GEOCODESAL_LLM_TOKEN
  const model = process.env.PEDAGUA_LLM_MODEL || process.env.GEOCODESAL_LLM_MODEL
  if (!endpoint || !token || !model) return undefined

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        model,
        max_tokens: 48,
        messages: [{ role: 'user', content: `Responda apenas com uma destas frases de abertura, sem aspas: ${introductions.join(' | ')}` }],
      }),
      signal: AbortSignal.timeout(2500),
    })
    if (!response.ok) return undefined
    const result: unknown = await response.json()
    if (!result || typeof result !== 'object' || !('choices' in result) || !Array.isArray(result.choices)) return undefined
    const first: unknown = result.choices[0]
    if (!first || typeof first !== 'object' || !('message' in first)) return undefined
    const message = first.message
    if (!message || typeof message !== 'object' || !('content' in message)) return undefined
    return parseIntroduction(typeof message.content === 'string' ? message.content.trim() : undefined)
  } catch {
    return undefined
  }
}
