/**
 * CineCode Studio — Projects Library Controller (projects.html)
 */
(() => {
  const { STORAGE_KEYS } = window.CINECODE_CONFIG;
  let allProjects = [];

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function renderGrid() {
    const grid = document.getElementById('projectsGrid');
    const q = (document.getElementById('searchProjects').value || '').toLowerCase().trim();
    const ratioFilter = document.getElementById('filterRatio').value;
    const styleFilter = document.getElementById('filterStyle').value;

    const filtered = allProjects.filter((p) => {
      const matchText = !q || p.title.toLowerCase().includes(q) || p.theme.toLowerCase().includes(q);
      const matchRatio = !ratioFilter || p.ratio === ratioFilter;
      const matchStyle = !styleFilter || p.blueprint?.styleKey === styleFilter;
      return matchText && matchRatio && matchStyle;
    });

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="panel" style="grid-column:1/-1;text-align:center;padding:40px;">
          <h3 style="margin-bottom:8px;">Belum ada proyek yang cocok</h3>
          <p class="panel-subtitle" style="margin-bottom:16px;">Buat video motion graphic pertamamu di Studio Generator.</p>
          <a href="index.html" class="btn btn-primary">Buka Studio Generator</a>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered.map((p) => `
      <article class="project-card animate-fade-in">
        <div class="badge-row">
          <span class="badge indigo">${p.ratio}</span>
          <span class="badge amber">${formatTime(p.durationSec)}</span>
          <span class="badge emerald">${p.blueprint?.styleKey || 'custom'}</span>
          <span class="badge">v${p.version || 1}</span>
        </div>
        <div>
          <h3 style="font-size:1.05rem;margin-bottom:6px;">${p.title}</h3>
          <p class="panel-subtitle" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;">
            ${p.theme}
          </p>
        </div>
        <div style="margin-top:auto;display:flex;gap:8px;padding-top:10px;border-top:1px solid var(--border-subtle);">
          <button type="button" class="btn btn-primary btn-sm" data-open="${p.id}" style="flex:1;">Buka & Revisi</button>
          <button type="button" class="btn btn-danger btn-sm" data-del="${p.id}">Hapus</button>
        </div>
      </article>
    `).join('');

    grid.querySelectorAll('button[data-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        localStorage.setItem(STORAGE_KEYS.ACTIVE_PROJECT_ID, btn.dataset.open);
        window.location.href = 'index.html';
      });
    });

    grid.querySelectorAll('button[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await window.CineCodeAPI.deleteProject(btn.dataset.del);
        allProjects = allProjects.filter((p) => p.id !== btn.dataset.del);
        renderGrid();
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    window.CineCodeAuth.initGate(async () => {
      allProjects = await window.CineCodeAPI.listProjects();
      renderGrid();
      document.getElementById('searchProjects').addEventListener('input', renderGrid);
      document.getElementById('filterRatio').addEventListener('change', renderGrid);
      document.getElementById('filterStyle').addEventListener('change', renderGrid);
    });
  });
})();
