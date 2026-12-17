// Remotive: vagas remotas de tecnologia (internacionais). Não precisa de chave. Só entra se "incluir remoto" estiver marcado.
import { getJSON } from './http.js';
import { htmlToText } from '../extract.js';

export default {
  id: 'remotive',
  label: 'Remotive (remoto/TI)',
  enabled: () => process.env.REMOTIVE_DISABLED !== '1',
  needs: null,
  onlyRemote: true,

  async search({ query }) {
    const data = await getJSON(`https://remotive.com/api/remote-jobs?${new URLSearchParams({ search: query, limit: '50' })}`);
    return (data?.jobs || []).map((j) => ({
      id: `remotive:${j.id}`,
      source: 'remotive',
      title: j.title || '',
      company: j.company_name || '',
      city: j.candidate_required_location || 'Remoto',
      state: '',
      remote: true,
      tipo: j.job_type === 'internship' ? 'estagio' : ['freelance', 'contract'].includes(j.job_type) ? 'pj_freelancer' : null,
      salaryMin: null,
      salaryMax: null,
      salaryText: j.salary || '',
      description: htmlToText(j.description || ''),
      url: j.url || '',
      publishedAt: j.publication_date || null,
    }));
  },
};
