import type { ZodType } from 'zod'
import { errorSchema } from '../shared/contracts.ts'

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}
export const json = (value: unknown, status = 200, headers?: HeadersInit) =>
  Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

export async function payload<T>(req: Request, schema: ZodType<T>) {
  if (req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') throw new HttpError(415, 'Use application/json.')
  const limit = 3000
  if (Number(req.headers.get('content-length')) > limit) throw new HttpError(413, 'Pedido muito longo.')
  const reader = req.body?.getReader()
  if (!reader) throw new HttpError(400, 'Envie um objeto JSON.')
  let size = 0
  let text = ''
  const decoder = new TextDecoder()
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) { void reader.cancel(); throw new HttpError(413, 'Pedido muito longo.') }
      text += decoder.decode(value, { stream: true })
    }
    const result = schema.safeParse(JSON.parse(text + decoder.decode()))
    if (result.success) return result.data
  } catch (error) { if (error instanceof HttpError) throw error }
  finally { reader.releaseLock() }
  throw new HttpError(400, 'Confira os campos e o tamanho da pergunta.')
}
export function failure(error: unknown) {
  const expected = error instanceof HttpError
  return json(errorSchema.parse({ erro: expected ? error.message : 'Falha ao processar o pedido.' }), expected ? error.status : 500)
}
