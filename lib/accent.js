// Picks each game's signature colour from its artwork (the most common vivid hue).
const { nativeImage } = require('electron');
const { fileURLToPath } = require('url');

const FALLBACK = 'hsl(218 85% 62%)';
const cache = new Map();

async function loadImage(src) {
  if (src.startsWith('file:')) return nativeImage.createFromPath(fileURLToPath(src));
  if (src.startsWith('data:')) return nativeImage.createFromDataURL(src);
  const res = await fetch(src, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  return nativeImage.createFromBuffer(Buffer.from(await res.arrayBuffer()));
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

function dominantHue(img) {
  const px = img.resize({ width: 40, height: 40, quality: 'good' }).toBitmap(); // BGRA
  const bins = new Array(24).fill(0);
  const sums = new Array(24).fill(0);
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const [h, s, l] = rgbToHsl(px[i + 2], px[i + 1], px[i]);
    if (s < 0.3 || l < 0.18 || l > 0.9) continue;
    const weight = s * s * (1 - Math.abs(l - 0.5));
    const bin = Math.floor(h / 15) % 24;
    bins[bin] += weight;
    sums[bin] += h * weight;
  }
  const best = bins.indexOf(Math.max(...bins));
  if (bins[best] < 0.5) return null; // greyscale art
  return sums[best] / bins[best];
}

async function accentFor(game) {
  if (game.source === 'minecraft') return 'hsl(104 52% 50%)';
  const sources = [...(game.art.cover || []), ...(game.art.hero || []), ...(game.art.icon || [])].filter(Boolean);
  const key = sources[0] || game.id;
  if (cache.has(key)) return cache.get(key);
  let accent = FALLBACK;
  for (const src of sources) {
    try {
      const img = await loadImage(src);
      if (!img || img.isEmpty()) continue;
      const hue = dominantHue(img);
      if (hue != null) accent = `hsl(${Math.round(hue)} 82% 60%)`;
      break;
    } catch {}
  }
  cache.set(key, accent);
  return accent;
}

module.exports = { accentFor };
