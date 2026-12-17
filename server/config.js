// Configuração: primeiro variável de ambiente (.env / Vercel), depois o que foi salvo pelo app (aba Perfil).
let provider = () => ({});
export function setConfigProvider(fn) {
  provider = fn;
}

export function cfg(key) {
  const env = process.env[key];
  if (env) return env;
  const v = provider()?.[key];
  return v == null ? '' : String(v);
}

// Chaves que dá pra configurar pela tela (ficam no banco privado).
export const CHAVES_APP = [
  'ADZUNA_APP_ID', 'ADZUNA_APP_KEY', 'JOOBLE_KEY', 'GUPY_API_URL',
  'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID',
  'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'NOTIFY_EMAIL',
];
export const CHAVES_SECRETAS = new Set(['ADZUNA_APP_KEY', 'JOOBLE_KEY', 'TELEGRAM_BOT_TOKEN', 'SMTP_PASS']);
