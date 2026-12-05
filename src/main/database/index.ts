import { garantirLaudoUnicoPorRep, migrarEstruturaIncorporadaLaudo } from './laudo-estrutura.migration.js';
import { capturarApresentacaoLaudo } from '../services/apresentacao-laudo.service.js';
import { CHAVE_MARGENS_PDF, MARGENS_PADRAO_PDF } from '../../shared/configuracoes/margens-pdf.js';
import { CABECALHO_LAUDO_PADRAO, FECHAMENTO_LAUDO_PADRAO, CHAVE_CABECALHO_DOCUMENTO, CHAVE_FECHAMENTO_LAUDO } from '../../shared/configuracoes/apresentacao-laudo.js';
import { getLogger } from '../utils/logger.js';
import { normalizarNomeTipoExame } from '../utils/nome-tipo-exame.js';
import path from 'path';
import { app } from 'electron';
import fs from 'fs';
import { createHash, randomUUID } from 'crypto';
import {
  executeQuery,
  executeNonQuery,
  criarBackupConsistente,
  withTransaction,
} from './sqlite.js';
import { atualizarMarcadoresTemplateB602 } from './template-b602.migration.js';
import { sincronizarTemplatesIntegrados } from '../templates/integrados/sincronizar-templates-integrados.js';
import { NATUREZAS_EXAME_GDL } from '../../shared/catalogos/naturezas-exame-gdl.catalogo.js';
import { codigoExameParaFormulario, normalizarCodigoExame } from '../../shared/gdl/natureza-exame.js';
import {
  CABECALHO_PRIMEIRA_PAGINA_PADRAO,
  CABECALHO_TODAS_PAGINAS_PADRAO,
} from '../../shared/configuracoes/cabecalhos-padrao.js';

const log = getLogger('database');

// Diretório do banco de dados
const DB_DIR = app.getPath('userData');
const DB_PATH = path.join(DB_DIR, 'laudopericial.db');

// Versão atual do schema
export const CURRENT_SCHEMA_VERSION = 52;

interface ResultadoIntegridadeSchema {
  tabelasVerificadas: string[];
  reparosAplicados: string[];
}

interface IndiceSQLite {
  name: string;
  unique: number;
}

const TABELAS_OBRIGATORIAS = [
  'schema_version', 'users', 'solicitantes', 'tipos_exame', 'reps', 'laudos',
  'imagens_laudo', 'categorias_placeholders', 'placeholders', 'logs_auditoria',
  'templates', 'secoes_template', 'configuracoes', 'wizards', 'etapas_wizard',
  'opcoes_etapa', 'pecas', 'regras_wizard', 'respostas_wizard', 'categorias_pecas',
] as const;

const COLUNAS_REPARAVEIS = [
  ['logs_auditoria', 'tipo_acao', "TEXT NOT NULL DEFAULT 'outro'"],
  ['logs_auditoria', 'modulo', "TEXT NOT NULL DEFAULT 'sistema'"],
  ['logs_auditoria', 'nivel', "TEXT NOT NULL DEFAULT 'info'"],
  ['logs_auditoria', 'mensagem', 'TEXT'],
  ['logs_auditoria', 'dados_anteriores', 'TEXT'],
  ['logs_auditoria', 'dados_novos', 'TEXT'],
  ['laudos', 'tipo_criacao', "TEXT NOT NULL DEFAULT 'template'"],
  ['laudos', 'wizard_id', 'TEXT'],
  ['laudos', 'respostas_wizard', 'TEXT'],
  ['laudos', 'apresentacao_json', 'TEXT'],
  ['laudos', 'estrutura_incorporada_json', 'TEXT'],
] as const;

const COLUNAS_ESSENCIAIS = [
  ['laudos', 'id'],
  ['laudos', 'rep_id'],
  ['laudos', 'perito_id'],
  ['laudos', 'template_id'],
  ['laudos', 'conteudo'],
  ['logs_auditoria', 'id'],
  ['logs_auditoria', 'acao'],
  ['logs_auditoria', 'entidade'],
] as const;

const criarTabelaConfiguracoes = async (): Promise<void> => {
  await executeNonQuery(`
    CREATE TABLE IF NOT EXISTS configuracoes (
      chave TEXT PRIMARY KEY,
      valor TEXT,
      tipo TEXT NOT NULL DEFAULT 'texto',
      descricao TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
};

const criarEstruturasComplementares = async (): Promise<void> => {
  await executeNonQuery(`CREATE TABLE IF NOT EXISTS categorias_pecas (
    id TEXT PRIMARY KEY, chave TEXT NOT NULL UNIQUE, label TEXT NOT NULL UNIQUE, descricao TEXT,
    cor TEXT, icone TEXT, parent_id TEXT, is_sistema INTEGER NOT NULL DEFAULT 0,
    ordem INTEGER NOT NULL DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (parent_id) REFERENCES categorias_pecas(id) ON DELETE SET NULL
  )`);
  await executeNonQuery(`CREATE TABLE IF NOT EXISTS wizards (
    id TEXT PRIMARY KEY, tipo_exame_id TEXT NOT NULL, template_id TEXT NOT NULL, nome TEXT NOT NULL,
    descricao TEXT, ativo INTEGER NOT NULL DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (tipo_exame_id) REFERENCES tipos_exame(id), FOREIGN KEY (template_id) REFERENCES templates(id)
  )`);
  await executeNonQuery(`CREATE TABLE IF NOT EXISTS etapas_wizard (
    id TEXT PRIMARY KEY, wizard_id TEXT NOT NULL, etapa_pai_id TEXT, pergunta TEXT NOT NULL,
    descricao_ajuda TEXT, tipo_input TEXT NOT NULL DEFAULT 'select', nivel INTEGER NOT NULL DEFAULT 0,
    ordem INTEGER NOT NULL DEFAULT 0, obrigatorio INTEGER NOT NULL DEFAULT 1,
    multipla_escolha INTEGER NOT NULL DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (wizard_id) REFERENCES wizards(id) ON DELETE CASCADE,
    FOREIGN KEY (etapa_pai_id) REFERENCES etapas_wizard(id) ON DELETE SET NULL
  )`);
  await executeNonQuery(`CREATE TABLE IF NOT EXISTS opcoes_etapa (
    id TEXT PRIMARY KEY, etapa_id TEXT NOT NULL, label TEXT NOT NULL, valor TEXT NOT NULL,
    etapa_filha_id TEXT, ordem INTEGER NOT NULL DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (etapa_id) REFERENCES etapas_wizard(id) ON DELETE CASCADE,
    FOREIGN KEY (etapa_filha_id) REFERENCES etapas_wizard(id) ON DELETE SET NULL
  )`);
  await executeNonQuery(`CREATE TABLE IF NOT EXISTS pecas (
    id TEXT PRIMARY KEY, nome TEXT NOT NULL, descricao TEXT, conteudo TEXT NOT NULL, categoria_id TEXT,
    tags TEXT, ativo INTEGER NOT NULL DEFAULT 1, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (categoria_id) REFERENCES categorias_pecas(id) ON DELETE SET NULL
  )`);
  await executeNonQuery(`CREATE TABLE IF NOT EXISTS regras_wizard (
    id TEXT PRIMARY KEY, wizard_id TEXT NOT NULL, peca_id TEXT NOT NULL, secao_template_id TEXT,
    condicoes TEXT NOT NULL DEFAULT '{}', ordem INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (wizard_id) REFERENCES wizards(id) ON DELETE CASCADE,
    FOREIGN KEY (peca_id) REFERENCES pecas(id) ON DELETE CASCADE,
    FOREIGN KEY (secao_template_id) REFERENCES secoes_template(id) ON DELETE SET NULL
  )`);
  await executeNonQuery(`CREATE TABLE IF NOT EXISTS respostas_wizard (
    id TEXT PRIMARY KEY, laudo_id TEXT NOT NULL, etapa_id TEXT NOT NULL, opcao_id TEXT,
    valor_texto TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (laudo_id) REFERENCES laudos(id) ON DELETE CASCADE,
    FOREIGN KEY (etapa_id) REFERENCES etapas_wizard(id),
    FOREIGN KEY (opcao_id) REFERENCES opcoes_etapa(id) ON DELETE SET NULL
  )`);
};

const normalizarErroSchema = (error: unknown): Error => {
  if (!(error instanceof Error)) return new Error('SCHEMA_INCOMPATIVEL: falha desconhecida ao validar a estrutura do banco.');
  if (/SQLITE_ERROR: no such (table|column):/i.test(error.message)) {
    return new Error('SCHEMA_INCOMPATIVEL: o banco não possui a estrutura necessária para uma atualização segura.');
  }
  return error;
};

/**
 * Configura e inicializa o banco de dados SQLite
 */
export const setupDatabase = async (): Promise<void> => {
  try {
    // Garantir que o diretório existe
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
      log.debug(`Diretório de dados criado: ${DB_DIR}`);
    }

    // Garantir que o diretório de imagens existe
    const imagensDir = path.join(DB_DIR, 'imagens');
    if (!fs.existsSync(imagensDir)) {
      fs.mkdirSync(imagensDir, { recursive: true });
      log.debug(`Diretório de imagens criado: ${imagensDir}`);
    }

    // Verificar se o arquivo de banco de dados existe
    const dbExists = fs.existsSync(DB_PATH);

    if (!dbExists) {
      log.debug(`Banco de dados não encontrado. Criando novo: ${DB_PATH}`);
      await createDatabaseSchema();
      await aplicarMigracoesERegistrarVersao(0);
    } else {
      log.debug(`Banco de dados encontrado: ${DB_PATH}`);
      if (await precisaSnapshotAntesDaMigracao()) await criarSnapshotAntesDaMigracao();
      await checkAndApplyMigrations();
    }

    const reparosAplicados = await reconciliarSchemaFisico();
    if (reparosAplicados.length > 0) {
      log.warn('Estruturas ausentes do banco foram reparadas automaticamente', {
        tabelasVerificadas: TABELAS_OBRIGATORIAS,
        reparosAplicados,
      });
    }

    await withTransaction(async () => {
      const tiposExistentes = await executeQuery<{ id: string; codigo: string; nome: string }>('SELECT id, codigo, nome FROM tipos_exame');
      const codigosExistentes = new Set(tiposExistentes.map(tipo => normalizarCodigoExame(tipo.codigo)));

      for (const tipo of tiposExistentes) {
        const nomePadronizado = normalizarNomeTipoExame(tipo.nome) || tipo.codigo;
        if (tipo.nome === nomePadronizado) continue;
        await executeNonQuery(
          'UPDATE tipos_exame SET nome = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [nomePadronizado, tipo.id],
        );
      }

      for (const natureza of NATUREZAS_EXAME_GDL) {
        const codigoNormalizado = normalizarCodigoExame(natureza.codigo);
        if (codigosExistentes.has(codigoNormalizado)) continue;

        await executeNonQuery(
          `INSERT INTO tipos_exame (id, codigo, nome, ativo, created_at, updated_at)
           VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
           ON CONFLICT(codigo) DO NOTHING`,
          [randomUUID(), codigoExameParaFormulario(natureza.codigo), normalizarNomeTipoExame(natureza.descricao)],
        );
        codigosExistentes.add(codigoNormalizado);
      }
    });

    const resultadosTemplates = await sincronizarTemplatesIntegrados({ sobrescreverIntegrados: !app.isPackaged });
    const falhasTemplates = resultadosTemplates.filter(resultado => resultado.status === 'falha');
    if (falhasTemplates.length > 0) {
      log.warn('Alguns templates integrados permaneceram indisponíveis', { falhasTemplates });
    }

    // Testar conexão
    await testDatabaseConnection();

    log.debug('Banco de dados inicializado com sucesso');
  } catch (error) {
    log.error('Erro ao inicializar banco de dados', error);
    throw normalizarErroSchema(error);
  }
};

/**
 * Cria o schema inicial do banco de dados
 */
const createDatabaseSchema = async (): Promise<void> => {
  log.debug('Criando schema inicial do banco de dados...');

  try {
    // Criar tabela de schema version
    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS schema_version (
        id INTEGER PRIMARY KEY,
        version INTEGER NOT NULL,
        applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Tabela de usuários (peritos)
    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        nome TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        matricula TEXT,
        telefone TEXT,
        cargo TEXT,
        lotacao TEXT,
        forma_tratamento TEXT NOT NULL DEFAULT 'masculino' CHECK (forma_tratamento IN ('masculino', 'feminino')),
        username TEXT NOT NULL UNIQUE,
        senha_hash TEXT NOT NULL,
        ativo BOOLEAN DEFAULT 1,
        data_criacao DATETIME DEFAULT CURRENT_TIMESTAMP,
        data_atualizacao DATETIME DEFAULT CURRENT_TIMESTAMP,
        foto_url TEXT
      )
    `);

    // Tabela de solicitantes (órgãos/varas/delegacias)
    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS solicitantes (
        id TEXT PRIMARY KEY,
        nome TEXT NOT NULL,
        tipo TEXT NOT NULL,
        endereco TEXT,
        telefone TEXT,
        email TEXT,
        ativo BOOLEAN DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Tabela de tipos de exame
    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS tipos_exame (
        id TEXT PRIMARY KEY,
        nome TEXT NOT NULL,
        descricao TEXT,
        template_padrao TEXT,
        codigo TEXT NOT NULL DEFAULT '' UNIQUE,
        eh_local INTEGER NOT NULL DEFAULT 0,
        ativo INTEGER NOT NULL DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Tabela de REPs (Requisições de Exame Pericial)
    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS reps (
        id TEXT PRIMARY KEY,
        numero TEXT NOT NULL UNIQUE,
        solicitante_id TEXT,
        tipo_exame_id TEXT,
        data_requisicao TEXT NOT NULL CHECK (length(data_requisicao) = 10 AND data_requisicao GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
        prazo TEXT CHECK (prazo IS NULL OR (length(prazo) = 10 AND prazo GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')),
        status TEXT NOT NULL DEFAULT 'Pendente' CHECK (status IN ('Pendente', 'Em Andamento', 'Concluído')),
        tipo_solicitacao TEXT,
        numero_documento TEXT,
        data_documento TEXT CHECK (data_documento IS NULL OR (length(data_documento) = 10 AND data_documento GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')),
        autoridade_solicitante TEXT,
        data_acionamento TEXT CHECK (data_acionamento IS NULL OR (length(data_acionamento) = 10 AND data_acionamento GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')),
        data_chegada TEXT CHECK (data_chegada IS NULL OR (length(data_chegada) = 10 AND data_chegada GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')),
        data_saida TEXT CHECK (data_saida IS NULL OR (length(data_saida) = 10 AND data_saida GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')),
        local_fato TEXT,
        latitude REAL,
        longitude REAL,
        lacre_entrada TEXT,
        lacre_saida TEXT,
        usuario_id TEXT,
        numero_bo TEXT,
        numero_ip TEXT,
        observacoes TEXT,
        campos_especificos TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (solicitante_id) REFERENCES solicitantes(id),
        FOREIGN KEY (tipo_exame_id) REFERENCES tipos_exame(id),
        FOREIGN KEY (usuario_id) REFERENCES users(id)
      )
    `);

    // Tabela de laudos
    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS laudos (
        id TEXT PRIMARY KEY,
        rep_id TEXT NOT NULL,
        perito_id TEXT NOT NULL,
        template_id TEXT NOT NULL,
        conteudo TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Em andamento' CHECK (status IN ('Em andamento', 'Concluído', 'Entregue')),
        data_inicio DATETIME DEFAULT CURRENT_TIMESTAMP,
        data_conclusao DATETIME,
        data_entrega DATETIME,
        versao INTEGER DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        tipo_criacao TEXT NOT NULL DEFAULT 'template',
        wizard_id TEXT,
        respostas_wizard TEXT,
        apresentacao_json TEXT,
        FOREIGN KEY (rep_id) REFERENCES reps(id),
        FOREIGN KEY (perito_id) REFERENCES users(id),
        FOREIGN KEY (template_id) REFERENCES templates(id),
        FOREIGN KEY (wizard_id) REFERENCES wizards(id)
      )
    `);

    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS imagens_laudo (
        id TEXT PRIMARY KEY,
        laudo_id TEXT NOT NULL,
        nome_arquivo TEXT NOT NULL,
        caminho_relativo TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        tamanho INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        legenda TEXT NOT NULL DEFAULT '',
        origem TEXT NOT NULL DEFAULT 'local',
        sequencia INTEGER NOT NULL DEFAULT 0,
        disponivel_painel INTEGER NOT NULL DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (laudo_id) REFERENCES laudos(id) ON DELETE CASCADE
      )
    `);
    await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_imagens_laudo_laudo ON imagens_laudo(laudo_id, sequencia)');
    await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_imagens_laudo_caminho ON imagens_laudo(caminho_relativo)');

    // Tabela de categorias de placeholders
    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS categorias_placeholders (
        id TEXT PRIMARY KEY,
        chave TEXT NOT NULL UNIQUE,
        label TEXT NOT NULL UNIQUE,
        descricao TEXT,
        cor TEXT,
        icone TEXT,
        parent_id TEXT,
        is_sistema INTEGER NOT NULL DEFAULT 0,
        ordem INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (parent_id) REFERENCES categorias_placeholders(id) ON DELETE SET NULL
      )
    `);

    await executeNonQuery(
      'CREATE INDEX IF NOT EXISTS idx_categorias_placeholders_parent ON categorias_placeholders(parent_id)'
    );

    // Seed categorias de sistema
    await executeNonQuery(`
      INSERT OR IGNORE INTO categorias_placeholders (id, chave, label, descricao, cor, icone, is_sistema, ordem)
      VALUES
        ('cat-rep', 'REP', 'REP/Laudo', 'Dados da Requisição de Exame Pericial e do Laudo', 'blue', 'FileText', 1, 1),
        ('cat-perito', 'Perito', 'Perito', 'Informações do perito responsável', 'violet', 'UserCheck', 1, 2),
        ('cat-lacres', 'Lacres', 'Lacres', 'Lacres de entrada e saída', 'emerald', 'ShieldCheck', 1, 3),
        ('cat-solicitante', 'Solicitante', 'Solicitante', 'Dados do órgão solicitante', 'orange', 'Building2', 1, 4),
        ('cat-local', 'Local', 'Local', 'Dados do local do fato', 'teal', 'MapPin', 1, 5),
        ('cat-datas', 'Datas', 'Datas', 'Datas e informações temporais', 'amber', 'Calendar', 1, 6),
        ('cat-personalizados', 'Personalizados', 'Personalizados', 'Placeholders personalizados pelo usuário', 'pink', 'Edit', 0, 7),
        ('cat-sem-categoria', 'sem_categoria', 'Sem Categoria', 'Placeholders sem categoria definida', 'slate', 'Puzzle', 1, 999)
    `);

    // Tabela de placeholders
    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS placeholders (
        id TEXT PRIMARY KEY,
        chave TEXT NOT NULL UNIQUE,
        valor TEXT NOT NULL,
        descricao TEXT,
        categoria_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (categoria_id) REFERENCES categorias_placeholders(id) ON DELETE SET NULL
      )
    `);

    // Tabela de logs de auditoria
    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS logs_auditoria (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        usuario_id TEXT,
        acao TEXT NOT NULL,
        entidade TEXT NOT NULL,
        entidade_id TEXT,
        detalhes TEXT,
        ip_address TEXT,
        user_agent TEXT,
        tipo_acao TEXT NOT NULL DEFAULT 'outro',
        modulo TEXT NOT NULL DEFAULT 'sistema',
        nivel TEXT NOT NULL DEFAULT 'info',
        mensagem TEXT,
        dados_anteriores TEXT,
        dados_novos TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await criarTabelaConfiguracoes();

    // Tabela de templates de laudo
    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS templates (
        id TEXT PRIMARY KEY,
        tipo_exame_id TEXT,
        nome TEXT NOT NULL,
        descricao TEXT,
        origem TEXT NOT NULL DEFAULT 'usuario',
        chave_integrada TEXT,
        versao_integrada INTEGER,
        checksum_integrado TEXT,
        disponivel_novos_laudos INTEGER NOT NULL DEFAULT 1,
        derivado_de_chave TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (tipo_exame_id) REFERENCES tipos_exame(id)
      )
    `);

    // Seed: Template sistema "Não definido"
    await executeNonQuery(`
      INSERT OR IGNORE INTO templates (id, nome, descricao, tipo_exame_id, created_at, updated_at)
      VALUES ('tpl-nao-definido', 'Não definido', 'Template padrão do sistema. Nenhum laudo é gerado automaticamente.', NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    `);

    // Tabela de seções do template
    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS secoes_template (
        id TEXT PRIMARY KEY,
        template_id TEXT NOT NULL,
        nome TEXT NOT NULL,
        ordem INTEGER NOT NULL DEFAULT 0,
        parent_id TEXT,
        conteudo TEXT,
        condicao TEXT,
        repetir_para TEXT,
        repetir_titulo TEXT,
        ocultar_titulo INTEGER NOT NULL DEFAULT 0 CHECK (ocultar_titulo IN (0, 1)),
        contar_na_numeracao INTEGER NOT NULL DEFAULT 1 CHECK (contar_na_numeracao IN (0, 1)),
        chave_integrada TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE,
        FOREIGN KEY (parent_id) REFERENCES secoes_template(id) ON DELETE SET NULL
      )
    `);
    await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_secoes_template_parent ON secoes_template(parent_id)');
    await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_secoes_template_template ON secoes_template(template_id)');
    await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_templates_tipo_disponivel ON templates(tipo_exame_id, disponivel_novos_laudos)');
    await executeNonQuery('CREATE UNIQUE INDEX IF NOT EXISTS idx_templates_integrados_chave_versao ON templates(chave_integrada, versao_integrada) WHERE chave_integrada IS NOT NULL');
    await executeNonQuery('CREATE UNIQUE INDEX IF NOT EXISTS idx_secoes_integradas_template_chave ON secoes_template(template_id, chave_integrada) WHERE chave_integrada IS NOT NULL');

    // Criar índices
    await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_reps_status ON reps(status)');
    await executeNonQuery(
      'CREATE INDEX IF NOT EXISTS idx_reps_solicitante ON reps(solicitante_id)'
    );
    await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_laudos_status ON laudos(status)');
    await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_laudos_rep ON laudos(rep_id)');
    await executeNonQuery(
      'CREATE INDEX IF NOT EXISTS idx_logs_auditoria_usuario ON logs_auditoria(usuario_id)'
    );
    await executeNonQuery(
      'CREATE INDEX IF NOT EXISTS idx_logs_auditoria_created ON logs_auditoria(created_at)'
    );

    log.debug('Schema inicial criado com sucesso');
  } catch (error) {
    log.error('Erro ao criar schema inicial', error);
    throw error;
  }
};

/**
 * Define a versão do schema
 */
const setSchemaVersion = async (version: number): Promise<void> => {
  await executeNonQuery('INSERT INTO schema_version (version) VALUES (?)', [version]);
  log.debug(`Schema version definida para ${version}`);
};

const aplicarMigracoesERegistrarVersao = async (fromVersion: number): Promise<void> => {
  await applyMigrations(fromVersion);
  await setSchemaVersion(CURRENT_SCHEMA_VERSION);
};

/**
 * Obtém a versão atual do schema
 */
export const getSchemaVersion = async (): Promise<number> => {
  try {
    const result = await executeQuery<{ max_version: number }>(
      'SELECT MAX(version) as max_version FROM schema_version'
    );
    return result[0]?.max_version || 0;
  } catch {
    // Se a tabela não existir, assumir versão 0
    return 0;
  }
};

const INDICES_OBRIGATORIOS = [
  'CREATE INDEX IF NOT EXISTS idx_reps_status ON reps(status)',
  'CREATE INDEX IF NOT EXISTS idx_reps_solicitante ON reps(solicitante_id)',
  'CREATE INDEX IF NOT EXISTS idx_laudos_status ON laudos(status)',
  'CREATE INDEX IF NOT EXISTS idx_laudos_rep ON laudos(rep_id)',
  'CREATE INDEX IF NOT EXISTS idx_logs_auditoria_modulo ON logs_auditoria(modulo)',
  'CREATE INDEX IF NOT EXISTS idx_logs_auditoria_tipo ON logs_auditoria(tipo_acao)',
  'CREATE INDEX IF NOT EXISTS idx_logs_auditoria_entidade ON logs_auditoria(entidade, entidade_id)',
  'CREATE INDEX IF NOT EXISTS idx_imagens_laudo_laudo ON imagens_laudo(laudo_id, sequencia)',
  'CREATE INDEX IF NOT EXISTS idx_imagens_laudo_caminho ON imagens_laudo(caminho_relativo)',
  'CREATE INDEX IF NOT EXISTS idx_categorias_placeholders_parent ON categorias_placeholders(parent_id)',
  'CREATE INDEX IF NOT EXISTS idx_secoes_template_parent ON secoes_template(parent_id)',
  'CREATE INDEX IF NOT EXISTS idx_secoes_template_template ON secoes_template(template_id)',
  'CREATE INDEX IF NOT EXISTS idx_templates_tipo_disponivel ON templates(tipo_exame_id, disponivel_novos_laudos)',
  'CREATE INDEX IF NOT EXISTS idx_respostas_wizard_laudo ON respostas_wizard(laudo_id)',
  'CREATE INDEX IF NOT EXISTS idx_regras_wizard_wizard ON regras_wizard(wizard_id)',
  'CREATE INDEX IF NOT EXISTS idx_etapas_wizard_wizard ON etapas_wizard(wizard_id)',
  'CREATE INDEX IF NOT EXISTS idx_opcoes_etapa_etapa ON opcoes_etapa(etapa_id)',
  'CREATE INDEX IF NOT EXISTS idx_wizards_tipo_exame ON wizards(tipo_exame_id)',
  'CREATE INDEX IF NOT EXISTS idx_pecas_categoria_id ON pecas(categoria_id)',
  'CREATE INDEX IF NOT EXISTS idx_categorias_pecas_parent ON categorias_pecas(parent_id)',
  'CREATE INDEX IF NOT EXISTS idx_reps_tipo_exame ON reps(tipo_exame_id)',
  'CREATE INDEX IF NOT EXISTS idx_reps_usuario ON reps(usuario_id)',
  'CREATE INDEX IF NOT EXISTS idx_reps_status_prazo ON reps(status, prazo)',
  'CREATE INDEX IF NOT EXISTS idx_laudos_perito ON laudos(perito_id)',
  'CREATE INDEX IF NOT EXISTS idx_laudos_template ON laudos(template_id)',
  'CREATE INDEX IF NOT EXISTS idx_laudos_wizard ON laudos(wizard_id)',
  'CREATE INDEX IF NOT EXISTS idx_laudos_created_id ON laudos(created_at DESC, id DESC)',
  'CREATE INDEX IF NOT EXISTS idx_laudos_updated_id ON laudos(updated_at DESC, id DESC)',
  'CREATE INDEX IF NOT EXISTS idx_laudos_conclusao_id ON laudos(data_conclusao DESC, id DESC)',
  'CREATE INDEX IF NOT EXISTS idx_laudos_entrega_id ON laudos(data_entrega DESC, id DESC)',
  'CREATE INDEX IF NOT EXISTS idx_placeholders_categoria ON placeholders(categoria_id)',
  'CREATE INDEX IF NOT EXISTS idx_wizards_template ON wizards(template_id)',
  'CREATE INDEX IF NOT EXISTS idx_etapas_wizard_pai ON etapas_wizard(etapa_pai_id)',
  'CREATE INDEX IF NOT EXISTS idx_opcoes_etapa_filha ON opcoes_etapa(etapa_filha_id)',
  'CREATE INDEX IF NOT EXISTS idx_regras_wizard_peca ON regras_wizard(peca_id)',
  'CREATE INDEX IF NOT EXISTS idx_regras_wizard_secao ON regras_wizard(secao_template_id)',
  'CREATE INDEX IF NOT EXISTS idx_respostas_wizard_etapa ON respostas_wizard(etapa_id)',
  'CREATE INDEX IF NOT EXISTS idx_respostas_wizard_opcao ON respostas_wizard(opcao_id)',
  'CREATE INDEX IF NOT EXISTS idx_logs_auditoria_created_id ON logs_auditoria(created_at DESC, id DESC)',
  'CREATE INDEX IF NOT EXISTS idx_logs_auditoria_timeline ON logs_auditoria(entidade_id, modulo, tipo_acao, created_at, id)',
] as const;

const listarTabelas = async (): Promise<Set<string>> => {
  const tabelas = await executeQuery<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'");
  return new Set(tabelas.map(tabela => tabela.name));
};

const garantirColuna = async (tabela: string, coluna: string, definicao: string): Promise<boolean> => {
  const colunas = await executeQuery<{ name: string }>(`PRAGMA table_info(${tabela})`);
  if (colunas.some(item => item.name === coluna)) return false;
  await executeNonQuery(`ALTER TABLE ${tabela} ADD COLUMN ${coluna} ${definicao}`);
  return true;
};

const garantirIntegridadeSchema = async (): Promise<ResultadoIntegridadeSchema> => {
  let tabelas = await listarTabelas();
  let ausentes = TABELAS_OBRIGATORIAS.filter(tabela => !tabelas.has(tabela));
  const reparosAplicados: string[] = [];

  if (ausentes.length > 0) {
    await criarTabelaConfiguracoes();
    await criarEstruturasComplementares();
    reparosAplicados.push(...ausentes);
    tabelas = await listarTabelas();
    ausentes = TABELAS_OBRIGATORIAS.filter(tabela => !tabelas.has(tabela));
  }

  if (await garantirColuna('laudos', 'status', "TEXT NOT NULL DEFAULT 'Em andamento'")) {
    reparosAplicados.push('laudos.status');
  }

  for (const [tabela, coluna, definicao] of COLUNAS_REPARAVEIS) {
    if (await garantirColuna(tabela, coluna, definicao)) reparosAplicados.push(`${tabela}.${coluna}`);
  }

  const colunasEssenciaisAusentes: string[] = [];
  for (const [tabela, coluna] of COLUNAS_ESSENCIAIS) {
    const colunas = await executeQuery<{ name: string }>(`PRAGMA table_info(${tabela})`);
    if (!colunas.some(item => item.name === coluna)) colunasEssenciaisAusentes.push(`${tabela}.${coluna}`);
  }

  if (colunasEssenciaisAusentes.length > 0) {
    throw new Error(`SCHEMA_INCOMPATIVEL: colunas essenciais ausentes: ${colunasEssenciaisAusentes.join(', ')}`);
  }

  if (ausentes.length > 0) {
    throw new Error(`SCHEMA_INCOMPATIVEL: estruturas ausentes: ${ausentes.join(', ')}`);
  }

  for (const indice of INDICES_OBRIGATORIOS) {
    await executeNonQuery(indice);
  }

  return { tabelasVerificadas: [...TABELAS_OBRIGATORIAS], reparosAplicados };
};

/**
 * Verifica e aplica migrations se necessário
 */
const checkAndApplyMigrations = async (): Promise<void> => {
  const currentVersion = await getSchemaVersion();

  if (currentVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error(`SCHEMA_FUTURO_INCOMPATIVEL: banco na versão ${currentVersion}; aplicativo suporta até ${CURRENT_SCHEMA_VERSION}.`);
  }

  if (currentVersion < CURRENT_SCHEMA_VERSION) {
    log.debug(`Aplicando migrations da versão ${currentVersion} para ${CURRENT_SCHEMA_VERSION}...`);

    await aplicarMigracoesERegistrarVersao(currentVersion);
    log.debug('Migrations aplicadas com sucesso');
  } else {
    log.debug(`Schema está atualizado (versão ${currentVersion})`);
  }
};

const possuiIndiceUnicoPorColuna = async (tabela: string, coluna: string): Promise<boolean> => {
  const indices = await executeQuery<IndiceSQLite>(`PRAGMA index_list(${tabela})`);
  for (const indice of indices) {
    if (indice.unique !== 1) continue;
    const colunas = await executeQuery<{ name: string }>(`PRAGMA index_info(${indice.name})`);
    if (colunas.length === 1 && colunas[0]?.name === coluna) return true;
  }
  return false;
};

const precisaSnapshotAntesDaMigracao = async (): Promise<boolean> => {
  const versaoAtual = await getSchemaVersion();
  if (versaoAtual < CURRENT_SCHEMA_VERSION) return true;

  const tabelas = await listarTabelas();
  if (TABELAS_OBRIGATORIAS.some(tabela => !tabelas.has(tabela))) return true;

  for (const [tabela, coluna] of COLUNAS_REPARAVEIS) {
    const colunas = await executeQuery<{ name: string }>(`PRAGMA table_info(${tabela})`);
    if (!colunas.some(item => item.name === coluna)) return true;
  }
  return !await possuiIndiceUnicoPorColuna('laudos', 'rep_id');
};

const criarSnapshotAntesDaMigracao = async (): Promise<void> => {
  const diretorioSnapshots = path.join(DB_DIR, 'backups-migracoes');
  fs.mkdirSync(diretorioSnapshots, { recursive: true });
  const identificador = new Date().toISOString().replace(/[:.]/g, '-');
  const caminhoSnapshot = path.join(diretorioSnapshots, `antes-schema-${identificador}-v${CURRENT_SCHEMA_VERSION}.db`);
  await criarBackupConsistente(caminhoSnapshot);
  if (!fs.existsSync(caminhoSnapshot) || fs.statSync(caminhoSnapshot).size === 0) {
    throw new Error('SCHEMA_INCOMPATIVEL: não foi possível criar snapshot válido antes da migration.');
  }
  log.info('Snapshot consistente criado antes da migration.', { versaoDestino: CURRENT_SCHEMA_VERSION });
};

const reconciliarSchemaFisico = async (): Promise<string[]> => {
  const verificacaoFisica = await executeQuery<{ integrity_check: string }>('PRAGMA integrity_check');
  if (verificacaoFisica.some(resultado => resultado.integrity_check !== 'ok')) {
    throw new Error('SCHEMA_INCOMPATIVEL: a integridade física do banco não pôde ser confirmada.');
  }

  let reparosAplicados: string[] = [];
  await executeNonQuery('PRAGMA foreign_keys = OFF');
  try {
    reparosAplicados = await withTransaction(async () => {
      const integridade = await garantirIntegridadeSchema();
      await garantirNormalizacaoTimestampsTecnicos();
      const unicidadeAusente = !await possuiIndiceUnicoPorColuna('laudos', 'rep_id');
      await garantirLaudoUnicoPorRep();
      if (unicidadeAusente) integridade.reparosAplicados.push('laudos.rep_id com UNIQUE');
      for (const indice of INDICES_OBRIGATORIOS) await executeNonQuery(indice);
      return integridade.reparosAplicados;
    });
  } finally {
    await executeNonQuery('PRAGMA foreign_keys = ON');
  }

  const violacoes = await executeQuery<{ table: string; rowid: number; parent: string; fkid: number }>('PRAGMA foreign_key_check');
  if (violacoes.length > 0) {
    throw new Error(`SCHEMA_INCOMPATIVEL: referências inválidas após reconciliação (${violacoes.length}).`);
  }
  return reparosAplicados;
};

/**
 * Aplica migrations específicas
 */
interface ImagemLaudoLegada {
  id?: unknown;
  laudo_id?: unknown;
  caminho?: unknown;
  caminho_relativo?: unknown;
  nome_arquivo?: unknown;
  mime_type?: unknown;
  sha256?: unknown;
  tamanho?: unknown;
  legenda?: unknown;
  origem?: unknown;
  sequencia?: unknown;
  numero_figura?: unknown;
  created_at?: unknown;
}

function detectarMimeImagemLegada(bytes: Buffer): { mimeType: string; extensao: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mimeType: 'image/jpeg', extensao: 'jpg' };
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mimeType: 'image/png', extensao: 'png' };
  if (bytes.length >= 6 && (bytes.subarray(0, 6).toString('ascii') === 'GIF87a' || bytes.subarray(0, 6).toString('ascii') === 'GIF89a')) return { mimeType: 'image/gif', extensao: 'gif' };
  if (bytes.length >= 2 && bytes.subarray(0, 2).toString('ascii') === 'BM') return { mimeType: 'image/bmp', extensao: 'bmp' };
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') return { mimeType: 'image/webp', extensao: 'webp' };
  return null;
}

async function criarTabelaImagensLaudoAtual(): Promise<void> {
  await executeNonQuery(`
    CREATE TABLE IF NOT EXISTS imagens_laudo (
      id TEXT PRIMARY KEY,
      laudo_id TEXT NOT NULL,
      nome_arquivo TEXT NOT NULL,
      caminho_relativo TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      tamanho INTEGER NOT NULL,
      sha256 TEXT NOT NULL,
      legenda TEXT NOT NULL DEFAULT '',
      origem TEXT NOT NULL DEFAULT 'local',
      sequencia INTEGER NOT NULL DEFAULT 0,
      disponivel_painel INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (laudo_id) REFERENCES laudos(id) ON DELETE CASCADE
    )
  `);
  await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_imagens_laudo_laudo ON imagens_laudo(laudo_id, sequencia)');
  await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_imagens_laudo_caminho ON imagens_laudo(caminho_relativo)');
}

async function migrarTabelaImagensLaudoLegada(): Promise<void> {
  const colunas = await executeQuery<{ name: string }>('PRAGMA table_info(imagens_laudo)');
  const nomes = new Set(colunas.map(coluna => coluna.name));
  const colunasAtuais = ['id', 'laudo_id', 'nome_arquivo', 'caminho_relativo', 'mime_type', 'tamanho', 'sha256', 'legenda', 'origem', 'sequencia', 'disponivel_painel', 'created_at'];
  if (colunasAtuais.every(coluna => nomes.has(coluna))) {
    await criarTabelaImagensLaudoAtual();
    return;
  }

  if (colunas.length === 0) {
    await criarTabelaImagensLaudoAtual();
    return;
  }

  await executeNonQuery('ALTER TABLE imagens_laudo RENAME TO imagens_laudo_legado_v30');
  await criarTabelaImagensLaudoAtual();
  const imagensLegadas = await executeQuery<ImagemLaudoLegada>('SELECT * FROM imagens_laudo_legado_v30');
  let migradas = 0;
  let ignoradas = 0;

  for (const imagem of imagensLegadas) {
    if (typeof imagem.id !== 'string' || typeof imagem.laudo_id !== 'string') {
      ignoradas += 1;
      continue;
    }
    const caminhoSalvo = typeof imagem.caminho_relativo === 'string'
      ? path.resolve(DB_DIR, imagem.caminho_relativo)
      : typeof imagem.caminho === 'string' ? imagem.caminho : '';
    if (!caminhoSalvo || !fs.existsSync(caminhoSalvo)) {
      log.warn('Imagem legada ignorada porque o arquivo não existe', { imagemId: imagem.id, caminho: caminhoSalvo });
      ignoradas += 1;
      continue;
    }

    const bytes = fs.readFileSync(caminhoSalvo);
    const detectada = detectarMimeImagemLegada(bytes);
    if (!detectada) {
      log.warn('Imagem legada ignorada porque o formato não é compatível', { imagemId: imagem.id, caminho: caminhoSalvo });
      ignoradas += 1;
      continue;
    }

    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const diretorioLaudo = path.join(DB_DIR, 'imagens', 'laudos', imagem.laudo_id);
    const destino = path.join(diretorioLaudo, `${sha256}.${detectada.extensao}`);
    fs.mkdirSync(diretorioLaudo, { recursive: true });
    if (!fs.existsSync(destino)) fs.copyFileSync(caminhoSalvo, destino);
    const sequencia = typeof imagem.sequencia === 'number'
      ? imagem.sequencia
      : typeof imagem.numero_figura === 'number' ? imagem.numero_figura : migradas + 1;
    const origem = imagem.origem === 'gdl' ? 'gdl' : 'local';
    const legenda = typeof imagem.legenda === 'string' ? imagem.legenda : '';
    const nomeArquivo = typeof imagem.nome_arquivo === 'string' && imagem.nome_arquivo.trim()
      ? path.basename(imagem.nome_arquivo) : path.basename(caminhoSalvo);
    const caminhoRelativo = path.relative(DB_DIR, destino).replace(/\\/g, '/');
    await executeNonQuery(
      `INSERT INTO imagens_laudo
        (id, laudo_id, nome_arquivo, caminho_relativo, mime_type, tamanho, sha256, legenda, origem, sequencia, disponivel_painel, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, COALESCE(?, CURRENT_TIMESTAMP))`,
      [imagem.id, imagem.laudo_id, nomeArquivo, caminhoRelativo, detectada.mimeType, bytes.length, sha256, legenda, origem, sequencia, imagem.created_at],
    );
    migradas += 1;
  }

  await executeNonQuery('DROP TABLE imagens_laudo_legado_v30');
  log.info('Migration v30: tabela de imagens legada convertida', { migradas, ignoradas });
}

const CAMPOS_DATA_CIVIL_REP = [
  'data_requisicao', 'prazo', 'data_documento', 'data_acionamento', 'data_chegada', 'data_saida',
] as const;

const DATA_CIVIL = /^\d{4}-\d{2}-\d{2}$/;

const validarDataCivilLegada = (valor: unknown, campo: string, repId: string): string | null => {
  if (valor === null || valor === undefined || valor === '') return null;
  if (typeof valor !== 'string') throw new Error(`SCHEMA_INCOMPATIVEL: REP ${repId} possui ${campo} em formato inválido.`);
  const data = valor.slice(0, 10);
  if (!DATA_CIVIL.test(data)) throw new Error(`SCHEMA_INCOMPATIVEL: REP ${repId} possui ${campo} em formato ambíguo.`);
  const [ano, mes, dia] = data.split('-').map(Number);
  const validada = new Date(Date.UTC(ano, mes - 1, dia));
  if (validada.getUTCFullYear() !== ano || validada.getUTCMonth() !== mes - 1 || validada.getUTCDate() !== dia) {
    throw new Error(`SCHEMA_INCOMPATIVEL: REP ${repId} possui ${campo} em data inválida.`);
  }
  return data;
};

async function normalizarDatasCivisReps(): Promise<void> {
  type RepDataLegada = { id: string } & Record<(typeof CAMPOS_DATA_CIVIL_REP)[number], unknown>;
  const reps = await executeQuery<RepDataLegada>(`SELECT id, ${CAMPOS_DATA_CIVIL_REP.join(', ')} FROM reps`);
  for (const rep of reps) {
    const valores = CAMPOS_DATA_CIVIL_REP.map(campo => validarDataCivilLegada(rep[campo], campo, rep.id));
    await executeNonQuery(
      `UPDATE reps SET ${CAMPOS_DATA_CIVIL_REP.map(campo => `${campo} = ?`).join(', ')} WHERE id = ?`,
      [...valores, rep.id],
    );
  }
}

async function recriarTabelaComDefinicao(tabela: 'reps' | 'laudos', sufixo: string, transformar: (sql: string) => string): Promise<void> {
  const [registro] = await executeQuery<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?", [tabela]);
  if (!registro?.sql) throw new Error(`SCHEMA_INCOMPATIVEL: tabela ${tabela} ausente.`);
  const estruturas = await executeQuery<{ sql: string }>("SELECT sql FROM sqlite_master WHERE tbl_name = ? AND type IN ('index', 'trigger') AND sql IS NOT NULL", [tabela]);
  const destino = `${tabela}_${sufixo}`;
  const definicao = transformar(registro.sql)
    .replace(new RegExp('^CREATE TABLE\\s+(?:"' + tabela + '"|\\[' + tabela + '\\]|`' + tabela + '`|' + tabela + ')', 'i'), `CREATE TABLE ${destino}`);
  if (!definicao.startsWith(`CREATE TABLE ${destino}`)) throw new Error(`SCHEMA_INCOMPATIVEL: definição de ${tabela} incompatível.`);
  await executeNonQuery(definicao);
  await executeNonQuery(`INSERT INTO ${destino} SELECT * FROM ${tabela}`);
  await executeNonQuery(`DROP TABLE ${tabela}`);
  await executeNonQuery(`ALTER TABLE ${destino} RENAME TO ${tabela}`);
  for (const estrutura of estruturas) await executeNonQuery(estrutura.sql);
}

async function aplicarConstraintsV50(): Promise<void> {
  await garantirIntegridadeSchema();
  await normalizarDatasCivisReps();
  const camposNulos = CAMPOS_DATA_CIVIL_REP.filter(campo => campo !== 'data_requisicao');
  await recriarTabelaComDefinicao('reps', 'v50', sql => {
    let definicao = sql
      .replace(/\bdata_requisicao\s+\w+\s+NOT\s+NULL/i, "data_requisicao TEXT NOT NULL CHECK (length(data_requisicao) = 10 AND data_requisicao GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')")
      .replace(/\bstatus\s+TEXT\s+NOT\s+NULL\s+DEFAULT\s+'Pendente'/i, "status TEXT NOT NULL DEFAULT 'Pendente' CHECK (status IN ('Pendente', 'Em Andamento', 'Concluído'))");
    for (const campo of camposNulos) {
      definicao = definicao.replace(new RegExp(`\\b${campo}\\s+\\w+`, 'i'), `${campo} TEXT CHECK (${campo} IS NULL OR (length(${campo}) = 10 AND ${campo} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'))`);
    }
    return definicao;
  });
  await recriarTabelaComDefinicao('laudos', 'v50', sql => sql
    .replace(/\bstatus\s+TEXT\s+NOT\s+NULL\s+DEFAULT\s+'Em andamento'/i, "status TEXT NOT NULL DEFAULT 'Em andamento' CHECK (status IN ('Em andamento', 'Concluído', 'Entregue'))"));
  for (const indice of INDICES_OBRIGATORIOS) await executeNonQuery(indice);
}

const COLUNAS_TIMESTAMP_TECNICO = new Set([
  'created_at', 'updated_at', 'data_inicio', 'data_conclusao', 'data_entrega', 'applied_at',
  'data_criacao', 'data_atualizacao',
]);

const EXPRESSAO_TIMESTAMP_UTC = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

async function garantirNormalizacaoTimestampsTecnicos(): Promise<void> {
  const tabelas = await executeQuery<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  for (const { name: tabela } of tabelas) {
    if (!/^[a-z_]+$/.test(tabela)) continue;
    const colunasTabela = await executeQuery<{ name: string }>(`PRAGMA table_info(${tabela})`);
    const colunas = colunasTabela.map(coluna => coluna.name).filter(coluna => COLUNAS_TIMESTAMP_TECNICO.has(coluna));
    if (colunas.length === 0) continue;
    const atualizarInsercao = colunas.map(coluna =>
      `${coluna} = CASE WHEN NEW.${coluna} IS NULL THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%fZ', NEW.${coluna}) END`,
    ).join(', ');
    const atualizarEdicao = colunas.map(coluna => coluna === 'updated_at' || coluna === 'data_atualizacao'
      ? `${coluna} = ${EXPRESSAO_TIMESTAMP_UTC}`
      : `${coluna} = CASE WHEN NEW.${coluna} IS NULL THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%fZ', NEW.${coluna}) END`,
    ).join(', ');
    await executeNonQuery(`
      CREATE TRIGGER IF NOT EXISTS trg_${tabela}_timestamp_insercao
      AFTER INSERT ON ${tabela}
      BEGIN UPDATE ${tabela} SET ${atualizarInsercao} WHERE rowid = NEW.rowid; END
    `);
    await executeNonQuery(`
      CREATE TRIGGER IF NOT EXISTS trg_${tabela}_timestamp_edicao
      AFTER UPDATE ON ${tabela}
      BEGIN UPDATE ${tabela} SET ${atualizarEdicao} WHERE rowid = NEW.rowid; END
    `);
  }
}

async function normalizarTimestampsTecnicosV51(): Promise<void> {
  const tabelas = await executeQuery<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  for (const { name: tabela } of tabelas) {
    if (!/^[a-z_]+$/.test(tabela)) continue;
    const colunas = await executeQuery<{ name: string }>(`PRAGMA table_info(${tabela})`);
    for (const { name: coluna } of colunas) {
      if (!COLUNAS_TIMESTAMP_TECNICO.has(coluna)) continue;
      const [invalido] = await executeQuery<{ rowid: number }>(
        `SELECT rowid FROM ${tabela} WHERE ${coluna} IS NOT NULL AND strftime('%Y-%m-%dT%H:%M:%fZ', ${coluna}) IS NULL LIMIT 1`,
      );
      if (invalido) {
        throw new Error(`SCHEMA_INCOMPATIVEL: ${tabela}.${coluna} possui timestamp não normalizável.`);
      }
      await executeNonQuery(
        `UPDATE ${tabela} SET ${coluna} = strftime('%Y-%m-%dT%H:%M:%fZ', ${coluna}) WHERE ${coluna} IS NOT NULL AND ${coluna} <> strftime('%Y-%m-%dT%H:%M:%fZ', ${coluna})`,
      );
    }
  }
}

const applyMigrations = async (fromVersion: number): Promise<void> => {
  // Implementar migrations específicas conforme necessário

  // Migration versão 2: Adicionar campo ativo na tabela solicitantes
  if (fromVersion < 2) {
    try {
      // Verificar se a coluna já existe (evitar erro em re-execuções)
      const tables = await executeQuery<{ name: string }>(`
        SELECT name FROM sqlite_master
        WHERE type='table' AND name='solicitantes'
      `);

      if (tables.length > 0) {
        const columns = await executeQuery<{ name: string }>(`
          PRAGMA table_info(solicitantes)
        `);

        const hasAtivoColumn = columns.some(col => col.name === 'ativo');

        if (!hasAtivoColumn) {
          await executeNonQuery('ALTER TABLE solicitantes ADD COLUMN ativo BOOLEAN DEFAULT 1');
          log.debug('Campo ativo adicionado na tabela solicitantes');
        }
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 2', error);
      throw error;
    }
  }

  // Migration versão 3: Adicionar campo updated_at na tabela tipos_exame
  if (fromVersion < 3) {
    try {
      const tables = await executeQuery<{ name: string }>(`
        SELECT name FROM sqlite_master
        WHERE type='table' AND name='tipos_exame'
      `);

      if (tables.length > 0) {
        const columns = await executeQuery<{ name: string }>(`
          PRAGMA table_info(tipos_exame)
        `);

        const hasUpdatedAtColumn = columns.some(col => col.name === 'updated_at');

        if (!hasUpdatedAtColumn) {
          await executeNonQuery('ALTER TABLE tipos_exame ADD COLUMN updated_at DATETIME');
          await executeNonQuery(
            'UPDATE tipos_exame SET updated_at = created_at WHERE updated_at IS NULL'
          );
          log.debug('Campo updated_at adicionado na tabela tipos_exame');
        }
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 3', error);
      throw error;
    }
  }

  // Migration versão 4: Garantir colunas necessárias na tabela users
  if (fromVersion < 4) {
    try {
      const tables = await executeQuery<{ name: string }>(`
        SELECT name FROM sqlite_master
        WHERE type='table' AND name='users'
      `);

      if (tables.length > 0) {
        const columns = await executeQuery<{ name: string }>(`
          PRAGMA table_info(users)
        `);

        const hasLotacao = columns.some(col => col.name === 'lotacao');
        const hasUsername = columns.some(col => col.name === 'username');
        const hasSenhaHash = columns.some(col => col.name === 'senha_hash');
        const hasAtivo = columns.some(col => col.name === 'ativo');

        if (!hasLotacao) {
          await executeNonQuery('ALTER TABLE users ADD COLUMN lotacao TEXT');
          log.debug('Campo lotacao adicionado na tabela users');
        }

        if (!hasUsername) {
          await executeNonQuery('ALTER TABLE users ADD COLUMN username TEXT');
          await executeNonQuery(`
            UPDATE users
            SET username = LOWER(
              CASE
                WHEN INSTR(email, '@') > 1 THEN SUBSTR(email, 1, INSTR(email, '@') - 1)
                ELSE email
              END
            )
            WHERE username IS NULL OR username = ''
          `);
          log.debug('Campo username adicionado na tabela users');
        }

        if (!hasSenhaHash) {
          await executeNonQuery("ALTER TABLE users ADD COLUMN senha_hash TEXT DEFAULT 'senha_temporaria'");
          log.debug('Campo senha_hash adicionado na tabela users');
        }

        if (!hasAtivo) {
          await executeNonQuery('ALTER TABLE users ADD COLUMN ativo BOOLEAN DEFAULT 1');
          log.debug('Campo ativo adicionado na tabela users');
        }
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 4', error);
      throw error;
    }
  }

  // Migration versão 5: Garantir colunas de data na tabela users
  if (fromVersion < 5) {
    try {
      const tables = await executeQuery<{ name: string }>(`
        SELECT name FROM sqlite_master
        WHERE type='table' AND name='users'
      `);

      if (tables.length > 0) {
        const columns = await executeQuery<{ name: string }>(`
          PRAGMA table_info(users)
        `);

        const hasDataCriacao = columns.some(col => col.name === 'data_criacao');
        const hasDataAtualizacao = columns.some(col => col.name === 'data_atualizacao');
        const hasCreatedAt = columns.some(col => col.name === 'created_at');
        const hasUpdatedAt = columns.some(col => col.name === 'updated_at');

        if (!hasDataCriacao) {
          await executeNonQuery('ALTER TABLE users ADD COLUMN data_criacao DATETIME');
          if (hasCreatedAt) {
            await executeNonQuery(`
              UPDATE users
              SET data_criacao = created_at
              WHERE data_criacao IS NULL
            `);
          } else {
            await executeNonQuery(`
              UPDATE users
              SET data_criacao = CURRENT_TIMESTAMP
              WHERE data_criacao IS NULL
            `);
          }
          log.debug('Campo data_criacao adicionado na tabela users');
        }

        if (!hasDataAtualizacao) {
          await executeNonQuery('ALTER TABLE users ADD COLUMN data_atualizacao DATETIME');
          if (hasUpdatedAt) {
            await executeNonQuery(`
              UPDATE users
              SET data_atualizacao = updated_at
              WHERE data_atualizacao IS NULL
            `);
          } else if (hasDataCriacao || hasCreatedAt) {
            await executeNonQuery(`
              UPDATE users
              SET data_atualizacao = COALESCE(data_criacao, CURRENT_TIMESTAMP)
              WHERE data_atualizacao IS NULL
            `);
          } else {
            await executeNonQuery(`
              UPDATE users
              SET data_atualizacao = CURRENT_TIMESTAMP
              WHERE data_atualizacao IS NULL
            `);
          }
          log.debug('Campo data_atualizacao adicionado na tabela users');
        }
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 5', error);
      throw error;
    }
  }

  // Migration versão 6: Adicionar campos codigo e eh_local na tabela tipos_exame
  if (fromVersion < 6) {
    try {
      const tables = await executeQuery<{ name: string }>(`
        SELECT name FROM sqlite_master
        WHERE type='table' AND name='tipos_exame'
      `);

      if (tables.length > 0) {
        const columns = await executeQuery<{ name: string }>(`
          PRAGMA table_info(tipos_exame)
        `);

        if (!columns.some(col => col.name === 'codigo')) {
          await executeNonQuery('ALTER TABLE tipos_exame ADD COLUMN codigo TEXT NOT NULL DEFAULT \'\'');
          log.debug('Campo codigo adicionado na tabela tipos_exame');
        }

        if (!columns.some(col => col.name === 'eh_local')) {
          await executeNonQuery('ALTER TABLE tipos_exame ADD COLUMN eh_local INTEGER NOT NULL DEFAULT 0');
          log.debug('Campo eh_local adicionado na tabela tipos_exame');
        }

        // Buscar tipos existentes e gerar códigos automáticos se estiverem vazios
        const tipos = await executeQuery<{ id: string; nome: string; codigo: string }>(
          'SELECT id, nome, codigo FROM tipos_exame WHERE codigo IS NULL OR codigo = \'\''
        );
        for (let i = 0; i < tipos.length; i++) {
          const codigo = `T${String(i + 1).padStart(3, '0')}`;
          await executeNonQuery('UPDATE tipos_exame SET codigo = ? WHERE id = ?', [codigo, tipos[i].id]);
        }
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 6', error);
      throw error;
    }
  }

  // Migration versão 7: Remover UNIQUE de nome e adicionar UNIQUE em codigo na tabela tipos_exame
  if (fromVersion < 7) {
    try {
      const tables = await executeQuery<{ name: string }>(`
        SELECT name FROM sqlite_master
        WHERE type='table' AND name='tipos_exame'
      `);

      if (tables.length > 0) {
        await executeNonQuery('PRAGMA foreign_keys = OFF');

        // Limpar tabela temporária de execução anterior que possa ter falhado
        await executeNonQuery('DROP TABLE IF EXISTS tipos_exame_nova');

        const columns = await executeQuery<{ name: string }>(`
          PRAGMA table_info(tipos_exame)
        `);
        const hasUpdatedAt = columns.some(col => col.name === 'updated_at');
        const hasCodigo = columns.some(col => col.name === 'codigo');
        const hasEhLocal = columns.some(col => col.name === 'eh_local');
        const hasAtivo = columns.some(col => col.name === 'ativo');

        await executeNonQuery(`
          CREATE TABLE tipos_exame_nova (
            id TEXT PRIMARY KEY,
            nome TEXT NOT NULL,
            descricao TEXT,
            template_padrao TEXT,
            codigo TEXT NOT NULL DEFAULT '' UNIQUE,
            eh_local INTEGER NOT NULL DEFAULT 0,
            ativo INTEGER NOT NULL DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
          )
        `);

        // Copiar dados da tabela antiga para a nova
        let insertCols = 'id, nome, descricao, template_padrao';
        let selectCols = 'id, nome, descricao, template_padrao';
        if (hasUpdatedAt) {
          insertCols += ', created_at, updated_at';
          selectCols += ', created_at, updated_at';
        } else {
          insertCols += ', created_at, updated_at';
          selectCols += ', created_at, created_at';
        }
        if (hasCodigo) {
          insertCols += ', codigo';
          selectCols += ', codigo';
        } else {
          insertCols += ', codigo';
          selectCols += ', \'\' as codigo';
        }
        if (hasEhLocal) {
          insertCols += ', eh_local';
          selectCols += ', eh_local';
        } else {
          insertCols += ', eh_local';
          selectCols += ', 0 as eh_local';
        }
        if (hasAtivo) {
          insertCols += ', ativo';
          selectCols += ', ativo';
        } else {
          insertCols += ', ativo';
          selectCols += ', 1 as ativo';
        }

        await executeNonQuery(`
          INSERT INTO tipos_exame_nova (${insertCols})
          SELECT ${selectCols} FROM tipos_exame
        `);

        await executeNonQuery('DROP TABLE tipos_exame');
        await executeNonQuery('ALTER TABLE tipos_exame_nova RENAME TO tipos_exame');

        await executeNonQuery('PRAGMA foreign_keys = ON');

        log.debug('Migration v7: UNIQUE de nome removido, codigo definido como UNIQUE');
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 7', error);
      throw error;
    }
  }

  // Migration versão 8: Criar tabela de configurações
  if (fromVersion < 8) {
    try {
      await executeNonQuery(`
        CREATE TABLE IF NOT EXISTS configuracoes (
          chave TEXT PRIMARY KEY,
          valor TEXT,
          tipo TEXT NOT NULL DEFAULT 'texto',
          descricao TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);
      log.debug('Migration v8: Tabela configuracoes criada');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 8', error);
      throw error;
    }
  }

  // Migration versão 9: Expandir colunas da tabela reps
  if (fromVersion < 9) {
    try {
      const tables = await executeQuery<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='reps'"
      );
      if (tables.length > 0) {
        const columns = await executeQuery<{ name: string }>('PRAGMA table_info(reps)');
        const colNames = columns.map(c => c.name);

        const addColumnIfMissing = async (col: string, def: string) => {
          if (!colNames.includes(col)) {
            await executeNonQuery(`ALTER TABLE reps ADD COLUMN ${col} ${def}`);
          }
        };

        await addColumnIfMissing('tipo_solicitacao', 'TEXT');
        await addColumnIfMissing('numero_documento', 'TEXT');
        await addColumnIfMissing('data_documento', 'DATETIME');
        await addColumnIfMissing('autoridade_solicitante', 'TEXT');
        await addColumnIfMissing('data_acionamento', 'DATETIME');
        await addColumnIfMissing('data_chegada', 'DATETIME');
        await addColumnIfMissing('data_saida', 'DATETIME');
        await addColumnIfMissing('local_fato', 'TEXT');
        await addColumnIfMissing('latitude', 'REAL');
        await addColumnIfMissing('longitude', 'REAL');
        await addColumnIfMissing('lacre_entrada', 'TEXT');
        await addColumnIfMissing('lacre_saida', 'TEXT');
        await addColumnIfMissing('usuario_id', 'TEXT');
        await addColumnIfMissing('numero_bo', 'TEXT');
        await addColumnIfMissing('numero_ip', 'TEXT');

        log.debug('Migration v9: Colunas expandidas na tabela reps');
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 9', error);
      throw error;
    }
  }

  // Migration versão 10: Remover constraints NOT NULL indevidas em colunas opcionais da tabela reps
  if (fromVersion < 10) {
    try {
      const tables = await executeQuery<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='reps'"
      );
      if (tables.length > 0) {
        // Colunas que devem aceitar NULL
        const opcionais = [
          'solicitante_id', 'tipo_exame_id', 'tipo_solicitacao', 'numero_documento',
          'data_documento', 'autoridade_solicitante', 'data_acionamento',
          'data_chegada', 'data_saida', 'local_fato', 'latitude', 'longitude',
          'lacre_entrada', 'lacre_saida', 'usuario_id', 'numero_bo', 'numero_ip',
          'observacoes', 'prazo',
        ];

        const columns = await executeQuery<{ name: string; notnull: number; dflt_value: string | null }>(
          'PRAGMA table_info(reps)'
        );

        const colunasComNotNull = columns.filter(
          c => opcionais.includes(c.name) && c.notnull === 1 && c.dflt_value === null
        );

        if (colunasComNotNull.length > 0) {
          log.debug(`Migration v10: Corrigindo NOT NULL em: ${colunasComNotNull.map(c => c.name).join(', ')}`);

          // Recriar a tabela com schema correto
          await executeNonQuery(`
            CREATE TABLE reps_v10 (
              id TEXT PRIMARY KEY,
              numero TEXT NOT NULL UNIQUE,
              solicitante_id TEXT,
              tipo_exame_id TEXT,
              data_requisicao DATETIME NOT NULL,
              prazo DATETIME,
              status TEXT NOT NULL DEFAULT 'Pendente',
              tipo_solicitacao TEXT,
              numero_documento TEXT,
              data_documento DATETIME,
              autoridade_solicitante TEXT,
              data_acionamento DATETIME,
              data_chegada DATETIME,
              data_saida DATETIME,
              local_fato TEXT,
              latitude REAL,
              longitude REAL,
              lacre_entrada TEXT,
              lacre_saida TEXT,
              usuario_id TEXT,
              numero_bo TEXT,
              numero_ip TEXT,
              observacoes TEXT,
              created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
              updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (solicitante_id) REFERENCES solicitantes(id),
              FOREIGN KEY (tipo_exame_id) REFERENCES tipos_exame(id),
              FOREIGN KEY (usuario_id) REFERENCES users(id)
            )
          `);

          await executeNonQuery('INSERT INTO reps_v10 SELECT * FROM reps');
          await executeNonQuery('DROP TABLE reps');
          await executeNonQuery('ALTER TABLE reps_v10 RENAME TO reps');

          // Recriar índices
          await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_reps_status ON reps(status)');
          await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_reps_solicitante ON reps(solicitante_id)');

          log.debug('Migration v10: Constraints NOT NULL removidas com sucesso');
        } else {
          log.debug('Migration v10: Nenhuma coluna com NOT NULL indevido encontrada');
        }
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 10', error);
      throw error;
    }
  }

  // Migration versão 11: Criar tabelas de templates e seções
  if (fromVersion < 11) {
    try {
      await executeNonQuery(`
        CREATE TABLE IF NOT EXISTS templates (
          id TEXT PRIMARY KEY,
          tipo_exame_id TEXT NOT NULL,
          nome TEXT NOT NULL,
          descricao TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (tipo_exame_id) REFERENCES tipos_exame(id)
        )
      `);

      await executeNonQuery(`
        CREATE TABLE IF NOT EXISTS secoes_template (
          id TEXT PRIMARY KEY,
          template_id TEXT NOT NULL,
          nome TEXT NOT NULL,
          ordem INTEGER NOT NULL DEFAULT 0,
          conteudo TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
        )
      `);

      log.debug('Migration v11: Tabelas templates e secoes_template criadas');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 11', error);
      throw error;
    }
  }

  // Migration versão 12: Adicionar template_id na tabela laudos
  if (fromVersion < 12) {
    try {
      const columns = await executeQuery<{ name: string }>(`PRAGMA table_info(laudos)`);
      const hasTemplateId = columns.some(col => col.name === 'template_id');

      if (!hasTemplateId) {
        await executeNonQuery('ALTER TABLE laudos ADD COLUMN template_id TEXT');
        log.debug('Migration v12: Coluna template_id adicionada na tabela laudos');
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 12', error);
      throw error;
    }
  }

  // Migration versão 13: Permitir tipo_exame_id NULL e criar template sistema
  if (fromVersion < 13) {
    try {
      // Recria tabela templates com tipo_exame_id nullable (SQLite não suporta ALTER COLUMN)
      await executeNonQuery(`
        CREATE TABLE IF NOT EXISTS templates_v13 (
          id TEXT PRIMARY KEY,
          tipo_exame_id TEXT,
          nome TEXT NOT NULL,
          descricao TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (tipo_exame_id) REFERENCES tipos_exame(id)
        )
      `);
      await executeNonQuery(`
        INSERT OR IGNORE INTO templates_v13 (id, tipo_exame_id, nome, descricao, created_at, updated_at)
        SELECT id, tipo_exame_id, nome, descricao, created_at, updated_at FROM templates
      `);
      await executeNonQuery('DROP TABLE templates');
      await executeNonQuery('ALTER TABLE templates_v13 RENAME TO templates');

      // Recria secoes_template (FK depende de templates)
      await executeNonQuery(`
        CREATE TABLE IF NOT EXISTS secoes_template_v13 (
          id TEXT PRIMARY KEY,
          template_id TEXT NOT NULL,
          nome TEXT NOT NULL,
          conteudo TEXT,
          ordem INTEGER DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
        )
      `);
      await executeNonQuery(`
        INSERT OR IGNORE INTO secoes_template_v13 (id, template_id, nome, conteudo, ordem, created_at, updated_at)
        SELECT id, template_id, nome, conteudo, ordem, created_at, updated_at FROM secoes_template
      `);
      await executeNonQuery('DROP TABLE secoes_template');
      await executeNonQuery('ALTER TABLE secoes_template_v13 RENAME TO secoes_template');

      // Insere o template sistema
      await executeNonQuery(`
        INSERT OR IGNORE INTO templates (id, nome, descricao, tipo_exame_id, created_at, updated_at)
        VALUES ('tpl-nao-definido', 'Não definido', 'Template padrão do sistema. Nenhum laudo é gerado automaticamente.', NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `);

      log.debug('Migration v13: tipo_exame_id nullable + Template "Não definido" criado');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 13', error);
      throw error;
    }
  }

  // Migration versão 15: Criar tabela categorias_placeholders e atualizar placeholders
  if (fromVersion < 15) {
    try {
      // Cria a tabela de categorias
      await executeNonQuery(`
        CREATE TABLE IF NOT EXISTS categorias_placeholders (
          id TEXT PRIMARY KEY,
          chave TEXT NOT NULL UNIQUE,
          label TEXT NOT NULL UNIQUE,
          descricao TEXT,
          cor TEXT,
          icone TEXT,
          is_sistema INTEGER NOT NULL DEFAULT 0,
          ordem INTEGER NOT NULL DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Popula categorias de sistema com UUIDs fáceis/fixos
      const catRepId = 'cat-rep';
      const catPeritoId = 'cat-perito';
      const catSemCategoriaId = 'cat-sem-categoria';

      await executeNonQuery(`
        INSERT OR IGNORE INTO categorias_placeholders (id, chave, label, descricao, cor, icone, is_sistema, ordem)
        VALUES 
          ('${catRepId}', 'REP', 'REP/Laudo', 'Dados da Requisição de Exame Pericial e do Laudo', 'blue', 'FileText', 1, 1),
          ('${catPeritoId}', 'Perito', 'Perito', 'Informações do perito responsável', 'violet', 'UserCheck', 1, 2),
          ('cat-lacres', 'Lacres', 'Lacres', 'Lacres de entrada e saída', 'emerald', 'ShieldCheck', 1, 3),
          ('cat-solicitante', 'Solicitante', 'Solicitante', 'Dados do órgão solicitante', 'orange', 'Building2', 1, 4),
          ('cat-local', 'Local', 'Local', 'Dados do local do fato', 'teal', 'MapPin', 1, 5),
          ('cat-datas', 'Datas', 'Datas', 'Datas e informações temporais', 'amber', 'Calendar', 1, 6),
          ('cat-personalizados', 'Personalizados', 'Personalizados', 'Placeholders personalizados pelo usuário', 'pink', 'Edit', 0, 7),
          ('${catSemCategoriaId}', 'sem_categoria', 'Sem Categoria', 'Placeholders sem categoria definida', 'slate', 'Puzzle', 1, 999)
      `);

      // Atualiza a tabela placeholders para ter categoria_id em vez de categoria
      const columns = await executeQuery<{ name: string }>(`PRAGMA table_info(placeholders)`);
      const hasCategoriaId = columns.some(col => col.name === 'categoria_id');

      if (!hasCategoriaId) {
        await executeNonQuery('PRAGMA foreign_keys = OFF');
        
        await executeNonQuery(`
          CREATE TABLE placeholders_v15 (
            id TEXT PRIMARY KEY,
            chave TEXT NOT NULL UNIQUE,
            valor TEXT NOT NULL,
            descricao TEXT,
            categoria_id TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (categoria_id) REFERENCES categorias_placeholders(id) ON DELETE SET NULL
          )
        `);

        // Copia os dados, mapeando a string antiga para o novo ID
        // 'REP' -> cat-rep
        // 'Perito' -> cat-perito
        // 'Personalizado' ou outros -> cat-sem-categoria
        await executeNonQuery(`
          INSERT INTO placeholders_v15 (id, chave, valor, descricao, created_at, updated_at, categoria_id)
          SELECT 
            id, chave, valor, descricao, created_at, updated_at,
            CASE 
              WHEN categoria = 'REP' THEN '${catRepId}'
              WHEN categoria = 'Perito' THEN '${catPeritoId}'
              ELSE '${catSemCategoriaId}'
            END as categoria_id
          FROM placeholders
        `);

        await executeNonQuery('DROP TABLE placeholders');
        await executeNonQuery('ALTER TABLE placeholders_v15 RENAME TO placeholders');
        
        await executeNonQuery('PRAGMA foreign_keys = ON');
        log.debug('Migration v15: Tabela categorias_placeholders criada e placeholders atualizada');
      }

    } catch (error) {
      log.error('Erro ao aplicar migration versão 15', error);
      throw error;
    }
  }

  // Migration versão 16: Garantir todas as 8 categorias de sistema e resolver conflitos
  if (fromVersion < 16) {
    try {
      const categoriasSistema = [
        { id: 'cat-rep', chave: 'REP', label: 'REP/Laudo', descricao: 'Dados da Requisição de Exame Pericial e do Laudo', cor: 'blue', icone: 'FileText', is_sistema: 1, ordem: 1 },
        { id: 'cat-perito', chave: 'Perito', label: 'Perito', descricao: 'Informações do perito responsável', cor: 'violet', icone: 'UserCheck', is_sistema: 1, ordem: 2 },
        { id: 'cat-lacres', chave: 'Lacres', label: 'Lacres', descricao: 'Lacres de entrada e saída', cor: 'emerald', icone: 'ShieldCheck', is_sistema: 1, ordem: 3 },
        { id: 'cat-solicitante', chave: 'Solicitante', label: 'Solicitante', descricao: 'Dados do órgão solicitante', cor: 'orange', icone: 'Building2', is_sistema: 1, ordem: 4 },
        { id: 'cat-local', chave: 'Local', label: 'Local', descricao: 'Dados do local do fato', cor: 'teal', icone: 'MapPin', is_sistema: 1, ordem: 5 },
        { id: 'cat-datas', chave: 'Datas', label: 'Datas', descricao: 'Datas e informações temporais', cor: 'amber', icone: 'Calendar', is_sistema: 1, ordem: 6 },
        { id: 'cat-personalizados', chave: 'Personalizados', label: 'Personalizados', descricao: 'Placeholders personalizados pelo usuário', cor: 'pink', icone: 'Edit', is_sistema: 0, ordem: 7 },
        { id: 'cat-sem-categoria', chave: 'sem_categoria', label: 'Sem Categoria', descricao: 'Placeholders sem categoria definida', cor: 'slate', icone: 'Puzzle', is_sistema: 1, ordem: 999 },
      ];

      for (const cat of categoriasSistema) {
        // Resolve conflito: categoria com mesmo label mas ID diferente (criada pelo usuário)
        const conflitantes = await executeQuery<{ id: string }>(
          'SELECT id FROM categorias_placeholders WHERE label = ? AND id != ?',
          [cat.label, cat.id]
        );

        // Guarda placeholders dos conflitantes antes de deletar (FK usa ON DELETE SET NULL)
        const placeholderIds: string[] = [];
        for (const conflito of conflitantes) {
          const pids = await executeQuery<{ id: string }>(
            'SELECT id FROM placeholders WHERE categoria_id = ?', [conflito.id]
          );
          placeholderIds.push(...pids.map(p => p.id));
        }

        // Deleta categorias conflitantes (placeholders viram categoria_id=NULL)
        for (const conflito of conflitantes) {
          await executeNonQuery('DELETE FROM categorias_placeholders WHERE id = ?', [conflito.id]);
          log.debug(`Migration v16: Categoria conflitante "${cat.label}" (${conflito.id}) removida`);
        }

        // Insere ou atualiza a categoria do sistema (agora sem conflito de label UNIQUE)
        const existente = await executeQuery<{ id: string }>(
          'SELECT id FROM categorias_placeholders WHERE id = ?', [cat.id]
        );

        if (existente.length === 0) {
          await executeNonQuery(
            `INSERT INTO categorias_placeholders (id, chave, label, descricao, cor, icone, is_sistema, ordem)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [cat.id, cat.chave, cat.label, cat.descricao, cat.cor, cat.icone, cat.is_sistema, cat.ordem]
          );
        } else {
          await executeNonQuery(
            `UPDATE categorias_placeholders SET is_sistema = ?, chave = ?, descricao = ?, cor = ?, icone = ?, ordem = ?, updated_at = ?
             WHERE id = ?`,
            [cat.is_sistema, cat.chave, cat.descricao, cat.cor, cat.icone, cat.ordem, new Date().toISOString(), cat.id]
          );
        }

        // Move placeholders órfãos para a categoria sistema recém-criada
        for (const pid of placeholderIds) {
          await executeNonQuery(
            'UPDATE placeholders SET categoria_id = ?, updated_at = ? WHERE id = ?',
            [cat.id, new Date().toISOString(), pid]
          );
        }
        if (placeholderIds.length > 0) {
          log.debug(`Migration v16: ${placeholderIds.length} placeholder(s) movidos para categoria "${cat.label}" (${cat.id})`);
        }
      }

      log.debug('Migration v16: Todas as 8 categorias de sistema garantidas');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 16', error);
      throw error;
    }
  }

  // Migration versão 17: Remover eh_local da tabela tipos_exame e adicionar campos_especificos na tabela reps
  if (fromVersion < 17) {
    try {
      // 17a. Remover coluna eh_local
      const tipoExameCols = await executeQuery<{ name: string }>(
        'PRAGMA table_info(tipos_exame)'
      );
      const hasEhLocal = tipoExameCols.some(c => c.name === 'eh_local');

      if (hasEhLocal) {
        // SQLite não suporta DROP COLUMN direto em versões antigas.
        // Recriar a tabela sem a coluna eh_local.
        // Desabilitar FKs temporariamente para evitar constraint violations
        await executeNonQuery('PRAGMA foreign_keys = OFF');
        try {
          await executeNonQuery('DROP TABLE IF EXISTS tipos_exame_v17');
          await executeNonQuery(`
            CREATE TABLE tipos_exame_v17 (
              id TEXT PRIMARY KEY,
              codigo TEXT NOT NULL UNIQUE,
              nome TEXT NOT NULL,
              descricao TEXT,
              template_padrao TEXT,
              ativo BOOLEAN DEFAULT 1,
              created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
              updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
          `);

          await executeNonQuery(`
            INSERT INTO tipos_exame_v17 (id, codigo, nome, descricao, template_padrao, ativo, created_at, updated_at)
            SELECT id, codigo, nome, descricao, template_padrao, ativo, created_at, updated_at
            FROM tipos_exame
          `);

          await executeNonQuery('DROP TABLE tipos_exame');
          await executeNonQuery('ALTER TABLE tipos_exame_v17 RENAME TO tipos_exame');
        } finally {
          await executeNonQuery('PRAGMA foreign_keys = ON');
        }

        log.debug('Migration v17a: Coluna eh_local removida de tipos_exame');
      } else {
        log.debug('Migration v17a: Coluna eh_local já não existe');
      }

      // 17b. Adicionar coluna campos_especificos na tabela reps
      const repsCols = await executeQuery<{ name: string }>(
        'PRAGMA table_info(reps)'
      );
      const hasCamposEspecificos = repsCols.some(c => c.name === 'campos_especificos');

      if (!hasCamposEspecificos) {
        await executeNonQuery(
          'ALTER TABLE reps ADD COLUMN campos_especificos TEXT'
        );
        log.debug('Migration v17b: Coluna campos_especificos adicionada à tabela reps');
      } else {
        log.debug('Migration v17b: Coluna campos_especificos já existe');
      }

      log.debug('Migration v17: Concluída');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 17', error);
      throw error;
    }
  }

  // Migration versão 18: Adicionar coluna foto_url na tabela users
  if (fromVersion < 18) {
    try {
      const userCols = await executeQuery<{ name: string }>(
        'PRAGMA table_info(users)'
      );
      const hasFotoUrl = userCols.some(c => c.name === 'foto_url');

      if (!hasFotoUrl) {
        await executeNonQuery(
          'ALTER TABLE users ADD COLUMN foto_url TEXT'
        );
        log.debug('Migration v18: Coluna foto_url adicionada à tabela users');
      } else {
        log.debug('Migration v18: Coluna foto_url já existe');
      }

      log.debug('Migration v18: Concluída');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 18', error);
      throw error;
    }
  }

  // Migration versão 19: Expandir logs_auditoria para auditoria completa
  if (fromVersion < 19) {
    try {
      const logCols = await executeQuery<{ name: string }>(
        'PRAGMA table_info(logs_auditoria)'
      );

      const colunasParaAdicionar = [
        { nome: 'tipo_acao', def: "TEXT NOT NULL DEFAULT 'outro'" },
        { nome: 'modulo', def: "TEXT NOT NULL DEFAULT 'sistema'" },
        { nome: 'nivel', def: "TEXT NOT NULL DEFAULT 'info'" },
        { nome: 'mensagem', def: 'TEXT' },
        { nome: 'dados_anteriores', def: 'TEXT' },
        { nome: 'dados_novos', def: 'TEXT' },
      ];

      for (const col of colunasParaAdicionar) {
        if (!logCols.some(c => c.name === col.nome)) {
          await executeNonQuery(
            `ALTER TABLE logs_auditoria ADD COLUMN ${col.nome} ${col.def}`
          );
          log.debug(
            `Migration v19: Coluna ${col.nome} adicionada à tabela logs_auditoria`
          );
        }
      }

      await executeNonQuery(
        'CREATE INDEX IF NOT EXISTS idx_logs_auditoria_modulo ON logs_auditoria(modulo)'
      );
      await executeNonQuery(
        'CREATE INDEX IF NOT EXISTS idx_logs_auditoria_tipo ON logs_auditoria(tipo_acao)'
      );
      await executeNonQuery(
        'CREATE INDEX IF NOT EXISTS idx_logs_auditoria_entidade ON logs_auditoria(entidade, entidade_id)'
      );

      log.debug('Migration v19: Concluída');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 19', error);
      throw error;
    }
  }

  // Migration versão 20: Wizards e Banco de Peças
  if (fromVersion < 20) {
    try {
      await executeNonQuery('PRAGMA foreign_keys = OFF');
      try {
        // --- v20a: Recriar laudos sem UNIQUE em rep_id + novas colunas ---
        const laudosExistTable = await executeQuery<{ name: string }>(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='laudos'"
        );
        if (laudosExistTable.length > 0) {
          const laudosCols = await executeQuery<{ name: string; notnull: number; dflt_value: string | null }>('PRAGMA table_info(laudos)');
          const hasTipoCriacao = laudosCols.some(c => c.name === 'tipo_criacao');
          const hasRepIdUnique = await possuiIndiceUnicoPorColuna('laudos', 'rep_id');
          const needRecreate = !hasTipoCriacao || hasRepIdUnique;

          if (needRecreate) {
            await executeNonQuery('DROP TABLE IF EXISTS laudos_v20');
            await executeNonQuery(`
              CREATE TABLE laudos_v20 (
                id TEXT PRIMARY KEY,
                rep_id TEXT NOT NULL,
                perito_id TEXT NOT NULL,
                template_id TEXT NOT NULL,
                conteudo TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Em andamento',
                data_inicio DATETIME DEFAULT CURRENT_TIMESTAMP,
                data_conclusao DATETIME,
                data_entrega DATETIME,
                versao INTEGER DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                tipo_criacao TEXT NOT NULL DEFAULT 'template',
                wizard_id TEXT,
                respostas_wizard TEXT,
                FOREIGN KEY (rep_id) REFERENCES reps(id),
                FOREIGN KEY (perito_id) REFERENCES users(id),
                FOREIGN KEY (template_id) REFERENCES templates(id),
                FOREIGN KEY (wizard_id) REFERENCES wizards(id)
              )
            `);

            await executeNonQuery(`
              INSERT INTO laudos_v20 (
                id, rep_id, perito_id, template_id, conteudo, status,
                data_inicio, data_conclusao, data_entrega, versao,
                created_at, updated_at
              )
              SELECT
                id, rep_id, perito_id, template_id, conteudo, status,
                data_inicio, data_conclusao, data_entrega, versao,
                created_at, updated_at
              FROM laudos
            `);

            await executeNonQuery('DROP TABLE laudos');
            await executeNonQuery('ALTER TABLE laudos_v20 RENAME TO laudos');

            await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_laudos_status ON laudos(status)');
            await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_laudos_rep ON laudos(rep_id)');
            log.debug('Migration v20a: Laudos recriada sem UNIQUE + colunas tipo_criacao, wizard_id, respostas_wizard');
          } else {
            log.debug('Migration v20a: Tabela laudos já contém as novas colunas, skip');
          }
        }

        // --- v20b: Criar novas tabelas do wizard ---

        await executeNonQuery(`
          CREATE TABLE IF NOT EXISTS wizards (
            id TEXT PRIMARY KEY,
            tipo_exame_id TEXT NOT NULL,
            template_id TEXT NOT NULL,
            nome TEXT NOT NULL,
            descricao TEXT,
            ativo INTEGER NOT NULL DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (tipo_exame_id) REFERENCES tipos_exame(id),
            FOREIGN KEY (template_id) REFERENCES templates(id)
          )
        `);

        await executeNonQuery(`
          CREATE TABLE IF NOT EXISTS etapas_wizard (
            id TEXT PRIMARY KEY,
            wizard_id TEXT NOT NULL,
            etapa_pai_id TEXT,
            pergunta TEXT NOT NULL,
            descricao_ajuda TEXT,
            tipo_input TEXT NOT NULL DEFAULT 'select',
            nivel INTEGER NOT NULL DEFAULT 0,
            ordem INTEGER NOT NULL DEFAULT 0,
            obrigatorio INTEGER NOT NULL DEFAULT 1,
            multipla_escolha INTEGER NOT NULL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (wizard_id) REFERENCES wizards(id) ON DELETE CASCADE,
            FOREIGN KEY (etapa_pai_id) REFERENCES etapas_wizard(id) ON DELETE SET NULL
          )
        `);

        await executeNonQuery(`
          CREATE TABLE IF NOT EXISTS opcoes_etapa (
            id TEXT PRIMARY KEY,
            etapa_id TEXT NOT NULL,
            label TEXT NOT NULL,
            valor TEXT NOT NULL,
            etapa_filha_id TEXT,
            ordem INTEGER NOT NULL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (etapa_id) REFERENCES etapas_wizard(id) ON DELETE CASCADE,
            FOREIGN KEY (etapa_filha_id) REFERENCES etapas_wizard(id) ON DELETE SET NULL
          )
        `);

        await executeNonQuery(`
          CREATE TABLE IF NOT EXISTS pecas (
            id TEXT PRIMARY KEY,
            nome TEXT NOT NULL,
            descricao TEXT,
            conteudo TEXT NOT NULL,
            categoria TEXT,
            tags TEXT,
            ativo INTEGER NOT NULL DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
          )
        `);

        await executeNonQuery(`
          CREATE TABLE IF NOT EXISTS regras_wizard (
            id TEXT PRIMARY KEY,
            wizard_id TEXT NOT NULL,
            peca_id TEXT NOT NULL,
            secao_template_id TEXT,
            condicoes TEXT NOT NULL DEFAULT '{}',
            ordem INTEGER NOT NULL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (wizard_id) REFERENCES wizards(id) ON DELETE CASCADE,
            FOREIGN KEY (peca_id) REFERENCES pecas(id) ON DELETE CASCADE,
            FOREIGN KEY (secao_template_id) REFERENCES secoes_template(id) ON DELETE SET NULL
          )
        `);

        await executeNonQuery(`
          CREATE TABLE IF NOT EXISTS respostas_wizard (
            id TEXT PRIMARY KEY,
            laudo_id TEXT NOT NULL,
            etapa_id TEXT NOT NULL,
            opcao_id TEXT,
            valor_texto TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (laudo_id) REFERENCES laudos(id) ON DELETE CASCADE,
            FOREIGN KEY (etapa_id) REFERENCES etapas_wizard(id),
            FOREIGN KEY (opcao_id) REFERENCES opcoes_etapa(id) ON DELETE SET NULL
          )
        `);

        log.debug('Migration v20b: Novas tabelas wizard criadas');

        // --- v20c: Índices ---
        await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_respostas_wizard_laudo ON respostas_wizard(laudo_id)');
        await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_regras_wizard_wizard ON regras_wizard(wizard_id)');
        await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_etapas_wizard_wizard ON etapas_wizard(wizard_id)');
        await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_opcoes_etapa_etapa ON opcoes_etapa(etapa_id)');
        await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_pecas_categoria ON pecas(categoria)');
        await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_wizards_tipo_exame ON wizards(tipo_exame_id)');

        log.debug('Migration v20c: Índices criados');
      } finally {
        await executeNonQuery('PRAGMA foreign_keys = ON');
      }

      log.debug('Migration v20: Concluída (Wizards e Banco de Peças)');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 20', error);
      throw error;
    }
  }

  // Migration versão 21: Categorização de peças com suporte a subcategorias
  if (fromVersion < 21) {
    try {
      await executeNonQuery('PRAGMA foreign_keys = OFF');
      try {
        // --- v21a: Criar tabela categorias_pecas ---
        await executeNonQuery(`
          CREATE TABLE IF NOT EXISTS categorias_pecas (
            id TEXT PRIMARY KEY,
            chave TEXT NOT NULL UNIQUE,
            label TEXT NOT NULL UNIQUE,
            descricao TEXT,
            cor TEXT,
            icone TEXT,
            parent_id TEXT,
            is_sistema INTEGER NOT NULL DEFAULT 0,
            ordem INTEGER NOT NULL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (parent_id) REFERENCES categorias_pecas(id) ON DELETE SET NULL
          )
        `);
        log.debug('Migration v21a: Tabela categorias_pecas criada');

        // --- v21b: Seed de categorias do sistema ---
        const now = new Date().toISOString();
        const catIds: Record<string, string> = {
          armas: 'cat-peca-armas',
          'arma-de-fogo': 'cat-peca-arma-fogo',
          'arma-pressao': 'cat-peca-arma-pressao',
          simulacro: 'cat-peca-simulacro',
          veiculos: 'cat-peca-veiculos',
          carro: 'cat-peca-carro',
          caminhao: 'cat-peca-caminhao',
          reboque: 'cat-peca-reboque',
          semirreboque: 'cat-peca-semirreboque',
          'sem-categoria': 'cat-peca-sem-categoria',
        };

        // Categorias pai primeiro (parent_id NULL)
        await executeNonQuery(`
          INSERT OR IGNORE INTO categorias_pecas (id, chave, label, cor, icone, parent_id, is_sistema, ordem, created_at, updated_at)
          VALUES (?, 'armas', 'Armas', 'red', 'Crosshair', NULL, 1, 10, ?, ?)
        `, [catIds.armas, now, now]);

        await executeNonQuery(`
          INSERT OR IGNORE INTO categorias_pecas (id, chave, label, cor, icone, parent_id, is_sistema, ordem, created_at, updated_at)
          VALUES (?, 'veiculos', 'Veículos', 'blue', 'Car', NULL, 1, 20, ?, ?)
        `, [catIds.veiculos, now, now]);

        await executeNonQuery(`
          INSERT OR IGNORE INTO categorias_pecas (id, chave, label, cor, icone, parent_id, is_sistema, ordem, created_at, updated_at)
          VALUES (?, 'sem_categoria', 'Sem categoria', 'slate', 'Puzzle', NULL, 1, 999, ?, ?)
        `, [catIds['sem-categoria'], now, now]);

        // Subcategorias de Armas
        await executeNonQuery(`
          INSERT OR IGNORE INTO categorias_pecas (id, chave, label, cor, icone, parent_id, is_sistema, ordem, created_at, updated_at)
          VALUES (?, 'arma_de_fogo', 'Arma de Fogo', 'red', 'Flame', ?, 1, 11, ?, ?)
        `, [catIds['arma-de-fogo'], catIds.armas, now, now]);

        await executeNonQuery(`
          INSERT OR IGNORE INTO categorias_pecas (id, chave, label, cor, icone, parent_id, is_sistema, ordem, created_at, updated_at)
          VALUES (?, 'arma_de_pressao', 'Arma de Pressão', 'red', 'Wind', ?, 1, 12, ?, ?)
        `, [catIds['arma-pressao'], catIds.armas, now, now]);

        await executeNonQuery(`
          INSERT OR IGNORE INTO categorias_pecas (id, chave, label, cor, icone, parent_id, is_sistema, ordem, created_at, updated_at)
          VALUES (?, 'simulacro', 'Simulacro', 'red', 'Copy', ?, 1, 13, ?, ?)
        `, [catIds.simulacro, catIds.armas, now, now]);

        // Subcategorias de Veículos
        await executeNonQuery(`
          INSERT OR IGNORE INTO categorias_pecas (id, chave, label, cor, icone, parent_id, is_sistema, ordem, created_at, updated_at)
          VALUES (?, 'carro', 'Carro', 'blue', 'CarFront', ?, 1, 21, ?, ?)
        `, [catIds.carro, catIds.veiculos, now, now]);

        await executeNonQuery(`
          INSERT OR IGNORE INTO categorias_pecas (id, chave, label, cor, icone, parent_id, is_sistema, ordem, created_at, updated_at)
          VALUES (?, 'caminhao', 'Caminhão', 'blue', 'Truck', ?, 1, 22, ?, ?)
        `, [catIds.caminhao, catIds.veiculos, now, now]);

        await executeNonQuery(`
          INSERT OR IGNORE INTO categorias_pecas (id, chave, label, cor, icone, parent_id, is_sistema, ordem, created_at, updated_at)
          VALUES (?, 'reboque', 'Reboque', 'blue', 'Anchor', ?, 1, 23, ?, ?)
        `, [catIds.reboque, catIds.veiculos, now, now]);

        await executeNonQuery(`
          INSERT OR IGNORE INTO categorias_pecas (id, chave, label, cor, icone, parent_id, is_sistema, ordem, created_at, updated_at)
          VALUES (?, 'semirreboque', 'Semirreboque', 'blue', 'Link2', ?, 1, 24, ?, ?)
        `, [catIds.semirreboque, catIds.veiculos, now, now]);

        log.debug('Migration v21b: Categorias de sistema seedadas');

        // --- v21c: Recriar tabela pecas com categoria_id no lugar de categoria ---
        const pecasCols = await executeQuery<{ name: string }>('PRAGMA table_info(pecas)');
        const hasCategoriaId = pecasCols.some(c => c.name === 'categoria_id');
        const hasCategoria = pecasCols.some(c => c.name === 'categoria');

        if (!hasCategoriaId && hasCategoria) {
          // 1. Migrar categorias free-text existentes para a tabela categorias_pecas
          const categoriasUnicas = await executeQuery<{ categoria: string }>(
            "SELECT DISTINCT categoria FROM pecas WHERE categoria IS NOT NULL AND categoria != '' AND ativo = 1"
          );

          for (const row of categoriasUnicas) {
            const catLabel = row.categoria.trim();
            const catChave = catLabel
              .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
              .toUpperCase()
              .replace(/\s+/g, '_')
              .replace(/[^A-Z0-9_]/g, '');
            const catId = `cat-peca-user-${catChave.toLowerCase()}`;
            await executeNonQuery(`
              INSERT OR IGNORE INTO categorias_pecas (id, chave, label, is_sistema, ordem, created_at, updated_at)
              VALUES (?, ?, ?, 0, 100, ?, ?)
            `, [catId, catChave, catLabel, now, now]);
          }

          // 2. Recriar tabela pecas com categoria_id
          await executeNonQuery('DROP TABLE IF EXISTS pecas_v21');
          await executeNonQuery(`
            CREATE TABLE pecas_v21 (
              id TEXT PRIMARY KEY,
              nome TEXT NOT NULL,
              descricao TEXT,
              conteudo TEXT NOT NULL,
              categoria_id TEXT,
              tags TEXT,
              ativo INTEGER NOT NULL DEFAULT 1,
              created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
              updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (categoria_id) REFERENCES categorias_pecas(id) ON DELETE SET NULL
            )
          `);

          // 3. Migrar dados: mapear categoria free-text para categoria_id
          await executeNonQuery(`
            INSERT INTO pecas_v21 (id, nome, descricao, conteudo, categoria_id, tags, ativo, created_at, updated_at)
            SELECT
              p.id,
              p.nome,
              p.descricao,
              p.conteudo,
              cp.id AS categoria_id,
              p.tags,
              p.ativo,
              p.created_at,
              p.updated_at
            FROM pecas p
            LEFT JOIN categorias_pecas cp ON (
              cp.label = TRIM(p.categoria)
              AND cp.is_sistema = 0
              AND cp.parent_id IS NULL
            )
          `);

          await executeNonQuery('DROP TABLE pecas');
          await executeNonQuery('ALTER TABLE pecas_v21 RENAME TO pecas');

          log.debug('Migration v21c: Tabela pecas recriada com categoria_id');
        } else {
          log.debug('Migration v21c: Tabela pecas já possui categoria_id, skip');
        }

        // --- v21d: Índices ---
        await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_pecas_categoria_id ON pecas(categoria_id)');
        await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_categorias_pecas_parent ON categorias_pecas(parent_id)');

        log.debug('Migration v21d: Índices criados');
      } finally {
        await executeNonQuery('PRAGMA foreign_keys = ON');
      }

      log.debug('Migration v21: Concluída (Categorização de Peças)');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 21', error);
      throw error;
    }
  }

  // Migration versão 22: Adicionar suporte a subcategorias na tabela categorias_placeholders
  if (fromVersion < 22) {
    try {
      const cols = await executeQuery<{ name: string }>(
        'PRAGMA table_info(categorias_placeholders)'
      );
      const hasParentId = cols.some(c => c.name === 'parent_id');

      if (!hasParentId) {
        await executeNonQuery(
          'ALTER TABLE categorias_placeholders ADD COLUMN parent_id TEXT REFERENCES categorias_placeholders(id) ON DELETE SET NULL'
        );
        await executeNonQuery(
          'CREATE INDEX IF NOT EXISTS idx_categorias_placeholders_parent ON categorias_placeholders(parent_id)'
        );
        log.debug('Migration v22: Coluna parent_id adicionada à tabela categorias_placeholders');
      } else {
        log.debug('Migration v22: Coluna parent_id já existe');
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 22', error);
      throw error;
    }
  }

  // Migration versão 23: Remover colunas nativas da tabela reps que viraram campos_especificos
  if (fromVersion < 23) {
    try {
      const cols = await executeQuery<{ name: string }>(
        'PRAGMA table_info(reps)'
      );
      const colunasARemover = ['nome_envolvido', 'numero_bo', 'numero_ip', 'lacre_entrada', 'lacre_saida'];
      for (const col of colunasARemover) {
        if (cols.some(c => c.name === col)) {
          await executeNonQuery(`ALTER TABLE reps DROP COLUMN ${col}`);
          log.debug(`Migration v23: Coluna '${col}' removida da tabela reps`);
        }
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 23', error);
      throw error;
    }
  }

  // Migration versão 24: Migrar API keys IA para safeStorage (criptografia)
  if (fromVersion < 24) {
    try {
      const { safeStorageService } = await import('../services/safe-storage.service.js');
      if (safeStorageService.isAvailable()) {
        const chavesIA = [
          'api_key_groq',
          'api_key_gemini',
        ];
        let migradas = 0;
        for (const chave of chavesIA) {
          const rows = await executeQuery<{ valor: string | null; tipo: string }>(
            'SELECT valor, tipo FROM configuracoes WHERE chave = ?',
            [chave]
          );
          if (rows.length === 0) continue;
          const { valor, tipo } = rows[0];
          if (valor && tipo !== 'api_key') {
            const encrypted = safeStorageService.encrypt(valor);
            await executeNonQuery(
              'UPDATE configuracoes SET valor = ?, tipo = ? WHERE chave = ?',
              [encrypted, 'api_key', chave]
            );
            migradas++;
          }
        }
        if (migradas > 0) {
          log.debug(`Migration v24: ${migradas} chave(s) IA migrada(s) para safeStorage`);
        }
      } else {
        log.warn('Migration v24: safeStorage indisponível, chaves IA mantidas sem criptografia');
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 24', error);
    }
  }

  // Migration versão 25: Adicionar coluna condicao na tabela secoes_template
  if (fromVersion < 25) {
    try {
      const cols = await executeQuery<{ name: string }>(
        'PRAGMA table_info(secoes_template)'
      );
      const hasCondicao = cols.some(c => c.name === 'condicao');

      if (!hasCondicao) {
        await executeNonQuery(
          'ALTER TABLE secoes_template ADD COLUMN condicao TEXT'
        );
        log.debug('Migration v25: Coluna condicao adicionada à tabela secoes_template');
      } else {
        log.debug('Migration v25: Coluna condicao já existe');
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 25', error);
      throw error;
    }
  }

  // Migration versão 27: Adicionar coluna repetir_titulo na tabela secoes_template
  if (fromVersion < 27) {
    try {
      const cols = await executeQuery<{ name: string }>(
        'PRAGMA table_info(secoes_template)'
      );
      const hasRepetirTitulo = cols.some(c => c.name === 'repetir_titulo');

      if (!hasRepetirTitulo) {
        await executeNonQuery(
          'ALTER TABLE secoes_template ADD COLUMN repetir_titulo TEXT'
        );
        log.debug('Migration v27: Coluna repetir_titulo adicionada à tabela secoes_template');
      } else {
        log.debug('Migration v27: Coluna repetir_titulo já existe');
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 27', error);
      throw error;
    }
  }

  // Migration versão 26: Adicionar coluna repetir_para na tabela secoes_template
  if (fromVersion < 26) {
    try {
      const cols = await executeQuery<{ name: string }>(
        'PRAGMA table_info(secoes_template)'
      );
      const hasRepetirPara = cols.some(c => c.name === 'repetir_para');

      if (!hasRepetirPara) {
        await executeNonQuery(
          'ALTER TABLE secoes_template ADD COLUMN repetir_para TEXT'
        );
        log.debug('Migration v26: Coluna repetir_para adicionada à tabela secoes_template');
      } else {
        log.debug('Migration v26: Coluna repetir_para já existe');
      }
    } catch (error) {
      log.error('Erro ao aplicar migration versão 26', error);
      throw error;
    }
  }

  // Migration versão 28: Adicionar coluna parent_id na tabela secoes_template
  if (fromVersion < 28) {
    try {
      const cols = await executeQuery<{ name: string }>(
        'PRAGMA table_info(secoes_template)'
      );
      const hasParentId = cols.some(c => c.name === 'parent_id');

      if (!hasParentId) {
        await executeNonQuery(
          'ALTER TABLE secoes_template ADD COLUMN parent_id TEXT REFERENCES secoes_template(id) ON DELETE SET NULL'
        );
        log.debug('Migration v28: Coluna parent_id adicionada à tabela secoes_template');
      } else {
        log.debug('Migration v28: Coluna parent_id já existe');
      }

      await executeNonQuery(
        'CREATE INDEX IF NOT EXISTS idx_secoes_template_parent ON secoes_template(parent_id)'
      );
    } catch (error) {
      log.error('Erro ao aplicar migration versão 28', error);
      throw error;
    }
  }

  // Migration versão 29: persistir metadados das imagens do painel de ilustrações
  if (fromVersion < 29) {
    try {
      await migrarTabelaImagensLaudoLegada();
      log.debug('Migration v29: armazenamento organizado das imagens dos laudos criado');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 29', error);
      throw error;
    }
  }

  // Migration versão 30: converter a tabela legada de imagens para o armazenamento por arquivo
  if (fromVersion < 30) {
    try {
      await migrarTabelaImagensLaudoLegada();
      log.debug('Migration v30: estrutura de imagens validada');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 30', error);
      throw error;
    }
  }

  // Migration versão 31: atualizar marcadores periciais do template padrão B-602
  if (fromVersion < 31) {
    try {
      const [tabelaSecoesTemplate] = await executeQuery<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'secoes_template'"
      );

      if (!tabelaSecoesTemplate) {
        log.debug('Migration v31: tabela secoes_template ausente; atualização do template B-602 ignorada');
        return;
      }

      const secoes = await executeQuery<{ id: string; conteudo: string | null }>(`
        SELECT st.id, st.conteudo
        FROM secoes_template st
        JOIN templates t ON t.id = st.template_id
        JOIN tipos_exame te ON te.id = t.tipo_exame_id
        WHERE t.nome = ? AND te.codigo = ? AND st.nome = ? AND st.repetir_para = ?
      `, ['Laudo padrão B602', 'B-602', 'DAS ARMAS', 'armas']);

      let atualizadas = 0;
      for (const secao of secoes) {
        const conteudoAtual = secao.conteudo || '';
        const conteudoAtualizado = atualizarMarcadoresTemplateB602(conteudoAtual);
        if (conteudoAtualizado === conteudoAtual) continue;

        await executeNonQuery(
          'UPDATE secoes_template SET conteudo = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [conteudoAtualizado, secao.id],
        );
        atualizadas += 1;
      }

      log.debug(`Migration v31: ${atualizadas} seção(ões) do template padrão B-602 atualizada(s)`);
    } catch (error) {
      log.error('Erro ao aplicar migration versão 31 do template B-602', error);
      throw error;
    }
  }

  // Migration versão 32: metadados e índices de templates integrados
  if (fromVersion < 32) {
    try {
      const colunasTemplates = await executeQuery<{ name: string }>('PRAGMA table_info(templates)');
      const nomesTemplates = new Set(colunasTemplates.map(coluna => coluna.name));
      const novasColunasTemplates = [
        ['origem', "TEXT NOT NULL DEFAULT 'usuario'"],
        ['chave_integrada', 'TEXT'],
        ['versao_integrada', 'INTEGER'],
        ['checksum_integrado', 'TEXT'],
        ['disponivel_novos_laudos', 'INTEGER NOT NULL DEFAULT 1'],
        ['derivado_de_chave', 'TEXT'],
      ] as const;
      for (const [nome, definicao] of novasColunasTemplates) {
        if (!nomesTemplates.has(nome)) await executeNonQuery(`ALTER TABLE templates ADD COLUMN ${nome} ${definicao}`);
      }

      const colunasSecoes = await executeQuery<{ name: string }>('PRAGMA table_info(secoes_template)');
      const nomesSecoes = new Set(colunasSecoes.map(coluna => coluna.name));
      const novasColunasSecoes = [
        ['condicao', 'TEXT'],
        ['repetir_para', 'TEXT'],
        ['repetir_titulo', 'TEXT'],
        ['chave_integrada', 'TEXT'],
      ] as const;
      for (const [nome, definicao] of novasColunasSecoes) {
        if (!nomesSecoes.has(nome)) await executeNonQuery(`ALTER TABLE secoes_template ADD COLUMN ${nome} ${definicao}`);
      }

      await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_secoes_template_template ON secoes_template(template_id)');
      await executeNonQuery('CREATE INDEX IF NOT EXISTS idx_templates_tipo_disponivel ON templates(tipo_exame_id, disponivel_novos_laudos)');
      await executeNonQuery('CREATE UNIQUE INDEX IF NOT EXISTS idx_templates_integrados_chave_versao ON templates(chave_integrada, versao_integrada) WHERE chave_integrada IS NOT NULL');
      await executeNonQuery('CREATE UNIQUE INDEX IF NOT EXISTS idx_secoes_integradas_template_chave ON secoes_template(template_id, chave_integrada) WHERE chave_integrada IS NOT NULL');
      log.debug('Migration v32: suporte a templates integrados criado');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 32', error);
      throw error;
    }
  }

  // Migration versão 33: reparar a tabela de configurações ausente em bancos v32
  if (fromVersion < 33) {
    try {
      await criarTabelaConfiguracoes();
      log.debug('Migration v33: tabela configuracoes validada');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 33', error);
      throw error;
    }
  }

  // Migration versão 34: reconciliar bancos legados cuja versão registrada não corresponde ao schema físico
  if (fromVersion < 34) {
    try {
      const reparos = await reconciliarSchemaFisico();
      log.debug('Migration v34: schema físico reconciliado', { reparos });
    } catch (error) {
      log.error('Erro ao aplicar migration versão 34', error);
      throw error;
    }
  }

  // Migration versão 35: definir cabeçalho inicial sem substituir personalizações existentes
  if (fromVersion < 35) {
    try {
      await executeNonQuery(
        `INSERT OR IGNORE INTO configuracoes (chave, valor, tipo, descricao) VALUES (?, ?, 'html', ?)`,
        ['cabecalho_laudo', CABECALHO_PRIMEIRA_PAGINA_PADRAO, 'Cabeçalho da primeira página'],
      );
      log.debug('Migration v35: cabeçalho padrão da primeira página garantido');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 35', error);
      throw error;
    }
  }

  // Migration versão 36: definir cabeçalho das páginas sem substituir personalizações existentes
  if (fromVersion < 36) {
    try {
      await executeNonQuery(
        `INSERT OR IGNORE INTO configuracoes (chave, valor, tipo, descricao) VALUES (?, ?, 'html', ?)`,
        ['cabecalho_paginas', CABECALHO_TODAS_PAGINAS_PADRAO, 'Cabeçalho de todas as páginas com contador de folhas'],
      );
      log.debug('Migration v36: cabeçalho padrão das páginas garantido');
    } catch (error) {
      log.error('Erro ao aplicar migration versão 36', error);
      throw error;
    }
  }

  if (fromVersion < 37) {
    await executeNonQuery(`
      CREATE TABLE IF NOT EXISTS projeteis_personalizados (
        id TEXT PRIMARY KEY,
        calibre TEXT NOT NULL,
        tipo TEXT NOT NULL,
        massa_gramas REAL NOT NULL CHECK (massa_gramas > 0),
        diametro_min_mm REAL,
        diametro_max_mm REAL,
        comprimento_min_mm REAL,
        comprimento_max_mm REAL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (diametro_min_mm IS NULL OR diametro_max_mm IS NULL OR diametro_min_mm <= diametro_max_mm),
        CHECK (comprimento_min_mm IS NULL OR comprimento_max_mm IS NULL OR comprimento_min_mm <= comprimento_max_mm)
      )
    `);
  }

  if (fromVersion < 38) {
    const colunasProjetil = await executeQuery<{ name: string }>('PRAGMA table_info(projeteis_personalizados)');
    const nomesColunasProjetil = new Set(colunasProjetil.map(coluna => coluna.name));
    if (!nomesColunasProjetil.has('calibre_real_mm')) {
      await executeNonQuery('ALTER TABLE projeteis_personalizados ADD COLUMN calibre_real_mm REAL');
    }
    if (!nomesColunasProjetil.has('altura_maxima_mm')) {
      await executeNonQuery('ALTER TABLE projeteis_personalizados ADD COLUMN altura_maxima_mm REAL');
    }
    await executeNonQuery(`UPDATE projeteis_personalizados
      SET calibre_real_mm = CASE WHEN diametro_min_mm = diametro_max_mm THEN diametro_min_mm ELSE NULL END,
          altura_maxima_mm = CASE WHEN comprimento_min_mm = comprimento_max_mm THEN comprimento_min_mm ELSE NULL END`);
  }

  if (fromVersion < 39) {
    const removidos = await withTransaction(async () => {
      const contagem = await executeQuery<{ total: number }>('SELECT COUNT(*) AS total FROM projeteis_personalizados');
      await executeNonQuery('DROP TABLE projeteis_personalizados');
      await executeNonQuery(`
        CREATE TABLE projeteis_personalizados (
          id TEXT PRIMARY KEY,
          calibre TEXT NOT NULL,
          tipo TEXT NOT NULL,
          massa_gramas REAL NOT NULL CHECK (massa_gramas > 0),
          calibre_real_mm REAL CHECK (calibre_real_mm IS NULL OR calibre_real_mm > 0),
          altura_maxima_mm REAL CHECK (altura_maxima_mm IS NULL OR altura_maxima_mm > 0),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          CHECK (calibre_real_mm IS NOT NULL OR altura_maxima_mm IS NOT NULL)
        )
      `);
      return contagem[0]?.total ?? 0;
    });
    log.info('Migration v39: cadastros personalizados de projéteis removidos', { quantidade: removidos });
  }

  if (fromVersion < 40) {
    await garantirColuna('imagens_laudo', 'imagem_origem_id', 'TEXT');
    await garantirColuna('imagens_laudo', 'ajustes_json', 'TEXT');
    log.info('Migration v40: origem e ajustes de figuras editadas');
  }

  if (fromVersion < 41) {
    await garantirColuna('users', 'forma_tratamento', "TEXT NOT NULL DEFAULT 'masculino' CHECK (forma_tratamento IN ('masculino', 'feminino'))");
    log.info('Migration v41: forma de tratamento do perito');
  }

  if (fromVersion < 42) {
    await garantirColuna('secoes_template', 'ocultar_titulo', 'INTEGER NOT NULL DEFAULT 0 CHECK (ocultar_titulo IN (0, 1))');
    log.info('Migration v42: ocultação dos títulos de seções de template');
  }

  if (fromVersion < 43) {
    await garantirColuna('secoes_template', 'contar_na_numeracao', 'INTEGER NOT NULL DEFAULT 1 CHECK (contar_na_numeracao IN (0, 1))');
    log.info('Migration v43: participação das seções ocultas na numeração');
  }

  if (fromVersion < 44) {
    await garantirColuna('laudos', 'apresentacao_json', 'TEXT');
    await withTransaction(async () => {
      const laudos = await executeQuery<{ id: string; perito_id: string }>('SELECT id, perito_id FROM laudos WHERE apresentacao_json IS NULL');
      for (const laudo of laudos) {
        const apresentacao = await capturarApresentacaoLaudo(laudo.perito_id, true);
        await executeNonQuery('UPDATE laudos SET apresentacao_json = ? WHERE id = ? AND apresentacao_json IS NULL', [JSON.stringify(apresentacao), laudo.id]);
      }
    });
    log.info('Migration v44: cabeçalho e dados atuais do perito preservados por laudo; fechamento legado desativado. Dados históricos não armazenados não podem ser reconstruídos.');
  }

  if (fromVersion < 45) {
    // A v44 deve preservar os laudos legados antes da substituição dos padrões.
    await withTransaction(async () => {
      for (const [chave, valor, descricao] of [
        [CHAVE_CABECALHO_DOCUMENTO, JSON.stringify(CABECALHO_LAUDO_PADRAO), 'Cabeçalhos e ativação dos novos laudos'],
        [CHAVE_FECHAMENTO_LAUDO, JSON.stringify(FECHAMENTO_LAUDO_PADRAO), 'Fechamento dos novos laudos'],
      ]) {
        await executeNonQuery(
          `INSERT INTO configuracoes (chave, valor, tipo, descricao) VALUES (?, ?, 'json', ?)
           ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor, tipo = excluded.tipo,
             descricao = excluded.descricao, updated_at = CURRENT_TIMESTAMP`,
          [chave, valor, descricao],
        );
      }
    });
    log.info('Migration v45: padrões de cabeçalho e fechamento aplicados; apresentações dos laudos preservadas.');
  }

  if (fromVersion < 46) {
    await executeNonQuery(
      `INSERT INTO configuracoes (chave, valor, tipo, descricao) VALUES (?, ?, 'json', ?)
       ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor, tipo = excluded.tipo,
         descricao = excluded.descricao, updated_at = CURRENT_TIMESTAMP`,
      [CHAVE_MARGENS_PDF, JSON.stringify(MARGENS_PADRAO_PDF), 'Margens padrão para assinatura no GDL'],
    );
    log.info('Migration v46: margens padrão para assinatura no GDL aplicadas.');
  }

  if (fromVersion < 47) {
    await executeNonQuery(`
      UPDATE reps
      SET status = CASE
        WHEN EXISTS (SELECT 1 FROM laudos l WHERE l.rep_id = reps.id AND l.status = 'Em andamento') THEN 'Em Andamento'
        ELSE 'Concluído'
      END,
      updated_at = CURRENT_TIMESTAMP
      WHERE EXISTS (SELECT 1 FROM laudos l WHERE l.rep_id = reps.id)
        AND status <> CASE
          WHEN EXISTS (SELECT 1 FROM laudos l WHERE l.rep_id = reps.id AND l.status = 'Em andamento') THEN 'Em Andamento'
          ELSE 'Concluído'
        END
    `);
    log.info('Migration v47: status local das REPs com laudo reconciliado.');
  }

  if (fromVersion < 48) {
    await garantirColuna('imagens_laudo', 'temporaria_sessao', 'INTEGER NOT NULL DEFAULT 0');
    log.info('Migration v48: identificação das novas imagens para limpeza segura.');
  }

  if (fromVersion < 49) {
    await garantirLaudoUnicoPorRep();
    await migrarEstruturaIncorporadaLaudo();
    log.info('Migration v49: estrutura incorporada para laudos portáveis.');
  }

  if (fromVersion < 50) {
    await executeNonQuery('PRAGMA foreign_keys = OFF');
    try {
      await withTransaction(aplicarConstraintsV50);
    } finally {
      await executeNonQuery('PRAGMA foreign_keys = ON');
    }
    const violacoes = await executeQuery<unknown>('PRAGMA foreign_key_check');
    if (violacoes.length > 0) throw new Error('SCHEMA_INCOMPATIVEL: referências inválidas após migration v50.');
    log.info('Migration v50: datas civis, constraints e índices de desempenho aplicados.');
  }

  if (fromVersion < 51) {
    await withTransaction(normalizarTimestampsTecnicosV51);
    log.info('Migration v51: timestamps técnicos normalizados em UTC ISO 8601.');
  }

  if (fromVersion < 52) {
    await withTransaction(async () => {
      for (const [categoria, chaves] of [
        ['cat-solicitante', ['solicitante_nome', 'autoridade_solicitante_rep']],
        ['cat-local', ['local_fato', 'latitude', 'longitude', 'data_acionamento_local', 'data_chegada_local', 'data_saida_local']],
      ] as const) {
        // Só move quem ainda está no agrupamento original, preservando escolhas do usuário.
        await executeNonQuery(
          `UPDATE placeholders SET categoria_id = ?, updated_at = ?
           WHERE categoria_id = 'cat-rep' AND chave IN (${chaves.map(() => '?').join(', ')})
             AND EXISTS (SELECT 1 FROM categorias_placeholders WHERE id = ?)`,
          [categoria, new Date().toISOString(), ...chaves, categoria]
        );
      }
    });
    log.info('Migration v52: placeholders de solicitante e local reagrupados.');
  }

  log.debug(`Aplicadas migrations da versão ${fromVersion}`);
};

/**
 * Testa a conexão com o banco de dados
 */
const testDatabaseConnection = async (): Promise<void> => {
  try {
    const result = await executeQuery<{ test: number }>('SELECT 1 as test');
    if (result[0]?.test === 1) {
      log.debug('Teste de conexão com banco de dados: OK');
    } else {
      throw new Error('Teste de conexão falhou');
    }
  } catch (error) {
    log.error('Teste de conexão com banco de dados falhou', error);
    throw error;
  }
};
