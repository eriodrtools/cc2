/**
 * CineCode Studio — Main Studio Page Controller
 */
(() => {
  const { RATIO_OPTIONS, STYLE_PRESETS, SAMPLE_IDEAS, STORAGE_KEYS } = window.CINECODE_CONFIG;

  let selectedRatio = '9:16';
  let selectedDuration = 75;
  let selectedStyleKey = 'roblox';
  let currentProject = null;
  let versionHistory = [];
  let engine = null;
  let isExporting = false;

  function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 4800);
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function renderStylePresets() {
    const container = document.getElementById('stylePresetGrid');
    const styleTextarea = document.getElementById('inputStyle');
    if (!container) return;

    container.innerHTML = STYLE_PRESETS.map((preset) => `
      <button type="button" class="style-card ${preset.key === selectedStyleKey ? 'selected' : ''}" data-style="${preset.key}">
        <img src="${preset.thumb}" alt="${preset.name}">
        <strong>${preset.name}</strong>
        <span>${preset.shortDesc}</span>
      </button>
    `).join('');

    container.querySelectorAll('.style-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedStyleKey = btn.dataset.style;
        const found = STYLE_PRESETS.find((p) => p.key === selectedStyleKey);
        if (found && styleTextarea) styleTextarea.value = found.prompt;
        renderStylePresets();
      });
    });

    if (styleTextarea && !styleTextarea.value.trim()) {
      const first = STYLE_PRESETS.find((p) => p.key === selectedStyleKey);
      if (first) styleTextarea.value = first.prompt;
    }
  }

  function renderDurationChips() {
    const container = document.getElementById('durationChips');
    if (!container) return;
    const list = RATIO_OPTIONS[selectedRatio].durations;
    if (!list.some((d) => d.sec === selectedDuration)) {
      selectedDuration = list[0].sec;
    }

    container.innerHTML = list.map((d) => `
      <button type="button" class="chip ${d.sec === selectedDuration ? 'active' : ''}" data-sec="${d.sec}">
        ${d.label}
      </button>
    `).join('');

    container.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        selectedDuration = Number(chip.dataset.sec);
        renderDurationChips();
      });
    });
  }

  function bindRatioSelector() {
    document.querySelectorAll('.ratio-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedRatio = btn.dataset.ratio;
        document.querySelectorAll('.ratio-option').forEach((b) => b.classList.toggle('selected', b === btn));
        renderDurationChips();
      });
    });
  }

  function renderSampleIdeas() {
    const row = document.getElementById('sampleIdeasRow');
    if (!row) return;
    row.innerHTML = SAMPLE_IDEAS.map((idea, i) => `
      <button type="button" class="sample-btn" data-idx="${i}">✨ ${idea.label}</button>
    `).join('');

    row.querySelectorAll('.sample-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idea = SAMPLE_IDEAS[Number(btn.dataset.idx)];
        document.getElementById('inputTitle').value = idea.title;
        document.getElementById('inputTheme').value = idea.theme;
        selectedStyleKey = idea.styleKey;
        selectedRatio = idea.ratio;
        selectedDuration = idea.durationSec;

        const preset = STYLE_PRESETS.find((p) => p.key === idea.styleKey);
        if (preset) document.getElementById('inputStyle').value = preset.prompt;

        document.querySelectorAll('.ratio-option').forEach((b) => {
          b.classList.toggle('selected', b.dataset.ratio === selectedRatio);
        });
        renderStylePresets();
        renderDurationChips();
        showToast(`Contoh "${idea.label}" dimuat ke form!`);
      });
    });
  }

  function setPipelineState(visible, update = null) {
    const overlay = document.getElementById('pipelineOverlay');
    const bar = document.getElementById('pipelineBarFill');
    const stepsEl = document.getElementById('pipelineSteps');
    if (!visible) {
      overlay.classList.add('hidden');
      return;
    }
    overlay.classList.remove('hidden');
    if (!update) return;
    document.getElementById('pipelineHeading').textContent = update.heading || 'Menjalankan Gemini Task Agent...';
    bar.style.width = `${Math.min(100, Math.max(5, update.pct || 10))}%`;
    if (Array.isArray(update.tasks) && stepsEl) {
      stepsEl.innerHTML = update.tasks.map((t, i) => `
        <div class="pipeline-step ${t.status === 'done' ? 'done' : t.status === 'active' ? 'active' : ''}">
          <span>${t.status === 'done' ? '✓' : t.status === 'active' ? '▶' : '○'}</span>
          <div>
            <strong>${i + 1}. ${t.agent} — ${t.title}</strong>
            ${t.detail ? `<div style="font-size:0.75rem;opacity:0.85;">${t.detail}</div>` : ''}
          </div>
        </div>
      `).join('');
    }
  }

  function renderInspector(project) {
    const bp = project.blueprint;

    document.getElementById('storyboardList').innerHTML = bp.scenes.map((sc) => `
      <div class="sb-card">
        <div class="sb-card-head">
          <span>Scene ${sc.index} • ${sc.label}</span>
          <span>${formatTime(sc.startSec)} – ${formatTime(sc.startSec + sc.durationSec)}</span>
        </div>
        <strong style="font-size:0.88rem;display:block;margin-bottom:4px;">${sc.headline}</strong>
        <p>${sc.narration}</p>
        <small style="display:block;margin-top:6px;color:var(--text-muted);font-size:0.74rem;">Prompt Visual: ${sc.imagePrompt || '-'}</small>
      </div>
    `).join('');

    document.getElementById('codeViewer').textContent = window.CineCodeMotionEngine.generateAnimationSourceCode(project);
    const mpEl = document.getElementById('masterPromptViewer');
    if (mpEl) mpEl.textContent = bp.masterTaskPrompt || '';
    const asEl = document.getElementById('audioScriptViewer');
    if (asEl) asEl.textContent = bp.audioMixScript || '';

    // Galeri Aset Terpisah (Karakter RGBA, Background, Motion Props, TTS, Lyria BGM, SFX)
    document.getElementById('assetsList').innerHTML = `
      <div class="sb-card" style="margin-bottom:10px;">
        <div class="sb-card-head">
          <span>Audio &amp; Suara Proyek</span>
          <span style="color:#6EE7B7;">Aktif Interaktif</span>
        </div>
        <p style="font-size:0.8rem;"><strong>🗣️ Narasi TTS:</strong> ${bp.ttsEngine || 'Web Speech API (id-ID)'}</p>
        <p style="font-size:0.8rem;margin-top:3px;"><strong>🎵 Musik Latar:</strong> ${bp.musicEngine || 'Musical Sequencer (Rhodes + Marimba)'}</p>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
          <button type="button" class="btn btn-secondary btn-sm btn-test-sfx" data-sfx="whoosh">🔊 Test SFX Whoosh</button>
          <button type="button" class="btn btn-secondary btn-sm btn-test-sfx" data-sfx="sparkle-ting">🔊 Test SFX Sparkle</button>
          <button type="button" class="btn btn-secondary btn-sm btn-test-sfx" data-sfx="pop-click">🔊 Test SFX Pop</button>
          <button type="button" class="btn btn-secondary btn-sm btn-test-sfx" data-sfx="aha-ding">🔊 Test SFX Aha!</button>
        </div>
      </div>
      ${bp.imageWarning ? `<div class="export-status" style="margin-top:0;margin-bottom:10px;border-color:rgba(245,158,11,0.45);color:#FDE68A;">Catatan Nano Banana 3: ${bp.imageWarning}. Aset karakter, background, dan prop tetap digenerate 100% oleh AI lewat ${bp.imageEngine}.</div>` : ''}
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;">
        ${bp.nanoBananaAssets.map((asset) => `
          <div class="sb-card" style="padding:8px;">
            ${asset.imageUrl ? `<img src="${asset.imageUrl}" alt="${asset.name}" style="width:100%;height:110px;object-fit:${String(asset.layer).includes('BG') ? 'cover' : 'contain'};border-radius:6px;margin-bottom:6px;background:repeating-conic-gradient(#1e293b 0% 25%, #0f172a 0% 50%) 50% / 14px 14px;">` : ''}
            <div class="sb-card-head" style="margin-bottom:2px;">
              <span>${asset.layer}</span>
            </div>
            <strong style="font-size:0.78rem;display:block;">${asset.name}</strong>
            <small style="font-size:0.7rem;color:var(--text-muted);">${asset.engine || bp.imageEngine}</small>
          </div>
        `).join('')}
      </div>
    `;
    document.querySelectorAll('.btn-test-sfx').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (engine?.audioStudio) engine.audioStudio.playSfx(btn.dataset.sfx);
      });
    });

    const logEl = document.getElementById('agentLogList');
    if (logEl) {
      const plan = bp.agentPlan || {};
      const logs = Array.isArray(plan.taskLog) ? plan.taskLog : [];
      logEl.innerHTML = `
        ${plan.targetAudience ? `<div class="sb-card"><div class="sb-card-head"><span>Gemini Task Plan</span><span>Brief Analysis</span></div><p><strong>Target Audiens:</strong> ${plan.targetAudience}</p><p style="margin-top:4px;"><strong>Arahan Visual:</strong> ${plan.visualDirection || '-'}</p></div>` : ''}
        ${logs.map((t, idx) => `
          <div class="sb-card">
            <div class="sb-card-head">
              <span>Task ${idx + 1} • ${t.agent}</span>
              <span style="color:#6EE7B7;">✓ SELESAI</span>
            </div>
            <strong style="font-size:0.84rem;display:block;">${t.title}</strong>
            <p style="margin-top:3px;">${t.detail || '-'}</p>
          </div>
        `).join('')}
      `;
    }
  }

  function renderSceneStrip(project, activeIdx = 0) {
    const strip = document.getElementById('sceneStrip');
    strip.innerHTML = project.blueprint.scenes.map((sc, idx) => `
      <button type="button" class="scene-pill ${idx === activeIdx ? 'active' : ''}" data-start="${sc.startSec}">
        <small>Scene ${sc.index} • ${formatTime(sc.startSec)}</small>
        <strong>${sc.label}</strong>
      </button>
    `).join('');

    strip.querySelectorAll('.scene-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.seek(Number(btn.dataset.start));
      });
    });
  }

  function renderVersionHistory() {
    const container = document.getElementById('revisionHistory');
    const badge = document.getElementById('currentVersionBadge');
    if (badge && currentProject) badge.textContent = `Versi v${currentProject.version || 1}`;
    if (!container) return;

    container.innerHTML = versionHistory.map((item, idx) => `
      <div class="revision-item ${item.version === currentProject.version ? 'current' : ''}">
        <div>
          <strong>v${item.version}</strong> — ${item.lastRevisionNote ? item.lastRevisionNote : 'Generasi Awal (AI)'}
        </div>
        <button type="button" class="btn btn-sm btn-secondary" data-vidx="${idx}">
          ${item.version === currentProject.version ? 'Aktif' : 'Buka'}
        </button>
      </div>
    `).join('');

    container.querySelectorAll('button[data-vidx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = versionHistory[Number(btn.dataset.vidx)];
        if (chosen) loadProjectIntoStage(chosen, false);
      });
    });
  }

  async function loadProjectIntoStage(project, pushHistory = true) {
    currentProject = project;
    if (pushHistory) {
      const exists = versionHistory.some((v) => v.version === project.version && v.id === project.id);
      if (!exists) versionHistory.unshift(project);
    }

    document.getElementById('emptyStage').classList.add('hidden');
    document.getElementById('previewCanvas').classList.remove('hidden');
    document.getElementById('playerControls').classList.remove('hidden');
    document.getElementById('workspacePanels').classList.remove('hidden');
    document.getElementById('stageTitle').textContent = project.title;
    document.getElementById('stageMeta').textContent = `${project.ratio} • ${formatTime(project.durationSec)} • ${project.blueprint.engine}`;

    await engine.loadProject(project);
    renderSceneStrip(project, 0);
    renderInspector(project);
    renderVersionHistory();
    engine.play();
  }

  function initPlayer() {
    const canvas = document.getElementById('previewCanvas');
    const slider = document.getElementById('timelineSlider');
    const readout = document.getElementById('timeReadout');
    const playBtn = document.getElementById('btnPlayPause');
    const restartBtn = document.getElementById('btnRestart');
    const muteBtn = document.getElementById('btnMute');
    const speedSel = document.getElementById('speedSelect');

    engine = new window.CineCodeMotionEngine(canvas, {
      onTimeUpdate: (cur, total, activeSceneIdx) => {
        slider.max = total;
        slider.value = cur;
        readout.textContent = `${formatTime(cur)} / ${formatTime(total)}`;
        document.querySelectorAll('.scene-pill').forEach((el, i) => {
          el.classList.toggle('active', i === activeSceneIdx);
        });
      },
      onStateChange: (playing) => {
        playBtn.textContent = playing ? '⏸ Pause' : '▶ Play';
      }
    });

    playBtn.addEventListener('click', () => {
      if (engine.isPlaying) engine.pause();
      else engine.play();
    });

    restartBtn.addEventListener('click', () => {
      engine.seek(0);
      engine.play();
    });

    muteBtn.addEventListener('click', () => {
      const muted = engine.toggleMute();
      muteBtn.textContent = muted ? '🔇 Audio Off' : '🔊 Audio On';
    });

    speedSel.addEventListener('change', (e) => {
      engine.setPlaybackRate(e.target.value);
    });

    slider.addEventListener('input', (e) => {
      engine.seek(Number(e.target.value));
    });

    // Kontrol interaktif Audio & Lapisan Visual
    const bindChk = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', (e) => fn(e.target.checked));
    };
    bindChk('chkAudioTts', (v) => engine.audioStudio.setChannelEnabled('tts', v));
    bindChk('chkAudioBgm', (v) => {
      engine.audioStudio.setChannelEnabled('bgm', v);
      if (v && engine.isPlaying) engine.audioStudio.startBgm();
      if (!v) engine.audioStudio.stopBgm();
    });
    bindChk('chkAudioSfx', (v) => engine.audioStudio.setChannelEnabled('sfx', v));
    bindChk('chkLayerBg', (v) => engine.setLayerVisible('bg', v));
    bindChk('chkLayerChar', (v) => engine.setLayerVisible('character', v));
    bindChk('chkLayerProps', (v) => engine.setLayerVisible('props', v));
    bindChk('chkLayerSub', (v) => engine.setLayerVisible('subtitle', v));
  }

  function bindFormsAndActions() {
    const form = document.getElementById('generatorForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = document.getElementById('inputTitle').value.trim();
      const theme = document.getElementById('inputTheme').value.trim();
      const stylePrompt = document.getElementById('inputStyle').value.trim();

      if (!title || !theme || !stylePrompt) {
        showToast('Lengkapi Judul, Deskripsi Tema, dan Gaya Animasi terlebih dahulu.', 'error');
        return;
      }

      const btn = document.getElementById('btnGenerate');
      btn.disabled = true;
      setPipelineState(true, { heading: 'Memulai Gemini Task Agent...', pct: 8, tasks: [] });

      try {
        const project = await window.CineCodeAPI.generateProject(
          { title, theme, stylePrompt, ratio: selectedRatio, durationSec: selectedDuration },
          (update) => setPipelineState(true, update)
        );
        setPipelineState(false);

        versionHistory = [project];
        await loadProjectIntoStage(project, false);
        showToast(`Video "${project.title}" berhasil digenerate (${project.blueprint.imageEngine})!`);
      } catch (err) {
        setPipelineState(false);
        showToast(err.message || 'Gagal generate video.', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    const revForm = document.getElementById('revisionForm');
    revForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentProject) return;
      const revInput = document.getElementById('inputRevision');
      const note = revInput.value.trim();
      if (!note) {
        showToast('Isi kolom deskripsi revisi terlebih dahulu.', 'error');
        return;
      }

      const btn = document.getElementById('btnRevise');
      btn.disabled = true;
      setPipelineState(true, { heading: 'Memulai Gemini Revision Task Agent...', pct: 10, tasks: [] });

      try {
        const revised = await window.CineCodeAPI.reviseProject(
          currentProject,
          note,
          (update) => setPipelineState(true, update)
        );
        setPipelineState(false);
        revInput.value = '';
        await loadProjectIntoStage(revised, true);
        showToast(`Revisi selesai! Sekarang di Versi v${revised.version}.`);
      } catch (err) {
        setPipelineState(false);
        showToast(err.message || 'Gagal menerapkan revisi.', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    const exportStatus = document.getElementById('exportStatus');
    const handleExport = async (mode) => {
      if (!currentProject || isExporting) return;
      isExporting = true;
      exportStatus.classList.remove('hidden');
      exportStatus.textContent = 'Menyiapkan perekam video real-time...';

      try {
        const result = await window.CineCodeExporter.exportVideo(engine, currentProject, {
          mode,
          onProgress: (pct, cur, total) => {
            exportStatus.textContent = `Merender video: ${pct}% (${formatTime(cur)} / ${formatTime(total)})...`;
          }
        });
        exportStatus.textContent = `Selesai! File ${result.filename} (${(result.sizeBytes / 1024 / 1024).toFixed(2)} MB) berhasil diunduh.`;
        showToast(`Download selesai: ${result.filename}`);
      } catch (err) {
        exportStatus.textContent = `Gagal ekspor: ${err.message}`;
        showToast(err.message, 'error');
      } finally {
        isExporting = false;
      }
    };

    document.getElementById('btnDownloadPreview').addEventListener('click', () => handleExport('preview'));
    document.getElementById('btnDownloadFull').addEventListener('click', () => handleExport('full'));
    document.getElementById('btnDownloadCode').addEventListener('click', () => {
      if (!currentProject) return;
      window.CineCodeExporter.exportCode(currentProject);
      showToast('Kode animasi (.js) berhasil diunduh!');
    });
    document.getElementById('btnDownloadJson').addEventListener('click', () => {
      if (!currentProject) return;
      window.CineCodeExporter.exportStoryboardJson(currentProject);
      showToast('Storyboard (.json) berhasil diunduh!');
    });

    document.querySelectorAll('.tab-btn').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((t) => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.tab-pane').forEach((pane) => {
          pane.classList.toggle('hidden', pane.id !== target);
        });
      });
    });

    document.getElementById('btnCopyCode').addEventListener('click', async () => {
      if (!currentProject) return;
      try {
        await navigator.clipboard.writeText(document.getElementById('codeViewer').textContent);
        showToast('Kode animasi disalin ke clipboard!');
      } catch {
        showToast('Gunakan tombol Download .JS untuk menyimpan kode.', 'error');
      }
    });

    document.getElementById('btnCopyMasterPrompt')?.addEventListener('click', async () => {
      if (!currentProject) return;
      try {
        await navigator.clipboard.writeText(document.getElementById('masterPromptViewer').textContent);
        showToast('Prompt Master Gemini Task disalin!');
      } catch {
        showToast('Gunakan tombol Prompt Task (.txt).', 'error');
      }
    });

    document.getElementById('btnCopyAudioScript')?.addEventListener('click', async () => {
      if (!currentProject) return;
      try {
        await navigator.clipboard.writeText(document.getElementById('audioScriptViewer').textContent);
        showToast('Skrip pencampuran audio SciPy/FFmpeg disalin!');
      } catch {
        showToast('Gunakan tombol Skrip Audio/FFmpeg (.py).', 'error');
      }
    });

    document.getElementById('btnDownloadAudioMix')?.addEventListener('click', () => {
      if (!currentProject) return;
      window.CineCodeExporter.exportAudioMixScript(currentProject);
      showToast('Skrip mix_audio_ffmpeg.py berhasil diunduh!');
    });

    document.getElementById('btnDownloadPrompt')?.addEventListener('click', () => {
      if (!currentProject) return;
      window.CineCodeExporter.exportMasterPrompt(currentProject);
      showToast('Prompt Gemini Task (.txt) berhasil diunduh!');
    });

    // ==================== MULTI-PROJECT TASK QUEUE (>10 PROYEK) ====================
    const renderQueue = (jobs, running) => {
      const badge = document.getElementById('queueCountBadge');
      const listEl = document.getElementById('taskQueueList');
      const runBtn = document.getElementById('btnRunQueue');
      if (badge) badge.textContent = String(jobs.length);
      if (runBtn) {
        runBtn.disabled = running || !jobs.some((j) => j.status === 'queued');
        runBtn.textContent = running ? '⏳ Memproses...' : '▶ Jalankan Semua';
      }
      if (!listEl) return;
      if (jobs.length === 0) {
        listEl.innerHTML = '<div class="sb-card" style="text-align:center;color:var(--text-muted);font-size:0.8rem;">Belum ada antrean. Klik "+ Tambah ke Antrean Multi-Proyek" untuk menumpuk banyak proyek sekaligus.</div>';
        return;
      }

      listEl.innerHTML = jobs.map((job, idx) => {
        const statusColor = job.status === 'done' ? '#6EE7B7' : job.status === 'running' ? '#FDE68A' : job.status === 'error' ? '#FCA5A5' : '#94A3B8';
        const statusLabel = job.status === 'done' ? '✓ Selesai' : job.status === 'running' ? `⚙ Berjalan ${job.pct}%` : job.status === 'error' ? '✗ Gagal' : '○ Antre';
        const recentSteps = (job.tasks || []).filter((t) => t.status !== 'pending').slice(-3);
        return `
          <div class="sb-card" style="padding:10px;">
            <div class="sb-card-head" style="margin-bottom:4px;">
              <span>#${idx + 1} • ${job.ratio} (${formatTime(job.durationSec)})</span>
              <span style="color:${statusColor};">${statusLabel}</span>
            </div>
            <strong style="font-size:0.84rem;display:block;margin-bottom:4px;">${job.title}</strong>
            <div class="pipeline-bar" style="height:5px;margin-bottom:6px;">
              <div class="pipeline-bar-fill" style="width:${job.pct}%;"></div>
            </div>
            <div style="font-size:0.74rem;color:var(--text-secondary);margin-bottom:6px;">${job.currentAction}</div>
            ${recentSteps.length ? `<div style="font-size:0.71rem;color:var(--text-muted);display:flex;flex-direction:column;gap:2px;margin-bottom:6px;">${recentSteps.map((s) => `<div>${s.status === 'done' ? '✓' : '▶'} ${s.title}${s.detail ? ': ' + s.detail : ''}</div>`).join('')}</div>` : ''}
            <div style="display:flex;gap:6px;">
              ${job.resultProject ? `<button type="button" class="btn btn-primary btn-sm" data-open-job="${job.jobId}" style="flex:1;">Buka Preview</button>` : ''}
              ${job.status !== 'running' ? `<button type="button" class="btn btn-ghost btn-sm" data-rm-job="${job.jobId}">Hapus</button>` : ''}
            </div>
          </div>
        `;
      }).join('');

      listEl.querySelectorAll('button[data-open-job]').forEach((b) => {
        b.addEventListener('click', async () => {
          const job = window.CineCodeTaskQueue.getJob(b.dataset.openJob);
          if (job?.resultProject) {
            versionHistory = [job.resultProject];
            await loadProjectIntoStage(job.resultProject, false);
          }
        });
      });

      listEl.querySelectorAll('button[data-rm-job]').forEach((b) => {
        b.addEventListener('click', () => window.CineCodeTaskQueue.removeTask(b.dataset.rmJob));
      });
    };

    window.CineCodeTaskQueue.subscribe(renderQueue);

    document.getElementById('btnAddToQueue')?.addEventListener('click', () => {
      const title = document.getElementById('inputTitle').value.trim();
      const theme = document.getElementById('inputTheme').value.trim();
      const stylePrompt = document.getElementById('inputStyle').value.trim();
      if (!title || !theme || !stylePrompt) {
        showToast('Isi Judul, Deskripsi Tema, dan Gaya Animasi dulu sebelum menambah ke antrean.', 'error');
        return;
      }
      window.CineCodeTaskQueue.addTask({
        title,
        theme,
        stylePrompt,
        ratio: selectedRatio,
        durationSec: selectedDuration
      });
      showToast(`"${title}" masuk ke Antrean Multi-Proyek (Total: ${window.CineCodeTaskQueue.getAll().length})`);
    });

    document.getElementById('btnRunQueue')?.addEventListener('click', () => {
      window.CineCodeTaskQueue.runAll(async (job, project) => {
        showToast(`Antrean selesai: "${project.title}"!`);
        if (!currentProject) {
          versionHistory = [project];
          await loadProjectIntoStage(project, false);
        }
      });
    });

    document.getElementById('btnClearQueue')?.addEventListener('click', () => {
      window.CineCodeTaskQueue.clearCompleted();
    });
  }

  async function maybeLoadRequestedProject() {
    const activeId = localStorage.getItem(STORAGE_KEYS.ACTIVE_PROJECT_ID);
    if (!activeId) return;
    localStorage.removeItem(STORAGE_KEYS.ACTIVE_PROJECT_ID);
    const list = await window.CineCodeAPI.listProjects();
    const found = list.find((p) => p.id === activeId);
    if (found) {
      document.getElementById('inputTitle').value = found.title;
      document.getElementById('inputTheme').value = found.theme;
      document.getElementById('inputStyle').value = found.stylePrompt;
      selectedRatio = found.ratio;
      selectedDuration = found.durationSec;
      selectedStyleKey = found.blueprint?.styleKey || 'roblox';
      renderStylePresets();
      renderDurationChips();
      versionHistory = [found];
      await loadProjectIntoStage(found, false);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    window.CineCodeAuth.initGate((user) => {
      const statusText = document.getElementById('engineStatusText');
      if (statusText) {
        statusText.textContent = `Gemini Aktif (${user.geminiModel || 'gemini-3.5-flash-lite'})`;
      }
      renderStylePresets();
      renderDurationChips();
      bindRatioSelector();
      renderSampleIdeas();
      initPlayer();
      bindFormsAndActions();
      maybeLoadRequestedProject();
    });
  });
})();
