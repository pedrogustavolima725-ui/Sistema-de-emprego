// Vagas FICTÍCIAS para testar o app sem internet/chaves. Ative com DEMO=1 (npm run demo).
// Empresas, e-mails (.example) e telefones são inventados; o app bloqueia envio/WhatsApp nelas.

const hoje = Date.now();
const dia = 86400000;

const VAGAS = [
  {
    title: 'Jovem Aprendiz - Suporte de TI', company: 'TechNorte Sistemas (demo)', city: 'Brasília', state: 'Distrito Federal',
    tipo: 'jovem_aprendiz',
    description: `Programa Jovem Aprendiz na área de Tecnologia.
Atividades:
• Apoio ao help desk e organização de equipamentos
Requisitos:
• Ter entre 16 e 22 anos
• Ensino médio cursando ou completo
• Conhecimento básico em informática
Benefícios:
• Vale transporte R$ 220,00
Bolsa: R$ 850,00
Interessados enviar currículo para rh@technorte.example com o assunto: "Aprendiz TI"
WhatsApp do RH: (61) 98888-0101`,
  },
  {
    title: 'Jovem Aprendiz Administrativo', company: 'Grupo Planalto Logística (demo)', city: 'Taguatinga', state: 'Distrito Federal',
    tipo: 'jovem_aprendiz',
    description: `Requisitos:
- Idade entre 14 e 24 anos
- Estar matriculado no ensino médio
Salário: R$ 759,00 + VT
Envie seu currículo para vagas@planaltolog.example`,
  },
  {
    title: 'Aprendiz de Desenvolvimento Web', company: 'CodeCerrado (demo)', city: 'Águas Claras', state: 'Distrito Federal',
    tipo: 'jovem_aprendiz',
    description: `Vaga de aprendiz para desenvolvimento web (HTML, CSS, JavaScript).
O que esperamos:
• Interesse por programação
• Disponibilidade de 4h diárias
Remuneração: R$ 950,00
Contato: talentos@codecerrado.example | WhatsApp 61 99777-0202`,
  },
  {
    title: 'Estágio em Tecnologia da Informação', company: 'Banco Central Cerrado (demo)', city: 'Brasília', state: 'Distrito Federal',
    tipo: 'estagio',
    description: `Requisitos:
• Cursando Sistemas de Informação, Ciência da Computação ou afins
Bolsa auxílio: R$ 1.400,00
Candidate-se pelo site.`,
  },
  {
    title: 'Jovem Aprendiz - Atendimento em Loja', company: 'Mercado Bom Preço DF (demo)', city: 'Ceilândia', state: 'Distrito Federal',
    tipo: 'jovem_aprendiz',
    description: `Requisitos:
• 18 a 22 anos
• Ensino médio completo
Salário R$ 700,00
Mandar currículo no WhatsApp (61) 99555-0303`,
  },
  {
    title: 'Jovem Aprendiz em Dados e Planilhas', company: 'Contábil Asa Sul (demo)', city: 'Asa Sul', state: 'Distrito Federal',
    tipo: 'jovem_aprendiz',
    description: `Requisitos:
• Excel básico
• Ensino médio cursando
Bolsa: R$ 1.000,00
Envie currículo para selecao@contabilasasul.example - Assunto: Aprendiz Dados`,
  },
  {
    title: 'Auxiliar de Suporte Técnico', company: 'NetGama Provedor (demo)', city: 'Gama', state: 'Distrito Federal',
    tipo: 'clt',
    description: `Requisitos:
• Experiência com redes e roteadores
• CNH B
Salário R$ 1.900,00 + benefícios
Currículos: rh@netgama.example | (61) 3333-0404`,
  },
  {
    title: 'Jovem Aprendiz - Programa de Tecnologia', company: 'Telecom Brasil Central (demo)', city: 'Brasília', state: 'Distrito Federal',
    tipo: 'jovem_aprendiz', remote: false,
    description: `Programa de aprendizagem em tecnologia.
Requisitos:
• 17 a 21 anos
• Cursando ensino médio no turno da manhã
Candidatura pelo link da vaga.`,
  },
  {
    title: 'Jovem Aprendiz TI', company: 'Soluções Goiânia (demo)', city: 'Goiânia', state: 'Goiás',
    tipo: 'jovem_aprendiz',
    description: `Requisitos:
• 16 a 22 anos
Bolsa R$ 800,00
Envie para rh@solucoesgo.example`,
  },
  {
    title: 'Estágio em Desenvolvimento (Remoto)', company: 'Nuvem Remota (demo)', city: 'Remoto', state: '', remote: true,
    tipo: 'estagio',
    description: `Requisitos:
• Cursando graduação em TI
• Git e JavaScript
Bolsa: R$ 1.200,00
Contato: estagio@nuvemremota.example`,
  },
  {
    title: 'Jovem Aprendiz - Vendas', company: 'Loja Esporte Total (demo)', city: 'São Paulo', state: 'São Paulo',
    tipo: 'jovem_aprendiz',
    description: `Requisitos:
• 18 a 24 anos
Salário: R$ 900,00
Envie currículo: rh@esportetotal.example`,
  },
  {
    title: 'Jovem Aprendiz Recepção', company: 'Clínica Vida Sobradinho (demo)', city: 'Sobradinho', state: 'Distrito Federal',
    tipo: 'jovem_aprendiz',
    description: `Requisitos:
• Boa comunicação
• Ensino médio cursando
Salário R$ 680,00
WhatsApp: 61 99444-0505`,
  },
];

export default {
  id: 'demo',
  label: 'Demonstração (vagas fictícias)',
  enabled: () => process.env.DEMO === '1',
  needs: 'DEMO=1',
  searchOnce: true,

  async search() {
    return VAGAS.map((v, i) => ({
      id: `demo:${i + 1}`,
      source: 'demo',
      demo: true,
      remote: false,
      salaryMin: null,
      salaryMax: null,
      salaryText: '',
      url: '',
      publishedAt: new Date(hoje - (i % 5) * dia).toISOString(),
      ...v,
    }));
  },
};
