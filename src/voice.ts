import { useEffect, useRef, useState } from 'react'

// Leitura opcional do cartão ou de uma resposta já exibida.
export function useVoice() {
  const speech = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
  const utterance = useRef<SpeechSynthesisUtterance | null>(null)
  const recording = useRef<HTMLAudioElement | null>(null)
  const [speaking, setSpeaking] = useState(false)
  const [message, setMessage] = useState('')
  function stopSpeaking() {
    stopRecording()
    if (speech && utterance.current) { utterance.current = null; window.speechSynthesis.cancel() }
    setSpeaking(false)
  }
  function stopRecording() {
    const audio = recording.current
    recording.current = null
    if (audio) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
  }
  useEffect(() => () => {
    stopRecording()
    if (speech && utterance.current) { utterance.current = null; window.speechSynthesis.cancel() }
  }, [speech])
  function speak(text: string, replace = false) {
    setMessage('')
    if (utterance.current || recording.current) {
      stopSpeaking()
      if (!replace) return
    }
    if (!speech) { setMessage('A leitura em áudio não está disponível neste navegador.'); return }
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
  function playRecording(url: string, text: string) {
    if (recording.current || utterance.current) { stopSpeaking(); return }
    setMessage('')
    const audio = new Audio(url)
    recording.current = audio
    audio.onended = () => { if (recording.current === audio) stopSpeaking() }
    const fallback = () => {
      if (recording.current !== audio) return
      stopSpeaking()
      speak(text)
    }
    audio.onerror = fallback
    setSpeaking(true)
    void audio.play().catch(fallback)
  }
  return { speaking, message, speak, playRecording, stopSpeaking }
}
