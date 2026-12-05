import territory from './bairros.json' with { type: 'json' }
import { z } from 'zod'
import { catalogSchema, occurrencesSchema } from '../shared/contracts.ts'
import type { Level } from '../shared/contracts.ts'

export const levels = {
  observacao: { legacy: 'normal', rotulo: 'Observação', cor: '#15803D', resumo: 'Volume baixo na simulação.', orientacao: 'Acompanhe os boletins oficiais.' },
  atencao: { legacy: 'attention', rotulo: 'Atenção', cor: '#CA8A04', resumo: 'Volume moderado na simulação.', orientacao: 'Redobre a atenção, especialmente em áreas vulneráveis.' },
  alerta: { legacy: 'alert', rotulo: 'Alerta', cor: '#EA580C', resumo: 'Volume alto na simulação.', orientacao: 'Acompanhe atentamente as orientações da Defesa Civil.' },
  alerta_maximo: { legacy: 'critical', rotulo: 'Alerta máximo', cor: '#B91C1C', resumo: 'Volume muito alto na simulação.', orientacao: 'Em caso de alerta real, siga as orientações da Defesa Civil. Se houver indicação para sair, procure um abrigo próximo indicado pela Defesa Civil.' },
  desconhecido: { legacy: 'unknown', rotulo: 'Sem dados', cor: '#475569', resumo: 'Não há medição válida para este bairro.', orientacao: 'Consulte os canais oficiais para obter informações.' },
} as const

type Reading = { mm: number | null; recordedAt: string | null }
const validDate = z.iso.datetime({ offset: true })
export function classify({ mm, recordedAt }: Reading): Level {
  if (mm === null || !Number.isFinite(mm) || mm < 0 || !validDate.safeParse(recordedAt).success) return 'desconhecido'
  if (mm >= 150) return 'alerta_maximo'
  if (mm >= 120) return 'alerta'
  if (mm >= 80) return 'atencao'
  return 'observacao'
}

const date = '2026-12-04T17:30:00Z'
const featured = ['bom-jua', 'valeria', 'castelo-branco', 'aguas-claras', 'sao-caetano']
const orderedTerritory = [
  ...featured.map(id => territory.find(area => area.id === id)!),
  ...territory.filter(area => !featured.includes(area.id)).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
]

// Dois núcleos fictícios de chuva com queda gradual conforme a distância em quilômetros.
const rainCells = [
  { longitude: -38.457, latitude: -12.889, peak: 132, width: 4.4 },
  { longitude: -38.407, latitude: -12.970, peak: 60, width: 3.4 },
]

function simulatedRainfall([longitude, latitude]: number[]) {
  const total = rainCells.reduce((mm, cell) => {
    const distance = Math.hypot((longitude! - cell.longitude) * 108, (latitude! - cell.latitude) * 111)
    return mm + cell.peak * Math.exp(-0.5 * (distance / cell.width) ** 2)
  }, 24)
  return Math.round(total)
}

export const catalog = catalogSchema.parse({ modo: 'simulado', bairros: orderedTerritory.map(area => {
  const row = { ...area, mm: simulatedRainfall(area.center), recordedAt: date }
  const nivel = classify(row)
  const { legacy, ...display } = levels[nivel]
  const reading = nivel === 'desconhecido' ? { mm: null, recordedAt: null } : { mm: row.mm, recordedAt: row.recordedAt }
  return {
    regiao: row.regiao, id: row.id, name: row.name, center: row.center, reading, nivel: legacy,
    monitoramento: { bairro: row.name, chuva_acumulada_mm: reading.mm, atualizado_em: reading.recordedAt,
      periodo_horas: 72, fonte: 'Mock API', simulado: true, alerta_oficial: false, nivel, ...display },
  }
}) })
export const findDistrict = (id: string) => catalog.bairros.find(item => item.id === id)
export function occurrences(bairro: string) {
  return occurrencesSchema.parse({ bairro, simulado: true, alerta_oficial: false, fonte: 'Mock API', ocorrencias: [] })
}
