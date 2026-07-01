/* ─── Dataset Manager ─────────────────────────────────────────────────────── */

const DM = {
  // ── State ──────────────────────────────────────────────────────────────────
  datasets: [],
  uploading: false,

  // ── Type display info ──────────────────────────────────────────────────────
  typeLabel: {
    enrollment:             'Enrollment Data',
    eligibility_processing: 'Eligibility Processing',
    drug_utilization:       'Drug Utilization',
    provider_spending:      'Provider Spending',
    weekly_drug_pricing:    'Weekly Drug Pricing',
  },
  typeIcon: {
    enrollment:             '📈',
    eligibility_processing: '📋',
    drug_utilization:       '💊',
    provider_spending:      '🏥',
    weekly_drug_pricing:    '💲',
  },

  // ── Init ───────────────────────────────────────────────────────────────────
  async init() {
    await this.load();
    this.renderPanel();
    this.bindForm();
  },

  // ── Fetch registry ─────────────────────────────────────────────────────────
  async load() {
    try {
      const r = await fetch('/api/datasets');
      this.datasets = r.ok ? await r.json() : [];
    } catch { this.datasets = []; }
  },

  // ── Render the full panel ──────────────────────────────────────────────────
  renderPanel() {
    const list = document.getElementById('dm-list');
    if (!list) return;

    if (!this.datasets.length) {
      list.innerHTML = '<p class="dm-empty">No custom datasets yet. Upload a CSV below to override built-in data.</p>';
    } else {
      list.innerHTML = this.datasets.map(ds => this._rowHTML(ds)).join('');
    }

    // Bind row-level buttons
    list.querySelectorAll('[data-ds-activate]').forEach(btn => {
      btn.addEventListener('click', () => this.activate(btn.dataset.dsActivate));
    });
    list.querySelectorAll('[data-ds-deactivate]').forEach(btn => {
      btn.addEventListener('click', () => this.deactivate(btn.dataset.dsDeactivate));
    });
    list.querySelectorAll('[data-ds-delete]').forEach(btn => {
      btn.addEventListener('click', () => this.remove(btn.dataset.dsDelete));
    });
  },

  _rowHTML(ds) {
    const ago    = this._timeAgo(ds.uploadedAt);
    const icon   = this.typeIcon[ds.type]   || '📄';
    const label  = this.typeLabel[ds.type]  || ds.type;
    const active = ds.active;
    return `
      <div class="dm-row ${active ? 'dm-row--active' : ''}" data-ds-id="${ds.id}">
        <div class="dm-row-icon">${icon}</div>
        <div class="dm-row-info">
          <div class="dm-row-name">${this._esc(ds.name)}</div>
          <div class="dm-row-meta">
            <span class="dm-badge dm-badge--${ds.type}">${label}</span>
            <span>${ds.rowCount.toLocaleString()} rows</span>
            <span>${ago}</span>
          </div>
        </div>
        <div class="dm-row-actions">
          ${active
            ? `<span class="dm-active-pill">Active</span>
               <button class="btn btn-ghost btn-sm" data-ds-deactivate="${ds.id}">Deactivate</button>`
            : `<button class="btn btn-ghost btn-sm" data-ds-activate="${ds.id}">Set Active</button>`
          }
          <button class="btn btn-ghost btn-sm dm-delete-btn" data-ds-delete="${ds.id}" title="Remove dataset">✕</button>
        </div>
      </div>`;
  },

  // ── Bind upload form ───────────────────────────────────────────────────────
  bindForm() {
    const toggleBtn = document.getElementById('dm-toggle-btn');
    const form      = document.getElementById('dm-upload-form');
    const fileInput = document.getElementById('dm-file');
    const fileLabel = document.getElementById('dm-file-label');
    const submitBtn = document.getElementById('dm-submit');
    const status    = document.getElementById('dm-status');

    if (toggleBtn && form) {
      toggleBtn.addEventListener('click', () => {
        const open = form.classList.toggle('dm-form--open');
        toggleBtn.textContent = open ? '✕ Cancel' : '+ Add Dataset';
      });
    }

    if (fileInput && fileLabel) {
      fileInput.addEventListener('change', () => {
        fileLabel.textContent = fileInput.files[0]
          ? fileInput.files[0].name
          : 'Choose CSV file…';
      });
    }

    const formEl = document.getElementById('dm-form-inner');
    if (formEl) {
      formEl.addEventListener('submit', async e => {
        e.preventDefault();
        if (this.uploading) return;

        const file = fileInput?.files[0];
        const type = document.getElementById('dm-type')?.value;
        const name = document.getElementById('dm-name')?.value.trim() || '';

        if (!file) return this._setStatus('Please choose a CSV file.', 'error');
        if (!type) return this._setStatus('Please select a dataset type.', 'error');

        this.uploading = true;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Analyzing…';
        this._setStatus('Uploading and processing…', 'info');

        const fd = new FormData();
        fd.append('file', file);
        fd.append('type', type);
        if (name) fd.append('name', name);
        fd.append('setActive', 'true');

        try {
          const r = await fetch('/api/datasets/upload', { method: 'POST', body: fd });
          const data = await r.json();

          if (!r.ok) {
            this._setStatus(data.error || 'Upload failed.', 'error');
          } else {
            this._setStatus(
              `"${data.name}" uploaded — ${data.rowCount.toLocaleString()} rows. Refreshing predictions…`,
              'success'
            );
            formEl.reset();
            fileLabel.textContent = 'Choose CSV file…';
            form.classList.remove('dm-form--open');
            toggleBtn.textContent = '+ Add Dataset';

            await this.load();
            this.renderPanel();
            await this._refreshPredictions(data.type);
          }
        } catch (err) {
          this._setStatus('Network error: ' + err.message, 'error');
        } finally {
          this.uploading = false;
          submitBtn.disabled = false;
          submitBtn.textContent = 'Analyze & Apply';
        }
      });
    }
  },

  // ── Activate a dataset ─────────────────────────────────────────────────────
  async activate(id) {
    const r = await fetch(`/api/datasets/${id}/activate`, { method: 'POST' });
    if (r.ok) {
      const ds = await r.json();
      await this.load();
      this.renderPanel();
      this._setStatus(`"${ds.name}" is now active. Refreshing predictions…`, 'success');
      await this._refreshPredictions(ds.type);
    }
  },

  // ── Deactivate a dataset (revert to built-in) ─────────────────────────────
  async deactivate(id) {
    const ds = this.datasets.find(d => d.id === id);
    const r = await fetch(`/api/datasets/${id}/deactivate`, { method: 'POST' });
    if (r.ok) {
      await this.load();
      this.renderPanel();
      this._setStatus('Reverted to built-in data. Refreshing predictions…', 'info');
      if (ds) await this._refreshPredictions(ds.type);
    }
  },

  // ── Remove a dataset ───────────────────────────────────────────────────────
  async remove(id) {
    const ds = this.datasets.find(d => d.id === id);
    if (!ds) return;
    if (!confirm(`Remove "${ds.name}"? This cannot be undone.`)) return;

    const wasActive = ds.active;
    const r = await fetch(`/api/datasets/${id}`, { method: 'DELETE' });
    if (r.ok) {
      await this.load();
      this.renderPanel();
      this._setStatus(`"${ds.name}" removed.${wasActive ? ' Reverted to built-in data.' : ''}`, 'info');
      if (wasActive) await this._refreshPredictions(ds.type);
    }
  },

  // ── Refresh the relevant prediction widgets ────────────────────────────────
  async _refreshPredictions(type) {
    if (type === 'enrollment') {
      // Re-run the SC enrollment forecast chart
      if (typeof loadSCForecast === 'function') await loadSCForecast();
      // Also re-run the enrollment trend chart if present
      if (typeof initEnrollmentChart === 'function') await initEnrollmentChart();
    } else if (type === 'drug_utilization') {
      // Re-run drug spending drivers
      if (typeof loadSCDrugDrivers === 'function') await loadSCDrugDrivers();
    }
  },

  // ── Helpers ────────────────────────────────────────────────────────────────
  _setStatus(msg, kind) {
    const el = document.getElementById('dm-status');
    if (!el) return;
    el.textContent = msg;
    el.className = `dm-status dm-status--${kind}`;
    el.hidden = false;
    if (kind === 'success' || kind === 'info') {
      setTimeout(() => { el.hidden = true; }, 6000);
    }
  },

  _timeAgo(iso) {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1)   return 'just now';
    if (m < 60)  return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24)  return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  },

  _esc(s) {
    return String(s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },
};

document.addEventListener('DOMContentLoaded', () => DM.init());
