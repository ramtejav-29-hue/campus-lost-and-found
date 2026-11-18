/* Shared interface helpers. Add Sai University's approved building codes here once confirmed. */
window.CAMPUS_BUILDINGS = window.CAMPUS_BUILDINGS || ['OTHER'];

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

function icon(name, className = '') {
  const paths = {
    search: '<circle cx="11" cy="11" r="7"></circle><path d="m16 16 4 4"></path>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"></path>',
    pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"></path><circle cx="12" cy="10" r="2.5"></circle>',
    clock: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
    plus: '<path d="M12 5v14M5 12h14"></path>',
    grid: '<rect x="4" y="4" width="6" height="6" rx="1"></rect><rect x="14" y="4" width="6" height="6" rx="1"></rect><rect x="4" y="14" width="6" height="6" rx="1"></rect><rect x="14" y="14" width="6" height="6" rx="1"></rect>',
    bag: '<path d="M5 8h14l1 12H4L5 8Z"></path><path d="M9 8V6a3 3 0 0 1 6 0v2"></path>',
    shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"></path><path d="m9 12 2 2 4-4"></path>',
    chevron: '<path d="m7 10 5 5 5-5"></path>',
    close: '<path d="m18 6-12 12M6 6l12 12"></path>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5Z"></path><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20"></path>',
    key: '<circle cx="8" cy="15" r="5"></circle><path d="m11.5 11.5 8-8L22 6l-3 3 2 2-3 3-2-2-3 3"></path>',
    headphones: '<path d="M3 14v-3a9 9 0 0 1 18 0v3"></path><rect x="3" y="13" width="4" height="7" rx="2"></rect><rect x="17" y="13" width="4" height="7" rx="2"></rect>',
    card: '<rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="M3 10h18M7 15h4"></path>',
    bottle: '<path d="M9 3h6v3l2 2v11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V8l2-2V3Z"></path><path d="M9 10h8"></path>'
  };
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.grid}</svg>`;
}

function renderBuildingOptions(selected = '', includeAny = false) {
  const buildings = Array.isArray(window.CAMPUS_BUILDINGS) ? window.CAMPUS_BUILDINGS : [];
  const placeholder = includeAny ? 'Any building' : 'Choose a building';
  const options = buildings.map((building) => {
    const value = typeof building === 'string' ? building : building.code;
    const label = value === 'OTHER' ? 'Other (directory pending confirmation)' : (typeof building === 'string' ? building : building.name);
    return `<option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>${escapeHtml(label)}</option>`;
  }).join('');
  if (!buildings.length) {
    return `<option value="" selected>Building list pending confirmation</option>`;
  }
  return `<option value="">${placeholder}</option>${options}`;
}

function toast(message, type = 'info') {
  let region = document.querySelector('[data-toast-region]');
  if (!region) {
    region = document.createElement('div');
    region.className = 'toast-region';
    region.dataset.toastRegion = '';
    region.setAttribute('aria-live', 'polite');
    document.body.append(region);
  }
  const toastEl = document.createElement('div');
  toastEl.className = `toast toast-${type}`;
  toastEl.textContent = message;
  region.append(toastEl);
  window.setTimeout(() => toastEl.remove(), 4400);
}

function renderSiteChrome() {
  const header = document.querySelector('[data-site-header]');
  if (header) {
    const active = document.body.dataset.activePage || '';
    const links = [
      ['index.html', 'Explore', 'home'],
      ['search-results.html', 'Browse items', 'search'],
      ['report-item.html', 'Report an item', 'report']
    ];
    header.innerHTML = `
      <a class="skip-link" href="#main-content">Skip to content</a>
      <div class="topbar"><div class="container topbar-inner"><span>${icon('shield')} A safer campus starts with community</span><span class="topbar-note">Sai University · Lost &amp; Found</span></div></div>
      <div class="site-header"><div class="container nav-wrap">
        <a class="brand" href="index.html" aria-label="Campus Lost and Found home"><span class="brand-mark">${icon('bag')}</span><span class="brand-copy"><strong>Campus<span>Connect</span></strong><small>LOST &amp; FOUND PORTAL</small></span></a>
        <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="primary-navigation" aria-label="Open navigation">${icon('grid')}</button>
        <nav class="primary-nav" id="primary-navigation" aria-label="Main navigation">
          ${links.map(([href, label, key]) => `<a class="nav-link ${active === key ? 'is-active' : ''}" href="${href}">${label}</a>`).join('')}
          <span class="nav-divider" aria-hidden="true"></span>
          <a class="nav-link nav-login ${active === 'login' ? 'is-active' : ''}" href="login.html">Log in</a>
          <a class="button button-small button-primary nav-join" href="register.html">Join the portal</a>
        </nav>
      </div></div>`;
    const toggle = header.querySelector('.menu-toggle');
    const nav = header.querySelector('.primary-nav');
    toggle?.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      toggle.setAttribute('aria-label', expanded ? 'Open navigation' : 'Close navigation');
      nav.classList.toggle('is-open', !expanded);
    });
  }

  const footer = document.querySelector('[data-site-footer]');
  if (footer) {
    footer.innerHTML = `<div class="footer-main"><div class="container footer-grid">
      <div class="footer-brand"><a class="brand brand-light" href="index.html"><span class="brand-mark">${icon('bag')}</span><span class="brand-copy"><strong>Campus<span>Connect</span></strong><small>LOST &amp; FOUND PORTAL</small></span></a><p>A thoughtful way for the Sai University community to help belongings find their way home.</p></div>
      <div><h2>Explore</h2><a href="search-results.html">Browse items</a><a href="report-item.html">Report an item</a><a href="my-dashboard.html">My dashboard</a></div>
      <div><h2>Get involved</h2><a href="register.html">Create an account</a><a href="login.html">Sign in</a><span class="footer-note">A student project for Sai University</span></div>
    </div></div><div class="footer-bottom"><div class="container footer-bottom-inner"><span>© <span data-current-year></span> Campus Lost &amp; Found Portal</span><span>Built for a more connected campus.</span></div></div>`;
    footer.querySelector('[data-current-year]').textContent = new Date().getFullYear();
  }
}

function formatDate(value) {
  if (!value) return 'Date not provided';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date not provided' : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

document.addEventListener('DOMContentLoaded', renderSiteChrome);
document.addEventListener('portal:session-expired', () => toast('Your session has expired. Please sign in again.', 'error'));
window.PortalUI = { escapeHtml, icon, renderBuildingOptions, toast, formatDate };
