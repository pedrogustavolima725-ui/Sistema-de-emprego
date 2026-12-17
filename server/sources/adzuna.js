// Adzuna: agregador com filtro de salário. Chave grátis em https://developer.adzuna.com
import { getJSON } from './http.js';
import { htmlToText } from '../extract.js';
import { DF_REGIOES } from '../niches.js';

export default {
  id: 'adzuna',
  label: 'Adzuna',
  enabled: () => Boolean(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY),
  needs: 'ADZUNA_APP_ID e ADZUNA_APP_KEY (grátis em developer.adzuna.com)',

  async search({ query, cidade, uf }) {
    const params = new URLSearchParams({
      app_id: process.env.ADZUNA_APP_ID,
      app_key: process.env.ADZUNA_APP_KEY,
      results_per_page: '50',
      what: query,
      sort_by: 'date',
    });
    const where = cidade || (uf === 'DF' ? 'Distrito Federal' : '');
    if (where) params.set('where', where);
    const data = await getJSON(`https://api.adzuna.com/v1/api/jobs/br/search/1?${params}`);
    return (data?.results || []).map((j) => {
      const area = j.location?.area || [];
      const state = area[1] || '';
      let city = area[area.length - 1] || j.location?.display_name || '';
      if (state === 'Distrito Federal' && !DF_REGIOES.includes(city)) city = 'Brasília';
      return {
        id: `adzuna:${j.id}`,
        source: 'adzuna',
        title: htmlToText(j.title || ''),
        company: j.company?.display_name || '',
        city,
        state,
        remote: /remoto|home ?office/i.test(`${j.title} ${j.description}`),
        tipo: null,
        salaryMin: j.salary_is_predicted === '1' ? null : (j.salary_min ?? null),
        salaryMax: j.salary_is_predicted === '1' ? null : (j.salary_max ?? null),
        salaryText: '',
        description: htmlToText(j.description || ''),
        url: j.redirect_url || '',
        publishedAt: j.created || null,
      };
    });
  },
};
