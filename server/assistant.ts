import { normalize, rainfall, safety } from '../shared/monitor.ts'
import type { District } from '../shared/contracts.ts'
import { catalog, occurrences } from './monitor.ts'

export const introductions = ['Veja o cenário simulado.', 'Confira a situação na simulação.', 'Aqui estão os dados da simulação.'] as const
export const parseIntroduction = (value: unknown) => introductions.find(option => option === value)

export function assistantReply(question: string, district: District) {
  const query = normalize(question).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  const named = [...catalog.bairros].sort((a,b) => b.name.length - a.name.length).find(item => (' ' + query + ' ').includes(' ' + normalize(item.name) + ' '))
  const target = named ?? district
  const m = target.monitoramento
  let resposta: string
  if (/\b(199|socorro|emergencia|evacuar|evacuacao|perigo|preso|urgente|abrigo|fugir|sirene)\b/.test(query)) {
    resposta = safety
  } else if (!named && /\b(?:em|no bairro|na regiao)\s+(?!meu bairro\b|salvador\b|areas?\b|caso\b)[a-z ]+$/.test(query)) {
    resposta = 'Esse local não foi identificado na base simulada. Escolha um bairro da lista.'
  } else if (/\b(ocorrencias?|incidentes?)\b/.test(query) && !occurrences(target.id).ocorrencias.length) {
    resposta = `A Mock API não fornece registros de ocorrências para ${target.name}. A situação real é desconhecida. ${safety}`
  } else if (named || /\b(chuva|choveu|alagamento|deslizamento|risco|tempo|situacao|nivel|alerta|bairro|acumulado|dados|fonte|periodo|janela|orientacao|seguro|segura|horas)\b/.test(query)) {
    const facts = m.nivel === 'desconhecido' ? m.resumo : `Chuva acumulada de ${rainfall(m)}. Nível demonstrativo de ${m.rotulo.toLowerCase()}.`
    resposta = `${introductions[0]} ${target.name}. ${facts} Fonte: ${m.fonte}, janela ilustrativa de ${m.periodo_horas} horas. ${m.orientacao} ${safety}`
  } else {
    resposta = `Posso informar a chuva, o nível demonstrativo e a fonte dos bairros da lista. ${safety}`
  }
  return { modo: 'simulado' as const, bairro: target.id, resposta }
}
