// Popula o banco (DATABASE_URL) com praticantes e grupos de demonstração; os locais vêm do catálogo em db.js.
// Uso: npm run seed:demo   (centro opcional via DEMO_LAT e DEMO_LNG)
// Senha de todos os usuários de demonstração: demo12345
import { abrirBanco, MODALIDADES, popularBase } from '../src/db.js';
import { hashSenha } from '../src/app.js';
import { aproximarCoordenada } from '../src/geo.js';

const db = await abrirBanco();
await popularBase(db);

const CENTRO = {
  lat: Number(process.env.DEMO_LAT) || -30.0346,
  lng: Number(process.env.DEMO_LNG) || -51.2177,
};
const RAIO_GRAUS = 0.036; // ~4 km

if (await db.get("SELECT 1 FROM usuario WHERE email = 'demo1@nexus.test'")) {
  console.log('Dados de demonstração já existem; nada foi alterado.');
  await db.fechar();
  process.exit(0);
}

const idLocal = async (nome) => (await db.get('SELECT id FROM local_esportivo WHERE nome = ?', [nome])).id;
const idModalidade = async (nome) => (await db.get('SELECT id FROM modalidade WHERE nome = ?', [nome])).id;
const idsModalidades = [];
for (const m of MODALIDADES) idsModalidades.push(await idModalidade(m));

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
const ids = [];
for (const [i, nome] of nomes.entries()) {
  const a = aproximarCoordenada(
    CENTRO.lat + (Math.random() * 2 - 1) * RAIO_GRAUS,
    CENTRO.lng + (Math.random() * 2 - 1) * RAIO_GRAUS
  );
  // A cada 4 usuários, 1 mantém o perfil privado (padrão), para demonstrar a diferença.
  const publico = i % 4 === 3 ? 0 : 1;
  const { id } = await db.run(
    `INSERT INTO usuario (nome, email, senha_hash, data_nascimento, compartilha_localizacao, lat_aprox, lng_aprox, bio, perfil_publico)
     VALUES (?, ?, ?, '1995-06-15', 1, ?, ?, ?, ?)`,
    [nome, `demo${i + 1}@nexus.test`, senha, a.lat, a.lng, bios[i % bios.length], publico]
  );
  // 1 a 3 modalidades por usuário, garantindo todas representadas.
  const sortear = () => idsModalidades[Math.floor(Math.random() * idsModalidades.length)];
  const mods = new Set([idsModalidades[i % idsModalidades.length], sortear(), sortear()]);
  for (const m of [...mods].slice(0, 1 + (i % 3))) {
    await db.run('INSERT INTO usuario_modalidade (usuario_id, modalidade_id) VALUES (?, ?)', [id, m]);
  }
  ids.push(id);
}

const grupos = [
  ['Corrida na Redenção', 'Corrida', 'Parque Farroupilha (Redenção)', ids[0], '2026-12-05 07:00:00'],
  ['Futebol de sábado', 'Futebol', 'Parque Marinha do Brasil', ids[1], '2026-12-06 16:00:00'],
  ['Vôlei na Encol', 'Vôlei', 'Praça da Encol', ids[2], '2026-12-08 18:30:00'],
  ['Session no IAPI', 'Skate', 'IAPI Skate Park', ids[4], '2026-12-07 15:00:00'],
  ['Beach tennis no Germânia', 'Beach Tennis', 'Parque Germânia', ids[5], '2026-12-09 19:00:00'],
];
for (const [i, [nome, modalidade, local, criador, dataHora]] of grupos.entries()) {
  const { id } = await db.run(
    'INSERT INTO grupo (nome, modalidade_id, local_id, criador_id, data_hora) VALUES (?, ?, ?, ?, ?)',
    [nome, await idModalidade(modalidade), await idLocal(local), criador, dataHora]
  );
  await db.run('INSERT INTO participante_grupo (grupo_id, usuario_id) VALUES (?, ?), (?, ?)', [id, criador, id, ids[6 + i]]);
}

console.log(`Demonstração criada: ${ids.length} praticantes e ${grupos.length} grupos.`);
console.log(`Centro: ${CENTRO.lat}, ${CENTRO.lng} | Login: demo1@nexus.test ... demo15@nexus.test / demo12345`);
await db.fechar();
