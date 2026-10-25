# Nexus Sports – MVP (fatia funcional do back-end)

API REST em Node.js/Express com SQLite (protótipo). O alvo de produção é MySQL, com o mesmo modelo de dados.

## Executar

```bash
cd backend
npm install
npm test          # 17 cenários automatizados (CT01–CT17)
npm run bench     # tempo de resposta da busca de próximos (500 usuários simulados)
npm start         # sobe a API em http://localhost:3000 (cria dados.sqlite)
```

Requer Node.js 22.5+ (usa `node:sqlite`).

## Rotas

| Método | Rota | Descrição |
|---|---|---|
| POST | /auth/cadastro | Cadastro (recusa menores de 18) |
| POST | /auth/login | Login, retorna token (2 h) |
| GET | /modalidades | Lista modalidades |
| PUT | /me/modalidades | Define modalidades do perfil |
| PUT | /me/localizacao | Consentimento + posição (grava só a aproximada) |
| GET | /locais | Espaços esportivos por raio |
| GET | /usuarios/proximos | Praticantes próximos (faixa de distância) |
| POST/GET | /grupos | Criar / listar grupos |
| POST | /grupos/:id/entrar | Entrar em grupo |
| POST | /bloqueios | Bloquear usuário |
| POST | /denuncias | Denunciar usuário |

## Política de localização

Consentimento explícito; apenas a coordenada aproximada (grade de 0,005° ≈ 555 m) é armazenada; outros usuários veem só faixas de distância; revogar o consentimento apaga a posição; bloqueio bilateral.

## Limitações conhecidas

Sem limitação de taxa de consultas e sem número mínimo de usuários por resultado (mitigações para ataques de trilateração, previstas como trabalho futuro). O segredo JWT padrão é apenas para protótipo (use `JWT_SECRET`).