import { z } from 'zod'

export const districtId = z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
export const levelSchema = z.enum(['observacao', 'atencao', 'alerta', 'alerta_maximo', 'desconhecido'])
export type Level = z.infer<typeof levelSchema>
const date = z.iso.datetime({ offset: true })
const amount = z.number().nonnegative()
export const monitoringSchema = z.object({
  bairro: z.string().min(1),
  chuva_acumulada_mm: amount.nullable(),
  periodo_horas: z.number().int().positive(),
  atualizado_em: date.nullable(),
  nivel: levelSchema,
  rotulo: z.string().min(1),
  cor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  resumo: z.string().min(1),
  orientacao: z.string().min(1),
  fonte: z.literal('Mock API'),
  simulado: z.literal(true),
  alerta_oficial: z.literal(false),
}).refine(m => m.nivel === 'desconhecido'
  ? m.chuva_acumulada_mm === null && m.atualizado_em === null
  : m.chuva_acumulada_mm !== null && m.atualizado_em !== null, 'Registro de chuva inconsistente.')
export const districtSchema = z.object({
  regiao: z.string().min(1), id: districtId, name: z.string().min(1),
  center: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  // Campos anteriores da listagem pública.
  reading: z.object({ mm: amount.nullable(), recordedAt: date.nullable() }),
  nivel: z.enum(['normal', 'attention', 'alert', 'critical', 'unknown']),
  monitoramento: monitoringSchema,
})
export const catalogSchema = z.object({ modo: z.literal('simulado'), bairros: z.array(districtSchema).min(1) })
export type District = z.infer<typeof districtSchema>
export const occurrencesSchema = z.object({
  bairro: z.string(), simulado: z.literal(true), alerta_oficial: z.literal(false), fonte: z.literal('Mock API'),
  ocorrencias: z.array(z.object({ id: z.string(), descricao: z.string(), registrado_em: date })),
})
export const conversationContextSchema = z.object({
  assunto: z.enum(['chuva', 'nivel', 'ocorrencias']).optional(),
  bairro_anterior: districtId.optional(),
}).strict()
export type ConversationContext = z.infer<typeof conversationContextSchema>

export const questionSchema = z.object({ bairro: districtId, pergunta: z.string().trim().min(1).max(300), contexto: conversationContextSchema.optional() }).strict()
export const answerSchema = z.object({ modo: z.literal('simulado'), resposta: z.string().min(1).max(1500), bairro: districtId, contexto: conversationContextSchema.optional(), abertura: z.string().optional(), finalizar: z.boolean().optional() })
export type AssistantAnswer = z.infer<typeof answerSchema>
export const voiceRequestSchema = z.object({ bairro: districtId }).strict()
export const secretSchema = z.object({
  value: z.string().min(1).max(4096).regex(/^[A-Za-z0-9._~-]+$/),
  expires_at: z.number().int().positive(),
})
export const errorSchema = z.object({ erro: z.string().min(1) })
