export const CATEGORIAS_PLACEHOLDERS_COMUNS = [
  { id: 'cat-rep', chave: 'REP', label: 'REP/Laudo', descricao: 'Dados da Requisição de Exame Pericial e do Laudo', cor: 'blue', icone: 'FileText', is_sistema: 1, ordem: 1 },
  { id: 'cat-perito', chave: 'Perito', label: 'Perito', descricao: 'Informações do perito responsável', cor: 'violet', icone: 'UserCheck', is_sistema: 1, ordem: 2 },
  { id: 'cat-solicitante', chave: 'Solicitante', label: 'Solicitante', descricao: 'Dados do órgão solicitante', cor: 'orange', icone: 'Building2', is_sistema: 1, ordem: 4 },
  { id: 'cat-local', chave: 'Local', label: 'Local', descricao: 'Dados do local do fato', cor: 'teal', icone: 'MapPin', is_sistema: 1, ordem: 5 },
  { id: 'cat-datas', chave: 'Datas', label: 'Datas', descricao: 'Datas e informações temporais', cor: 'amber', icone: 'Calendar', is_sistema: 1, ordem: 6 },
];

export const PLACEHOLDERS_COMUNS = [
  { chave: 'numero_rep', valor: '', descricao: 'Nº da REP', categoria_id: 'cat-rep' },
  { chave: 'data_recebimento_rep', valor: '', descricao: 'Data de recebimento da REP', categoria_id: 'cat-rep' },
  { chave: 'prazo_rep', valor: '', descricao: 'Prazo da REP', categoria_id: 'cat-rep' },
  { chave: 'tipo_solicitacao_rep', valor: '', descricao: 'Tipo de solicitação (Ofício, BOU, BO PM, etc.)', categoria_id: 'cat-rep' },
  { chave: 'numero_solicitacao_rep', valor: '', descricao: 'Nº da Solicitação (Ofício/Requisição)', categoria_id: 'cat-rep' },
  { chave: 'data_solicitacao_rep', valor: '', descricao: 'Data do documento de solicitação', categoria_id: 'cat-rep' },
  { chave: 'autoridade_solicitante_rep', valor: '', descricao: 'Autoridade solicitante', categoria_id: 'cat-solicitante' },
  { chave: 'local_fato', valor: '', descricao: 'Local do fato (exames de local)', categoria_id: 'cat-local' },
  { chave: 'latitude', valor: '', descricao: 'Latitude do local (exames de local)', categoria_id: 'cat-local' },
  { chave: 'longitude', valor: '', descricao: 'Longitude do local (exames de local)', categoria_id: 'cat-local' },
  { chave: 'data_acionamento_local', valor: '', descricao: 'Data/Hora do acionamento (exames de local)', categoria_id: 'cat-local' },
  { chave: 'data_chegada_local', valor: '', descricao: 'Data/Hora de chegada ao local (exames de local)', categoria_id: 'cat-local' },
  { chave: 'data_saida_local', valor: '', descricao: 'Data/Hora de saída do local (exames de local)', categoria_id: 'cat-local' },
  { chave: 'observacoes_rep', valor: '', descricao: 'Quesito aberto da REP', categoria_id: 'cat-rep' },
  { chave: 'solicitante_nome', valor: '', descricao: 'Nome do órgão solicitante', categoria_id: 'cat-solicitante' },
  { chave: 'tipo_exame_nome', valor: '', descricao: 'Nome do tipo de exame', categoria_id: 'cat-rep' },
  { chave: 'tipo_exame_codigo', valor: '', descricao: 'Código do exame no GDL', categoria_id: 'cat-rep' },
  { chave: 'perito_nome', valor: '', descricao: 'Nome completo do perito', categoria_id: 'cat-perito' },
  { chave: 'perito_cargo', valor: '', descricao: 'Cargo do perito', categoria_id: 'cat-perito' },
  { chave: 'perito_especialidade', valor: '', descricao: 'Especialidade do perito', categoria_id: 'cat-perito' },
  { chave: 'perito_artigo', valor: '', descricao: 'Artigo do perito (o/a)', categoria_id: 'cat-perito' },
  { chave: 'perito_titulo', valor: '', descricao: 'Título do perito (Perito/Perita)', categoria_id: 'cat-perito' },
  { chave: 'perito_designado', valor: '', descricao: 'Forma designado/designada', categoria_id: 'cat-perito' },
  { chave: 'perito_pelo', valor: '', descricao: 'Contração pelo/pela', categoria_id: 'cat-perito' },
  { chave: 'perito_qual', valor: '', descricao: 'Pronome o qual/a qual', categoria_id: 'cat-perito' },
  { chave: 'perito_lotacao', valor: '', descricao: 'Lotação/unidade do perito', categoria_id: 'cat-perito' },
  { chave: 'perito_matricula', valor: '', descricao: 'Matrícula funcional do perito', categoria_id: 'cat-perito' },
  { chave: 'data_atual', valor: '', descricao: 'Data atual do sistema', categoria_id: 'cat-datas' },
  { chave: 'data_extenso_recebimento_rep', valor: '', descricao: 'Data de recebimento da REP por extenso (ex: 23 dias do mês de maio de 2026)', categoria_id: 'cat-datas' },
];

export const CATEGORIAS_PLACEHOLDERS_EXAME = [
  { id: 'cat-exam-B-601', codigo: 'B-601', label: 'B-601 - Constatação de Vestígios Balísticos', cor: 'red', icone: 'Crosshair', is_sistema: 1, ordem: 12 },
  { id: 'cat-exam-I-801', codigo: 'I-801', label: 'I-801 - Numerações Identificadoras', cor: 'amber', icone: 'Car', is_sistema: 1, ordem: 10 },
  { id: 'cat-exam-B-602', codigo: 'B-602', label: 'B-602 - Eficiência e Prestabilidade', cor: 'red', icone: 'Crosshair', is_sistema: 1, ordem: 11 },
]

/** Categorias gravadas no banco como âncoras de chave estrangeira, com IDs fixos. */
export const CATEGORIAS_ANCORA = [
  ...CATEGORIAS_PLACEHOLDERS_COMUNS,
  { id: 'cat-lacres', chave: 'Lacres', label: 'Lacres', descricao: 'Lacres de entrada e saída', cor: 'emerald', icone: 'ShieldCheck', is_sistema: 1, ordem: 3 },
  { id: 'cat-personalizados', chave: 'Personalizados', label: 'Personalizados', descricao: 'Placeholders personalizados pelo usuário', cor: 'pink', icone: 'Edit', is_sistema: 0, ordem: 7 },
  { id: 'cat-sem-categoria', chave: 'sem_categoria', label: 'Sem Categoria', descricao: 'Placeholders sem categoria definida', cor: 'slate', icone: 'Puzzle', is_sistema: 1, ordem: 999 },
  ...CATEGORIAS_PLACEHOLDERS_EXAME.map(({ codigo, ...categoria }) => ({
    ...categoria, chave: codigo, descricao: `Placeholders do exame ${codigo}`,
  })),
];
