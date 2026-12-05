import { normalize, rainfall, safety } from '../shared/monitor.ts'
import type { District } from '../shared/contracts.ts'
import { catalog, occurrences } from './monitor.ts'

export const introductions = ['Pelo cenário simulado,', 'Na nossa simulação,', 'Aqui na simulação,'] as const
export const parseIntroduction = (value: unknown) => introductions.find(option => option === value)

function citywideRainReply() {
  const ranked = catalog.bairros
    .filter(item => item.monitoramento.chuva_acumulada_mm !== null)
    .sort((a, b) => (b.monitoramento.chuva_acumulada_mm ?? 0) - (a.monitoramento.chuva_acumulada_mm ?? 0))
  const first = ranked[0]
  if (!first) return 'A simulação está sem dados para comparar os bairros de Salvador.'

  const reading = first.monitoramento
  const sameLevel = ranked.filter(item => item.monitoramento.nivel === reading.nivel).length
  const lead = `Em Salvador, o maior acumulado simulado é em ${first.name}, com ${rainfall(reading)} em ${reading.periodo_horas} horas.`
  const level = `O nível mais alto do cenário é ${reading.rotulo.toLowerCase()}.`
  return sameLevel > 1 ? `${lead} ${level} Ao todo, ${sameLevel} bairros estão nesse nível.` : `${lead} ${level}`
}

export function assistantReply(question: string, district: District) {
  const query = normalize(question).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  const named = [...catalog.bairros].sort((a,b) => b.name.length - a.name.length).find(item => (' ' + query + ' ').includes(' ' + normalize(item.name) + ' '))
  const target = named ?? district
  const m = target.monitoramento
  const finalizar = /^(?:e isso(?: mesmo)?|so isso(?: mesmo)?|era so isso|por enquanto e so|tchau|ate logo|pode encerrar)(?: (?:obrigad[oa]|valeu))?$/.test(query)
  const citywide = /\b(?:salvador|(?:toda a|toda|a) cidade|todos os bairros|em geral)\b/.test(query)
  const comparison = /\b(?:pior|piores|maior|maiores|mais|critico|criticos|grave|graves)\b/.test(query)
  let resposta: string
  if (finalizar) {
    resposta = 'Tudo certo. Até mais!'
  } else if (/^(?:oi )?(?:(?:voce|tu) )?(?:me (?:escuta|ouve|ouvindo)|ta me (?:ouvindo|escutando)|esta me (?:ouvindo|escutando))$/.test(query)) {
    resposta = 'Sua mensagem chegou! Pode falar.'
  } else if (/\b(?:casa|barraco|imovel|muro|telhado|parede)\b.*\b(?:cair|desabar|ceder|rachaduras?|estalando)\b|\b(?:rachaduras?|desabando)\b/.test(query)) {
    resposta = 'Entendo a preocupação. A chuva simulada não permite avaliar se o imóvel corre risco de cair. Se houver sinais de desabamento ou perigo imediato, afaste-se se puder fazer isso com segurança e ligue 199 para a Defesa Civil.'
  } else if (/\b(199|socorro|emergencia|evacuar|evacuacao|perigo|preso|urgente|abrigo|fugir|sirene)\b/.test(query)) {
    resposta = safety
  } else if (/^(?:oi|ola|opa|e ai|bom dia|boa tarde|boa noite|tudo bem)(?: tudo bem)?$/.test(query)) {
    resposta = `Oi! Posso te ajudar a entender a chuva simulada em ${target.name}. O que você quer saber?`
  } else if (/^(?:muito )?(?:obrigad[oa]|valeu|agradeco)(?: pela ajuda)?$/.test(query)) {
    resposta = 'De nada! Se quiser consultar outro bairro, pode me dizer o nome.'
  } else if (/\b(?:nao (?:to|estou) vendo|nao (?:vejo|achei|encontrei|apareceu)|cade|onde (?:fica|vejo|aparece)|como (?:vejo|acho|encontro) no mapa)\b/.test(query)) {
    resposta = `Quer achar ${target.name} no mapa? Busque pelo nome e escolha a camada Chuva simulada. O acumulado aparece no cartão do bairro.`
  } else if (/^(?:e )?(?:qual (?:e )?)?(?:a )?(?:fonte|de onde vem os dados|de onde vieram os dados|esses dados sao reais|os dados sao reais)$/.test(query)) {
    resposta = `A chuva que aparece em ${target.name} é ilustrativa. O número representa o total de ${m.periodo_horas} horas no nosso cenário.`
  } else if (!named && comparison && (citywide || /\bqual (?:e )?o bairro\b/.test(query))) {
    resposta = citywideRainReply()
  } else if (!named && /\b(?:em|no bairro|na regiao)\s+(?!meu bairro\b|salvador\b|areas?\b|caso\b)[a-z ]+$/.test(query)) {
    resposta = 'Não encontrei esse local na lista. Pode me dizer o nome de um bairro de Salvador?'
  } else if (/\b(ocorrencias?|incidentes?)\b/.test(query) && !occurrences(target.id).ocorrencias.length) {
    resposta = `Você pode ver um exemplo fictício de ${target.name} na camada Ocorrências simuladas do mapa. A base do assistente não fornece registros oficiais. ${safety}`
  } else if (named || /\b(chuva|choveu|alagamento|deslizamento|risco|tempo|situacao|nivel|alerta|bairro|acumulado|dados|fonte|periodo|janela|orientacao|seguro|segura|horas)\b/.test(query)) {
    if (m.nivel === 'desconhecido') {
      resposta = `O cartão de ${target.name} está sem valor de chuva nessa simulação.`
    } else if (/\bonde\b.*\b(?:chove|chovendo|choveu)\b/.test(query)) {
      resposta = `Em ${target.name}, o mapa mostra ${rainfall(m)} de chuva simulada em ${m.periodo_horas} horas para o bairro inteiro. Para uma rua específica, a simulação não tem esse detalhe.`
    } else if (/\b(nivel|alerta|risco|segur[oa]|orientacao)\b/.test(query)) {
      resposta = `Na simulação, ${target.name} está no nível de ${m.rotulo.toLowerCase()}, com ${rainfall(m)} em ${m.periodo_horas} horas. ${m.orientacao}`
    } else {
      resposta = `Em ${target.name}, foram ${rainfall(m)} em ${m.periodo_horas} horas na simulação.`
    }
  } else {
    resposta = 'Você quer localizar o bairro no mapa, entender o nível de atenção ou consultar outro lugar?'
  }
  return { modo: 'simulado' as const, bairro: target.id, resposta, finalizar }
}
