// Fotos (grupos e perfis) guardadas no banco, com nomes aleatórios.
import { randomBytes } from 'node:crypto';

export const TAMANHO_MAXIMO = 1.5 * 1024 * 1024; // 1,5 MB após decodificar
export const NOME_VALIDO = /^[a-z]+-[0-9a-f]{24}\.jpg$/;

const ehJpeg = (buf) => buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

// Grava a imagem JPEG (base64) e devolve o nome; apaga a foto anterior, se houver.
// Lança Error com mensagem amigável quando a imagem é inválida.
export async function salvarFoto(db, base64, prefixo, anterior) {
  const buf = Buffer.from(String(base64 || ''), 'base64');
  if (!ehJpeg(buf)) throw new Error('Envie uma imagem JPEG');
  if (buf.length > TAMANHO_MAXIMO) throw new Error('Imagem muito grande (máximo 1,5 MB)');
  const nome = `${prefixo}-${randomBytes(12).toString('hex')}.jpg`;
  await db.run('INSERT INTO foto (nome, dados) VALUES (?, ?)', [nome, buf]);
  if (anterior && NOME_VALIDO.test(anterior)) await db.run('DELETE FROM foto WHERE nome = ?', [anterior]);
  return nome;
}

export async function lerFoto(db, nome) {
  if (!NOME_VALIDO.test(nome)) return null;
  return (await db.get('SELECT dados FROM foto WHERE nome = ?', [nome]))?.dados ?? null;
}
