import type { District } from './contracts.ts'

export const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ')
export const simulation = 'Protótipo independente do Salvador Smart City Hack 2026, sem vínculo oficial com a Prefeitura de Salvador ou a Codesal.'
export const safety = 'Dados simulados. Em caso de risco real, ligue 199 e siga as orientações da Defesa Civil.'

export function rainfall(record: District['monitoramento']) {
  return record.chuva_acumulada_mm === null ? 'Sem registro' : `${record.chuva_acumulada_mm.toLocaleString('pt-BR')} mm`
}
export function timestamp(record: District['monitoramento']) {
  if (!record.atualizado_em) return 'Sem registro'
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bahia' }).format(new Date(record.atualizado_em))
}
