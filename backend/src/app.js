import express from 'express';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { enviarEmail as enviarEmailPadrao } from './email.js';
import { lerFoto, salvarFoto } from './fotos.js';
import {
  haversine, aproximarCoordenada, faixaDistancia, validarCoordenada,
} from './geo.js';

const IDADE_MINIMA = 18;
const RAIO_PADRAO_M = 5000;
const RAIO_MAXIMO_M = 20000;
const TAMANHO_MINIMO_SENHA = 8;
const VALIDADE_CODIGO_MS = 15 * 60 * 1000;
const TENTATIVAS_CODIGO = 5;
const TAMANHO_MAXIMO_MENSAGEM = 1000;

export function hashSenha(senha) {
  const sal = randomBytes(16).toString('hex');
  return `${sal}:${scryptSync(senha, sal, 32).toString('hex')}`;
}

function senhaConfere(senha, armazenado) {
  const [sal, hash] = armazenado.split(':');
  const calculado = scryptSync(senha, sal, 32);
  return timingSafeEqual(calculado, Buffer.from(hash, 'hex'));
}

function idade(dataNascimento, hoje = new Date()) {
  const n = new Date(`${dataNascimento}T00:00:00Z`);
  if (Number.isNaN(n.getTime())) return null;
  let anos = hoje.getUTCFullYear() - n.getUTCFullYear();
  const antesDoAniversario =
    hoje.getUTCMonth() < n.getUTCMonth() ||
    (hoje.getUTCMonth() === n.getUTCMonth() && hoje.getUTCDate() < n.getUTCDate());
  if (antesDoAniversario) anos -= 1;
  return anos;
}

// "2026-11-08T16:00" válido? Devolve o valor para o DATETIME do MySQL ("2026-11-08 16:00:00") ou null.
function dataHoraParaBanco(valor) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(valor))) return null;
  const d = new Date(`${valor}:00Z`);
  if (Number.isNaN(d.getTime()) || !d.toISOString().startsWith(valor)) return null;
  return `${valor.replace('T', ' ')}:00`;
}

// Mesmo formato que a API sempre devolveu para data e hora do grupo: "2026-11-08T16:00".
const DATA_HORA_GRUPO = "DATE_FORMAT(g.data_hora, '%Y-%m-%dT%H:%i')";

// Limites de requisições por IP, por janela de tempo (proteção contra força bruta e abuso).
const LIMITES = {
  autenticacao: { windowMs: 15 * 60 * 1000, limit: 50 },
  recuperacao: { windowMs: 15 * 60 * 1000, limit: 10 },
  mensagens: { windowMs: 60 * 1000, limit: 30 },
};

export function criarApp(db, {
  segredo = process.env.JWT_SECRET || 'segredo-apenas-para-desenvolvimento',
  enviarEmail = enviarEmailPadrao,
  limitarRequisicoes = true,
  confiarProxy = false,
} = {}) {
  const app = express();
  // Atrás do proxy do Render, o IP real do cliente vem no cabeçalho X-Forwarded-For.
  if (confiarProxy) app.set('trust proxy', 1);
  app.use(express.json({ limit: '3mb' })); // fotos chegam em base64 (até 1,5 MB)

  const falha = (res, status, erro) => res.status(status).json({ erro });

  const limitador = (nome) =>
    limitarRequisicoes
      ? rateLimit({
        ...LIMITES[nome],
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { erro: 'Muitas requisições. Aguarde alguns minutos e tente novamente.' },
      })
      : (req, res, next) => next();
  const limiteAutenticacao = limitador('autenticacao');
  const limiteRecuperacao = limitador('recuperacao');
  const limiteMensagens = limitador('mensagens');

  // O token carrega a versão de sessão do usuário; trocar a senha a incrementa (encerra sessões antigas).
  const versaoSessao = async (usuarioId) =>
    (await db.get('SELECT versao FROM sessao_versao WHERE usuario_id = ?', [usuarioId]))?.versao ?? 0;

  const emitirToken = async (usuarioId) =>
    jwt.sign({ sub: usuarioId, v: await versaoSessao(usuarioId) }, segredo, { expiresIn: '2h' });

  const encerrarSessoes = (usuarioId) =>
    db.run(
      'INSERT INTO sessao_versao (usuario_id, versao) VALUES (?, 1) ON DUPLICATE KEY UPDATE versao = versao + 1',
      [usuarioId]
    );

  async function autenticar(req, res, next) {
    const cabecalho = req.headers.authorization || '';
    const token = cabecalho.startsWith('Bearer ') ? cabecalho.slice(7) : null;
    if (!token) return falha(res, 401, 'Token ausente');
    let dados;
    try {
      dados = jwt.verify(token, segredo);
    } catch {
      return falha(res, 401, 'Token inválido ou expirado');
    }
    if ((dados.v ?? 0) !== (await versaoSessao(dados.sub))) return falha(res, 401, 'Sessão encerrada. Entre novamente.');
    req.usuarioId = dados.sub;
    next();
  }

  // Há bloqueio em qualquer direção entre os dois usuários?
  const existeBloqueio = async (a, b) =>
    !!(await db.get(
      `SELECT 1 FROM bloqueio
       WHERE (bloqueador_id = ? AND bloqueado_id = ?) OR (bloqueador_id = ? AND bloqueado_id = ?)`,
      [a, b, b, a]
    ));

  // Todos os usuários com quem `eu` tem bloqueio, em qualquer direção (uma consulta só, para listas).
  const bloqueadosDe = async (eu) =>
    new Set(
      (await db.all(
        `SELECT bloqueado_id AS id FROM bloqueio WHERE bloqueador_id = ?
         UNION SELECT bloqueador_id FROM bloqueio WHERE bloqueado_id = ?`,
        [eu, eu]
      )).map((l) => l.id)
    );

  // Lista de ids na query ("1,3" -> [1, 3]); ausente -> null (sem filtro).
  const listaIds = (valor) =>
    valor ? String(valor).split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0) : null;

  // Modalidades de vários usuários (ou locais) de uma vez: Map id -> [{ id, nome }].
  async function modalidadesPor(tabela, coluna, ids) {
    const mapa = new Map(ids.map((id) => [id, []]));
    if (!ids.length) return mapa;
    const linhas = await db.all(
      `SELECT t.${coluna} AS dono, m.id, m.nome FROM ${tabela} t
       JOIN modalidade m ON m.id = t.modalidade_id WHERE t.${coluna} IN (?) ORDER BY m.nome`,
      [ids]
    );
    linhas.forEach((l) => mapa.get(l.dono).push({ id: l.id, nome: l.nome }));
    return mapa;
  }
  const modalidadesDoUsuario = async (id) =>
    (await modalidadesPor('usuario_modalidade', 'usuario_id', [id])).get(id);

  // ---------- Saúde (usada pelo Render e para "acordar" o servidor) ----------
  app.get('/saude', async (req, res) => {
    await db.get('SELECT 1 AS ok');
    res.json({ ok: true });
  });

  // ---------- Autenticação (RF01, RF02) ----------
  app.post('/auth/cadastro', limiteAutenticacao, async (req, res) => {
    const { nome, email, senha, data_nascimento: nasc } = req.body || {};
    if (!nome || !email || !senha || !nasc) return falha(res, 400, 'Campos obrigatórios ausentes');
    if (String(nome).trim().length > 60) return falha(res, 400, 'O nome deve ter até 60 caracteres');
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 150) return falha(res, 400, 'E-mail inválido');
    if (String(senha).length < TAMANHO_MINIMO_SENHA) {
      return falha(res, 400, `Senha deve ter ao menos ${TAMANHO_MINIMO_SENHA} caracteres`);
    }
    const anos = idade(nasc);
    if (anos === null) return falha(res, 400, 'Data de nascimento inválida');
    if (anos < IDADE_MINIMA) return falha(res, 403, 'Cadastro permitido apenas para maiores de 18 anos');
    if (await db.get('SELECT 1 FROM usuario WHERE email = ?', [email])) {
      return falha(res, 409, 'E-mail já cadastrado');
    }
    const r = await db.run(
      'INSERT INTO usuario (nome, email, senha_hash, data_nascimento) VALUES (?, ?, ?, ?)',
      [String(nome).trim(), email, hashSenha(String(senha)), nasc]
    );
    res.status(201).json({ id: r.id, nome, email });
  });

  app.post('/auth/login', limiteAutenticacao, async (req, res) => {
    const { email, senha } = req.body || {};
    const u = await db.get('SELECT id, senha_hash FROM usuario WHERE email = ?', [String(email || '')]);
    if (!u || !senhaConfere(String(senha || ''), u.senha_hash)) {
      return falha(res, 401, 'Credenciais inválidas');
    }
    res.json({ token: await emitirToken(u.id) });
  });

  // ---------- Senha: trocar e recuperar (RF15) ----------
  app.put('/me/senha', autenticar, async (req, res) => {
    const { senha_atual: atual, nova_senha: nova } = req.body || {};
    const u = await db.get('SELECT senha_hash FROM usuario WHERE id = ?', [req.usuarioId]);
    if (!senhaConfere(String(atual || ''), u.senha_hash)) return falha(res, 400, 'Senha atual incorreta');
    if (String(nova || '').length < TAMANHO_MINIMO_SENHA) {
      return falha(res, 400, `A nova senha deve ter ao menos ${TAMANHO_MINIMO_SENHA} caracteres`);
    }
    await db.run('UPDATE usuario SET senha_hash = ? WHERE id = ?', [hashSenha(String(nova)), req.usuarioId]);
    await encerrarSessoes(req.usuarioId);
    // Novo token para manter este aparelho conectado; os demais precisam entrar de novo.
    res.json({ token: await emitirToken(req.usuarioId) });
  });

  // A resposta é a mesma exista ou não o e-mail, para não revelar quem tem conta.
  const RESPOSTA_ESQUECI = { mensagem: 'Se o e-mail estiver cadastrado, enviamos um código de 6 dígitos.' };

  app.post('/auth/esqueci-senha', limiteRecuperacao, async (req, res) => {
    const email = String(req.body?.email || '').trim();
    const u = await db.get('SELECT id, nome FROM usuario WHERE email = ?', [email]);
    if (u) {
      const codigo = String(randomInt(0, 1000000)).padStart(6, '0');
      await db.run('UPDATE recuperacao_senha SET usado = 1 WHERE usuario_id = ? AND usado = 0', [u.id]);
      await db.run(
        'INSERT INTO recuperacao_senha (usuario_id, codigo_hash, expira_em) VALUES (?, ?, ?)',
        [u.id, hashSenha(codigo), Date.now() + VALIDADE_CODIGO_MS]
      );
      enviarEmail(email, 'Nexus Sports: código para redefinir sua senha',
        `Olá, ${u.nome}! Seu código é ${codigo}. Ele vale por 15 minutos. Se não foi você, ignore esta mensagem.`);
    }
    res.json(RESPOSTA_ESQUECI);
  });

  app.post('/auth/redefinir-senha', limiteRecuperacao, async (req, res) => {
    const { email, codigo, nova_senha: nova } = req.body || {};
    if (String(nova || '').length < TAMANHO_MINIMO_SENHA) {
      return falha(res, 400, `A nova senha deve ter ao menos ${TAMANHO_MINIMO_SENHA} caracteres`);
    }
    const invalido = () => falha(res, 400, 'Código inválido ou expirado');
    const u = await db.get('SELECT id FROM usuario WHERE email = ?', [String(email || '').trim()]);
    if (!u) return invalido();
    const pedido = await db.get(
      'SELECT * FROM recuperacao_senha WHERE usuario_id = ? AND usado = 0 ORDER BY id DESC LIMIT 1',
      [u.id]
    );
    if (!pedido || pedido.expira_em < Date.now()) return invalido();
    if (pedido.tentativas >= TENTATIVAS_CODIGO) {
      return falha(res, 429, 'Muitas tentativas. Solicite um novo código.');
    }
    if (!senhaConfere(String(codigo || ''), pedido.codigo_hash)) {
      await db.run('UPDATE recuperacao_senha SET tentativas = tentativas + 1 WHERE id = ?', [pedido.id]);
      return invalido();
    }
    await db.run('UPDATE usuario SET senha_hash = ? WHERE id = ?', [hashSenha(String(nova)), u.id]);
    await db.run('UPDATE recuperacao_senha SET usado = 1 WHERE id = ?', [pedido.id]);
    await encerrarSessoes(u.id);
    res.json({ mensagem: 'Senha redefinida. Entre com a nova senha.' });
  });

  // ---------- Perfil e modalidades (RF03) ----------
  app.get('/modalidades', autenticar, async (req, res) => {
    res.json(await db.all('SELECT id, nome FROM modalidade ORDER BY nome'));
  });

  app.put('/me/modalidades', autenticar, async (req, res) => {
    const ids = req.body?.modalidades;
    if (!Array.isArray(ids)) return falha(res, 400, 'Informe a lista de modalidades');
    if (!ids.every(Number.isInteger)) return falha(res, 400, 'Modalidade inexistente');
    if (ids.length) {
      const existentes = await db.all('SELECT id FROM modalidade WHERE id IN (?)', [ids]);
      if (existentes.length !== new Set(ids).size) return falha(res, 400, 'Modalidade inexistente');
    }
    await db.run('DELETE FROM usuario_modalidade WHERE usuario_id = ?', [req.usuarioId]);
    for (const i of new Set(ids)) {
      await db.run('INSERT INTO usuario_modalidade (usuario_id, modalidade_id) VALUES (?, ?)', [req.usuarioId, i]);
    }
    res.json({ modalidades: ids });
  });

  // Perfil do próprio usuário: sem coordenadas, nem mesmo as aproximadas (RNF07).
  app.get('/me', autenticar, async (req, res) => {
    const u = await db.get(
      'SELECT id, nome, email, compartilha_localizacao, bio, foto, perfil_publico FROM usuario WHERE id = ?',
      [req.usuarioId]
    );
    if (!u) return falha(res, 404, 'Usuário não encontrado');
    res.json({
      ...u,
      compartilha_localizacao: !!u.compartilha_localizacao,
      perfil_publico: !!u.perfil_publico,
      modalidades: await modalidadesDoUsuario(req.usuarioId),
    });
  });

  // ---------- Perfil e privacidade (RF14) ----------
  // Perfil privado (padrão): outros usuários veem apenas o nome.
  app.put('/me/perfil', autenticar, async (req, res) => {
    const u = await db.get('SELECT nome, bio, perfil_publico FROM usuario WHERE id = ?', [req.usuarioId]);
    const corpo = req.body || {};
    const nome = corpo.nome === undefined ? u.nome : String(corpo.nome).trim();
    const bio = corpo.bio === undefined ? u.bio : String(corpo.bio).trim();
    if (corpo.perfil_publico !== undefined && typeof corpo.perfil_publico !== 'boolean') {
      return falha(res, 400, 'Informe perfil_publico como true ou false');
    }
    const publico = corpo.perfil_publico === undefined ? !!u.perfil_publico : corpo.perfil_publico;
    if (!nome || nome.length > 60) return falha(res, 400, 'O nome deve ter entre 1 e 60 caracteres');
    if (bio && bio.length > 200) return falha(res, 400, 'A bio deve ter até 200 caracteres');
    await db.run(
      'UPDATE usuario SET nome = ?, bio = ?, perfil_publico = ? WHERE id = ?',
      [nome, bio || null, publico ? 1 : 0, req.usuarioId]
    );
    res.json({ nome, bio: bio || null, perfil_publico: publico });
  });

  app.put('/me/foto', autenticar, async (req, res) => {
    const atual = await db.get('SELECT foto FROM usuario WHERE id = ?', [req.usuarioId]);
    let foto;
    try {
      foto = await salvarFoto(db, req.body?.imagem, 'perfil', atual.foto);
    } catch (e) {
      return falha(res, 400, e.message);
    }
    await db.run('UPDATE usuario SET foto = ? WHERE id = ?', [foto, req.usuarioId]);
    res.json({ foto });
  });

  // ---------- Política de localização (RF04, RN01 a RN03) ----------
  // Sem consentimento explícito nada é gravado. Com consentimento, grava-se apenas a
  // coordenada aproximada (centro de célula de ~555 m); a coordenada exata é descartada.
  app.put('/me/localizacao', autenticar, async (req, res) => {
    const { consentimento, lat, lng } = req.body || {};
    if (typeof consentimento !== 'boolean') return falha(res, 400, 'Informe o consentimento (true/false)');
    if (!consentimento) {
      await db.run(
        'UPDATE usuario SET compartilha_localizacao = 0, lat_aprox = NULL, lng_aprox = NULL WHERE id = ?',
        [req.usuarioId]
      );
      return res.json({ compartilha_localizacao: false });
    }
    if (!validarCoordenada(lat, lng)) return falha(res, 400, 'Coordenadas inválidas');
    const a = aproximarCoordenada(lat, lng);
    await db.run(
      'UPDATE usuario SET compartilha_localizacao = 1, lat_aprox = ?, lng_aprox = ? WHERE id = ?',
      [a.lat, a.lng, req.usuarioId]
    );
    res.json({ compartilha_localizacao: true, precisao: 'aproximada (~500 m)' });
  });

  // ---------- Locais esportivos (RF05) ----------
  app.get('/locais', autenticar, async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const raio = Math.min(Number(req.query.raio_m) || RAIO_PADRAO_M, RAIO_MAXIMO_M);
    if (!validarCoordenada(lat, lng)) return falha(res, 400, 'Coordenadas inválidas');
    const filtro = listaIds(req.query.modalidades);
    const locais = await db.all('SELECT id, nome, latitude, longitude, descricao FROM local_esportivo');
    const modalidades = await modalidadesPor('local_modalidade', 'local_id', locais.map((l) => l.id));
    const lista = locais
      .map((l) => ({
        ...l,
        modalidades: modalidades.get(l.id),
        distancia_m: Math.round(haversine(lat, lng, l.latitude, l.longitude)),
      }))
      .filter((l) => l.distancia_m <= raio)
      .filter((l) => !filtro || l.modalidades.some((m) => filtro.includes(m.id)))
      .sort((a, b) => a.distancia_m - b.distancia_m);
    res.json(lista);
  });

  // ---------- Praticantes próximos (RF06, RN04 a RN07) ----------
  app.get('/usuarios/proximos', autenticar, async (req, res) => {
    const eu = await db.get('SELECT compartilha_localizacao, lat_aprox, lng_aprox FROM usuario WHERE id = ?', [req.usuarioId]);
    if (!eu.compartilha_localizacao) {
      return falha(res, 403, 'Compartilhe sua localização para ver praticantes próximos');
    }
    const raio = Math.min(Number(req.query.raio_m) || RAIO_PADRAO_M, RAIO_MAXIMO_M);
    // Aceita uma lista (modalidades=1,3: ao menos uma em comum) ou o filtro único modalidade_id.
    const filtro = listaIds(req.query.modalidades) ?? listaIds(req.query.modalidade_id);

    const bloqueados = await bloqueadosDe(req.usuarioId);
    const candidatos = (await db.all(
      `SELECT id, nome, lat_aprox, lng_aprox, foto, perfil_publico FROM usuario
       WHERE id <> ? AND compartilha_localizacao = 1`,
      [req.usuarioId]
    ))
      .filter((c) => !bloqueados.has(c.id))
      .map((c) => ({ ...c, d: haversine(eu.lat_aprox, eu.lng_aprox, c.lat_aprox, c.lng_aprox) }))
      .filter((c) => c.d <= raio);
    const modalidades = await modalidadesPor('usuario_modalidade', 'usuario_id', candidatos.map((c) => c.id));

    // Somente faixa de distância: coordenadas nunca saem do servidor.
    // Perfil privado: o filtro por modalidade se aplica, mas foto e modalidades não são exibidas.
    const resultado = candidatos
      .filter((c) => !filtro || modalidades.get(c.id).some((m) => filtro.includes(m.id)))
      .sort((a, b) => a.d - b.d)
      .map((c) => ({
        id: c.id,
        nome: c.nome,
        foto: c.perfil_publico ? c.foto : null,
        modalidades: c.perfil_publico ? modalidades.get(c.id) : [],
        distancia: faixaDistancia(c.d),
      }));
    res.json(resultado);
  });

  // Ambos compartilham localização e estão a até RAIO_MAXIMO_M? Devolve a distância ou null.
  async function distanciaEntre(a, b) {
    const linhas = await db.all(
      'SELECT id, compartilha_localizacao, lat_aprox, lng_aprox FROM usuario WHERE id IN (?, ?)',
      [a, b]
    );
    const ua = linhas.find((l) => l.id === a);
    const ub = linhas.find((l) => l.id === b);
    if (!ua?.compartilha_localizacao || !ub?.compartilha_localizacao) return null;
    const d = haversine(ua.lat_aprox, ua.lng_aprox, ub.lat_aprox, ub.lng_aprox);
    return d <= RAIO_MAXIMO_M ? d : null;
  }

  const grupoEmComum = async (a, b) =>
    !!(await db.get(
      `SELECT 1 FROM participante_grupo p1
       JOIN participante_grupo p2 ON p2.grupo_id = p1.grupo_id
       JOIN grupo g ON g.id = p1.grupo_id
       WHERE p1.usuario_id = ? AND p2.usuario_id = ? AND g.cancelado = 0 LIMIT 1`,
      [a, b]
    ));

  const conversaExiste = async (a, b) =>
    !!(await db.get(
      `SELECT 1 FROM mensagem
       WHERE (remetente_id = ? AND destinatario_id = ?) OR (remetente_id = ? AND destinatario_id = ?) LIMIT 1`,
      [a, b, b, a]
    ));

  // Regra de contato: sem bloqueio e (próximos, em grupo em comum ou com conversa já iniciada).
  const podeConversar = async (a, b) =>
    a !== b && !(await existeBloqueio(a, b)) &&
    ((await distanciaEntre(a, b)) !== null || (await grupoEmComum(a, b)) || (await conversaExiste(a, b)));

  // Dados públicos mínimos de um usuário para listas (foto só com perfil público).
  const resumoUsuario = async (id) => {
    const u = await db.get('SELECT id, nome, foto, perfil_publico FROM usuario WHERE id = ?', [id]);
    return u && { id: u.id, nome: u.nome, foto: u.perfil_publico ? u.foto : null };
  };

  // Perfil de outro usuário. Privado: apenas o nome. Bloqueio em qualquer direção: 404.
  app.get('/usuarios/:id', autenticar, async (req, res) => {
    const id = Number(req.params.id);
    const u = await db.get('SELECT id, nome, bio, foto, perfil_publico FROM usuario WHERE id = ?', [id]);
    if (!u || (await existeBloqueio(req.usuarioId, id))) return falha(res, 404, 'Usuário não encontrado');
    const d = await distanciaEntre(req.usuarioId, id);
    const publico = !!u.perfil_publico;
    res.json({
      id: u.id,
      nome: u.nome,
      perfil_publico: publico,
      bio: publico ? u.bio : null,
      foto: publico ? u.foto : null,
      modalidades: publico ? await modalidadesDoUsuario(id) : [],
      distancia: d === null ? null : faixaDistancia(d),
      pode_conversar: await podeConversar(req.usuarioId, id),
    });
  });

  // ---------- Grupos (RF07, RF08) ----------
  app.post('/grupos', autenticar, async (req, res) => {
    const { nome, modalidade_id: modId, local_id: localId, data_hora: dataHora } = req.body || {};
    if (!nome || !modId || !localId || !dataHora) return falha(res, 400, 'Campos obrigatórios ausentes');
    if (String(nome).trim().length > 60) return falha(res, 400, 'O nome deve ter até 60 caracteres');
    const dataHoraBanco = dataHoraParaBanco(dataHora);
    if (!dataHoraBanco) return falha(res, 400, 'Data e hora inválidas');
    if (!(await db.get('SELECT 1 FROM modalidade WHERE id = ?', [modId]))) return falha(res, 400, 'Modalidade inexistente');
    if (!(await db.get('SELECT 1 FROM local_esportivo WHERE id = ?', [localId]))) return falha(res, 400, 'Local inexistente');
    const { id } = await db.run(
      'INSERT INTO grupo (nome, modalidade_id, local_id, criador_id, data_hora) VALUES (?, ?, ?, ?, ?)',
      [String(nome).trim(), modId, localId, req.usuarioId, dataHoraBanco]
    );
    await db.run('INSERT INTO participante_grupo (grupo_id, usuario_id) VALUES (?, ?)', [id, req.usuarioId]);
    res.status(201).json({ id, nome });
  });

  app.get('/grupos', autenticar, async (req, res) => {
    const filtro = listaIds(req.query.modalidades) ?? listaIds(req.query.modalidade_id);
    const linhas = await db.all(
      `SELECT g.id, g.nome, ${DATA_HORA_GRUPO} AS data_hora, g.criador_id, g.foto, g.cancelado,
              m.nome AS modalidade, l.nome AS local,
              (SELECT COUNT(*) FROM participante_grupo p WHERE p.grupo_id = g.id) AS participantes,
              EXISTS (SELECT 1 FROM participante_grupo p
                      WHERE p.grupo_id = g.id AND p.usuario_id = ?) AS participando
       FROM grupo g
       JOIN modalidade m ON m.id = g.modalidade_id
       JOIN local_esportivo l ON l.id = g.local_id
       ${filtro ? `WHERE g.modalidade_id IN (${filtro.map(() => '?').join(',') || 'NULL'})` : ''}
       ORDER BY g.data_hora`,
      [req.usuarioId, ...(filtro || [])]
    );
    const bloqueados = await bloqueadosDe(req.usuarioId);
    // Grupos cancelados continuam visíveis apenas para quem participa.
    res.json(
      linhas
        .filter((g) => !bloqueados.has(g.criador_id))
        .map((g) => ({ ...g, participando: !!g.participando, cancelado: !!g.cancelado }))
        .filter((g) => !g.cancelado || g.participando)
    );
  });

  const buscarGrupo = (id) =>
    db.get(`SELECT g.*, ${DATA_HORA_GRUPO} AS data_hora FROM grupo g WHERE g.id = ?`, [Number(id)]);
  const participa = async (grupoId, usuarioId) =>
    !!(await db.get('SELECT 1 FROM participante_grupo WHERE grupo_id = ? AND usuario_id = ?', [grupoId, usuarioId]));

  // ---------- Estado do chat do grupo por participante ----------
  const estadoChat = async (grupoId, usuarioId) =>
    (await db.get(
      'SELECT desde_id, lida_id FROM chat_grupo_membro WHERE grupo_id = ? AND usuario_id = ?',
      [grupoId, usuarioId]
    )) || { desde_id: 0, lida_id: 0 };

  const ultimaMensagemGrupo = async (grupoId) =>
    (await db.get('SELECT COALESCE(MAX(id), 0) AS id FROM mensagem_grupo WHERE grupo_id = ?', [grupoId])).id;

  // Ao entrar, o participante passa a ver só as mensagens enviadas a partir de agora.
  const iniciarChat = async (grupoId, usuarioId) => {
    const atual = await ultimaMensagemGrupo(grupoId);
    await db.run(
      'REPLACE INTO chat_grupo_membro (grupo_id, usuario_id, desde_id, lida_id) VALUES (?, ?, ?, ?)',
      [grupoId, usuarioId, atual, atual]
    );
  };

  // Não lidas: depois da última lida (e do início da participação), de outros e sem bloqueio.
  async function naoLidasGrupo(grupoId, usuarioId, bloqueados) {
    const { desde_id: desde, lida_id: lida } = await estadoChat(grupoId, usuarioId);
    return (await db.all(
      `SELECT remetente_id, COUNT(*) AS n FROM mensagem_grupo
       WHERE grupo_id = ? AND id > ? AND remetente_id <> ? GROUP BY remetente_id`,
      [grupoId, Math.max(desde, lida), usuarioId]
    ))
      .filter((l) => !bloqueados.has(l.remetente_id))
      .reduce((soma, l) => soma + l.n, 0);
  }

  const gruposDoUsuario = async (usuarioId) =>
    (await db.all('SELECT grupo_id FROM participante_grupo WHERE usuario_id = ?', [usuarioId])).map((l) => l.grupo_id);

  // Carrega o grupo e confirma que quem chama é o organizador; responde o erro e devolve null caso contrário.
  async function grupoDoDono(req, res) {
    const g = await buscarGrupo(req.params.id);
    let erro = null;
    if (!g) erro = [404, 'Grupo não encontrado'];
    else if (g.criador_id !== req.usuarioId) erro = [403, 'Apenas o organizador pode fazer isso'];
    else if (g.cancelado) erro = [409, 'Grupo cancelado'];
    if (erro) {
      falha(res, ...erro);
      return null;
    }
    return g;
  }

  // ---------- Detalhes e gestão do grupo (RF12) ----------
  // A lista de participantes só é exibida a quem participa; os demais veem organizador e total.
  app.get('/grupos/:id', autenticar, async (req, res) => {
    const g = await buscarGrupo(req.params.id);
    if (!g || (await existeBloqueio(req.usuarioId, g.criador_id))) return falha(res, 404, 'Grupo não encontrado');
    const souParticipante = await participa(g.id, req.usuarioId);
    if (g.cancelado && !souParticipante) return falha(res, 404, 'Grupo não encontrado');
    const modalidade = await db.get('SELECT id, nome FROM modalidade WHERE id = ?', [g.modalidade_id]);
    const local = await db.get('SELECT id, nome, latitude, longitude FROM local_esportivo WHERE id = ?', [g.local_id]);
    const criador = await db.get('SELECT id, nome FROM usuario WHERE id = ?', [g.criador_id]);
    const participantes = await db.all(
      `SELECT u.id, u.nome, u.foto, u.perfil_publico FROM participante_grupo p
       JOIN usuario u ON u.id = p.usuario_id WHERE p.grupo_id = ? ORDER BY u.nome`,
      [g.id]
    );
    res.json({
      id: g.id,
      nome: g.nome,
      descricao: g.descricao,
      foto: g.foto,
      data_hora: g.data_hora,
      cancelado: !!g.cancelado,
      modalidade,
      local,
      criador,
      eh_organizador: g.criador_id === req.usuarioId,
      participando: souParticipante,
      chat_nao_lidas: souParticipante ? await naoLidasGrupo(g.id, req.usuarioId, await bloqueadosDe(req.usuarioId)) : 0,
      total_participantes: participantes.length,
      participantes: souParticipante
        ? participantes.map((u) => ({
          id: u.id,
          nome: u.nome,
          foto: u.perfil_publico ? u.foto : null,
          organizador: u.id === g.criador_id,
        }))
        : null,
    });
  });

  app.put('/grupos/:id', autenticar, async (req, res) => {
    const g = await grupoDoDono(req, res);
    if (!g) return;
    const nome = req.body?.nome === undefined ? g.nome : String(req.body.nome).trim();
    const descricao = req.body?.descricao === undefined ? g.descricao : String(req.body.descricao).trim();
    if (!nome || nome.length > 60) return falha(res, 400, 'O nome deve ter entre 1 e 60 caracteres');
    if (descricao && descricao.length > 500) return falha(res, 400, 'A descrição deve ter até 500 caracteres');
    await db.run('UPDATE grupo SET nome = ?, descricao = ? WHERE id = ?', [nome, descricao || null, g.id]);
    res.json({ id: g.id, nome, descricao: descricao || null });
  });

  app.put('/grupos/:id/foto', autenticar, async (req, res) => {
    const g = await grupoDoDono(req, res);
    if (!g) return;
    let foto;
    try {
      foto = await salvarFoto(db, req.body?.imagem, 'grupo', g.foto);
    } catch (e) {
      return falha(res, 400, e.message);
    }
    await db.run('UPDATE grupo SET foto = ? WHERE id = ?', [foto, g.id]);
    res.json({ foto });
  });

  app.post('/grupos/:id/cancelar', autenticar, async (req, res) => {
    const g = await grupoDoDono(req, res);
    if (!g) return;
    await db.run('UPDATE grupo SET cancelado = 1 WHERE id = ?', [g.id]);
    res.json({ id: g.id, cancelado: true });
  });

  // O organizador remove alguém, ou o próprio participante sai (usuarioId = ele mesmo).
  app.delete('/grupos/:id/participantes/:usuarioId', autenticar, async (req, res) => {
    const g = await buscarGrupo(req.params.id);
    if (!g) return falha(res, 404, 'Grupo não encontrado');
    const alvo = Number(req.params.usuarioId);
    const saindo = alvo === req.usuarioId;
    if (saindo && g.criador_id === req.usuarioId) {
      return falha(res, 400, 'O organizador não pode sair; cancele o grupo');
    }
    if (!saindo && g.criador_id !== req.usuarioId) return falha(res, 403, 'Apenas o organizador pode remover participantes');
    if (!(await participa(g.id, alvo))) return falha(res, 404, 'Participante não encontrado');
    await db.run('DELETE FROM participante_grupo WHERE grupo_id = ? AND usuario_id = ?', [g.id, alvo]);
    if (!saindo) await db.run('INSERT IGNORE INTO grupo_removido (grupo_id, usuario_id) VALUES (?, ?)', [g.id, alvo]);
    res.json({ grupo_id: g.id, usuario_id: alvo });
  });

  app.post('/grupos/:id/entrar', autenticar, async (req, res) => {
    const g = await buscarGrupo(req.params.id);
    if (!g) return falha(res, 404, 'Grupo não encontrado');
    if (await existeBloqueio(req.usuarioId, g.criador_id)) return falha(res, 403, 'Entrada não permitida');
    if (g.cancelado) return falha(res, 409, 'Grupo cancelado');
    if (await db.get('SELECT 1 FROM grupo_removido WHERE grupo_id = ? AND usuario_id = ?', [g.id, req.usuarioId])) {
      return falha(res, 403, 'Você foi removido deste grupo pelo organizador');
    }
    if (await participa(g.id, req.usuarioId)) return falha(res, 409, 'Você já participa deste grupo');
    await db.run('INSERT INTO participante_grupo (grupo_id, usuario_id) VALUES (?, ?)', [g.id, req.usuarioId]);
    await iniciarChat(g.id, req.usuarioId);
    res.status(201).json({ grupo_id: g.id });
  });

  // ---------- Mensagens privadas (RF13) ----------
  // Conversas do usuário, da mais recente para a mais antiga; conversas com bloqueio não aparecem.
  app.get('/conversas', autenticar, async (req, res) => {
    const eu = req.usuarioId;
    const bloqueados = await bloqueadosDe(eu);
    const linhas = (await db.all(
      `SELECT CASE WHEN remetente_id = ? THEN destinatario_id ELSE remetente_id END AS contato_id,
              MAX(id) AS ultima_id,
              SUM(CASE WHEN destinatario_id = ? AND lida = 0 THEN 1 ELSE 0 END) AS nao_lidas
       FROM mensagem WHERE remetente_id = ? OR destinatario_id = ?
       GROUP BY contato_id ORDER BY ultima_id DESC`,
      [eu, eu, eu, eu]
    )).filter((l) => !bloqueados.has(l.contato_id));
    const conversas = [];
    for (const l of linhas) {
      const m = await db.get('SELECT texto, remetente_id, criado_em FROM mensagem WHERE id = ?', [l.ultima_id]);
      conversas.push({
        contato: await resumoUsuario(l.contato_id),
        ultima: { texto: m.texto, minha: m.remetente_id === eu, criado_em: m.criado_em },
        nao_lidas: Number(l.nao_lidas),
      });
    }
    res.json(conversas);
  });

  // Total de mensagens não lidas (selo da aba): privadas e de grupos, sem contar bloqueados.
  app.get('/conversas/nao-lidas', autenticar, async (req, res) => {
    const eu = req.usuarioId;
    const bloqueados = await bloqueadosDe(eu);
    const privadas = (await db.all(
      'SELECT remetente_id, COUNT(*) AS n FROM mensagem WHERE destinatario_id = ? AND lida = 0 GROUP BY remetente_id',
      [eu]
    ))
      .filter((l) => !bloqueados.has(l.remetente_id))
      .reduce((s, l) => s + l.n, 0);
    let deGrupos = 0;
    for (const g of await gruposDoUsuario(eu)) deGrupos += await naoLidasGrupo(g, eu, bloqueados);
    res.json({ total: privadas + deGrupos });
  });

  // Chats dos grupos em que o usuário participa e que já têm mensagens visíveis para ele.
  app.get('/conversas/grupos', autenticar, async (req, res) => {
    const eu = req.usuarioId;
    const bloqueados = await bloqueadosDe(eu);
    const lista = [];
    for (const grupoId of await gruposDoUsuario(eu)) {
      const g = await db.get(
        `SELECT g.id, g.nome, g.foto, g.cancelado, m.nome AS modalidade FROM grupo g
         JOIN modalidade m ON m.id = g.modalidade_id WHERE g.id = ?`,
        [grupoId]
      );
      const { desde_id: desde } = await estadoChat(grupoId, eu);
      const ultima = (await db.all(
        `SELECT id, remetente_id, texto, criado_em FROM mensagem_grupo
         WHERE grupo_id = ? AND id > ? ORDER BY id DESC LIMIT 20`,
        [grupoId, desde]
      )).find((m) => m.remetente_id === eu || !bloqueados.has(m.remetente_id));
      if (!ultima) continue;
      lista.push({
        grupo: { ...g, cancelado: !!g.cancelado },
        ultima: {
          texto: ultima.texto,
          minha: ultima.remetente_id === eu,
          autor: (await resumoUsuario(ultima.remetente_id)).nome,
          criado_em: ultima.criado_em,
        },
        nao_lidas: await naoLidasGrupo(grupoId, eu, bloqueados),
      });
    }
    res.json(lista);
  });

  // ---------- Chat do grupo (RF13) ----------
  // Apenas participantes leem e escrevem; grupo cancelado fica só leitura.
  // Mensagens de quem tem bloqueio com o leitor não são exibidas para ele (RN06).
  async function grupoDoParticipante(req, res) {
    const g = await buscarGrupo(req.params.id);
    if (!g) {
      falha(res, 404, 'Grupo não encontrado');
      return null;
    }
    if (!(await participa(g.id, req.usuarioId))) {
      falha(res, 403, 'Apenas participantes acessam o chat do grupo');
      return null;
    }
    return g;
  }

  app.get('/grupos/:id/mensagens', autenticar, async (req, res) => {
    const g = await grupoDoParticipante(req, res);
    if (!g) return;
    const eu = req.usuarioId;
    const { desde_id: desde } = await estadoChat(g.id, eu);
    const depois = Math.max(Number(req.query.depois) || 0, desde);
    const linhas = await db.all(
      `SELECT * FROM (
         SELECT id, remetente_id, texto, criado_em FROM mensagem_grupo
         WHERE grupo_id = ? AND id > ? ORDER BY id DESC LIMIT 200
       ) AS recentes ORDER BY id`,
      [g.id, depois]
    );
    const bloqueados = await bloqueadosDe(eu);
    const visiveis = linhas.filter((m) => m.remetente_id === eu || !bloqueados.has(m.remetente_id));
    const autores = new Map();
    for (const id of new Set(visiveis.map((m) => m.remetente_id))) autores.set(id, await resumoUsuario(id));
    await db.run(
      `INSERT INTO chat_grupo_membro (grupo_id, usuario_id, desde_id, lida_id) VALUES (?, ?, 0, ?)
       ON DUPLICATE KEY UPDATE lida_id = GREATEST(lida_id, VALUES(lida_id))`,
      [g.id, eu, await ultimaMensagemGrupo(g.id)]
    );
    res.json({
      grupo: { id: g.id, nome: g.nome, foto: g.foto, cancelado: !!g.cancelado },
      pode_enviar: !g.cancelado,
      mensagens: visiveis.map((m) => ({
        id: m.id, texto: m.texto, criado_em: m.criado_em, minha: m.remetente_id === eu, autor: autores.get(m.remetente_id),
      })),
    });
  });

  app.post('/grupos/:id/mensagens', autenticar, limiteMensagens, async (req, res) => {
    const g = await grupoDoParticipante(req, res);
    if (!g) return;
    if (g.cancelado) return falha(res, 409, 'Grupo cancelado: o chat está disponível apenas para leitura');
    const texto = String(req.body?.texto ?? '').trim();
    if (!texto) return falha(res, 400, 'Escreva uma mensagem');
    if (texto.length > TAMANHO_MAXIMO_MENSAGEM) return falha(res, 400, `A mensagem deve ter até ${TAMANHO_MAXIMO_MENSAGEM} caracteres`);
    const { id } = await db.run(
      'INSERT INTO mensagem_grupo (grupo_id, remetente_id, texto) VALUES (?, ?, ?)',
      [g.id, req.usuarioId, texto]
    );
    const m = await db.get('SELECT id, texto, criado_em FROM mensagem_grupo WHERE id = ?', [id]);
    res.status(201).json({ ...m, minha: true, autor: await resumoUsuario(req.usuarioId) });
  });

  // Mensagens com um contato (as últimas 200, ou só as posteriores a ?depois=<id>).
  // Ao ler, as mensagens recebidas são marcadas como lidas.
  app.get('/mensagens/:id', autenticar, async (req, res) => {
    const eu = req.usuarioId;
    const outro = Number(req.params.id);
    const contato = await resumoUsuario(outro);
    if (!contato || outro === eu || (await existeBloqueio(eu, outro))) return falha(res, 404, 'Conversa não encontrada');
    const depois = Number(req.query.depois) || 0;
    const mensagens = await db.all(
      `SELECT * FROM (
         SELECT id, remetente_id, texto, criado_em FROM mensagem
         WHERE ((remetente_id = ? AND destinatario_id = ?) OR (remetente_id = ? AND destinatario_id = ?)) AND id > ?
         ORDER BY id DESC LIMIT 200
       ) AS recentes ORDER BY id`,
      [eu, outro, outro, eu, depois]
    );
    await db.run('UPDATE mensagem SET lida = 1 WHERE remetente_id = ? AND destinatario_id = ? AND lida = 0', [outro, eu]);
    res.json({
      contato,
      pode_enviar: await podeConversar(eu, outro),
      mensagens: mensagens.map((m) => ({ id: m.id, texto: m.texto, minha: m.remetente_id === eu, criado_em: m.criado_em })),
    });
  });

  app.post('/mensagens/:id', autenticar, limiteMensagens, async (req, res) => {
    const eu = req.usuarioId;
    const outro = Number(req.params.id);
    const texto = String(req.body?.texto ?? '').trim();
    if (!texto) return falha(res, 400, 'Escreva uma mensagem');
    if (texto.length > TAMANHO_MAXIMO_MENSAGEM) return falha(res, 400, `A mensagem deve ter até ${TAMANHO_MAXIMO_MENSAGEM} caracteres`);
    if (!(await resumoUsuario(outro)) || outro === eu) return falha(res, 404, 'Usuário não encontrado');
    if (!(await podeConversar(eu, outro))) {
      return falha(res, 403, 'Você só pode conversar com praticantes próximos ou de um grupo em comum');
    }
    const { id } = await db.run(
      'INSERT INTO mensagem (remetente_id, destinatario_id, texto) VALUES (?, ?, ?)',
      [eu, outro, texto]
    );
    const m = await db.get('SELECT id, texto, criado_em FROM mensagem WHERE id = ?', [id]);
    res.status(201).json({ ...m, minha: true });
  });

  // ---------- Fotos ----------
  // URL de capacidade: o nome aleatório (96 bits) não é enumerável e só é revelado pela API
  // a quem pode ver a foto. (Sem exigir token porque o <Image> do Android não envia cabeçalhos.)
  app.get('/fotos/:arquivo', async (req, res) => {
    const dados = await lerFoto(db, req.params.arquivo);
    if (!dados) return falha(res, 404, 'Foto não encontrada');
    // O nome muda a cada troca de foto, então o conteúdo de um nome nunca muda.
    res.set('Cache-Control', 'public, max-age=31536000, immutable').type('image/jpeg').send(dados);
  });

  // ---------- Segurança: bloquear e denunciar (RF09, RF10) ----------
  app.post('/bloqueios', autenticar, async (req, res) => {
    const alvo = Number(req.body?.usuario_id);
    if (!Number.isInteger(alvo) || alvo === req.usuarioId) return falha(res, 400, 'Usuário inválido');
    if (!(await db.get('SELECT 1 FROM usuario WHERE id = ?', [alvo]))) return falha(res, 404, 'Usuário não encontrado');
    await db.run('INSERT IGNORE INTO bloqueio (bloqueador_id, bloqueado_id) VALUES (?, ?)', [req.usuarioId, alvo]);
    res.status(201).json({ bloqueado_id: alvo });
  });

  app.post('/denuncias', autenticar, async (req, res) => {
    const alvo = Number(req.body?.usuario_id);
    const motivo = String(req.body?.motivo || '').trim();
    if (!Number.isInteger(alvo) || alvo === req.usuarioId) return falha(res, 400, 'Usuário inválido');
    if (!motivo) return falha(res, 400, 'Informe o motivo da denúncia');
    if (motivo.length > 500) return falha(res, 400, 'O motivo deve ter até 500 caracteres');
    if (!(await db.get('SELECT 1 FROM usuario WHERE id = ?', [alvo]))) return falha(res, 404, 'Usuário não encontrado');
    await db.run('INSERT INTO denuncia (denunciante_id, denunciado_id, motivo) VALUES (?, ?, ?)', [req.usuarioId, alvo, motivo]);
    res.status(201).json({ registrada: true });
  });

  // Erros não tratados: registra no log do servidor e responde sem expor detalhes internos.
  app.use((erro, req, res, next) => {
    if (erro.status && erro.status < 500) return falha(res, erro.status, 'Requisição inválida');
    console.error(erro);
    falha(res, 500, 'Erro interno. Tente novamente.');
  });

  return app;
}
