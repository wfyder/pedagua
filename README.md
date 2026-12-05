# Pé d'agua

[Acessar o Pé d’Água na Vercel](https://pe-dagua.vercel.app)

Protótipo independente de monitoramento climático de Salvador. O catálogo, as datas e as medições são fictícios. A janela de 72 horas e os limites servem exclusivamente à demonstração.

## Executar

Use Node.js 22.13 ou superior e pnpm na pasta que contém `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

O Vite serve a interface e a API na mesma origem. Para habilitar a voz, configure `XAI_API_KEY` no arquivo local `.env.local` ou no ambiente do servidor e reinicie o processo. Use `.env.example` como referência. O texto, o mapa e a leitura local do cartão funcionam sem a credencial. Para usar o microfone, abra em localhost ou HTTPS.

```sh
pnpm test
pnpm build
pnpm preview
```

Para publicar na Vercel, use esta pasta como raiz do projeto Vite e configure a variável de ambiente no painel do projeto. Os arquivos de `api/` são os pontos de entrada das funções HTTP. O preview local usa os mesmos handlers.

## Fluxo e contratos

A consulta é pública e dispensa cadastro. O catálogo alimenta o seletor, o mapa, a lista em texto e o cartão. Quando a API está indisponível, a interface identifica a cópia local gerada no build. Dados de chuva ausentes ou inválidos aparecem como “Sem dados”. Os limites geográficos são aproximados e o relevo Terrarium representa elevação.

| Método | Rota | Retorno ou entrada |
| --- | --- | --- |
| GET | `/api/bairros` | Catálogo com `modo` e `bairros`. Aceita o filtro anterior `?id=valeria`. |
| GET | `/api/bairros/:id` | Bairro com identificador, nome, centro e monitoramento. |
| GET | `/api/bairros/:id/monitoramento` | Chuva em mm, janela, fonte, atualização, nível, cor, orientação e indicadores de simulação. |
| GET | `/api/bairros/:id/ocorrencias` | Lista de ocorrências simuladas. A base do MVP não contém registros de ocorrências. |
| POST | `/api/assistente` | JSON com `bairro` e `pergunta` de 1 a 300 caracteres. Retorna `modo`, `bairro` consultado, `resposta` e `contexto`. Envie o contexto de volta para retomar o assunto e comparar os dois últimos bairros. |
| POST | `/api/voz/sessao` | JSON com `bairro`. Retorna apenas o token efêmero em `value` e o instante de expiração em `expires_at`. |

Os POSTs aceitam `application/json`. Falhas retornam `{ "erro": "…" }`. Um identificador desconhecido retorna 404. Uma entrada inválida retorna 400, uma requisição longa retorna 413 e um método incorreto retorna 405. A criação de sessão informa indisponibilidade, timeout ou limite da xAI. O endpoint permite cinco tentativas de abertura de sessão por minuto por IP em cada instância do servidor. O cliente pode abrir uma nova sessão e manter a conversa em texto.

## Regras e voz

O servidor valida os contratos e produz a orientação. Os níveis são Observação abaixo de 80 mm, Atenção de 80 até menos de 120 mm, Alerta de 120 até menos de 150 mm e Alerta máximo a partir de 150 mm. Toda medição traz `simulado: true` e `alerta_oficial: false`. Todos os bairros da malha têm chuva fictícia acumulada em 72 horas. O protótipo não emite alertas oficiais nem determina evacuações.

Ao selecionar **Conversar por voz**, o navegador solicita o microfone, obtém um token com 60 segundos de validade para a conexão e abre o WebSocket da xAI. O áudio PCM mono de 24 kHz é transmitido em blocos. Uma pausa ou o botão **Enviar fala** encerra o turno. A transcrição vai para o mesmo endpoint usado pelo formulário de texto. A fala da resposta usa a operação `force_message` com o texto produzido pelo servidor. O cliente confere a transcrição final contra a resposta do servidor antes de tocar os blocos de áudio correspondentes. O microfone volta a aceitar perguntas após a reprodução. **Encerrar voz** e o fechamento do diálogo liberam o microfone e a conexão.

A leitura opcional de cartões e respostas já exibidas usa a síntese de voz do navegador. A classificação e a resposta de texto funcionam mesmo quando o serviço de voz está indisponível. A compatibilidade com TalkBack e VoiceOver ainda exige testes em dispositivos.

A integração de abertura opcional do frontend original continua disponível por meio de `PEDAGUA_LLM_URL`, `PEDAGUA_LLM_TOKEN` e `PEDAGUA_LLM_MODEL` no servidor. O provedor pode selecionar apenas uma frase pré-aprovada. Sem configuração, a resposta usa a abertura local.

As regras estão em `server/monitor.ts` e `server/assistant.ts`, os schemas em `shared/contracts.ts`, o roteamento em `server/routes.ts` e a emissão de tokens em `server/grok.ts`. No cliente, `src/services.ts` concentra as chamadas HTTP e `src/grok-voice.ts` controla a conversa. [Documentação de voz da xAI](https://docs.grok.com/developers/model-capabilities/audio/speech-to-speech) · [Tokens efêmeros](https://docs.grok.com/developers/model-capabilities/audio/ephemeral-tokens)

A malha territorial local usa os 170 polígonos da camada Bairros do Município de Salvador (GeoSalvador/SEFAZ, item e78fe7491cb94488ae570c75c1a27593). Aquarius ainda está incluído na poligonal anterior da Pituba nessa edição. O portal municipal Plúvio solicita login. As medições disponíveis nesta versão continuam simuladas.

O mapa de ruas usa os tiles raster padrão do OpenStreetMap, requisitados pelo navegador conforme a área visível. Os limites municipais são carregados do GeoJSON local. [Política de uso dos tiles](https://operations.osmfoundation.org/policies/tiles/)


A camada Ocorrências simuladas mostra um cenário fictício por bairro.
