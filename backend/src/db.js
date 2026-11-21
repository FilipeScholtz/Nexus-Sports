import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';

// Certificado da Aiven: em texto (MYSQL_CA, usado no Render) ou pelo caminho do arquivo (MYSQL_CA_ARQUIVO).
const certificado = () =>
  process.env.MYSQL_CA || (process.env.MYSQL_CA_ARQUIVO ? readFileSync(process.env.MYSQL_CA_ARQUIVO, 'utf8') : undefined);

// Banco MySQL (local no desenvolvimento, Aiven na homologação), configurado por URL:
// mysql://usuario:senha@host:porta/banco. Com certificado, a conexão usa SSL.
export async function abrirBanco(url = process.env.DATABASE_URL, { ca = certificado() } = {}) {
  if (!url) throw new Error('Defina DATABASE_URL (ex.: mysql://nexus:senha@localhost:3306/nexus_dev)');
  const endereco = new URL(url);
  endereco.searchParams.delete('ssl-mode'); // parâmetro da Aiven que o driver não reconhece
  const pool = mysql.createPool({
    uri: endereco.toString(),
    connectionLimit: 5,
    dateStrings: true, // DATETIME volta como texto "AAAA-MM-DD HH:MM:SS", no mesmo formato de antes
    decimalNumbers: true, // DECIMAL (coordenadas, somas) volta como número
    ssl: ca ? { ca, rejectUnauthorized: true } : undefined,
  });
  // Datas sempre em UTC, independentemente do fuso do servidor do banco.
  pool.pool.on('connection', (conexao) => conexao.query("SET time_zone = '+00:00'"));
  const db = envolver(pool);
  await criarEsquema(db);
  return db;
}

// Interface mínima usada pelas rotas: todas as consultas são assíncronas.
function envolver(pool) {
  return {
    async all(sql, params = []) {
      const [linhas] = await pool.query(sql, params);
      return linhas;
    },
    async get(sql, params = []) {
      return (await this.all(sql, params))[0];
    },
    async run(sql, params = []) {
      const [r] = await pool.query(sql, params);
      return { id: r.insertId, alteradas: r.affectedRows };
    },
    // Apaga todas as tabelas. Só permitido em bancos cujo nome contém "teste" (testes e benchmark).
    async apagarTudo() {
      const { banco } = await this.get('SELECT DATABASE() AS banco');
      if (!/teste/i.test(banco)) throw new Error(`Recusado: o banco "${banco}" não é de teste`);
      const conexao = await pool.getConnection();
      try {
        await conexao.query('SET FOREIGN_KEY_CHECKS = 0');
        for (const tabela of TABELAS.map((t) => t.nome).reverse()) await conexao.query(`DROP TABLE IF EXISTS ${tabela}`);
        await conexao.query('SET FOREIGN_KEY_CHECKS = 1');
      } finally {
        conexao.release();
      }
      await criarEsquema(this);
    },
    fechar: () => pool.end(),
  };
}

const OPCOES = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

// Esquema na ordem de criação (dependências antes). Tipos conforme o modelo de dados (Figura 2).
const TABELAS = [
  { nome: 'usuario', sql: `
    id INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    senha_hash VARCHAR(255) NOT NULL,
    data_nascimento DATE NOT NULL,
    compartilha_localizacao TINYINT(1) NOT NULL DEFAULT 0,
    lat_aprox DECIMAL(10,7),
    lng_aprox DECIMAL(10,7),
    bio VARCHAR(200),
    foto VARCHAR(40),
    perfil_publico TINYINT(1) NOT NULL DEFAULT 0,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP` },
  { nome: 'modalidade', sql: `
    id INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(50) NOT NULL UNIQUE` },
  { nome: 'usuario_modalidade', sql: `
    usuario_id INT NOT NULL,
    modalidade_id INT NOT NULL,
    PRIMARY KEY (usuario_id, modalidade_id),
    FOREIGN KEY (usuario_id) REFERENCES usuario(id),
    FOREIGN KEY (modalidade_id) REFERENCES modalidade(id)` },
  { nome: 'local_esportivo', sql: `
    id INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(150) NOT NULL UNIQUE,
    latitude DECIMAL(10,7) NOT NULL,
    longitude DECIMAL(10,7) NOT NULL,
    descricao TEXT` },
  { nome: 'local_modalidade', sql: `
    local_id INT NOT NULL,
    modalidade_id INT NOT NULL,
    PRIMARY KEY (local_id, modalidade_id),
    FOREIGN KEY (local_id) REFERENCES local_esportivo(id),
    FOREIGN KEY (modalidade_id) REFERENCES modalidade(id)` },
  { nome: 'grupo', sql: `
    id INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(60) NOT NULL,
    modalidade_id INT NOT NULL,
    local_id INT NOT NULL,
    criador_id INT NOT NULL,
    data_hora DATETIME NOT NULL,
    descricao VARCHAR(500),
    foto VARCHAR(40),
    cancelado TINYINT(1) NOT NULL DEFAULT 0,
    FOREIGN KEY (modalidade_id) REFERENCES modalidade(id),
    FOREIGN KEY (local_id) REFERENCES local_esportivo(id),
    FOREIGN KEY (criador_id) REFERENCES usuario(id)` },
  // Quem foi removido pelo organizador não pode voltar a entrar.
  { nome: 'grupo_removido', sql: `
    grupo_id INT NOT NULL,
    usuario_id INT NOT NULL,
    PRIMARY KEY (grupo_id, usuario_id),
    FOREIGN KEY (grupo_id) REFERENCES grupo(id),
    FOREIGN KEY (usuario_id) REFERENCES usuario(id)` },
  { nome: 'participante_grupo', sql: `
    grupo_id INT NOT NULL,
    usuario_id INT NOT NULL,
    PRIMARY KEY (grupo_id, usuario_id),
    FOREIGN KEY (grupo_id) REFERENCES grupo(id),
    FOREIGN KEY (usuario_id) REFERENCES usuario(id)` },
  { nome: 'bloqueio', sql: `
    bloqueador_id INT NOT NULL,
    bloqueado_id INT NOT NULL,
    PRIMARY KEY (bloqueador_id, bloqueado_id),
    FOREIGN KEY (bloqueador_id) REFERENCES usuario(id),
    FOREIGN KEY (bloqueado_id) REFERENCES usuario(id)` },
  { nome: 'mensagem', sql: `
    id INT AUTO_INCREMENT PRIMARY KEY,
    remetente_id INT NOT NULL,
    destinatario_id INT NOT NULL,
    texto VARCHAR(1000) NOT NULL,
    lida TINYINT(1) NOT NULL DEFAULT 0,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_mensagem_par (remetente_id, destinatario_id),
    FOREIGN KEY (remetente_id) REFERENCES usuario(id),
    FOREIGN KEY (destinatario_id) REFERENCES usuario(id)` },
  { nome: 'mensagem_grupo', sql: `
    id INT AUTO_INCREMENT PRIMARY KEY,
    grupo_id INT NOT NULL,
    remetente_id INT NOT NULL,
    texto VARCHAR(1000) NOT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_mensagem_grupo (grupo_id, id),
    FOREIGN KEY (grupo_id) REFERENCES grupo(id),
    FOREIGN KEY (remetente_id) REFERENCES usuario(id)` },
  // Por participante: a partir de qual mensagem enxerga o chat (quem entra depois não vê o
  // histórico anterior) e até qual já leu. Sem linha = vê tudo e não leu nada.
  { nome: 'chat_grupo_membro', sql: `
    grupo_id INT NOT NULL,
    usuario_id INT NOT NULL,
    desde_id INT NOT NULL DEFAULT 0,
    lida_id INT NOT NULL DEFAULT 0,
    PRIMARY KEY (grupo_id, usuario_id),
    FOREIGN KEY (grupo_id) REFERENCES grupo(id),
    FOREIGN KEY (usuario_id) REFERENCES usuario(id)` },
  // Versão das sessões: trocar ou redefinir a senha incrementa e invalida tokens antigos.
  { nome: 'sessao_versao', sql: `
    usuario_id INT PRIMARY KEY,
    versao INT NOT NULL DEFAULT 0,
    FOREIGN KEY (usuario_id) REFERENCES usuario(id)` },
  // Códigos de recuperação de senha (guardados com hash, válidos por 15 minutos).
  { nome: 'recuperacao_senha', sql: `
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT NOT NULL,
    codigo_hash VARCHAR(255) NOT NULL,
    expira_em BIGINT NOT NULL,
    tentativas INT NOT NULL DEFAULT 0,
    usado TINYINT(1) NOT NULL DEFAULT 0,
    FOREIGN KEY (usuario_id) REFERENCES usuario(id)` },
  { nome: 'denuncia', sql: `
    id INT AUTO_INCREMENT PRIMARY KEY,
    denunciante_id INT NOT NULL,
    denunciado_id INT NOT NULL,
    motivo VARCHAR(500) NOT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (denunciante_id) REFERENCES usuario(id),
    FOREIGN KEY (denunciado_id) REFERENCES usuario(id)` },
  // Fotos (perfis e grupos) guardadas no próprio banco: o disco do servidor de homologação é temporário.
  { nome: 'foto', sql: `
    nome VARCHAR(40) PRIMARY KEY,
    dados MEDIUMBLOB NOT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP` },
];

async function criarEsquema(db) {
  for (const { nome, sql } of TABELAS) {
    await db.run(`CREATE TABLE IF NOT EXISTS ${nome} (${sql}) ${OPCOES}`);
  }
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
    ['Corrida', 'Futebol', 'Basquete', 'Beach Tennis']],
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
export async function popularBase(db) {
  for (const m of MODALIDADES) await db.run('INSERT IGNORE INTO modalidade (nome) VALUES (?)', [m]);
  for (const [nome, latitude, longitude, descricao, modalidades] of LOCAIS) {
    await db.run(
      `INSERT INTO local_esportivo (nome, latitude, longitude, descricao) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE latitude = VALUES(latitude), longitude = VALUES(longitude), descricao = VALUES(descricao)`,
      [nome, latitude, longitude, descricao]
    );
    const { id } = await db.get('SELECT id FROM local_esportivo WHERE nome = ?', [nome]);
    for (const m of modalidades) {
      await db.run(
        'INSERT IGNORE INTO local_modalidade (local_id, modalidade_id) SELECT ?, id FROM modalidade WHERE nome = ?',
        [id, m]
      );
    }
  }
}
