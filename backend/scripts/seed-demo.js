// Popula o banco com dados de demonstração para o uso do app e o teste de usabilidade.
// Uso: node scripts/seed-demo.js   (centro opcional via DEMO_LAT e DEMO_LNG)
// Senha de todos os usuários de demonstração: demo12345
import { abrirBanco, inserirLocal, popularBase } from '../src/db.js';
import { hashSenha } from '../src/app.js';
import { aproximarCoordenada } from '../src/geo.js';

const db = abrirBanco(process.env.DB_ARQUIVO || 'dados.sqlite');
popularBase(db);

const CENTRO = {
  lat: Number(process.env.DEMO_LAT) || -30.0346,
  lng: Number(process.env.DEMO_LNG) || -51.2177,
};
const RAIO_GRAUS = 0.036; // ~4 km

if (db.prepare("SELECT 1 FROM usuario WHERE email = 'demo1@nexus.test'").get()) {
  console.log('Dados de demonstração já existem; nada foi alterado.');
  process.exit(0);
}

const locais = [
  ['Parque Germânia', -30.0267, -51.1621, 'Pista de caminhada e quadras poliesportivas',
    ['Corrida', 'Futebol', 'Basquete']],
  ['Jardim Botânico', -30.0507, -51.1766, 'Trilhas para caminhada e corrida leve', ['Corrida']],
  ['Usina do Gasômetro', -30.0339, -51.2414, 'Orla com espaço para corrida e ciclismo', ['Corrida', 'Ciclismo']],
  ['Parque Marechal Mascarenhas de Moraes', -30.0071, -51.1458, 'Quadras e campo de futebol', ['Futebol', 'Vôlei']],
  ['Praça da Encol', -30.0327, -51.1848, 'Quadras de vôlei de areia e basquete', ['Vôlei', 'Basquete']],
  ['Parque Ararigboia', -30.0577, -51.2049, 'Pista de caminhada e quadras', ['Corrida', 'Tênis']],
];
locais.forEach((l) => inserirLocal(db, ...l));

const nomes = [
  'Ana Souza', 'Bruno Lima', 'Carla Mendes', 'Diego Rocha', 'Elisa Prado',
  'Fábio Nunes', 'Gabriela Reis', 'Henrique Alves', 'Isabela Costa', 'João Pedro',
  'Larissa Melo', 'Marcelo Dias', 'Natália Freitas', 'Otávio Ramos', 'Paula Martins',
];
const bios = [
  'Corro 5 km de manhã cedo, ritmo tranquilo.',
  'Futebol aos sábados, jogo de zagueiro.',
  'Vôlei de praia e de quadra. Bora completar o time!',
  'Pedal no fim de semana pela orla.',
  'Tênis nível intermediário, procuro parceiro para treinar.',
];
const senha = hashSenha('demo12345');
// A cada 4 usuários, 1 mantém o perfil privado (padrão), para demonstrar a diferença.
const insUsuario = db.prepare(
  `INSERT INTO usuario (nome, email, senha_hash, data_nascimento, compartilha_localizacao, lat_aprox, lng_aprox, bio, perfil_publico)
   VALUES (?, ?, ?, '1995-06-15', 1, ?, ?, ?, ?)`
);
const insMod = db.prepare('INSERT INTO usuario_modalidade (usuario_id, modalidade_id) VALUES (?, ?)');
const ids = nomes.map((nome, i) => {
  const a = aproximarCoordenada(
    CENTRO.lat + (Math.random() * 2 - 1) * RAIO_GRAUS,
    CENTRO.lng + (Math.random() * 2 - 1) * RAIO_GRAUS
  );
  const publico = i % 4 === 3 ? 0 : 1;
  const id = Number(
    insUsuario.run(nome, `demo${i + 1}@nexus.test`, senha, a.lat, a.lng, bios[i % bios.length], publico).lastInsertRowid
  );
  // 1 a 3 modalidades por usuário, garantindo todas as 6 representadas.
  const mods = new Set([1 + (i % 6), 1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]);
  [...mods].slice(0, 1 + (i % 3)).forEach((m) => insMod.run(id, m));
  return id;
});

const grupos = [
  ['Corrida na Redenção', 1, 1, ids[0], '2026-11-07T07:00'],
  ['Futebol de sábado', 2, 3, ids[1], '2026-11-08T16:00'],
  ['Vôlei na Encol', 3, 9, ids[2], '2026-11-10T18:30'],
];
const insGrupo = db.prepare(
  'INSERT INTO grupo (nome, modalidade_id, local_id, criador_id, data_hora) VALUES (?, ?, ?, ?, ?)'
);
const insPart = db.prepare('INSERT INTO participante_grupo (grupo_id, usuario_id) VALUES (?, ?)');
grupos.forEach((g, i) => {
  const gid = Number(insGrupo.run(...g).lastInsertRowid);
  insPart.run(gid, g[3]);
  insPart.run(gid, ids[3 + i]);
});

console.log(`Demonstração criada: ${locais.length} locais, ${ids.length} praticantes e ${grupos.length} grupos.`);
console.log(`Centro: ${CENTRO.lat}, ${CENTRO.lng} | Login: demo1@nexus.test ... demo15@nexus.test / demo12345`);
