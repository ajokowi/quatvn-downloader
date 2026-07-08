/**
 * QuatVN.lol Video Scraper Module
 * Extracts video URL, metadata, thumbnail from quatvn.lol pages.
 */

export async function scrapeQuatVN(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-US,en;q=0.9,vi;q=0.8'
    }
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const html = await response.text();

  // --- Extract data-item JSON from flowplayer div ---
  const dataItemMatch = html.match(/data-item="([^"]*)"/);
  
  let videoSources = [];
  let playerId = null;
  let fvTitle = null;
  let splashImage = null;

  if (dataItemMatch) {
    let rawJson = dataItemMatch[1].replace(/&quot;/g, '"').replace(/\\\//g, '/');
    try {
      const dataItem = JSON.parse(rawJson);
      videoSources = dataItem.sources || [];
      playerId = dataItem.id || null;
      fvTitle = dataItem.fv_title || null;
      splashImage = dataItem.splash || null;
    } catch (e) {
      const srcMatch = rawJson.match(/"src"\s*:\s*"([^"]+)"/);
      if (srcMatch) {
        videoSources = [{ src: srcMatch[1].replace(/\\\//g, '/'), type: 'video/mp4' }];
      }
    }
  }

  // --- Extract meta info ---
  const ogTitle = (html.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i) || [])[1] || null;
  const ogDesc = (html.match(/<meta\s+property="og:description"\s+content="([^"]*)"/i) || [])[1] || null;
  const ogImage = (html.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i) || [])[1] || null;
  const canonical = (html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i) || [])[1] || url;
  const pageTitle = (html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
  const category = (html.match(/"articleSection"\s*:\s*"([^"]*)"/) || [])[1] || null;
  const published = (html.match(/itemprop="uploadDate"\s+content="([^"]*)"/i) || [])[1] || null;
  const duration = (html.match(/itemprop="duration"\s+content="([^"]*)"/i) || [])[1] || null;

  // Extract video ID from URL
  const idMatch = url.match(/(\d+)\/?$/);
  const videoId = idMatch ? idMatch[1] : null;

  return {
    success: true,
    url,
    canonical,
    video_id: videoId,
    title: ogTitle || pageTitle.replace(/•.*$/, '').trim() || fvTitle || null,
    description: ogDesc || null,
    category,
    published,
    duration,
    duration_seconds: duration ? parseDuration(duration) : null,
    player_id: playerId,
    thumbnail: splashImage || ogImage || null,
    sources: videoSources.map(s => ({
      url: s.src,
      type: s.type || 'video/mp4',
      quality: s.label || s.quality || 'auto'
    })),
    video_url: videoSources.length > 0 ? videoSources[0].src : null
  };
}

function parseDuration(iso) {
  if (!iso) return null;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return null;
  const h = parseInt(match[1] || 0);
  const m = parseInt(match[2] || 0);
  const s = parseInt(match[3] || 0);
  return h * 3600 + m * 60 + s;
}

/**
 * Validate if a URL is a valid quatvn.lol video page
 */
export function isValidQuatVNUrl(url) {
  try {
    const u = new URL(url);
    return u.hostname === 'quatvn.lol' && /\/\w+-\d+\/?$/.test(u.pathname);
  } catch {
    return false;
  }
}
