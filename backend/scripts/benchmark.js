// Mede o tempo de resposta do endpoint de proximidade com N usuários simulados.
// Usa o banco de testes (DATABASE_URL_TESTE), que é apagado e recriado.
// Uso: npm run bench -- [usuarios] [requisicoes]
import { abrirBanco, popularBase } from '../src/db.js';
import { criarApp } from '../src/app.js';
import { aproximarCoordenada } from '../src/geo.js';

const N = Number(process.argv[2]) || 500;
const REQ = Number(process.argv[3]) || 200;

const db = await abrirBanco(process.env.DATABASE_URL_TESTE);
await db.apagarTudo();
await popularBase(db);
const servidor = criarApp(db, { limitarRequisicoes: false }).listen(0);
const base = `http://localhost:${servidor.address().port}`;

for (let i = 0; i < N; i++) {
  const a = aproximarCoordenada(-30.1 + Math.random() * 0.15, -51.3 + Math.random() * 0.15);
  const { id } = await db.run(
    `INSERT INTO usuario (nome, email, senha_hash, data_nascimento, compartilha_localizacao, lat_aprox, lng_aprox)
     VALUES (?, ?, 'x:x', '1995-01-01', 1, ?, ?)`,
    [`U${i}`, `u${i}@sim.com`, a.lat, a.lng]
  );
  await db.run('INSERT INTO usuario_modalidade (usuario_id, modalidade_id) VALUES (?, ?)', [id, 1 + (i % 6)]);
}

const post = (c, b) =>
  fetch(base + c, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
await post('/auth/cadastro', { nome: 'Bench', email: 'bench@sim.com', senha: 'senha1234', data_nascimento: '1990-01-01' });
const { token } = await (await post('/auth/login', { email: 'bench@sim.com', senha: 'senha1234' })).json();
await fetch(base + '/me/localizacao', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ consentimento: true, lat: -30.0346, lng: -51.2177 }),
});

const tempos = [];
for (let i = 0; i < REQ; i++) {
  const t0 = performance.now();
  const r = await fetch(base + '/usuarios/proximos?raio_m=5000', { headers: { Authorization: `Bearer ${token}` } });
  await r.json();
  tempos.push(performance.now() - t0);
}
tempos.sort((a, b) => a - b);
const pct = (p) => tempos[Math.min(tempos.length - 1, Math.floor((p / 100) * tempos.length))];
const media = tempos.reduce((s, t) => s + t, 0) / tempos.length;

console.log(`Usuários simulados: ${N} | Requisições: ${REQ}`);
console.log(`Média: ${media.toFixed(1)} ms | P50: ${pct(50).toFixed(1)} ms | P95: ${pct(95).toFixed(1)} ms | Máx: ${tempos.at(-1).toFixed(1)} ms`);
servidor.close();
await db.fechar();
