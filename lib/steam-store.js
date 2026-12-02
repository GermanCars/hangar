// Store-page data from Steam's public endpoints (no account or key needed).
const fs = require('fs/promises');
const path = require('path');
const { app } = require('electron');

const CACHE_MS = 6 * 60 * 60 * 1000;

async function getJson(url) {
  const res = await fetch(url, { headers: { 'Accept-Language': 'en' }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const decode = (s = '') =>
  s
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();

async function playersNow(appid) {
  const j = await getJson(`https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${appid}`);
  return j?.response?.player_count ?? null;
}

function reviewsUrl(appid) {
  const input = {
    ids: [{ appid: Number(appid) }],
    context: { language: 'english', country_code: 'US' },
    data_request: { include_reviews: true },
  };
  return `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`;
}

async function fetchStore(appid) {
  const [details, reviews] = await Promise.allSettled([
    getJson(`https://store.steampowered.com/api/appdetails?appids=${appid}&l=english`),
    getJson(reviewsUrl(appid)),
  ]);
  const d = details.status === 'fulfilled' && details.value?.[appid]?.success ? details.value[appid].data : null;
  const q = reviews.status === 'fulfilled' ? reviews.value?.response?.store_items?.[0]?.reviews?.summary_filtered : null;
  if (!d && !q) throw new Error('Steam store is not reachable');
  return {
    description: decode(d?.short_description),
    genres: (d?.genres || []).map((g) => g.description),
    developers: d?.developers || [],
    publishers: d?.publishers || [],
    releaseDate: d?.release_date?.date || '',
    metacritic: d?.metacritic?.score ?? null,
    price: d?.is_free ? 'Free to play' : d?.price_overview?.final_formatted || '',
    screenshots: (d?.screenshots || []).map((s) => ({ thumb: s.path_thumbnail, full: s.path_full })),
    reviews: q?.review_count ? { label: q.review_score_label, total: q.review_count, percent: q.percent_positive } : null,
  };
}

async function getSteamDetails(appid) {
  const file = path.join(app.getPath('userData'), 'cache', `steam-${appid}.json`);
  let store = null;
  try {
    const cached = JSON.parse(await fs.readFile(file, 'utf8'));
    if (Date.now() - cached.fetchedAt < CACHE_MS) store = cached;
  } catch {}
  const players = playersNow(appid).catch(() => null);
  if (!store) {
    store = { ...(await fetchStore(appid)), fetchedAt: Date.now() };
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(store));
  }
  return { ...store, playersNow: await players };
}

module.exports = { getSteamDetails };
