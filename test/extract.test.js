import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractEmails, extractPhones, extractSalary, extractRequirements, extractApplyHint, htmlToText,
} from '../server/extract.js';

test('extrai e-mails e ignora lixo', () => {
  const t = 'Envie para RH@Empresa.com.br. ou vagas.df@loja-x.com; logo@2x.png noreply@site.com';
  assert.deepEqual(extractEmails(t), ['rh@empresa.com.br', 'vagas.df@loja-x.com']);
});

test('extrai telefones brasileiros e marca WhatsApp', () => {
  const t = 'WhatsApp: (61) 99876-5432\nFixo 61 3344-5566\nCNPJ 12.345.678/0001-90 CEP 70000-000';
  const p = extractPhones(t);
  assert.equal(p.length, 2);
  assert.deepEqual(p[0], { numero: '5561998765432', exibicao: '(61) 99876-5432', celular: true, whatsapp: true });
  assert.equal(p[1].numero, '556133445566');
  assert.equal(p[1].celular, false);
});

test('extrai link wa.me', () => {
  const p = extractPhones('chama no https://wa.me/5561991234567');
  assert.equal(p[0].numero, '5561991234567');
  assert.equal(p[0].whatsapp, true);
});

test('não confunde CPF/datas com telefone', () => {
  assert.deepEqual(extractPhones('CPF 123.456.789-00, data 12/05/2026, ano 2026'), []);
});

test('extrai salário e ignora vale', () => {
  assert.deepEqual(extractSalary('Bolsa auxílio: R$ 800,00 + vale transporte R$ 200,00'), {
    min: 800, max: 800, texto: 'Bolsa auxílio: R$ 800,00 + vale transporte R$ 200,00',
  });
  const r = extractSalary('Salário de R$ 1.200 a R$ 1.800');
  assert.equal(r.min, 1200);
  assert.equal(r.max, 1800);
  assert.equal(extractSalary('sem valor'), null);
});

test('extrai requisitos da seção', () => {
  const t = 'Sobre a vaga\nAtuar no suporte.\nRequisitos:\n• Ter entre 14 e 22 anos\n• Ensino médio cursando\nBenefícios\n• VT';
  assert.deepEqual(extractRequirements(t), ['Ter entre 14 e 22 anos', 'Ensino médio cursando']);
});

test('extrai assunto e instrução de envio', () => {
  const h = extractApplyHint('Enviar currículo para rh@x.com.br com o assunto: "Jovem Aprendiz TI"');
  assert.equal(h.assunto, 'Jovem Aprendiz TI');
  assert.match(h.instrucao, /currículo/);
});

test('html para texto', () => {
  assert.equal(htmlToText('<p>Olá&nbsp;mundo</p><ul><li>A</li><li>B</li></ul>'), 'Olá mundo\n• A\n• B');
});

test('requisitos em inglês', () => {
  const t = 'About us\nWe build things.\nRequirements:\n• 3+ years with Node.js\n• Good English\nBenefits\n• Remote';
  assert.deepEqual(extractRequirements(t), ['3+ years with Node.js', 'Good English']);
});

test('lista numerada perde só o marcador', () => {
  assert.deepEqual(extractRequirements('Requisitos:\n1. Ensino médio\n2) 2 anos de experiência\nBenefícios'),
    ['Ensino médio', '2 anos de experiência']);
});
