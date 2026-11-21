import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrirBanco, popularBase } from '../src/db.js';
import { criarApp } from '../src/app.js';
import { haversine, aproximarCoordenada } from '../src/geo.js';

// Os testes usam um banco MySQL próprio (DATABASE_URL_TESTE), apagado e recriado a cada execução.
let servidor, base, db;
const emailsEnviados = [];

before(async () => {
  db = await abrirBanco(process.env.DATABASE_URL_TESTE);
  await db.apagarTudo();
  await popularBase(db);
  servidor = criarApp(db, {
    enviarEmail: (para, assunto, texto) => emailsEnviados.push({ para, assunto, texto }),
    limitarRequisicoes: false,
  }).listen(0);
  base = `http://localhost:${servidor.address().port}`;
});
after(async () => {
  servidor.close();
  await db.fechar();
});

async function req(metodo, caminho, corpo, token) {
  const r = await fetch(base + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  return { status: r.status, corpo: await r.json() };
}

async function novoUsuario(nome, nasc = '1998-05-10') {
  const email = `${nome.toLowerCase()}@teste.com`;
  const c = await req('POST', '/auth/cadastro', { nome, email, senha: 'senha1234', data_nascimento: nasc });
  const l = await req('POST', '/auth/login', { email, senha: 'senha1234' });
  return { id: c.corpo.id, token: l.corpo.token };
}

// Pontos de referência (Porto Alegre)
const CENTRO = { lat: -30.0346, lng: -51.2177 };

test('CT01 cadastro de adulto válido retorna 201', async () => {
  const r = await req('POST', '/auth/cadastro', { nome: 'Ana', email: 'ana@teste.com', senha: 'senha1234', data_nascimento: '1995-03-02' });
  assert.equal(r.status, 201);
});

test('CT02 cadastro de menor de 18 anos é recusado (403)', async () => {
  const r = await req('POST', '/auth/cadastro', { nome: 'Menor', email: 'menor@teste.com', senha: 'senha1234', data_nascimento: '2015-01-01' });
  assert.equal(r.status, 403);
});

test('CT03 e-mail duplicado retorna 409', async () => {
  const r = await req('POST', '/auth/cadastro', { nome: 'Ana2', email: 'ana@teste.com', senha: 'senha1234', data_nascimento: '1995-03-02' });
  assert.equal(r.status, 409);
});

test('CT04 login com senha errada retorna 401 e com senha correta retorna token', async () => {
  const ruim = await req('POST', '/auth/login', { email: 'ana@teste.com', senha: 'errada123' });
  assert.equal(ruim.status, 401);
  const bom = await req('POST', '/auth/login', { email: 'ana@teste.com', senha: 'senha1234' });
  assert.equal(bom.status, 200);
  assert.ok(bom.corpo.token);
});

test('CT05 rota protegida sem token retorna 401', async () => {
  const r = await req('GET', '/modalidades');
  assert.equal(r.status, 401);
});

test('CT06 senha não é armazenada em texto puro', async () => {
  const u = await db.get("SELECT senha_hash FROM usuario WHERE email = 'ana@teste.com'");
  assert.notEqual(u.senha_hash, 'senha1234');
  assert.ok(u.senha_hash.includes(':'));
});

test('CT07 sem consentimento, ver próximos é negado (403)', async () => {
  const u = await novoUsuario('Bruno');
  const r = await req('GET', '/usuarios/proximos', null, u.token);
  assert.equal(r.status, 403);
});

test('CT08 coordenada exata não é persistida, apenas a aproximada', async () => {
  const u = await novoUsuario('Carla');
  const exata = { lat: -30.034612, lng: -51.217791 };
  const r = await req('PUT', '/me/localizacao', { consentimento: true, ...exata }, u.token);
  assert.equal(r.status, 200);
  const linha = await db.get('SELECT lat_aprox, lng_aprox FROM usuario WHERE id = ?', [u.id]);
  assert.notEqual(linha.lat_aprox, exata.lat);
  assert.notEqual(linha.lng_aprox, exata.lng);
  const erro = haversine(exata.lat, exata.lng, linha.lat_aprox, linha.lng_aprox);
  assert.ok(erro <= 400, `erro de aproximação ${erro.toFixed(0)} m excede 400 m`);
});

test('CT09 revogar consentimento apaga a localização armazenada', async () => {
  const u = await novoUsuario('Diego');
  await req('PUT', '/me/localizacao', { consentimento: true, ...CENTRO }, u.token);
  await req('PUT', '/me/localizacao', { consentimento: false }, u.token);
  const l = await db.get('SELECT compartilha_localizacao, lat_aprox, lng_aprox FROM usuario WHERE id = ?', [u.id]);
  assert.equal(l.compartilha_localizacao, 0);
  assert.equal(l.lat_aprox, null);
  assert.equal(l.lng_aprox, null);
});

test('CT10 locais retornam ordenados por distância e respeitam o raio', async () => {
  const u = await novoUsuario('Elisa');
  const r = await req('GET', `/locais?lat=${CENTRO.lat}&lng=${CENTRO.lng}&raio_m=3000`, null, u.token);
  assert.equal(r.status, 200);
  assert.ok(r.corpo.length >= 1);
  assert.ok(r.corpo.every((l) => l.distancia_m <= 3000));
  const ds = r.corpo.map((l) => l.distancia_m);
  assert.deepEqual(ds, [...ds].sort((a, b) => a - b));
});

test('CT11 próximos: resposta traz faixa de distância e nenhuma coordenada', async () => {
  const a = await novoUsuario('Fabio');
  const b = await novoUsuario('Gabi');
  await req('PUT', '/me/modalidades', { modalidades: [1] }, b.token);
  await req('PUT', '/me/localizacao', { consentimento: true, lat: -30.0346, lng: -51.2177 }, a.token);
  await req('PUT', '/me/localizacao', { consentimento: true, lat: -30.0400, lng: -51.2200 }, b.token);
  const r = await req('GET', '/usuarios/proximos?raio_m=5000', null, a.token);
  assert.equal(r.status, 200);
  const achado = r.corpo.find((x) => x.id === b.id);
  assert.ok(achado, 'Gabi deveria aparecer');
  assert.match(achado.distancia, /km/);
  const texto = JSON.stringify(achado);
  assert.ok(!/lat|lng|latitude|longitude/i.test(texto), 'resposta não pode expor coordenadas');
});

test('CT12 filtro por modalidade só retorna praticantes da modalidade', async () => {
  const a = await novoUsuario('Hugo');
  const b = await novoUsuario('Iris');
  const c = await novoUsuario('Joao');
  await req('PUT', '/me/modalidades', { modalidades: [1] }, b.token); // Corrida
  await req('PUT', '/me/modalidades', { modalidades: [2] }, c.token); // Futebol
  for (const u of [a, b, c]) await req('PUT', '/me/localizacao', { consentimento: true, ...CENTRO }, u.token);
  const r = await req('GET', '/usuarios/proximos?modalidade_id=1', null, a.token);
  const ids = r.corpo.map((x) => x.id);
  assert.ok(ids.includes(b.id));
  assert.ok(!ids.includes(c.id));
});

test('CT13 usuário bloqueado deixa de aparecer nos dois sentidos', async () => {
  const a = await novoUsuario('Kleber');
  const b = await novoUsuario('Lara');
  for (const u of [a, b]) await req('PUT', '/me/localizacao', { consentimento: true, ...CENTRO }, u.token);
  assert.ok((await req('GET', '/usuarios/proximos', null, a.token)).corpo.some((x) => x.id === b.id));
  await req('POST', '/bloqueios', { usuario_id: b.id }, a.token);
  assert.ok(!(await req('GET', '/usuarios/proximos', null, a.token)).corpo.some((x) => x.id === b.id));
  assert.ok(!(await req('GET', '/usuarios/proximos', null, b.token)).corpo.some((x) => x.id === a.id));
});

test('CT14 denúncia exige motivo e é registrada', async () => {
  const a = await novoUsuario('Marcos');
  const b = await novoUsuario('Nina');
  const sem = await req('POST', '/denuncias', { usuario_id: b.id }, a.token);
  assert.equal(sem.status, 400);
  const com = await req('POST', '/denuncias', { usuario_id: b.id, motivo: 'Comportamento inadequado' }, a.token);
  assert.equal(com.status, 201);
});

test('CT15 criar grupo e entrar em grupo; entrada duplicada retorna 409', async () => {
  const a = await novoUsuario('Otavio');
  const b = await novoUsuario('Paula');
  const g = await req('POST', '/grupos', { nome: 'Corrida das 7h', modalidade_id: 1, local_id: 1, data_hora: '2026-10-20T07:00' }, a.token);
  assert.equal(g.status, 201);
  const entrou = await req('POST', `/grupos/${g.corpo.id}/entrar`, null, b.token);
  assert.equal(entrou.status, 201);
  const dup = await req('POST', `/grupos/${g.corpo.id}/entrar`, null, b.token);
  assert.equal(dup.status, 409);
  const lista = await req('GET', '/grupos?modalidade_id=1', null, b.token);
  assert.equal(lista.corpo.find((x) => x.id === g.corpo.id).participantes, 2);
});

test('CT16 criador do grupo que bloqueou o usuário impede a entrada (403)', async () => {
  const a = await novoUsuario('Quirino');
  const b = await novoUsuario('Rita');
  const g = await req('POST', '/grupos', { nome: 'Vôlei', modalidade_id: 3, local_id: 2, data_hora: '2026-10-21T18:00' }, a.token);
  await req('POST', '/bloqueios', { usuario_id: b.id }, a.token);
  const r = await req('POST', `/grupos/${g.corpo.id}/entrar`, null, b.token);
  assert.equal(r.status, 403);
});

test('CT17 aproximação de coordenada: erro máximo na grade é inferior a 400 m (amostra de 1000 pontos)', () => {
  let max = 0;
  for (let i = 0; i < 1000; i++) {
    const lat = -30.1 + Math.random() * 0.15;
    const lng = -51.3 + Math.random() * 0.15;
    const a = aproximarCoordenada(lat, lng);
    max = Math.max(max, haversine(lat, lng, a.lat, a.lng));
  }
  assert.ok(max < 400, `erro máximo observado: ${max.toFixed(0)} m`);
});

test('CT18 perfil próprio traz modalidades e consentimento, sem coordenadas', async () => {
  const u = await novoUsuario('Sofia');
  await req('PUT', '/me/modalidades', { modalidades: [1, 3] }, u.token);
  await req('PUT', '/me/localizacao', { consentimento: true, ...CENTRO }, u.token);
  const r = await req('GET', '/me', null, u.token);
  assert.equal(r.status, 200);
  assert.equal(r.corpo.nome, 'Sofia');
  assert.equal(r.corpo.compartilha_localizacao, true);
  assert.deepEqual(r.corpo.modalidades.map((m) => m.id).sort(), [1, 3]);
  assert.ok(!/lat|lng|latitude|longitude|senha/i.test(JSON.stringify(r.corpo)), 'perfil não pode expor coordenadas nem senha');
});

test('CT19 lista de grupos indica se o usuário já participa', async () => {
  const a = await novoUsuario('Tiago');
  const b = await novoUsuario('Ursula');
  const g = await req('POST', '/grupos', { nome: 'Basquete', modalidade_id: 5, local_id: 3, data_hora: '2026-10-22T19:00' }, a.token);
  const doGrupo = async (token) => (await req('GET', '/grupos', null, token)).corpo.find((x) => x.id === g.corpo.id);
  assert.equal((await doGrupo(a.token)).participando, true);
  assert.equal((await doGrupo(b.token)).participando, false);
  await req('POST', `/grupos/${g.corpo.id}/entrar`, null, b.token);
  assert.equal((await doGrupo(b.token)).participando, true);
});

test('CT20 locais filtrados por modalidade trazem apenas os que comportam o esporte', async () => {
  const u = await novoUsuario('Vitor');
  const todos = await req('GET', `/locais?lat=${CENTRO.lat}&lng=${CENTRO.lng}&raio_m=20000`, null, u.token);
  assert.ok(todos.corpo.every((l) => Array.isArray(l.modalidades)));
  const tenis = await req('GET', `/locais?lat=${CENTRO.lat}&lng=${CENTRO.lng}&raio_m=20000&modalidades=4`, null, u.token);
  assert.equal(tenis.status, 200);
  assert.ok(tenis.corpo.length >= 1);
  assert.ok(tenis.corpo.length < todos.corpo.length);
  assert.ok(tenis.corpo.every((l) => l.modalidades.some((m) => m.id === 4)));
});

test('CT21 próximos com lista de modalidades retorna quem tem ao menos uma em comum', async () => {
  const a = await novoUsuario('Wagner');
  const b = await novoUsuario('Xenia');
  const c = await novoUsuario('Yuri');
  const d = await novoUsuario('Zelia');
  await req('PUT', '/me/modalidades', { modalidades: [1] }, b.token); // Corrida
  await req('PUT', '/me/modalidades', { modalidades: [2] }, c.token); // Futebol
  await req('PUT', '/me/modalidades', { modalidades: [3] }, d.token); // Vôlei
  for (const u of [a, b, c, d]) await req('PUT', '/me/localizacao', { consentimento: true, ...CENTRO }, u.token);
  const r = await req('GET', '/usuarios/proximos?modalidades=1,2', null, a.token);
  const ids = r.corpo.map((x) => x.id);
  assert.ok(ids.includes(b.id));
  assert.ok(ids.includes(c.id));
  assert.ok(!ids.includes(d.id));
});

test('CT22 lista de grupos filtrada por lista de modalidades', async () => {
  const a = await novoUsuario('Alice');
  const tenis = await req('POST', '/grupos', { nome: 'Tênis', modalidade_id: 4, local_id: 3, data_hora: '2026-11-01T09:00' }, a.token);
  const ciclismo = await req('POST', '/grupos', { nome: 'Pedal', modalidade_id: 6, local_id: 2, data_hora: '2026-11-01T10:00' }, a.token);
  const r = await req('GET', '/grupos?modalidades=4,1', null, a.token);
  assert.equal(r.status, 200);
  const ids = r.corpo.map((g) => g.id);
  assert.ok(ids.includes(tenis.corpo.id));
  assert.ok(!ids.includes(ciclismo.corpo.id));
  assert.ok(r.corpo.every((g) => ['Tênis', 'Corrida'].includes(g.modalidade)));
});

// Grupo de teste: a cria, b entra, c fica de fora.
async function grupoComParticipante(sufixo) {
  const a = await novoUsuario(`Dono${sufixo}`);
  const b = await novoUsuario(`Membro${sufixo}`);
  const c = await novoUsuario(`Fora${sufixo}`);
  const g = await req('POST', '/grupos', { nome: `Grupo ${sufixo}`, modalidade_id: 2, local_id: 1, data_hora: '2026-12-01T10:00' }, a.token);
  await req('POST', `/grupos/${g.corpo.id}/entrar`, null, b.token);
  return { a, b, c, id: g.corpo.id };
}

const JPEG_FALSO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]).toString('base64');

test('CT23 detalhe do grupo: participantes visíveis apenas para quem participa', async () => {
  const { a, b, c, id } = await grupoComParticipante('A');
  const dono = await req('GET', `/grupos/${id}`, null, a.token);
  assert.equal(dono.status, 200);
  assert.equal(dono.corpo.eh_organizador, true);
  assert.equal(dono.corpo.participantes.length, 2);
  const membro = await req('GET', `/grupos/${id}`, null, b.token);
  assert.ok(membro.corpo.participantes.some((p) => p.id === a.id && p.organizador));
  const fora = await req('GET', `/grupos/${id}`, null, c.token);
  assert.equal(fora.corpo.participantes, null);
  assert.equal(fora.corpo.total_participantes, 2);
  assert.equal(fora.corpo.criador.id, a.id);
});

test('CT24 apenas o organizador edita nome e descrição', async () => {
  const { a, b, id } = await grupoComParticipante('B');
  const negado = await req('PUT', `/grupos/${id}`, { descricao: 'Invasão' }, b.token);
  assert.equal(negado.status, 403);
  const ok = await req('PUT', `/grupos/${id}`, { descricao: 'Levem água' }, a.token);
  assert.equal(ok.status, 200);
  assert.equal((await req('GET', `/grupos/${id}`, null, b.token)).corpo.descricao, 'Levem água');
});

test('CT25 foto do grupo: só JPEG, só o organizador, nome aleatório e sem acesso a outros arquivos', async () => {
  const { a, b, id } = await grupoComParticipante('C');
  assert.equal((await req('PUT', `/grupos/${id}/foto`, { imagem: JPEG_FALSO }, b.token)).status, 403);
  assert.equal((await req('PUT', `/grupos/${id}/foto`, { imagem: Buffer.from('texto').toString('base64') }, a.token)).status, 400);
  const ok = await req('PUT', `/grupos/${id}/foto`, { imagem: JPEG_FALSO }, a.token);
  assert.equal(ok.status, 200);
  assert.match(ok.corpo.foto, /^grupo-[0-9a-f]{24}\.jpg$/);
  const foto = await fetch(`${base}/fotos/${ok.corpo.foto}`);
  assert.equal(foto.status, 200);
  assert.match(foto.headers.get('content-type'), /image\/jpeg/);
  for (const invalido of ['..%2Fdados.sqlite', 'grupo-123.jpg', 'grupo-000000000000000000000000.jpg']) {
    assert.equal((await fetch(`${base}/fotos/${invalido}`)).status, 404, invalido);
  }
});

test('CT26 organizador remove participante, que não pode voltar; outros não removem', async () => {
  const { a, b, c, id } = await grupoComParticipante('D');
  assert.equal((await req('DELETE', `/grupos/${id}/participantes/${a.id}`, null, b.token)).status, 403);
  const removido = await req('DELETE', `/grupos/${id}/participantes/${b.id}`, null, a.token);
  assert.equal(removido.status, 200);
  assert.equal((await req('POST', `/grupos/${id}/entrar`, null, b.token)).status, 403);
  assert.equal((await req('POST', `/grupos/${id}/entrar`, null, c.token)).status, 201);
});

test('CT27 participante sai do grupo; organizador não pode sair', async () => {
  const { a, b, id } = await grupoComParticipante('E');
  assert.equal((await req('DELETE', `/grupos/${id}/participantes/${b.id}`, null, b.token)).status, 200);
  assert.equal((await req('GET', `/grupos/${id}`, null, a.token)).corpo.total_participantes, 1);
  assert.equal((await req('POST', `/grupos/${id}/entrar`, null, b.token)).status, 201);
  assert.equal((await req('DELETE', `/grupos/${id}/participantes/${a.id}`, null, a.token)).status, 400);
});

test('CT28 grupo cancelado: ninguém entra e some da lista de quem não participa', async () => {
  const { a, b, c, id } = await grupoComParticipante('F');
  assert.equal((await req('POST', `/grupos/${id}/cancelar`, null, b.token)).status, 403);
  assert.equal((await req('POST', `/grupos/${id}/cancelar`, null, a.token)).status, 200);
  assert.equal((await req('POST', `/grupos/${id}/entrar`, null, c.token)).status, 409);
  assert.ok(!(await req('GET', '/grupos', null, c.token)).corpo.some((g) => g.id === id));
  const doMembro = (await req('GET', '/grupos', null, b.token)).corpo.find((g) => g.id === id);
  assert.equal(doMembro.cancelado, true);
});

test('CT29 perfil nasce privado; usuário edita nome, bio e visibilidade', async () => {
  const u = await novoUsuario('Bianca');
  assert.equal((await req('GET', '/me', null, u.token)).corpo.perfil_publico, false);
  assert.equal((await req('PUT', '/me/perfil', { bio: 'x'.repeat(201) }, u.token)).status, 400);
  assert.equal((await req('PUT', '/me/perfil', { perfil_publico: 'sim' }, u.token)).status, 400);
  const ok = await req('PUT', '/me/perfil', { bio: 'Futebol aos sábados', perfil_publico: true }, u.token);
  assert.equal(ok.status, 200);
  const me = (await req('GET', '/me', null, u.token)).corpo;
  assert.equal(me.bio, 'Futebol aos sábados');
  assert.equal(me.perfil_publico, true);
});

test('CT30 foto de perfil aceita apenas JPEG', async () => {
  const u = await novoUsuario('Caio');
  assert.equal((await req('PUT', '/me/foto', { imagem: Buffer.from('gif').toString('base64') }, u.token)).status, 400);
  const ok = await req('PUT', '/me/foto', { imagem: JPEG_FALSO }, u.token);
  assert.equal(ok.status, 200);
  assert.match(ok.corpo.foto, /^perfil-[0-9a-f]{24}\.jpg$/);
  assert.equal((await req('GET', '/me', null, u.token)).corpo.foto, ok.corpo.foto);
});

test('CT31 perfil privado expõe apenas o nome; público expõe bio, foto e esportes', async () => {
  const a = await novoUsuario('Davi');
  const b = await novoUsuario('Eva');
  await req('PUT', '/me/modalidades', { modalidades: [1] }, b.token);
  await req('PUT', '/me/perfil', { bio: 'Corro de manhã' }, b.token);
  await req('PUT', '/me/foto', { imagem: JPEG_FALSO }, b.token);
  const privado = (await req('GET', `/usuarios/${b.id}`, null, a.token)).corpo;
  assert.equal(privado.nome, 'Eva');
  assert.equal(privado.bio, null);
  assert.equal(privado.foto, null);
  assert.deepEqual(privado.modalidades, []);
  await req('PUT', '/me/perfil', { perfil_publico: true }, b.token);
  const publico = (await req('GET', `/usuarios/${b.id}`, null, a.token)).corpo;
  assert.equal(publico.bio, 'Corro de manhã');
  assert.ok(publico.foto);
  assert.equal(publico.modalidades[0].nome, 'Corrida');
});

test('CT32 perfil: bloqueio esconde o perfil e contato só com quem está próximo ou em grupo', async () => {
  const a = await novoUsuario('Fred');
  const b = await novoUsuario('Gil');
  const c = await novoUsuario('Hana');
  assert.equal((await req('GET', `/usuarios/${b.id}`, null, a.token)).corpo.pode_conversar, false);
  for (const u of [a, b]) await req('PUT', '/me/localizacao', { consentimento: true, ...CENTRO }, u.token);
  const perfilB = (await req('GET', `/usuarios/${b.id}`, null, a.token)).corpo;
  assert.equal(perfilB.pode_conversar, true);
  assert.match(perfilB.distancia, /km/);
  const g = await req('POST', '/grupos', { nome: 'Juntos', modalidade_id: 1, local_id: 1, data_hora: '2026-12-02T08:00' }, a.token);
  await req('POST', `/grupos/${g.corpo.id}/entrar`, null, c.token);
  assert.equal((await req('GET', `/usuarios/${c.id}`, null, a.token)).corpo.pode_conversar, true);
  await req('POST', '/bloqueios', { usuario_id: a.id }, b.token);
  assert.equal((await req('GET', `/usuarios/${b.id}`, null, a.token)).status, 404);
  assert.equal((await req('GET', `/usuarios/${a.id}`, null, b.token)).status, 404);
});

test('CT33 próximos: perfil privado não exibe esportes nem foto, mas o filtro continua valendo', async () => {
  const a = await novoUsuario('Igor');
  const b = await novoUsuario('Julia');
  await req('PUT', '/me/modalidades', { modalidades: [6] }, b.token);
  for (const u of [a, b]) await req('PUT', '/me/localizacao', { consentimento: true, ...CENTRO }, u.token);
  const achado = (await req('GET', '/usuarios/proximos?modalidades=6', null, a.token)).corpo.find((x) => x.id === b.id);
  assert.ok(achado, 'Julia deveria aparecer no filtro de Ciclismo');
  assert.deepEqual(achado.modalidades, []);
  assert.equal(achado.foto, null);
});

// Dois usuários próximos (ambos compartilhando localização no centro).
async function parProximo(sufixo) {
  const a = await novoUsuario(`Remet${sufixo}`);
  const b = await novoUsuario(`Dest${sufixo}`);
  for (const u of [a, b]) await req('PUT', '/me/localizacao', { consentimento: true, ...CENTRO }, u.token);
  return { a, b };
}

test('CT34 mensagem entre próximos: enviada, listada nas conversas e marcada como lida', async () => {
  const { a, b } = await parProximo('A');
  const env = await req('POST', `/mensagens/${b.id}`, { texto: 'Bora jogar sábado?' }, a.token);
  assert.equal(env.status, 201);
  assert.equal((await req('GET', '/conversas/nao-lidas', null, b.token)).corpo.total, 1);
  const conversa = (await req('GET', '/conversas', null, b.token)).corpo.find((c) => c.contato.id === a.id);
  assert.equal(conversa.ultima.texto, 'Bora jogar sábado?');
  assert.equal(conversa.ultima.minha, false);
  assert.equal(conversa.nao_lidas, 1);
  const lidas = await req('GET', `/mensagens/${a.id}`, null, b.token);
  assert.equal(lidas.corpo.mensagens.length, 1);
  assert.equal(lidas.corpo.pode_enviar, true);
  assert.equal((await req('GET', '/conversas/nao-lidas', null, b.token)).corpo.total, 0);
});

test('CT35 regra de contato: sem proximidade nem grupo é negado; conversa iniciada continua', async () => {
  const a = await novoUsuario('Kiko');
  const b = await novoUsuario('Lia');
  assert.equal((await req('POST', `/mensagens/${b.id}`, { texto: 'Oi' }, a.token)).status, 403);
  for (const u of [a, b]) await req('PUT', '/me/localizacao', { consentimento: true, ...CENTRO }, u.token);
  assert.equal((await req('POST', `/mensagens/${b.id}`, { texto: 'Oi' }, a.token)).status, 201);
  await req('PUT', '/me/localizacao', { consentimento: false }, b.token);
  assert.equal((await req('POST', `/mensagens/${a.id}`, { texto: 'Oi! Tudo bem?' }, b.token)).status, 201);
});

test('CT36 bloqueio impede mensagens nos dois sentidos e esconde a conversa', async () => {
  const { a, b } = await parProximo('B');
  await req('POST', `/mensagens/${b.id}`, { texto: 'Olá' }, a.token);
  await req('POST', '/bloqueios', { usuario_id: a.id }, b.token);
  assert.equal((await req('POST', `/mensagens/${b.id}`, { texto: 'Oi?' }, a.token)).status, 403);
  assert.equal((await req('POST', `/mensagens/${a.id}`, { texto: 'Oi?' }, b.token)).status, 403);
  assert.ok(!(await req('GET', '/conversas', null, b.token)).corpo.some((c) => c.contato.id === a.id));
  assert.equal((await req('GET', `/mensagens/${a.id}`, null, b.token)).status, 404);
  assert.equal((await req('GET', '/conversas/nao-lidas', null, b.token)).corpo.total, 0);
});

test('CT37 mensagem vazia ou longa demais é recusada', async () => {
  const { a, b } = await parProximo('C');
  assert.equal((await req('POST', `/mensagens/${b.id}`, { texto: '   ' }, a.token)).status, 400);
  assert.equal((await req('POST', `/mensagens/${b.id}`, { texto: 'x'.repeat(1001) }, a.token)).status, 400);
  assert.equal((await req('POST', `/mensagens/${a.id}`, { texto: 'eu mesmo' }, a.token)).status, 404);
});

test('CT38 busca incremental: ?depois retorna só mensagens novas, em ordem', async () => {
  const { a, b } = await parProximo('D');
  const m1 = await req('POST', `/mensagens/${b.id}`, { texto: 'um' }, a.token);
  await req('POST', `/mensagens/${a.id}`, { texto: 'dois' }, b.token);
  await req('POST', `/mensagens/${b.id}`, { texto: 'três' }, a.token);
  const novas = (await req('GET', `/mensagens/${b.id}?depois=${m1.corpo.id}`, null, a.token)).corpo.mensagens;
  assert.deepEqual(novas.map((m) => m.texto), ['dois', 'três']);
  assert.deepEqual(novas.map((m) => m.minha), [false, true]);
});

const textosDoChat = async (grupoId, token) =>
  (await req('GET', `/grupos/${grupoId}/mensagens`, null, token)).corpo.mensagens.map((m) => m.texto);

test('CT39 chat do grupo: só participantes leem e escrevem; removido perde o acesso', async () => {
  const { a, b, c, id } = await grupoComParticipante('G');
  assert.equal((await req('POST', `/grupos/${id}/mensagens`, { texto: 'Quem leva a bola?' }, b.token)).status, 201);
  const doDono = (await req('GET', `/grupos/${id}/mensagens`, null, a.token)).corpo.mensagens;
  assert.equal(doDono[0].autor.id, b.id);
  assert.equal(doDono[0].minha, false);
  assert.equal((await req('GET', `/grupos/${id}/mensagens`, null, c.token)).status, 403);
  assert.equal((await req('POST', `/grupos/${id}/mensagens`, { texto: 'Oi' }, c.token)).status, 403);
  await req('DELETE', `/grupos/${id}/participantes/${b.id}`, null, a.token);
  assert.equal((await req('GET', `/grupos/${id}/mensagens`, null, b.token)).status, 403);
});

test('CT40 quem entra no grupo vê apenas as mensagens enviadas depois da entrada', async () => {
  const { a, c, id } = await grupoComParticipante('H');
  await req('POST', `/grupos/${id}/mensagens`, { texto: 'antes' }, a.token);
  await req('POST', `/grupos/${id}/entrar`, null, c.token);
  await req('POST', `/grupos/${id}/mensagens`, { texto: 'depois' }, a.token);
  assert.deepEqual(await textosDoChat(id, c.token), ['depois']);
  assert.deepEqual(await textosDoChat(id, a.token), ['antes', 'depois']);
});

test('CT41 membros com bloqueio entre si não veem as mensagens um do outro no grupo', async () => {
  const { a, b, c, id } = await grupoComParticipante('I');
  await req('POST', `/grupos/${id}/entrar`, null, c.token);
  await req('POST', '/bloqueios', { usuario_id: c.id }, b.token);
  await req('POST', `/grupos/${id}/mensagens`, { texto: 'do B' }, b.token);
  await req('POST', `/grupos/${id}/mensagens`, { texto: 'do C' }, c.token);
  assert.deepEqual(await textosDoChat(id, b.token), ['do B']);
  assert.deepEqual(await textosDoChat(id, c.token), ['do C']);
  assert.deepEqual(await textosDoChat(id, a.token), ['do B', 'do C']);
});

test('CT42 não lidas do grupo entram no total e zeram ao ler; grupo cancelado fica só leitura', async () => {
  const { a, b, id } = await grupoComParticipante('J');
  await req('POST', `/grupos/${id}/mensagens`, { texto: 'um' }, a.token);
  await req('POST', `/grupos/${id}/mensagens`, { texto: 'dois' }, a.token);
  assert.equal((await req('GET', '/conversas/nao-lidas', null, b.token)).corpo.total, 2);
  const chat = (await req('GET', '/conversas/grupos', null, b.token)).corpo.find((c) => c.grupo.id === id);
  assert.equal(chat.nao_lidas, 2);
  assert.equal(chat.ultima.texto, 'dois');
  assert.equal((await req('GET', `/grupos/${id}`, null, b.token)).corpo.chat_nao_lidas, 2);
  await req('GET', `/grupos/${id}/mensagens`, null, b.token);
  assert.equal((await req('GET', '/conversas/nao-lidas', null, b.token)).corpo.total, 0);
  await req('POST', `/grupos/${id}/cancelar`, null, a.token);
  assert.equal((await req('POST', `/grupos/${id}/mensagens`, { texto: 'e aí?' }, b.token)).status, 409);
  const leitura = await req('GET', `/grupos/${id}/mensagens`, null, b.token);
  assert.equal(leitura.status, 200);
  assert.equal(leitura.corpo.pode_enviar, false);
});

const login = async (email, senha) => (await req('POST', '/auth/login', { email, senha })).status;

// Pede o código de recuperação e devolve o código "enviado" por e-mail.
async function pedirCodigo(email) {
  const antes = emailsEnviados.length;
  const r = await req('POST', '/auth/esqueci-senha', { email });
  assert.equal(r.status, 200);
  return emailsEnviados.slice(antes).map((e) => e.texto.match(/\b(\d{6})\b/)[1])[0];
}

test('CT43 trocar senha exige a atual, encerra sessões antigas e mantém o aparelho atual', async () => {
  const u = await novoUsuario('Mauro');
  const outroAparelho = (await req('POST', '/auth/login', { email: 'mauro@teste.com', senha: 'senha1234' })).corpo.token;
  assert.equal((await req('PUT', '/me/senha', { senha_atual: 'errada123', nova_senha: 'novaSenha99' }, u.token)).status, 400);
  assert.equal((await req('PUT', '/me/senha', { senha_atual: 'senha1234', nova_senha: 'curta' }, u.token)).status, 400);
  const ok = await req('PUT', '/me/senha', { senha_atual: 'senha1234', nova_senha: 'novaSenha99' }, u.token);
  assert.equal(ok.status, 200);
  assert.equal((await req('GET', '/me', null, outroAparelho)).status, 401);
  assert.equal((await req('GET', '/me', null, ok.corpo.token)).status, 200);
  assert.equal(await login('mauro@teste.com', 'senha1234'), 401);
  assert.equal(await login('mauro@teste.com', 'novaSenha99'), 200);
});

test('CT44 esqueci a senha: mesma resposta para e-mail inexistente; código redefine uma única vez', async () => {
  const u = await novoUsuario('Nadia');
  const antes = emailsEnviados.length;
  const inexistente = await req('POST', '/auth/esqueci-senha', { email: 'ninguem@teste.com' });
  const existente = await req('POST', '/auth/esqueci-senha', { email: 'nadia@teste.com' });
  assert.deepEqual(inexistente.corpo, existente.corpo);
  assert.equal(emailsEnviados.length, antes + 1);
  const codigo = await pedirCodigo('nadia@teste.com');
  const errado = codigo === '000000' ? '111111' : '000000';
  assert.equal((await req('POST', '/auth/redefinir-senha', { email: 'nadia@teste.com', codigo: errado, nova_senha: 'outraSenha1' })).status, 400);
  assert.equal((await req('POST', '/auth/redefinir-senha', { email: 'nadia@teste.com', codigo, nova_senha: 'outraSenha1' })).status, 200);
  assert.equal(await login('nadia@teste.com', 'outraSenha1'), 200);
  assert.equal((await req('GET', '/me', null, u.token)).status, 401);
  assert.equal((await req('POST', '/auth/redefinir-senha', { email: 'nadia@teste.com', codigo, nova_senha: 'maisUma123' })).status, 400);
});

test('CT45 código de recuperação expirado é recusado', async () => {
  await novoUsuario('Olga');
  const codigo = await pedirCodigo('olga@teste.com');
  await db.run(
    "UPDATE recuperacao_senha r JOIN usuario u ON u.id = r.usuario_id SET r.expira_em = 0 WHERE u.email = 'olga@teste.com'"
  );
  assert.equal((await req('POST', '/auth/redefinir-senha', { email: 'olga@teste.com', codigo, nova_senha: 'novaSenha99' })).status, 400);
  assert.equal(await login('olga@teste.com', 'senha1234'), 200);
});

test('CT47 catálogo: 8 modalidades e locais de skate e beach tennis; reexecutar não duplica', async () => {
  const u = await novoUsuario('Quim');
  const nomes = (await req('GET', '/modalidades', null, u.token)).corpo.map((m) => m.nome);
  assert.equal(nomes.length, 8);
  assert.ok(nomes.includes('Skate') && nomes.includes('Beach Tennis'));
  const id = async (nome) => (await db.get('SELECT id FROM modalidade WHERE nome = ?', [nome])).id;
  const locaisDe = async (modalidade) =>
    (await req('GET', `/locais?lat=${CENTRO.lat}&lng=${CENTRO.lng}&raio_m=20000&modalidades=${await id(modalidade)}`, null, u.token))
      .corpo.map((l) => l.nome);
  const skate = await locaisDe('Skate');
  assert.ok(['IAPI Skate Park', 'Parque Marinha do Brasil', 'Orla do Guaíba'].every((n) => skate.includes(n)));
  assert.ok((await locaisDe('Beach Tennis')).includes('Parque Germânia'));
  const contar = async () => (await db.get('SELECT COUNT(*) AS n FROM local_esportivo')).n;
  const antes = await contar();
  await popularBase(db);
  assert.equal(await contar(), antes);
});

test('CT48 limite de requisições: excesso de pedidos de recuperação retorna 429', async () => {
  const comLimite = criarApp(db, { enviarEmail: () => {} }).listen(0);
  const url = `http://localhost:${comLimite.address().port}/auth/esqueci-senha`;
  const pedir = () => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":"x@teste.com"}' });
  try {
    for (let i = 0; i < 10; i++) assert.equal((await pedir()).status, 200);
    assert.equal((await pedir()).status, 429);
  } finally {
    comLimite.close();
  }
});

test('CT49 rota de saúde responde sem autenticação', async () => {
  const r = await req('GET', '/saude');
  assert.equal(r.status, 200);
  assert.equal(r.corpo.ok, true);
});

test('CT46 após 5 tentativas erradas, nem o código correto é aceito', async () => {
  await novoUsuario('Pietra');
  const codigo = await pedirCodigo('pietra@teste.com');
  const errado = codigo === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) {
    await req('POST', '/auth/redefinir-senha', { email: 'pietra@teste.com', codigo: errado, nova_senha: 'novaSenha99' });
  }
  assert.equal((await req('POST', '/auth/redefinir-senha', { email: 'pietra@teste.com', codigo, nova_senha: 'novaSenha99' })).status, 429);
  assert.equal(await login('pietra@teste.com', 'senha1234'), 200);
});
