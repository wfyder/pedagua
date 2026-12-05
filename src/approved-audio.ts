// O serviço também pode emitir uma resposta automática durante o commit da fala.
// Cada fluxo só segue ao alto-falante após a confirmação do texto e do ID.
export class ApprovedAudio {
  private chunks = new Map<string, string[]>()
  private size = 0
  private expected: string

  constructor(text: string) { this.expected = text }

  append(id: string, base64: string) {
    this.size += base64.length
    if (!base64 || this.size > 8_000_000) throw new Error('Áudio de resposta inválido. Consulte o texto.')
    const buffer = this.chunks.get(id) ?? []
    buffer.push(base64)
    this.chunks.set(id, buffer)
  }

  finish(id: string, status: string, transcript?: string) {
    const chunks = this.chunks.get(id)
    this.chunks.delete(id)
    if (status !== 'completed' || transcript !== this.expected) return
    if (!chunks?.length) throw new Error('A resposta está disponível em texto. O áudio não chegou.')
    return chunks
  }
}
