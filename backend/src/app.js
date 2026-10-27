import express from 'express';
import jwt from 'jsonwebtoken';
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { resolve } from 'node:path';
import { enviarEmail as enviarEmailPadrao } from './email.js';
import { NOME_VALIDO, salvarFoto } from './fotos.js';
import {
  haversine, aproximarCoordenada, faixaDistancia, validarCoordenada,
} from './geo.js';

const SEGREDO = process.env.JWT_SECRET || 'segredo-apenas-para-prototipo';
const IDADE_MINIMA = 18;
const RAIO_PADRAO_M = 5000;
const RAIO_MAXIMO_M = 20000;
const TAMANHO_MINIMO_SENHA = 8;
const VALIDADE_CODIGO_MS = 15 * 60 * 1000;
const TENTATIVAS_CODIGO = 5;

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

export function criarApp(db, { pastaFotos = 'uploads', enviarEmail = enviarEmailPadrao } = {}) {
  const app = express();
  app.use(express.json({ limit: '3mb' })); // fotos chegam em base64 (até 1,5 MB)
  const pastaFotosAbs = resolve(pastaFotos);

  const falha = (res, status, erro) => res.status(status).json({ erro });

  // O token carrega a versão de sessão do usuário; trocar a senha a incrementa (encerra sessões antigas).
  const versaoSessao = (usuarioId) =>
    db.prepare('SELECT versao FROM sessao_versao WHERE usuario_id = ?').get(usuarioId)?.versao ?? 0;

  const emitirToken = (usuarioId) =>
    jwt.sign({ sub: usuarioId, v: versaoSessao(usuarioId) }, SEGREDO, { expiresIn: '2h' });

  const encerrarSessoes = (usuarioId) =>
    db.prepare(
      `INSERT INTO sessao_versao (usuario_id, versao) VALUES (?, 1)
       ON CONFLICT (usuario_id) DO UPDATE SET versao = versao + 1`
    ).run(usuarioId);

  function autenticar(req, res, next) {
    const cabecalho = req.headers.authorization || '';
    const token = cabecalho.startsWith('Bearer ') ? cabecalho.slice(7) : null;
    if (!token) return falha(res, 401, 'Token ausente');
    let dados;
    try {
      dados = jwt.verify(token, SEGREDO);
    } catch {
      return falha(res, 401, 'Token inválido ou expirado');
    }
    if ((dados.v ?? 0) !== versaoSessao(dados.sub)) return falha(res, 401, 'Sessão encerrada. Entre novamente.');
    req.usuarioId = dados.sub;
    next();
  }

  // Há bloqueio em qualquer direção entre os dois usuários?
  const existeBloqueio = (a, b) =>
    !!db.prepare(
      `SELECT 1 FROM bloqueio
       WHERE (bloqueador_id = ? AND bloqueado_id = ?) OR (bloqueador_id = ? AND bloqueado_id = ?)`
    ).get(a, b, b, a);

  // Lista de ids na query ("1,3" -> [1, 3]); ausente -> null (sem filtro).
  const listaIds = (valor) =>
    valor ? String(valor).split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0) : null;

  const modalidadesDoUsuario = db.prepare(
    `SELECT m.id, m.nome FROM usuario_modalidade um
     JOIN modalidade m ON m.id = um.modalidade_id WHERE um.usuario_id = ? ORDER BY m.nome`
  );

  const modalidadesDoLocal = db.prepare(
    `SELECT m.id, m.nome FROM local_modalidade lm
     JOIN modalidade m ON m.id = lm.modalidade_id WHERE lm.local_id = ? ORDER BY m.nome`
  );

  // ---------- Autenticação (RF01, RF02) ----------
  app.post('/auth/cadastro', (req, res) => {
    const { nome, email, senha, data_nascimento: nasc } = req.body || {};
    if (!nome || !email || !senha || !nasc) return falha(res, 400, 'Campos obrigatórios ausentes');
    if (!/^\S+@\S+\.\S+$/.test(email)) return falha(res, 400, 'E-mail inválido');
    if (String(senha).length < TAMANHO_MINIMO_SENHA) {
      return falha(res, 400, `Senha deve ter ao menos ${TAMANHO_MINIMO_SENHA} caracteres`);
    }
    const anos = idade(nasc);
    if (anos === null) return falha(res, 400, 'Data de nascimento inválida');
    if (anos < IDADE_MINIMA) return falha(res, 403, 'Cadastro permitido apenas para maiores de 18 anos');
    if (db.prepare('SELECT 1 FROM usuario WHERE email = ?').get(email)) {
      return falha(res, 409, 'E-mail já cadastrado');
    }
    const r = db
      .prepare('INSERT INTO usuario (nome, email, senha_hash, data_nascimento) VALUES (?, ?, ?, ?)')
      .run(nome, email, hashSenha(String(senha)), nasc);
    res.status(201).json({ id: Number(r.lastInsertRowid), nome, email });
  });

  app.post('/auth/login', (req, res) => {
    const { email, senha } = req.body || {};
    const u = db.prepare('SELECT * FROM usuario WHERE email = ?').get(email || '');
    if (!u || !senhaConfere(String(senha || ''), u.senha_hash)) {
      return falha(res, 401, 'Credenciais inválidas');
    }
    res.json({ token: emitirToken(u.id) });
  });

  // ---------- Senha: trocar e recuperar (RF15) ----------
  app.put('/me/senha', autenticar, (req, res) => {
    const { senha_atual: atual, nova_senha: nova } = req.body || {};
    const u = db.prepare('SELECT senha_hash FROM usuario WHERE id = ?').get(req.usuarioId);
    if (!senhaConfere(String(atual || ''), u.senha_hash)) return falha(res, 400, 'Senha atual incorreta');
    if (String(nova || '').length < TAMANHO_MINIMO_SENHA) {
      return falha(res, 400, `A nova senha deve ter ao menos ${TAMANHO_MINIMO_SENHA} caracteres`);
    }
    db.prepare('UPDATE usuario SET senha_hash = ? WHERE id = ?').run(hashSenha(String(nova)), req.usuarioId);
    encerrarSessoes(req.usuarioId);
    // Novo token para manter este aparelho conectado; os demais precisam entrar de novo.
    res.json({ token: emitirToken(req.usuarioId) });
  });

  // A resposta é a mesma exista ou não o e-mail, para não revelar quem tem conta.
  const RESPOSTA_ESQUECI = { mensagem: 'Se o e-mail estiver cadastrado, enviamos um código de 6 dígitos.' };

  app.post('/auth/esqueci-senha', (req, res) => {
    const email = String(req.body?.email || '').trim();
    const u = db.prepare('SELECT id, nome FROM usuario WHERE email = ?').get(email);
    if (u) {
      const codigo = String(randomInt(0, 1000000)).padStart(6, '0');
      db.prepare('UPDATE recuperacao_senha SET usado = 1 WHERE usuario_id = ? AND usado = 0').run(u.id);
      db.prepare('INSERT INTO recuperacao_senha (usuario_id, codigo_hash, expira_em) VALUES (?, ?, ?)')
        .run(u.id, hashSenha(codigo), Date.now() + VALIDADE_CODIGO_MS);
      enviarEmail(email, 'Nexus Sports: código para redefinir sua senha',
        `Olá, ${u.nome}! Seu código é ${codigo}. Ele vale por 15 minutos. Se não foi você, ignore esta mensagem.`);
    }
    res.json(RESPOSTA_ESQUECI);
  });

  app.post('/auth/redefinir-senha', (req, res) => {
    const { email, codigo, nova_senha: nova } = req.body || {};
    if (String(nova || '').length < TAMANHO_MINIMO_SENHA) {
      return falha(res, 400, `A nova senha deve ter ao menos ${TAMANHO_MINIMO_SENHA} caracteres`);
    }
    const invalido = () => falha(res, 400, 'Código inválido ou expirado');
    const u = db.prepare('SELECT id FROM usuario WHERE email = ?').get(String(email || '').trim());
    if (!u) return invalido();
    const pedido = db
      .prepare('SELECT * FROM recuperacao_senha WHERE usuario_id = ? AND usado = 0 ORDER BY id DESC LIMIT 1')
      .get(u.id);
    if (!pedido || pedido.expira_em < Date.now()) return invalido();
    if (pedido.tentativas >= TENTATIVAS_CODIGO) {
      return falha(res, 429, 'Muitas tentativas. Solicite um novo código.');
    }
    if (!senhaConfere(String(codigo || ''), pedido.codigo_hash)) {
      db.prepare('UPDATE recuperacao_senha SET tentativas = tentativas + 1 WHERE id = ?').run(pedido.id);
      return invalido();
    }
    db.prepare('UPDATE usuario SET senha_hash = ? WHERE id = ?').run(hashSenha(String(nova)), u.id);
    db.prepare('UPDATE recuperacao_senha SET usado = 1 WHERE id = ?').run(pedido.id);
    encerrarSessoes(u.id);
    res.json({ mensagem: 'Senha redefinida. Entre com a nova senha.' });
  });

  // ---------- Perfil e modalidades (RF03) ----------
  app.get('/modalidades', autenticar, (req, res) => {
    res.json(db.prepare('SELECT id, nome FROM modalidade ORDER BY nome').all());
  });

  app.put('/me/modalidades', autenticar, (req, res) => {
    const ids = req.body?.modalidades;
    if (!Array.isArray(ids)) return falha(res, 400, 'Informe a lista de modalidades');
    const existe = db.prepare('SELECT 1 FROM modalidade WHERE id = ?');
    if (!ids.every((i) => Number.isInteger(i) && existe.get(i))) {
      return falha(res, 400, 'Modalidade inexistente');
    }
    db.prepare('DELETE FROM usuario_modalidade WHERE usuario_id = ?').run(req.usuarioId);
    const ins = db.prepare('INSERT INTO usuario_modalidade (usuario_id, modalidade_id) VALUES (?, ?)');
    ids.forEach((i) => ins.run(req.usuarioId, i));
    res.json({ modalidades: ids });
  });

  // Perfil do próprio usuário: sem coordenadas, nem mesmo as aproximadas (RNF07).
  app.get('/me', autenticar, (req, res) => {
    const u = db
      .prepare('SELECT id, nome, email, compartilha_localizacao, bio, foto, perfil_publico FROM usuario WHERE id = ?')
      .get(req.usuarioId);
    if (!u) return falha(res, 404, 'Usuário não encontrado');
    res.json({
      ...u,
      compartilha_localizacao: !!u.compartilha_localizacao,
      perfil_publico: !!u.perfil_publico,
      modalidades: modalidadesDoUsuario.all(req.usuarioId),
    });
  });

  // ---------- Perfil e privacidade (RF14) ----------
  // Perfil privado (padrão): outros usuários veem apenas o nome.
  app.put('/me/perfil', autenticar, (req, res) => {
    const u = db.prepare('SELECT nome, bio, perfil_publico FROM usuario WHERE id = ?').get(req.usuarioId);
    const corpo = req.body || {};
    const nome = corpo.nome === undefined ? u.nome : String(corpo.nome).trim();
    const bio = corpo.bio === undefined ? u.bio : String(corpo.bio).trim();
    if (corpo.perfil_publico !== undefined && typeof corpo.perfil_publico !== 'boolean') {
      return falha(res, 400, 'Informe perfil_publico como true ou false');
    }
    const publico = corpo.perfil_publico === undefined ? !!u.perfil_publico : corpo.perfil_publico;
    if (!nome || nome.length > 60) return falha(res, 400, 'O nome deve ter entre 1 e 60 caracteres');
    if (bio && bio.length > 200) return falha(res, 400, 'A bio deve ter até 200 caracteres');
    db.prepare('UPDATE usuario SET nome = ?, bio = ?, perfil_publico = ? WHERE id = ?')
      .run(nome, bio || null, publico ? 1 : 0, req.usuarioId);
    res.json({ nome, bio: bio || null, perfil_publico: publico });
  });

  app.put('/me/foto', autenticar, (req, res) => {
    const atual = db.prepare('SELECT foto FROM usuario WHERE id = ?').get(req.usuarioId);
    try {
      const foto = salvarFoto(pastaFotosAbs, req.body?.imagem, 'perfil', atual.foto);
      db.prepare('UPDATE usuario SET foto = ? WHERE id = ?').run(foto, req.usuarioId);
      res.json({ foto });
    } catch (e) {
      falha(res, 400, e.message);
    }
  });

  // ---------- Política de localização (RF04, RN01 a RN03) ----------
  // Sem consentimento explícito nada é gravado. Com consentimento, grava-se apenas a
  // coordenada aproximada (centro de célula de ~555 m); a coordenada exata é descartada.
  app.put('/me/localizacao', autenticar, (req, res) => {
    const { consentimento, lat, lng } = req.body || {};
    if (typeof consentimento !== 'boolean') return falha(res, 400, 'Informe o consentimento (true/false)');
    if (!consentimento) {
      db.prepare(
        'UPDATE usuario SET compartilha_localizacao = 0, lat_aprox = NULL, lng_aprox = NULL WHERE id = ?'
      ).run(req.usuarioId);
      return res.json({ compartilha_localizacao: false });
    }
    if (!validarCoordenada(lat, lng)) return falha(res, 400, 'Coordenadas inválidas');
    const a = aproximarCoordenada(lat, lng);
    db.prepare(
      'UPDATE usuario SET compartilha_localizacao = 1, lat_aprox = ?, lng_aprox = ? WHERE id = ?'
    ).run(a.lat, a.lng, req.usuarioId);
    res.json({ compartilha_localizacao: true, precisao: 'aproximada (~500 m)' });
  });

  // ---------- Locais esportivos (RF05) ----------
  app.get('/locais', autenticar, (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const raio = Math.min(Number(req.query.raio_m) || RAIO_PADRAO_M, RAIO_MAXIMO_M);
    if (!validarCoordenada(lat, lng)) return falha(res, 400, 'Coordenadas inválidas');
    const filtro = listaIds(req.query.modalidades);
    const lista = db
      .prepare('SELECT id, nome, latitude, longitude, descricao FROM local_esportivo')
      .all()
      .map((l) => ({
        ...l,
        modalidades: modalidadesDoLocal.all(l.id),
        distancia_m: Math.round(haversine(lat, lng, l.latitude, l.longitude)),
      }))
      .filter((l) => l.distancia_m <= raio)
      .filter((l) => !filtro || l.modalidades.some((m) => filtro.includes(m.id)))
      .sort((a, b) => a.distancia_m - b.distancia_m);
    res.json(lista);
  });

  // ---------- Praticantes próximos (RF06, RN04 a RN07) ----------
  app.get('/usuarios/proximos', autenticar, (req, res) => {
    const eu = db.prepare('SELECT * FROM usuario WHERE id = ?').get(req.usuarioId);
    if (!eu.compartilha_localizacao) {
      return falha(res, 403, 'Compartilhe sua localização para ver praticantes próximos');
    }
    const raio = Math.min(Number(req.query.raio_m) || RAIO_PADRAO_M, RAIO_MAXIMO_M);
    // Aceita uma lista (modalidades=1,3: ao menos uma em comum) ou o filtro único modalidade_id.
    const filtro = listaIds(req.query.modalidades) ?? listaIds(req.query.modalidade_id);

    const candidatos = db
      .prepare(
        `SELECT id, nome, lat_aprox, lng_aprox, foto, perfil_publico FROM usuario
         WHERE id <> ? AND compartilha_localizacao = 1`
      )
      .all(req.usuarioId);

    const resultado = [];
    for (const c of candidatos) {
      if (existeBloqueio(req.usuarioId, c.id)) continue;
      const mods = modalidadesDoUsuario.all(c.id);
      if (filtro && !mods.some((m) => filtro.includes(m.id))) continue;
      const d = haversine(eu.lat_aprox, eu.lng_aprox, c.lat_aprox, c.lng_aprox);
      if (d > raio) continue;
      // Somente faixa de distância: coordenadas nunca saem do servidor.
      // Perfil privado: o filtro por modalidade se aplica, mas foto e modalidades não são exibidas.
      resultado.push({
        id: c.id,
        nome: c.nome,
        foto: c.perfil_publico ? c.foto : null,
        modalidades: c.perfil_publico ? mods : [],
        distancia: faixaDistancia(d),
        _d: d,
      });
    }
    resultado.sort((a, b) => a._d - b._d);
    res.json(resultado.map(({ _d, ...resto }) => resto));
  });

  // Ambos compartilham localização e estão a até RAIO_MAXIMO_M? Devolve a distância ou null.
  function distanciaEntre(a, b) {
    const [ua, ub] = [a, b].map((id) =>
      db.prepare('SELECT compartilha_localizacao, lat_aprox, lng_aprox FROM usuario WHERE id = ?').get(id)
    );
    if (!ua?.compartilha_localizacao || !ub?.compartilha_localizacao) return null;
    const d = haversine(ua.lat_aprox, ua.lng_aprox, ub.lat_aprox, ub.lng_aprox);
    return d <= RAIO_MAXIMO_M ? d : null;
  }

  const grupoEmComum = (a, b) =>
    !!db.prepare(
      `SELECT 1 FROM participante_grupo p1
       JOIN participante_grupo p2 ON p2.grupo_id = p1.grupo_id
       JOIN grupo g ON g.id = p1.grupo_id
       WHERE p1.usuario_id = ? AND p2.usuario_id = ? AND g.cancelado = 0`
    ).get(a, b);

  const conversaExiste = (a, b) =>
    !!db.prepare(
      `SELECT 1 FROM mensagem
       WHERE (remetente_id = ? AND destinatario_id = ?) OR (remetente_id = ? AND destinatario_id = ?)`
    ).get(a, b, b, a);

  // Regra de contato: sem bloqueio e (próximos, em grupo em comum ou com conversa já iniciada).
  const podeConversar = (a, b) =>
    a !== b && !existeBloqueio(a, b) &&
    (distanciaEntre(a, b) !== null || grupoEmComum(a, b) || conversaExiste(a, b));

  // Dados públicos mínimos de um usuário para listas (foto só com perfil público).
  const resumoUsuario = (id) => {
    const u = db.prepare('SELECT id, nome, foto, perfil_publico FROM usuario WHERE id = ?').get(id);
    return u && { id: u.id, nome: u.nome, foto: u.perfil_publico ? u.foto : null };
  };

  // Perfil de outro usuário. Privado: apenas o nome. Bloqueio em qualquer direção: 404.
  app.get('/usuarios/:id', autenticar, (req, res) => {
    const id = Number(req.params.id);
    const u = db.prepare('SELECT id, nome, bio, foto, perfil_publico FROM usuario WHERE id = ?').get(id);
    if (!u || existeBloqueio(req.usuarioId, id)) return falha(res, 404, 'Usuário não encontrado');
    const d = distanciaEntre(req.usuarioId, id);
    const publico = !!u.perfil_publico;
    res.json({
      id: u.id,
      nome: u.nome,
      perfil_publico: publico,
      bio: publico ? u.bio : null,
      foto: publico ? u.foto : null,
      modalidades: publico ? modalidadesDoUsuario.all(id) : [],
      distancia: d === null ? null : faixaDistancia(d),
      pode_conversar: podeConversar(req.usuarioId, id),
    });
  });

  // ---------- Grupos (RF07, RF08) ----------
  app.post('/grupos', autenticar, (req, res) => {
    const { nome, modalidade_id: modId, local_id: localId, data_hora: dataHora } = req.body || {};
    if (!nome || !modId || !localId || !dataHora) return falha(res, 400, 'Campos obrigatórios ausentes');
    if (!db.prepare('SELECT 1 FROM modalidade WHERE id = ?').get(modId)) return falha(res, 400, 'Modalidade inexistente');
    if (!db.prepare('SELECT 1 FROM local_esportivo WHERE id = ?').get(localId)) return falha(res, 400, 'Local inexistente');
    const r = db
      .prepare('INSERT INTO grupo (nome, modalidade_id, local_id, criador_id, data_hora) VALUES (?, ?, ?, ?, ?)')
      .run(nome, modId, localId, req.usuarioId, dataHora);
    const id = Number(r.lastInsertRowid);
    db.prepare('INSERT INTO participante_grupo (grupo_id, usuario_id) VALUES (?, ?)').run(id, req.usuarioId);
    res.status(201).json({ id, nome });
  });

  app.get('/grupos', autenticar, (req, res) => {
    const filtro = listaIds(req.query.modalidades) ?? listaIds(req.query.modalidade_id);
    const linhas = db
      .prepare(
        `SELECT g.id, g.nome, g.data_hora, g.criador_id, g.foto, g.cancelado, m.nome AS modalidade, l.nome AS local,
                (SELECT COUNT(*) FROM participante_grupo p WHERE p.grupo_id = g.id) AS participantes,
                EXISTS (SELECT 1 FROM participante_grupo p
                        WHERE p.grupo_id = g.id AND p.usuario_id = ?) AS participando
         FROM grupo g
         JOIN modalidade m ON m.id = g.modalidade_id
         JOIN local_esportivo l ON l.id = g.local_id
         ${filtro ? `WHERE g.modalidade_id IN (${filtro.map(() => '?').join(',') || 'NULL'})` : ''}
         ORDER BY g.data_hora`
      )
      .all(req.usuarioId, ...(filtro || []));
    // Grupos cancelados continuam visíveis apenas para quem participa.
    res.json(
      linhas
        .filter((g) => !existeBloqueio(req.usuarioId, g.criador_id))
        .map((g) => ({ ...g, participando: !!g.participando, cancelado: !!g.cancelado }))
        .filter((g) => !g.cancelado || g.participando)
    );
  });

  const buscarGrupo = (id) => db.prepare('SELECT * FROM grupo WHERE id = ?').get(Number(id));
  const participa = (grupoId, usuarioId) =>
    !!db.prepare('SELECT 1 FROM participante_grupo WHERE grupo_id = ? AND usuario_id = ?').get(grupoId, usuarioId);

  // ---------- Estado do chat do grupo por participante ----------
  const estadoChat = (grupoId, usuarioId) =>
    db.prepare('SELECT desde_id, lida_id FROM chat_grupo_membro WHERE grupo_id = ? AND usuario_id = ?')
      .get(grupoId, usuarioId) || { desde_id: 0, lida_id: 0 };

  const ultimaMensagemGrupo = (grupoId) =>
    db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM mensagem_grupo WHERE grupo_id = ?').get(grupoId).id;

  // Ao entrar, o participante passa a ver só as mensagens enviadas a partir de agora.
  const iniciarChat = (grupoId, usuarioId) => {
    const atual = ultimaMensagemGrupo(grupoId);
    db.prepare('INSERT OR REPLACE INTO chat_grupo_membro (grupo_id, usuario_id, desde_id, lida_id) VALUES (?, ?, ?, ?)')
      .run(grupoId, usuarioId, atual, atual);
  };

  // Não lidas: depois da última lida (e do início da participação), de outros e sem bloqueio.
  function naoLidasGrupo(grupoId, usuarioId) {
    const { desde_id: desde, lida_id: lida } = estadoChat(grupoId, usuarioId);
    return db
      .prepare(
        `SELECT remetente_id, COUNT(*) AS n FROM mensagem_grupo
         WHERE grupo_id = ? AND id > ? AND remetente_id <> ? GROUP BY remetente_id`
      )
      .all(grupoId, Math.max(desde, lida), usuarioId)
      .filter((l) => !existeBloqueio(usuarioId, l.remetente_id))
      .reduce((soma, l) => soma + l.n, 0);
  }

  const gruposDoUsuario = (usuarioId) =>
    db.prepare('SELECT grupo_id FROM participante_grupo WHERE usuario_id = ?').all(usuarioId).map((l) => l.grupo_id);

  // Carrega o grupo e confirma que quem chama é o organizador; responde o erro e devolve null caso contrário.
  function grupoDoDono(req, res) {
    const g = buscarGrupo(req.params.id);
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
  app.get('/grupos/:id', autenticar, (req, res) => {
    const g = buscarGrupo(req.params.id);
    if (!g || existeBloqueio(req.usuarioId, g.criador_id)) return falha(res, 404, 'Grupo não encontrado');
    const souParticipante = participa(g.id, req.usuarioId);
    if (g.cancelado && !souParticipante) return falha(res, 404, 'Grupo não encontrado');
    const modalidade = db.prepare('SELECT id, nome FROM modalidade WHERE id = ?').get(g.modalidade_id);
    const local = db.prepare('SELECT id, nome, latitude, longitude FROM local_esportivo WHERE id = ?').get(g.local_id);
    const criador = db.prepare('SELECT id, nome FROM usuario WHERE id = ?').get(g.criador_id);
    const participantes = db
      .prepare(
        `SELECT u.id, u.nome, u.foto, u.perfil_publico FROM participante_grupo p
         JOIN usuario u ON u.id = p.usuario_id WHERE p.grupo_id = ? ORDER BY u.nome`
      )
      .all(g.id);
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
      chat_nao_lidas: souParticipante ? naoLidasGrupo(g.id, req.usuarioId) : 0,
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

  app.put('/grupos/:id', autenticar, (req, res) => {
    const g = grupoDoDono(req, res);
    if (!g) return;
    const nome = req.body?.nome === undefined ? g.nome : String(req.body.nome).trim();
    const descricao = req.body?.descricao === undefined ? g.descricao : String(req.body.descricao).trim();
    if (!nome || nome.length > 60) return falha(res, 400, 'O nome deve ter entre 1 e 60 caracteres');
    if (descricao && descricao.length > 500) return falha(res, 400, 'A descrição deve ter até 500 caracteres');
    db.prepare('UPDATE grupo SET nome = ?, descricao = ? WHERE id = ?').run(nome, descricao || null, g.id);
    res.json({ id: g.id, nome, descricao: descricao || null });
  });

  app.put('/grupos/:id/foto', autenticar, (req, res) => {
    const g = grupoDoDono(req, res);
    if (!g) return;
    try {
      const foto = salvarFoto(pastaFotosAbs, req.body?.imagem, 'grupo', g.foto);
      db.prepare('UPDATE grupo SET foto = ? WHERE id = ?').run(foto, g.id);
      res.json({ foto });
    } catch (e) {
      falha(res, 400, e.message);
    }
  });

  app.post('/grupos/:id/cancelar', autenticar, (req, res) => {
    const g = grupoDoDono(req, res);
    if (!g) return;
    db.prepare('UPDATE grupo SET cancelado = 1 WHERE id = ?').run(g.id);
    res.json({ id: g.id, cancelado: true });
  });

  // O organizador remove alguém, ou o próprio participante sai (usuarioId = ele mesmo).
  app.delete('/grupos/:id/participantes/:usuarioId', autenticar, (req, res) => {
    const g = buscarGrupo(req.params.id);
    if (!g) return falha(res, 404, 'Grupo não encontrado');
    const alvo = Number(req.params.usuarioId);
    const saindo = alvo === req.usuarioId;
    if (saindo && g.criador_id === req.usuarioId) {
      return falha(res, 400, 'O organizador não pode sair; cancele o grupo');
    }
    if (!saindo && g.criador_id !== req.usuarioId) return falha(res, 403, 'Apenas o organizador pode remover participantes');
    if (!participa(g.id, alvo)) return falha(res, 404, 'Participante não encontrado');
    db.prepare('DELETE FROM participante_grupo WHERE grupo_id = ? AND usuario_id = ?').run(g.id, alvo);
    if (!saindo) db.prepare('INSERT OR IGNORE INTO grupo_removido (grupo_id, usuario_id) VALUES (?, ?)').run(g.id, alvo);
    res.json({ grupo_id: g.id, usuario_id: alvo });
  });

  app.post('/grupos/:id/entrar', autenticar, (req, res) => {
    const g = buscarGrupo(req.params.id);
    if (!g) return falha(res, 404, 'Grupo não encontrado');
    if (existeBloqueio(req.usuarioId, g.criador_id)) return falha(res, 403, 'Entrada não permitida');
    if (g.cancelado) return falha(res, 409, 'Grupo cancelado');
    if (db.prepare('SELECT 1 FROM grupo_removido WHERE grupo_id = ? AND usuario_id = ?').get(g.id, req.usuarioId)) {
      return falha(res, 403, 'Você foi removido deste grupo pelo organizador');
    }
    if (participa(g.id, req.usuarioId)) return falha(res, 409, 'Você já participa deste grupo');
    db.prepare('INSERT INTO participante_grupo (grupo_id, usuario_id) VALUES (?, ?)').run(g.id, req.usuarioId);
    iniciarChat(g.id, req.usuarioId);
    res.status(201).json({ grupo_id: g.id });
  });

  // ---------- Mensagens privadas (RF13) ----------
  const TAMANHO_MAXIMO_MENSAGEM = 1000;

  // Conversas do usuário, da mais recente para a mais antiga; conversas com bloqueio não aparecem.
  app.get('/conversas', autenticar, (req, res) => {
    const eu = req.usuarioId;
    const linhas = db
      .prepare(
        `SELECT CASE WHEN remetente_id = ? THEN destinatario_id ELSE remetente_id END AS contato_id,
                MAX(id) AS ultima_id,
                SUM(CASE WHEN destinatario_id = ? AND lida = 0 THEN 1 ELSE 0 END) AS nao_lidas
         FROM mensagem WHERE remetente_id = ? OR destinatario_id = ?
         GROUP BY contato_id ORDER BY ultima_id DESC`
      )
      .all(eu, eu, eu, eu);
    const ultima = db.prepare('SELECT texto, remetente_id, criado_em FROM mensagem WHERE id = ?');
    res.json(
      linhas
        .filter((l) => !existeBloqueio(eu, l.contato_id))
        .map((l) => {
          const m = ultima.get(l.ultima_id);
          return {
            contato: resumoUsuario(l.contato_id),
            ultima: { texto: m.texto, minha: m.remetente_id === eu, criado_em: m.criado_em },
            nao_lidas: l.nao_lidas,
          };
        })
    );
  });

  // Total de mensagens não lidas (selo da aba): privadas e de grupos, sem contar bloqueados.
  app.get('/conversas/nao-lidas', autenticar, (req, res) => {
    const linhas = db
      .prepare('SELECT remetente_id, COUNT(*) AS n FROM mensagem WHERE destinatario_id = ? AND lida = 0 GROUP BY remetente_id')
      .all(req.usuarioId);
    const privadas = linhas.filter((l) => !existeBloqueio(req.usuarioId, l.remetente_id)).reduce((s, l) => s + l.n, 0);
    const deGrupos = gruposDoUsuario(req.usuarioId).reduce((s, g) => s + naoLidasGrupo(g, req.usuarioId), 0);
    res.json({ total: privadas + deGrupos });
  });

  // Chats dos grupos em que o usuário participa e que já têm mensagens visíveis para ele.
  app.get('/conversas/grupos', autenticar, (req, res) => {
    const eu = req.usuarioId;
    const lista = [];
    for (const grupoId of gruposDoUsuario(eu)) {
      const g = db
        .prepare(
          `SELECT g.id, g.nome, g.foto, g.cancelado, m.nome AS modalidade FROM grupo g
           JOIN modalidade m ON m.id = g.modalidade_id WHERE g.id = ?`
        )
        .get(grupoId);
      const { desde_id: desde } = estadoChat(grupoId, eu);
      const ultima = db
        .prepare(
          `SELECT id, remetente_id, texto, criado_em FROM mensagem_grupo
           WHERE grupo_id = ? AND id > ? ORDER BY id DESC LIMIT 20`
        )
        .all(grupoId, desde)
        .find((m) => m.remetente_id === eu || !existeBloqueio(eu, m.remetente_id));
      if (!ultima) continue;
      lista.push({
        grupo: { ...g, cancelado: !!g.cancelado },
        ultima: {
          texto: ultima.texto,
          minha: ultima.remetente_id === eu,
          autor: resumoUsuario(ultima.remetente_id).nome,
          criado_em: ultima.criado_em,
        },
        nao_lidas: naoLidasGrupo(grupoId, eu),
      });
    }
    res.json(lista);
  });

  // ---------- Chat do grupo (RF13) ----------
  // Apenas participantes leem e escrevem; grupo cancelado fica só leitura.
  // Mensagens de quem tem bloqueio com o leitor não são exibidas para ele (RN06).
  function grupoDoParticipante(req, res) {
    const g = buscarGrupo(req.params.id);
    if (!g) {
      falha(res, 404, 'Grupo não encontrado');
      return null;
    }
    if (!participa(g.id, req.usuarioId)) {
      falha(res, 403, 'Apenas participantes acessam o chat do grupo');
      return null;
    }
    return g;
  }

  app.get('/grupos/:id/mensagens', autenticar, (req, res) => {
    const g = grupoDoParticipante(req, res);
    if (!g) return;
    const eu = req.usuarioId;
    const { desde_id: desde } = estadoChat(g.id, eu);
    const depois = Math.max(Number(req.query.depois) || 0, desde);
    const linhas = db
      .prepare(
        `SELECT * FROM (
           SELECT id, remetente_id, texto, criado_em FROM mensagem_grupo
           WHERE grupo_id = ? AND id > ? ORDER BY id DESC LIMIT 200
         ) ORDER BY id`
      )
      .all(g.id, depois);
    const autores = new Map();
    const autor = (id) => {
      if (!autores.has(id)) autores.set(id, resumoUsuario(id));
      return autores.get(id);
    };
    const mensagens = linhas
      .filter((m) => m.remetente_id === eu || !existeBloqueio(eu, m.remetente_id))
      .map((m) => ({ id: m.id, texto: m.texto, criado_em: m.criado_em, minha: m.remetente_id === eu, autor: autor(m.remetente_id) }));
    db.prepare(
      `INSERT INTO chat_grupo_membro (grupo_id, usuario_id, desde_id, lida_id) VALUES (?, ?, 0, ?)
       ON CONFLICT (grupo_id, usuario_id) DO UPDATE SET lida_id = MAX(lida_id, excluded.lida_id)`
    ).run(g.id, eu, ultimaMensagemGrupo(g.id));
    res.json({
      grupo: { id: g.id, nome: g.nome, foto: g.foto, cancelado: !!g.cancelado },
      pode_enviar: !g.cancelado,
      mensagens,
    });
  });

  app.post('/grupos/:id/mensagens', autenticar, (req, res) => {
    const g = grupoDoParticipante(req, res);
    if (!g) return;
    if (g.cancelado) return falha(res, 409, 'Grupo cancelado: o chat está disponível apenas para leitura');
    const texto = String(req.body?.texto ?? '').trim();
    if (!texto) return falha(res, 400, 'Escreva uma mensagem');
    if (texto.length > TAMANHO_MAXIMO_MENSAGEM) return falha(res, 400, `A mensagem deve ter até ${TAMANHO_MAXIMO_MENSAGEM} caracteres`);
    const r = db.prepare('INSERT INTO mensagem_grupo (grupo_id, remetente_id, texto) VALUES (?, ?, ?)').run(g.id, req.usuarioId, texto);
    const m = db.prepare('SELECT id, texto, criado_em FROM mensagem_grupo WHERE id = ?').get(Number(r.lastInsertRowid));
    res.status(201).json({ ...m, minha: true, autor: resumoUsuario(req.usuarioId) });
  });

  // Mensagens com um contato (as últimas 200, ou só as posteriores a ?depois=<id>).
  // Ao ler, as mensagens recebidas são marcadas como lidas.
  app.get('/mensagens/:id', autenticar, (req, res) => {
    const eu = req.usuarioId;
    const outro = Number(req.params.id);
    const contato = resumoUsuario(outro);
    if (!contato || outro === eu || existeBloqueio(eu, outro)) return falha(res, 404, 'Conversa não encontrada');
    const depois = Number(req.query.depois) || 0;
    const mensagens = db
      .prepare(
        `SELECT * FROM (
           SELECT id, remetente_id, texto, criado_em FROM mensagem
           WHERE ((remetente_id = ? AND destinatario_id = ?) OR (remetente_id = ? AND destinatario_id = ?)) AND id > ?
           ORDER BY id DESC LIMIT 200
         ) ORDER BY id`
      )
      .all(eu, outro, outro, eu, depois);
    db.prepare('UPDATE mensagem SET lida = 1 WHERE remetente_id = ? AND destinatario_id = ? AND lida = 0').run(outro, eu);
    res.json({
      contato,
      pode_enviar: podeConversar(eu, outro),
      mensagens: mensagens.map((m) => ({ id: m.id, texto: m.texto, minha: m.remetente_id === eu, criado_em: m.criado_em })),
    });
  });

  app.post('/mensagens/:id', autenticar, (req, res) => {
    const eu = req.usuarioId;
    const outro = Number(req.params.id);
    const texto = String(req.body?.texto ?? '').trim();
    if (!texto) return falha(res, 400, 'Escreva uma mensagem');
    if (texto.length > TAMANHO_MAXIMO_MENSAGEM) return falha(res, 400, `A mensagem deve ter até ${TAMANHO_MAXIMO_MENSAGEM} caracteres`);
    if (!resumoUsuario(outro) || outro === eu) return falha(res, 404, 'Usuário não encontrado');
    if (!podeConversar(eu, outro)) {
      return falha(res, 403, 'Você só pode conversar com praticantes próximos ou de um grupo em comum');
    }
    const r = db.prepare('INSERT INTO mensagem (remetente_id, destinatario_id, texto) VALUES (?, ?, ?)').run(eu, outro, texto);
    const m = db.prepare('SELECT id, texto, criado_em FROM mensagem WHERE id = ?').get(Number(r.lastInsertRowid));
    res.status(201).json({ ...m, minha: true });
  });

  // ---------- Fotos ----------
  // URL de capacidade: o nome aleatório (96 bits) não é enumerável e só é revelado pela API
  // a quem pode ver a foto. O nome é validado, sem acesso a outros arquivos do servidor.
  // (Sem exigir token porque o <Image> do Android não envia cabeçalhos de autenticação.)
  app.get('/fotos/:arquivo', (req, res) => {
    if (!NOME_VALIDO.test(req.params.arquivo)) return falha(res, 404, 'Foto não encontrada');
    res.sendFile(req.params.arquivo, { root: pastaFotosAbs }, (erro) => {
      if (erro && !res.headersSent) falha(res, 404, 'Foto não encontrada');
    });
  });

  // ---------- Segurança: bloquear e denunciar (RF09, RF10) ----------
  app.post('/bloqueios', autenticar, (req, res) => {
    const alvo = Number(req.body?.usuario_id);
    if (!Number.isInteger(alvo) || alvo === req.usuarioId) return falha(res, 400, 'Usuário inválido');
    if (!db.prepare('SELECT 1 FROM usuario WHERE id = ?').get(alvo)) return falha(res, 404, 'Usuário não encontrado');
    db.prepare('INSERT OR IGNORE INTO bloqueio (bloqueador_id, bloqueado_id) VALUES (?, ?)').run(req.usuarioId, alvo);
    res.status(201).json({ bloqueado_id: alvo });
  });

  app.post('/denuncias', autenticar, (req, res) => {
    const alvo = Number(req.body?.usuario_id);
    const motivo = (req.body?.motivo || '').trim();
    if (!Number.isInteger(alvo) || alvo === req.usuarioId) return falha(res, 400, 'Usuário inválido');
    if (!motivo) return falha(res, 400, 'Informe o motivo da denúncia');
    if (!db.prepare('SELECT 1 FROM usuario WHERE id = ?').get(alvo)) return falha(res, 404, 'Usuário não encontrado');
    db.prepare('INSERT INTO denuncia (denunciante_id, denunciado_id, motivo) VALUES (?, ?, ?)').run(req.usuarioId, alvo, motivo);
    res.status(201).json({ registrada: true });
  });

  return app;
}
