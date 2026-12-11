/**
 * CineCode Studio — Settings Page Controller (settings.html)
 */
(() => {
  document.addEventListener('DOMContentLoaded', () => {
    window.CineCodeAuth.initGate(async (user) => {
      const settings = window.CineCodeAPI.getSettings();
      const statusBox = document.getElementById('serverStatusBox');
      const keyInput = document.getElementById('settingGeminiKey');
      const msg = document.getElementById('settingsSavedMsg');

      document.getElementById('profileName').textContent = user.name;
      document.getElementById('profileEmail').textContent = window.CineCodeAuth.maskKey(settings.geminiApiKey || '');
      document.getElementById('profileProvider').textContent = user.geminiModel || 'gemini-3.5-flash-lite';
      keyInput.value = settings.geminiApiKey || '';

      const refreshStatus = async (keyToCheck) => {
        const verify = await window.CineCodeAPI.verifyGemini(keyToCheck);
        statusBox.textContent = verify.connected
          ? `Terhubung Langsung ke Google AI Studio • Model: ${verify.activeModel}`
          : `Koneksi gagal: ${verify.error}`;
        return verify;
      };

      await refreshStatus(settings.geminiApiKey);

      document.getElementById('settingsForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const nextKey = keyInput.value.trim();
        if (!nextKey) return;

        const btn = document.getElementById('btnSaveSettings');
        btn.disabled = true;
        msg.classList.add('hidden');
        try {
          const verify = await refreshStatus(nextKey);
          if (verify.connected) {
            window.CineCodeAPI.saveSettings({ geminiApiKey: nextKey });
            user.geminiModel = verify.activeModel || 'gemini-3.5-flash-lite';
            window.CineCodeAuth.saveUser(user);
            document.getElementById('profileEmail').textContent = window.CineCodeAuth.maskKey(nextKey);
            document.getElementById('profileProvider').textContent = user.geminiModel;
            msg.style.color = '#6EE7B7';
            msg.textContent = '✓ API Key valid dan berhasil disimpan.';
            msg.classList.remove('hidden');
          } else {
            msg.style.color = '#FCA5A5';
            msg.textContent = `✗ API Key ditolak Google: ${verify.error}`;
            msg.classList.remove('hidden');
          }
        } finally {
          btn.disabled = false;
        }
      });
    });
  });
})();
