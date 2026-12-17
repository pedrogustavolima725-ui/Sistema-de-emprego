// Tira do texto da vaga: e-mails, telefones/WhatsApp, salário, requisitos e instruções de envio.

const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

const ENTITIES = {
  '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'",
  '&aacute;': 'á', '&eacute;': 'é', '&iacute;': 'í', '&oacute;': 'ó', '&uacute;': 'ú', '&atilde;': 'ã',
  '&otilde;': 'õ', '&ccedil;': 'ç', '&acirc;': 'â', '&ecirc;': 'ê', '&ocirc;': 'ô', '&agrave;': 'à',
};

/** HTML -> texto com quebras de linha preservadas. */
export function htmlToText(html) {
  if (!html) return '';
  let s = String(html)
    .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n• ')
    .replace(/<\s*\/\s*(p|div|li|ul|ol|h[1-6]|tr)\s*>/gi, '\n')
    .replace(/<\s*(p|div|h[1-6]|tr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  s = s.replace(/&[a-z#0-9]+;/gi, (e) => {
    const low = e.toLowerCase();
    if (ENTITIES[low]) return ENTITIES[low];
    const m = low.match(/^&#x?([0-9a-f]+);$/);
    if (m) {
      const code = low.startsWith('&#x') ? parseInt(m[1], 16) : parseInt(m[1], 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : ' ';
    }
    return ' ';
  });
  return s
    .split('\n')
    .map((l) => l.replace(/[ \t\r\f\v]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .trim();
}

const EMAIL_RE = /[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const BAD_EMAIL = /\.(png|jpe?g|gif|webp|svg)$|^(no-?reply|nao-?responda|donotreply)@|@(sentry|example)\./i;

export function extractEmails(text) {
  const out = new Set();
  for (const m of String(text ?? '').matchAll(EMAIL_RE)) {
    const e = m[0].replace(/[.,;:]+$/, '').toLowerCase();
    if (!BAD_EMAIL.test(e)) out.add(e);
  }
  return [...out];
}

// (61) 99999-9999 | 61 99999-9999 | +55 61 3333-4444 | 61999999999
const PHONE_RE = /(?:\+?\s?55[\s.-]?)?(?:\(\s?(\d{2})\s?\)|(?<![\d/.,-])(\d{2}))[\s.-]?(9\s?\d{4}|[2-5]\d{3})[\s.-]?(\d{4})(?![\d/.,]\d)/g;

/** Retorna [{numero:'5561999999999', exibicao:'(61) 99999-9999', celular:true, whatsapp:bool}] */
export function extractPhones(text) {
  const s = String(text ?? '');
  const out = new Map();
  for (const m of s.matchAll(PHONE_RE)) {
    const ddd = Number(m[1] || m[2]);
    if (!DDDS.has(ddd)) continue;
    const meio = m[3].replace(/\s/g, '');
    const fim = m[4];
    const celular = meio.length === 5;
    const numero = `55${ddd}${meio}${fim}`;
    const ctx = s.slice(Math.max(0, m.index - 40), m.index + m[0].length + 25).toLowerCase();
    const whatsapp = celular && /whats|zap|wpp|wa\.me/.test(ctx);
    const prev = out.get(numero);
    out.set(numero, {
      numero,
      exibicao: formatPhone(numero),
      celular,
      whatsapp: whatsapp || prev?.whatsapp || false,
    });
  }
  // Links diretos de WhatsApp.
  for (const m of s.matchAll(/(?:wa\.me\/|api\.whatsapp\.com\/send\/?\?phone=)\+?(\d{10,13})/gi)) {
    let n = m[1];
    if (!n.startsWith('55')) n = `55${n}`;
    const ddd = n.slice(2, 4);
    const resto = n.slice(4);
    if (!DDDS.has(Number(ddd))) continue;
    out.set(n, { numero: n, exibicao: formatPhone(n), celular: resto.length === 9, whatsapp: true });
  }
  return [...out.values()];
}

function formatPhone(numero) {
  const ddd = numero.slice(2, 4);
  const resto = numero.slice(4);
  return `(${ddd}) ${resto.slice(0, -4)}-${resto.slice(-4)}`;
}

const MONEY_RE = /R\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi;

function parseMoney(raw) {
  let v = raw.trim();
  if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, '').replace(',', '.');
  else if (/\.\d{3}$/.test(v) || /\.\d{3}\./.test(v)) v = v.replace(/\./g, '');
  return Number(v);
}

/** Procura valores em R$ no texto. Retorna {min, max, texto} ou null. */
export function extractSalary(text) {
  const s = String(text ?? '');
  const vals = [];
  let texto = '';
  for (const m of s.matchAll(MONEY_RE)) {
    const ctx = s.slice(Math.max(0, m.index - 60), m.index).toLowerCase();
    // ignora valores de benefícios (VR, VT, etc.)
    if (/(vale|vr|va|vt|refei|aliment|transporte|bonus|b[oô]nus|premia|comiss|seguro|plano|aux[ií]lio)[^\n]{0,25}$/.test(ctx)
      && !/sal[aá]rio|remunera|bolsa/.test(ctx.slice(-35))) continue;
    const v = parseMoney(m[1]);
    if (Number.isFinite(v) && v >= 100 && v <= 100000) {
      vals.push(v);
      if (!texto) {
        const start = Math.max(0, s.lastIndexOf('\n', m.index) + 1);
        const endNl = s.indexOf('\n', m.index);
        texto = s.slice(start, endNl === -1 ? undefined : endNl).trim().slice(0, 120);
      }
    }
    if (vals.length >= 4) break;
  }
  if (!vals.length) return null;
  return { min: Math.min(...vals.slice(0, 2)), max: Math.max(...vals.slice(0, 2)), texto };
}

const REQ_HEAD = /^(?:[•\-*\d.)\s]*)(requisitos?|pr[eé][- ]?requisitos?|qualifica[cç][oõ]es|exig[eê]ncias|perfil( desejado| do candidato)?|o que (esperamos|buscamos|procuramos|voc[eê] precisa( ter)?)|para (se candidatar|participar)|quem pode (participar|se candidatar)|necess[aá]rio|requirements?|qualifications|what (you'?ll|you will) (need|bring)|who you are|must[- ]haves?|you have)\b[^\n]{0,40}$/i;
const STOP_HEAD = /^(?:[•\-*\s]*)(benef[ií]cios|responsabilidades|atividades|atribui[cç][oõ]es|diferenciais|sobre (n[oó]s|a empresa|a vaga)|local( de trabalho)?|hor[aá]rio|jornada|sal[aá]rio|remunera[cç][aã]o|como se candidatar|etapas|informa[cç][oõ]es adicionais|o que oferecemos|benefits|perks|responsibilities|what you'?ll do|about (us|the role)|nice to have|compensation)\b/i;

/** Pega a lista "o que a empresa pede" (requisitos). */
export function extractRequirements(text) {
  const lines = String(text ?? '').split(/\n|(?<=[.;])\s+(?=[•\-])/).map((l) => l.trim()).filter(Boolean);
  const reqs = [];
  let inSection = false;
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, ' ');
    if (REQ_HEAD.test(line) && line.length < 80) {
      inSection = true;
      const after = line.split(/:\s*/).slice(1).join(': ').trim();
      if (after.length > 3) reqs.push(after);
      continue;
    }
    if (inSection) {
      if (STOP_HEAD.test(line) && line.length < 80) {
        inSection = false;
        continue;
      }
      const item = line.replace(/^(?:\s*(?:[•\-*–]|\d{1,2}[.)](?=\s)))+\s*/, '').trim();
      if (item.length > 2) reqs.push(item.slice(0, 200));
      if (reqs.length >= 10) break;
    }
  }
  if (reqs.length) return reqs;

  // Fallback: frases que soam como requisito.
  const hint = /(ensino (m[eé]dio|fundamental|superior|t[eé]cnico)|cursando|idade|anos|experi[eê]ncia|conhecimento|disponibilidade|cnh|ingl[eê]s|pacote office|excel)/i;
  for (const raw of lines) {
    if (hint.test(raw) && raw.length < 220) reqs.push(raw.replace(/^[•\-*–\s]+/, ''));
    if (reqs.length >= 6) break;
  }
  return reqs;
}

/** Como a empresa quer receber o currículo (assunto do e-mail, instruções). */
export function extractApplyHint(text) {
  const s = String(text ?? '');
  const hint = {};
  const assunto = s.match(/assunto(?: do e-?mail)?\s*[:\-–]?\s*["“'«]?([^"”'»\n]{3,80})["”'»]?/i);
  if (assunto) hint.assunto = assunto[1].trim().replace(/[.;,]+$/, '');
  const instr = s.match(/[^\n.]*(enviar|envie|encaminhar|encaminhe|mande|mandar)[^\n.]{0,20}(curr[ií]culo|cv)[^\n]*/i);
  if (instr) hint.instrucao = instr[0].trim().slice(0, 220);
  return hint;
}

/** Junta tudo. */
export function enrich(job) {
  const texto = [job.title, job.description].filter(Boolean).join('\n');
  const emails = extractEmails(texto);
  const phones = extractPhones(texto);
  const salario = job.salaryMin || job.salaryMax ? null : extractSalary(texto);
  return {
    ...job,
    salaryMin: job.salaryMin ?? salario?.min ?? null,
    salaryMax: job.salaryMax ?? salario?.max ?? null,
    salaryText: job.salaryText || salario?.texto || '',
    contacts: { emails, phones },
    requirements: extractRequirements(job.description || ''),
    applyHint: extractApplyHint(texto),
  };
}
