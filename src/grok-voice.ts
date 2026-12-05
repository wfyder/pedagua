import { z } from 'zod'
import { ask, openVoiceSession } from './services'
import type { AssistantAnswer, ConversationContext } from '../shared/contracts'
import { ApprovedAudio } from './approved-audio'

export type Phase = 'connecting' | 'listening' | 'processing' | 'speaking'
type Callbacks = {
  onPhase: (phase: Phase) => void
  onNotice: (message: string) => void
  onExchange: (question: string, answer: AssistantAnswer) => void
  onEnd: (message: string) => void
}
const rate = 24000
const eventSchema = z.object({ type: z.string(), transcript: z.string().optional(), delta: z.string().optional(),
  session: z.object({ turn_detection: z.object({ type: z.string() }).nullish(), instructions: z.string().optional() }).optional(),
  item_id: z.string().optional(), response_id: z.string().optional(),
  response: z.object({ id: z.string(), status: z.string(), output: z.array(z.object({
    content: z.array(z.object({ type: z.string(), transcript: z.string().optional() })).optional(),
  })).optional() }).optional() })
const instructions = 'Leia o texto da aplicação em português do Brasil, com ritmo natural, pausas breves e tom calmo e acolhedor. Reproduza o texto fornecido integralmente.'
const config = {
  instructions, voice: 'liora', turn_detection: null,
  audio: { input: { format: { type: 'audio/pcm', rate }, transcription: { model: 'grok-transcribe', language_hint: 'pt-BR' } },
    output: { format: { type: 'audio/pcm', rate } } },
}

export class GrokVoice {
  private callbacks: Callbacks
  private district: string
  private abort = new AbortController()
  private socket?: WebSocket
  private audio?: AudioContext
  private mic?: MediaStream
  private worklet?: AudioWorkletNode
  private phase: Phase = 'connecting'
  private deadline?: number
  private playbackEnd = 0
  private chunks = 0
  private voiced = false
  private quietChunks = 0
  private configured = false
  private approved?: ApprovedAudio
  private committedId?: string
  private context?: ConversationContext
  private endAfterPlayback = false

  constructor(district: string, context: ConversationContext | undefined, callbacks: Callbacks) {
    this.district = district
    this.context = context
    this.callbacks = callbacks
  }

  private enter(phase: Phase, timeoutMs: number) {
    this.phase = phase
    this.callbacks.onPhase(phase)
    window.clearTimeout(this.deadline)
    this.deadline = window.setTimeout(() => this.close(phase === 'listening'
      ? 'Sessão encerrada por inatividade. Você pode iniciar outra conversa.'
      : 'O serviço de voz demorou a responder. Tente novamente ou digite.'), timeoutMs)
  }

  async start() {
    this.enter('connecting', 30000)
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.AudioWorkletNode) {
        throw new Error('A conversa precisa de microfone e áudio compatível em HTTPS ou localhost. Você pode digitar.')
      }
      const audio = this.audio = new AudioContext({ sampleRate: rate })
      await audio.resume()
      if (this.abort.signal.aborted) return
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
      if (this.abort.signal.aborted) { mic.getTracks().forEach(track => track.stop()); return }
      this.mic = mic
      for (const track of mic.getAudioTracks()) track.onended = () => this.close('O microfone foi desconectado. Você pode digitar.')
      await audio.audioWorklet.addModule('/pcm-capture.js')
      if (this.abort.signal.aborted) return
      const worklet = this.worklet = new AudioWorkletNode(audio, 'pcm-capture', { channelCount: 1 })
      worklet.onprocessorerror = () => this.close('A captura de áudio falhou. Tente novamente ou digite.')
      worklet.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
        try { this.capture(event.data) } catch { this.close('Falha ao enviar áudio. Tente novamente ou digite.') }
      }
      audio.createMediaStreamSource(mic).connect(worklet)
      worklet.connect(audio.destination) // Saída silenciosa, mantém o processador ativo.
      const secret = await openVoiceSession(this.district, this.abort.signal)
      if (this.abort.signal.aborted) return
      if (secret.expires_at <= Date.now() / 1000) throw new Error('A sessão expirou. Inicie outra conversa.')
      const ws = this.socket = new WebSocket('wss://api.x.ai/v1/realtime?model=grok-voice-latest', [`xai-client-secret.${secret.value}`])
      ws.onmessage = event => { void this.receive(event.data).catch(error => this.close(error instanceof Error ? error.message : 'Falha no áudio. Você pode digitar.')) }
      ws.onerror = () => this.close('Falha na conexão de voz. Tente novamente ou digite.')
      ws.onclose = () => this.close('A conexão de voz foi encerrada. Você pode reconectar ou digitar.')
    } catch (error) {
      const message = error instanceof DOMException ? (error.name === 'NotAllowedError'
        ? 'Permissão de microfone negada. Você pode digitar.' : 'Não foi possível abrir o dispositivo de áudio. Você pode digitar.')
        : error instanceof Error ? error.message : 'Não foi possível iniciar a voz.'
      this.close(message)
    }
  }

  private send(event: object) {
    if (this.socket?.readyState !== WebSocket.OPEN) throw new Error('A conexão de voz caiu. Você pode reconectar ou digitar.')
    this.socket.send(JSON.stringify(event))
  }

  private capture(buffer: ArrayBuffer) {
    if (this.phase !== 'listening' || this.abort.signal.aborted) return
    if ((this.socket?.bufferedAmount ?? 0) > 256000) throw new Error('Conexão de áudio lenta.')
    const samples = new Int16Array(buffer)
    let power = 0
    for (const value of samples) power += (value / 32768) ** 2
    const speech = Math.sqrt(power / samples.length) > 0.014
    if (speech) this.voiced = true
    this.quietChunks = speech ? 0 : this.quietChunks + 1
    this.send({ type: 'input_audio_buffer.append', audio: btoa(String.fromCharCode(...new Uint8Array(buffer))) })
    this.chunks++
    // Encerra a pergunta após uma pausa, ou pelo botão em ambientes ruidosos.
    if ((this.voiced && this.quietChunks >= 18) || (this.voiced && this.chunks >= 600)) this.finishTurn()
  }

  finishTurn() {
    if (this.phase !== 'listening' || this.chunks < 3) return
    if (!this.voiced) {
      this.callbacks.onNotice('Ainda não ouvi sua fala. Fale perto do microfone ou use o campo de texto.')
      return
    }
    try {
      this.callbacks.onNotice('')
      this.enter('processing', 20000)
      this.send({ type: 'input_audio_buffer.commit' })
    } catch { this.close('Falha ao enviar sua pergunta. Você pode digitar.') }
  }

  private listen() {
    this.chunks = 0
    this.committedId = undefined
    this.voiced = false
    this.quietChunks = 0
    this.enter('listening', 45000)
  }

  private async receive(raw: unknown) {
    if (this.abort.signal.aborted) return
    let data: unknown
    try { data = typeof raw === 'string' ? JSON.parse(raw) : null } catch { data = null }
    const parsed = eventSchema.safeParse(data)
    if (!parsed.success) throw new Error('Evento de voz inválido. Reconecte ou digite.')
    const e = parsed.data
    switch (e.type) {
      case 'session.created':
        this.configured = true
        this.send({ type: 'session.update', session: config })
        break
      case 'session.updated':
        if (this.configured && this.phase === 'connecting' && e.session?.instructions === instructions && (!e.session.turn_detection || e.session.turn_detection.type === 'client_controlled')) this.listen()
        break
      case 'input_audio_buffer.committed':
        if (this.phase === 'processing') this.committedId = e.item_id
        break
      case 'conversation.item.input_audio_transcription.completed': {
        if (this.phase !== 'processing' || !this.committedId || e.item_id !== this.committedId) break
        this.committedId = undefined
        const question = e.transcript?.trim()
        if (!question || question.length > 300) {
          this.listen()
          this.callbacks.onNotice('Não entendi essa fala. Tente uma pergunta mais curta ou use o campo de texto.')
          break
        }
        const answer = await ask(question, this.district, this.abort.signal, this.context)
        if (this.abort.signal.aborted) return
        this.district = answer.bairro
        this.endAfterPlayback = answer.finalizar === true
        this.context = answer.contexto
        this.callbacks.onExchange(question, answer)
        this.approved = new ApprovedAudio(answer.resposta)
        this.playbackEnd = this.audio!.currentTime
        this.enter('speaking', 20000)
        this.send({ type: 'conversation.item.create', item: { type: 'force_message', role: 'assistant', interruptible: false,
          content: [{ type: 'output_text', text: answer.resposta }] } })
        break
      }
      case 'response.audio.delta':
      case 'response.output_audio.delta':
        if (this.approved && e.response_id && e.delta) this.approved.append(e.response_id, e.delta)
        break
      case 'response.done': {
        if (!this.approved || !e.response) break
        const transcript = e.response.output?.flatMap(item => item.content ?? []).filter(part => part.type === 'audio').map(part => part.transcript).join('')
        const chunks = this.approved.finish(e.response.id, e.response.status, transcript)
        if (!chunks) break
        this.approved = undefined
        for (const chunk of chunks) this.play(chunk)
        window.clearTimeout(this.deadline)
        this.deadline = window.setTimeout(() => {
          if (this.endAfterPlayback) this.close('Conversa por voz encerrada.')
          else this.listen()
        }, Math.max(0, this.playbackEnd - this.audio!.currentTime) * 1000 + 250)
        break
      }
      case 'conversation.item.input_audio_transcription.failed':
        if (this.phase === 'processing' && e.item_id === this.committedId) {
          this.listen()
          this.callbacks.onNotice('A transcrição falhou. Pode falar de novo ou digitar.')
        }
        break
      case 'error':
        throw new Error('O Grok não conseguiu processar o áudio. Tente novamente ou digite.')
    }
  }

  private play(delta: string) {
    const audio = this.audio
    if (!delta || !audio || audio.state !== 'running' || delta.length > 2000000) throw new Error('Áudio de resposta indisponível. Consulte o texto.')
    try {
      const bytes = Uint8Array.from(atob(delta), char => char.charCodeAt(0))
      if (!bytes.length || bytes.length % 2) throw new Error()
      const pcm = new DataView(bytes.buffer)
      const buffer = audio.createBuffer(1, bytes.length / 2, rate)
      const channel = buffer.getChannelData(0)
      for (let i = 0; i < channel.length; i++) channel[i] = pcm.getInt16(i * 2, true) / 32768
      const source = audio.createBufferSource()
      source.buffer = buffer
      source.connect(audio.destination)
      const start = Math.max(audio.currentTime, this.playbackEnd)
      source.start(start)
      this.playbackEnd = start + buffer.duration
    } catch { throw new Error('O áudio recebido está inválido. A resposta está disponível em texto.') }
  }

  close(message = '') {
    if (this.abort.signal.aborted) return
    this.abort.abort()
    window.clearTimeout(this.deadline)
    if (this.socket) {
      this.socket.onclose = this.socket.onerror = this.socket.onmessage = null
      this.socket.close()
    }
    this.worklet?.disconnect()
    this.worklet?.port.close()
    this.mic?.getTracks().forEach(track => track.stop())
    if (this.audio && this.audio.state !== 'closed') void this.audio.close().catch(() => {})
    this.callbacks.onEnd(message)
  }
}
