import type { FormatoPlaceholder } from '../placeholders/tipos.js'

interface PlaceholderB602 {
  chave: string
  descricao: string
  formato: FormatoPlaceholder
}

const texto = (chave: string, descricao: string): PlaceholderB602 => ({ chave: `b602_${chave}`, descricao, formato: 'texto' })
const tabela = (chave: string, descricao: string): PlaceholderB602 => ({ chave: `b602_${chave}`, descricao, formato: 'html' })

const CAMPOS_ARMA: ReadonlyArray<readonly [string, string]> = [
  ['letra', 'Letra sequencial da arma'], ['tipo', 'Tipo da arma'], ['marca', 'Marca da arma'],
  ['modelo', 'Modelo da arma'], ['calibre', 'Calibre da arma'], ['numeracao_serie', 'Numeração de série da arma'],
  ['numeracao_cano', 'Numeração do cano da arma'], ['capacidade_carregador', 'Capacidade do carregador da arma'],
  ['comprimento_cano', 'Comprimento do cano da arma'], ['acabamento', 'Acabamento da arma'],
  ['funcionamento', 'Funcionamento da arma'], ['estado_conservacao', 'Estado de conservação da arma'],
  ['quantidade', 'Quantidade da arma'], ['dito_oficio', 'Dito do ofício da arma'], ['numero_lacre', 'Número do lacre da arma'],
  ['func_toggle', 'Indicador do bloco de funcionamento da arma'], ['coleta_toggle', 'Indicador do bloco de coleta balística da arma'],
]

export const PLACEHOLDERS_B602: readonly PlaceholderB602[] = [
  texto('envolvidos', 'Lista de nomes dos envolvidos'),
  texto('data_ocorrencia', 'Data da ocorrência'),
  texto('local', 'Local completo (bairro / cidade / UF)'),
  texto('local_bairro', 'Bairro do local da ocorrência'),
  texto('local_cidade', 'Cidade do local da ocorrência'),
  texto('local_uf', 'UF do local da ocorrência'),
  texto('numero_bo', 'Número do Boletim de Ocorrência'),
  texto('numero_ip', 'Número do Inquérito Policial'),
  texto('solicitante_nome', 'Unidade policial'),
  texto('total_material_enc', 'Total de itens do Material Encaminhado'),
  texto('total_cartuchos', 'Total de cartuchos'),
  texto('total_cartuchos_extenso', 'Total de cartuchos por extenso'),
  texto('cartuchos_descricao', 'Descrição dos cartuchos'),
  texto('total_estojos', 'Total de estojos'),
  texto('total_estojos_extenso', 'Total de estojos por extenso'),
  texto('estojos_descricao', 'Descrição dos estojos'),
  texto('estojos_conclusao', 'Conclusão dos estojos'),
  texto('total_armas', 'Total de armas'),
  { chave: 'b602_resumo_lacres_saida', descricao: 'Resumo dos lacres de saída', formato: 'html-inline' },
  tabela('tabela_dados_investigacao', 'Tabela dos dados de investigação'),
  tabela('tabela_material_enc', 'Tabela de material encaminhado'),
  tabela('tabela_cartuchos', 'Tabela de cartuchos'),
  tabela('tabela_estojos', 'Tabela de estojos'),
  tabela('tabela_armas', 'Tabela das armas periciadas'),
  ...CAMPOS_ARMA.map(([campo, descricao]) => texto(`arma_N_${campo}`, descricao)),
]
