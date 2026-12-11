/**
 * CineCode Studio — Interactive 60 FPS Multi-Layer Code-Driven Motion Engine
 * BUKAN slideshow: menggerakkan 5 lapisan terpisah dengan fisika spring & audio reaktif:
 *  Layer 1: Background 2.5D parallax + volumetric light beams
 *  Layer 2: Midground motion graphics (sonar rings, self-drawing curved arrows, particles)
 *  Layer 3: Karakter Utama Transparan (breathing squash-stretch, action rig, audio lip-sync bounce, interactive click jump)
 *  Layer 4: Bahan Motion Grafik / Prop Transparan (elastic pop-in, orbital float, callout badge)
 *  Layer 5: Kinetic Staggered Headline + Word-by-Word Karaoke Subtitle
 */
window.CineCodeMotionEngine = class CineCodeMotionEngine {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks;

    this.project = null;
    this.sceneImages = new Map();
    this.propImages = new Map();
    this.characterImage = null;

    this.isPlaying = false;
    this.currentTime = 0;
    this.playbackRate = 1;
    this.lastFrameTs = null;
    this.rafId = null;
    this.lastSceneIndex = -1;

    this.audioStudio = new window.CineCodeAudioStudio();

    // Toggle lapisan interaktif
    this.layers = {
      bg: true,
      character: true,
      props: true,
      subtitle: true
    };

    // Interaktivitas pointer & klik langsung di kanvas
    this.pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.clickBursts = [];
    this.characterJumpBoost = 0;
    this.bindCanvasInteractivity();
  }

  bindCanvasInteractivity() {
    if (!this.canvas) return;
    this.canvas.style.cursor = 'pointer';
    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.targetX = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
      this.pointer.targetY = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
    });
    this.canvas.addEventListener('pointerleave', () => {
      this.pointer.targetX = 0;
      this.pointer.targetY = 0;
    });
    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const cx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * this.canvas.width;
      const cy = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * this.canvas.height;
      this.clickBursts.push({ x: cx, y: cy, age: 0 });
      this.characterJumpBoost = 1.0;
      this.audioStudio.playSfx('sparkle-ting');
      if (!this.isPlaying && this.project) this.renderAt(this.currentTime);
    });
  }

  loadImage(url) {
    return new Promise((resolve) => {
      if (!url) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  async preloadAssets(project) {
    this.sceneImages.clear();
    this.propImages.clear();
    this.characterImage = null;

    const bp = project?.blueprint || {};
    if (bp.characterAsset?.imageUrl) {
      this.characterImage = await this.loadImage(bp.characterAsset.imageUrl);
    }

    const scenes = bp.scenes || [];
    await Promise.all(scenes.map(async (sc) => {
      const [bgImg, propImg] = await Promise.all([
        this.loadImage(sc.imageUrl),
        this.loadImage(sc.propImageUrl)
      ]);
      if (bgImg) this.sceneImages.set(sc.id, bgImg);
      if (propImg) this.propImages.set(sc.id, propImg);
    }));
  }

  async loadProject(project) {
    this.pause();
    this.project = project;
    const bp = project.blueprint;
    this.canvas.width = bp.width;
    this.canvas.height = bp.height;
    this.currentTime = 0;
    this.lastSceneIndex = -1;
    await Promise.all([
      this.preloadAssets(project),
      this.audioStudio.loadProjectAudio(project)
    ]);
    this.renderAt(0);
    this.notifyTime();
  }

  // Kurva easing organik (tidak kaku)
  easeOutCubic(x) {
    const c = Math.max(0, Math.min(1, x));
    return 1 - Math.pow(1 - c, 3);
  }

  easeOutBack(x) {
    const c = Math.max(0, Math.min(1, x));
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
  }

  easeOutElastic(x) {
    const c = Math.max(0, Math.min(1, x));
    if (c === 0 || c === 1) return c;
    return Math.pow(2, -10 * c) * Math.sin((c * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  }

  easeInOutSine(x) {
    const c = Math.max(0, Math.min(1, x));
    return -(Math.cos(Math.PI * c) - 1) / 2;
  }

  getActiveScene(timeSec) {
    const scenes = this.project?.blueprint?.scenes || [];
    for (let i = 0; i < scenes.length; i++) {
      const s = scenes[i];
      if (timeSec >= s.startSec && timeSec < s.startSec + s.durationSec) {
        return { scene: s, prevScene: i > 0 ? scenes[i - 1] : null, index: i, localTime: timeSec - s.startSec };
      }
    }
    const last = scenes[scenes.length - 1];
    return {
      scene: last,
      prevScene: scenes.length > 1 ? scenes[scenes.length - 2] : null,
      index: Math.max(0, scenes.length - 1),
      localTime: last ? last.durationSec : 0
    };
  }

  wrapText(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  drawCoverBackground(ctx, img, w, h, motion, progress, px, py) {
    const p = this.easeInOutSine(progress);
    const imgRatio = img.width / Math.max(img.height, 1);
    const canvasRatio = w / h;
    let drawW = w;
    let drawH = h;
    if (imgRatio > canvasRatio) {
      drawH = h;
      drawW = h * imgRatio;
    } else {
      drawW = w;
      drawH = w / imgRatio;
    }

    let scale = 1.08;
    let ox = px * -14;
    let oy = py * -10;
    if (motion === 'zoom-out') scale = 1.16 - 0.08 * p;
    else if (motion === 'pan-right') { scale = 1.14; ox += (p - 0.5) * w * 0.09; }
    else if (motion === 'pan-left') { scale = 1.14; ox += (0.5 - p) * w * 0.09; }
    else scale = 1.06 + 0.09 * p;

    ctx.save();
    ctx.translate(w / 2 + ox, h / 2 + oy);
    ctx.scale(scale, scale);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  // Panah vektor melengkung yang menggambar dirinya sendiri dari Karakter ke Bahan Motion Grafik
  drawAnimatedCurvedArrow(ctx, x1, y1, cx, cy, x2, y2, progress, color) {
    const p = this.easeOutCubic(progress);
    if (p <= 0.02) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    const steps = 28;
    const maxStep = Math.floor(steps * p);
    for (let i = 0; i <= maxStep; i++) {
      const u = i / steps;
      const inv = 1 - u;
      const x = inv * inv * x1 + 2 * inv * u * cx + u * u * x2;
      const y = inv * inv * y1 + 2 * inv * u * cy + u * u * y2;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Kepala panah di ujung kurva
    if (p > 0.75) {
      const u = maxStep / steps;
      const inv = 1 - u;
      const ex = inv * inv * x1 + 2 * inv * u * cx + u * u * x2;
      const ey = inv * inv * y1 + 2 * inv * u * cy + u * u * y2;
      const dx = 2 * inv * (cx - x1) + 2 * u * (x2 - cx);
      const dy = 2 * inv * (cy - y1) + 2 * u * (y2 - cy);
      const ang = Math.atan2(dy, dx);
      ctx.fillStyle = color;
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-9, -7);
      ctx.lineTo(-9, 7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawAnimatedCharacter(ctx, w, h, t, localTime, scene, accent, secondary, voiceEnergy, px, py) {
    const isShort = w < 600;
    const enterP = this.easeOutBack(Math.min(1, localTime / 0.75));
    const baseX = isShort ? w * 0.30 : w * 0.28;
    const baseY = isShort ? h * 0.62 : h * 0.63;
    const spriteSize = isShort ? w * 0.44 : h * 0.48;

    // Gerakan koreografi sesuai characterAction (tidak kaku!)
    const action = scene.characterAction || 'explain';
    let bobY = Math.sin(t * 3.4) * 7;
    let swayRad = Math.sin(t * 2.1) * 0.045;
    let squashX = 1 + Math.sin(t * 3.4) * 0.025;
    let squashY = 1 - Math.sin(t * 3.4) * 0.025;

    if (action === 'bounce' || action === 'celebrate') {
      const hop = Math.abs(Math.sin(t * 5.2));
      bobY = -hop * 22;
      squashX = 1 + (0.5 - hop) * 0.08;
      squashY = 1 - (0.5 - hop) * 0.08;
    } else if (action === 'wave') {
      swayRad = Math.sin(t * 5.0) * 0.09;
    } else if (action === 'point') {
      swayRad = 0.07 + Math.sin(t * 3.2) * 0.03;
    } else if (action === 'think') {
      swayRad = -0.06 + Math.sin(t * 1.8) * 0.025;
    }

    // Reaksi klik interaktif + energi suara TTS (lip-sync / talk bounce)
    const jumpY = -this.characterJumpBoost * 36;
    const talkLift = -voiceEnergy * 11;
    const talkScale = 1 + voiceEnergy * 0.055;

    const drawX = baseX + px * 16 + (1 - enterP) * -90;
    const drawY = baseY + py * 10 + bobY + jumpY + talkLift;

    ctx.save();

    // Bayangan lantai dinamis (mengecil saat karakter melompat)
    const heightFactor = Math.max(0.55, 1 - Math.abs(bobY + jumpY) / 90);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.46)';
    ctx.beginPath();
    ctx.ellipse(drawX, baseY + spriteSize * 0.46, spriteSize * 0.34 * heightFactor, 13 * heightFactor, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cincin aura reaktif suara narasi di belakang karakter
    if (voiceEnergy > 0.08) {
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.25 + voiceEnergy * 0.45;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(drawX, drawY, spriteSize * (0.44 + voiceEnergy * 0.09), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.translate(drawX, drawY);
    ctx.rotate(swayRad);
    ctx.scale(enterP * squashX * talkScale, enterP * squashY * talkScale);

    if (this.characterImage) {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 12;
      ctx.drawImage(this.characterImage, -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize);
    } else {
      // Fallback karakter vektor ekspresif jika gambar belum termuat
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.arc(0, 0, spriteSize * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-16, -10, 9, 0, Math.PI * 2);
      ctx.arc(16, -10, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.ellipse(0, 14, 14, 4 + voiceEnergy * 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return { x: drawX, y: drawY };
  }

  drawAnimatedPropAndCallout(ctx, w, h, t, localTime, scene, accent, secondary, px, py) {
    const isShort = w < 600;
    const popP = this.easeOutElastic(Math.min(1, Math.max(0, (localTime - 0.25) / 0.95)));
    const propX = (isShort ? w * 0.72 : w * 0.72) + px * 24;
    const propY = (isShort ? h * 0.44 : h * 0.48) + py * 14 + Math.sin(t * 2.8 + 1.2) * 11;
    const propSize = isShort ? w * 0.36 : h * 0.38;

    ctx.save();
    // Glow backdrop behind prop
    const glow = ctx.createRadialGradient(propX, propY, 10, propX, propY, propSize * 0.65);
    glow.addColorStop(0, `${accent}55`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(propX, propY, propSize * 0.65 * Math.min(1, popP), 0, Math.PI * 2);
    ctx.fill();

    // Rotating dashed tech ring around prop
    ctx.save();
    ctx.translate(propX, propY);
    ctx.rotate(t * 0.7);
    ctx.strokeStyle = secondary;
    ctx.globalAlpha = 0.45 * Math.min(1, popP);
    ctx.lineWidth = 2.5;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, propSize * 0.54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Draw transparent prop asset
    const propImg = this.propImages.get(scene.id);
    ctx.save();
    ctx.translate(propX, propY);
    ctx.rotate(Math.sin(t * 2.4) * 0.08);
    ctx.scale(Math.max(0.01, popP), Math.max(0.01, popP));
    if (propImg) {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 18;
      ctx.drawImage(propImg, -propSize / 2, -propSize / 2, propSize, propSize);
    }
    ctx.restore();

    // Animated Callout Pill below prop
    const calloutText = String(scene.calloutText || scene.label || '').toUpperCase();
    if (calloutText && popP > 0.2) {
      ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
      const tw = Math.min(w * 0.44, ctx.measureText(calloutText).width + 28);
      const bx = propX - tw / 2;
      const by = propY + propSize * 0.46;
      ctx.globalAlpha = Math.min(1, popP);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 30, 999);
      ctx.fill();
      ctx.fillStyle = '#090D16';
      ctx.textAlign = 'center';
      ctx.fillText(calloutText.slice(0, 26), propX, by + 20);
      ctx.textAlign = 'left';
    }

    ctx.restore();
    return { x: propX, y: propY };
  }

  renderParticlesAndBursts(ctx, w, h, t, mode, accent, secondary) {
    ctx.save();
    const count = mode === 'rain' ? 48 : 24;
    for (let i = 0; i < count; i++) {
      const seed = i * 137.5;
      const px = ((seed * 17 + Math.cos(t * 0.8 + i) * 35) % w + w) % w;
      const py = ((seed * 23 + Math.sin(t * 0.7 + i) * 35) % h + h) % h;
      ctx.fillStyle = i % 2 === 0 ? accent : secondary;
      ctx.globalAlpha = 0.22 + 0.18 * Math.sin(t * 2.5 + i);
      ctx.beginPath();
      ctx.arc(px, py, 2.5 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }

    // Interactive click sparkle bursts
    for (let i = this.clickBursts.length - 1; i >= 0; i--) {
      const b = this.clickBursts[i];
      b.age += 0.03;
      if (b.age >= 1) {
        this.clickBursts.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = 1 - b.age;
      for (let k = 0; k < 10; k++) {
        const ang = (k / 10) * Math.PI * 2 + b.age * 1.4;
        const r = b.age * 78;
        ctx.fillStyle = k % 2 === 0 ? accent : '#FFFFFF';
        ctx.beginPath();
        ctx.arc(b.x + Math.cos(ang) * r, b.y + Math.sin(ang) * r, 4.5 * (1 - b.age), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Subtitle Karaoke Word-by-Word sinkron dengan progres scene
  drawKaraokeSubtitle(ctx, w, h, scene, sceneProgress, accent, pad) {
    const isShort = w < 600;
    const subCardH = isShort ? 156 : 114;
    const subY = h - subCardH - pad - 10;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 11, 22, 0.86)';
    ctx.beginPath();
    ctx.roundRect(pad, subY, w - pad * 2, subCardH, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = '700 11px monospace';
    ctx.fillText(`SUBTITLE • ${scene.label.toUpperCase()} • SFX: ${(scene.sfxCue || 'pop').toUpperCase()}`, pad + 18, subY + 24);

    const words = String(scene.narration || '').split(/\s+/).filter(Boolean);
    const activeWordIdx = Math.min(words.length - 1, Math.floor(sceneProgress * words.length * 1.08));
    const fontSize = isShort ? 17 : 18;
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;

    let x = pad + 18;
    let y = subY + 52;
    const maxRight = w - pad - 18;

    words.forEach((word, idx) => {
      const wordW = ctx.measureText(word + ' ').width;
      if (x + wordW > maxRight) {
        x = pad + 18;
        y += fontSize + 9;
      }
      if (y > subY + subCardH - 12) return;

      if (idx === activeWordIdx) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.roundRect(x - 4, y - fontSize + 2, wordW + 2, fontSize + 6, 6);
        ctx.fill();
        ctx.fillStyle = '#090D16';
      } else if (idx < activeWordIdx) {
        ctx.fillStyle = '#FFFFFF';
      } else {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.62)';
      }
      ctx.fillText(word, x, y);
      x += wordW;
    });
    ctx.restore();
  }

  renderAt(timeSec) {
    if (!this.project) return;
    const bp = this.project.blueprint;
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;
    const t = timeSec * (bp.motionConfig?.speedMultiplier || 1);

    // Smooth pointer parallax interpolation & decay click jump
    this.pointer.x += (this.pointer.targetX - this.pointer.x) * 0.12;
    this.pointer.y += (this.pointer.targetY - this.pointer.y) * 0.12;
    this.characterJumpBoost = Math.max(0, this.characterJumpBoost - 0.045);

    const { scene, prevScene, index, localTime } = this.getActiveScene(timeSec);
    if (!scene) return;

    // Trigger Narasi TTS + SFX otomatis saat pindah scene ketika sedang Play
    if (this.isPlaying && index !== this.lastSceneIndex) {
      this.lastSceneIndex = index;
      this.audioStudio.playSfx(scene.sfxCue || 'whoosh');
      this.audioStudio.playSceneNarration(scene, index);
    }

    const sceneProgress = Math.min(1, localTime / Math.max(scene.durationSec, 0.1));
    const transProgress = Math.min(1, localTime / 0.55);
    const accent = bp.palette.accent || '#F59E0B';
    const secondary = bp.palette.secondary || '#38BDF8';
    const voiceEnergy = this.isPlaying ? this.audioStudio.getNarrationEnergy(t) : 0;

    ctx.clearRect(0, 0, w, h);

    // Base Gradient
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, bp.palette.bg1 || '#0F172A');
    bgGrad.addColorStop(1, bp.palette.bg2 || '#020617');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // LAYER 1: BACKGROUND + TRANSITION
    if (this.layers.bg) {
      const prevImg = prevScene ? this.sceneImages.get(prevScene.id) : null;
      const curImg = this.sceneImages.get(scene.id);
      if (prevImg && transProgress < 1) {
        this.drawCoverBackground(ctx, prevImg, w, h, prevScene.motion, 1, this.pointer.x, this.pointer.y);
      }
      if (curImg) {
        ctx.save();
        if (scene.transition === 'wipe-left' && transProgress < 1) {
          const wipeX = w * (1 - this.easeOutCubic(transProgress));
          ctx.beginPath();
          ctx.rect(wipeX, 0, w - wipeX, h);
          ctx.clip();
        } else if (transProgress < 1) {
          ctx.globalAlpha = this.easeOutCubic(transProgress);
        }
        this.drawCoverBackground(ctx, curImg, w, h, scene.motion, sceneProgress, this.pointer.x, this.pointer.y);
        ctx.restore();
      }
    }

    // Soft atmospheric vignette
    const vig = ctx.createLinearGradient(0, 0, 0, h);
    vig.addColorStop(0, 'rgba(4, 7, 16, 0.62)');
    vig.addColorStop(0.28, 'rgba(4, 7, 16, 0.14)');
    vig.addColorStop(0.68, 'rgba(4, 7, 16, 0.22)');
    vig.addColorStop(1, 'rgba(4, 7, 16, 0.88)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // LAYER 2: PARTICLES & INTERACTIVE BURSTS
    this.renderParticlesAndBursts(ctx, w, h, t, bp.motionConfig?.particleMode || 'ambient', accent, secondary);

    // LAYER 3 & 4: CHARACTER + MOTION PROP + SELF-DRAWING CONNECTOR ARROW
    let charPos = null;
    let propPos = null;
    if (this.layers.character) {
      charPos = this.drawAnimatedCharacter(ctx, w, h, t, localTime, scene, accent, secondary, voiceEnergy, this.pointer.x, this.pointer.y);
    }
    if (this.layers.props) {
      propPos = this.drawAnimatedPropAndCallout(ctx, w, h, t, localTime, scene, accent, secondary, this.pointer.x, this.pointer.y);
    }
    if (charPos && propPos) {
      this.drawAnimatedCurvedArrow(
        ctx,
        charPos.x + 48,
        charPos.y - 36,
        (charPos.x + propPos.x) / 2,
        Math.min(charPos.y, propPos.y) - 65,
        propPos.x - 58,
        propPos.y,
        Math.max(0, (localTime - 0.35) / 0.85),
        accent
      );
    }

    // LAYER 5: TOP BADGE + STAGGERED KINETIC HEADLINE
    const pad = w < 600 ? 20 : 32;
    ctx.save();
    const badgeText = `SCENE ${scene.index}/${bp.scenes.length} • INTERAKTIF 60 FPS • KLIK KANVAS`;
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    const bWidth = Math.min(w - pad * 2, ctx.measureText(badgeText).width + 26);
    ctx.fillStyle = 'rgba(7, 11, 22, 0.78)';
    ctx.beginPath();
    ctx.roundRect(pad, pad, bWidth, 28, 999);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(badgeText, pad + 13, pad + 18);

    const titleSize = w < 600 ? 28 : 34;
    ctx.font = `800 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
    const headlineLines = this.wrapText(ctx, scene.headline, w - pad * 2);
    const headBaseY = w < 600 ? h * 0.13 : h * 0.17;
    headlineLines.slice(0, 2).forEach((line, i) => {
      const lineP = this.easeOutBack(Math.min(1, Math.max(0, (localTime - i * 0.12) / 0.55)));
      const yPos = headBaseY + i * (titleSize + 8) + (1 - lineP) * 24;
      ctx.globalAlpha = Math.min(1, lineP);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillText(line, pad + 2, yPos + 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(line, pad, yPos);
    });
    ctx.restore();

    // LAYER 5B: KARAOKE SUBTITLE
    if (this.layers.subtitle) {
      this.drawKaraokeSubtitle(ctx, w, h, scene, sceneProgress, accent, pad);
    }

    // Global Progress Bar
    const totalProgress = Math.min(1, timeSec / Math.max(bp.durationSec, 1));
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, h - 6, w, 6);
    ctx.fillStyle = accent;
    ctx.fillRect(0, h - 6, w * totalProgress, 6);
  }

  setLayerVisible(layerName, visible) {
    this.layers[layerName] = Boolean(visible);
    if (!this.isPlaying && this.project) this.renderAt(this.currentTime);
  }

  toggleMute() {
    const nextMuted = this.audioStudio.enabled.master;
    this.audioStudio.setChannelEnabled('master', !nextMuted);
    if (!nextMuted && this.isPlaying) {
      this.audioStudio.startBgm();
    } else if (nextMuted) {
      this.audioStudio.stopBgm();
      this.audioStudio.stopNarration();
    }
    return nextMuted;
  }

  setPlaybackRate(rate) {
    this.playbackRate = Number(rate) || 1;
  }

  seek(sec) {
    if (!this.project) return;
    const maxDur = this.project.blueprint.durationSec;
    this.currentTime = Math.max(0, Math.min(maxDur, sec));
    this.lastSceneIndex = -1;
    this.audioStudio.stopNarration();
    this.renderAt(this.currentTime);
    this.notifyTime();
  }

  play() {
    if (!this.project || this.isPlaying) return;
    if (this.currentTime >= this.project.blueprint.durationSec) this.currentTime = 0;
    this.isPlaying = true;
    this.lastSceneIndex = -1;
    this.lastFrameTs = performance.now();
    this.audioStudio.startPlayback();
    if (this.callbacks.onStateChange) this.callbacks.onStateChange(true);
    this.loop();
  }

  pause() {
    this.isPlaying = false;
    this.audioStudio.stopAll();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.callbacks.onStateChange) this.callbacks.onStateChange(false);
  }

  loop() {
    if (!this.isPlaying || !this.project) return;
    this.rafId = requestAnimationFrame((now) => {
      const dt = Math.min(0.1, (now - this.lastFrameTs) / 1000) * this.playbackRate;
      this.lastFrameTs = now;
      this.currentTime += dt;

      const maxDur = this.project.blueprint.durationSec;
      if (this.currentTime >= maxDur) {
        this.currentTime = maxDur;
        this.renderAt(this.currentTime);
        this.notifyTime();
        this.pause();
        return;
      }

      this.renderAt(this.currentTime);
      this.notifyTime();
      this.loop();
    });
  }

  notifyTime() {
    if (!this.project) return;
    const { index } = this.getActiveScene(this.currentTime);
    if (this.callbacks.onTimeUpdate) {
      this.callbacks.onTimeUpdate(this.currentTime, this.project.blueprint.durationSec, index);
    }
  }

  static generateAnimationSourceCode(project) {
    const bp = project.blueprint;
    const lightweightBp = {
      ...bp,
      lyriaAudioUrl: bp.lyriaAudioUrl ? '[EMBEDDED_LYRIA_MP3]' : '',
      characterAsset: bp.characterAsset ? { ...bp.characterAsset, imageUrl: '[TRANSPARENT_RGBA_SPRITE]' } : null,
      scenes: bp.scenes.map(({ imageUrl, propImageUrl, ttsAudioUrl, ...rest }) => ({
        ...rest,
        hasBackground: Boolean(imageUrl),
        hasTransparentProp: Boolean(propImageUrl),
        hasTtsAudio: Boolean(ttsAudioUrl)
      })),
      nanoBananaAssets: bp.nanoBananaAssets.map(({ imageUrl, ...rest }) => rest)
    };
    return `/**
 * CineCode Studio — Interactive Multi-Layer Code Motion Graphics
 * Judul   : ${project.title}
 * Versi   : v${project.version || 1}
 * Engine  : ${bp.engine}
 * TTS     : ${bp.ttsEngine || 'Gemini TTS / Web Speech id-ID'}
 * Musik   : ${bp.musicEngine || 'Lyria / Musical Sequencer'}
 * Rasio   : ${bp.ratio} (${bp.width}x${bp.height} @ ${bp.fps} FPS)
 */

export const BLUEPRINT = ${JSON.stringify(lightweightBp, null, 2)};

export function springBack(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 + 2.70158 * Math.pow(c - 1, 3) + 1.70158 * Math.pow(c - 1, 2);
}

export function springElastic(t) {
  const c = Math.max(0, Math.min(1, t));
  if (c === 0 || c === 1) return c;
  return Math.pow(2, -10 * c) * Math.sin((c * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
}
`;
  }
};
