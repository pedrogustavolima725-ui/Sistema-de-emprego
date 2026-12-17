// Motor de busca: monta as consultas, chama as fontes, filtra pelo nicho/região/salário, ranqueia e tira duplicadas.
import {
  AREAS, TIPOS, norm, anyKeyword, hasKeyword, toUF, cityAliases, DF_REGIOES, UFS,
} from './niches.js';
import { enrich } from './extract.js';
import gupy from './sources/gupy.js';
import adzuna from './sources/adzuna.js';
import jooble from './sources/jooble.js';
import remotive from './sources/remotive.js';
import rss from './sources/rss.js';
import demo from './sources/demo.js';

export const SOURCES = [gupy, adzuna, jooble, remotive, rss, demo];

const num = (v) => {
  const n = Number(String(v ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function normalizeFilter(f = {}) {
  const cidade = String(f.cidade || '').trim();
  let uf = toUF(f.uf);
  if (!uf && cityAliases(cidade).length > 1) uf = 'DF';
  return {
    cidade,
    uf,
    area: AREAS[f.area] ? f.area : '',
    tipo: TIPOS[f.tipo] ? f.tipo : '',
    salarioMin: num(f.salarioMin),
    salarioMax: num(f.salarioMax),
    palavra: String(f.palavra || '').trim().slice(0, 80),
    incluirRemoto: Boolean(f.incluirRemoto),
    incluirSemSalario: f.incluirSemSalario !== false,
    soComContato: Boolean(f.soComContato),
    fontes: Array.isArray(f.fontes) && f.fontes.length ? f.fontes : null,
  };
}

/** Texto curto que descreve o filtro, ex: "Jovem Aprendiz · Tecnologia · Brasília/DF · R$ 500–1.000". */
export function describeFilter(f) {
  const brl = (n) => n.toLocaleString('pt-BR');
  const sal = f.salarioMin || f.salarioMax
    ? `R$ ${f.salarioMin ? brl(f.salarioMin) : '0'}–${f.salarioMax ? brl(f.salarioMax) : '∞'}`
    : '';
  const local = [f.cidade, f.uf].filter(Boolean).join('/');
  return [
    f.tipo && TIPOS[f.tipo].label, f.area && AREAS[f.area].label.split(' /')[0], f.palavra && `"${f.palavra}"`,
    local, f.incluirRemoto && '+remoto', sal,
  ].filter(Boolean).join(' · ') || 'Todas as vagas';
}

export function buildQueries(f) {
  const q = [];
  const add = (s) => {
    const v = s.trim();
    if (v && !q.includes(v)) q.push(v);
  };
  const tipoKw = f.tipo ? (f.tipo === 'jovem_aprendiz' ? 'aprendiz' : TIPOS[f.tipo].keywords[0]) : '';
  const areaQ = f.area ? AREAS[f.area].busca : [];
  if (f.palavra) add(`${tipoKw} ${f.palavra}`);
  if (tipoKw) {
    add(tipoKw);
    areaQ.slice(0, 2).forEach((a) => add(`${tipoKw} ${a}`));
  } else {
    areaQ.slice(0, 3).forEach(add);
  }
  if (!q.length) add('vaga');
  return q.slice(0, 4);
}

export function jobKey(job) {
  return [norm(job.title), norm(job.company), norm(job.city)].join('|');
}

const OUTROS_TIPOS_TITULO = ['aprendiz', 'estagio', 'estagiario', 'trainee', 'temporario'];

function matchRegion(job, f, text) {
  if (job.remote) return f.incluirRemoto || (!f.cidade && !f.uf);
  if (!f.cidade && !f.uf) return true;
  const jobCity = norm(job.city);
  const jobUF = toUF(job.state) || (DF_REGIOES.map(norm).includes(jobCity) ? 'DF' : '');

  if (f.uf && jobUF && jobUF !== f.uf) return false;
  if (f.cidade) {
    const aliases = cityAliases(f.cidade);
    if (jobCity) return aliases.some((a) => jobCity === a || jobCity.includes(a));
    if (jobUF && f.uf && jobUF === f.uf && aliases.length > 1) return true; // DF inteiro
    return aliases.some((a) => hasKeyword(text, a));
  }
  // só UF
  if (jobUF) return jobUF === f.uf;
  return hasKeyword(text, UFS[f.uf]) || hasKeyword(text, f.uf.toLowerCase());
}

function matchTipo(job, f, titleN, text) {
  if (!f.tipo) return { ok: true, noTitulo: false };
  const kws = TIPOS[f.tipo].keywords;
  const noTitulo = anyKeyword(titleN, kws);
  if (job.tipo === f.tipo || noTitulo) return { ok: true, noTitulo };
  if (f.tipo === 'clt' && !job.tipo) {
    return { ok: !anyKeyword(titleN, OUTROS_TIPOS_TITULO), noTitulo: false };
  }
  if (!job.tipo && anyKeyword(text, kws)) return { ok: true, noTitulo: false };
  return { ok: false };
}

function matchSalary(job, f) {
  const hasSal = job.salaryMin != null || job.salaryMax != null;
  if (!hasSal) return f.incluirSemSalario;
  if (!f.salarioMin && !f.salarioMax) return true;
  const jMin = job.salaryMin ?? job.salaryMax;
  const jMax = job.salaryMax ?? job.salaryMin;
  return (!f.salarioMin || jMax >= f.salarioMin) && (!f.salarioMax || jMin <= f.salarioMax);
}

/** Decide se a vaga entra no filtro e calcula a pontuação. */
export function scoreJob(job, f) {
  const titleN = norm(job.title);
  const text = norm(`${job.title} ${job.description} ${job.company} ${job.city}`);

  if (!matchRegion(job, f, text)) return null;
  const tipo = matchTipo(job, f, titleN, text);
  if (!tipo.ok) return null;

  let score = 0;
  if (f.area) {
    const kws = AREAS[f.area].keywords;
    if (anyKeyword(titleN, kws)) score += 4;
    else if (anyKeyword(text, kws)) score += 1;
    else return null;
  }
  if (f.palavra) {
    const words = norm(f.palavra).split(' ').filter(Boolean);
    if (!words.every((w) => hasKeyword(text, w))) return null;
    if (words.every((w) => hasKeyword(titleN, w))) score += 3;
  }
  if (!matchSalary(job, f)) return null;

  const { emails, phones } = job.contacts;
  if (f.soComContato && !emails.length && !phones.length) return null;

  if (tipo.noTitulo) score += 3;
  if (emails.length) score += 3;
  if (phones.some((p) => p.celular)) score += 2;
  else if (phones.length) score += 1;
  if (job.salaryMin != null || job.salaryMax != null) score += 1;
  const idade = job.publishedAt ? (Date.now() - new Date(job.publishedAt).getTime()) / 86400000 : 99;
  if (idade <= 3) score += 2;
  else if (idade <= 7) score += 1;
  return score;
}

function mergeDup(a, b) {
  const emails = [...new Set([...a.contacts.emails, ...b.contacts.emails])];
  const nums = new Set(a.contacts.phones.map((p) => p.numero));
  const phones = [...a.contacts.phones, ...b.contacts.phones.filter((p) => !nums.has(p.numero))];
  return {
    ...a,
    fontes: [...new Set([...(a.fontes || [a.source]), b.source])],
    contacts: { emails, phones },
    requirements: a.requirements.length ? a.requirements : b.requirements,
    salaryMin: a.salaryMin ?? b.salaryMin,
    salaryMax: a.salaryMax ?? b.salaryMax,
  };
}

/**
 * Roda a busca completa.
 * @returns {Promise<{jobs: object[], stats: object}>}
 */
export async function runSearch(rawFilter, { limit = 200 } = {}) {
  const f = normalizeFilter(rawFilter);
  const queries = buildQueries(f);
  const ativos = SOURCES.filter((s) => s.enabled()
    && (!f.fontes || f.fontes.includes(s.id))
    && (!s.onlyRemote || f.incluirRemoto));

  const porFonte = {};
  const erros = {};
  const tasks = [];
  for (const src of ativos) {
    porFonte[src.id] = 0;
    const qs = src.searchOnce ? [queries[0]] : queries;
    for (const query of qs) {
      tasks.push(
        src.search({ query, cidade: f.cidade, uf: f.uf, tipoGupy: f.tipo ? TIPOS[f.tipo].gupy : '' })
          .then((list) => {
            porFonte[src.id] += list.length;
            return list;
          })
          .catch((e) => {
            erros[src.id] = String(e.message || e).slice(0, 160);
            return [];
          }),
      );
    }
  }
  const brutos = (await Promise.all(tasks)).flat();

  const map = new Map();
  for (const raw of brutos) {
    const job = enrich(raw);
    const score = scoreJob(job, f);
    if (score == null) continue;
    const key = jobKey(job);
    const prev = map.get(key);
    if (prev) map.set(key, { ...mergeDup(prev, job), score: Math.max(prev.score, score) });
    else map.set(key, { ...job, fontes: [job.source], score });
  }

  const jobs = [...map.values()]
    .sort((a, b) => b.score - a.score
      || new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0))
    .slice(0, limit);

  return {
    jobs,
    stats: {
      filtro: f,
      descricao: describeFilter(f),
      consultas: queries,
      fontes: ativos.map((s) => s.id),
      brutos: brutos.length,
      total: jobs.length,
      comContato: jobs.filter((j) => j.contacts.emails.length || j.contacts.phones.length).length,
      porFonte,
      erros,
    },
  };
}
