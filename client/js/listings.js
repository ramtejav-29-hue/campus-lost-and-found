function normalizeListing(record) {
  const categories = {
    books_stationery: ['book', 'blue'], electronics: ['headphones', 'lilac'], keys: ['key', 'amber'],
    id_cards: ['card', 'mint'], water_bottles: ['bottle', 'coral'], bags: ['bag', 'sand']
  };
  const [itemIcon, tone] = categories[record.category] || ['grid', 'blue'];
  return {
    ...record, id: record.id || record._id, icon: itemIcon, tone,
    building: record.campusBuilding === 'OTHER' ? (record.campusBuildingOther || 'Other building') : record.campusBuilding,
    place: record.locationDescription || 'Campus location', date: record.occurredAt || record.createdAt
  };
}

function itemCard(raw) {
  const item = normalizeListing(raw);
  const { escapeHtml, icon, formatDate } = window.PortalUI;
  const detail = `item-details.html?id=${encodeURIComponent(item.id)}`;
  return `<article class="item-card">
    <a class="item-visual item-visual-${escapeHtml(item.tone)}" href="${detail}" aria-label="View ${escapeHtml(item.title)}">
      <span class="item-type type-${escapeHtml(item.type)}">${item.type === 'lost' ? 'Lost' : 'Found'}</span>
      ${item.imageUrl ? `<img class="listing-card-image" src="${escapeHtml(item.imageUrl)}" alt="">` : `<span class="item-illustration">${icon(item.icon)}</span><span class="visual-orbit orbit-one"></span><span class="visual-orbit orbit-two"></span>`}
    </a>
    <div class="item-card-body"><div class="item-card-top"><span class="item-category">${escapeHtml(item.category.replaceAll('_', ' '))}${item.isSampleData ? ' · Sample' : ''}</span><span class="item-date">${formatDate(item.date)}</span></div>
      <h3><a href="${detail}">${escapeHtml(item.title)}</a></h3>
      <p class="item-location">${icon('pin')}<span>${escapeHtml(item.place)}</span></p>
      <a class="item-card-link" href="${detail}">View item ${icon('arrow')}</a>
    </div>
  </article>`;
}

function renderItems(target, items, emptyMessage = 'No matching reports were found.') {
  if (!target) return;
  target.innerHTML = items.length ? items.map(itemCard).join('') : `<div class="empty-state"><span class="empty-icon">⌕</span><h3>${window.PortalUI.escapeHtml(emptyMessage)}</h3><p>Try changing your search filters.</p></div>`;
}

function bindSearchForm(form) {
  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form)) if (String(value).trim()) params.set(key, String(value).trim());
    window.location.assign(`search-results.html${params.size ? `?${params}` : ''}`);
  });
}

async function renderHomeItems() {
  const target = document.querySelector('[data-recent-items]');
  if (!target) return;
  try {
    const response = await PortalAPI.get('/listings?limit=3');
    renderItems(target, response.items || [], 'No open reports yet.');
    document.querySelector('[data-home-preview-note]')?.remove();
  } catch (error) {
    target.innerHTML = `<div class="empty-state"><h3>Reports are temporarily unavailable</h3><p>${window.PortalUI.escapeHtml(error.message)}</p></div>`;
  }
}

async function renderSearchResults(page = 1) {
  const form = document.querySelector('[data-search-filters]');
  const target = document.querySelector('[data-search-results]');
  if (!form || !target) return;
  const params = new URLSearchParams(window.location.search);
  for (const key of ['keyword', 'location', 'type', 'category', 'campusBuilding']) if (form.elements[key] && params.has(key)) form.elements[key].value = params.get(key);
  const query = new URLSearchParams();
  for (const key of ['keyword', 'location', 'type', 'category', 'campusBuilding']) if (form.elements[key]?.value) query.set(key, form.elements[key].value);
  query.set('page', String(page)); query.set('limit', '12');
  const label = document.querySelector('[data-result-count]');
  try {
    const response = await PortalAPI.get(`/listings?${query}`);
    renderItems(target, response.items || []);
    if (label) label.textContent = `${response.pagination?.totalItems ?? response.items.length} reports`;
    document.querySelector('[data-search-preview-note]')?.remove();
    const old = document.querySelector('[data-listing-pagination]'); old?.remove();
    const meta = response.pagination;
    if (meta?.totalPages > 1) {
      const nav = document.createElement('nav'); nav.className = 'pagination'; nav.dataset.listingPagination = ''; nav.setAttribute('aria-label', 'Search result pages');
      nav.innerHTML = `<button class="button button-secondary" type="button" data-page="${meta.page - 1}" ${meta.page <= 1 ? 'disabled' : ''}>Previous</button><span>Page ${meta.page} of ${meta.totalPages}</span><button class="button button-secondary" type="button" data-page="${meta.page + 1}" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Next</button>`;
      target.after(nav);
      nav.addEventListener('click', (event) => { const button = event.target.closest('[data-page]'); if (button && !button.disabled) renderSearchResults(Number(button.dataset.page)); });
    }
  } catch (error) {
    if (label) label.textContent = 'Unable to load reports';
    target.innerHTML = `<div class="empty-state"><h3>Search is temporarily unavailable</h3><p>${window.PortalUI.escapeHtml(error.message)}</p></div>`;
  }
}

function renderDetail(target, raw) {
  const item = normalizeListing(raw);
  const { escapeHtml, icon, formatDate } = window.PortalUI;
  const picture = item.imageUrl ? `<img class="detail-photo" src="${escapeHtml(item.imageUrl)}" alt="Photo of ${escapeHtml(item.title)}">` : `<span class="detail-illustration">${icon(item.icon)}</span><span class="visual-orbit orbit-one"></span><span class="visual-orbit orbit-two"></span>`;
  target.innerHTML = `<div class="detail-layout">
    <div class="detail-image item-visual-${escapeHtml(item.tone)}"><span class="item-type type-${escapeHtml(item.type)}">${item.type === 'lost' ? 'Lost item' : 'Found item'}</span>${picture}</div>
      <div class="detail-content"><div class="eyebrow">${escapeHtml(item.category.replaceAll('_', ' '))}${item.isSampleData ? ' · Sample record' : ''} <span class="eyebrow-dot"></span> Reported ${formatDate(item.date)}</div><h1>${escapeHtml(item.title)}</h1><p class="detail-description">${escapeHtml(item.description)}</p>
      <div class="detail-facts"><div>${icon('pin')}<span><small>Location</small><strong>${escapeHtml(item.place)}</strong></span></div><div>${icon('grid')}<span><small>Campus building</small><strong>${escapeHtml(item.building)}</strong></span></div><div>${icon('clock')}<span><small>Date reported</small><strong>${formatDate(item.date)}</strong></span></div></div>
      ${item.isOwner ? `<div class="detail-actions"><a class="button button-secondary" href="report-item.html?id=${encodeURIComponent(item.id)}">Edit report</a><button class="button button-secondary" type="button" data-remove-detail="${escapeHtml(item.id)}">Remove report</button></div>` : ''}
      ${item.type === 'found' && !item.isOwner && item.status === 'open' ? `<form class="claim-form" data-claim-form><label for="claim-message">Think this belongs to you?</label><textarea id="claim-message" name="message" rows="3" minlength="20" maxlength="1000" required placeholder="Share a detail that helps verify ownership. Keep highly personal details private."></textarea><button class="button button-primary" type="submit">Submit a claim ${icon('arrow')}</button><p class="form-status" data-form-status aria-live="polite"></p></form>` : ''}
    </div>
  </div>`;
  target.querySelector('[data-claim-form]')?.addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget; if (!form.reportValidity()) return;
    const button = form.querySelector('[type="submit"]'); const status = form.querySelector('[data-form-status]'); button.disabled = true;
    try { await PortalAPI.post(`/listings/${encodeURIComponent(item.id)}/claims`, { message: form.elements.message.value.trim() }); status.textContent = 'Your claim was submitted.'; form.reset(); }
    catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  });
  target.querySelector('[data-remove-detail]')?.addEventListener('click', async (event) => {
    if (!window.confirm('Remove this report from public results?')) return;
    try { await PortalAPI.delete(`/listings/${encodeURIComponent(item.id)}`); window.location.assign('my-dashboard.html'); }
    catch (error) { window.PortalUI.toast(error.message, 'error'); }
  });
}

async function renderItemDetails() {
  const target = document.querySelector('[data-item-detail]'); if (!target) return;
  const id = new URLSearchParams(window.location.search).get('id');
  if (!id) { target.innerHTML = '<div class="empty-state"><h3>No item selected</h3><p>Choose a report from the browse page.</p><a class="button button-primary" href="search-results.html">Browse items</a></div>'; return; }
  try { const response = await PortalAPI.get(`/listings/${encodeURIComponent(id)}`); if (!response?.listing) throw new Error('The requested listing was not found.'); renderDetail(target, response.listing); }
  catch (error) { target.innerHTML = `<div class="empty-state"><h3>We couldn’t load this item</h3><p>${window.PortalUI.escapeHtml(error.message)}</p><a class="button button-secondary" href="search-results.html">Back to browse</a></div>`; }
}

function bindReportForm() {
  const form = document.querySelector('[data-report-form]'); if (!form) return;
  const params = new URLSearchParams(window.location.search); const editingId = params.get('id');
  const chosenType = params.get('type');
  if (chosenType === 'lost' || chosenType === 'found') { const input = form.querySelector(`[name="type"][value="${chosenType}"]`); if (input) input.checked = true; }
  const building = form.elements.campusBuilding;
  building.innerHTML = window.PortalUI.renderBuildingOptions(); building.disabled = !window.CAMPUS_BUILDINGS.length;
  const otherWrap = form.querySelector('[data-other-building-wrap]'); const otherInput = form.elements.campusBuildingOther;
  const updateOther = () => { const needed = building.value === 'OTHER'; otherWrap.hidden = !needed; otherInput.required = needed; if (!needed) otherInput.value = ''; };
  building.addEventListener('change', updateOther); updateOther();
  const dateInput = form.elements.occurredAt;
  dateInput.max = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  if (editingId) {
    document.querySelector('[data-report-heading]').textContent = 'Edit your listing';
    document.querySelector('[data-submit-label]').firstChild.textContent = 'Save changes ';
    document.title = 'Edit listing | CampusConnect';
    form.querySelectorAll('[name="type"]').forEach((input) => { input.disabled = true; });
    PortalAPI.get(`/listings/${encodeURIComponent(editingId)}`).then(({ listing }) => {
      for (const key of ['title', 'description', 'category', 'locationDescription', 'campusBuilding', 'campusBuildingOther']) if (listing[key] != null && form.elements[key]) form.elements[key].value = listing[key];
      const type = form.querySelector(`[name="type"][value="${listing.type}"]`); if (type) type.checked = true;
      if (listing.occurredAt) { const date = new Date(listing.occurredAt); form.elements.occurredAt.value = new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
      updateOther();
    }).catch((error) => { form.querySelector('[data-form-status]').textContent = error.message; });
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); if (!form.reportValidity()) return;
    const status = form.querySelector('[data-form-status]'); const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
    status.textContent = editingId ? 'Saving your changes…' : 'Submitting your report…';
    const data = new FormData(form); const occurredAt = data.get('occurredAt');
    if (occurredAt) data.set('occurredAt', new Date(occurredAt).toISOString());
    const image = data.get('image'); if (!(image instanceof File) || image.size === 0) data.delete('image');
    if (editingId) data.delete('type');
    try {
      if (editingId) { await PortalAPI.patch(`/listings/${encodeURIComponent(editingId)}`, data); status.textContent = 'Your listing was updated.'; window.setTimeout(() => window.location.assign('my-dashboard.html'), 700); }
      else { await PortalAPI.post('/listings', data); status.textContent = 'Your report was submitted.'; form.reset(); updateOther(); }
    } catch (error) { status.textContent = error.message; }
    finally { submit.disabled = false; }
  });
  form.elements.image?.addEventListener('change', () => {
    const file = form.elements.image.files[0]; const note = form.querySelector('[data-image-name]');
    if (!file) { note.textContent = 'JPG, PNG or WebP · up to 5 MB'; return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { form.elements.image.setCustomValidity('Choose a JPG, PNG or WebP image under 5 MB.'); form.elements.image.reportValidity(); form.elements.image.value = ''; form.elements.image.setCustomValidity(''); note.textContent = 'JPG, PNG or WebP · up to 5 MB'; return; }
    form.elements.image.setCustomValidity(''); note.textContent = file.name;
  });
}

document.addEventListener('DOMContentLoaded', () => {
  PortalAPI.get('/config/campus-buildings').then((response) => {
    if (Array.isArray(response.items) && response.items.length) window.CAMPUS_BUILDINGS = response.items;
  }).catch(() => {}).finally(() => {
    document.querySelectorAll('[data-campus-building]').forEach((select) => { const selected = select.value; select.innerHTML = window.PortalUI.renderBuildingOptions(selected, true); select.disabled = !window.CAMPUS_BUILDINGS.length; });
    bindReportForm();
    renderSearchResults();
  });
  renderHomeItems(); bindSearchForm(document.querySelector('[data-home-search]')); bindSearchForm(document.querySelector('[data-search-filters]'));
  renderItemDetails();
});
