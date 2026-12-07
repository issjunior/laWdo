import { CATEGORIAS_PLACEHOLDERS_COMUNS, CATEGORIAS_PLACEHOLDERS_EXAME, PLACEHOLDERS_COMUNS } from '../catalogos/placeholders-comuns.catalogo.js'
import { PLACEHOLDERS_B601 } from '../catalogos/b601-placeholders.catalogo.js'
import { PLACEHOLDERS_B602 } from '../catalogos/b602-placeholders.catalogo.js'
import { PLACEHOLDERS_ITEM_I801 } from '../catalogos/i801.catalogo.js'
import { criarConsultaPorChave, normalizarChave, PADRAO_CRIACAO } from './referencia.js'
import type { DefinicaoPlaceholder, FormatoPlaceholder } from './tipos.js'

export const CATEGORIAS_SISTEMA = [...CATEGORIAS_PLACEHOLDERS_COMUNS, ...CATEGORIAS_PLACEHOLDERS_EXAME]

const CAMPOS_NUMERACAO = ['veiculo', 'placa', 'fabricacao_modelo', 'cor', 'conservacao', 'chassi', 'chassi_revelado', 'motor', 'motor_revelado']

const ALIASES: Record<string, readonly string[]> = {
  prazo_rep: ['rep_prazo'],
  perito_especialidade: ['perito.especialidade'],
  numero_rep: ['rep_numero', 'rep.numero', 'numero'],
  data_recebimento_rep: ['rep_data_requisicao', 'rep.data'],
  tipo_solicitacao_rep: ['rep_tipo_solicitacao'],
  numero_solicitacao_rep: ['rep_numero_documento', 'rep.documento', 'rep.requisicao'],
  data_solicitacao_rep: ['rep_data_documento'],
  autoridade_solicitante_rep: ['rep_autoridade_solicitante', 'rep.autoridade', 'autoridade'],
  local_fato: ['rep_local_fato', 'rep.local'],
  latitude: ['rep_latitude'],
  longitude: ['rep_longitude'],
  data_acionamento_local: ['rep_data_acionamento'],
  data_chegada_local: ['rep_data_chegada'],
  data_saida_local: ['rep_data_saida'],
  observacoes_rep: ['rep_observacoes'],
  perito_nome: ['perito.nome'],
  perito_cargo: ['perito.cargo'],
  veiculo: ['numeracao_veiculo'],
  placa: ['numeracao_placa'],
  fabricacao_modelo: ['numeracao_fabricacao'],
  cor: ['numeracao_cor'],
  conservacao: ['numeracao_conservacao'],
  chassi: ['numeracao_chassi'],
  chassi_revelado: ['numeracao_chassi_revelado'],
  motor: ['numeracao_motor'],
  motor_revelado: ['numeracao_motor_revelado'],
}

const ROTULOS: Record<string, string> = {
  numero_rep: 'Número da REP',
  data_recebimento_rep: 'Data de recebimento da REP',
  prazo_rep: 'Prazo da REP',
  tipo_solicitacao_rep: 'Tipo de solicitação',
  numero_solicitacao_rep: 'Número do documento',
  data_solicitacao_rep: 'Data do documento',
  data_acionamento_local: 'Data/hora do acionamento',
  data_chegada_local: 'Data/hora de chegada',
  data_saida_local: 'Data/hora de saída',
  observacoes_rep: 'Observações da REP',
  local_fato: 'Local do fato',
  latitude: 'Latitude do local',
  longitude: 'Longitude do local',
  autoridade_solicitante_rep: 'Autoridade solicitante',
  solicitante_nome: 'Órgão solicitante',
  tipo_exame_nome: 'Tipo de exame',
  tipo_exame_codigo: 'Código do tipo de exame',
  perito_nome: 'Nome do perito',
  perito_cargo: 'Cargo do perito',
  perito_especialidade: 'Especialidade do perito',
  perito_artigo: 'Artigo do perito',
  perito_titulo: 'Título do perito',
  perito_designado: 'Designado ou designada',
  perito_pelo: 'Pelo ou pela',
  perito_qual: 'O qual ou a qual',
  perito_lotacao: 'Lotação do perito',
  perito_matricula: 'Matrícula do perito',
  data_atual: 'Data atual do sistema',
  data_extenso_recebimento_rep: 'Data de recebimento por extenso',
}

function definir(
  chave: string,
  descricao: string,
  categoriaId: string,
  extras: Partial<Pick<DefinicaoPlaceholder, 'formato' | 'origem' | 'exame' | 'rotulo'>> = {},
): DefinicaoPlaceholder {
  return {
    chave, descricao, categoriaId, formato: 'texto', origem: 'sistema',
    ...(ROTULOS[chave] ? { rotulo: ROTULOS[chave] } : {}),
    ...extras,
    ...(chave.includes('_N_') ? { indexado: true } : {}),
    ...(ALIASES[chave] ? { aliases: ALIASES[chave] } : {}),
  }
}

function definirExame(exame: string, chave: string, descricao: string, rotulo: string, formato: FormatoPlaceholder = 'texto'): DefinicaoPlaceholder {
  return definir(chave, descricao, `cat-exam-${exame}`, { exame, formato, rotulo })
}

export const DEFINICOES_PLACEHOLDERS: readonly DefinicaoPlaceholder[] = [
  ...PLACEHOLDERS_COMUNS.map(item => definir(item.chave, item.descricao, item.categoria_id)),
  ...CAMPOS_NUMERACAO.map(chave => definir(chave, `Numeração identificadora: ${chave}`, 'cat-sem-categoria')),
  ...PLACEHOLDERS_B601.map(item => definirExame('B-601', item.chave, item.descricao, item.label, item.formato)),
  ...PLACEHOLDERS_B602.map(item => definirExame('B-602', item.chave, item.descricao, item.rotulo, item.formato)),
  definirExame('I-801', 'i801_tabela_pecas', 'Tabela HTML de todos os itens examinados', 'Tabela de Peças (I-801)', 'html'),
  ...PLACEHOLDERS_ITEM_I801.map(({ campo, label }) => definirExame('I-801', `i801_item_N_${campo}`, `${label} do item I-801 indicado por N`, `${label} do Item (I-801)`)),
  // Sem campo no cadastro do usuário: não é oferecida, mas conteúdo salvo que a usa continua reconhecido.
  definir('perito_especialidade', 'Especialidade do perito', 'cat-perito'),
  definir('pagina', 'Número da página', 'cat-datas', { origem: 'pdf' }),
  definir('totalPaginas', 'Total de páginas', 'cat-datas', { origem: 'pdf' }),
]

const porChave = new Map(DEFINICOES_PLACEHOLDERS.map(definicao => [normalizarChave(definicao.chave), definicao]))
const porAlias = new Map(DEFINICOES_PLACEHOLDERS.flatMap(definicao => (
  (definicao.aliases ?? []).map(alias => [normalizarChave(alias), definicao] as const)
)))

function buscar(chaveNormalizada: string): DefinicaoPlaceholder | undefined {
  return porChave.get(chaveNormalizada) ?? porAlias.get(chaveNormalizada)
}

export function obterDefinicao(chave: string): DefinicaoPlaceholder | undefined {
  const normalizada = normalizarChave(chave)
  return buscar(normalizada) ?? buscar(normalizada.replace(/_\d+_/, '_n_'))
}

/** Chave canônica de um alias; devolve a própria chave quando não há alias. */
export function resolverAlias(chave: string): string {
  return porAlias.get(normalizarChave(chave))?.chave ?? chave
}

/** Chave canônica ou alias. */
export function ehChaveSistema(chave: string): boolean {
  return obterDefinicao(chave) !== undefined
}

export function ehAlias(chave: string): boolean {
  return porAlias.has(normalizarChave(chave))
}

export function ehChaveCanonica(chave: string): boolean {
  return ehChaveSistema(chave) && !ehAlias(chave)
}

/**
 * Personalizado gravado com um alias: vazio, ou com prefixo que o sistema sempre
 * sobrepôs, não pode esconder o valor canônico.
 */
export function personalizadoIgnorado(chave: string, valor: string): boolean {
  return ehAlias(chave) && (!valor.trim() || /^(rep[_.]|perito\.)/i.test(chave.trim()))
}

/** Busca pela própria chave e, na falta dela, pela canônica e pelos aliases. */
export function criarConsultaPlaceholder<T>(entradas: Record<string, T>): (chave: string) => T | undefined {
  const consultar = criarConsultaPorChave(entradas)
  return chave => {
    const direto = consultar(chave)
    if (direto !== undefined) return direto
    const definicao = obterDefinicao(chave)
    if (!definicao) return undefined
    for (const alternativa of [definicao.chave, ...(definicao.aliases ?? [])]) {
      const valor = consultar(alternativa)
      if (valor !== undefined) return valor
    }
    return undefined
  }
}

/** Chaves reconhecidas como referência no texto digitado ou salvo. */
export const CHAVES_REFERENCIAVEIS: readonly string[] = DEFINICOES_PLACEHOLDERS
  .filter(definicao => definicao.origem !== 'pdf')
  .flatMap(definicao => [definicao.chave, ...(definicao.aliases ?? [])])

export function definicoesPorExame(exame: string): DefinicaoPlaceholder[] {
  return DEFINICOES_PLACEHOLDERS.filter(definicao => definicao.exame === exame)
}

const PREFIXO_ID_SISTEMA = 'sistema:'

/** Placeholders de sistema listados na interface; não têm linha no banco. */
export const PLACEHOLDERS_LISTADOS = [
  ...PLACEHOLDERS_COMUNS.map(({ chave, descricao, categoria_id }) => ({ chave, descricao, categoria_id })),
  ...DEFINICOES_PLACEHOLDERS.filter(definicao => definicao.exame).map(definicao => ({
    chave: definicao.chave,
    descricao: definicao.exame === 'B-602' ? `${definicao.descricao} (B-602)` : definicao.descricao,
    categoria_id: definicao.categoriaId,
  })),
].map(item => ({ ...item, id: `${PREFIXO_ID_SISTEMA}${item.chave}`, valor: '', created_at: '', updated_at: '' }))

export function ehIdSistema(id: string): boolean {
  return id.startsWith(PREFIXO_ID_SISTEMA)
}

/** Devolve o motivo da recusa, ou null quando a chave pode ser criada. */
export function validarChavePersonalizada(chave: string): string | null {
  if (!PADRAO_CRIACAO.test(chave)) return 'Use apenas letras minúsculas sem acento, números e sublinhado.'
  if (ehChaveSistema(chave)) return 'Esta chave é reservada a um placeholder do sistema.'
  return null
}
