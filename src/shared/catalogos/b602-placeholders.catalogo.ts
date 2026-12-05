import type { FormatoPlaceholder } from '../placeholders/tipos.js'

interface PlaceholderB602 {
  chave: string
  descricao: string
  rotulo: string
  formato: FormatoPlaceholder
  /** Caminho em campos_especificos copiado direto para o mapa. */
  caminho?: string
}

const criar = (formato: FormatoPlaceholder) => (chave: string, descricao: string, rotulo: string, caminho?: string): PlaceholderB602 => (
  { chave: `b602_${chave}`, descricao, rotulo, formato, ...(caminho ? { caminho } : {}) }
)
const texto = criar('texto')
const tabela = criar('html')

const CAMPOS_ARMA: ReadonlyArray<readonly [string, string, string, string?]> = [
  ['letra', 'Letra sequencial da arma', 'Letra da Arma (B-602)'],
  ['tipo', 'Tipo da arma', 'Tipo da Arma (B-602)', 'b602.armas.0.tipo'],
  ['marca', 'Marca da arma', 'Marca da Arma (B-602)', 'b602.armas.0.marca'],
  ['modelo', 'Modelo da arma', 'Modelo da Arma (B-602)', 'b602.armas.0.modelo'],
  ['calibre', 'Calibre da arma', 'Calibre da Arma (B-602)', 'b602.armas.0.calibre'],
  ['numeracao_serie', 'Numeração de série da arma', 'Nº Série da Arma (B-602)', 'b602.armas.0.numeracao_serie'],
  ['numeracao_cano', 'Numeração do cano da arma', 'Nº Cano da Arma (B-602)', 'b602.armas.0.numeracao_cano'],
  ['capacidade_carregador', 'Capacidade do carregador da arma', 'Capacidade do Carregador (B-602)', 'b602.armas.0.capacidade_carregador'],
  ['comprimento_cano', 'Comprimento do cano da arma', 'Comprimento do Cano (B-602)', 'b602.armas.0.comprimento_cano'],
  ['acabamento', 'Acabamento da arma', 'Acabamento da Arma (B-602)', 'b602.armas.0.acabamento'],
  ['funcionamento', 'Funcionamento da arma', 'Funcionamento da Arma (B-602)', 'b602.armas.0.funcionamento'],
  ['estado_conservacao', 'Estado de conservação da arma', 'Estado de Conservação (B-602)', 'b602.armas.0.estado_conservacao'],
  ['quantidade', 'Quantidade da arma', 'Quantidade da Arma (B-602)', 'b602.armas.0.quantidade'],
  ['dito_oficio', 'Dito do ofício da arma', 'Dito do Ofício da Arma (B-602)', 'b602.armas.0.dito_oficio'],
  ['numero_lacre', 'Número do lacre da arma', 'Nº do Lacre da Arma (B-602)', 'b602.armas.0.numero_lacre'],
  ['func_toggle', 'Indicador do bloco de funcionamento da arma', 'Toggle de Funcionamento da Arma (B-602)'],
  ['coleta_toggle', 'Indicador do bloco de coleta balística da arma', 'Toggle de Coleta da Arma (B-602)'],
]

export const PLACEHOLDERS_B602: readonly PlaceholderB602[] = [
  texto('envolvidos', 'Lista de nomes dos envolvidos', 'Envolvidos (B-602)', 'b602.envolvidos'),
  texto('data_ocorrencia', 'Data da ocorrência', 'Data Ocorrência (B-602)', 'b602.data_ocorrencia'),
  texto('local', 'Local completo (bairro / cidade / UF)', 'Local (B-602)', 'b602.local'),
  texto('local_bairro', 'Bairro do local da ocorrência', 'Bairro (B-602)', 'b602.local.bairro'),
  texto('local_cidade', 'Cidade do local da ocorrência', 'Cidade (B-602)', 'b602.local.cidade'),
  texto('local_uf', 'UF do local da ocorrência', 'UF (B-602)', 'b602.local.uf'),
  texto('numero_bo', 'Número do Boletim de Ocorrência', 'Nº BO (B-602)', 'b602.numero_bo'),
  texto('numero_ip', 'Número do Inquérito Policial', 'Nº IP (B-602)', 'b602.numero_ip'),
  texto('solicitante_nome', 'Unidade policial', 'Unidade Policial (B-602)'),
  texto('total_material_enc', 'Total de itens do Material Encaminhado', 'Total Material Enc (B-602)', 'b602.total_material_enc'),
  texto('total_cartuchos', 'Total de cartuchos', 'Total Cartuchos (B-602)', 'b602.total_cartuchos'),
  texto('total_cartuchos_extenso', 'Total de cartuchos por extenso', 'Total de cartuchos por extenso (B-602)'),
  texto('cartuchos_descricao', 'Descrição dos cartuchos', 'Descrição dos cartuchos (B-602)'),
  texto('total_estojos', 'Total de estojos', 'Total Estojos (B-602)', 'b602.total_estojos'),
  texto('total_estojos_extenso', 'Total de estojos por extenso', 'Total de estojos por extenso (B-602)'),
  texto('estojos_descricao', 'Descrição dos estojos', 'Descrição dos estojos (B-602)'),
  texto('estojos_conclusao', 'Conclusão dos estojos', 'Conclusão dos estojos (B-602)'),
  texto('total_armas', 'Total de armas', 'Total Armas (B-602)', 'b602.total_armas'),
  { chave: 'b602_resumo_lacres_saida', descricao: 'Resumo dos lacres de saída', rotulo: 'Resumo dos lacres de saída (B-602)', formato: 'html-inline' },
  tabela('tabela_dados_investigacao', 'Tabela dos dados de investigação', 'Tabela de Dados da Investigação (B-602)'),
  tabela('tabela_material_enc', 'Tabela de material encaminhado', 'Tabela de Material Encaminhado (B-602)'),
  tabela('tabela_cartuchos', 'Tabela de cartuchos', 'Tabela de Cartuchos (B-602)'),
  tabela('tabela_estojos', 'Tabela de estojos', 'Tabela de Estojos (B-602)'),
  tabela('tabela_armas', 'Tabela das armas periciadas', 'Tabela Armas (B-602)', 'b602.tabela_armas'),
  ...CAMPOS_ARMA.map(([campo, descricao, rotulo, caminho]) => texto(`arma_N_${campo}`, descricao, rotulo, caminho)),
]
