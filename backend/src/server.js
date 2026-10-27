import { abrirBanco, popularBase } from './db.js';
import { criarApp } from './app.js';

const db = abrirBanco(process.env.DB_ARQUIVO || 'dados.sqlite');
popularBase(db);

const porta = Number(process.env.PORT) || 3000;
criarApp(db, { pastaFotos: process.env.PASTA_FOTOS || 'uploads' }).listen(porta, () => console.log(`API em http://localhost:${porta}`));
