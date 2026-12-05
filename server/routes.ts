import { answerSchema, catalogSchema, districtId, questionSchema, voiceRequestSchema } from '../shared/contracts.ts'
import { catalog, findDistrict, occurrences } from './monitor.ts'
import { assistantReply, introductions } from './assistant.ts'
import { createVoiceSession, guardVoiceSession } from './grok.ts'
import { generateIntroduction } from './wording.ts'
import { failure, HttpError, json, payload } from './http.ts'

function lookup(id: string) {
  if (!districtId.safeParse(id).success) throw new HttpError(400, 'Identificador de bairro inválido.')
  const district = findDistrict(id)
  if (!district) throw new HttpError(404, 'Bairro indisponível.')
  return district
}
export async function handleRequest(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url)
    const path = url.pathname.replace(/\/$/, '')
    const districts = /^\/api\/bairros(?:\/([^/]+)(?:\/(monitoramento|ocorrencias))?)?$/.exec(path)
    const assistant = path === '/api/assistente'
    const voice = path === '/api/voz/sessao'
    if (!districts && !assistant && !voice) throw new HttpError(404, 'Rota indisponível.')
    const method = districts ? 'GET' : 'POST'
    if (req.method !== method) return json({ erro: 'Método inválido.' }, 405, { Allow: method })
    if (districts) {
      if (!districts[1]) {
        const id = url.searchParams.get('id')
        return json(id === null ? catalog : catalogSchema.parse({ modo: 'simulado', bairros: [lookup(id)] }))
      }
      const district = lookup(districts[1])
      if (districts[2] === 'monitoramento') return json(district.monitoramento)
      if (districts[2] === 'ocorrencias') return json(occurrences(district.id))
      return json(district)
    }
    if (voice) {
      const input = await payload(req, voiceRequestSchema)
      lookup(input.bairro)
      guardVoiceSession(req)
      return json(await createVoiceSession())
    }
    const input = await payload(req, questionSchema)
    const answer = assistantReply(input.pergunta, lookup(input.bairro), input.contexto)
    const abertura = answer.resposta.startsWith(introductions[0]) ? await generateIntroduction() : undefined
    if (abertura) answer.resposta = answer.resposta.replace(introductions[0], abertura)
    return json(answerSchema.parse({ ...answer, abertura }))
  } catch (error) { return failure(error) }
}
