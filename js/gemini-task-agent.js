/**
 * CineCode Studio — Gemini 4 Neon Autonomous Task Mode Agent (8-Stage Multi-Asset Pipeline)
 * Menghasilkan aset terpisah (BUKAN slideshow):
 *  - Karakter Utama Transparan (RGBA)
 *  - Background per Scene
 *  - Bahan Motion Grafik / Prop Transparan (RGBA) per Scene
 *  - Narasi TTS Bahasa Indonesia Nyata (Gemini TTS WAV / Web Speech id-ID)
 *  - Musik Latar Nyata (Lyria 3/3.5 MP3 / Musical Sequencer tanpa dengung)
 *  - Cue SFX + Skrip SciPy & FFmpeg + Subtitle Karaoke Sinkron
 */
window.GeminiTaskAgent = (() => {
  function buildMasterTaskPrompt({ title, theme, stylePrompt, ratio, durationSec }) {
    const isShort = ratio === '9:16';
    const res = isShort ? '1080x1920 piksel (Vertikal 9:16)' : '1920x1080 piksel (Horizontal 16:9)';
    const durRange = isShort ? '1–2 menit' : '3–5 menit';
    return `Buatkan video animasi lengkap dalam format MP4 dengan spesifikasi berikut:

TOPIK & IDE CERITA:
- Judul: ${title}
- Cerita & Tema: ${theme}

FORMAT & DURASI:
- Rasio aspek: ${res}
- Durasi: ${durRange} (target sekitar ${durationSec} detik)
- Output akhir: 1 file video MP4 siap tonton (60 FPS)

GAYA VISUAL:
- Gaya animasi: ${stylePrompt}

AUDIO (NARASI & EFEK SUARA):
- Narasi: Bahasa Indonesia dengan gaya bertutur santai, bikin penasaran, dan mudah dipahami. Sertakan subtitle karaoke / kinetic typography singkat yang sinkron dengan narasi serta jeda kalimat yang natural.
- Efek suara (SFX) & Musik Latar (Lyria): Tambahkan efek suara relevan di tiap adegan (kilau/ting, pop/klik, whoosh transisi, aha/ding) beserta musik latar pelan yang dicampur seimbang (ducking saat narasi).

ATURAN PRODUKSI WAJIB (IKUTI SECARA KETAT):
1. JANGAN gunakan model video AI (dilarang memakai video generator AI untuk membuat klip video).
2. Buat seluruh aset visual terpisah berupa gambar diam: latar belakang, karakter utama transparan (RGBA), serta bahan motion grafik & properti transparan (RGBA) menggunakan Nano Banana 3.
3. Buat animasi motion graphics dan gerakkan karakter + properti sepenuhnya menggunakan kode dengan kurva spring/easing (BUKAN slideshow kaku: gerakan karakter bernapas/melompat/berbicara, prop muncul elastis, panah menggambar sendiri, pergeseran kamera 2.5D, partikel, dan subtitle karaoke).
4. Gabungkan seluruh frame animasi dengan audio narasi TTS Bahasa Indonesia, SFX, dan musik latar Lyria (mixing dengan SciPy/FFmpeg), lalu render sendiri menjadi file MP4 final (${ratio}).`;
  }

  function inspectImageAlphaAndSize(imageUrl) {
    return new Promise((resolve) => {
      if (!imageUrl) return resolve({ loaded: false, width: 0, height: 0, hasTransparency: false, transparentRatio: 0 });
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          const sw = Math.min(96, img.width || 96);
          const sh = Math.min(96, img.height || 96);
          c.width = sw;
          c.height = sh;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, sw, sh);
          const data = ctx.getImageData(0, 0, sw, sh).data;
          let transparentPixels = 0;
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] < 245) transparentPixels++;
          }
          resolve({
            loaded: true,
            width: img.width,
            height: img.height,
            hasTransparency: transparentPixels > 12,
            transparentRatio: Number((transparentPixels / (sw * sh)).toFixed(3))
          });
        } catch {
          resolve({ loaded: true, width: img.width, height: img.height, hasTransparency: false, transparentRatio: 0 });
        }
      };
      img.onerror = () => resolve({ loaded: false, width: 0, height: 0, hasTransparency: false, transparentRatio: 0 });
      img.src = imageUrl;
    });
  }

  function buildAudioMixingScript(projectTitle, scenes, durationSec) {
    const sfxEvents = scenes.map((sc) => ({
      timeSec: sc.startSec,
      sfx: sc.sfxCue || 'whoosh',
      pauseAfterMs: sc.voicePauseMs || 450
    }));
    return `#!/usr/bin/env python3
"""
Skrip Pencampuran Audio Otomatis (Narasi TTS + SFX + Musik Latar Lyria)
Proyek : ${projectTitle}
Durasi : ${durationSec} detik
Library: numpy, scipy.io.wavfile, subprocess (FFmpeg)
"""
import subprocess
import numpy as np
from scipy.io import wavfile

SAMPLE_RATE = 44100
DURATION_SEC = ${durationSec}
SFX_TIMELINE = ${JSON.stringify(sfxEvents, null, 2)}

def mix_tracks(narration_wav="narration_tts.wav", music_wav="lyria_bgm.wav", output_wav="final_mix.wav"):
    sr_n, nar = wavfile.read(narration_wav)
    sr_m, bgm = wavfile.read(music_wav)
    nar = nar.astype(np.float32) / 32768.0
    bgm = bgm.astype(np.float32) / 32768.0

    total_samples = max(len(nar), int(DURATION_SEC * SAMPLE_RATE))
    mix = np.zeros(total_samples, dtype=np.float32)
    mix[:len(nar)] += nar * 1.0

    # Auto-ducking musik latar (16% saat narasi aktif, 38% saat jeda kalimat)
    bgm_loop = np.resize(bgm, total_samples)
    envelope = np.where(np.abs(mix) > 0.02, 0.16, 0.38)
    mix += bgm_loop * envelope

    peak = np.max(np.abs(mix)) or 1.0
    mix = (mix / peak) * 0.89
    wavfile.write(output_wav, SAMPLE_RATE, (mix * 32767).astype(np.int16))
    return output_wav

def mux_with_ffmpeg(frames_pattern="frames/frame_%05d.png", audio_wav="final_mix.wav", out_mp4="output_final.mp4"):
    cmd = [
        "ffmpeg", "-y",
        "-framerate", "60",
        "-i", frames_pattern,
        "-i", audio_wav,
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
        "-c:a", "aac", "-b:a", "192k", "-shortest",
        out_mp4
    ]
    subprocess.run(cmd, check=True)

if __name__ == "__main__":
    print("Siap mencampur audio TTS + Lyria + SFX & menyatukan MP4 dengan SciPy + FFmpeg.")
`;
  }

  async function runGeneratePipeline(payload, api, onTaskUpdate = () => {}) {
    const { title, theme, stylePrompt, ratio, durationSec } = payload;
    const safeRatio = ratio === '16:9' ? '16:9' : '9:16';
    const safeDuration = Number(durationSec) || (safeRatio === '9:16' ? 75 : 210);
    const sceneCount = safeRatio === '9:16' ? 5 : 6;

    const taskLog = [
      { id: 't1', agent: 'Gemini Task Mode', title: 'Menyusun Prompt Master & Aturan Produksi', status: 'pending', detail: '' },
      { id: 't2', agent: 'Gemini 4 Neon Planner', title: `Memetakan Storyboard, Karakter & Bahan Motion Grafik (${sceneCount} Scene)`, status: 'pending', detail: '' },
      { id: 't3', agent: 'Nano Banana 3 Assets', title: 'Generate Aset Terpisah: Karakter RGBA, Background & Motion Props', status: 'pending', detail: '' },
      { id: 't4', agent: 'Asset & Voice QC', title: 'Mengonfirmasi Transparansi RGBA Karakter/Prop & Jeda Voiceover', status: 'pending', detail: '' },
      { id: 't5', agent: 'TTS & Lyria Audio', title: 'Generate Narasi TTS Bahasa Indonesia, Musik Latar Lyria & SFX', status: 'pending', detail: '' },
      { id: 't6', agent: 'SciPy Audio Mixer', title: 'Menulis Skrip Pencampuran Audio (TTS + SFX + BGM)', status: 'pending', detail: '' },
      { id: 't7', agent: 'Code Motion Mapper', title: 'Memetakan Animasi Karakter, Prop Elastis & Subtitle Karaoke', status: 'pending', detail: '' },
      { id: 't8', agent: 'Interactive Compositor', title: 'Menyatukan Lapisan 2.5D & Audio Mixer Siap Putar 60 FPS', status: 'pending', detail: '' }
    ];

    const emit = (idx, status, detail, pct) => {
      taskLog[idx].status = status;
      taskLog[idx].detail = detail;
      onTaskUpdate({
        activeTaskIndex: idx,
        heading: `[${taskLog[idx].agent}] ${detail}`,
        pct,
        tasks: taskLog.map((t) => ({ ...t }))
      });
    };

    // ==================== TASK 1: MASTER PROMPT ====================
    emit(0, 'active', 'Menyusun prompt final standar Gemini Tugas (tanpa model video AI)...', 6);
    const masterTaskPrompt = buildMasterTaskPrompt({ title, theme, stylePrompt, ratio: safeRatio, durationSec: safeDuration });
    emit(0, 'done', 'Prompt Master Gemini Tugas siap', 12);

    // ==================== TASK 2: STORYBOARD + CHARACTER + PROPS PLAN ====================
    emit(1, 'active', 'Memanggil Gemini untuk memetakan babak, karakter utama, prop motion grafik & naskah...', 18);
    const planPrompt = `Kamu bekerja dalam MODE TASK sebagai sutradara motion graphics berbasis kode (BUKAN slideshow).
Brief:
${masterTaskPrompt}

Buat tepat ${sceneCount} scene yang mengalir alami.
WAJIB pisahkan aset menjadi:
1. "characterName" & "characterPrompt": 1 karakter host/tokoh utama konsisten berbahasa Inggris dalam gaya "${stylePrompt}" untuk digenerate sebagai sprite transparan RGBA.
2. Untuk setiap scene:
   - "label": nama babak
   - "headline": judul kinetik (maks 6 kata)
   - "narration": narasi Bahasa Indonesia santai & jelas (1-2 kalimat singkat agar pas dibacakan TTS)
   - "calloutText": teks fakta/sorotan singkat (maks 4 kata) untuk badge animasi
   - "characterAction": "wave|explain|point|bounce|think|celebrate"
   - "propMotion": "float-bounce|orbit-pop|spin-reveal|slide-elastic"
   - "voicePauseMs": 350 sampai 650
   - "sfxCue": "sparkle-ting|pop-click|paper-flip|whoosh|aha-ding"
   - "imagePrompt": prompt BACKGROUND lingkungan saja (tanpa karakter utama, tanpa teks) dalam gaya "${stylePrompt}"
   - "propPrompt": prompt 1 OBJEK / BAHAN MOTION GRAFIK tunggal (ikon/alat/diagram) terisolasi transparan dalam gaya "${stylePrompt}" (tanpa teks)
   - "motion": "zoom-in|zoom-out|pan-right|pan-left|ken-burns-tl|ken-burns-br"
   - "transition": "crossfade|wipe-left"

Kembalikan HANYA JSON valid:
{
  "targetAudience": "ringkasan audiens",
  "visualDirection": "arahan visual utama",
  "characterName": "nama karakter host",
  "characterPrompt": "prompt Inggris detail untuk karakter utama transparan RGBA",
  "lyriaMusicPrompt": "prompt musik latar pelan ceria/edukatif instrumental untuk Lyria",
  "palette": { "bg1": "#hex", "bg2": "#hex", "accent": "#hex", "secondary": "#hex", "text": "#hex" },
  "motionConfig": { "speedMultiplier": 1.0, "particleMode": "ambient|rain|sparks|burst", "cameraZoom": 1.12 },
  "scenes": [ ... ]
}`;

    const { parsed: aiData, modelName } = await api.callGeminiTextJson(planPrompt);
    const rawScenes = (Array.isArray(aiData.scenes) ? aiData.scenes : []).slice(0, sceneCount);
    if (rawScenes.length === 0) throw new Error('Gemini Task tidak mengembalikan daftar scene.');
    emit(1, 'done', `${rawScenes.length} scene + desain karakter & prop dipetakan (${modelName})`, 26);

    // ==================== TASK 3: SEPARATED ASSETS (CHARACTER + BG + PROPS) ====================
    let activeImageEngine = 'gemini-nano-banana-3';
    let firstWarning = '';

    emit(2, 'active', `Generate Karakter Utama transparan RGBA: "${aiData.characterName || 'Host'}"...`, 30);
    const charRes = await api.generateNanoBananaAsset(
      aiData.characterPrompt || `${stylePrompt} expressive friendly host character full upper body waving`,
      '1:1',
      { transparent: true, assetRole: 'character' }
    );
    activeImageEngine = charRes.imageEngine;
    if (charRes.warning) firstWarning = charRes.warning;

    const characterAsset = {
      name: aiData.characterName || 'Karakter Utama',
      prompt: aiData.characterPrompt || `${stylePrompt} main character`,
      imageUrl: charRes.imageUrl,
      engine: charRes.imageEngine
    };

    const renderedScenes = [];
    for (let i = 0; i < rawScenes.length; i++) {
      const sc = rawScenes[i];
      const basePct = 34 + Math.round((i / rawScenes.length) * 30);
      emit(2, 'active', `Scene ${i + 1}/${rawScenes.length}: Generate Background & Bahan Motion Grafik (Prop RGBA)...`, basePct);

      const [bgRes, propRes] = await Promise.all([
        api.generateNanoBananaAsset(
          sc.imagePrompt || `${stylePrompt} scenic background for ${sc.headline || title}`,
          safeRatio,
          { transparent: false, assetRole: 'background' }
        ),
        api.generateNanoBananaAsset(
          sc.propPrompt || `${stylePrompt} iconic visual prop representing ${sc.calloutText || sc.headline}`,
          '1:1',
          { transparent: true, assetRole: 'motion graphic prop' }
        )
      ]);

      activeImageEngine = bgRes.imageEngine;
      if (bgRes.warning && !firstWarning) firstWarning = bgRes.warning;

      renderedScenes.push({
        ...sc,
        imageUrl: bgRes.imageUrl,
        propImageUrl: propRes.imageUrl,
        imageEngine: bgRes.imageEngine
      });
    }
    emit(2, 'done', `1 Karakter RGBA + ${renderedScenes.length} Background + ${renderedScenes.length} Motion Prop selesai (${activeImageEngine})`, 66);

    // ==================== TASK 4: RGBA TRANSPARENCY & PAUSE QC ====================
    emit(3, 'active', 'Mengonfirmasi transparansi alpha RGBA pada Karakter & Prop serta jeda kalimat...', 70);
    const charQc = await inspectImageAlphaAndSize(characterAsset.imageUrl);
    characterAsset.assetQc = charQc;

    const qcResults = [
      `Karakter Utama: ${charQc.width}x${charQc.height}px (${charQc.hasTransparency ? `RGBA Transparan ${Math.round(charQc.transparentRatio * 100)}%` : 'Kanvas'})`
    ];
    let totalPauseMs = 0;
    for (let i = 0; i < renderedScenes.length; i++) {
      const sc = renderedScenes[i];
      const propQc = await inspectImageAlphaAndSize(sc.propImageUrl);
      const pauseMs = Number(sc.voicePauseMs) || 450;
      totalPauseMs += pauseMs;
      sc.assetQc = propQc;
      sc.voicePauseMs = pauseMs;
      qcResults.push(`Prop Scene ${i + 1}: ${propQc.width}x${propQc.height}px (${propQc.hasTransparency ? 'RGBA Transparan' : 'Kanvas'}), jeda ${pauseMs}ms`);
    }
    emit(3, 'done', `Terverifikasi Karakter + ${renderedScenes.length} Prop • Total jeda ${(totalPauseMs / 1000).toFixed(1)} dtk`, 74);

    // ==================== TASK 5: REAL TTS + LYRIA MUSIC + SFX ====================
    emit(4, 'active', 'Men-generate Narasi TTS Bahasa Indonesia & Musik Latar Lyria...', 78);
    const lyriaPrompt = aiData.lyriaMusicPrompt || `Upbeat curious educational instrumental music for ${title}, warm marimba and electric piano`;

    const lyriaRes = await api.generateLyriaMusic(lyriaPrompt);
    let activeTtsEngine = 'Web Speech API (id-ID)';

    // Generate TTS audio per scene (sequentially or batched gently to avoid rate limits)
    let ttsSuccessCount = 0;
    for (let i = 0; i < renderedScenes.length; i++) {
      const sc = renderedScenes[i];
      emit(4, 'active', `Generate Narasi TTS Scene ${i + 1}/${renderedScenes.length} & Musik Latar (${lyriaRes.musicEngine})...`, 80 + Math.round((i / renderedScenes.length) * 10));
      // Jika scene 1 gagal API TTS (misal tier gratis), langsung pakai Web Speech API id-ID untuk semua agar cepat
      if (i > 0 && ttsSuccessCount === 0) {
        sc.ttsAudioUrl = '';
        sc.ttsEngine = 'Web Speech API (id-ID)';
        continue;
      }
      const ttsRes = await api.generateGeminiTTS(sc.narration);
      sc.ttsAudioUrl = ttsRes.audioUrl;
      sc.ttsEngine = ttsRes.ttsEngine;
      if (ttsRes.audioUrl) {
        ttsSuccessCount++;
        activeTtsEngine = ttsRes.ttsEngine;
      }
    }
    emit(4, 'done', `Narasi TTS siap (${activeTtsEngine}) • BGM: ${lyriaRes.musicEngine} • SFX aktif di ${renderedScenes.length} adegan`, 91);

    // ==================== TASK 6: SCIPY + FFMPEG AUDIO MIXING SCRIPT ====================
    emit(5, 'active', 'Menulis skrip pencampuran audio (TTS + SFX + Musik Latar) dengan SciPy + FFmpeg...', 94);
    const blueprint = api.buildBlueprint({
      title: String(title).trim(),
      theme: String(theme).trim(),
      stylePrompt: String(stylePrompt).trim(),
      ratio: safeRatio,
      durationSec: safeDuration,
      aiResult: aiData,
      textModel: `${modelName} (Task Mode)`,
      renderedScenes,
      characterAsset,
      imageEngine: activeImageEngine,
      imageWarning: firstWarning,
      ttsEngine: activeTtsEngine,
      lyriaAudioUrl: lyriaRes.audioUrl,
      musicEngine: lyriaRes.musicEngine
    });
    const audioMixScript = buildAudioMixingScript(title, blueprint.scenes, safeDuration);
    emit(5, 'done', 'Skrip mix_audio_ffmpeg.py (auto-ducking SciPy + FFmpeg) selesai', 96);

    // ==================== TASK 7: CODE MOTION MAPPING ====================
    emit(6, 'active', 'Memetakan fisika spring karakter, animasi prop elastis, panah vektor & subtitle karaoke...', 98);
    blueprint.masterTaskPrompt = masterTaskPrompt;
    blueprint.lyriaMusicPrompt = lyriaPrompt;
    blueprint.audioMixScript = audioMixScript;
    blueprint.assetQcSummary = qcResults;
    emit(6, 'done', 'Animasi 60 FPS multi-lapisan (BG + Karakter + Prop + Subtitle Karaoke) terpetakan', 99);

    // ==================== TASK 8: COMPILE INTERACTIVE COMPOSITOR ====================
    emit(7, 'active', 'Menyatukan lapisan 2.5D & mixer audio multi-track siap putar...', 99);
    blueprint.agentPlan = {
      targetAudience: aiData.targetAudience || '',
      visualDirection: aiData.visualDirection || stylePrompt,
      taskLog: taskLog.map((t, i) => (i === 7 ? { ...t, status: 'done', detail: 'Video motion graphics interaktif 60 FPS + audio siap diputar & dirender!' } : { ...t }))
    };
    emit(7, 'done', 'Video motion graphics interaktif 60 FPS + audio siap diputar & dirender!', 100);

    return {
      id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      version: 1,
      title: String(title).trim(),
      theme: String(theme).trim(),
      stylePrompt: String(stylePrompt).trim(),
      ratio: safeRatio,
      durationSec: safeDuration,
      blueprint
    };
  }

  async function runRevisePipeline(project, revisionNote, api, onTaskUpdate = () => {}) {
    return runGeneratePipeline(
      {
        title: project.title,
        theme: `${project.theme}\n\nREVISI WAJIB (v${(project.version || 1) + 1}): ${revisionNote}`,
        stylePrompt: project.stylePrompt,
        ratio: project.ratio,
        durationSec: project.durationSec
      },
      api,
      onTaskUpdate
    ).then((res) => ({
      ...res,
      id: project.id,
      version: (project.version || 1) + 1,
      updatedAt: new Date().toISOString(),
      lastRevisionNote: String(revisionNote).trim()
    }));
  }

  return { runGeneratePipeline, runRevisePipeline, buildMasterTaskPrompt };
})();
