// Banco do app. Dois modos:
//  - "arquivo" (padrão no seu PC): data/db.json + data/curriculo.pdf
//  - "blob" (online na Vercel): Vercel Blob privado (db.json + curriculo.pdf)
import fs from 'node:fs';
import path from 'node:path';
import { put, get, del } from '@vercel/blob';

export const MODO = process.env.STORAGE || (process.env.VERCEL ? 'blob' : 'arquivo');
export const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data');
const FILE = path.join(DATA_DIR, 'db.json');
const CV_FILE = path.join(DATA_DIR, 'curriculo.pdf');
const DB_KEY = 'caca-vagas/db.json';
const CV_KEY = 'caca-vagas/curriculo.pdf';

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
  settings: { rssFeeds: [], config: {}, senhaHash: null },
  alerts: [],
  leads: [],
  envios: [],
});

function merge(parsed) {
  const base = DEFAULT();
  return {
    ...base,
    ...parsed,
    profile: { ...base.profile, ...parsed?.profile },
    settings: { ...base.settings, ...parsed?.settings, config: { ...parsed?.settings?.config } },
  };
}

function lerArquivo() {
  try {
    return merge(JSON.parse(fs.readFileSync(FILE, 'utf8')));
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('[db] arquivo corrompido, começando do zero:', e.message);
    return DEFAULT();
  }
}

if (MODO === 'arquivo') fs.mkdirSync(DATA_DIR, { recursive: true });

/** Objeto único compartilhado pelo app (sempre o mesmo, só o conteúdo muda). */
export const data = MODO === 'arquivo' ? lerArquivo() : DEFAULT();

function substituir(novo) {
  for (const k of Object.keys(data)) delete data[k];
  Object.assign(data, novo);
}

/** Recarrega do armazenamento (no modo blob, a cada requisição). */
export async function load() {
  if (MODO === 'arquivo') return;
  const r = await get(DB_KEY, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) {
    substituir(DEFAULT());
    return;
  }
  substituir(merge(JSON.parse(await new Response(r.stream).text())));
}

const MAX_LEADS = 3000;
export async function save() {
  if (data.leads.length > MAX_LEADS) data.leads.length = MAX_LEADS;
  if (data.envios.length > 2000) data.envios = data.envios.slice(-2000);
  const json = JSON.stringify(data);
  if (MODO === 'arquivo') {
    fs.writeFileSync(`${FILE}.tmp`, json);
    fs.renameSync(`${FILE}.tmp`, FILE);
    return;
  }
  await put(DB_KEY, json, {
    access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json',
  });
}

export async function saveCurriculo(buf) {
  if (MODO === 'arquivo') {
    fs.writeFileSync(CV_FILE, buf);
    return;
  }
  await put(CV_KEY, buf, {
    access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/pdf',
  });
}

/** @returns {Promise<Buffer|null>} */
export async function readCurriculo() {
  if (MODO === 'arquivo') return fs.existsSync(CV_FILE) ? fs.readFileSync(CV_FILE) : null;
  const r = await get(CV_KEY, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return Buffer.from(await new Response(r.stream).arrayBuffer());
}

export async function deleteCurriculo() {
  if (MODO === 'arquivo') {
    fs.rmSync(CV_FILE, { force: true });
    return;
  }
  await del(CV_KEY).catch(() => {});
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
