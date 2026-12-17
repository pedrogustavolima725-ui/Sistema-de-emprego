// Nichos (áreas), tipos de vaga e regiões usados nos filtros.

export const AREAS = {
  tecnologia: {
    label: 'Tecnologia / TI',
    busca: ['tecnologia', 'ti', 'suporte', 'desenvolvedor'],
    keywords: [
      'tecnologia', 'ti', 'informatica', 'desenvolvedor', 'desenvolvimento', 'programador', 'programacao',
      'suporte tecnico', 'suporte de ti', 'help desk', 'helpdesk', 'service desk', 'dados', 'software',
      'sistemas', 'web', 'front-end', 'frontend', 'back-end', 'backend', 'full stack', 'fullstack',
      'infraestrutura', 'redes', 'computacao', 'digital', 'devops', 'cloud', 'qa', 'testes',
      'python', 'java', 'javascript', 'react', 'sql', 'analista de sistemas', 'ciberseguranca', 'seguranca da informacao',
    ],
  },
  administracao: {
    label: 'Administração / Escritório',
    busca: ['administrativo', 'escritório', 'recepção'],
    keywords: [
      'administrativo', 'administrativa', 'administracao', 'escritorio', 'recepcao', 'recepcionista',
      'secretaria', 'financeiro', 'financeira', 'recursos humanos', 'rh', 'departamento pessoal',
      'contabil', 'contabilidade', 'faturamento', 'cobranca', 'compras', 'fiscal', 'assistente',
    ],
  },
  vendas: {
    label: 'Vendas / Comércio / Atendimento',
    busca: ['vendas', 'atendimento', 'loja'],
    keywords: [
      'vendas', 'vendedor', 'vendedora', 'comercial', 'atendimento', 'atendente', 'loja', 'varejo',
      'caixa', 'operador de caixa', 'repositor', 'promotor', 'promotora', 'telemarketing', 'sac',
      'call center', 'consultor de vendas', 'balconista',
    ],
  },
  logistica: {
    label: 'Logística / Estoque',
    busca: ['logística', 'estoque'],
    keywords: [
      'logistica', 'estoque', 'almoxarifado', 'almoxarife', 'expedicao', 'armazem', 'conferente',
      'motorista', 'entregador', 'transporte', 'supply chain', 'auxiliar de logistica',
    ],
  },
  saude: {
    label: 'Saúde',
    busca: ['saúde', 'enfermagem', 'farmácia'],
    keywords: [
      'saude', 'enfermagem', 'enfermeiro', 'enfermeira', 'tecnico de enfermagem', 'farmacia', 'farmaceutico',
      'hospital', 'clinica', 'laboratorio', 'odontologia', 'fisioterapia', 'nutricao', 'cuidador',
    ],
  },
  marketing: {
    label: 'Marketing / Design / Comunicação',
    busca: ['marketing', 'design', 'comunicação'],
    keywords: [
      'marketing', 'design', 'designer', 'social media', 'midias sociais', 'comunicacao', 'publicidade',
      'conteudo', 'redator', 'audiovisual', 'video', 'ux', 'ui',
    ],
  },
  industria: {
    label: 'Indústria / Produção / Manutenção',
    busca: ['produção', 'manutenção', 'indústria'],
    keywords: [
      'industria', 'producao', 'operador de producao', 'manutencao', 'eletricista', 'mecanico',
      'montador', 'soldador', 'qualidade', 'operador de maquina', 'eletrica', 'mecanica',
    ],
  },
  alimentacao: {
    label: 'Alimentação / Restaurante',
    busca: ['restaurante', 'cozinha', 'lanchonete'],
    keywords: [
      'restaurante', 'cozinha', 'cozinheiro', 'auxiliar de cozinha', 'garcom', 'garconete', 'chapeiro',
      'confeitaria', 'padaria', 'lanchonete', 'barista', 'fast food', 'alimentacao',
    ],
  },
  construcao: {
    label: 'Construção / Engenharia',
    busca: ['construção', 'obra', 'engenharia'],
    keywords: [
      'construcao', 'obra', 'obras', 'pedreiro', 'servente', 'engenharia', 'engenheiro', 'arquitetura',
      'mestre de obras', 'pintor', 'encanador',
    ],
  },
  servicos_gerais: {
    label: 'Serviços Gerais / Limpeza / Segurança',
    busca: ['serviços gerais', 'limpeza', 'portaria'],
    keywords: [
      'servicos gerais', 'limpeza', 'auxiliar de limpeza', 'zelador', 'porteiro', 'portaria',
      'vigilante', 'seguranca', 'jardineiro', 'copeira', 'copeiro',
    ],
  },
};

// gupy: valor do campo "type" na API do Gupy.
export const TIPOS = {
  jovem_aprendiz: {
    label: 'Jovem Aprendiz',
    keywords: ['jovem aprendiz', 'aprendiz', 'menor aprendiz', 'programa aprendiz', 'aprendizagem'],
    gupy: 'vacancy_type_apprentice',
  },
  estagio: {
    label: 'Estágio',
    keywords: ['estagio', 'estagiario', 'estagiaria'],
    gupy: 'vacancy_type_internship',
  },
  clt: {
    label: 'Efetivo / CLT',
    keywords: ['clt', 'efetivo', 'efetiva', 'carteira assinada'],
    gupy: 'vacancy_type_effective',
  },
  temporario: {
    label: 'Temporário',
    keywords: ['temporario', 'temporaria', 'temporada'],
    gupy: 'vacancy_type_temporary',
  },
  trainee: {
    label: 'Trainee',
    keywords: ['trainee'],
    gupy: 'vacancy_type_trainee',
  },
  pj_freelancer: {
    label: 'PJ / Freelancer',
    keywords: ['pj', 'pessoa juridica', 'freelancer', 'freela', 'autonomo'],
    gupy: 'vacancy_type_freelancer',
  },
};

export const GUPY_TYPE_TO_TIPO = Object.fromEntries(
  Object.entries(TIPOS).map(([k, v]) => [v.gupy, k]),
);
GUPY_TYPE_TO_TIPO.vacancy_type_autonomous = 'pj_freelancer';
GUPY_TYPE_TO_TIPO.vacancy_type_summer = 'estagio';

export const UFS = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará',
  DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso',
  MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná',
  PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina',
  SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
};

// Regiões administrativas do DF: "Brasília" na prática cobre todas elas.
export const DF_REGIOES = [
  'Brasília', 'Plano Piloto', 'Asa Sul', 'Asa Norte', 'Lago Sul', 'Lago Norte', 'Sudoeste', 'Octogonal',
  'Noroeste', 'Cruzeiro', 'Taguatinga', 'Ceilândia', 'Sol Nascente', 'Samambaia', 'Águas Claras',
  'Arniqueira', 'Vicente Pires', 'Guará', 'Núcleo Bandeirante', 'Candangolândia', 'Riacho Fundo',
  'Recanto das Emas', 'Gama', 'Santa Maria', 'Park Way', 'Sobradinho', 'Planaltina', 'Paranoá',
  'Itapoã', 'São Sebastião', 'Jardim Botânico', 'Brazlândia', 'Estrutural', 'SIA', 'SCIA', 'Varjão', 'Fercal',
];

// Cidades populares para o autocomplete.
export const CIDADES_SUGERIDAS = [
  'Brasília', 'Taguatinga', 'Ceilândia', 'Águas Claras', 'Samambaia', 'Gama', 'Sobradinho', 'Planaltina',
  'Valparaíso de Goiás', 'Luziânia', 'Águas Lindas de Goiás', 'Goiânia', 'São Paulo', 'Rio de Janeiro',
  'Belo Horizonte', 'Salvador', 'Fortaleza', 'Recife', 'Curitiba', 'Porto Alegre', 'Manaus', 'Belém',
  'Campinas', 'Guarulhos', 'São Luís', 'Maceió', 'Natal', 'Teresina', 'João Pessoa', 'Florianópolis',
  'Vitória', 'Cuiabá', 'Campo Grande', 'Aracaju', 'Palmas', 'Porto Velho', 'Macapá', 'Boa Vista', 'Rio Branco',
];

/** Minúsculas, sem acento, espaços normalizados. */
export function norm(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const kwCache = new Map();
/** Testa se o texto (já normalizado) contém a palavra-chave como palavra inteira. */
export function hasKeyword(normText, keyword) {
  const k = norm(keyword);
  if (!k) return false;
  let re = kwCache.get(k);
  if (!re) {
    re = new RegExp(`(^|[^a-z0-9])${escapeRe(k)}($|[^a-z0-9])`);
    kwCache.set(k, re);
  }
  return re.test(normText);
}

export function anyKeyword(normText, keywords) {
  return keywords.some((k) => hasKeyword(normText, k));
}

/** Converte "Distrito Federal", "df", "DF" -> "DF". */
export function toUF(value) {
  const v = norm(value);
  if (!v) return '';
  for (const [sigla, nome] of Object.entries(UFS)) {
    if (v === sigla.toLowerCase() || v === norm(nome)) return sigla;
  }
  return '';
}

const DF_NORM = DF_REGIOES.map(norm);

/** Lista de nomes de cidade aceitos para uma cidade escolhida (Brasília => todas as RAs do DF). */
export function cityAliases(cidade) {
  const c = norm(cidade);
  if (!c) return [];
  if (['brasilia', 'distrito federal', 'df', 'plano piloto'].includes(c)) {
    return DF_NORM;
  }
  return [c];
}
