import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, CloudRain, MapPin, MessageCircle, Mic, Send, ShieldCheck, Square, Volume2 } from 'lucide-react'
import type { AssistantAnswer, ConversationContext, District } from '../shared/contracts'
import { Dialog } from './Dialog'
import { ask, localCatalog } from './services'
import { GrokVoice } from './grok-voice'
import type { Phase } from './grok-voice'
import { useVoice } from './voice'

const phaseText: Record<Phase, string> = {
  connecting: 'Preparando o microfone…', listening: 'Ouvindo. Faça uma pausa para enviar a pergunta.',
  processing: 'Consultando os dados…', speaking: 'Reproduzindo a resposta…',
}

export function Assistant({ close, district }: { close: () => void; district: District }) {
  const reading = useVoice()
  const session = useRef<GrokVoice | null>(null)
  const request = useRef<AbortController | null>(null)
  const context = useRef<ConversationContext | undefined>(undefined)
  const [activeDistrict, setActiveDistrict] = useState(district.id)
  const [phase, setPhase] = useState<Phase | null>(null)
  const [notice, setNotice] = useState('')
  const [question, setQuestion] = useState('')
  const [playing, setPlaying] = useState<number | null>(null)
  const [messages, setMessages] = useState<{ question: string; answer: string }[]>([])
  const [pending, setPending] = useState(false)
  const conversation = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const log = conversation.current
    if (log) log.scrollTop = log.scrollHeight
  }, [messages, pending])
  useEffect(() => () => {
    const active = session.current
    session.current = null
    active?.close()
    request.current?.abort()
  }, [])

  function addAnswer(question: string, data: AssistantAnswer) {
    context.current = data.contexto
    setActiveDistrict(data.bairro)
    setMessages(previous => [...previous, { question, answer: data.resposta }])
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void sendQuestion(question)
  }

  async function sendQuestion(value: string) {
    const text = value.trim()
    if (!text || request.current) return
    session.current?.close()
    reading.stopSpeaking()
    setPlaying(null)
    setNotice('')
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    try {
      const data = await ask(text, activeDistrict, controller.signal, context.current)
      if (!controller.signal.aborted) { addAnswer(text, data); setQuestion('') }
    } catch (error) { if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : 'Falha ao consultar a simulação.') }
    finally { request.current = null; if (!controller.signal.aborted) setPending(false) }
  }

  function toggleCall() {
    if (session.current) { session.current.close('Conversa por voz encerrada.'); return }
    if (request.current) return
    reading.stopSpeaking()
    setPlaying(null)
    setNotice('')
    const call = new GrokVoice(activeDistrict, context.current, {
      onPhase: setPhase, onNotice: setNotice, onExchange: addAnswer,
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

  const suggestions = [
    { text: 'Quanto choveu por aqui?', Icon: CloudRain },
    { text: 'Qual é o nível de atenção?', Icon: ShieldCheck },
    { text: 'O que aparece nas ocorrências?', Icon: MapPin },
  ]

  return <Dialog title="Assistente Pé d’água" close={close} className="assistant-dialog">
    <div className="assistant-context"><MapPin size={16} aria-hidden="true" /><strong>{localCatalog.bairros.find(item => item.id === activeDistrict)?.name ?? district.name}</strong><span className="assistant-simulation">Simulação</span></div>
    <div className="conversation" ref={conversation} role="log" aria-label="Conversa">
      {messages.length === 0 && <div className="assistant-welcome">
        <span className="assistant-welcome-icon" aria-hidden="true"><MessageCircle size={25} /></span><h3>Como posso ajudar?</h3>
        <p>Consulte a chuva, o nível de atenção e as ocorrências simuladas no seu bairro.</p>
        <div className="assistant-suggestions" aria-label="Sugestões de perguntas">
          {suggestions.map(({ text, Icon }) => <button key={text} type="button" className="assistant-suggestion" disabled={pending || phase !== null} onClick={() => { setQuestion(text); void sendQuestion(text) }}><Icon size={17} aria-hidden="true" /><span>{text}</span><ArrowUpRight size={16} aria-hidden="true" /></button>)}
        </div>
      </div>}
      {messages.map((message, index) => {
        const active = reading.speaking && playing === index
        return <div className="exchange" key={index}>
          <p className="question"><span className="sr-only">Você: </span>{message.question}</p>
          <div className="reply">
            <p><span className="sr-only">Assistente: </span>{message.answer}</p>
            <button type="button" className="assistant-audio" onClick={() => {
              session.current?.close()
              if (active) reading.stopSpeaking()
              else reading.speak(message.answer, true)
              setPlaying(active ? null : index)
            }}><Volume2 size={16} aria-hidden="true" />{active ? 'Parar áudio' : 'Ouvir resposta'}</button>
          </div>
        </div>
      })}
    </div>
    <footer className="assistant-composer">
      <form className="assistant-form" onSubmit={submit}>
        <label className="sr-only" htmlFor="question">Sua pergunta</label>
        <input id="question" value={question} disabled={pending} onChange={event => setQuestion(event.target.value)} maxLength={300} placeholder="Digite sua pergunta" />
        <button className="button primary" aria-label="Enviar pergunta" disabled={pending || !question.trim()}><Send size={17} aria-hidden="true" /><span>Enviar</span></button>
      </form>
      <div className="assistant-voice">
        <button type="button" className="button outline" disabled={pending} aria-pressed={phase !== null} aria-describedby="assistant-microphone-note" onClick={toggleCall}>
          {phase ? <Square size={16} aria-hidden="true" /> : <Mic size={17} aria-hidden="true" />}{phase ? 'Encerrar voz' : 'Conversar por voz'}
        </button>
        {phase === 'listening' && <button type="button" className="button outline" onClick={() => session.current?.finishTurn()}>Enviar fala</button>}
        <small id="assistant-microphone-note">O áudio do microfone é enviado ao Grok.</small>
      </div>
      <p className="voice-note" role="status">{pending ? 'Estou buscando os dados do bairro…' : phase ? notice || phaseText[phase] : notice || reading.message}</p>
    </footer>
  </Dialog>
}
