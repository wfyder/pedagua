import { useEffect, useRef, useState } from 'react'

// Leitura opcional do cartão ou de uma resposta já exibida.
export function useVoice() {
  const speech = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
  const utterance = useRef<SpeechSynthesisUtterance | null>(null)
  const [speaking, setSpeaking] = useState(false)
  const [message, setMessage] = useState('')
  function stopSpeaking() {
    if (speech && utterance.current) { utterance.current = null; window.speechSynthesis.cancel() }
    setSpeaking(false)
  }
  useEffect(() => () => {
    if (speech && utterance.current) { utterance.current = null; window.speechSynthesis.cancel() }
  }, [speech])
  function speak(text: string, replace = false) {
    setMessage('')
    if (!speech) { setMessage('A leitura em áudio não está disponível neste navegador.'); return }
    if (utterance.current) {
      stopSpeaking()
      if (!replace) return
    }
    const next = new SpeechSynthesisUtterance(text)
    next.lang = 'pt-BR'
    next.voice = window.speechSynthesis.getVoices().find(voice => voice.lang.toLowerCase() === 'pt-br') ?? null
    next.onend = () => { if (utterance.current === next) stopSpeaking() }
    next.onerror = () => {
      if (utterance.current !== next) return
      stopSpeaking()
      setMessage('Não foi possível ler em áudio.')
    }
    utterance.current = next
    setSpeaking(true)
    window.speechSynthesis.speak(next)
  }
  return { speaking, message, speak, stopSpeaking }
}
