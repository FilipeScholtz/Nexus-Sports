// Popula o banco com praticantes e grupos de demonstração (os locais vêm do catálogo em db.js).
// Uso: node scripts/seed-demo.js   (centro opcional via DEMO_LAT e DEMO_LNG)
// Senha de todos os usuários de demonstração: demo12345
import { abrirBanco, MODALIDADES, popularBase } from '../src/db.js';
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

const idLocal = (nome) => db.prepare('SELECT id FROM local_esportivo WHERE nome = ?').get(nome).id;
const idModalidade = (nome) => db.prepare('SELECT id FROM modalidade WHERE nome = ?').get(nome).id;
const idsModalidades = MODALIDADES.map(idModalidade);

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
  // 1 a 3 modalidades por usuário, garantindo todas representadas.
  const sortear = () => idsModalidades[Math.floor(Math.random() * idsModalidades.length)];
  const mods = new Set([idsModalidades[i % idsModalidades.length], sortear(), sortear()]);
  [...mods].slice(0, 1 + (i % 3)).forEach((m) => insMod.run(id, m));
  return id;
});

const grupos = [
  ['Corrida na Redenção', idModalidade('Corrida'), idLocal('Parque Farroupilha (Redenção)'), ids[0], '2026-11-07T07:00'],
  ['Futebol de sábado', idModalidade('Futebol'), idLocal('Parque Marinha do Brasil'), ids[1], '2026-11-08T16:00'],
  ['Vôlei na Encol', idModalidade('Vôlei'), idLocal('Praça da Encol'), ids[2], '2026-11-10T18:30'],
  ['Session no IAPI', idModalidade('Skate'), idLocal('IAPI Skate Park'), ids[4], '2026-11-09T15:00'],
  ['Beach tennis no Germânia', idModalidade('Beach Tennis'), idLocal('Parque Germânia'), ids[5], '2026-11-11T19:00'],
];
const insGrupo = db.prepare(
  'INSERT INTO grupo (nome, modalidade_id, local_id, criador_id, data_hora) VALUES (?, ?, ?, ?, ?)'
);
const insPart = db.prepare('INSERT INTO participante_grupo (grupo_id, usuario_id) VALUES (?, ?)');
grupos.forEach((g, i) => {
  const gid = Number(insGrupo.run(...g).lastInsertRowid);
  insPart.run(gid, g[3]);
  insPart.run(gid, ids[6 + i]);
});

console.log(`Demonstração criada: ${ids.length} praticantes e ${grupos.length} grupos.`);
console.log(`Centro: ${CENTRO.lat}, ${CENTRO.lng} | Login: demo1@nexus.test ... demo15@nexus.test / demo12345`);
