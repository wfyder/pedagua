import { normalize, rainfall, safety } from '../shared/monitor.ts'
import type { District } from '../shared/contracts.ts'
import { catalog, occurrences } from './monitor.ts'

export const introductions = ['Pelo cenário simulado,', 'Na nossa simulação,', 'Aqui na simulação,'] as const
export const parseIntroduction = (value: unknown) => introductions.find(option => option === value)

export function assistantReply(question: string, district: District) {
  const query = normalize(question).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  const named = [...catalog.bairros].sort((a,b) => b.name.length - a.name.length).find(item => (' ' + query + ' ').includes(' ' + normalize(item.name) + ' '))
  const target = named ?? district
  const m = target.monitoramento
  let resposta: string
  if (/\b(199|socorro|emergencia|evacuar|evacuacao|perigo|preso|urgente|abrigo|fugir|sirene)\b/.test(query)) {
    resposta = safety
  } else if (/^(?:oi|ola|opa|e ai|bom dia|boa tarde|boa noite|tudo bem)(?: tudo bem)?$/.test(query)) {
    resposta = `Oi! Posso te ajudar a entender a chuva simulada em ${target.name}. O que você quer saber?`
  } else if (/^(?:muito )?(?:obrigad[oa]|valeu|agradeco)(?: pela ajuda)?$/.test(query)) {
    resposta = 'De nada! Se quiser consultar outro bairro, pode me dizer o nome.'
  } else if (/^(?:e )?(?:a )?(?:fonte|de onde vem os dados|de onde vieram os dados|esses dados sao reais|os dados sao reais)$/.test(query)) {
    resposta = `Os números de ${target.name} vêm da simulação do Pé d’água. A base de demonstração é a ${m.fonte} e o cenário usa um acumulado de ${m.periodo_horas} horas.`
  } else if (!named && /\b(?:em|no bairro|na regiao)\s+(?!meu bairro\b|salvador\b|areas?\b|caso\b)[a-z ]+$/.test(query)) {
    resposta = 'Não encontrei esse local na lista. Pode me dizer o nome de um bairro de Salvador?'
  } else if (/\b(ocorrencias?|incidentes?)\b/.test(query) && !occurrences(target.id).ocorrencias.length) {
    resposta = `Você pode ver um exemplo fictício de ${target.name} na camada Ocorrências simuladas do mapa. A base do assistente não fornece registros oficiais. ${safety}`
  } else if (named || /\b(chuva|choveu|alagamento|deslizamento|risco|tempo|situacao|nivel|alerta|bairro|acumulado|dados|fonte|periodo|janela|orientacao|seguro|segura|horas)\b/.test(query)) {
    const facts = m.nivel === 'desconhecido'
      ? `o cartão de ${target.name} está sem valor de chuva.`
      : `${target.name} tem ${rainfall(m)} de chuva em ${m.periodo_horas} horas. Na escala ilustrativa, isso dá nível de ${m.rotulo.toLowerCase()}.`
    resposta = `${introductions[0]} ${facts} ${m.orientacao} Fonte: ${m.fonte}.`
  } else {
    resposta = `Posso te ajudar com a chuva, os níveis da simulação e a fonte dos dados. Quer saber quanto choveu em ${target.name}?`
  }
  return { modo: 'simulado' as const, bairro: target.id, resposta }
}
