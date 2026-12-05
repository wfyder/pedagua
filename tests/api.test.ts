import assert from 'node:assert/strict'
import { test } from 'node:test'
import { classify } from '../server/monitor.ts'
import { handleRequest } from '../server/routes.ts'
import { createVoiceSession, guardVoiceSession } from '../server/grok.ts'
import { HttpError } from '../server/http.ts'
import { answerSchema, catalogSchema, districtSchema, monitoringSchema, occurrencesSchema } from '../shared/contracts.ts'

const time = '2026-12-04T17:30:00Z'
test('cortes do cenário e medições inválidas', () => {
  for (const [mm, level] of [[0, 'observacao'], [79.99, 'observacao'], [80, 'atencao'], [119.99, 'atencao'], [120, 'alerta'], [149.99, 'alerta'], [150, 'alerta_maximo'], [null, 'desconhecido'], [-1, 'desconhecido'], [NaN, 'desconhecido'], [Infinity, 'desconhecido']] as const) {
    assert.equal(classify({ mm, recordedAt: time }), level)
  }
  for (const recordedAt of [null, '', 'ontem', '2026-02-30T00:00:00Z']) assert.equal(classify({ mm: 155, recordedAt }), 'desconhecido')
})

function get(path: string) { return handleRequest(new Request('http://localhost/api/' + path)) }
function post(path: string, body: string, type = 'application/json') {
  return handleRequest(new Request('http://localhost/api/' + path, { method: 'POST', body, headers: { 'Content-Type': type } }))
}

test('catálogo, compatibilidade com ?id, detalhes, monitoramento e ocorrências', async () => {
  const catalog = catalogSchema.parse(await (await get('bairros')).json())
  assert.equal(catalog.bairros.length, 170)
  for (const item of catalog.bairros) {
    assert.equal(typeof item.monitoramento.chuva_acumulada_mm, 'number')
    assert.ok(item.monitoramento.atualizado_em)
    const legacy = catalogSchema.parse(await (await get('bairros?id=' + item.id)).json())
    assert.deepEqual(legacy.bairros, [item])
    const base = 'bairros/' + item.id
    assert.deepEqual(districtSchema.parse(await (await get(base)).json()), item)
    const m = monitoringSchema.parse(await (await get(base + '/monitoramento')).json())
    assert.deepEqual(m, item.monitoramento)
    assert.equal(m.alerta_oficial, false)
    assert.equal(m.orientacao.includes('abrigo próximo'), m.nivel === 'alerta_maximo')
    assert.deepEqual(occurrencesSchema.parse(await (await get(base + '/ocorrencias')).json()).ocorrencias, [])
  }
})
test('pergunta usa o bairro falado e os dados do servidor', async () => {
  const ask = async (pergunta: string, bairro = 'bom-jua') => answerSchema.parse(await (await post('assistente', JSON.stringify({ bairro, pergunta }))).json())
  const first = await ask('Quanto choveu em Valéria?')
  assert.equal(first.bairro, 'valeria')
  const valeria = monitoringSchema.parse(await (await get('bairros/valeria/monitoramento')).json())
  for (const fact of [`${valeria.chuva_acumulada_mm} mm`, '72 horas', 'ilustrativo']) assert.ok(first.resposta.includes(fact))
  assert.match((await ask('Você me escuta?')).resposta, /Sua mensagem chegou/)
  const housing = await ask('Isso quer dizer que meu barraco vai cair?', 'caminho-das-arvores')
  assert.match(housing.resposta, /avaliar se o imóvel corre risco.*199/)
  const goodbye = await ask('É isso.', 'pernambues')
  assert.equal(goodbye.finalizar, true)
  assert.equal(goodbye.resposta, 'Tudo certo. Até mais!')
  assert.doesNotMatch(first.resposta, /Mock API|Fonte:/)
  assert.match(first.resposta, /nível de .*total do período para o bairro inteiro/)
  const ondina = await ask('Eu quero saber onde tá chovendo na Ondina.')
  assert.match(ondina.resposta, /Ondina.*bairro inteiro/)
  const city = await ask('E Salvador todo, qual tá no pior nível?', ondina.bairro)
  const bairros = catalogSchema.parse(await (await get('bairros')).json()).bairros
  const highest = [...bairros].sort((a, b) => (b.reading.mm ?? 0) - (a.reading.mm ?? 0))[0]!
  assert.ok(city.resposta.includes(highest.name))
  assert.ok(city.resposta.includes(`${highest.reading.mm} mm`))
  assert.equal(city.bairro, 'ondina')
  assert.match((await ask('E aqui, quanto choveu?', city.bairro)).resposta, /Ondina/)

  assert.match((await ask('Eu não tô vendo não.', ondina.bairro)).resposta, /Ondina no mapa/)
  assert.ok((await ask('Qual a fonte?', first.bairro)).resposta.includes('Valéria'))
  assert.match((await ask('E São Caetano?')).resposta, /São Caetano.*[0-9]+ mm/)
  assert.ok((await ask('Há ocorrências?')).resposta.includes('exemplo fictício'))
  assert.ok((await ask('Devo evacuar?')).resposta.includes('199'))
  assert.ok((await ask('Quanto choveu em Recife?')).resposta.includes('Não encontrei'))
})
test('retoma assunto e compara bairros sem perder o contexto', async () => {
  const ask = async (pergunta: string, bairro = 'bom-jua', contexto?: ReturnType<typeof answerSchema.parse>['contexto']) =>
    answerSchema.parse(await (await post('assistente', JSON.stringify({ bairro, pergunta, contexto }))).json())

  const ondina = await ask('Qual o nível em Ondina?')
  const valeria = await ask('E em Valéria?', ondina.bairro, ondina.contexto)
  assert.match(valeria.resposta, /Valéria está no nível/)
  assert.deepEqual(valeria.contexto, { assunto: 'nivel', bairro_anterior: 'ondina' })
  const both = await ask('Qual dos dois teve menos chuva?', valeria.bairro, valeria.contexto)
  assert.match(both.resposta, /Valéria teve.*Ondina teve.*Ondina teve o menor acumulado/)
  assert.equal(both.bairro, 'valeria')
  const explicit = await ask('Compare a chuva em Ondina e Pirajá.')
  assert.match(explicit.resposta, /Ondina teve.*Pirajá teve.*Pirajá teve o maior acumulado/)
  const example = await ask('O que aconteceu por aqui?', valeria.bairro, valeria.contexto)
  const other = await ask('E em Pituba?', example.bairro, example.contexto)
  assert.match(other.resposta, /exemplo fictício em Pituba/)
  assert.match((await ask('Tá chovendo agora em Ondina?')).resposta, /boletim meteorológico oficial/)
})

test('a assistente lida com transcrição, perguntas curtas e lugares fora do mapa', async () => {
  const ask = async (pergunta: string, bairro = 'bom-jua', contexto?: ReturnType<typeof answerSchema.parse>['contexto']) =>
    answerSchema.parse(await (await post('assistente', JSON.stringify({ bairro, pergunta, contexto }))).json())
  const ondina = await ask('Quero ouvir Dandina.')
  assert.equal(ondina.bairro, 'ondina')
  assert.match(ondina.resposta, /Ondina.*25 mm.*cenário ilustrativo/)
  const misheard = await ask('Me fale sobre um dino.')
  assert.equal(misheard.bairro, 'ondina')
  assert.match(misheard.resposta, /Ondina.*25 mm/)
  const corrected = await ask('Andina.', misheard.bairro, misheard.contexto)
  assert.equal(corrected.bairro, 'ondina')
  assert.match(corrected.resposta, /Ondina.*25 mm/)
  assert.equal((await ask('Andina.')).bairro, 'ondina')
  assert.equal((await ask('Vi um dino no cinema.')).bairro, 'bom-jua')

  assert.equal(ondina.contexto?.assunto, 'chuva')
  const now = await ask('E agora?', ondina.bairro, ondina.contexto)
  assert.match(now.resposta, /Ondina.*tempo real/)
  assert.doesNotMatch(now.resposta, /25 mm/)
  assert.match((await ask('Agora')).resposta, /tempo real/)
  const unknown = await ask('Qual o nível de Recife?', ondina.bairro, ondina.contexto)
  assert.match(unknown.resposta, /Não encontrei/)
  assert.equal(unknown.contexto?.assunto, 'chuva')
  assert.equal((await ask('Quero ouvir Xiridim.', ondina.bairro)).bairro, 'ondina')
  assert.match((await ask('Você me ouviu?')).resposta, /Sua mensagem chegou/)
  assert.match((await ask('Pode repetir?', ondina.bairro, { assunto: 'chuva' })).resposta, /Ondina.*25 mm/)
  assert.match((await ask('Qual a diferença entre observação e atenção?')).resposta, /80 mm/)
  assert.match((await ask('Preciso chamar a Defesa Civil?')).resposta, /199/)
  assert.match((await ask('Qual bairro está pior?')).resposta, /maior acumulado simulado/)
  const list = catalogSchema.parse(await (await get('bairros')).json()).bairros
  for (const bairro of list) {
    assert.equal((await ask(`Qual o nível em ${bairro.name}?`)).bairro, bairro.id, bairro.name)
  }
})

test('erros HTTP são tipados e usam códigos apropriados', async () => {
  for (const [response, status] of [
    [await get('bairros/inexistente/monitoramento'), 404], [await get('bairros/teste/extra'), 404],
    [await post('bairros', '{}'), 405], [await get('voz/sessao'), 405],
    [await post('assistente', '[]'), 400], [await post('assistente', '{'), 400],
    [await post('assistente', '{"bairro":"valeria","pergunta":"   "}'), 400],
    [await post('assistente', JSON.stringify({ bairro: 'valeria', pergunta: 'x'.repeat(301) })), 400],
    [await post('assistente', 'x'.repeat(3001)), 413], [await post('assistente', '{}', 'text/plain'), 415],
    [await post('voz/sessao', '{"bairro":"ausente"}'), 404], [await post('voz/sessao', '{"bairro":"valeria","token":"extra"}'), 400],
  ] as const) {
    assert.equal(response.status, status)
    assert.equal(typeof (await response.json()).erro, 'string')
  }
})

test('sessão expõe apenas o token temporário e a expiração', async () => {
  const expected = { value: 'ephemeral-demo', expires_at: Math.ceil(Date.now() / 1000) + 60 }
  const output = await createVoiceSession('private-test', async (url, init) => {
    assert.equal(url, 'https://api.x.ai/v1/realtime/client_secrets')
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer private-test')
    assert.deepEqual(JSON.parse(String(init?.body)), { expires_after: { seconds: 60 } })
    return Response.json({ ...expected, extra: 'privado' })
  })
  assert.deepEqual(output, expected)
})
test('voz trata chave ausente, falhas HTTP, perda de rede, timeout e token inválido', async () => {
  const scenarios: [string, typeof fetch, number][] = [
    ['', async () => { throw new Error() }, 503], ['test', async () => new Response(null, { status: 401 }), 502],
    ['test', async () => new Response(null, { status: 429 }), 429], ['test', async () => { throw new TypeError() }, 502],
    ['test', async () => { throw new DOMException('', 'TimeoutError') }, 504],
    ['test', async () => Response.json({ value: 'expired', expires_at: 1 }), 502],
    ['test', async () => Response.json({ value: 'test', expires_at: 9999999999 }), 502],
    ['test', async () => new Response('inválido'), 502],
  ]
  for (const [key, request, status] of scenarios) await assert.rejects(createVoiceSession(key, request), error => error instanceof HttpError && error.status === status)
})

test('limite local da voz expira e é independente por cliente', () => {
  const req = new Request('http://localhost/api/voz/sessao')
  const now = Date.now()
  for (let n = 0; n < 5; n++) guardVoiceSession(req, now)
  assert.throws(() => guardVoiceSession(req, now), e => e instanceof HttpError && e.status === 429)
  guardVoiceSession(new Request(req, { headers: { 'x-vercel-forwarded-for': '192.0.2.1' } }), now)
  guardVoiceSession(req, now + 60000)
  assert.throws(() => guardVoiceSession(new Request(req, { headers: { 'sec-fetch-site': 'cross-site' } })), e => e instanceof HttpError && e.status === 403)
})
