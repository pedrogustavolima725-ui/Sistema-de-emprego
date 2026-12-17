// Caça Vagas — front-end (sem build, roda em qualquer navegador moderno).
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const isRaw = body instanceof Blob;
  const res = await fetch(path, {
    method,
    headers: body && !isRaw ? { 'content-type': 'application/json', ...headers } : headers,
    body: body ? (isRaw ? body : JSON.stringify(body)) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.login) {
    mostrarLogin();
    throw new Error('Entre com a senha.');
  }
  if (!res.ok) throw new Error(data.erro || `Erro ${res.status}`);
  return data;
}

// ---------- login ----------
function mostrarLogin() {
  $('#login').hidden = false;
  setTimeout(() => $('#form-login').senha.focus(), 50);
}
$('#form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const senha = e.target.senha.value;
  $('#login-erro').textContent = '';
  try {
    const res = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ senha }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.erro || 'Não deu pra entrar');
    location.reload();
  } catch (err) {
    $('#login-erro').textContent = err.message;
  }
});

const state = {
  meta: null,
  profile: null,
  results: [],
  rf: 'todos',
  ordem: 'score',
  leadsStatus: 'ativos',
  jobs: new Map(),
  ultimoFiltro: null,
  novos: 0,
};

// ---------- utilidades ----------
let toastTimer;
function toast(msg, ms = 3200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

const brl = (n) => `R$ ${Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
function salario(j) {
  if (j.salaryMin != null && j.salaryMax != null && j.salaryMin !== j.salaryMax) return `${brl(j.salaryMin)} – ${brl(j.salaryMax)}`;
  if (j.salaryMin != null || j.salaryMax != null) return brl(j.salaryMin ?? j.salaryMax);
  return '';
}

const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
function quando(iso) {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const dias = Math.round((t - Date.now()) / 86400000);
  if (dias === 0) return 'hoje';
  if (Math.abs(dias) < 30) return rtf.format(dias, 'day');
  return rtf.format(Math.round(dias / 30), 'month');
}

function ufSigla(estado) {
  if (!estado) return '';
  if (estado.length === 2) return estado.toUpperCase();
  const m = Object.entries(state.meta?.ufs || {}).find(([, nome]) => nome.toLowerCase() === estado.toLowerCase());
  return m ? m[0] : estado;
}

function local(j) {
  if (j.remote && !j.city) return 'Remoto';
  return [j.city, ufSigla(j.state)].filter(Boolean).join(' - ') || (j.remote ? 'Remoto' : 'Local não informado');
}

function preencher(tpl, j) {
  const p = state.profile || {};
  return String(tpl || '')
    .replaceAll('{nome}', p.nome || '[seu nome]')
    .replaceAll('{vaga}', j.title || 'vaga')
    .replaceAll('{empresa}', j.company || 'empresa')
    .replaceAll('{telefone}', p.telefone || '[seu telefone]')
    .replaceAll('{email}', p.email || '[seu e-mail]')
    .replaceAll('{cidade}', p.cidade || '');
}

function descreverFiltro(f) {
  const m = state.meta;
  const sal = f.salarioMin || f.salarioMax
    ? `R$ ${f.salarioMin ? Number(f.salarioMin).toLocaleString('pt-BR') : '0'}–${f.salarioMax ? Number(f.salarioMax).toLocaleString('pt-BR') : '∞'}`
    : '';
  return [
    f.tipo && m.tipos[f.tipo], f.area && m.areas[f.area].split(' /')[0], f.palavra && `"${f.palavra}"`,
    [f.cidade, f.uf].filter(Boolean).join('/'), f.incluirRemoto && '+remoto', sal,
  ].filter(Boolean).join(' · ') || 'Todas as vagas';
}

// ---------- abas ----------
function abrirAba(nome) {
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === nome));
  $$('.panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${nome}`));
  if (location.hash !== `#${nome}`) history.replaceState(null, '', `#${nome}`);
  if (nome === 'leads') carregarLeads();
  if (nome === 'alertas') carregarAlertas();
  if (nome === 'perfil') carregarPerfil();
  window.scrollTo({ top: 0 });
}
$$('.tab').forEach((t) => t.addEventListener('click', () => abrirAba(t.dataset.tab)));

// ---------- cartão de vaga ----------
function jobCard(j, ctx) {
  const k = `${ctx}:${j.leadId || j.id}`;
  state.jobs.set(k, j);
  const c = j.contacts || { emails: [], phones: [] };
  const tipo = j.tipo && state.meta.tipos[j.tipo];
  const sal = salario(j);
  const demo = j.demo;
  const bloqueio = demo ? 'disabled title="Vaga fictícia (demonstração)"' : '';
  const inicial = esc((j.company || j.title || '?').trim()[0]?.toUpperCase() || '?');
  const logo = j.companyLogo
    ? `<img class="logo" src="${esc(j.companyLogo)}" alt="" loading="lazy" onerror="this.outerHTML='<div class=logo>${inicial}</div>'">`
    : `<div class="logo">${inicial}</div>`;

  const contatos = [
    ...c.emails.map((e) => `<div class="contact">✉️ <a href="mailto:${esc(e)}">${esc(e)}</a><button class="copy" data-copy="${esc(e)}">copiar</button></div>`),
    ...c.phones.map((p) => (p.celular
      ? `<div class="contact">📱 <a href="tel:+${p.numero}">${esc(p.exibicao)}</a>${p.whatsapp ? ' <span class="small muted">WhatsApp</span>' : ''}<button class="copy" data-copy="${esc(p.exibicao)}">copiar</button></div>`
      : `<div class="contact">☎️ <a href="tel:+${p.numero}">${esc(p.exibicao)}</a><button class="copy" data-copy="${esc(p.exibicao)}">copiar</button></div>`)),
  ].join('');

  const reqs = j.requirements?.length
    ? `<details class="reqs"><summary>📋 O que a empresa pede (${j.requirements.length})</summary><ul>${j.requirements.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></details>`
    : '';
  const h = j.applyHint || {};
  const hint = h.instrucao || h.assunto
    ? `<div class="hint">📌 ${h.instrucao ? esc(h.instrucao) : ''}${h.assunto ? `${h.instrucao ? '<br>' : ''}<b>Assunto pedido:</b> ${esc(h.assunto)}` : ''}</div>`
    : '';

  const celular = c.phones.find((p) => p.celular);
  const rhBusca = `https://www.google.com/search?q=${encodeURIComponent(`"${j.company || j.title}" RH enviar currículo e-mail ${j.city || ''}`)}`;
  const botoes = [
    c.emails.length ? '<button class="btn primary" data-act="enviar">✉️ Enviar currículo</button>' : '',
    celular ? `<button class="btn wa" data-act="whats" data-num="${celular.numero}" ${bloqueio}>WhatsApp</button>` : '',
    j.url ? `<a class="btn" href="${esc(j.url)}" target="_blank" rel="noopener">Ver vaga / candidatar</a>` : '',
    !c.emails.length && j.company ? `<a class="btn ghost" href="${rhBusca}" target="_blank" rel="noopener">🔍 Achar e-mail do RH</a>` : '',
  ];
  if (ctx === 'busca') {
    botoes.push(j.leadId
      ? '<button class="btn ghost" disabled>★ Salvo</button>'
      : '<button class="btn ghost" data-act="salvar">☆ Salvar</button>');
  } else {
    if (j.status !== 'salvo' && j.status !== 'enviado') botoes.push('<button class="btn ghost" data-act="st" data-st="salvo">☆ Salvar</button>');
    if (j.status !== 'enviado') botoes.push('<button class="btn ghost" data-act="st" data-st="enviado">✔ Já enviei</button>');
    botoes.push(j.status === 'descartado'
      ? '<button class="btn ghost" data-act="st" data-st="visto">Restaurar</button>'
      : '<button class="btn ghost danger" data-act="st" data-st="descartado">Descartar</button>');
  }

  const quandoTxt = quando(j.publishedAt);
  return `<article class="card job" data-k="${esc(k)}">
    <div class="job-head">${logo}
      <div>
        <h4>${esc(j.title)}</h4>
        <div class="meta">${esc(j.company || 'Empresa não informada')} · ${esc(local(j))}${quandoTxt ? ` · ${quandoTxt}` : ''}</div>
      </div>
    </div>
    <div class="tags">
      ${demo ? '<span class="tag demo">DEMO</span>' : ''}
      ${ctx === 'lead' ? `<span class="tag st">${esc(j.status)}</span>` : ''}
      ${tipo ? `<span class="tag tipo">${esc(tipo)}</span>` : ''}
      ${sal ? `<span class="tag sal">💰 ${sal}</span>` : '<span class="tag">salário não informado</span>'}
      ${j.remote ? '<span class="tag">Remoto</span>' : ''}
      ${demo ? '' : (j.fontes || [j.source]).map((f) => `<span class="tag">${esc(f)}</span>`).join('')}
    </div>
    ${contatos ? `<div class="contacts">${contatos}</div>` : '<div class="no-contact">Sem e-mail/telefone no anúncio — candidate-se pelo link ou busque o RH.</div>'}
    ${hint}
    ${reqs}
    <div class="actions">${botoes.filter(Boolean).join('')}</div>
  </article>`;
}

async function onListClick(e) {
  const copy = e.target.closest('[data-copy]');
  if (copy) {
    await navigator.clipboard?.writeText(copy.dataset.copy).catch(() => {});
    toast('Copiado!');
    return;
  }
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const card = btn.closest('[data-k]');
  const j = card && state.jobs.get(card.dataset.k);
  if (!j) return;
  const act = btn.dataset.act;
  try {
    if (act === 'enviar') abrirEnvio(j);
    if (act === 'whats') {
      const msg = preencher(state.profile?.mensagemWhats, j);
      window.open(`https://wa.me/${btn.dataset.num}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
      if (!j.leadId) await salvarLead(j, 'salvo');
    }
    if (act === 'salvar') {
      await salvarLead(j, 'salvo');
      toast('Salvo nos seus leads ★');
      renderResultados();
    }
    if (act === 'st') {
      const lead = await api(`/api/leads/${j.leadId}`, { method: 'PATCH', body: { status: btn.dataset.st } });
      Object.assign(j, lead);
      toast({ salvo: 'Salvo ★', enviado: 'Marcado como enviado ✔', descartado: 'Descartado', visto: 'Restaurado' }[btn.dataset.st]);
      carregarLeads();
    }
  } catch (err) {
    toast(err.message);
  }
}
$('#resultados').addEventListener('click', onListClick);
$('#leads-list').addEventListener('click', onListClick);

async function salvarLead(j, status) {
  const lead = await api('/api/leads', { method: 'POST', body: { job: j, status } });
  j.leadId = lead.leadId;
  j.status = lead.status;
  atualizarBadge();
  return lead;
}

// ---------- enviar currículo ----------
let envioAtual = null;
function abrirEnvio(j) {
  envioAtual = j;
  const f = $('#form-enviar');
  const emails = j.contacts.emails;
  f.to.value = emails[0] || '';
  $('#env-emails').innerHTML = emails.map((e) => `<option value="${esc(e)}">`).join('');
  f.assunto.value = j.applyHint?.assunto || `Currículo - ${j.title}`;
  f.mensagem.value = preencher(state.profile?.mensagem, j);
  $('#env-vaga').textContent = `${j.title} · ${j.company || ''}`;
  const cv = state.profile?.curriculo;
  $('#env-anexo').innerHTML = cv
    ? `📎 Currículo anexado: <b>${esc(cv.nome)}</b>`
    : '⚠️ Sem currículo salvo — adicione seu PDF na aba <b>Perfil</b>.';
  if (j.demo) $('#env-anexo').innerHTML += '<br>🚫 <b>Vaga fictícia (demo):</b> dá pra ver o formulário, mas o envio fica bloqueado.';
  const direto = $('#env-direto');
  direto.disabled = !state.meta.envioEmail || j.demo;
  direto.title = state.meta.envioEmail ? '' : 'Configure SMTP no .env pra enviar direto com anexo';
  direto.textContent = state.meta.envioEmail ? 'Enviar agora (com anexo)' : 'Envio direto (configure SMTP)';
  $$('#form-enviar button[value=gmail], #form-enviar button[value=mailto]').forEach((b) => { b.disabled = Boolean(j.demo); });
  $('#dlg-enviar').showModal();
}

$('#dlg-enviar').addEventListener('close', async () => {
  const modo = $('#dlg-enviar').returnValue;
  const j = envioAtual;
  const f = $('#form-enviar');
  if (!j || modo === 'cancelar' || !modo) return;
  const to = f.to.value.trim();
  const assunto = f.assunto.value.trim();
  const mensagem = f.mensagem.value;
  try {
    if (modo === 'servidor') {
      toast('Enviando…', 10000);
      const r = await api('/api/apply', { method: 'POST', body: { job: j, leadId: j.leadId, to, assunto, mensagem } });
      j.leadId = r.leadId;
      j.status = 'enviado';
      toast(r.anexou ? 'Currículo enviado com anexo ✔' : 'E-mail enviado (sem anexo: suba seu PDF no Perfil)');
      atualizarBadge();
    } else {
      const url = modo === 'gmail'
        ? `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(assunto)}&body=${encodeURIComponent(mensagem)}`
        : `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(mensagem)}`;
      window.open(url, '_blank', 'noopener');
      if (!j.leadId) await salvarLead(j, 'salvo');
      toast('Anexe o PDF do currículo antes de mandar. Depois marque “Já enviei” em Leads.', 5000);
    }
  } catch (err) {
    toast(err.message, 5000);
  }
});

// ---------- busca ----------
const form = $('#form-busca');

function lerFiltro() {
  const fd = new FormData(form);
  return {
    cidade: fd.get('cidade').trim(),
    uf: fd.get('uf'),
    area: fd.get('area'),
    tipo: fd.get('tipo'),
    salarioMin: fd.get('salarioMin'),
    salarioMax: fd.get('salarioMax'),
    palavra: fd.get('palavra').trim(),
    incluirSemSalario: form.incluirSemSalario.checked,
    soComContato: form.soComContato.checked,
    incluirRemoto: form.incluirRemoto.checked,
  };
}

function aplicarFiltro(f) {
  for (const k of ['cidade', 'uf', 'area', 'tipo', 'salarioMin', 'salarioMax', 'palavra']) {
    if (f[k] != null) form[k].value = f[k];
  }
  for (const k of ['incluirSemSalario', 'soComContato', 'incluirRemoto']) {
    if (typeof f[k] === 'boolean') form[k].checked = f[k];
  }
  marcarChipSalario();
}

function marcarChipSalario() {
  $$('#chips-salario .chip').forEach((c) => c.classList.toggle('on',
    c.dataset.min === form.salarioMin.value && c.dataset.max === form.salarioMax.value));
}
$('#chips-salario').addEventListener('click', (e) => {
  const c = e.target.closest('.chip');
  if (!c) return;
  form.salarioMin.value = c.dataset.min;
  form.salarioMax.value = c.dataset.max;
  marcarChipSalario();
});
form.salarioMin.addEventListener('input', marcarChipSalario);
form.salarioMax.addEventListener('input', marcarChipSalario);

form.cidade.addEventListener('change', () => {
  const c = form.cidade.value.trim().toLowerCase();
  const df = ['brasília', 'brasilia', 'taguatinga', 'ceilândia', 'águas claras', 'samambaia', 'gama', 'sobradinho', 'planaltina'];
  if (df.includes(c) && !form.uf.value) form.uf.value = 'DF';
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const filtro = lerFiltro();
  state.ultimoFiltro = filtro;
  localStorage.setItem('filtro', JSON.stringify(filtro));
  const btn = $('#btn-buscar');
  btn.disabled = true;
  btn.textContent = 'Buscando…';
  $('#resultado-resumo').hidden = true;
  $('#resultado-filtros').hidden = true;
  $('#resultados').innerHTML = '<div class="loading"><div class="spinner"></div>Procurando vagas em todas as fontes…</div>';
  try {
    const r = await api('/api/search', { method: 'POST', body: { filtro } });
    state.results = r.jobs;
    state.stats = r.stats;
    renderResumo();
    renderResultados();
    $('#resultado-resumo').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    $('#resultados').innerHTML = `<div class="empty"><div class="big">⚠️</div>${esc(err.message)}</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Buscar vagas';
  }
});

const NOMES_FONTE = () => Object.fromEntries(state.meta.fontes.map((f) => [f.id, f.label]));

function renderResumo() {
  const s = state.stats;
  const nomes = NOMES_FONTE();
  const fontes = Object.entries(s.porFonte).map(([id, n]) => `${esc(nomes[id] || id)}: ${n}`).join(' · ');
  const erros = Object.entries(s.erros).map(([id, m]) => `<div class="erro small">⚠️ ${esc(nomes[id] || id)}: ${esc(m)}</div>`).join('');
  $('#resultado-resumo').innerHTML = `<strong>${s.total} vaga${s.total === 1 ? '' : 's'}</strong> · ${s.comContato} com e-mail/telefone
    <div class="muted small">${esc(s.descricao)}</div>
    <div class="fontes">Analisadas ${s.brutos} vagas — ${fontes || 'nenhuma fonte ativa'}</div>${erros}`;
  $('#resultado-resumo').hidden = false;
  $('#resultado-filtros').hidden = s.total === 0;
}

function renderResultados() {
  let list = [...state.results];
  if (state.rf === 'email') list = list.filter((j) => j.contacts.emails.length);
  if (state.rf === 'whats') list = list.filter((j) => j.contacts.phones.some((p) => p.celular));
  if (state.rf === 'salario') list = list.filter((j) => j.salaryMin != null || j.salaryMax != null);
  if (state.ordem === 'data') list.sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));
  if (state.ordem === 'salario') list.sort((a, b) => (b.salaryMax ?? b.salaryMin ?? -1) - (a.salaryMax ?? a.salaryMin ?? -1));

  if (!state.results.length) {
    $('#resultados').innerHTML = `<div class="empty"><div class="big">🕵️</div>
      <b>Nenhuma vaga com esse filtro agora.</b><br>
      Tente: marcar “incluir vagas sem salário”, tirar o salário máximo, deixar só o estado (UF) ou trocar a área.<br>
      Ou crie um alerta diário: o app avisa quando aparecer.</div>`;
    return;
  }
  $('#resultados').innerHTML = list.length
    ? list.map((j) => jobCard(j, 'busca')).join('')
    : '<div class="empty">Nenhuma vaga nesse filtro rápido.</div>';
}

$('#resultado-filtros').addEventListener('click', (e) => {
  const c = e.target.closest('[data-rf]');
  if (!c) return;
  state.rf = c.dataset.rf;
  $$('#resultado-filtros [data-rf]').forEach((x) => x.classList.toggle('on', x === c));
  renderResultados();
});
$('#ordem').addEventListener('change', (e) => {
  state.ordem = e.target.value;
  renderResultados();
});

// ---------- alertas ----------
let alertaFiltro = null;
function abrirCriarAlerta(filtro) {
  alertaFiltro = filtro;
  const f = $('#form-alerta');
  $('#alerta-desc').textContent = descreverFiltro(filtro);
  f.nome.value = descreverFiltro(filtro).slice(0, 80);
  f.hora.value = state.meta.horaPadrao;
  $('#dlg-alerta').showModal();
}
$('#btn-salvar-alerta').addEventListener('click', () => abrirCriarAlerta(lerFiltro()));

$('#dlg-alerta').addEventListener('close', async () => {
  if ($('#dlg-alerta').returnValue !== 'ok' || !alertaFiltro) return;
  const f = $('#form-alerta');
  try {
    toast('Criando alerta e buscando os primeiros leads…', 15000);
    const r = await api('/api/alerts', { method: 'POST', body: { nome: f.nome.value, hora: f.hora.value, filtro: alertaFiltro } });
    toast(`Alerta criado! ${r.novos} lead(s) já na aba Leads. Próximos: todo dia às ${r.alert.hora}.`, 5000);
    atualizarBadge();
    if ($('#tab-alertas').classList.contains('active')) carregarAlertas();
  } catch (err) {
    toast(err.message);
  }
});

const PRESETS = [
  { nome: 'Jovem Aprendiz · TI · Brasília · R$500–1.000', f: { cidade: 'Brasília', uf: 'DF', area: 'tecnologia', tipo: 'jovem_aprendiz', salarioMin: 500, salarioMax: 1000, incluirSemSalario: true } },
  { nome: 'Jovem Aprendiz · qualquer área · Brasília', f: { cidade: 'Brasília', uf: 'DF', tipo: 'jovem_aprendiz', incluirSemSalario: true } },
  { nome: 'Jovem Aprendiz · Administrativo · DF', f: { uf: 'DF', area: 'administracao', tipo: 'jovem_aprendiz', incluirSemSalario: true } },
  { nome: 'Estágio · TI · Brasília', f: { cidade: 'Brasília', uf: 'DF', area: 'tecnologia', tipo: 'estagio', incluirSemSalario: true } },
];
$('#presets').innerHTML = PRESETS.map((p, i) => `<button class="chip" data-p="${i}">＋ ${esc(p.nome)}</button>`).join('');
$('#presets').addEventListener('click', (e) => {
  const c = e.target.closest('[data-p]');
  if (c) abrirCriarAlerta(PRESETS[c.dataset.p].f);
});

function horaUltima(a) {
  if (!a.ultimaExecucao) return 'ainda não rodou';
  const d = new Date(a.ultimaExecucao);
  const r = a.ultimoResultado;
  return `última: ${quando(a.ultimaExecucao)} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}${r ? ` (${r.novos} novo${r.novos === 1 ? '' : 's'} de ${r.total})` : ''}`;
}

async function carregarAlertas() {
  const list = await api('/api/alerts').catch(() => []);
  const nomes = NOMES_FONTE();
  $('#alerts-list').innerHTML = list.length ? list.map((a) => {
    const r = a.ultimoResultado || {};
    const avisos = [
      ...Object.entries(r.erros || {}).map(([id, m]) => `${nomes[id] || id}: ${m}`),
      ...(r.avisos || []),
    ];
    return `<div class="card alert-item" data-id="${a.id}">
      <div class="top">
        <div><h4>${esc(a.nome)}</h4>${a.nome === descreverFiltro(a.filtro) ? '' : `<div class="muted small">${esc(descreverFiltro(a.filtro))}</div>`}</div>
        <label class="switch" title="Ligar/desligar"><input type="checkbox" data-act="toggle" ${a.ativo ? 'checked' : ''}><span></span></label>
      </div>
      <div class="row small" style="margin-top:8px">⏰ todo dia às <input type="time" value="${a.hora}" data-act="hora"> · 📥 ${a.leads} lead(s) · <span class="muted">${horaUltima(a)}</span></div>
      ${avisos.length ? `<div class="small erro" style="color:var(--danger);margin-top:6px">⚠️ ${avisos.map(esc).join('<br>⚠️ ')}</div>` : ''}
      <div class="actions">
        <button class="btn small primary" data-act="run">Rodar agora</button>
        <button class="btn small" data-act="ver">Ver leads</button>
        <button class="btn small" data-act="buscar">Abrir na busca</button>
        <button class="btn small ghost danger" data-act="del">Excluir</button>
      </div>
    </div>`;
  }).join('') : '<div class="empty"><div class="big">🔔</div>Nenhum alerta ainda. Use um atalho acima ou faça uma busca e toque em <b>“Receber leads diários disso”</b>.</div>';
  state.alertas = list;
  renderCanais();
}

$('#alerts-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-act]');
  const item = e.target.closest('[data-id]');
  if (!btn || !item || btn.matches('input')) return;
  const id = item.dataset.id;
  const a = state.alertas.find((x) => x.id === id);
  try {
    if (btn.dataset.act === 'run') {
      btn.disabled = true;
      btn.textContent = 'Rodando…';
      const r = await api(`/api/alerts/${id}/run`, { method: 'POST', body: {} });
      toast(`${r.novos} lead(s) novo(s) de ${r.total} vaga(s).`);
      atualizarBadge();
      carregarAlertas();
    }
    if (btn.dataset.act === 'ver') {
      state.leadsStatus = 'ativos';
      state.leadsAlert = id;
      abrirAba('leads');
    }
    if (btn.dataset.act === 'buscar') {
      aplicarFiltro(a.filtro);
      abrirAba('buscar');
      form.requestSubmit();
    }
    if (btn.dataset.act === 'del' && confirm(`Excluir o alerta “${a.nome}”? Os leads continuam salvos.`)) {
      await api(`/api/alerts/${id}`, { method: 'DELETE' });
      carregarAlertas();
    }
  } catch (err) {
    toast(err.message);
    carregarAlertas();
  }
});
$('#alerts-list').addEventListener('change', async (e) => {
  const item = e.target.closest('[data-id]');
  if (!item) return;
  const body = e.target.dataset.act === 'toggle' ? { ativo: e.target.checked } : { hora: e.target.value };
  await api(`/api/alerts/${item.dataset.id}`, { method: 'PUT', body }).catch((err) => toast(err.message));
  toast(body.hora ? `Horário salvo: todo dia às ${body.hora}` : body.ativo ? 'Alerta ligado' : 'Alerta pausado');
});

function renderCanais() {
  const n = state.meta.notificacoes;
  const push = 'Notification' in window ? Notification.permission : 'indisponível';
  $('#canais').innerHTML = `<h3>Onde os leads chegam</h3>
    <div class="canal"><span>📲 Telegram</span><span class="${n.telegram ? 'ok' : 'off'}">${n.telegram ? 'ligado' : 'desligado'}</span></div>
    <div class="canal"><span>✉️ E-mail</span><span class="${n.email ? 'ok' : 'off'}">${n.email ? 'ligado' : 'desligado'}</span></div>
    <div class="canal"><span>🔔 Notificação neste aparelho (com o app aberto)</span><span class="${push === 'granted' ? 'ok' : 'off'}">${push === 'granted' ? 'ligado' : push === 'denied' ? 'bloqueado' : 'desligado'}</span></div>
    <div class="actions">
      ${n.telegram || n.email ? '<button class="btn small" id="btn-testar">Testar Telegram/e-mail</button>' : ''}
      ${push === 'default' ? '<button class="btn small" id="btn-push">Ativar notificação aqui</button>' : ''}
    </div>
    ${state.meta.online ? '<p class="small muted">Online: os alertas rodam sozinhos 1x por dia (de manhã) e também quando você abre o app depois do horário.</p>' : ''}
    <p class="small">Pra ligar Telegram e e-mail: aba <b>Perfil → Chaves e notificações</b>.</p>
    <details class="reqs" hidden><summary>Como ligar Telegram e e-mail</summary>
      <p class="small"><b>Telegram:</b> no Telegram fale com <b>@BotFather</b> → <code>/newbot</code> → copie o token. Mande um “oi” pro seu bot e abra
      <code>https://api.telegram.org/bot&lt;TOKEN&gt;/getUpdates</code> pra ver seu <code>chat.id</code>. Coloque no <code>.env</code>:
      <code>TELEGRAM_BOT_TOKEN</code> e <code>TELEGRAM_CHAT_ID</code>.</p>
      <p class="small"><b>Gmail:</b> ative a verificação em 2 etapas e crie uma “senha de app”. No <code>.env</code>:
      <code>SMTP_HOST=smtp.gmail.com</code> <code>SMTP_PORT=465</code> <code>SMTP_USER=seu@gmail.com</code> <code>SMTP_PASS=senha-de-app</code>.
      Isso também libera o botão “Enviar agora (com anexo)”.</p>
      <p class="small">Depois reinicie o app (<code>npm start</code>).</p>
    </details>`;
  $('#btn-testar')?.addEventListener('click', async () => {
    try {
      const r = await api('/api/notify/test', { method: 'POST', body: {} });
      toast(Object.entries(r).map(([k, v]) => `${k}: ${v}`).join(' · '), 5000);
    } catch (err) {
      toast(err.message);
    }
  });
  $('#btn-push')?.addEventListener('click', async () => {
    await Notification.requestPermission();
    renderCanais();
  });
}

// ---------- leads ----------
async function carregarLeads() {
  const params = new URLSearchParams({ status: state.leadsStatus, limit: '200' });
  const q = $('#leads-q').value.trim();
  if (q) params.set('q', q);
  if (state.leadsAlert) params.set('alertId', state.leadsAlert);
  $('#leads-list').innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  try {
    const r = await api(`/api/leads?${params}`);
    $$('#leads-status [data-c]').forEach((b) => { b.textContent = r.contagem[b.dataset.c] || ''; });
    $$('#leads-status .chip').forEach((c) => c.classList.toggle('on', c.dataset.st === state.leadsStatus));
    setBadge(r.contagem.novo || 0);
    const filtroAlerta = state.leadsAlert
      ? `<div class="banner warn">Mostrando leads de um alerta. <a href="#" id="limpar-alerta">Ver todos</a></div>` : '';
    $('#leads-list').innerHTML = filtroAlerta + (r.leads.length
      ? r.leads.map((l) => jobCard(l, 'lead')).join('')
      : `<div class="empty"><div class="big">📥</div>Nada aqui ainda.<br>Salve vagas na busca ou crie um alerta diário.</div>`);
    $('#limpar-alerta')?.addEventListener('click', (e) => {
      e.preventDefault();
      state.leadsAlert = null;
      carregarLeads();
    });
  } catch (err) {
    $('#leads-list').innerHTML = `<div class="empty">${esc(err.message)}</div>`;
  }
}
$('#leads-status').addEventListener('click', (e) => {
  const c = e.target.closest('[data-st]');
  if (!c) return;
  state.leadsStatus = c.dataset.st;
  carregarLeads();
});
let qTimer;
$('#leads-q').addEventListener('input', () => {
  clearTimeout(qTimer);
  qTimer = setTimeout(carregarLeads, 300);
});
$('#btn-vistos').addEventListener('click', async () => {
  const r = await api('/api/leads/marcar-vistos', { method: 'POST', body: {} });
  toast(`${r.marcados} lead(s) marcados como vistos`);
  carregarLeads();
});

function setBadge(n) {
  const b = $('#badge-leads');
  b.textContent = n > 99 ? '99+' : n;
  b.hidden = !n;
  if ('setAppBadge' in navigator) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

async function atualizarBadge({ notificar = false } = {}) {
  try {
    const r = await api('/api/leads?status=novo&limit=1');
    const n = r.contagem.novo || 0;
    if (notificar && n > state.novos && 'Notification' in window && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker?.getRegistration();
      const titulo = `${n - state.novos} vaga(s) nova(s) no Caça Vagas`;
      const opts = { body: r.leads[0] ? `${r.leads[0].title} · ${r.leads[0].company}` : '', icon: '/icons/icon-192.png', tag: 'leads' };
      if (reg) reg.showNotification(titulo, opts);
      else new Notification(titulo, opts);
    }
    state.novos = n;
    setBadge(n);
  } catch { /* offline */ }
}

// ---------- perfil ----------
const formPerfil = $('#form-perfil');
async function carregarPerfil() {
  const [p, s, envios] = await Promise.all([
    api('/api/profile'), api('/api/settings'), api('/api/envios').catch(() => []),
  ]);
  state.profile = p;
  for (const k of ['nome', 'email', 'telefone', 'cidade', 'mensagem', 'mensagemWhats']) formPerfil[k].value = p[k] || '';
  renderCurriculo();
  $('#rss').value = (s.rssFeeds || []).join('\n');
  renderChaves(s.config || {});
  $('#senha-info').textContent = state.meta.protegido
    ? 'O app pede senha pra abrir. Troque aqui quando quiser.'
    : 'Sem senha (uso no seu PC). Se colocar online, crie uma.';
  $('#btn-sair').hidden = !state.meta.protegido;
  $('#fontes').innerHTML = state.meta.fontes.map((f) => `<div class="fonte"><span>${f.ativo ? '🟢' : '⚪'} ${esc(f.label)}</span><small>${f.ativo ? 'ativa' : `precisa: ${esc(f.precisa || '')}`}</small></div>`).join('');
  $('#envios').innerHTML = envios.length
    ? envios.map((e) => `<div class="fonte"><span>${esc(e.titulo)}<br><small class="muted">${esc(e.empresa || '')} → ${esc(e.to)}</small></span><small>${new Date(e.em).toLocaleDateString('pt-BR')}</small></div>`).join('')
    : 'Nenhum ainda.';
}

function renderChaves(config) {
  const f = $('#form-chaves');
  const configurados = [];
  for (const [k, info] of Object.entries(config)) {
    const input = f.elements[k];
    if (!input) continue;
    if (input.dataset.ph == null) input.dataset.ph = input.placeholder;
    input.value = info.valor || '';
    input.placeholder = info.definido && !info.valor ? '•••••• (salvo)' : input.dataset.ph;
    if (info.definido) configurados.push(input.closest('label').firstChild.textContent.trim());
  }
  $('#chaves-status').innerHTML = configurados.length
    ? `<span class="set">✔ Configurado:</span> ${configurados.map(esc).join(', ')}`
    : 'Nada configurado ainda.';
}

$('#form-chaves').addEventListener('submit', async (e) => {
  e.preventDefault();
  const config = {};
  for (const el of e.target.elements) if (el.name) config[el.name] = el.value.trim();
  try {
    const s = await api('/api/settings', { method: 'PUT', body: { config } });
    state.meta = await api('/api/meta');
    renderChaves(s.config);
    carregarPerfil();
    toast('Chaves salvas ✔');
  } catch (err) {
    toast(err.message);
  }
});

$('#form-senha').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('/api/senha', { method: 'PUT', body: { nova: e.target.nova.value } });
    e.target.reset();
    state.meta = await api('/api/meta');
    carregarPerfil();
    toast('Senha trocada ✔');
  } catch (err) {
    toast(err.message);
  }
});

$('#btn-sair').addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  location.reload();
});

function renderCurriculo() {
  const cv = state.profile?.curriculo;
  $('#curriculo-info').innerHTML = cv
    ? `📎 <b>${esc(cv.nome)}</b> · ${(cv.tamanho / 1024).toFixed(0)} KB · enviado ${quando(cv.em)}`
    : 'Nenhum currículo enviado. Ele vai como anexo quando você usar “Enviar agora”.';
  $('#btn-ver-cv').hidden = !cv;
  $('#btn-del-cv').hidden = !cv;
}

formPerfil.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(formPerfil));
  try {
    state.profile = await api('/api/profile', { method: 'PUT', body });
    toast('Perfil salvo ✔');
  } catch (err) {
    toast(err.message);
  }
});

$('#input-cv').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 4 * 1024 * 1024) {
    toast('PDF maior que 4 MB. Diminua o arquivo (ex: ilovepdf.com/pt/comprimir_pdf).', 6000);
    e.target.value = '';
    return;
  }
  try {
    const cv = await api('/api/profile/curriculo', {
      method: 'PUT', body: file, headers: { 'content-type': 'application/pdf', 'x-filename': encodeURIComponent(file.name) },
    });
    state.profile.curriculo = cv;
    renderCurriculo();
    toast('Currículo salvo ✔');
  } catch (err) {
    toast(err.message);
  }
  e.target.value = '';
});
$('#btn-del-cv').addEventListener('click', async () => {
  if (!confirm('Remover o currículo salvo?')) return;
  await api('/api/profile/curriculo', { method: 'DELETE' });
  state.profile.curriculo = null;
  renderCurriculo();
});
$('#btn-rss').addEventListener('click', async () => {
  const rssFeeds = $('#rss').value.split('\n').map((s) => s.trim()).filter(Boolean);
  await api('/api/settings', { method: 'PUT', body: { rssFeeds } });
  state.meta = await api('/api/meta');
  carregarPerfil();
  toast('Feeds salvos ✔');
});

// ---------- PWA ----------
let installEvt;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvt = e;
  $('#btn-install').hidden = false;
});
$('#btn-install').addEventListener('click', async () => {
  if (!installEvt) return;
  installEvt.prompt();
  await installEvt.userChoice;
  installEvt = null;
  $('#btn-install').hidden = true;
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

// ---------- início ----------
async function init() {
  try {
    [state.meta, state.profile] = await Promise.all([api('/api/meta'), api('/api/profile')]);
  } catch (err) {
    $('#resultados').innerHTML = `<div class="empty"><div class="big">📡</div>Não consegui falar com o servidor.<br>${esc(err.message)}</div>`;
    return;
  }
  const m = state.meta;
  $('#lista-cidades').innerHTML = m.cidades.map((c) => `<option value="${esc(c)}">`).join('');
  form.uf.insertAdjacentHTML('beforeend', Object.entries(m.ufs).map(([k, v]) => `<option value="${k}">${k} — ${esc(v)}</option>`).join(''));
  form.area.insertAdjacentHTML('beforeend', Object.entries(m.areas).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join(''));
  form.tipo.insertAdjacentHTML('beforeend', Object.entries(m.tipos).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join(''));
  $('#demo-banner').hidden = !m.demo;

  const salvo = JSON.parse(localStorage.getItem('filtro') || 'null');
  aplicarFiltro(salvo || { cidade: 'Brasília', uf: 'DF', area: 'tecnologia', tipo: 'jovem_aprendiz', salarioMin: '500', salarioMax: '1000' });

  const aba = location.hash.slice(1);
  if (['leads', 'alertas', 'perfil'].includes(aba)) abrirAba(aba);
  else $('#resultados').innerHTML = '<div class="empty"><div class="big">🔎</div>Escolha cidade, área, tipo e salário e toque em <b>Buscar vagas</b>.</div>';

  atualizarBadge();
  // roda alertas que já passaram do horário hoje (online o servidor não fica ligado direto)
  api('/api/alerts/run-due', { method: 'POST', body: {} })
    .then((r) => {
      const novos = r.rodados.reduce((n, x) => n + (x.novos || 0), 0);
      if (novos) toast(`🔔 ${novos} vaga(s) nova(s) dos seus alertas!`);
      atualizarBadge({ notificar: true });
    })
    .catch(() => {});
  setInterval(() => atualizarBadge({ notificar: true }), 10 * 60000);
}
init();
