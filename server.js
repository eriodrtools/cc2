/**
 * CineCode Studio — Local Development & Real Google Gemini OAuth Proxy Server
 * Zero external dependencies (Node.js native modules only).
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT_DIR = __dirname;
const DATA_FILE = path.join(ROOT_DIR, 'data', 'projects.json');
const DEFAULT_GOOGLE_CLIENT_ID = '98170421222-h577kkieebm9es3l1hq4i5fbaiebtrrp.apps.googleusercontent.com';

function loadEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnv();

const PORT = Number(process.env.PORT || 3000);
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function readProjects() {
  try {
    if (!fs.existsSync(DATA_FILE)) return [];
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeProjects(list) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(list, null, 2), 'utf8');
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2_000_000) reject(new Error('Payload terlalu besar'));
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Format JSON tidak valid'));
      }
    });
    req.on('error', reject);
  });
}

function detectStyleKey(styleText = '') {
  const s = styleText.toLowerCase();
  if (s.includes('roblox') || s.includes('block') || s.includes('voxel') || s.includes('lego')) return 'roblox';
  if (s.includes('wayang') || s.includes('kulit') || s.includes('jawa') || s.includes('siluet')) return 'wayang-kulit';
  if (s.includes('paper') || s.includes('kertas') || s.includes('cut') || s.includes('origami')) return 'cut-paper';
  if (s.includes('kartun') || s.includes('flat') || s.includes('cartoon') || s.includes('vektor')) return 'flat-cartoon';
  return 'custom';
}

function getAuthCredentials(req) {
  const authHeader = req.headers['authorization'] || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const apiKey = req.headers['x-gemini-key'] || process.env.GEMINI_API_KEY || '';
  return { bearerToken, apiKey };
}

function httpsJsonRequest({ method = 'GET', urlPath, headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const reqHeaders = {
      'Content-Type': 'application/json',
      ...headers
    };
    if (payload) reqHeaders['Content-Length'] = Buffer.byteLength(payload);

    const req = https.request(
      {
        hostname: 'generativelanguage.googleapis.com',
        path: urlPath,
        method,
        headers: reqHeaders,
        timeout: 25000
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          let parsed = null;
          try { parsed = JSON.parse(data); } catch { parsed = { raw: data }; }
          if (res.statusCode < 200 || res.statusCode >= 300) {
            const msg = parsed?.error?.message || `Google Gemini API HTTP ${res.statusCode}`;
            const err = new Error(msg);
            err.statusCode = res.statusCode;
            err.details = parsed?.error || parsed;
            return reject(err);
          }
          resolve(parsed);
        });
      }
    );

    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Timeout menghubungi Google Gemini API')));
    if (payload) req.write(payload);
    req.end();
  });
}

async function verifyGeminiConnection(req, res) {
  const { bearerToken, apiKey } = getAuthCredentials(req);
  if (!bearerToken && !apiKey) {
    return sendJson(res, 401, {
      connected: false,
      error: 'Belum login dengan Google OAuth atau belum ada Gemini API Key.'
    });
  }

  try {
    const urlPath = bearerToken
      ? '/v1beta/models?pageSize=20'
      : `/v1beta/models?pageSize=20&key=${encodeURIComponent(apiKey)}`;
    const headers = bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {};
    const data = await httpsJsonRequest({ method: 'GET', urlPath, headers });
    const models = (data.models || [])
      .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => m.name?.replace('models/', ''))
      .filter((n) => n && n.includes('gemini'));

    const preferredOrder = [
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-3.0-flash-lite',
      'gemini-3.0-flash',
      'gemini-2.5-flash-lite'
    ];
    const activeModel = preferredOrder.find((m) => models.includes(m)) || models[0] || GEMINI_MODEL;

    return sendJson(res, 200, {
      connected: true,
      authMode: bearerToken ? 'Google OAuth 2.0 (Akun Sendiri)' : 'Gemini API Key',
      activeModel,
      availableModels: models.slice(0, 10)
    });
  } catch (err) {
    return sendJson(res, err.statusCode || 502, {
      connected: false,
      authMode: bearerToken ? 'Google OAuth 2.0' : 'Gemini API Key',
      error: err.message,
      hint: err.statusCode === 403
        ? 'Pastikan "Generative Language API" sudah diaktifkan (Enable) di Google Cloud Console pada project Client ID Anda, dan akun Google Anda masuk daftar Test Users di OAuth Consent Screen.'
        : 'Periksa sesi login Google Anda atau coba login ulang.'
    });
  }
}

async function callGeminiGenerateStoryboard({ bearerToken, apiKey, promptText }) {
  const urlPath = bearerToken
    ? `/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`
    : `/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const headers = bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {};

  const response = await httpsJsonRequest({
    method: 'POST',
    urlPath,
    headers,
    body: {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: {
        temperature: 0.75,
        responseMimeType: 'application/json'
      }
    }
  });

  const text = response?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini API mengembalikan respons kosong.');
  const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  return JSON.parse(cleaned);
}

function buildBlueprintShell({ title, theme, stylePrompt, ratio, durationSec, revisionNote = '', baseBlueprint = null, aiResult }) {
  const styleKey = detectStyleKey(revisionNote ? `${stylePrompt} ${revisionNote}` : stylePrompt);
  const isShort = ratio === '9:16';
  const sceneCount = isShort ? 6 : 10;
  const baseDur = Math.floor(durationSec / sceneCount);
  const remainder = durationSec - baseDur * sceneCount;

  const paletteMap = {
    'roblox': { bg1: '#1E3A8A', bg2: '#0F172A', accent: '#FACC15', secondary: '#22C55E', text: '#FFFFFF' },
    'flat-cartoon': { bg1: '#FEF3C7', bg2: '#FDE68A', accent: '#6366F1', secondary: '#EC4899', text: '#0F172A' },
    'wayang-kulit': { bg1: '#451A03', bg2: '#1C0A00', accent: '#FBBF24', secondary: '#D97706', text: '#FEF3C7' },
    'cut-paper': { bg1: '#0C4A6E', bg2: '#082F49', accent: '#FB923C', secondary: '#38BDF8', text: '#F8FAFC' },
    'custom': { bg1: '#1E1B4B', bg2: '#090D1F', accent: '#22D3EE', secondary: '#A855F7', text: '#F8FAFC' }
  };

  const palette = {
    ...(paletteMap[styleKey] || paletteMap.custom),
    ...(aiResult?.palette && typeof aiResult.palette === 'object' ? aiResult.palette : {})
  };

  let speedMultiplier = Number(aiResult?.motionConfig?.speedMultiplier) || baseBlueprint?.motionConfig?.speedMultiplier || 1.0;
  let particleMode = aiResult?.motionConfig?.particleMode || baseBlueprint?.motionConfig?.particleMode || 'ambient';
  let cameraZoom = Number(aiResult?.motionConfig?.cameraZoom) || baseBlueprint?.motionConfig?.cameraZoom || 1.08;

  if (revisionNote) {
    const rev = revisionNote.toLowerCase();
    if (rev.includes('cepat')) speedMultiplier = Math.min(1.8, Number((speedMultiplier + 0.3).toFixed(2)));
    if (rev.includes('pelan') || rev.includes('lambat')) speedMultiplier = Math.max(0.6, Number((speedMultiplier - 0.25).toFixed(2)));
    if (rev.includes('hujan')) particleMode = 'rain';
    if (rev.includes('api')) particleMode = 'sparks';
  }

  const motions = ['zoom-in', 'pan-right', 'orbit', 'slide-up', 'pulse-zoom', 'pan-left', 'fade-out'];
  const aiScenes = Array.isArray(aiResult?.scenes) ? aiResult.scenes : [];
  let cursor = 0;

  const scenes = Array.from({ length: sceneCount }, (_, idx) => {
    const dur = baseDur + (idx === sceneCount - 1 ? remainder : 0);
    const startSec = cursor;
    cursor += dur;
    const sc = aiScenes[idx] || {};
    return {
      id: `scene-${idx + 1}`,
      index: idx + 1,
      label: sc.label || `Adegan ${idx + 1}`,
      headline: sc.headline || (idx === 0 ? title : `Babak ${idx + 1}`),
      narration: sc.narration || theme,
      startSec,
      durationSec: dur,
      motion: sc.motion || motions[idx % motions.length],
      prop: sc.visualCue || 'action-beat',
      nanoBananaAsset: sc.nanoBananaAsset || `NB3-${styleKey.toUpperCase()}-LAYER-${idx + 1}`
    };
  });

  return {
    engine: `Google Gemini API (${GEMINI_MODEL}) + Nano Banana 3 Renderer`,
    styleKey,
    styleDescription: stylePrompt,
    ratio,
    width: isShort ? 540 : 960,
    height: isShort ? 960 : 540,
    fps: 60,
    durationSec,
    palette,
    motionConfig: {
      speedMultiplier,
      particleMode,
      cameraZoom,
      kineticTypography: true
    },
    nanoBananaAssets: Array.isArray(aiResult?.nanoBananaAssets) && aiResult.nanoBananaAssets.length > 0
      ? aiResult.nanoBananaAssets
      : [
          { id: 'bg-stage', name: `Latar ${styleKey} Dinamis`, layer: 'Background' },
          { id: 'hero-actor', name: `Aktor Utama (${styleKey})`, layer: 'Midground' },
          { id: 'fx-particles', name: `Sistem Partikel (${particleMode})`, layer: 'Foreground FX' },
          { id: 'kinetic-type', name: 'Tipografi Kinetik & Subtitle Sinkron', layer: 'Overlay HUD' }
        ],
    scenes
  };
}

async function handleGenerate(req, res) {
  const { bearerToken, apiKey } = getAuthCredentials(req);
  if (!bearerToken && !apiKey) {
    return sendJson(res, 401, {
      error: 'Akses ditolak: silakan login dengan akun Google (OAuth 2.0) terlebih dahulu agar terhubung ke Gemini.'
    });
  }

  const body = await parseBody(req);
  const { title, theme, stylePrompt, ratio, durationSec } = body;

  if (!title || !theme || !stylePrompt) {
    return sendJson(res, 400, { error: 'Judul, deskripsi tema, dan gaya animasi wajib diisi.' });
  }

  const safeRatio = ratio === '16:9' ? '16:9' : '9:16';
  const safeDuration = Number(durationSec) || (safeRatio === '9:16' ? 75 : 210);
  const sceneCount = safeRatio === '9:16' ? 6 : 10;

  const promptText = `Kamu adalah sutradara motion graphics dan penulis naskah video profesional.
Buat storyboard JSON berbahasa Indonesia untuk video motion graphics:
- Judul: "${title}"
- Tema: "${theme}"
- Gaya Animasi (Nano Banana 3): "${stylePrompt}"
- Rasio: ${safeRatio}
- Durasi Total: ${safeDuration} detik
- Jumlah Scene: tepat ${sceneCount} scene

Kembalikan HANYA JSON valid dengan struktur:
{
  "palette": { "bg1": "#hex", "bg2": "#hex", "accent": "#hex", "secondary": "#hex", "text": "#hex" },
  "motionConfig": { "speedMultiplier": 1.0, "particleMode": "ambient|rain|sparks|burst", "cameraZoom": 1.08 },
  "nanoBananaAssets": [
    { "id": "bg-stage", "name": "nama aset", "layer": "Background" }
  ],
  "scenes": [
    {
      "label": "nama babak singkat",
      "headline": "judul kinetik di layar (maks 7 kata)",
      "narration": "narasi voiceover yang hidup & informatif (1-2 kalimat)",
      "motion": "zoom-in|pan-right|orbit|slide-up|pulse-zoom|pan-left",
      "visualCue": "deskripsi singkat gerakan visual",
      "nanoBananaAsset": "NB3-ASSET-1"
    }
  ]
}`;

  try {
    const aiResult = await callGeminiGenerateStoryboard({ bearerToken, apiKey, promptText });
    const blueprint = buildBlueprintShell({
      title: String(title).trim(),
      theme: String(theme).trim(),
      stylePrompt: String(stylePrompt).trim(),
      ratio: safeRatio,
      durationSec: safeDuration,
      aiResult
    });

    return sendJson(res, 200, {
      id: `proj_${crypto.randomBytes(4).toString('hex')}`,
      createdAt: new Date().toISOString(),
      version: 1,
      authSource: bearerToken ? 'Google OAuth 2.0' : 'Gemini API Key',
      title: String(title).trim(),
      theme: String(theme).trim(),
      stylePrompt: String(stylePrompt).trim(),
      ratio: safeRatio,
      durationSec: safeDuration,
      blueprint
    });
  } catch (err) {
    return sendJson(res, err.statusCode || 502, {
      error: `Gagal memanggil Google Gemini API: ${err.message}`,
      hint: err.statusCode === 403
        ? 'Aktifkan "Generative Language API" di Google Cloud Console untuk project Client ID Anda, atau tambahkan Gemini API Key di halaman Pengaturan.'
        : 'Coba klik "Keluar" lalu login ulang dengan akun Google Anda.'
    });
  }
}

async function handleRevise(req, res) {
  const { bearerToken, apiKey } = getAuthCredentials(req);
  if (!bearerToken && !apiKey) {
    return sendJson(res, 401, {
      error: 'Sesi Google OAuth belum aktif. Silakan login ulang dengan Google.'
    });
  }

  const body = await parseBody(req);
  const { project, revisionNote } = body;
  if (!project || !revisionNote || !String(revisionNote).trim()) {
    return sendJson(res, 400, { error: 'Deskripsi revisi wajib diisi.' });
  }

  const sceneCount = project.ratio === '16:9' ? 10 : 6;
  const promptText = `Revisi storyboard video motion graphics berikut berdasarkan permintaan user.
- Judul: "${project.title}"
- Tema: "${project.theme}"
- Gaya Awal: "${project.stylePrompt}"
- Permintaan Revisi User: "${revisionNote}"
- Jumlah Scene: tepat ${sceneCount} scene

Terapkan perubahan warna, suasana, kecepatan, partikel, dan narasi sesuai revisi.
Kembalikan HANYA JSON valid dengan struktur:
{
  "palette": { "bg1": "#hex", "bg2": "#hex", "accent": "#hex", "secondary": "#hex", "text": "#hex" },
  "motionConfig": { "speedMultiplier": 1.0, "particleMode": "ambient|rain|sparks|burst", "cameraZoom": 1.1 },
  "nanoBananaAssets": [{ "id": "bg-stage", "name": "nama aset revisi", "layer": "Background" }],
  "scenes": [{ "label": "...", "headline": "...", "narration": "...", "motion": "zoom-in", "visualCue": "...", "nanoBananaAsset": "NB3-REV-1" }]
}`;

  try {
    const aiResult = await callGeminiGenerateStoryboard({ bearerToken, apiKey, promptText });
    const nextVersion = (project.version || 1) + 1;
    const revisedBlueprint = buildBlueprintShell({
      title: project.title,
      theme: project.theme,
      stylePrompt: project.stylePrompt,
      ratio: project.ratio,
      durationSec: project.durationSec,
      revisionNote: String(revisionNote).trim(),
      baseBlueprint: project.blueprint,
      aiResult
    });

    return sendJson(res, 200, {
      ...project,
      version: nextVersion,
      updatedAt: new Date().toISOString(),
      lastRevisionNote: String(revisionNote).trim(),
      blueprint: revisedBlueprint
    });
  } catch (err) {
    return sendJson(res, err.statusCode || 502, {
      error: `Gagal merevisi via Google Gemini API: ${err.message}`
    });
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'CineCode Studio API',
        hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
        hasGoogleClientId: Boolean(GOOGLE_CLIENT_ID),
        googleClientId: GOOGLE_CLIENT_ID,
        geminiModel: GEMINI_MODEL
      });
    }

    if (pathname === '/api/gemini/verify' && req.method === 'GET') {
      return await verifyGeminiConnection(req, res);
    }

    if (pathname === '/api/generate' && req.method === 'POST') {
      return await handleGenerate(req, res);
    }

    if (pathname === '/api/revise' && req.method === 'POST') {
      return await handleRevise(req, res);
    }

    if (pathname === '/api/projects' && req.method === 'GET') {
      return sendJson(res, 200, { projects: readProjects() });
    }

    if (pathname === '/api/projects' && req.method === 'POST') {
      const item = await parseBody(req);
      if (!item || !item.id) return sendJson(res, 400, { error: 'Data proyek tidak valid' });
      const list = readProjects();
      const idx = list.findIndex((p) => p.id === item.id);
      if (idx >= 0) list[idx] = item;
      else list.unshift(item);
      writeProjects(list.slice(0, 50));
      return sendJson(res, 200, { saved: true, project: item });
    }

    if (pathname.startsWith('/api/projects/') && req.method === 'DELETE') {
      const id = decodeURIComponent(pathname.replace('/api/projects/', ''));
      const list = readProjects().filter((p) => p.id !== id);
      writeProjects(list);
      return sendJson(res, 200, { deleted: true, id });
    }

    let filePath = path.join(ROOT_DIR, pathname === '/' ? 'index.html' : pathname);
    filePath = path.normalize(filePath);
    if (!filePath.startsWith(ROOT_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }

    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }

    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

server.listen(PORT, () => {
  console.log(`CineCode Studio running at http://localhost:${PORT}`);
});
