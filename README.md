# 🔎 Caça Vagas

App (celular **e** computador) que busca vagas por **nicho + região + tipo + salário**, mostra o **e-mail / WhatsApp do RH** e **o que a empresa pede**, e te manda **leads diários** das vagas novas.

Exemplo: `Brasília` + `Tecnologia` + `Jovem Aprendiz` + `R$ 500 – 1.000` → lista as vagas do DF inteiro (Taguatinga, Ceilândia, Águas Claras… contam como Brasília), com contato e requisitos, e um botão pra mandar o currículo.

## O que ele faz

| Recurso | Como |
|---|---|
| Busca por nicho | 10 áreas (TI, administrativo, vendas, saúde…) + palavra-chave livre |
| Tipo de vaga | Jovem Aprendiz, Estágio, CLT, Temporário, Trainee, PJ |
| Região | cidade + UF; "Brasília" cobre todas as regiões administrativas do DF |
| Faixa salarial | mín/máx (ex: 500–1000); opção de incluir vagas sem salário informado |
| Contato da empresa | tira **e-mail**, **telefone** e **WhatsApp** do texto da vaga |
| O que pedem | lista os **requisitos** e o **assunto do e-mail** que a empresa pede |
| Enviar currículo | e-mail direto com o PDF anexado (SMTP), ou abre Gmail / app de e-mail / WhatsApp com a mensagem pronta |
| Leads diários | salva a busca como alerta → todo dia no horário escolhido manda só as vagas **novas** por Telegram e/ou e-mail |
| Leads | caixa de leads com status (novo, salvo, enviado, descartado) e exportação pra planilha (CSV) |
| Celular + PC | PWA: abre no navegador e dá pra **instalar** como app (Android, iPhone, Windows, Mac, Linux) |

## Fontes de vagas

| Fonte | Chave | Observação |
|---|---|---|
| **Gupy** | não precisa | maior portal do BR (aprendiz/estágio). Usa endereço público **não oficial** — se parar, troque `GUPY_API_URL` no `.env` |
| **Adzuna** | grátis | tem salário em muitas vagas |
| **Jooble** | grátis | agregador grande no Brasil |
| **Remotive** | não precisa | vagas remotas de TI (entra só com "incluir remoto") |
| **RSS** | não precisa | cole feeds de blogs/sites de "vagas DF" — esses costumam ter e-mail e WhatsApp do RH |

> Portais grandes (Gupy, Adzuna) quase sempre escondem o e-mail do recrutador e mandam você se candidatar pelo link. O app mostra o contato **quando ele está no anúncio** e, quando não está, dá o link da vaga + um botão "Achar e-mail do RH". Pra mais contatos diretos, adicione feeds RSS e use o filtro **"Só vagas com e-mail/WhatsApp"**.

## Rodar

Precisa de [Node.js 20.12+](https://nodejs.org).

```bash
npm install
```

```bash
npm start
```

Abra `http://localhost:3000` no PC. No terminal aparece o endereço pro **celular** (mesma rede Wi-Fi), tipo `http://192.168.0.10:3000`. No celular: menu do navegador → **Adicionar à tela inicial / Instalar app**.

Se sua rede usa proxy (empresa/faculdade), rode com `NODE_USE_ENV_PROXY=1 npm start`.

Testar sem internet, com vagas fictícias:

```bash
npm run demo
```

Testes:

```bash
npm test
```

## Configurar (opcional)

```bash
cp .env.example .env
```

- **Leads no Telegram**: crie um bot com o @BotFather e preencha `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID`.
- **Leads por e-mail + enviar currículo com anexo**: preencha `SMTP_*` (no Gmail use uma *senha de app*).
- **Mais vagas**: chaves grátis da Adzuna e Jooble.

Depois de mexer no `.env`, reinicie (`npm start`). Na aba **Alertas** tem o botão "Testar Telegram/e-mail".

## Online na Vercel

O projeto já vem pronto pra Vercel (`index.js` + `vercel.json`):

- **Banco**: Vercel Blob **privado** (perfil, leads, alertas e currículo). Conecte um Blob store privado ao projeto.
- **Senha**: defina `APP_PASSWORD` (dá pra trocar depois pela aba Perfil).
- **Leads diários**: cron da Vercel 1x por dia (`/api/cron`, ~07h de Brasília) + roda também quando você abre o app depois do horário. Defina `CRON_SECRET`.
- **Chaves** (Adzuna, Jooble, Telegram, Gmail): cole na aba **Perfil → Chaves e notificações**.
- Região `gru1` (São Paulo).

## Deixar online 24h no seu próprio servidor

O alerta diário roda dentro do servidor, então ele precisa estar ligado. Opções:

- **PC/notebook ligado** ou um Raspberry Pi em casa.
- **Docker** em qualquer VPS / Render / Railway / Fly.io:

```bash
docker build -t caca-vagas .
```

```bash
docker run -d -p 3000:3000 -v caca-vagas-data:/data --env-file .env caca-vagas
```

Se for colocar online, defina `APP_PASSWORD` no `.env` (o app pede essa senha pra abrir).

## Estrutura

```
server/
  app.js          API (Express) — usado no PC e na Vercel
  index.js        servidor local (npm start) + agendador
  config.js       chaves: .env ou salvas pela tela
  search.js       monta consultas, chama as fontes, filtra nicho/região/salário, ranqueia, tira duplicadas
  extract.js      tira e-mail, telefone/WhatsApp, salário, requisitos e "assunto" do texto da vaga
  niches.js       áreas, tipos, UFs e regiões do DF
  alerts.js       alertas diários + agendador
  notify.js       Telegram e e-mail (resumo diário e envio de currículo)
  db.js           banco: data/db.json no PC, Vercel Blob privado online
  sources/        gupy, adzuna, jooble, remotive, rss, demo
index.js          entrada da Vercel
vercel.json       região, cron diário
public/           app (PWA): index.html, app.js, styles.css, sw.js, manifest
test/             testes (node --test)
```

## API

| Método | Rota | O que faz |
|---|---|---|
| GET | `/api/meta` | áreas, tipos, UFs, fontes ativas |
| POST | `/api/search` | `{ filtro: { cidade, uf, area, tipo, salarioMin, salarioMax, palavra, incluirRemoto, incluirSemSalario, soComContato } }` |
| GET/POST/PATCH | `/api/leads` | lista / salva / muda status |
| GET | `/api/leads.csv` | exporta planilha |
| GET/POST/PUT/DELETE | `/api/alerts` | alertas diários; `POST /api/alerts/:id/run` roda na hora |
| GET/PUT | `/api/profile` | seus dados e mensagens; `PUT /api/profile/curriculo` sobe o PDF |
| POST | `/api/apply` | envia o currículo por e-mail (limite diário, não repete pro mesmo e-mail) |
