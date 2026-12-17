// Notificações: Telegram (chega no celular) e e-mail (SMTP, ex: Gmail com senha de app).
import nodemailer from 'nodemailer';
import { cfg } from './config.js';

export const telegramOn = () => Boolean(cfg('TELEGRAM_BOT_TOKEN') && cfg('TELEGRAM_CHAT_ID'));
export const smtpOn = () => Boolean(cfg('SMTP_HOST') && cfg('SMTP_USER') && cfg('SMTP_PASS'));
export const notifyEmail = () => cfg('NOTIFY_EMAIL') || cfg('SMTP_USER');

let transporter;
let transporterKey = '';
function mailer() {
  const port = Number(cfg('SMTP_PORT') || 465);
  const key = [cfg('SMTP_HOST'), port, cfg('SMTP_USER'), cfg('SMTP_PASS')].join('|');
  if (!transporter || key !== transporterKey) {
    transporter = nodemailer.createTransport({
      host: cfg('SMTP_HOST'),
      port,
      secure: port === 465,
      auth: { user: cfg('SMTP_USER'), pass: cfg('SMTP_PASS') },
    });
    transporterKey = key;
  }
  return transporter;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const brl = (n) => `R$ ${Number(n).toLocaleString('pt-BR')}`;

export function salarioTexto(l) {
  if (l.salaryMin != null && l.salaryMax != null && l.salaryMin !== l.salaryMax) return `${brl(l.salaryMin)} – ${brl(l.salaryMax)}`;
  if (l.salaryMin != null || l.salaryMax != null) return brl(l.salaryMin ?? l.salaryMax);
  return 'não informado';
}

export async function sendTelegram(text) {
  const res = await fetch(`https://api.telegram.org/bot${cfg('TELEGRAM_BOT_TOKEN')}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: cfg('TELEGRAM_CHAT_ID'), text, parse_mode: 'HTML', disable_web_page_preview: true,
    }),
  });
  if (!res.ok) throw new Error(`Telegram HTTP ${res.status}: ${(await res.text()).slice(0, 120)}`);
}

export async function sendMail({ to, subject, text, html, replyTo, attachments }) {
  await mailer().sendMail({
    from: cfg('SMTP_FROM') || cfg('SMTP_USER'),
    to, subject, text, html, replyTo, attachments,
  });
}

function leadTelegram(l) {
  const c = l.contacts || { emails: [], phones: [] };
  const linhas = [
    `<b>${esc(l.title)}</b>`,
    `🏢 ${esc(l.company || 'Empresa não informada')} · 📍 ${esc([l.city, l.state].filter(Boolean).join(' - ') || (l.remote ? 'Remoto' : '?'))}`,
    `💰 ${salarioTexto(l)}`,
  ];
  if (c.emails.length) linhas.push(`📧 ${c.emails.map(esc).join(', ')}`);
  for (const p of c.phones.slice(0, 2)) {
    linhas.push(p.celular ? `📱 <a href="https://wa.me/${p.numero}">${esc(p.exibicao)}</a> (WhatsApp)` : `☎️ ${esc(p.exibicao)}`);
  }
  if (l.url) linhas.push(`🔗 <a href="${esc(l.url)}">ver vaga</a>`);
  return linhas.join('\n');
}

/** Resumo diário dos leads novos de um alerta. */
export async function sendDigest(alert, leads) {
  const appUrl = cfg('APP_URL') || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
  const top = leads.slice(0, 8);
  const erros = [];

  if (telegramOn()) {
    const head = `🔔 <b>${leads.length} vaga(s) nova(s)</b> — ${esc(alert.nome)}\n`;
    const corpo = top.map(leadTelegram).join('\n\n');
    const rodape = leads.length > top.length ? `\n\n… e mais ${leads.length - top.length} no app.` : '';
    const link = appUrl ? `\n${esc(appUrl)}` : '';
    await sendTelegram((head + '\n' + corpo + rodape + link).slice(0, 4000)).catch((e) => erros.push(e.message));
  }

  if (smtpOn() && notifyEmail()) {
    const html = `<div style="font-family:Arial,sans-serif;max-width:640px">
<h2 style="color:#0b7a4b">${leads.length} vaga(s) nova(s) — ${esc(alert.nome)}</h2>
${leads.slice(0, 30).map((l) => {
    const c = l.contacts || { emails: [], phones: [] };
    return `<div style="border:1px solid #ddd;border-radius:8px;padding:12px;margin:10px 0">
<b style="font-size:16px">${esc(l.title)}</b><br>
${esc(l.company || '')} · ${esc([l.city, l.state].filter(Boolean).join(' - ') || (l.remote ? 'Remoto' : ''))}<br>
Salário: ${salarioTexto(l)}<br>
${c.emails.length ? `E-mail: ${c.emails.map((e) => `<a href="mailto:${esc(e)}">${esc(e)}</a>`).join(', ')}<br>` : ''}
${c.phones.length ? `Telefone: ${c.phones.map((p) => (p.celular ? `<a href="https://wa.me/${p.numero}">${esc(p.exibicao)}</a>` : esc(p.exibicao))).join(', ')}<br>` : ''}
${l.requirements?.length ? `<small>Pede: ${l.requirements.slice(0, 4).map(esc).join(' · ')}</small><br>` : ''}
${l.url ? `<a href="${esc(l.url)}">Ver vaga</a>` : ''}
</div>`;
  }).join('')}
${appUrl ? `<p><a href="${esc(appUrl)}">Abrir o Caça Vagas</a></p>` : ''}
</div>`;
    await sendMail({
      to: notifyEmail(),
      subject: `🔔 ${leads.length} vaga(s) nova(s): ${alert.nome}`,
      html,
      text: leads.map((l) => `${l.title} - ${l.company} - ${l.url}`).join('\n'),
    }).catch((e) => erros.push(e.message));
  }
  return erros;
}
