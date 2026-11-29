# Nexus Sports

Aplicativo mobile baseado em geolocalização para conectar praticantes de esporte em espaços urbanos, com proteção da localização dos usuários. Trabalho de Conclusão de Curso em Análise e Desenvolvimento de Sistemas (Unisinos, 2026).

**Autor:** Filipe Dal Ongaro Scholtz · **Orientador:** Prof. Dr. Roberto Zanoni

## Funcionalidades

- Cadastro (somente maiores de 18 anos), login, troca e recuperação de senha
- Esportes favoritos e filtro por modalidade
- Mapa de espaços esportivos públicos, ordenados por distância, com "Como chegar" (Waze ou Google Maps)
- Praticantes próximos, exibidos apenas por faixa de distância
- Grupos com modalidade, local e horário, gestão pelo organizador e chat do grupo
- Mensagens privadas, perfil público ou privado com foto e bio, bloqueio e denúncia

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `backend/` | API REST em Node.js e Express, com banco MySQL |
| `mobile/` | Aplicativo em React Native e Expo (Android e iOS), com Expo Router |

## Back-end

Requisitos: Node.js 22.9 ou superior e MySQL 8.

```bash
cd backend
npm install
cp .env.exemplo .env    # preencha DATABASE_URL, DATABASE_URL_TESTE e JWT_SECRET
npm start               # API em http://localhost:3000; cria as tabelas e o catálogo de locais
npm run seed:demo       # opcional: praticantes e grupos de demonstração (senha: demo12345)
npm test                # 49 cenários automatizados (CT01 a CT49)
npm run bench           # precisão da aproximação e tempo de resposta da busca de próximos
```

`npm test` e `npm run bench` apagam e recriam o banco indicado em `DATABASE_URL_TESTE`; por segurança, o nome desse banco precisa conter "teste".

Variáveis opcionais: `PORT`; `MYSQL_CA` ou `MYSQL_CA_ARQUIVO` (certificado TLS de um MySQL gerenciado); `DEMO_LAT` e `DEMO_LNG` (centro dos dados de demonstração); `NODE_ENV=production` (exige `JWT_SECRET`).

## Aplicativo mobile

```bash
cd mobile
npm install
npx expo start          # abra no celular pelo Expo Go
```

Variáveis de ambiente (arquivo `mobile/.env`, fora do git, ou ambiente do EAS):

- `EXPO_PUBLIC_API_URL`: endereço da API (por exemplo, `http://IP_DO_COMPUTADOR:3000` na rede local)
- `EXPO_PUBLIC_GOOGLE_MAPS_JS_KEY`: chave da Google Maps JavaScript API, usada no mapa em WebView

APK de homologação para Android: `eas build --profile preview --platform android`.

## Homologação

API hospedada no Render (plano gratuito: hiberna após 15 minutos sem acesso, e a primeira requisição pode levar cerca de 1 minuto, o que o app sinaliza), banco MySQL gerenciado na Aiven com TLS, aplicativo Android distribuído como APK pelo EAS Build e iOS executado pelo Expo Go.

## Política de localização

- A localização só é enviada após consentimento explícito e pode ser revogada, o que apaga a posição guardada.
- O servidor guarda apenas a posição aproximada, em uma grade de 0,005° (cerca de 500 m); a coordenada exata não é gravada.
- Outros usuários veem só faixas de distância ("menos de 1 km", "1 a 2 km", "2 a 5 km" ou "mais de 5 km"), nunca coordenadas.
- Só vê praticantes próximos quem também compartilha a localização; o perfil é privado por padrão; o bloqueio vale nos dois sentidos.

## Limitações conhecidas

- As buscas de proximidade não têm limite de taxa nem número mínimo de usuários por resultado, o que reduz, mas não elimina, o risco de inferência de posição por consultas repetidas.
- O código de recuperação de senha aparece no log do servidor, em vez de ser enviado por e-mail.
- As mensagens são atualizadas a cada 4 segundos, sem entrega em tempo real nem criptografia de ponta a ponta.
- O mapa usa uma chave de demonstração do Google, com limite diário de uso.
