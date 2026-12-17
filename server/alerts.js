// Alertas = buscas salvas que rodam todo dia e viram leads.
import * as db from './db.js';
import { runSearch, jobKey, normalizeFilter, describeFilter } from './search.js';
import { sendDigest } from './notify.js';

export const TZ = process.env.TZ_APP || 'America/Sao_Paulo';

export function nowInTZ() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date()).map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) };
}

export function toLead(job, origem) {
  return {
    leadId: db.uid(),
    key: jobKey(job),
    id: job.id,
    source: job.source,
    fontes: job.fontes || [job.source],
    demo: Boolean(job.demo),
    title: job.title,
    company: job.company,
    companyLogo: job.companyLogo || '',
    city: job.city,
    state: job.state,
    remote: job.remote,
    tipo: job.tipo,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryText: job.salaryText,
    description: String(job.description || '').slice(0, 2500),
    url: job.url,
    publishedAt: job.publishedAt,
    contacts: job.contacts,
    requirements: job.requirements,
    applyHint: job.applyHint,
    score: job.score ?? 0,
    alertIds: origem ? [origem] : [],
    status: 'novo',
    encontradoEm: new Date().toISOString(),
  };
}

export function upsertLead(job, { alertId = null, status } = {}) {
  const key = jobKey(job);
  let lead = db.data.leads.find((l) => l.key === key);
  let novo = false;
  if (lead) {
    if (alertId && !lead.alertIds.includes(alertId)) lead.alertIds.push(alertId);
  } else {
    lead = toLead(job, alertId);
    db.data.leads.unshift(lead);
    novo = true;
  }
  if (status) lead.status = status;
  return { lead, novo };
}

export async function createAlert({ nome, filtro, hora }) {
  const f = normalizeFilter(filtro);
  const alert = {
    id: db.uid(),
    nome: String(nome || '').trim().slice(0, 80) || describeFilter(f),
    filtro: f,
    hora: /^\d{2}:\d{2}$/.test(hora || '') ? hora : (process.env.ALERT_TIME || '08:00'),
    ativo: true,
    criadoEm: new Date().toISOString(),
    ultimaExecucao: null,
    ultimaExecucaoDia: null,
    ultimoResultado: null,
  };
  db.data.alerts.push(alert);
  await db.save();
  return alert;
}

const rodando = new Set();

export async function runAlert(id, { notify = true } = {}) {
  const alert = db.data.alerts.find((a) => a.id === id);
  if (!alert) throw new Error('alerta não encontrado');
  if (rodando.has(id)) throw new Error('alerta já está rodando');
  rodando.add(id);
  try {
    const { jobs, stats } = await runSearch(alert.filtro);
    const novos = [];
    for (const job of jobs) {
      const { lead, novo } = upsertLead(job, { alertId: alert.id });
      if (novo) novos.push(lead);
    }
    alert.ultimaExecucao = new Date().toISOString();
    const tudoFalhou = stats.fontes.length > 0 && stats.fontes.every((f) => stats.erros[f]);
    if (tudoFalhou) {
      // sem internet / fontes fora do ar: tenta de novo em 30 min em vez de perder o dia
      alert.tentarDepois = Date.now() + 30 * 60000;
    } else {
      alert.ultimaExecucaoDia = nowInTZ().date;
      alert.tentarDepois = null;
    }
    alert.ultimoResultado = { total: jobs.length, novos: novos.length, erros: stats.erros, avisos: [] };
    await db.save();
    if (notify && novos.length) {
      const erros = await sendDigest(alert, novos);
      if (erros.length) {
        alert.ultimoResultado.avisos = erros;
        await db.save();
      }
    }
    return { alert, novos, stats };
  } finally {
    rodando.delete(id);
  }
}

/**
 * Roda os alertas que ainda não rodaram hoje.
 * ignorarHora=false: só os que já passaram do horário (abrir o app / agendador local).
 * ignorarHora=true: todos os pendentes do dia (cron diário online).
 */
export async function runDueAlerts({ ignorarHora = false } = {}) {
  const { date, hour, minute } = nowInTZ();
  const agora = hour * 60 + minute;
  const out = [];
  for (const a of [...db.data.alerts]) {
    if (!a.ativo || a.ultimaExecucaoDia === date) continue;
    if (a.tentarDepois && Date.now() < a.tentarDepois) continue;
    const [h, m] = a.hora.split(':').map(Number);
    if (!ignorarHora && agora < h * 60 + m) continue;
    try {
      const r = await runAlert(a.id);
      out.push({ nome: a.nome, novos: r.novos.length, total: r.stats.total });
      console.log(`[alerta] ${a.nome}: ${r.novos.length} novo(s) de ${r.stats.total}`);
    } catch (e) {
      out.push({ nome: a.nome, erro: e.message });
      console.error(`[alerta] ${a.nome}: ${e.message}`);
    }
  }
  return out;
}

/** Agendador local (no PC): checa a cada minuto. Online quem chama é o cron da Vercel. */
export function startScheduler() {
  const tick = () => runDueAlerts().catch((e) => console.error('[agendador]', e.message));
  setTimeout(tick, 5000);
  return setInterval(tick, 60_000);
}
