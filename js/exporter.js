/**
 * CineCode Studio — Real Video + Mixed Audio Exporter & Production Scripts Downloader
 * Merekam Video 60 FPS + Audio Campuran Nyata (TTS + Lyria/Sequencer BGM + SFX) ke .mp4/.webm
 */
window.CineCodeExporter = (() => {
  function slugify(text = 'video') {
    return String(text)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'cinecode-video';
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function getSupportedMimeType() {
    const candidates = [
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4;codecs=avc1',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9',
      'video/webm'
    ];
    for (const mime of candidates) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported(mime)) return mime;
    }
    return '';
  }

  function exportVideo(engine, project, options = {}) {
    return new Promise((resolve, reject) => {
      if (!engine || !project) return reject(new Error('Belum ada proyek yang dimuat.'));
      if (!window.MediaRecorder || !engine.canvas.captureStream) {
        return reject(new Error('Browser ini tidak mendukung MediaRecorder / captureStream.'));
      }

      const mimeType = getSupportedMimeType();
      if (!mimeType) return reject(new Error('Format perekaman video tidak didukung di browser ini.'));

      const fullDuration = project.blueprint.durationSec;
      const targetDuration = options.mode === 'preview' ? Math.min(15, fullDuration) : fullDuration;
      const onProgress = options.onProgress || (() => {});

      engine.pause();

      // Gabungkan video stream dari canvas + audio stream nyata (TTS + Musik Latar + SFX)
      const videoStream = engine.canvas.captureStream(30);
      const combinedTracks = [...videoStream.getVideoTracks()];
      const audioStream = engine.audioStudio?.getExportAudioStream?.();
      if (audioStream) {
        audioStream.getAudioTracks().forEach((track) => combinedTracks.push(track));
      }
      const combinedStream = new MediaStream(combinedTracks);

      const chunks = [];
      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 4_000_000,
        audioBitsPerSecond: 192_000
      });

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = (err) => {
        engine.pause();
        reject(new Error(err?.error?.message || 'Gagal merekam video'));
      };
      recorder.onstop = () => {
        engine.pause();
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunks, { type: mimeType });
        const filename = `${slugify(project.title)}-v${project.version || 1}-${project.ratio.replace(':', 'x')}.${ext}`;
        triggerDownload(blob, filename);
        resolve({ filename, sizeBytes: blob.size, mimeType });
      };

      // Aktifkan playback audio selama perekaman agar TTS, BGM & SFX ikut terekam ke file
      engine.lastSceneIndex = -1;
      engine.isPlaying = true;
      engine.audioStudio?.startPlayback?.();

      recorder.start(250);
      const startTime = performance.now();
      const stepFrame = () => {
        const elapsed = (performance.now() - startTime) / 1000;
        if (elapsed >= targetDuration) {
          engine.renderAt(targetDuration);
          onProgress(100, targetDuration, targetDuration);
          recorder.stop();
          return;
        }
        engine.renderAt(elapsed);
        onProgress(Math.min(99, Math.round((elapsed / targetDuration) * 100)), elapsed, targetDuration);
        requestAnimationFrame(stepFrame);
      };
      requestAnimationFrame(stepFrame);
    });
  }

  function exportCode(project) {
    const code = window.CineCodeMotionEngine.generateAnimationSourceCode(project);
    triggerDownload(new Blob([code], { type: 'application/javascript;charset=utf-8' }), `${slugify(project.title)}-v${project.version || 1}-motion.js`);
  }

  function exportAudioMixScript(project) {
    const py = project.blueprint?.audioMixScript || '# Audio mix script tidak tersedia';
    triggerDownload(new Blob([py], { type: 'text/x-python;charset=utf-8' }), `${slugify(project.title)}-mix_audio_ffmpeg.py`);
  }

  function exportMasterPrompt(project) {
    const txt = project.blueprint?.masterTaskPrompt || '';
    triggerDownload(new Blob([txt], { type: 'text/plain;charset=utf-8' }), `${slugify(project.title)}-gemini-task-prompt.txt`);
  }

  function exportStoryboardJson(project) {
    triggerDownload(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json;charset=utf-8' }), `${slugify(project.title)}-v${project.version || 1}-storyboard.json`);
  }

  return { exportVideo, exportCode, exportAudioMixScript, exportMasterPrompt, exportStoryboardJson };
})();
