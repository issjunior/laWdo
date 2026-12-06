-- DDL de um banco criado pelo app na versão 14 do schema.

CREATE TABLE schema_version (
        id INTEGER PRIMARY KEY,
        version INTEGER NOT NULL,
        applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

CREATE TABLE users (
        id TEXT PRIMARY KEY,
        nome TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        matricula TEXT,
        telefone TEXT,
        cargo TEXT,
        lotacao TEXT,
        username TEXT NOT NULL UNIQUE,
        senha_hash TEXT NOT NULL,
        ativo BOOLEAN DEFAULT 1,
        data_criacao DATETIME DEFAULT CURRENT_TIMESTAMP,
        data_atualizacao DATETIME DEFAULT CURRENT_TIMESTAMP
      );

CREATE TABLE solicitantes (
        id TEXT PRIMARY KEY,
        nome TEXT NOT NULL,
        tipo TEXT NOT NULL,
        endereco TEXT,
        telefone TEXT,
        email TEXT,
        ativo BOOLEAN DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

CREATE TABLE tipos_exame (
        id TEXT PRIMARY KEY,
        nome TEXT NOT NULL,
        descricao TEXT,
        template_padrao TEXT,
        codigo TEXT NOT NULL DEFAULT '' UNIQUE,
        eh_local INTEGER NOT NULL DEFAULT 0,
        ativo INTEGER NOT NULL DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

CREATE TABLE reps (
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
        nome_envolvido TEXT,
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
      );

CREATE TABLE laudos (
        id TEXT PRIMARY KEY,
        rep_id TEXT NOT NULL UNIQUE,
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
        FOREIGN KEY (rep_id) REFERENCES reps(id),
        FOREIGN KEY (perito_id) REFERENCES users(id),
        FOREIGN KEY (template_id) REFERENCES templates(id)
      );

CREATE TABLE imagens_laudo (
        id TEXT PRIMARY KEY,
        laudo_id TEXT NOT NULL,
        caminho TEXT NOT NULL,
        legenda TEXT NOT NULL,
        numero_figura INTEGER NOT NULL,
        sequencia INTEGER NOT NULL DEFAULT 0,
        latitude REAL,
        longitude REAL,
        data_captura DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (laudo_id) REFERENCES laudos(id)
      );

CREATE TABLE placeholders (
        id TEXT PRIMARY KEY,
        chave TEXT NOT NULL UNIQUE,
        valor TEXT NOT NULL,
        descricao TEXT,
        categoria TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

CREATE TABLE logs_auditoria (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        usuario_id TEXT,
        acao TEXT NOT NULL,
        entidade TEXT NOT NULL,
        entidade_id TEXT,
        detalhes TEXT,
        ip_address TEXT,
        user_agent TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

CREATE TABLE templates (
        id TEXT PRIMARY KEY,
        tipo_exame_id TEXT,
        nome TEXT NOT NULL,
        descricao TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (tipo_exame_id) REFERENCES tipos_exame(id)
      );

CREATE TABLE secoes_template (
        id TEXT PRIMARY KEY,
        template_id TEXT NOT NULL,
        nome TEXT NOT NULL,
        ordem INTEGER NOT NULL DEFAULT 0,
        conteudo TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
      );

CREATE INDEX idx_reps_status ON reps(status);

CREATE INDEX idx_reps_solicitante ON reps(solicitante_id);

CREATE INDEX idx_laudos_status ON laudos(status);

CREATE INDEX idx_laudos_rep ON laudos(rep_id);

CREATE INDEX idx_imagens_laudo ON imagens_laudo(laudo_id);

CREATE INDEX idx_logs_auditoria_usuario ON logs_auditoria(usuario_id);

CREATE INDEX idx_logs_auditoria_created ON logs_auditoria(created_at);
