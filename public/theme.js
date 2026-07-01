// theme.js — Load this in <head> BEFORE any CSS to prevent dark mode flash
(function () {
  const STORAGE_KEY = 'miq-settings';

  function getSettings() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { return {}; }
  }

  function saveSettings(patch) {
    const current = getSettings();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...current, ...patch }));
  }

  // Apply theme immediately (prevents FOUC)
  function applyTheme(theme) {
    if (theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }

  // Apply density
  function applyDensity(density) {
    document.documentElement.setAttribute('data-density', density || 'comfortable');
  }

  // Apply accent color
  function applyAccent(accent) {
    const accents = {
      forest: { green: '#1A7A4A', mid: '#22A060', glow: 'rgba(26,122,74,0.15)', accent: '#5CBA7D' },
      ocean:  { green: '#1558C8', mid: '#2470E8', glow: 'rgba(21,88,200,0.15)', accent: '#5090EE' },
      ember:  { green: '#B84A10', mid: '#D96018', glow: 'rgba(184,74,16,0.15)', accent: '#E8803A' },
      plum:   { green: '#6830C9', mid: '#8248E0', glow: 'rgba(104,48,201,0.15)', accent: '#A070F0' },
    };
    const a = accents[accent] || accents.forest;
    const root = document.documentElement.style;
    root.setProperty('--green',        a.green);
    root.setProperty('--green-mid',    a.mid);
    root.setProperty('--green-glow',   a.glow);
    root.setProperty('--sidebar-accent', a.accent);
  }

  // Apply font size
  function applyFontSize(size) {
    const sizes = { small: '13.5px', medium: '15px', large: '16.5px' };
    document.documentElement.style.fontSize = sizes[size] || '15px';
  }

  const s = getSettings();
  applyTheme(s.theme || 'light');
  applyDensity(s.density);
  applyAccent(s.accent);
  applyFontSize(s.fontSize);

  // Watch for system theme changes
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (getSettings().theme === 'system') applyTheme('system');
  });

  // Expose globally
  window.MIQ = {
    getSettings,
    saveSettings,
    applyTheme,
    applyDensity,
    applyAccent,
    applyFontSize,

    toggleDark() {
      const s = getSettings();
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const newTheme = isDark ? 'light' : 'dark';
      applyTheme(newTheme);
      saveSettings({ theme: newTheme });
      // Sync all toggle checkboxes
      document.querySelectorAll('.dark-toggle-input').forEach(el => { el.checked = !isDark; });
      return newTheme;
    },

    isDark() {
      return document.documentElement.getAttribute('data-theme') === 'dark';
    },

    showToast(msg, duration = 2200) {
      let t = document.getElementById('miq-toast');
      if (!t) {
        t = document.createElement('div');
        t.id = 'miq-toast';
        t.className = 'toast';
        document.body.appendChild(t);
      }
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(t._timer);
      t._timer = setTimeout(() => t.classList.remove('show'), duration);
    },
  };
})();
