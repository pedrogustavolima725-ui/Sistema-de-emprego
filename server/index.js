// Servidor local (PC / Docker / VPS): sobe o app e o agendador dos alertas.
import os from 'node:os';
import path from 'node:path';

try {
  process.loadEnvFile?.(path.resolve('.env'));
} catch { /* sem .env, tudo bem */ }

// Importa depois de carregar o .env.
const { default: app } = await import('./app.js');
const db = await import('./db.js');
const { SOURCES } = await import('./search.js');
const notify = await import('./notify.js');
const alerts = await import('./alerts.js');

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
