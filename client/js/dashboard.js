document.addEventListener('DOMContentLoaded', () => {
  const mode = document.body.dataset.dashboard;
  if (!mode) return;
  const esc = window.PortalUI.escapeHtml;
  const statusClass = (status) => `status-${String(status || 'open').toLowerCase().replace(/[^a-z-]/g, '')}`;
  const setStatus = (message) => document.querySelectorAll('[data-dashboard-status]').forEach((node) => { node.textContent = message; });
  const setStat = (name, value) => {
    const target = document.querySelector(`[data-stat="${name}"]`);
    if (target && Number.isFinite(Number(value))) target.textContent = String(value);
  };

  function renderListingRows(items, selector) {
    const rows = document.querySelector(selector);
    if (!rows) return;
    rows.innerHTML = items.length ? items.map((item) => {
      const id = esc(item.id || item._id);
      let action;
      if (mode === 'admin') action = item.status === 'removed'
        ? `<button type="button" class="table-action" data-restore-listing="${id}">Restore</button>`
        : `${item.status === 'open' ? `<button type="button" class="table-action" data-change-listing-status="${id}" data-next-status="resolved">Resolve</button> ` : `<button type="button" class="table-action" data-change-listing-status="${id}" data-next-status="open">Reopen</button> `}<button type="button" class="table-action" data-archive-listing="${id}">Remove</button>`;
      else action = `<a class="table-action table-action-link" href="report-item.html?id=${encodeURIComponent(id)}">Edit</a> ${item.status === 'open' ? `<button type="button" class="table-action" data-change-listing-status="${id}" data-next-status="resolved">Resolve</button> ` : item.status === 'resolved' ? `<button type="button" class="table-action" data-change-listing-status="${id}" data-next-status="open">Reopen</button> ` : ''}<button type="button" class="table-action" data-remove-own-listing="${id}">Remove</button>`;
      const building = item.campusBuilding === 'OTHER' ? (item.campusBuildingOther || 'Other') : (item.campusBuilding || '—');
      return `<tr><td><span class="table-item"><span class="table-thumb">${esc((item.title || '?').slice(0, 1).toUpperCase())}</span>${esc(item.title || 'Untitled item')}${item.isSampleData ? ' <small>(sample)</small>' : ''}</span></td><td>${esc(item.type || '')}</td>${mode === 'admin' ? `<td>${esc(building)}</td>` : ''}<td>${window.PortalUI.formatDate(item.createdAt)}</td><td><span class="status-pill ${statusClass(item.status)}">${esc(item.status || 'open')}</span></td><td>${action}</td></tr>`;
    }).join('') : `<tr><td colspan="${mode === 'admin' ? 6 : 5}">No listings found.</td></tr>`;
  }

  async function renderUserDashboard() {
    try {
      const [response, profile] = await Promise.all([
        PortalAPI.get('/users/me/dashboard?page=1&limit=20'), PortalAPI.get('/auth/me')
      ]);
      const profileForm = document.querySelector('[data-profile-form]');
      if (profileForm?.elements.fullName) profileForm.elements.fullName.value = profile.user.fullName;
      const summary = response.summary || {};
      ['openListings', 'resolvedListings', 'pendingClaims', 'approvedClaims'].forEach((key) => setStat(key, summary[key]));
      renderListingRows(response.listings?.items || [], '[data-user-listings]');
      const claims = response.claims?.items || [];
      const claimRows = document.querySelector('[data-user-claims]');
      if (claimRows) claimRows.innerHTML = claims.length ? claims.map((claim) => `<tr><td>${esc(claim.listingTitle || 'Item claim')}</td><td>${window.PortalUI.formatDate(claim.createdAt)}</td><td><span class="status-pill ${statusClass(claim.status)}">${esc(claim.status)}</span></td><td>${claim.status === 'pending' ? `<button type="button" class="table-action" data-withdraw-claim="${esc(claim.id)}">Withdraw</button>` : '—'}</td></tr>`).join('') : '<tr><td colspan="4">No claims yet.</td></tr>';
      const reviewClaims = response.claimsToReview?.items || [];
      const reviewRows = document.querySelector('[data-user-claims-to-review]');
      if (reviewRows) reviewRows.innerHTML = reviewClaims.length ? reviewClaims.map((claim) => `<tr><td>${esc(claim.listingTitle || 'Found item')}</td><td>${window.PortalUI.formatDate(claim.createdAt)}</td><td><span class="status-pill ${statusClass(claim.status)}">${esc(claim.status)}</span></td><td>${claim.status === 'pending' ? `<button type="button" class="table-action" data-review-claim="${esc(claim.id)}" data-review-status="approved">Approve</button> <button type="button" class="table-action" data-review-claim="${esc(claim.id)}" data-review-status="rejected">Reject</button>` : '—'}</td></tr>`).join('') : '<tr><td colspan="4">No claims need review.</td></tr>';
      setStatus('Your dashboard is up to date.');
    } catch (error) { setStatus(error.message); }
  }

  function renderStatsBars(statistics) {
    const types = Object.fromEntries((statistics.listingsByType || []).map((item) => [item._id, item.count]));
    const states = Object.fromEntries((statistics.listingsByStatus || []).map((item) => [item._id, item.count]));
    const max = Math.max(1, ...Object.values(types));
    document.querySelectorAll('.bar-list .bar-row').forEach((row) => {
      const label = row.querySelector('span')?.textContent.trim().toLowerCase() || '';
      const key = label.startsWith('lost') ? 'lost' : label.startsWith('found') ? 'found' : 'resolved';
      const count = key === 'resolved' ? (states.resolved || 0) : (types[key] || 0);
      const value = row.querySelector('.bar-value'); const fill = row.querySelector('.bar-fill');
      if (value) value.textContent = String(count);
      if (fill) fill.style.width = `${Math.round(count / max * 100)}%`;
    });
  }

  async function loadAdminListings(query = new URLSearchParams({ limit: '20' })) {
    const response = await PortalAPI.get(`/admin/listings?${query}`);
    renderListingRows(response.items || [], '[data-admin-listings]');
  }

  async function renderAdminDashboard() {
    try {
      const [dashboard, statistics, listings, claims] = await Promise.all([
        PortalAPI.get('/admin/dashboard'), PortalAPI.get('/admin/statistics'),
        PortalAPI.get('/admin/listings?limit=20'), PortalAPI.get('/admin/claims?limit=20')
      ]);
      ['openListings', 'pendingClaims', 'resolvedListings', 'reportsThisMonth'].forEach((key) => setStat(key, dashboard.summary?.[key]));
      renderListingRows(listings.items || [], '[data-admin-listings]');
      renderStatsBars(statistics);
      const rows = document.querySelector('[data-admin-claims]'); const items = claims.items || [];
      if (rows) rows.innerHTML = items.length ? items.map((claim) => `<tr><td>${esc((claim.message || 'Claim').slice(0, 90))}</td><td>${esc(claim.listingTitle || 'Item')}</td><td><span class="status-pill ${statusClass(claim.status)}">${esc(claim.status)}</span></td><td>${claim.status === 'pending' ? `<button type="button" class="table-action" data-review-claim="${esc(claim.id)}" data-review-status="approved">Approve</button> <button type="button" class="table-action" data-review-claim="${esc(claim.id)}" data-review-status="rejected">Reject</button>` : '—'}</td></tr>`).join('') : '<tr><td colspan="4">No claims found.</td></tr>';
      setStatus('Admin data loaded from protected endpoints.');
    } catch (error) { setStatus(error.message); }
  }

  if (mode === 'user') renderUserDashboard();
  if (mode === 'admin') renderAdminDashboard();

  document.querySelector('[data-logout]')?.addEventListener('click', async (event) => {
    const button = event.currentTarget; button.disabled = true;
    try { await PortalAPI.post('/auth/logout', {}); window.location.assign('index.html'); }
    catch (error) { window.PortalUI.toast(error.message, 'error'); button.disabled = false; }
  });
  document.querySelector('[data-profile-form]')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const button = form.querySelector('[type="submit"]');
    const status = form.querySelector('[data-profile-status]');
    button.disabled = true;
    try {
      const response = await PortalAPI.patch('/users/me', { fullName: form.elements.fullName.value.trim() });
      form.elements.fullName.value = response.user.fullName;
      status.textContent = 'Your profile was updated.';
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  });
  document.querySelector('[data-jump-claims]')?.addEventListener('click', () => document.querySelector('[data-user-claims]')?.closest('.dashboard-panel')?.scrollIntoView({ behavior: 'smooth' }));

  document.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-admin-apply-filter], [data-archive-listing], [data-remove-own-listing], [data-restore-listing], [data-change-listing-status], [data-withdraw-claim], [data-review-claim]');
    if (!target) return;
    target.disabled = true;
    try {
      if (target.matches('[data-admin-apply-filter]')) {
        const query = new URLSearchParams({ limit: '20' });
        const type = document.querySelector('[data-admin-type-filter]')?.value; const status = document.querySelector('[data-admin-status-filter]')?.value;
        if (type) query.set('type', type); if (status) query.set('status', status);
        await loadAdminListings(query);
      } else if (target.matches('[data-archive-listing], [data-remove-own-listing]')) {
        if (!window.confirm('Remove this listing from public results?')) { target.disabled = false; return; }
        const id = target.dataset.archiveListing || target.dataset.removeOwnListing;
        await PortalAPI.delete(`/listings/${encodeURIComponent(id)}`);
        if (mode === 'admin') renderAdminDashboard(); else renderUserDashboard();
      } else if (target.matches('[data-restore-listing]')) {
        if (!window.confirm('Restore this listing to open status?')) { target.disabled = false; return; }
        await PortalAPI.patch(`/listings/${encodeURIComponent(target.dataset.restoreListing)}/status`, { status: 'open' });
        renderAdminDashboard();
      } else if (target.matches('[data-change-listing-status]')) {
        const status = target.dataset.nextStatus;
        await PortalAPI.patch(`/listings/${encodeURIComponent(target.dataset.changeListingStatus)}/status`, { status });
        if (mode === 'admin') renderAdminDashboard(); else renderUserDashboard();
      } else if (target.matches('[data-withdraw-claim]')) {
        await PortalAPI.patch(`/claims/${encodeURIComponent(target.dataset.withdrawClaim)}/withdraw`, {}); renderUserDashboard();
      } else if (target.matches('[data-review-claim]')) {
        await PortalAPI.patch(`/claims/${encodeURIComponent(target.dataset.reviewClaim)}/review`, { status: target.dataset.reviewStatus });
        if (mode === 'admin') renderAdminDashboard(); else renderUserDashboard();
      }
    } catch (error) { window.PortalUI.toast(error.message, 'error'); target.disabled = false; }
  });
});
