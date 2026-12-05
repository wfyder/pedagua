import { normalize, rainfall, safety } from '../shared/monitor.ts'
import { districtExample } from '../shared/district-examples.ts'
import type { ConversationContext, District } from '../shared/contracts.ts'
import { catalog, findDistrict } from './monitor.ts'

export const introductions = ['Pelo cenário simulado,', 'Na nossa simulação,', 'Aqui na simulação,'] as const
export const parseIntroduction = (value: unknown) => introductions.find(option => option === value)

const spoken = (text: string) => normalize(text).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
// Variantes observadas na transcrição do nome Ondina.
const spokenAliases: Record<string, string[]> = { ondina: ['andina', 'dandina', 'da andina', 'daondina'] }
const districtNames = catalog.bairros.flatMap(district =>
  [...district.name.split(/[\/\\]/), ...(spokenAliases[district.id] ?? [])]
    .map(name => ({ district, name: spoken(name) }))
).sort((a, b) => b.name.length - a.name.length)

function mentionedDistricts(query: string): District[] {
  // “Um dino” também pode ser literal. Só o interprete como bairro em uma consulta.
  const placeQuery = query.replace(/(\b(?:sobre|em|bairro|nivel de) )um dino$/, '$1ondina')
  let remaining = ` ${placeQuery} `
  const matches = new Map<string, { district: District; index: number }>()
  for (const { district, name } of districtNames) {
    const index = remaining.indexOf(` ${name} `)
    if (index < 0) continue
    const previous = matches.get(district.id)
    if (!previous || index < previous.index) matches.set(district.id, { district, index })
    remaining = remaining.replaceAll(` ${name} `, ' '.repeat(name.length + 2))
  }
  return [...matches.values()].sort((a, b) => a.index - b.index).map(match => match.district)
}

function compareDistricts(districts: District[], least: boolean) {
  const comparable = districts.filter(item => item.monitoramento.chuva_acumulada_mm !== null)
  if (comparable.length < 2) return 'Preciso de pelo menos dois bairros com acumulado para fazer a comparação.'
  const ranked = [...comparable].sort((a, b) => (least ? -1 : 1) * ((b.reading.mm ?? 0) - (a.reading.mm ?? 0)))
  const first = ranked[0]!
  const leaders = ranked.filter(item => item.reading.mm === first.reading.mm)
  const values = comparable.map(item => `${item.name} teve ${rainfall(item.monitoramento)}`).join(', ')
  const extreme = least ? 'menor' : 'maior'
  const last = ranked[ranked.length - 1]!
  const difference = Math.abs(first.reading.mm! - last.reading.mm!)
  const result = leaders.length === 1
    ? `${first.name} teve o ${extreme} acumulado. A diferença entre os extremos foi de ${difference} mm.`
    : `Houve empate no ${extreme} acumulado entre ${leaders.map(item => item.name).join(' e ')}.`
  return `Na simulação de 72 horas, ${values}. ${result}`
}

function citywideRainReply(least: boolean) {
  const ranked = catalog.bairros
    .filter(item => item.monitoramento.chuva_acumulada_mm !== null)
    .sort((a, b) => (least ? -1 : 1) * ((b.reading.mm ?? 0) - (a.reading.mm ?? 0)))
  const first = ranked[0]
  if (!first) return 'A simulação está sem dados para comparar os bairros de Salvador.'

  const reading = first.monitoramento
  const sameLevel = ranked.filter(item => item.monitoramento.nivel === reading.nivel).length
  const lead = `Em Salvador, o maior acumulado simulado é em ${first.name}, com ${rainfall(reading)} em ${reading.periodo_horas} horas.`
  if (least) {
    const tied = ranked.filter(item => item.reading.mm === first.reading.mm).length
    return tied > 1
      ? `O menor acumulado simulado em Salvador é ${rainfall(reading)} em ${reading.periodo_horas} horas, em ${tied} bairros. ${first.name} é um deles.`
      : `Em Salvador, o menor acumulado simulado é em ${first.name}, com ${rainfall(reading)} em ${reading.periodo_horas} horas.`
  }
  const level = `O nível mais alto do cenário é ${reading.rotulo.toLowerCase()}.`
  return sameLevel > 1 ? `${lead} ${level} Ao todo, ${sameLevel} bairros estão nesse nível.` : `${lead} ${level}`
}

function describeRain(district: District, leadWithLevel: boolean) {
  const reading = district.monitoramento
  const level = reading.rotulo.toLowerCase()
  const amount = rainfall(reading)
  const period = reading.periodo_horas
  const first = leadWithLevel
    ? `No cenário ilustrativo, ${district.name} está no nível de ${level}, com ${amount} acumulados em ${period} horas.`
    : `Em ${district.name}, foram ${amount} em ${period} horas no cenário ilustrativo. Esse volume coloca o bairro no nível de ${level}.`
  const detail = leadWithLevel
    ? 'Esse nível usa o acumulado de chuva e serve como referência para interpretar o mapa.'
    : 'Esse número é o total do período para o bairro inteiro.'
  return `${first} ${detail} ${reading.orientacao}`
}

export function assistantReply(question: string, district: District, context: ConversationContext = {}) {
  const query = spoken(question)
  const mentioned = mentionedDistricts(query)
  const named = mentioned[0]
  const previous = context.bairro_anterior ? findDistrict(context.bairro_anterior) : undefined
  const repeat = /^(?:pode repetir|repete(?: por favor)?|nao entendi|fala de novo|diga de novo)$/.test(query)
  let assunto = /\b(ocorrencias?|incidentes?|o que aconteceu)\b/.test(query) ? 'ocorrencias'
    : /\b(nivel|alerta|risco|segur[oa]|orientacao|atencao)\b/.test(query) ? 'nivel'
    : /\b(chuva|choveu|chove|chovendo|precipitacao|acumulad[oa])\b/.test(query) ? 'chuva'
    : context.assunto
  const target = named ?? district
  const m = target.monitoramento
  const finalizar = /^(?:e isso(?: mesmo)?|so isso(?: mesmo)?|era so isso|por enquanto e so|tchau|ate logo|pode encerrar)(?: (?:obrigad[oa]|valeu))?$/.test(query)
  const citywide = /\b(?:salvador|(?:toda a|toda|a) cidade|todos os bairros|em geral)\b/.test(query)
  const least = /\b(?:menor|menores|menos|melhor)\b/.test(query)
  const comparison = least || /\b(?:pior|piores|maior|maiores|mais|critico|criticos|grave|graves|comparar|compare|diferenca)\b/.test(query)
  const comparativeDistricts = /\b(?:compare|comparar|diferenca)\b/.test(query)
  const both = /\b(?:dos dois|das duas|entre eles|entre elas|entre os dois|entre esses bairros)\b/.test(query)
  const pair = mentioned.length > 1 ? mentioned.slice(0, 4)
    : both && previous && previous.id !== target.id ? [target, previous] : []
  const now = /\b(?:agora|hoje|amanha|tempo real|previsao|vai chover|nas proximas horas)\b/
  const weather = /\b(?:chuva|chove|choveu|chover|chovendo|tempo|previsao)\b/
  const levelExplanation = /\b(?:como funciona|o que significa|o que quer dizer|quais sao os niveis|qual a diferenca)\b/.test(query)
    && /\b(?:nivel|niveis|alerta|observacao|atencao)\b/.test(query)
  const unknownPlace = !named && (
    /\b(?:em|no bairro|na regiao)\s+(?!meu bairro\b|salvador\b|areas?\b|caso\b)[a-z ]+$/.test(query)
    || /\b(?:nivel|chuva|ocorrencias?) (?:de|do|da) (?!chuva\b|atencao\b|alerta\b|aqui\b|hoje\b|salvador\b|meu bairro\b|observacao\b)[a-z ]+$/.test(query)
    || /\b(?:quero ouvir|fale sobre|me fale sobre) (?:sobre )?(?!(?:mais|a resposta|de novo|o nivel|a chuva)\b)[a-z ]+$/.test(query)
  )
  let resposta: string
  if (finalizar) {
    resposta = 'Tudo certo. Até mais!'
  } else if (/^(?:oi )?(?:(?:voce|tu) )?(?:me (?:escuta|escutou|ouve|ouviu|ouvindo)|ta me (?:ouvindo|escutando)|esta me (?:ouvindo|escutando))$/.test(query)) {
    resposta = 'Sua mensagem chegou! Pode falar.'
  } else if (/\b(?:casa|barraco|imovel|muro|telhado|parede)\b.*\b(?:cair|desabar|ceder|rachaduras?|estalando)\b|\b(?:rachaduras?|desabando)\b/.test(query)) {
    resposta = 'Entendo a preocupação. A chuva simulada não permite avaliar se o imóvel corre risco de cair. Se houver sinais de desabamento ou perigo imediato, afaste-se se puder fazer isso com segurança e ligue 199 para a Defesa Civil.'
  } else if (/\b(199|socorro|defesa civil|emergencia|evacuar|evacuacao|perigo|preso|urgente|abrigo|fugir|sirene)\b/.test(query)) {
    resposta = safety
  } else if (/^(?:oi|ola|opa|e ai|bom dia|boa tarde|boa noite|tudo bem)(?: tudo bem)?$/.test(query)) {
    resposta = `Oi! Posso te ajudar a entender a chuva simulada em ${target.name}. O que você quer saber?`
  } else if (/^(?:muito )?(?:obrigad[oa]|valeu|agradeco)(?: pela ajuda)?$/.test(query)) {
    resposta = 'De nada! Se quiser consultar outro bairro, pode me dizer o nome.'
  } else if (/\b(?:nao (?:to|estou) vendo|nao (?:vejo|achei|encontrei|apareceu)|cade|onde (?:fica|vejo|aparece)|como (?:vejo|acho|encontro) no mapa)\b/.test(query)) {
    resposta = `Quer achar ${target.name} no mapa? Busque pelo nome e escolha a camada Chuva. O acumulado aparece no cartão do bairro.`
  } else if (/^(?:e )?(?:qual (?:e )?)?(?:a )?(?:fonte|de onde vem os dados|de onde vieram os dados|esses dados sao reais|os dados sao reais)$/.test(query)) {
    resposta = `A chuva que aparece em ${target.name} é ilustrativa. O número representa o total de ${m.periodo_horas} horas no nosso cenário.`
  } else if (unknownPlace) {
    assunto = context.assunto
    resposta = 'Não encontrei esse local na lista. Pode me dizer o nome de um bairro de Salvador?'
  } else if (/^(?:e )?agora$/.test(query) || (now.test(query) && (weather.test(query) || named || assunto))) {
    const location = citywide ? 'Salvador' : target.name
    resposta = assunto === 'ocorrencias' && !weather.test(query)
      ? `Tenho apenas exemplos fictícios de ocorrências em ${location}. Para informações atuais, consulte a Defesa Civil.`
      : `Você quer saber como está a chuva agora em ${location}? Aqui tenho só os dados da simulação. Para acompanhar a chuva em tempo real, consulte um boletim meteorológico oficial.`
  } else if (levelExplanation) {
    resposta = 'Os níveis ajudam a ler a simulação. Abaixo de 80 mm é observação. De 80 a menos de 120 mm é atenção. De 120 a menos de 150 mm é alerta. A partir de 150 mm é alerta máximo. Esses rótulos servem para a demonstração.'
  } else if (comparison && pair.length > 1) {
    resposta = compareDistricts(pair, least)
  } else if (!named && comparison && (citywide || /\bqual (?:e )?(?:o )?bairro\b/.test(query))) {
    resposta = citywideRainReply(least)
  } else if (comparison && (both || (comparativeDistricts && !query.includes('nivel')))) {
    resposta = 'Quais são os dois bairros que você quer comparar? Pode me dizer os nomes.'
  } else if (assunto === 'ocorrencias' && (named || repeat || /\b(ocorrencias?|incidentes?|aconteceu|aqui|la|por ai)\b/.test(query))) {
    const example = districtExample(target.id)
    const guidance = example.guidance ?? 'Você encontra esse exemplo na camada Ocorrências do mapa.'
    resposta = `O mapa mostra um exemplo fictício em ${target.name}. ${example.type}. ${example.description} ${guidance}`
  } else if (named || (repeat && assunto) || (assunto && /^(?:e )?(?:aqui|la|por aqui|por la|no meu bairro)$/.test(query)) || /\b(chuva|choveu|alagamento|deslizamento|risco|tempo|situacao|nivel|alerta|bairro|acumulado|dados|fonte|periodo|janela|orientacao|seguro|segura|horas)\b/.test(query)) {
    assunto ??= 'chuva'
    if (m.nivel === 'desconhecido') {
      resposta = `O cartão de ${target.name} está sem valor de chuva nessa simulação.`
    } else if (/\bonde\b.*\b(?:chove|chovendo|choveu)\b/.test(query)) {
      resposta = `Em ${target.name}, o mapa mostra ${rainfall(m)} de chuva simulada em ${m.periodo_horas} horas para o bairro inteiro. Para uma rua específica, a simulação não tem esse detalhe.`
    } else {
      resposta = describeRain(target, assunto === 'nivel')
    }
  } else if (repeat) {
    resposta = 'Qual informação você quer que eu repita? Pode ser a chuva, o nível ou uma ocorrência da simulação.'
  } else {
    resposta = 'Você quer localizar o bairro no mapa, entender o nível de atenção ou consultar outro lugar?'
  }
  const neighborhoodLead = pair.length > 1 && comparison
    ? pair[1]?.id
    : target.id !== district.id ? district.id : previous?.id
  return {
    modo: 'simulado' as const, bairro: target.id, resposta, finalizar,
    contexto: { assunto, bairro_anterior: neighborhoodLead },
  }
}
