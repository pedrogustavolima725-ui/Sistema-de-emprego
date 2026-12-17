// Caça Vagas — app Express (API). Usado pelo servidor local (server/index.js) e pela Vercel (index.js na raiz).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import * as db from './db.js';
import { runSearch, SOURCES, jobKey } from './search.js';
import { AREAS, TIPOS, UFS, CIDADES_SUGERIDAS } from './niches.js';
import * as alerts from './alerts.js';
import * as notify from './notify.js';
import { setFeedProvider } from './sources/rss.js';
import { setConfigProvider, cfg, CHAVES_APP, CHAVES_SECRETAS } from './config.js';

setFeedProvider(() => db.data.settings.rssFeeds || []);
setConfigProvider(() => db.data.settings.config || {});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(__dirname, '..', 'public');
const ONLINE = Boolean(process.env.VERCEL);
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch((e) => {
  console.error(e);
  res.status(e.status || 500).json({ erro: e.message || 'erro interno' });
});
const fail = (status, message) => Object.assign(new Error(message), { status });
const EMAIL_OK = /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i;

// ---------- banco: no modo online, recarrega a cada requisição ----------
app.use('/api', wrap(async (req, res, next) => {
  await db.load();
  next();
}));

// ---------- senha ----------
// Vale a senha trocada pelo app (settings.senhaHash) ou, se não houver, APP_PASSWORD.
function segredoSenha() {
  return db.data.settings.senhaHash || process.env.APP_PASSWORD || '';
}
function hashSenha(senha, salt = crypto.randomBytes(16).toString('hex')) {
  return `${salt}:${crypto.scryptSync(senha, salt, 32).toString('hex')}`;
}
function confereSenha(senha) {
  const h = db.data.settings.senhaHash;
  const a = Buffer.from(String(senha || ''));
  if (h) {
    const [salt] = h.split(':');
    const b = Buffer.from(hashSenha(String(senha || ''), salt));
    const ref = Buffer.from(h);
    return b.length === ref.length && crypto.timingSafeEqual(b, ref);
  }
  const env = Buffer.from(process.env.APP_PASSWORD || '');
  return env.length > 0 && a.length === env.length && crypto.timingSafeEqual(a, env);
}
const assinar = (exp) => crypto.createHmac('sha256', `${segredoSenha()}|${process.env.AUTH_SECRET || ''}`).update(String(exp)).digest('base64url');
function cookieValido(req) {
  const m = String(req.headers.cookie || '').match(/(?:^|;\s*)cv_auth=([^;]+)/);
  if (!m) return false;
  const [exp, sig] = decodeURIComponent(m[1]).split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const esperado = Buffer.from(assinar(exp));
  const recebido = Buffer.from(sig);
  return esperado.length === recebido.length && crypto.timingSafeEqual(esperado, recebido);
}
const protegido = () => Boolean(segredoSenha());

const tentativas = new Map();
app.post('/api/login', express.json(), wrap(async (req, res) => {
  const ip = req.ip || 'x';
  const t = tentativas.get(ip) || { n: 0, ate: 0 };
  if (t.ate > Date.now()) throw fail(429, 'Muitas tentativas. Espere 1 minuto.');
  if (!protegido() || !confereSenha(req.body?.senha)) {
    t.n += 1;
    if (t.n >= 5) Object.assign(t, { n: 0, ate: Date.now() + 60000 });
    tentativas.set(ip, t);
    throw fail(401, 'Senha errada.');
  }
  tentativas.delete(ip);
  const exp = Date.now() + 90 * 86400000;
  const secure = req.secure || ONLINE ? '; Secure' : '';
  res.set('set-cookie', `cv_auth=${encodeURIComponent(`${exp}.${assinar(exp)}`)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${90 * 86400}${secure}`);
  res.json({ ok: true });
}));
app.post('/api/logout', (req, res) => {
  res.set('set-cookie', 'cv_auth=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});
app.get('/api/auth', (req, res) => res.json({ protegido: protegido(), logado: !protegido() || cookieValido(req) }));

// ---------- cron diário (Vercel chama com Authorization: Bearer CRON_SECRET) ----------
app.get('/api/cron', wrap(async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) throw fail(401, 'não autorizado');
  const rodados = await alerts.runDueAlerts({ ignorarHora: true });
  res.json({ rodados });
}));

// Daqui pra baixo, tudo precisa de login (se houver senha).
app.use('/api', (req, res, next) => {
  if (!protegido() || cookieValido(req)) return next();
  res.status(401).json({ erro: 'Entre com a senha.', login: true });
});

app.use(express.json({ limit: '1mb' }));

app.put('/api/senha', wrap(async (req, res) => {
  const nova = String(req.body?.nova || '');
  if (nova.length < 6) throw fail(400, 'A senha precisa de pelo menos 6 caracteres.');
  db.data.settings.senhaHash = hashSenha(nova);
  await db.save();
  const exp = Date.now() + 90 * 86400000;
  const secure = req.secure || ONLINE ? '; Secure' : '';
  res.set('set-cookie', `cv_auth=${encodeURIComponent(`${exp}.${assinar(exp)}`)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${90 * 86400}${secure}`);
  res.json({ ok: true });
}));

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
    online: ONLINE,
    protegido: protegido(),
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
  await db.save();
  res.json(lead);
}));

const STATUS = ['novo', 'visto', 'salvo', 'enviado', 'descartado'];
app.patch('/api/leads/:id', wrap(async (req, res) => {
  const lead = db.data.leads.find((l) => l.leadId === req.params.id);
  if (!lead) throw fail(404, 'lead não encontrado');
  if (STATUS.includes(req.body?.status)) lead.status = req.body.status;
  if (typeof req.body?.nota === 'string') lead.nota = req.body.nota.slice(0, 1000);
  await db.save();
  res.json(lead);
}));

app.post('/api/leads/marcar-vistos', wrap(async (req, res) => {
  let n = 0;
  for (const l of db.data.leads) {
    if (l.status === 'novo') {
      l.status = 'visto';
      n += 1;
    }
  }
  if (n) await db.save();
  res.json({ marcados: n });
}));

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
  const a = await alerts.createAlert(req.body || {});
  // roda na hora pra já trazer os primeiros leads
  const r = await alerts.runAlert(a.id, { notify: false }).catch((e) => ({ erro: e.message }));
  res.json({ alert: a, novos: r.novos?.length ?? 0 });
}));

// Chamado pelo app ao abrir: roda os alertas que já passaram do horário hoje.
app.post('/api/alerts/run-due', wrap(async (req, res) => {
  res.json({ rodados: await alerts.runDueAlerts() });
}));

app.put('/api/alerts/:id', wrap(async (req, res) => {
  const a = db.data.alerts.find((x) => x.id === req.params.id);
  if (!a) throw fail(404, 'alerta não encontrado');
  const { nome, hora, ativo } = req.body || {};
  if (typeof nome === 'string' && nome.trim()) a.nome = nome.trim().slice(0, 80);
  if (/^\d{2}:\d{2}$/.test(hora || '')) a.hora = hora;
  if (typeof ativo === 'boolean') a.ativo = ativo;
  await db.save();
  res.json(a);
}));

app.delete('/api/alerts/:id', wrap(async (req, res) => {
  db.data.alerts = db.data.alerts.filter((a) => a.id !== req.params.id);
  await db.save();
  res.json({ ok: true });
}));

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
      to: notify.notifyEmail(),
      subject: '✅ Caça Vagas conectado',
      text: 'Os leads diários vão chegar neste e-mail.',
    }).then(() => 'ok', (e) => e.message);
  }
  if (!Object.keys(out).length) throw fail(400, 'Nenhum canal configurado. Preencha Telegram ou e-mail na aba Perfil.');
  res.json(out);
}));

// ---------- perfil + currículo ----------
app.get('/api/profile', (req, res) => res.json(db.data.profile));

app.put('/api/profile', wrap(async (req, res) => {
  const p = db.data.profile;
  for (const k of ['nome', 'email', 'telefone', 'cidade', 'mensagem', 'mensagemWhats']) {
    if (typeof req.body?.[k] === 'string') p[k] = req.body[k].slice(0, 3000);
  }
  await db.save();
  res.json(p);
}));

// 4 MB: limite de upload das funções da Vercel é 4,5 MB.
app.put('/api/profile/curriculo', express.raw({ type: () => true, limit: '4mb' }), wrap(async (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || buf.length < 100) throw fail(400, 'arquivo vazio');
  if (buf.subarray(0, 5).toString() !== '%PDF-') throw fail(400, 'envie o currículo em PDF');
  await db.saveCurriculo(buf);
  const nome = decodeURIComponent(String(req.headers['x-filename'] || 'curriculo.pdf')).replace(/[^\w.\- ()À-ÿ]/g, '').slice(0, 80) || 'curriculo.pdf';
  db.data.profile.curriculo = { nome, tamanho: buf.length, em: new Date().toISOString() };
  await db.save();
  res.json(db.data.profile.curriculo);
}));

app.get('/api/profile/curriculo', wrap(async (req, res) => {
  const buf = db.data.profile.curriculo ? await db.readCurriculo() : null;
  if (!buf) return res.status(404).send('sem currículo');
  res.set('content-disposition', `inline; filename="${encodeURIComponent(db.data.profile.curriculo.nome)}"`);
  res.set('cache-control', 'private, no-store');
  res.type('application/pdf').send(buf);
}));

app.delete('/api/profile/curriculo', wrap(async (req, res) => {
  await db.deleteCurriculo();
  db.data.profile.curriculo = null;
  await db.save();
  res.json({ ok: true });
}));

// Configurações: feeds RSS + chaves (os valores secretos nunca voltam pra tela, só "configurado").
function settingsPublicas() {
  const config = {};
  for (const k of CHAVES_APP) {
    const viaEnv = Boolean(process.env[k]);
    const valor = cfg(k);
    config[k] = {
      definido: Boolean(valor),
      viaEnv,
      valor: CHAVES_SECRETAS.has(k) ? '' : (viaEnv ? '' : valor),
    };
  }
  return { rssFeeds: db.data.settings.rssFeeds, config };
}
app.get('/api/settings', (req, res) => res.json(settingsPublicas()));
app.put('/api/settings', wrap(async (req, res) => {
  if (Array.isArray(req.body?.rssFeeds)) {
    db.data.settings.rssFeeds = req.body.rssFeeds.map((s) => String(s).trim()).filter((s) => /^https?:\/\//i.test(s)).slice(0, 30);
  }
  const cfgIn = req.body?.config;
  if (cfgIn && typeof cfgIn === 'object') {
    const atual = db.data.settings.config || {};
    for (const k of CHAVES_APP) {
      if (!(k in cfgIn)) continue;
      const v = cfgIn[k];
      if (v === null) delete atual[k]; // apagar
      else if (typeof v === 'string' && v.trim()) atual[k] = v.trim().slice(0, 300);
      // string vazia = manter como está
    }
    db.data.settings.config = atual;
  }
  await db.save();
  res.json(settingsPublicas());
}));

// ---------- enviar currículo por e-mail ----------
app.post('/api/apply', wrap(async (req, res) => {
  const { job, leadId, to, assunto, mensagem } = req.body || {};
  if (!notify.smtpOn()) throw fail(400, 'Envio direto desligado: configure o e-mail (SMTP) na aba Perfil, ou use "Abrir no Gmail".');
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
    throw fail(429, `Limite de ${max} envios por dia atingido (evita cair no spam).`);
  }

  const attachments = [];
  const cv = p.curriculo ? await db.readCurriculo() : null;
  if (cv) attachments.push({ filename: p.curriculo.nome, content: cv, contentType: 'application/pdf' });
  await notify.sendMail({
    to,
    replyTo: p.email,
    subject: String(assunto || `Currículo - ${alvo.title}`).slice(0, 200),
    text: String(mensagem || '').slice(0, 5000),
    attachments,
  });

  db.data.envios.push({ key, to: to.toLowerCase(), titulo: alvo.title, empresa: alvo.company, dia: hoje, em: new Date().toISOString() });
  const { lead } = alerts.upsertLead(alvo, { status: 'enviado' });
  await db.save();
  res.json({ ok: true, anexou: attachments.length > 0, leadId: lead.leadId });
}));

app.get('/api/envios', (req, res) => res.json(db.data.envios.slice(-200).reverse()));

app.use('/api', (req, res) => res.status(404).json({ erro: 'rota não encontrada' }));

// ---------- app (no PC; online os arquivos de public/ saem direto da CDN) ----------
app.use(express.static(PUBLIC, {
  setHeaders: (res, file) => {
    if (file.endsWith('sw.js')) res.set('cache-control', 'no-cache');
  },
}));
app.get(/^\/(?!api\/).*/, (req, res) => {
  const index = path.join(PUBLIC, 'index.html');
  if (fs.existsSync(index)) res.sendFile(index);
  else res.status(404).send('Não encontrado');
});

export default app;
