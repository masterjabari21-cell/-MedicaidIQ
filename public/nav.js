// nav.js — shared sidebar navigation injected on every page
(function () {
  const path = window.location.pathname.replace(/\/$/, '') || '/';

  const navItems = [
    { href: '/',           icon: '⬡',  label: 'Overview',          badge: null },
    { href: '/enrollment', icon: '📈', label: 'Enrollment Trends',  badge: null },
    { href: '/fraud',      icon: '🔍', label: 'Fraud Detection',    badge: '3' },
    { href: '/drugs',      icon: '💊', label: 'Drug Pricing',       badge: '2' },
    { href: '/insights',   icon: '🧠', label: 'AI Policy Insights', badge: null },
  ];

  const bottomItems = [
    { href: '/settings',   icon: '⚙️', label: 'Settings',           badge: null },
  ];

  const nav = document.getElementById('sidebar-nav-inject');
  if (!nav) return;

  nav.innerHTML = `
    <div class="nav-section-label">Intelligence</div>
    ${navItems.map(item => `
      <a href="${item.href}" class="nav-item ${path === item.href ? 'active' : ''}">
        <span class="nav-icon">${item.icon}</span>
        <span>${item.label}</span>
        ${item.badge ? `<span class="nav-badge">${item.badge}</span>` : ''}
      </a>
    `).join('')}

    <div class="nav-section-label" style="margin-top:8px">System</div>
    ${bottomItems.map(item => `
      <a href="${item.href}" class="nav-item ${path === item.href ? 'active' : ''}">
        <span class="nav-icon">${item.icon}</span>
        <span>${item.label}</span>
      </a>
    `).join('')}
  `;

  // Dark mode toggle in sidebar bottom
  const bottom = document.getElementById('sidebar-bottom-inject');
  if (bottom) {
    const isDark = window.MIQ && window.MIQ.isDark();
    bottom.innerHTML = `
      <div class="dark-toggle-row" onclick="window.MIQ && window.MIQ.toggleDark()">
        <span class="dark-toggle-label">
          <span>${isDark ? '🌙' : '☀️'}</span>
          <span id="dark-mode-label">${isDark ? 'Dark Mode' : 'Light Mode'}</span>
        </span>
        <label class="toggle" onclick="event.stopPropagation()">
          <input type="checkbox" class="dark-toggle-input" ${isDark ? 'checked' : ''} onchange="window.MIQ && window.MIQ.toggleDark(); updateDarkLabel()">
          <span class="toggle-track"></span>
        </label>
      </div>
      <div class="sidebar-footer-meta">
        <span class="live-dot"></span> Live data · MedicaidIQ v1.0
      </div>
    `;
  }
})();

function updateDarkLabel() {
  const isDark = window.MIQ && window.MIQ.isDark();
  const label = document.getElementById('dark-mode-label');
  if (label) label.textContent = isDark ? 'Dark Mode' : 'Light Mode';
  const icons = document.querySelectorAll('.dark-toggle-label span:first-child');
  icons.forEach(el => el.textContent = isDark ? '🌙' : '☀️');
}
