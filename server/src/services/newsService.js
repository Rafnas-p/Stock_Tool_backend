/**
 * News Service — fetches gold/XAUUSD news
 * Primary: GNews API (if GNEWS_API_KEY set)
 * Fallback: RSS from FXStreet & Kitco gold RSS feeds
 */
import axios from 'axios';
import xml2js from 'xml2js';
import { getCache, setCache } from '../utils/memoryCache.js';

const NEWS_CACHE_TTL = 5 * 60_000; // 5 minutes

// ─── RSS Sources ───────────────────────────────────────────────────────────
const RSS_FEEDS = [
  {
    name: 'Kitco',
    url: 'https://www.kitco.com/rss/kitco-news-gold.rss',
  },
  {
    name: 'FXStreet',
    url: 'https://www.fxstreet.com/rss/news?category=metals',
  },
  {
    name: 'Investing.com Gold',
    url: 'https://www.investing.com/rss/news_14.rss',
  },
];

function detectSentiment(title = '', description = '') {
  const text = `${title} ${description}`.toLowerCase();
  const bullishWords = ['rise','rises','rising','rally','rallies','surge','surges','gain','gains','bullish','higher','up','positive','buy','strong','strength','support','bounce'];
  const bearishWords = ['fall','falls','falling','drop','drops','decline','declines','dip','bearish','lower','down','negative','sell','weak','weakness','resistance','plunge','crash'];
  let bScore = 0, beScore = 0;
  bullishWords.forEach(w => { if (text.includes(w)) bScore++; });
  bearishWords.forEach(w => { if (text.includes(w)) beScore++; });
  if (bScore > beScore) return 'bullish';
  if (beScore > bScore) return 'bearish';
  return 'neutral';
}

async function fetchRSSFeed(feed) {
  try {
    const { data } = await axios.get(feed.url, {
      timeout: 8000,
      headers: {
        'User-Agent': 'Mozilla/5.0',
        'Accept': 'application/rss+xml, application/xml, text/xml',
      },
    });
    const parsed = await xml2js.parseStringPromise(data, { explicitArray: false });
    const channel = parsed?.rss?.channel || parsed?.feed;
    if (!channel) return [];

    const items = channel.item || channel.entry || [];
    const arr = Array.isArray(items) ? items : [items];

    return arr.slice(0, 8).map((item) => {
      const title = item.title?._ || item.title || '';
      const desc  = item.description?._ || item.description || item.summary || '';
      const link  = item.link?.$ ?.href || item.link || item.guid?._ || item.guid || '#';
      const pubDate = item.pubDate || item.published || item.updated || new Date().toISOString();

      return {
        id: Buffer.from(link).toString('base64').slice(0, 16),
        title: title.trim(),
        description: desc.replace(/<[^>]+>/g, '').slice(0, 200).trim(),
        url: link,
        source: feed.name,
        publishedAt: new Date(pubDate).toISOString(),
        sentiment: detectSentiment(title, desc),
        image: null,
      };
    }).filter(n => n.title.length > 5);
  } catch (err) {
    console.warn(`[NewsService] RSS fetch failed for ${feed.name}:`, err.message);
    return [];
  }
}

async function fetchGNewsAPI(apiKey) {
  try {
    const { data } = await axios.get('https://gnews.io/api/v4/search', {
      params: {
        q: 'gold XAUUSD price',
        lang: 'en',
        topic: 'business',
        max: 10,
        apikey: apiKey,
      },
      timeout: 8000,
    });
    return (data.articles || []).map((a) => ({
      id: Buffer.from(a.url).toString('base64').slice(0, 16),
      title: a.title,
      description: (a.description || '').slice(0, 200),
      url: a.url,
      source: a.source?.name || 'GNews',
      publishedAt: a.publishedAt,
      sentiment: detectSentiment(a.title, a.description),
      image: a.image || null,
    }));
  } catch (err) {
    console.warn('[NewsService] GNews API failed:', err.message);
    return [];
  }
}

export async function getGoldNews() {
  const cacheKey = 'gold:news';
  const hit = getCache(cacheKey);
  if (hit) return hit;

  let articles = [];
  const apiKey = process.env.GNEWS_API_KEY;

  if (apiKey) {
    articles = await fetchGNewsAPI(apiKey);
  }

  if (articles.length < 5) {
    // Fetch from multiple RSS feeds in parallel
    const rssResults = await Promise.all(RSS_FEEDS.map(fetchRSSFeed));
    const rssArticles = rssResults.flat();
    // Merge and deduplicate by title
    const seen = new Set(articles.map(a => a.title.slice(0, 40)));
    for (const a of rssArticles) {
      if (!seen.has(a.title.slice(0, 40))) {
        seen.add(a.title.slice(0, 40));
        articles.push(a);
      }
    }
  }

  // Sort by date, newest first
  articles.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  articles = articles.slice(0, 20);

  setCache(cacheKey, articles, NEWS_CACHE_TTL);
  return articles;
}
