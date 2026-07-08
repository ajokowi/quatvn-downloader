import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

// Global error handlers
process.on('uncaughtException', err => {
  console.error('UNCAUGHT EXCEPTION:', err);
  process.exit(1);
});
process.on('unhandledRejection', (reason) => {
  console.error('UNHANDLED REJECTION:', reason);
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Import scraper dynamically
let scrapeQuatVN, isValidQuatVNUrl;
try {
  const mod = await import('./scraper.mjs');
  scrapeQuatVN = mod.scrapeQuatVN;
  isValidQuatVNUrl = mod.isValidQuatVNUrl;
} catch (e) {
  console.error('Failed to load scraper:', e);
  process.exit(1);
}

// --- API: Scrape ---
app.post('/api/scrape', async (req, res) => {
  try {
    const { url } = req.body;
    if (!url) {
      return res.status(400).json({ success: false, error: 'URL tidak boleh kosong' });
    }
    if (!isValidQuatVNUrl(url)) {
      return res.status(400).json({ 
        success: false, 
        error: 'URL tidak valid. Masukkan URL quatvn.lol (contoh: https://quatvn.lol/china-26202/)' 
      });
    }
    const result = await scrapeQuatVN(url);
    res.json(result);
  } catch (err) {
    console.error('Scrape error:', err);
    res.status(500).json({ success: false, error: `Gagal mengambil data: ${err.message}` });
  }
});

// --- API: Download ---
app.get('/api/download', async (req, res) => {
  try {
    const { url } = req.query;
    if (!url) return res.status(400).json({ success: false, error: 'Parameter url diperlukan' });
    if (!isValidQuatVNUrl(url)) return res.status(400).json({ success: false, error: 'URL tidak valid' });

    const result = await scrapeQuatVN(url);
    if (!result.video_url) return res.status(404).json({ success: false, error: 'Video URL tidak ditemukan' });

    const resp = await fetch(result.video_url);
    if (!resp.ok) return res.status(502).json({ success: false, error: `Gagal fetch video: HTTP ${resp.status}` });

    const total = parseInt(resp.headers.get('content-length') || '0');
    const filename = `${result.video_id || 'video'}.mp4`;
    res.setHeader('Content-Type', resp.headers.get('content-type') || 'video/mp4');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', total);

    const reader = resp.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (err) {
    console.error('Download error:', err);
    if (!res.headersSent) res.status(500).json({ success: false, error: `Download gagal: ${err.message}` });
  }
});

// --- API: Popular ---
app.get('/api/popular', async (req, res) => {
  try {
    const popularUrls = [
      'https://quatvn.lol/china-26202/',
      'https://quatvn.lol/vietnam-26362/',
      'https://quatvn.lol/japan-26310/',
      'https://quatvn.lol/vietnam-26359/',
      'https://quatvn.lol/china-26256/',
    ];
    const results = await Promise.allSettled(popularUrls.map(url => scrapeQuatVN(url)));
    const data = results
      .filter(r => r.status === 'fulfilled' && r.value.success)
      .map(r => ({
        title: r.value.title,
        video_id: r.value.video_id,
        category: r.value.category,
        thumbnail: r.value.thumbnail,
        duration: r.value.duration_seconds,
        url: r.value.url,
        video_url: r.value.video_url
      }));
    res.json({ success: true, data });
  } catch (err) {
    res.json({ success: false, error: err.message, data: [] });
  }
});

const server = app.listen(PORT, () => {
  console.log(`🚀 QuatVN Downloader running at http://localhost:${PORT}`);
});

server.on('error', (err) => {
  console.error('Server error:', err);
  process.exit(1);
});
