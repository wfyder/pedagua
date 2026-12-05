import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ApprovedAudio } from '../src/approved-audio.ts'

test('somente o áudio da resposta aprovada chega à reprodução, mesmo com eventos intercalados', () => {
  const audio = new ApprovedAudio('Valéria. Chuva simulada de 156 mm.')
  audio.append('automatica', 'audio-a')
  audio.append('autorizada', 'audio-b')
  assert.equal(audio.finish('automatica', 'cancelled'), undefined)
  audio.append('outra', 'audio-c')
  assert.equal(audio.finish('outra', 'completed', 'Qualquer outro texto'), undefined)
  audio.append('autorizada', 'audio-d')
  assert.deepEqual(audio.finish('autorizada', 'completed', 'Valéria. Chuva simulada de 156 mm.'), ['audio-b', 'audio-d'])
})
test('áudio ausente, vazio ou excessivo resulta em erro explícito', () => {
  const audio = new ApprovedAudio('Resposta.')
  assert.throws(() => audio.finish('a', 'completed', 'Resposta.'))
  assert.throws(() => audio.append('a', ''))
  assert.throws(() => audio.append('a', 'x'.repeat(8_000_001)))
})
