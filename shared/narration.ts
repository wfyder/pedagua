import type { District } from './contracts.ts'
import { rainfall, safety } from './monitor.ts'

export function districtNarration(district: District) {
  const details = district.monitoramento
  return `${district.name}, Salvador. Chuva ilustrativa em ${details.periodo_horas} horas: ${rainfall(details).replace(/ mm$/, ' milímetros')}. Nível de atenção: ${details.rotulo}. ${details.orientacao} ${safety}`
}

// Uma alteração no boletim invalida automaticamente a gravação anterior.
export function recordingPath(id: string, text: string) {
  let hash = 2166136261
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return `/audio/bairros/${id}-${(hash >>> 0).toString(16)}.mp3`
}
