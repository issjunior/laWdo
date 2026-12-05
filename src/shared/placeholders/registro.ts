import { CATEGORIAS_PLACEHOLDERS_COMUNS, CATEGORIAS_PLACEHOLDERS_EXAME, PLACEHOLDERS_COMUNS } from '../catalogos/placeholders-comuns.catalogo.js'
import { PLACEHOLDERS_B601 } from '../catalogos/b601-placeholders.catalogo.js'
import { PLACEHOLDERS_B602 } from '../catalogos/b602-placeholders.catalogo.js'
import { PLACEHOLDERS_ITEM_I801 } from '../catalogos/i801.catalogo.js'
import { normalizarChave, PADRAO_CRIACAO } from './referencia.js'
import type { DefinicaoPlaceholder, FormatoPlaceholder } from './tipos.js'

export const CATEGORIAS_SISTEMA = [...CATEGORIAS_PLACEHOLDERS_COMUNS, ...CATEGORIAS_PLACEHOLDERS_EXAME]

const CAMPOS_NUMERACAO = ['veiculo', 'placa', 'fabricacao_modelo', 'cor', 'conservacao', 'chassi', 'chassi_revelado', 'motor', 'motor_revelado']

const ALIASES: Record<string, readonly string[]> = {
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

function definir(
  chave: string,
  descricao: string,
  categoriaId: string,
  extras: Partial<Pick<DefinicaoPlaceholder, 'formato' | 'origem' | 'exame'>> = {},
): DefinicaoPlaceholder {
  return {
    chave, descricao, categoriaId, formato: 'texto', origem: 'sistema', ...extras,
    ...(chave.includes('_N_') ? { indexado: true } : {}),
    ...(ALIASES[chave] ? { aliases: ALIASES[chave] } : {}),
  }
}

function definirExame(exame: string, chave: string, descricao: string, formato: FormatoPlaceholder = 'texto'): DefinicaoPlaceholder {
  return definir(chave, descricao, `cat-exam-${exame}`, { exame, formato })
}

export const DEFINICOES_PLACEHOLDERS: readonly DefinicaoPlaceholder[] = [
  ...PLACEHOLDERS_COMUNS.map(item => definir(item.chave, item.descricao, item.categoria_id)),
  // Sem chave canônica nas categorias atuais.
  definir('rep_prazo', 'Prazo da REP', 'cat-rep'),
  definir('perito.especialidade', 'Especialidade do perito', 'cat-perito'),
  ...CAMPOS_NUMERACAO.map(chave => definir(chave, `Numeração identificadora: ${chave}`, 'cat-sem-categoria')),
  ...PLACEHOLDERS_B601.map(item => definirExame('B-601', item.chave, item.descricao, item.formato)),
  ...PLACEHOLDERS_B602.map(item => definirExame('B-602', item.chave, item.descricao, item.formato)),
  definirExame('I-801', 'i801_tabela_pecas', 'Tabela HTML de todos os itens examinados', 'html'),
  ...PLACEHOLDERS_ITEM_I801.map(({ campo, label }) => definirExame('I-801', `i801_item_N_${campo}`, `${label} do item I-801 indicado por N`)),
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

export function ehChaveSistema(chave: string): boolean {
  return obterDefinicao(chave) !== undefined
}

export function definicoesPorExame(exame: string): DefinicaoPlaceholder[] {
  return DEFINICOES_PLACEHOLDERS.filter(definicao => definicao.exame === exame)
}

/** Devolve o motivo da recusa, ou null quando a chave pode ser criada. */
export function validarChavePersonalizada(chave: string): string | null {
  if (!PADRAO_CRIACAO.test(chave)) return 'Use apenas letras minúsculas sem acento, números e sublinhado.'
  if (ehChaveSistema(chave)) return 'Esta chave é reservada a um placeholder do sistema.'
  return null
}
