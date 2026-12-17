// Jooble: agregador grande no Brasil. Chave grátis em https://jooble.org/api/about
import { getJSON } from './http.js';
import { htmlToText, extractSalary } from '../extract.js';
import { cfg } from '../config.js';

export default {
  id: 'jooble',
  label: 'Jooble',
  enabled: () => Boolean(cfg('JOOBLE_KEY')),
  needs: 'chave grátis (jooble.org/api/about) — cole na aba Perfil',

  async search({ query, cidade, uf }) {
    const host = cfg('JOOBLE_HOST') || 'br.jooble.org';
    const location = cidade || (uf === 'DF' ? 'Distrito Federal' : uf || '');
    const data = await getJSON(`https://${host}/api/${encodeURIComponent(cfg('JOOBLE_KEY'))}`, {
      method: 'POST',
      body: { keywords: query, location, page: '1', ResultOnPage: '50' },
    });
    return (data?.jobs || []).map((j) => {
      const [city = '', state = ''] = String(j.location || '').split(/\s*[,-]\s*/);
      const sal = j.salary ? extractSalary(j.salary.includes('R$') ? j.salary : `R$ ${j.salary}`) : null;
      return {
        id: `jooble:${j.id}`,
        source: 'jooble',
        title: htmlToText(j.title || ''),
        company: j.company || '',
        city,
        state,
        remote: /remoto|home ?office/i.test(`${j.title} ${j.location}`),
        tipo: null,
        salaryMin: sal?.min ?? null,
        salaryMax: sal?.max ?? null,
        salaryText: j.salary || '',
        description: htmlToText(j.snippet || ''),
        url: j.link || '',
        publishedAt: j.updated || null,
      };
    });
  },
};
