import { test, before } from 'node:test';
import assert from 'node:assert/strict';

before(() => {
  process.env.DEMO = '1';
  process.env.GUPY_DISABLED = '1';
  process.env.REMOTIVE_DISABLED = '1';
  delete process.env.ADZUNA_APP_ID;
  delete process.env.JOOBLE_KEY;
  delete process.env.RSS_FEEDS;
});

const { runSearch, buildQueries, normalizeFilter } = await import('../server/search.js');

test('Brasília + jovem aprendiz + tecnologia + R$500–1000 acha só vagas do DF no nicho', async () => {
  const { jobs, stats } = await runSearch({
    cidade: 'Brasília', area: 'tecnologia', tipo: 'jovem_aprendiz', salarioMin: 500, salarioMax: 1000,
  });
  const titulos = jobs.map((j) => j.title);
  assert.ok(titulos.includes('Jovem Aprendiz - Suporte de TI'));
  assert.ok(titulos.includes('Aprendiz de Desenvolvimento Web'), 'Águas Claras conta como Brasília');
  assert.ok(!titulos.includes('Jovem Aprendiz TI'), 'Goiânia fica de fora');
  assert.ok(!titulos.includes('Estágio em Tecnologia da Informação'), 'estágio fica de fora');
  assert.ok(!titulos.includes('Jovem Aprendiz - Atendimento em Loja'), 'outra área fica de fora');
  for (const j of jobs) {
    if (j.salaryMax != null) assert.ok(j.salaryMin <= 1000 && j.salaryMax >= 500);
  }
  assert.equal(stats.filtro.uf, 'DF');
  const ti = jobs.find((j) => j.title === 'Jovem Aprendiz - Suporte de TI');
  assert.deepEqual(ti.contacts.emails, ['rh@technorte.example']);
  assert.equal(ti.contacts.phones[0].whatsapp, true);
  assert.equal(ti.salaryMin, 850);
  assert.equal(ti.applyHint.assunto, 'Aprendiz TI');
  assert.ok(ti.requirements.includes('Ter entre 16 e 22 anos'));
});

test('sem salário informado sai quando incluirSemSalario=false', async () => {
  const { jobs } = await runSearch({ cidade: 'Brasília', tipo: 'jovem_aprendiz', incluirSemSalario: false });
  assert.ok(jobs.every((j) => j.salaryMin != null || j.salaryMax != null));
  assert.ok(!jobs.some((j) => j.title === 'Jovem Aprendiz - Programa de Tecnologia'));
});

test('remoto só entra quando marcado', async () => {
  const sem = await runSearch({ cidade: 'Brasília', tipo: 'estagio' });
  assert.ok(!sem.jobs.some((j) => j.remote));
  const com = await runSearch({ cidade: 'Brasília', tipo: 'estagio', incluirRemoto: true });
  assert.ok(com.jobs.some((j) => j.remote));
});

test('só com contato', async () => {
  const { jobs } = await runSearch({ uf: 'DF', soComContato: true });
  assert.ok(jobs.length > 0);
  assert.ok(jobs.every((j) => j.contacts.emails.length || j.contacts.phones.length));
});

test('consultas montadas pelo nicho', () => {
  assert.deepEqual(buildQueries(normalizeFilter({ tipo: 'jovem_aprendiz', area: 'tecnologia' })),
    ['aprendiz', 'aprendiz tecnologia', 'aprendiz ti']);
});
