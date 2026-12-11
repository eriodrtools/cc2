/**
 * CineCode Studio — Nano Banana 3 Procedural Visual Style Renderers
 * Menggambar gaya animasi spesifik secara nyata lewat Canvas 2D code:
 * 1. Roblox (Blocky 3D-isometric + stud bricks)
 * 2. Kartun Flat (Vector 2D squash & stretch)
 * 3. Wayang Kulit (Gunungan, siluet wayang, cahaya blencong)
 * 4. Art Cut Paper (Layered papercraft dengan drop-shadow kedalaman)
 * 5. Custom / Bebas (Geometris kinetik futuristik)
 */
window.NanoBananaRenderers = (() => {
  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.closePath();
  }

  function renderParticles(ctx, w, h, t, mode, accent, secondary) {
    const count = mode === 'rain' ? 48 : 28;
    ctx.save();
    for (let i = 0; i < count; i++) {
      const seed = i * 137.5;
      if (mode === 'rain') {
        const px = ((seed * 19) % w);
        const py = ((t * 420 + seed * 11) % (h + 60)) - 30;
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 6, py + 22);
        ctx.stroke();
      } else if (mode === 'sparks') {
        const px = ((seed * 13 + Math.sin(t * 2 + i) * 40) % w + w) % w;
        const py = h - ((t * 140 + seed * 9) % (h + 40));
        ctx.fillStyle = i % 2 === 0 ? '#FBBF24' : '#F97316';
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.arc(px, py, 2.5 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      } else {
        const px = ((seed * 17 + Math.cos(t * 0.7 + i) * 35) % w + w) % w;
        const py = ((seed * 23 + Math.sin(t * 0.6 + i) * 35) % h + h) % h;
        ctx.fillStyle = i % 2 === 0 ? accent : secondary;
        ctx.globalAlpha = 0.25 + 0.2 * Math.sin(t * 2 + i);
        ctx.beginPath();
        ctx.arc(px, py, 3 + (i % 4) * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 1. GAYA ROBLOX
  function drawRoblox(ctx, w, h, t, sceneIdx, palette) {
    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, palette.bg1);
    sky.addColorStop(1, palette.bg2);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Blocky clouds
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 4; i++) {
      const cx = ((t * (28 + i * 7) + i * 240) % (w + 180)) - 90;
      const cy = h * 0.14 + (i % 2) * 38;
      ctx.fillRect(cx, cy, 88, 26);
      ctx.fillRect(cx + 18, cy - 16, 52, 18);
    }

    // Stud baseplate ground
    const groundY = h * 0.66;
    ctx.fillStyle = palette.secondary;
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let gx = -((t * 45) % 44); gx < w; gx += 44) {
      for (let gy = groundY + 12; gy < h; gy += 32) {
        ctx.fillRect(gx, gy, 24, 9);
      }
    }

    // Floating isometric blocks
    for (let b = 0; b < 5; b++) {
      const bx = w * (0.14 + b * 0.18);
      const by = h * 0.34 + Math.sin(t * 2.2 + b + sceneIdx) * 18;
      ctx.fillStyle = b % 2 === 0 ? palette.accent : '#38BDF8';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3;
      ctx.fillRect(bx - 18, by - 18, 36, 36);
      ctx.strokeRect(bx - 18, by - 18, 36, 36);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(bx - 12, by - 23, 24, 6);
    }

    // Animated Blocky Character
    const charX = w * 0.5 + Math.sin(t * 1.4 + sceneIdx) * (w * 0.16);
    const bounce = Math.abs(Math.sin(t * 4.5)) * 14;
    const charY = groundY - 88 - bounce;
    const armSwing = Math.sin(t * 6) * 0.35;

    ctx.save();
    ctx.translate(charX, charY);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3.5;

    // Legs
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(-22, 52, 20, 34);
    ctx.strokeRect(-22, 52, 20, 34);
    ctx.fillRect(2, 52, 20, 34);
    ctx.strokeRect(2, 52, 20, 34);

    // Torso
    ctx.fillStyle = '#3B82F6';
    drawRoundedRect(ctx, -26, 8, 52, 46, 5);
    ctx.fill();
    ctx.stroke();

    // Arms
    ctx.save();
    ctx.translate(-32, 16);
    ctx.rotate(armSwing);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(-10, 0, 16, 40);
    ctx.strokeRect(-10, 0, 16, 40);
    ctx.restore();

    ctx.save();
    ctx.translate(32, 16);
    ctx.rotate(-armSwing);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(-6, 0, 16, 40);
    ctx.strokeRect(-6, 0, 16, 40);
    ctx.restore();

    // Head
    ctx.fillStyle = palette.accent;
    drawRoundedRect(ctx, -20, -32, 40, 38, 8);
    ctx.fill();
    ctx.stroke();

    // Face
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-7, -14, 3.2, 0, Math.PI * 2);
    ctx.arc(7, -14, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -8, 8, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    ctx.restore();
  }

  // 2. GAYA KARTUN FLAT
  function drawFlatCartoon(ctx, w, h, t, sceneIdx, palette) {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, palette.bg1);
    bg.addColorStop(1, palette.bg2);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Rotating Sun
    ctx.save();
    ctx.translate(w * 0.82, h * 0.18);
    ctx.rotate(t * 0.4);
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();
    for (let r = 0; r < 10; r++) {
      ctx.rotate((Math.PI * 2) / 10);
      ctx.fillRect(46, -4, 14, 8);
    }
    ctx.restore();

    // Rolling flat hills
    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.68);
    ctx.quadraticCurveTo(w * 0.25, h * 0.56 + Math.sin(t) * 10, w * 0.55, h * 0.68);
    ctx.quadraticCurveTo(w * 0.8, h * 0.76, w, h * 0.64);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();

    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.74);
    ctx.quadraticCurveTo(w * 0.4, h * 0.66, w, h * 0.76);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();

    // Expressive Cartoon Mascot with squash & stretch
    const mx = w * 0.5 + Math.cos(t * 1.1 + sceneIdx) * (w * 0.14);
    const jump = Math.abs(Math.sin(t * 3.5));
    const my = h * 0.64 - jump * 42;
    const scaleX = 1 + (1 - jump) * 0.12;
    const scaleY = 1 - (1 - jump) * 0.1;

    ctx.save();
    ctx.translate(mx, my);
    ctx.scale(scaleX, scaleY);

    // Shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 56 + jump * 35, 34, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body pill
    ctx.fillStyle = palette.accent;
    drawRoundedRect(ctx, -32, -8, 64, 58, 28);
    ctx.fill();

    // Head circle
    ctx.fillStyle = palette.secondary;
    ctx.beginPath();
    ctx.arc(0, -34, 34, 0, Math.PI * 2);
    ctx.fill();

    // Eyes & smile
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-11, -38, 7, 0, Math.PI * 2);
    ctx.arc(11, -38, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-10, -38, 3.5, 0, Math.PI * 2);
    ctx.arc(12, -38, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -28, 12, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    ctx.restore();
  }

  // 3. GAYA WAYANG KULIT
  function drawWayangKulit(ctx, w, h, t, sceneIdx, palette) {
    // Blencong oil lamp glow on kelir screen
    const glowX = w * 0.5 + Math.sin(t * 0.8) * 18;
    const glowY = h * 0.42 + Math.cos(t * 0.9) * 10;
    const rad = ctx.createRadialGradient(glowX, glowY, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    rad.addColorStop(0, '#FEF08A');
    rad.addColorStop(0.35, palette.secondary);
    rad.addColorStop(0.75, palette.bg1);
    rad.addColorStop(1, palette.bg2);
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    // Subtle batik ornament rings
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.lineWidth = 1.5;
    for (let r = 1; r <= 4; r++) {
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.44, 65 * r + Math.sin(t + r) * 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Animated Gunungan (Kayon) Silhouette
    const sway = Math.sin(t * 1.4 + sceneIdx) * 0.08;
    ctx.save();
    ctx.translate(w * 0.5, h * 0.68);
    ctx.rotate(sway);

    // Outer gunungan silhouette
    ctx.fillStyle = '#1A0D05';
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.42);
    ctx.bezierCurveTo(-w * 0.19, -h * 0.24, -w * 0.22, -h * 0.08, -w * 0.14, 0);
    ctx.lineTo(w * 0.14, 0);
    ctx.bezierCurveTo(w * 0.22, -h * 0.08, w * 0.19, -h * 0.24, 0, -h * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner golden filigree
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.34);
    ctx.lineTo(-w * 0.08, -h * 0.16);
    ctx.lineTo(0, -h * 0.04);
    ctx.lineTo(w * 0.08, -h * 0.16);
    ctx.closePath();
    ctx.stroke();

    // Handle (gapit)
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 68);
    ctx.stroke();
    ctx.restore();

    // Kelir stage bar
    ctx.fillStyle = '#140802';
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.lineTo(w, h * 0.72);
    ctx.stroke();
  }

  // 4. GAYA ART CUT PAPER
  function drawCutPaper(ctx, w, h, t, sceneIdx, palette) {
    ctx.fillStyle = palette.bg1;
    ctx.fillRect(0, 0, w, h);

    // Layered paper sun with drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(w * 0.76, h * 0.22 + Math.sin(t * 1.2) * 8, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4 Parallax Paper Cut Mountain/Wave Layers
    const layers = [
      { y: 0.46, color: '#38BDF8', amp: 34, speed: 0.5 },
      { y: 0.56, color: '#0284C7', amp: 28, speed: 0.9 },
      { y: 0.66, color: '#0369A1', amp: 24, speed: 1.3 },
      { y: 0.75, color: palette.bg2, amp: 18, speed: 1.7 }
    ];

    layers.forEach((layer, idx) => {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
      ctx.shadowBlur = 20;
      ctx.shadowOffsetY = -6;
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      const baseY = h * layer.y;
      for (let x = 0; x <= w; x += 24) {
        const wave = Math.sin(x * 0.012 + t * layer.speed + idx * 1.4 + sceneIdx) * layer.amp;
        ctx.lineTo(x, baseY + wave);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Floating origami diamond centerpiece
    ctx.save();
    ctx.translate(w * 0.5, h * 0.36 + Math.sin(t * 2) * 14);
    ctx.rotate(Math.sin(t * 1.1) * 0.16);
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(44, 0);
    ctx.lineTo(0, 48);
    ctx.lineTo(-44, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(44, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 5. GAYA CUSTOM / KINETIK FUTURISTIK
  function drawCustomKinetic(ctx, w, h, t, sceneIdx, palette) {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, palette.bg1);
    grad.addColorStop(1, palette.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Perspective grid
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    const step = 46;
    const offset = (t * 36) % step;
    for (let x = 0; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = offset; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();

    // Orbiting geometric rings
    ctx.save();
    ctx.translate(w * 0.5, h * 0.42);
    for (let r = 0; r < 3; r++) {
      ctx.save();
      ctx.rotate(t * (0.5 + r * 0.35) * (r % 2 === 0 ? 1 : -1) + sceneIdx);
      ctx.strokeStyle = r === 0 ? palette.accent : palette.secondary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 56 + r * 32, 0, Math.PI * 1.45);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function renderStyleScene(ctx, w, h, t, sceneIdx, blueprint) {
    const { styleKey, palette, motionConfig } = blueprint;
    switch (styleKey) {
      case 'roblox':
        drawRoblox(ctx, w, h, t, sceneIdx, palette);
        break;
      case 'flat-cartoon':
        drawFlatCartoon(ctx, w, h, t, sceneIdx, palette);
        break;
      case 'wayang-kulit':
        drawWayangKulit(ctx, w, h, t, sceneIdx, palette);
        break;
      case 'cut-paper':
        drawCutPaper(ctx, w, h, t, sceneIdx, palette);
        break;
      default:
        drawCustomKinetic(ctx, w, h, t, sceneIdx, palette);
        break;
    }

    renderParticles(ctx, w, h, t, motionConfig?.particleMode || 'ambient', palette.accent, palette.secondary);
  }

  return { renderStyleScene };
})();
