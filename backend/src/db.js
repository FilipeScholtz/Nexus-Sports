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

export const MODALIDADES = ['Corrida', 'Futebol', 'Vôlei', 'Tênis', 'Basquete', 'Ciclismo', 'Skate', 'Beach Tennis'];

// Catálogo de espaços esportivos públicos de Porto Alegre (coordenadas aproximadas).
// Skate e beach tennis conforme notícias da Prefeitura e do Central do Skate (out/2026).
export const LOCAIS = [
  ['Parque Farroupilha (Redenção)', -30.0346, -51.2177, 'Parque urbano com pista de corrida e quadras',
    ['Corrida', 'Futebol', 'Vôlei', 'Basquete']],
  ['Orla do Guaíba', -30.0453, -51.2336,
    'Calçadão para corrida e ciclismo; no Trecho 3, pista de skate e quadras de areia',
    ['Corrida', 'Ciclismo', 'Skate', 'Beach Tennis']],
  ['Parque Marinha do Brasil', -30.0511, -51.2262, 'Pista de corrida, quadras, ciclovia e pista de skate',
    ['Corrida', 'Futebol', 'Tênis', 'Ciclismo', 'Skate']],
  ['Parque Moinhos de Vento (Parcão)', -30.0261, -51.2023,
    'Pista de caminhada e quadras de beach tennis (agendamento pelo 156+POA)', ['Corrida', 'Beach Tennis']],
  ['Parque Germânia', -30.0267, -51.1621, 'Pista de caminhada, quadras poliesportivas e de beach tennis',
    ['Corrida', 'Futebol', 'Basquete', 'Beach Tennis','Tênis']],
  ['Jardim Botânico', -30.0507, -51.1766, 'Trilhas para caminhada e corrida leve', ['Corrida']],
  ['Usina do Gasômetro', -30.0339, -51.2414, 'Orla com espaço para corrida e ciclismo', ['Corrida', 'Ciclismo']],
  ['Parque Marechal Mascarenhas de Moraes', -30.0071, -51.1458, 'Quadras, campo de futebol e quadras de beach tennis',
    ['Futebol', 'Vôlei', 'Beach Tennis']],
  ['Praça da Encol', -30.0327, -51.1848, 'Quadras de vôlei de areia e basquete', ['Vôlei', 'Basquete']],
  ['Parque Ararigboia', -30.0577, -51.2049, 'Pista de caminhada, quadras e quadra de beach tennis',
    ['Corrida', 'Tênis', 'Beach Tennis']],
  ['IAPI Skate Park', -30.0178, -51.1798, 'Pista pública de skate na Praça Frederico Arnaldo Ballvé', ['Skate']],
];

// Garante modalidades e locais do catálogo. Pode rodar a cada início do servidor:
// cria o que falta (pelo nome), atualiza dados do local e completa as modalidades associadas.
export function popularBase(db) {
  const insMod = db.prepare('INSERT OR IGNORE INTO modalidade (nome) VALUES (?)');
  MODALIDADES.forEach((m) => insMod.run(m));

  const buscar = db.prepare('SELECT id FROM local_esportivo WHERE nome = ?');
  const atualizar = db.prepare('UPDATE local_esportivo SET latitude = ?, longitude = ?, descricao = ? WHERE id = ?');
  const inserir = db.prepare('INSERT INTO local_esportivo (nome, latitude, longitude, descricao) VALUES (?, ?, ?, ?)');
  const associar = db.prepare(
    `INSERT OR IGNORE INTO local_modalidade (local_id, modalidade_id)
     SELECT ?, id FROM modalidade WHERE nome = ?`
  );
  for (const [nome, latitude, longitude, descricao, modalidades] of LOCAIS) {
    const existente = buscar.get(nome);
    let id;
    if (existente) {
      id = existente.id;
      atualizar.run(latitude, longitude, descricao, id);
    } else {
      id = Number(inserir.run(nome, latitude, longitude, descricao).lastInsertRowid);
    }
    modalidades.forEach((m) => associar.run(id, m));
  }
}
