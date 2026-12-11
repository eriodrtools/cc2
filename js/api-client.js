/**
 * CineCode Studio — Real Google AI Studio Multi-Modal Pipeline
 * - Text Planner : gemini-4-neon -> gemini-3.5-flash-lite
 * - Visual Assets: Nano Banana 3 (Background + Transparent Character RGBA + Transparent Motion Props RGBA)
 * - Voiceover TTS: Gemini TTS (gemini-2.5-flash-preview-tts -> PCM L16 24kHz -> WAV Data URL)
 * - Music BGM    : Lyria 3 / 3.5 (lyria-3-clip-preview / lyria-3.5 -> MP3 Data URL)
 */
window.CineCodeAPI = (() => {
  const { STORAGE_KEYS } = window.CINECODE_CONFIG;
  const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
  const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
  const IMAGE_MODELS = ['gemini-nano-banana-3', 'gemini-3.1-flash-image', 'gemini-3-pro-image-preview'];
  const TTS_MODELS = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'];
  const LYRIA_MODELS = ['lyria-3-clip-preview', 'lyria-3.5'];

  function getSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      return raw ? JSON.parse(raw) : { geminiApiKey: '', geminiModel: DEFAULT_MODEL, defaultFps: 60 };
    } catch {
      return { geminiApiKey: '', geminiModel: DEFAULT_MODEL, defaultFps: 60 };
    }
  }

  function saveSettings(next) {
    const merged = { ...getSettings(), ...next };
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(merged));
    return merged;
  }

  function resolveApiKey(explicitKey = '') {
    return String(explicitKey || getSettings().geminiApiKey || '').trim();
  }

  function detectStyleKey(styleText = '') {
    const s = styleText.toLowerCase();
    if (s.includes('roblox') || s.includes('block') || s.includes('voxel') || s.includes('lego')) return 'roblox';
    if (s.includes('wayang') || s.includes('kulit') || s.includes('jawa') || s.includes('siluet')) return 'wayang-kulit';
    if (s.includes('paper') || s.includes('kertas') || s.includes('cut') || s.includes('origami')) return 'cut-paper';
    if (s.includes('kartun') || s.includes('flat') || s.includes('cartoon') || s.includes('vektor')) return 'flat-cartoon';
    return 'custom';
  }

  // Konversi raw PCM 16-bit mono (audio/L16;codec=pcm;rate=24000) dari Gemini TTS menjadi WAV playable
  function pcmBase64ToWavDataUrl(base64Pcm, sampleRate = 24000) {
    const binStr = atob(base64Pcm);
    const pcmLen = binStr.length;
    const buffer = new ArrayBuffer(44 + pcmLen);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + pcmLen, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, pcmLen, true);

    const outBytes = new Uint8Array(buffer, 44);
    for (let i = 0; i < pcmLen; i++) outBytes[i] = binStr.charCodeAt(i);

    let binary = '';
    const fullBytes = new Uint8Array(buffer);
    const chunk = 0x8000;
    for (let i = 0; i < fullBytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, fullBytes.subarray(i, i + chunk));
    }
    return `data:audio/wav;base64,${btoa(binary)}`;
  }

  async function callGeminiTextJson(promptText) {
    const apiKey = resolveApiKey();
    if (!apiKey) throw new Error('Gemini API Key belum dimasukkan.');
    const modelName = getSettings().geminiModel || DEFAULT_MODEL;

    const res = await fetch(`${GEMINI_BASE}/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: {
          temperature: 0.75,
          responseMimeType: 'application/json'
        }
      })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `Google Gemini API HTTP ${res.status}`);
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini API mengembalikan respons kosong.');
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    return { parsed: JSON.parse(cleaned), modelName };
  }

  // Generate aset gambar diam (Background / Transparent Character / Transparent Prop)
  async function generateNanoBananaAsset(imagePrompt, aspectRatio, options = {}) {
    const apiKey = resolveApiKey();
    const { transparent = false, assetRole = 'background' } = options;
    let lastErr = '';

    const fullPrompt = transparent
      ? `${imagePrompt}. Isolated single subject on a completely transparent background, clean sharp edges, vibrant motion graphics asset, no text, no watermark, no background box.`
      : `${imagePrompt}. Clean cinematic background environment only without foreground text, rich lighting and depth, no watermark, no letters.`;

    for (const imgModel of IMAGE_MODELS) {
      try {
        const imageConfig = { aspectRatio };
        if (transparent && imgModel === 'gemini-nano-banana-3') {
          imageConfig.background = 'transparent';
        }
        const res = await fetch(`${GEMINI_BASE}/models/${encodeURIComponent(imgModel)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: fullPrompt }] }],
            generationConfig: {
              responseModalities: ['IMAGE'],
              imageConfig
            }
          })
        });

        const data = await res.json();
        if (!res.ok) {
          lastErr = `${imgModel}: ${data?.error?.message || `HTTP ${res.status}`}`;
          continue;
        }

        const parts = data?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p) => p.inlineData?.data);
        if (imgPart) {
          const mime = imgPart.inlineData.mimeType || 'image/png';
          return {
            imageUrl: `data:${mime};base64,${imgPart.inlineData.data}`,
            imageEngine: imgModel,
            warning: ''
          };
        }
      } catch (err) {
        lastErr = `${imgModel}: ${err.message}`;
      }
    }

    // Fallback AI SVG kustom yang benar-benar transparan untuk karakter & prop, atau penuh untuk background
    const svgResult = await generateGeminiCustomSvg(imagePrompt, aspectRatio, { transparent, assetRole });
    return {
      imageUrl: svgResult.imageUrl,
      imageEngine: `${getSettings().geminiModel || DEFAULT_MODEL} (AI Vector SVG)`,
      warning: lastErr
    };
  }

  async function generateGeminiCustomSvg(imagePrompt, aspectRatio, { transparent = false, assetRole = 'background' } = {}) {
    const apiKey = resolveApiKey();
    const modelName = getSettings().geminiModel || DEFAULT_MODEL;
    const vw = transparent ? 512 : (aspectRatio === '9:16' ? 540 : 960);
    const vh = transparent ? 512 : (aspectRatio === '9:16' ? 960 : 540);

    const roleRules = transparent
      ? `This is an ISOLATED ${assetRole.toUpperCase()} SPRITE with a 100% TRANSPARENT background (DO NOT draw any full-canvas background rectangle!). Center the subject cleanly inside ${vw}x${vh} with crisp vector shapes, expressive features, gradients, and bold clean strokes.`
      : `This is a full-frame layered environment BACKGROUND (${vw}x${vh}) with sky/room gradient, depth layers, lighting glow, and scenic details. Leave breathing room in the center-bottom for animated characters.`;

    const svgPrompt = `Create a rich, expressive standalone SVG illustration (viewBox="0 0 ${vw} ${vh}") depicting: "${imagePrompt}".
Rules:
- ${roleRules}
- Do NOT include any <text> elements or letters inside the SVG.
- Return ONLY raw valid <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}">...</svg> with no markdown fences.`;

    const res = await fetch(`${GEMINI_BASE}/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: svgPrompt }] }],
        generationConfig: { temperature: 0.8 }
      })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `Gagal generate visual AI (HTTP ${res.status})`);
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const match = raw.match(/<svg[\s\S]*?<\/svg>/i);
    if (!match) throw new Error('Visual SVG dari Gemini tidak valid.');
    return { imageUrl: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(match[0]) };
  }

  // Generate Narasi TTS Bahasa Indonesia nyata lewat Gemini TTS API
  async function generateGeminiTTS(narrationText, voiceName = 'Kore') {
    const apiKey = resolveApiKey();
    if (!apiKey || !narrationText) return { audioUrl: '', ttsEngine: 'Web Speech API (id-ID)' };

    for (const ttsModel of TTS_MODELS) {
      try {
        const res = await fetch(`${GEMINI_BASE}/models/${encodeURIComponent(ttsModel)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `Bacakan narasi Bahasa Indonesia berikut dengan gaya santai, ramah, ekspresif, dan jelas:\n${narrationText}` }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName }
                }
              }
            }
          })
        });

        const data = await res.json();
        if (!res.ok) continue;

        const parts = data?.candidates?.[0]?.content?.parts || [];
        const audioPart = parts.find((p) => p.inlineData?.data);
        if (audioPart) {
          const mime = String(audioPart.inlineData.mimeType || '');
          const audioUrl = mime.includes('L16') || mime.includes('pcm')
            ? pcmBase64ToWavDataUrl(audioPart.inlineData.data, 24000)
            : `data:${mime || 'audio/wav'};base64,${audioPart.inlineData.data}`;
          return { audioUrl, ttsEngine: ttsModel };
        }
      } catch {
        // Try next TTS model
      }
    }

    return { audioUrl: '', ttsEngine: 'Web Speech API (id-ID)' };
  }

  // Generate Musik Latar nyata lewat Lyria API
  async function generateLyriaMusic(musicPrompt) {
    const apiKey = resolveApiKey();
    if (!apiKey || !musicPrompt) return { audioUrl: '', musicEngine: 'Musical Sequencer (Rhodes + Marimba)' };

    for (const lyriaModel of LYRIA_MODELS) {
      try {
        const res = await fetch(`${GEMINI_BASE}/models/${encodeURIComponent(lyriaModel)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${musicPrompt}. Instrumental background music only, clean warm mix, no vocals.` }] }]
          })
        });
        const data = await res.json();
        if (!res.ok) continue;
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const audioPart = parts.find((p) => p.inlineData?.data);
        if (audioPart) {
          const mime = audioPart.inlineData.mimeType || 'audio/mpeg';
          return {
            audioUrl: `data:${mime};base64,${audioPart.inlineData.data}`,
            musicEngine: lyriaModel
          };
        }
      } catch {
        // Fallback to clean musical sequencer
      }
    }

    return { audioUrl: '', musicEngine: 'Musical Sequencer (Rhodes + Marimba)' };
  }

  function buildBlueprint({
    title,
    theme,
    stylePrompt,
    ratio,
    durationSec,
    revisionNote = '',
    baseBlueprint = null,
    aiResult,
    textModel,
    renderedScenes,
    characterAsset,
    imageEngine,
    imageWarning,
    ttsEngine,
    lyriaAudioUrl,
    musicEngine
  }) {
    const styleKey = detectStyleKey(revisionNote ? `${stylePrompt} ${revisionNote}` : stylePrompt);
    const isShort = ratio === '9:16';
    const sceneCount = renderedScenes.length;
    const baseDur = Math.floor(durationSec / sceneCount);
    const remainder = durationSec - baseDur * sceneCount;

    const palette = {
      bg1: '#0F172A',
      bg2: '#020617',
      accent: '#F59E0B',
      secondary: '#38BDF8',
      text: '#F8FAFC',
      ...(aiResult?.palette && typeof aiResult.palette === 'object' ? aiResult.palette : {})
    };

    const speedMultiplier = Number(aiResult?.motionConfig?.speedMultiplier) || baseBlueprint?.motionConfig?.speedMultiplier || 1.0;
    const particleMode = aiResult?.motionConfig?.particleMode || baseBlueprint?.motionConfig?.particleMode || 'ambient';
    const cameraZoom = Number(aiResult?.motionConfig?.cameraZoom) || baseBlueprint?.motionConfig?.cameraZoom || 1.12;

    const motions = ['zoom-in', 'pan-right', 'zoom-out', 'pan-left', 'ken-burns-tl', 'ken-burns-br'];
    const charActions = ['wave', 'explain', 'point', 'bounce', 'think', 'celebrate'];
    let cursor = 0;

    const scenes = renderedScenes.map((sc, idx) => {
      const dur = baseDur + (idx === sceneCount - 1 ? remainder : 0);
      const startSec = cursor;
      cursor += dur;
      return {
        id: `scene-${idx + 1}`,
        index: idx + 1,
        label: sc.label || `Adegan ${idx + 1}`,
        headline: sc.headline || (idx === 0 ? title : `Babak ${idx + 1}`),
        narration: sc.narration || theme,
        calloutText: sc.calloutText || sc.label || `Poin #${idx + 1}`,
        characterAction: sc.characterAction || charActions[idx % charActions.length],
        propMotion: sc.propMotion || (idx % 2 === 0 ? 'float-bounce' : 'orbit-pop'),
        sfxCue: sc.sfxCue || (idx === 0 ? 'sparkle-ting' : idx % 2 === 0 ? 'whoosh' : 'pop-click'),
        voicePauseMs: Number(sc.voicePauseMs) || 450,
        imagePrompt: sc.imagePrompt || `${stylePrompt}, ${title}`,
        propPrompt: sc.propPrompt || `${stylePrompt} icon prop for ${sc.headline}`,
        imageUrl: sc.imageUrl,
        propImageUrl: sc.propImageUrl || '',
        ttsAudioUrl: sc.ttsAudioUrl || '',
        ttsEngine: sc.ttsEngine || ttsEngine || 'Web Speech API (id-ID)',
        imageEngine: sc.imageEngine || imageEngine,
        assetQc: sc.assetQc || null,
        startSec,
        durationSec: dur,
        motion: sc.motion || motions[idx % motions.length],
        transition: sc.transition || 'crossfade',
        nanoBananaAsset: `NB3-BG-${idx + 1}`
      };
    });

    // Kumpulkan semua aset terpisah: Karakter + Background per scene + Motion Graphic Props per scene
    const nanoBananaAssets = [];
    if (characterAsset) {
      nanoBananaAssets.push({
        id: 'NB3-CHAR-MAIN',
        name: characterAsset.name || 'Karakter Utama (Transparan RGBA)',
        prompt: characterAsset.prompt || '',
        imageUrl: characterAsset.imageUrl || '',
        engine: characterAsset.engine || imageEngine,
        layer: 'Karakter Utama (RGBA)'
      });
    }
    scenes.forEach((s) => {
      nanoBananaAssets.push({
        id: `NB3-BG-${s.index}`,
        name: `Background: ${s.label}`,
        prompt: s.imagePrompt,
        imageUrl: s.imageUrl,
        engine: s.imageEngine,
        layer: `BG Scene ${s.index}`
      });
      if (s.propImageUrl) {
        nanoBananaAssets.push({
          id: `NB3-PROP-${s.index}`,
          name: `Motion Prop: ${s.calloutText}`,
          prompt: s.propPrompt,
          imageUrl: s.propImageUrl,
          engine: s.imageEngine,
          layer: `Prop Scene ${s.index}`
        });
      }
    });

    return {
      engine: `${textModel} + ${imageEngine}`,
      imageEngine,
      ttsEngine: ttsEngine || 'Web Speech API (id-ID)',
      musicEngine: musicEngine || 'Musical Sequencer (Rhodes + Marimba)',
      lyriaAudioUrl: lyriaAudioUrl || '',
      imageWarning: imageWarning || '',
      styleKey,
      styleDescription: stylePrompt,
      ratio,
      width: isShort ? 540 : 960,
      height: isShort ? 960 : 540,
      fps: 60,
      durationSec,
      palette,
      characterAsset: characterAsset || null,
      motionConfig: { speedMultiplier, particleMode, cameraZoom, kineticTypography: true },
      nanoBananaAssets,
      scenes
    };
  }

  function getLocalProjects() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PROJECTS);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function saveLocalProjects(list) {
    try {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(list.slice(0, 50)));
    } catch {
      try {
        const compact = list.slice(0, 50).map((p) => ({
          ...p,
          blueprint: {
            ...p.blueprint,
            lyriaAudioUrl: '',
            characterAsset: p.blueprint?.characterAsset ? { ...p.blueprint.characterAsset, imageUrl: '' } : null,
            scenes: (p.blueprint?.scenes || []).map((s) => ({ ...s, imageUrl: '', propImageUrl: '', ttsAudioUrl: '' })),
            nanoBananaAssets: (p.blueprint?.nanoBananaAssets || []).map((a) => ({ ...a, imageUrl: '' }))
          }
        }));
        localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(compact));
      } catch {
        // Ignore quota error
      }
    }
  }

  async function verifyGemini(explicitKey = '') {
    const apiKey = resolveApiKey(explicitKey);
    if (!apiKey) return { connected: false, error: 'Gemini API Key belum dimasukkan.' };

    try {
      const res = await fetch(`${GEMINI_BASE}/models?pageSize=40&key=${encodeURIComponent(apiKey)}`);
      const data = await res.json();
      if (!res.ok) {
        return { connected: false, error: data?.error?.message || `Google Gemini API HTTP ${res.status}` };
      }

      const models = (data.models || [])
        .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
        .map((m) => m.name?.replace('models/', ''))
        .filter((n) => n && n.includes('gemini'));

      const preferredOrder = [
        'gemini-4-neon',
        'gemini-3.5-flash-lite',
        'gemini-3.5-flash',
        'gemini-3.0-flash-lite',
        'gemini-3.0-flash',
        'gemini-2.5-flash-lite'
      ];
      const activeModel = preferredOrder.find((m) => models.includes(m)) || models[0] || DEFAULT_MODEL;
      saveSettings({ geminiModel: activeModel });

      return {
        connected: true,
        authMode: 'Google AI Studio API Key',
        activeModel,
        availableModels: models.slice(0, 12)
      };
    } catch (err) {
      return { connected: false, error: err.message };
    }
  }

  async function generateProject(payload, onTaskUpdate = () => {}) {
    const helpers = {
      callGeminiTextJson,
      generateNanoBananaAsset,
      generateGeminiTTS,
      generateLyriaMusic,
      buildBlueprint
    };
    const project = await window.GeminiTaskAgent.runGeneratePipeline(payload, helpers, onTaskUpdate);
    await saveProject(project);
    return project;
  }

  async function reviseProject(project, revisionNote, onTaskUpdate = () => {}) {
    const helpers = {
      callGeminiTextJson,
      generateNanoBananaAsset,
      generateGeminiTTS,
      generateLyriaMusic,
      buildBlueprint
    };
    const updated = await window.GeminiTaskAgent.runRevisePipeline(project, revisionNote, helpers, onTaskUpdate);
    await saveProject(updated);
    return updated;
  }

  async function listProjects() {
    return getLocalProjects();
  }

  async function saveProject(project) {
    const list = getLocalProjects();
    const idx = list.findIndex((p) => p.id === project.id);
    if (idx >= 0) list[idx] = project;
    else list.unshift(project);
    saveLocalProjects(list);
  }

  async function deleteProject(id) {
    const next = getLocalProjects().filter((p) => p.id !== id);
    saveLocalProjects(next);
  }

  return {
    getSettings,
    saveSettings,
    verifyGemini,
    generateProject,
    reviseProject,
    listProjects,
    saveProject,
    deleteProject
  };
})();
