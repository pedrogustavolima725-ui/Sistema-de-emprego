// Feeds RSS/Atom extras (blogs e sites de "vagas DF", que costumam trazer e-mail/WhatsApp do RH).
// Configure em RSS_FEEDS (separado por vírgula) ou na aba Perfil do app.
import { getText } from './http.js';
import { htmlToText } from '../extract.js';

let extraFeeds = () => [];
export function setFeedProvider(fn) {
  extraFeeds = fn;
}

function feeds() {
  const env = (process.env.RSS_FEEDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return [...new Set([...env, ...extraFeeds()])].filter((u) => /^https?:\/\//i.test(u));
}

function tag(xml, name) {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'));
  if (!m) return '';
  return m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').trim();
}

export function parseFeed(xml, feedUrl) {
  const items = [...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map((m) => m[2]);
  return items.map((it, i) => {
    const linkTag = it.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
    const link = tag(it, 'link') || linkTag?.[1] || '';
    const desc = tag(it, 'content:encoded') || tag(it, 'description') || tag(it, 'content') || tag(it, 'summary');
    const title = htmlToText(tag(it, 'title'));
    return {
      id: `rss:${tag(it, 'guid') || tag(it, 'id') || link || `${feedUrl}#${i}`}`,
      source: 'rss',
      title,
      company: '',
      city: '',
      state: '',
      remote: /remoto|home ?office/i.test(`${title} ${desc}`),
      tipo: null,
      salaryMin: null,
      salaryMax: null,
      salaryText: '',
      description: htmlToText(desc),
      url: htmlToText(link),
      publishedAt: tag(it, 'pubDate') || tag(it, 'published') || tag(it, 'updated') || null,
    };
  });
}

export default {
  id: 'rss',
  label: 'Feeds RSS extras',
  enabled: () => feeds().length > 0,
  needs: 'adicionar URLs de feed RSS na aba Perfil (ou RSS_FEEDS no .env)',
  searchOnce: true,

  async search() {
    const all = await Promise.allSettled(feeds().map(async (u) => parseFeed(await getText(u), u)));
    return all.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  },
};
