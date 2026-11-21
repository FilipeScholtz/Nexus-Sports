import { abrirBanco, popularBase } from './db.js';
import { criarApp } from './app.js';

const producao = process.env.NODE_ENV === 'production';
// Em produção/homologação, o servidor não sobe sem um segredo próprio para assinar os tokens.
if (producao && !process.env.JWT_SECRET) {
  console.error('Defina a variável JWT_SECRET antes de iniciar o servidor.');
  process.exit(1);
}

const db = await abrirBanco();
await popularBase(db);

const porta = Number(process.env.PORT) || 3000;
criarApp(db, { confiarProxy: producao }).listen(porta, () => console.log(`API em http://localhost:${porta}`));
