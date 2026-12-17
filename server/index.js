// Caça Vagas — servidor (API + app PWA).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

try {
  process.loadEnvFile?.(path.resolve('.env'));
} catch { /* sem .env, tudo bem */ }

const db = await import('./db.js');
const { runSearch, SOURCES, jobKey } = await import('./search.js');
const { AREAS, TIPOS, UFS, CIDADES_SUGERIDAS } = await import('./niches.js');
const alerts = await import('./alerts.js');
const notify = await import('./notify.js');
const { setFeedProvider } = await import('./sources/rss.js');

setFeedProvider(() => db.data.settings.rssFeeds || []);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Senha opcional (recomendado se for colocar online): APP_PASSWORD no .env
if (process.env.APP_PASSWORD) {
  app.use((req, res, next) => {
    const [, b64 = ''] = String(req.headers.authorization || '').split(' ');
    const [, pass = ''] = Buffer.from(b64, 'base64').toString().split(':');
    if (pass === process.env.APP_PASSWORD) return next();
    res.set('WWW-Authenticate', 'Basic realm="Caca Vagas"').status(401).send('Senha necessária');
  });
}

const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => {
  console.error(e);
  res.status(e.status || 500).json({ erro: e.message || 'erro interno' });
});
const fail = (status, message) => Object.assign(new Error(message), { status });
const EMAIL_OK = /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i;

// ---------- meta ----------
app.get('/api/meta', (req, res) => {
  res.json({
    areas: Object.fromEntries(Object.entries(AREAS).map(([k, v]) => [k, v.label])),
    tipos: Object.fromEntries(Object.entries(TIPOS).map(([k, v]) => [k, v.label])),
    ufs: UFS,
    cidades: CIDADES_SUGERIDAS,
    fontes: SOURCES.map((s) => ({ id: s.id, label: s.label, ativo: s.enabled(), precisa: s.enabled() ? null : s.needs })),
    notificacoes: { telegram: notify.telegramOn(), email: notify.smtpOn() },
    envioEmail: notify.smtpOn(),
    horaPadrao: process.env.ALERT_TIME || '08:00',
    fuso: alerts.TZ,
    demo: process.env.DEMO === '1',
  });
});

// ---------- busca ----------
app.post('/api/search', wrap(async (req, res) => {
  const result = await runSearch(req.body?.filtro || {});
  const salvos = new Map(db.data.leads.map((l) => [l.key, l]));
  for (const j of result.jobs) {
    const l = salvos.get(jobKey(j));
    if (l) {
      j.leadId = l.leadId;
      j.status = l.status;
    }
  }
  res.json(result);
}));

// ---------- leads ----------
app.get('/api/leads', (req, res) => {
  const { status = 'ativos', alertId, q } = req.query;
  let list = db.data.leads;
  if (status === 'ativos') list = list.filter((l) => l.status !== 'descartado');
  else if (status !== 'todos') list = list.filter((l) => l.status === status);
  if (alertId) list = list.filter((l) => l.alertIds.includes(alertId));
  if (q) {
    const t = String(q).toLowerCase();
    list = list.filter((l) => `${l.title} ${l.company} ${l.city}`.toLowerCase().includes(t));
  }
  const offset = Number(req.query.offset) || 0;
  const limit = Math.min(Number(req.query.limit) || 100, 500);
  const contagem = { novo: 0, visto: 0, salvo: 0, enviado: 0, descartado: 0 };
  for (const l of db.data.leads) contagem[l.status] = (contagem[l.status] || 0) + 1;
  res.json({ total: list.length, contagem, leads: list.slice(offset, offset + limit) });
});

app.post('/api/leads', wrap(async (req, res) => {
  const job = req.body?.job;
  if (!job?.title) throw fail(400, 'vaga inválida');
  const { lead } = alerts.upsertLead(job, { status: req.body.status || 'salvo' });
  db.save();
  res.json(lead);
}));

const STATUS = ['novo', 'visto', 'salvo', 'enviado', 'descartado'];
app.patch('/api/leads/:id', wrap(async (req, res) => {
  const lead = db.data.leads.find((l) => l.leadId === req.params.id);
  if (!lead) throw fail(404, 'lead não encontrado');
  if (STATUS.includes(req.body?.status)) lead.status = req.body.status;
  if (typeof req.body?.nota === 'string') lead.nota = req.body.nota.slice(0, 1000);
  db.save();
  res.json(lead);
}));

app.post('/api/leads/marcar-vistos', (req, res) => {
  let n = 0;
  for (const l of db.data.leads) {
    if (l.status === 'novo') {
      l.status = 'visto';
      n += 1;
    }
  }
  db.save();
  res.json({ marcados: n });
});

app.get('/api/leads.csv', (req, res) => {
  const cols = ['status', 'title', 'company', 'city', 'state', 'salario', 'emails', 'telefones', 'whatsapp', 'url', 'requisitos', 'encontradoEm'];
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = db.data.leads.filter((l) => l.status !== 'descartado').map((l) => [
    l.status, l.title, l.company, l.city, l.state, notify.salarioTexto(l),
    l.contacts.emails.join(' '),
    l.contacts.phones.map((p) => p.exibicao).join(' '),
    l.contacts.phones.filter((p) => p.celular).map((p) => `https://wa.me/${p.numero}`).join(' '),
    l.url, (l.requirements || []).join(' | '), l.encontradoEm,
  ].map(q).join(';'));
  res.set('content-type', 'text/csv; charset=utf-8');
  res.set('content-disposition', 'attachment; filename="leads-vagas.csv"');
  res.send(`\uFEFF${cols.join(';')}\n${rows.join('\n')}`);
});

// ---------- alertas (leads diários) ----------
app.get('/api/alerts', (req, res) => {
  res.json(db.data.alerts.map((a) => ({
    ...a,
    leads: db.data.leads.filter((l) => l.alertIds.includes(a.id) && l.status !== 'descartado').length,
  })));
});

app.post('/api/alerts', wrap(async (req, res) => {
  const a = alerts.createAlert(req.body || {});
  // roda na hora pra já trazer os primeiros leads
  const r = await alerts.runAlert(a.id, { notify: false }).catch((e) => ({ erro: e.message }));
  res.json({ alert: a, novos: r.novos?.length ?? 0 });
}));

app.put('/api/alerts/:id', wrap(async (req, res) => {
  const a = db.data.alerts.find((x) => x.id === req.params.id);
  if (!a) throw fail(404, 'alerta não encontrado');
  const { nome, hora, ativo } = req.body || {};
  if (typeof nome === 'string' && nome.trim()) a.nome = nome.trim().slice(0, 80);
  if (/^\d{2}:\d{2}$/.test(hora || '')) {
    a.hora = hora;
    a.ultimaExecucaoDia = alerts.nowInTZ().date; // próximo disparo: amanhã no novo horário
  }
  if (typeof ativo === 'boolean') a.ativo = ativo;
  db.save();
  res.json(a);
}));

app.delete('/api/alerts/:id', (req, res) => {
  db.data.alerts = db.data.alerts.filter((a) => a.id !== req.params.id);
  db.save();
  res.json({ ok: true });
});

app.post('/api/alerts/:id/run', wrap(async (req, res) => {
  const r = await alerts.runAlert(req.params.id, { notify: req.body?.notificar !== false });
  res.json({ novos: r.novos.length, total: r.stats.total, erros: r.stats.erros, avisos: r.alert.ultimoResultado.avisos });
}));

app.post('/api/notify/test', wrap(async (req, res) => {
  const out = {};
  if (notify.telegramOn()) {
    out.telegram = await notify.sendTelegram('✅ Caça Vagas conectado! Os leads diários vão chegar aqui.').then(() => 'ok', (e) => e.message);
  }
  if (notify.smtpOn()) {
    out.email = await notify.sendMail({
      to: process.env.NOTIFY_EMAIL || process.env.SMTP_USER,
      subject: '✅ Caça Vagas conectado',
      text: 'Os leads diários vão chegar neste e-mail.',
    }).then(() => 'ok', (e) => e.message);
  }
  if (!Object.keys(out).length) throw fail(400, 'Nenhum canal configurado. Preencha TELEGRAM_* ou SMTP_* no .env.');
  res.json(out);
}));

// ---------- perfil + currículo ----------
app.get('/api/profile', (req, res) => res.json(db.data.profile));

app.put('/api/profile', wrap(async (req, res) => {
  const p = db.data.profile;
  for (const k of ['nome', 'email', 'telefone', 'cidade', 'mensagem', 'mensagemWhats']) {
    if (typeof req.body?.[k] === 'string') p[k] = req.body[k].slice(0, 3000);
  }
  db.save();
  res.json(p);
}));

app.put('/api/profile/curriculo', express.raw({ type: () => true, limit: '8mb' }), wrap(async (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || buf.length < 100) throw fail(400, 'arquivo vazio');
  if (buf.subarray(0, 5).toString() !== '%PDF-') throw fail(400, 'envie o currículo em PDF');
  fs.writeFileSync(db.CURRICULO_PATH, buf);
  const nome = decodeURIComponent(String(req.headers['x-filename'] || 'curriculo.pdf')).replace(/[^\w.\- ()À-ÿ]/g, '').slice(0, 80) || 'curriculo.pdf';
  db.data.profile.curriculo = { nome, tamanho: buf.length, em: new Date().toISOString() };
  db.save();
  res.json(db.data.profile.curriculo);
}));

app.get('/api/profile/curriculo', (req, res) => {
  if (!db.data.profile.curriculo || !fs.existsSync(db.CURRICULO_PATH)) return res.status(404).send('sem currículo');
  res.set('content-disposition', `inline; filename="${encodeURIComponent(db.data.profile.curriculo.nome)}"`);
  res.type('application/pdf').sendFile(db.CURRICULO_PATH);
});

app.delete('/api/profile/curriculo', (req, res) => {
  fs.rmSync(db.CURRICULO_PATH, { force: true });
  db.data.profile.curriculo = null;
  db.save();
  res.json({ ok: true });
});

app.get('/api/settings', (req, res) => res.json(db.data.settings));
app.put('/api/settings', wrap(async (req, res) => {
  if (Array.isArray(req.body?.rssFeeds)) {
    db.data.settings.rssFeeds = req.body.rssFeeds.map((s) => String(s).trim()).filter((s) => /^https?:\/\//i.test(s)).slice(0, 30);
  }
  db.save();
  res.json(db.data.settings);
}));

// ---------- enviar currículo por e-mail ----------
app.post('/api/apply', wrap(async (req, res) => {
  const { job, leadId, to, assunto, mensagem } = req.body || {};
  if (!notify.smtpOn()) throw fail(400, 'Envio direto desligado: configure SMTP_* no .env (ou use "Abrir no meu e-mail").');
  if (!EMAIL_OK.test(to || '')) throw fail(400, 'e-mail do destinatário inválido');
  const alvo = leadId ? db.data.leads.find((l) => l.leadId === leadId) : job;
  if (!alvo?.title) throw fail(400, 'vaga não encontrada');
  if (alvo.demo) throw fail(400, 'Vaga de demonstração: não dá pra enviar currículo pra empresa fictícia.');

  const p = db.data.profile;
  if (!p.nome || !EMAIL_OK.test(p.email || '')) throw fail(400, 'Preencha seu nome e e-mail na aba Perfil.');
  const key = jobKey(alvo);
  if (db.data.envios.some((e) => e.key === key && e.to === to.toLowerCase())) {
    throw fail(409, 'Você já mandou currículo pra esse e-mail nessa vaga.');
  }
  const hoje = alerts.nowInTZ().date;
  const max = Number(process.env.MAX_ENVIOS_DIA || 25);
  if (db.data.envios.filter((e) => e.dia === hoje).length >= max) {
    throw fail(429, `Limite de ${max} envios por dia atingido (evita cair no spam). Ajuste MAX_ENVIOS_DIA.`);
  }

  const attachments = [];
  if (p.curriculo && fs.existsSync(db.CURRICULO_PATH)) {
    attachments.push({ filename: p.curriculo.nome, path: db.CURRICULO_PATH, contentType: 'application/pdf' });
  }
  await notify.sendMail({
    to,
    replyTo: p.email,
    subject: String(assunto || `Currículo - ${alvo.title}`).slice(0, 200),
    text: String(mensagem || '').slice(0, 5000),
    attachments,
  });

  db.data.envios.push({ key, to: to.toLowerCase(), titulo: alvo.title, empresa: alvo.company, dia: hoje, em: new Date().toISOString() });
  const { lead } = alerts.upsertLead(alvo, { status: 'enviado' });
  db.save();
  res.json({ ok: true, anexou: attachments.length > 0, leadId: lead.leadId });
}));

app.get('/api/envios', (req, res) => res.json(db.data.envios.slice(-200).reverse()));

// ---------- app ----------
app.use(express.static(path.join(__dirname, '..', 'public'), {
  setHeaders: (res, file) => {
    if (file.endsWith('sw.js')) res.set('cache-control', 'no-cache');
  },
}));
app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
app.listen(PORT, HOST, () => {
  const ips = Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log(`\n🔎 Caça Vagas rodando:\n   PC:      http://localhost:${PORT}`);
  for (const ip of ips) console.log(`   Celular: http://${ip}:${PORT}  (mesma rede Wi-Fi)`);
  const ativas = SOURCES.filter((s) => s.enabled()).map((s) => s.label);
  console.log(`   Fontes:  ${ativas.join(', ') || 'nenhuma'}`);
  console.log(`   Alertas: ${db.data.alerts.filter((a) => a.ativo).length} ativo(s) · Telegram ${notify.telegramOn() ? 'on' : 'off'} · E-mail ${notify.smtpOn() ? 'on' : 'off'}\n`);
});

if (process.env.SCHEDULER_DISABLED !== '1') alerts.startScheduler();
