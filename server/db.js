// Banco local em JSON (data/db.json). Sem dependência nativa: roda em qualquer lugar.
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data');
const FILE = path.join(DATA_DIR, 'db.json');
export const CURRICULO_PATH = path.join(DATA_DIR, 'curriculo.pdf');

export const MENSAGEM_PADRAO = `Olá! Meu nome é {nome} e tenho interesse na vaga de {vaga} na {empresa}.
Segue meu currículo em anexo. Fico à disposição pelo telefone {telefone} ou por este e-mail.

Atenciosamente,
{nome}`;

export const WHATSAPP_PADRAO = 'Olá! Vi a vaga de {vaga} ({empresa}) e tenho interesse. Meu nome é {nome}. Posso enviar meu currículo por aqui?';

const DEFAULT = () => ({
  profile: {
    nome: '', email: '', telefone: '', cidade: '',
    mensagem: MENSAGEM_PADRAO, mensagemWhats: WHATSAPP_PADRAO, curriculo: null,
  },
  settings: { rssFeeds: [] },
  alerts: [],
  leads: [],
  envios: [],
});

function load() {
  try {
    const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    const base = DEFAULT();
    return {
      ...base,
      ...parsed,
      profile: { ...base.profile, ...parsed.profile },
      settings: { ...base.settings, ...parsed.settings },
    };
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('[db] arquivo corrompido, começando do zero:', e.message);
    return DEFAULT();
  }
}

fs.mkdirSync(DATA_DIR, { recursive: true });
export const data = load();

const MAX_LEADS = 3000;
export function save() {
  if (data.leads.length > MAX_LEADS) data.leads.length = MAX_LEADS;
  if (data.envios.length > 2000) data.envios = data.envios.slice(-2000);
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, FILE);
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
