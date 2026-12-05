export const scenarios: { type: string; description: string; color: string; guidance?: string }[] = [
  { type: 'Alagamento de via', description: 'Acúmulo de água na pista após chuva intensa.', guidance: 'Procure uma rota alternativa segura. Não atravesse vias alagadas.', color: '#0369a1' },
  { type: 'Vistoria preventiva', description: 'Consulta técnica sobre sinais de infiltração em um imóvel.', color: '#6d28d9' },
  { type: 'Queda de galho', description: 'Galho caído com obstrução parcial de uma via.', color: '#047857' },
  { type: 'Obstrução de drenagem', description: 'Boca de lobo obstruída com acúmulo de água.', color: '#a16207' },
]

export function districtExample(id: string) {
  const index = [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % scenarios.length
  return scenarios[index]!
}
