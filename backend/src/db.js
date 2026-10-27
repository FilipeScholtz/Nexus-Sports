import { DatabaseSync } from 'node:sqlite';

// Banco do protótipo: SQLite (o alvo de produção previsto é MySQL, com o mesmo modelo).
export function abrirBanco(arquivo = ':memory:') {
  const db = new DatabaseSync(arquivo);
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS usuario (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      data_nascimento TEXT NOT NULL,
      compartilha_localizacao INTEGER NOT NULL DEFAULT 0,
      lat_aprox REAL,
      lng_aprox REAL,
      bio TEXT,
      foto TEXT,
      perfil_publico INTEGER NOT NULL DEFAULT 0,
      criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS modalidade (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS usuario_modalidade (
      usuario_id INTEGER NOT NULL REFERENCES usuario(id),
      modalidade_id INTEGER NOT NULL REFERENCES modalidade(id),
      PRIMARY KEY (usuario_id, modalidade_id)
    );

    CREATE TABLE IF NOT EXISTS local_esportivo (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      descricao TEXT
    );

    CREATE TABLE IF NOT EXISTS local_modalidade (
      local_id INTEGER NOT NULL REFERENCES local_esportivo(id),
      modalidade_id INTEGER NOT NULL REFERENCES modalidade(id),
      PRIMARY KEY (local_id, modalidade_id)
    );

    CREATE TABLE IF NOT EXISTS grupo (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      modalidade_id INTEGER NOT NULL REFERENCES modalidade(id),
      local_id INTEGER NOT NULL REFERENCES local_esportivo(id),
      criador_id INTEGER NOT NULL REFERENCES usuario(id),
      data_hora TEXT NOT NULL,
      descricao TEXT,
      foto TEXT,
      cancelado INTEGER NOT NULL DEFAULT 0
    );

    -- Quem foi removido pelo organizador não pode voltar a entrar.
    CREATE TABLE IF NOT EXISTS grupo_removido (
      grupo_id INTEGER NOT NULL REFERENCES grupo(id),
      usuario_id INTEGER NOT NULL REFERENCES usuario(id),
      PRIMARY KEY (grupo_id, usuario_id)
    );

    CREATE TABLE IF NOT EXISTS participante_grupo (
      grupo_id INTEGER NOT NULL REFERENCES grupo(id),
      usuario_id INTEGER NOT NULL REFERENCES usuario(id),
      PRIMARY KEY (grupo_id, usuario_id)
    );

    CREATE TABLE IF NOT EXISTS bloqueio (
      bloqueador_id INTEGER NOT NULL REFERENCES usuario(id),
      bloqueado_id INTEGER NOT NULL REFERENCES usuario(id),
      PRIMARY KEY (bloqueador_id, bloqueado_id)
    );

    CREATE TABLE IF NOT EXISTS mensagem (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      remetente_id INTEGER NOT NULL REFERENCES usuario(id),
      destinatario_id INTEGER NOT NULL REFERENCES usuario(id),
      texto TEXT NOT NULL,
      lida INTEGER NOT NULL DEFAULT 0,
      criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_mensagem_par ON mensagem (remetente_id, destinatario_id);

    CREATE TABLE IF NOT EXISTS mensagem_grupo (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      grupo_id INTEGER NOT NULL REFERENCES grupo(id),
      remetente_id INTEGER NOT NULL REFERENCES usuario(id),
      texto TEXT NOT NULL,
      criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_mensagem_grupo ON mensagem_grupo (grupo_id, id);

    -- Por participante: a partir de qual mensagem enxerga o chat (quem entra depois não vê o
    -- histórico anterior) e até qual já leu. Sem linha = vê tudo e não leu nada.
    CREATE TABLE IF NOT EXISTS chat_grupo_membro (
      grupo_id INTEGER NOT NULL REFERENCES grupo(id),
      usuario_id INTEGER NOT NULL REFERENCES usuario(id),
      desde_id INTEGER NOT NULL DEFAULT 0,
      lida_id INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (grupo_id, usuario_id)
    );

    -- Versão das sessões: trocar ou redefinir a senha incrementa e invalida tokens antigos.
    CREATE TABLE IF NOT EXISTS sessao_versao (
      usuario_id INTEGER PRIMARY KEY REFERENCES usuario(id),
      versao INTEGER NOT NULL DEFAULT 0
    );

    -- Códigos de recuperação de senha (guardados com hash, válidos por 15 minutos).
    CREATE TABLE IF NOT EXISTS recuperacao_senha (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL REFERENCES usuario(id),
      codigo_hash TEXT NOT NULL,
      expira_em INTEGER NOT NULL,
      tentativas INTEGER NOT NULL DEFAULT 0,
      usado INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS denuncia (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      denunciante_id INTEGER NOT NULL REFERENCES usuario(id),
      denunciado_id INTEGER NOT NULL REFERENCES usuario(id),
      motivo TEXT NOT NULL,
      criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  return db;
}

// Dados iniciais: modalidades e locais de exemplo em Porto Alegre (coordenadas aproximadas).
export function popularBase(db) {
  const modalidades = ['Corrida', 'Futebol', 'Vôlei', 'Tênis', 'Basquete', 'Ciclismo'];
  const insMod = db.prepare('INSERT OR IGNORE INTO modalidade (nome) VALUES (?)');
  modalidades.forEach((m) => insMod.run(m));

  const locais = [
    ['Parque Farroupilha (Redenção)', -30.0346, -51.2177, 'Parque urbano com pista de corrida e quadras',
      ['Corrida', 'Futebol', 'Vôlei', 'Basquete']],
    ['Orla do Guaíba', -30.0453, -51.2336, 'Calçadão para corrida e ciclismo', ['Corrida', 'Ciclismo']],
    ['Parque Marinha do Brasil', -30.0511, -51.2262, 'Pista de corrida, quadras e ciclovia',
      ['Corrida', 'Futebol', 'Tênis', 'Ciclismo']],
    ['Parque Moinhos de Vento (Parcão)', -30.0261, -51.2023, 'Pista de caminhada e áreas abertas', ['Corrida']],
  ];
  if (db.prepare('SELECT COUNT(*) AS n FROM local_esportivo').get().n === 0) {
    locais.forEach((l) => inserirLocal(db, ...l));
  }
}

// Insere um local esportivo e associa as modalidades que ele comporta (pelo nome).
export function inserirLocal(db, nome, latitude, longitude, descricao, modalidades = []) {
  const id = Number(
    db.prepare('INSERT INTO local_esportivo (nome, latitude, longitude, descricao) VALUES (?, ?, ?, ?)')
      .run(nome, latitude, longitude, descricao).lastInsertRowid
  );
  const ins = db.prepare(
    `INSERT INTO local_modalidade (local_id, modalidade_id)
     SELECT ?, id FROM modalidade WHERE nome = ?`
  );
  modalidades.forEach((m) => ins.run(id, m));
  return id;
}
