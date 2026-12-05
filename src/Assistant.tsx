import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Mic, Send, Volume2 } from 'lucide-react'
import type { District } from '../shared/contracts'
import { Dialog } from './Dialog'
import { ask } from './services'
import { GrokVoice } from './grok-voice'
import type { Phase } from './grok-voice'
import { useVoice } from './voice'

const phaseText: Record<Phase, string> = {
  connecting: 'Conectando ao Grok…', listening: 'Ouvindo. Faça uma pausa para enviar a pergunta.',
  processing: 'Consultando a simulação…', speaking: 'Reproduzindo a resposta…',
}

export function Assistant({ close, district }: { close: () => void; district: District }) {
  const reading = useVoice()
  const session = useRef<GrokVoice | null>(null)
  const request = useRef<AbortController | null>(null)
  const context = useRef(district.id)
  const [phase, setPhase] = useState<Phase | null>(null)
  const [notice, setNotice] = useState('')
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState<{ question: string; answer: string }[]>([])
  const [pending, setPending] = useState(false)
  const tail = useRef<HTMLDivElement>(null)

  useEffect(() => { tail.current?.scrollIntoView({ block: 'nearest' }) }, [messages, pending])
  useEffect(() => () => {
    const active = session.current
    session.current = null
    active?.close()
    request.current?.abort()
  }, [])

  function addAnswer(question: string, answer: string, bairro: string) {
    context.current = bairro
    setMessages(previous => [...previous, { question, answer }])
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = question.trim()
    if (!text || request.current) return
    session.current?.close()
    reading.stopSpeaking()
    setNotice('')
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    try {
      const data = await ask(text, context.current, controller.signal)
      if (!controller.signal.aborted) { addAnswer(text, data.resposta, data.bairro); setQuestion('') }
    } catch (error) { if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : 'Falha ao consultar a simulação.') }
    finally { request.current = null; if (!controller.signal.aborted) setPending(false) }
  }

  function toggleCall() {
    if (session.current) { session.current.close('Conversa por voz encerrada.'); return }
    if (request.current) return
    reading.stopSpeaking()
    setNotice('')
    const call = new GrokVoice(context.current, {
      onPhase: setPhase, onExchange: addAnswer,
      onEnd(message) {
        if (session.current !== call) return
        session.current = null
        setPhase(null)
        setNotice(message)
      },
    })
    session.current = call
    void call.start()
  }

  return <Dialog title="Assistente GeoCodesal+" close={close}>
    <p className="dialog-note">Bairro selecionado: <strong>{district.name}</strong>. Faça uma pergunta sobre os dados simulados.</p>
    <div className="conversation" role="log" aria-label="Conversa">
      {messages.length === 0 && <p className="reply">Você pode perguntar “Quanto choveu em Valéria?” ou “Qual é o nível em Bom Juá?”.</p>}
      {messages.map((message, index) => <div className="exchange" key={index}>
        <p className="question"><span className="sr-only">Você: </span>{message.question}</p>
        <div className="reply"><p><span className="sr-only">Assistente: </span>{message.answer}</p><button onClick={() => { session.current?.close(); reading.speak(message.answer) }} className="button outline"><Volume2 size={17} />{reading.speaking ? 'Parar áudio' : 'Ouvir resposta'}</button></div>
      </div>)}
      {pending && <p role="status">Consultando a simulação…</p>}
      <div ref={tail} />
    </div>
    <form className="assistant-form" onSubmit={submit}>
      <label className="sr-only" htmlFor="question">Sua pergunta</label>
      <input id="question" value={question} disabled={pending} onChange={event => setQuestion(event.target.value)} maxLength={300} placeholder="Digite sua pergunta" />
      <button className="button primary" aria-label="Enviar pergunta" disabled={pending || !question.trim()}><Send size={19} /></button>
    </form>
    <p className="dialog-note">Na conversa por voz, seu microfone envia áudio ao Grok.</p>
    <button type="button" className="button outline" disabled={pending} aria-pressed={phase !== null} onClick={toggleCall}><Mic size={18} />{phase ? 'Encerrar voz' : 'Conversar por voz'}</button>
    {phase === 'listening' && <button type="button" className="button outline" onClick={() => session.current?.finishTurn()}>Enviar fala</button>}
    <p className="voice-note" role="status">{phase ? phaseText[phase] : notice || reading.message}</p>
  </Dialog>
}
