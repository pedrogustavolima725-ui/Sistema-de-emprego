// Gupy: maior plataforma de recrutamento do Brasil (muita vaga de Jovem Aprendiz e Estágio). Não precisa de chave.
import { getJSON } from './http.js';
import { GUPY_TYPE_TO_TIPO, UFS } from '../niches.js';
import { htmlToText } from '../extract.js';
import { cfg } from '../config.js';

// Endpoint público não documentado (usado pelo portal.gupy.io). Se mudar, ajuste GUPY_API_URL no .env.
const BASE = () => cfg('GUPY_API_URL') || 'https://portal.api.gupy.io/api/v1/jobs';

export default {
  id: 'gupy',
  label: 'Gupy',
  enabled: () => process.env.GUPY_DISABLED !== '1',
  needs: null,

  async search({ query, cidade, uf, tipoGupy }) {
    const params = new URLSearchParams({ jobName: query, limit: '100', offset: '0' });
    if (uf && UFS[uf]) params.set('state', UFS[uf]);
    if (cidade) params.set('city', cidade);
    if (tipoGupy) params.set('type', tipoGupy);

    let data;
    try {
      data = await getJSON(`${BASE()}?${params}`);
    } catch (e) {
      // Se algum filtro não for aceito, tenta só pelo nome (o filtro local cuida do resto).
      if (e.status >= 400 && e.status < 500 && e.status !== 404) {
        data = await getJSON(`${BASE()}?${new URLSearchParams({ jobName: query, limit: '100', offset: '0' })}`);
      } else if (e.status === 404) {
        throw new Error('endereço da API do Gupy não respondeu (HTTP 404). Pode ter mudado: ajuste GUPY_API_URL no .env ou use Adzuna/Jooble.');
      } else throw e;
    }
    const list = Array.isArray(data?.data) ? data.data : [];
    return list.map((j) => ({
      id: `gupy:${j.id}`,
      source: 'gupy',
      title: j.name || '',
      company: j.careerPageName || '',
      companyLogo: j.careerPageLogo || '',
      city: j.city || '',
      state: j.state || '',
      remote: Boolean(j.isRemoteWork) || j.workplaceType === 'remote',
      workplace: j.workplaceType || '',
      tipo: GUPY_TYPE_TO_TIPO[j.type] || null,
      salaryMin: null,
      salaryMax: null,
      salaryText: '',
      description: htmlToText(j.description || ''),
      url: j.jobUrl || '',
      publishedAt: j.publishedDate || null,
    }));
  },
};
