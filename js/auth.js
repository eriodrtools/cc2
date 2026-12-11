/**
 * CineCode Studio — Google AI Studio API Key Auth Gate
 * Masuk cukup dengan memasukkan Gemini API Key dari Google AI Studio.
 * API Key diverifikasi langsung ke generativelanguage.googleapis.com sebelum studio dibuka.
 */
window.CineCodeAuth = (() => {
  const { STORAGE_KEYS } = window.CINECODE_CONFIG;

  function getUser() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.USER);
      if (!raw) return null;
      const user = JSON.parse(raw);
      const settings = window.CineCodeAPI.getSettings();
      if (!user || user.provider !== 'ai-studio-key' || !settings.geminiApiKey) {
        localStorage.removeItem(STORAGE_KEYS.USER);
        return null;
      }
      return user;
    } catch {
      localStorage.removeItem(STORAGE_KEYS.USER);
      return null;
    }
  }

  function saveUser(user) {
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
  }

  function logout() {
    localStorage.removeItem(STORAGE_KEYS.USER);
    window.CineCodeAPI.saveSettings({ geminiApiKey: '' });
    window.location.href = 'index.html';
  }

  function maskKey(key = '') {
    if (key.length <= 10) return 'AI Studio Key';
    return `${key.slice(0, 6)}••••${key.slice(-4)}`;
  }

  function renderNavbarUser() {
    const user = getUser();
    const settings = window.CineCodeAPI.getSettings();
    const avatarEl = document.getElementById('navUserAvatar');
    const nameEl = document.getElementById('navUserName');
    const emailEl = document.getElementById('navUserEmail');
    const logoutBtn = document.getElementById('btnLogout');

    if (user && avatarEl && nameEl && emailEl) {
      avatarEl.textContent = (user.name || 'G').trim()[0].toUpperCase();
      nameEl.textContent = user.name;
      emailEl.textContent = maskKey(settings.geminiApiKey || '');
    }

    if (logoutBtn && !logoutBtn.dataset.bound) {
      logoutBtn.dataset.bound = '1';
      logoutBtn.addEventListener('click', logout);
    }
  }

  function initGate(onAuthenticated) {
    const gate = document.getElementById('authGate');
    const appShell = document.getElementById('appShell');
    const existing = getUser();

    if (existing) {
      if (gate) gate.classList.add('hidden');
      if (appShell) appShell.classList.remove('hidden');
      renderNavbarUser();
      if (typeof onAuthenticated === 'function') onAuthenticated(existing);
      return;
    }

    if (gate) gate.classList.remove('hidden');
    if (appShell) appShell.classList.add('hidden');

    const form = document.getElementById('apiKeyLoginForm');
    const keyInput = document.getElementById('loginApiKey');
    const nameInput = document.getElementById('loginCreatorName');
    const toggleBtn = document.getElementById('btnToggleKey');
    const submitBtn = document.getElementById('btnVerifyAndEnter');
    const errorEl = document.getElementById('authError');

    if (toggleBtn && keyInput && !toggleBtn.dataset.bound) {
      toggleBtn.dataset.bound = '1';
      toggleBtn.addEventListener('click', () => {
        const isPass = keyInput.type === 'password';
        keyInput.type = isPass ? 'text' : 'password';
        toggleBtn.textContent = isPass ? 'Sembunyi' : 'Lihat';
      });
    }

    if (form && !form.dataset.bound) {
      form.dataset.bound = '1';
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (errorEl) errorEl.classList.add('hidden');

        const apiKey = (keyInput?.value || '').trim();
        const creatorName = (nameInput?.value || '').trim() || 'Creator Gemini';

        if (!apiKey) {
          if (errorEl) {
            errorEl.textContent = 'Masukkan Gemini API Key dari Google AI Studio terlebih dahulu.';
            errorEl.classList.remove('hidden');
          }
          return;
        }

        const originalHtml = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner"></span><span>Memverifikasi ke Google AI Studio...</span>';

        try {
          const verify = await window.CineCodeAPI.verifyGemini(apiKey);
          if (!verify.connected) {
            if (errorEl) {
              errorEl.textContent = `API Key gagal diverifikasi: ${verify.error || 'Key tidak valid.'}`;
              errorEl.classList.remove('hidden');
            }
            return;
          }

          window.CineCodeAPI.saveSettings({ geminiApiKey: apiKey });
          const userObj = {
            name: creatorName,
            provider: 'ai-studio-key',
            geminiConnected: true,
            geminiModel: verify.activeModel || 'gemini-3.5-flash-lite',
            availableModels: verify.availableModels || [],
            loggedInAt: new Date().toISOString()
          };
          saveUser(userObj);

          if (gate) gate.classList.add('hidden');
          if (appShell) appShell.classList.remove('hidden');
          renderNavbarUser();
          if (typeof onAuthenticated === 'function') onAuthenticated(userObj);
        } catch (err) {
          if (errorEl) {
            errorEl.textContent = `Gagal menghubungi Google Gemini: ${err.message}`;
            errorEl.classList.remove('hidden');
          }
        } finally {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalHtml;
        }
      });
    }
  }

  return { getUser, saveUser, logout, maskKey, renderNavbarUser, initGate };
})();
