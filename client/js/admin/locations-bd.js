/**
 * TravelUp Global — Bangladesh Geo Hierarchy Manager (8 Divisions -> 64 Districts -> 495 Upazilas)
 * Powers cascading Origin & Destination terminal pickers across Travel Planner & Tour Planner.
 */
(function () {
    'use strict';

    const state = {
        divisions: [],
        districts: [],
        upazilas: [],
        selectedDiv: null,
        selectedDist: null,
        search: ''
    };

    const LocationsBD = {
        async render(container) {
            container.innerHTML = `
                <div class="adm-search-shell">
                    <div class="adm-search-input-wrap">
                        <i class="material-icons">search</i>
                        <input type="text" id="geo-search" value="${AdminApp.esc(state.search)}" aria-label="Search">
                    </div>
                    <div class="adm-filter-pills" id="geo-div-pills"></div>
                    <div class="adm-toolbar-right">
                        <span class="tug-badge tug-badge-primary" id="geo-summary-chip">8 / 64 / 495</span>
                        <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="geo-add-btn">
                            <i class="material-icons" style="font-size:16px;">add</i> Add
                        </button>
                    </div>
                </div>
                <div class="adm-geo-grid">
                    <div class="adm-geo-pane">
                        <div class="adm-geo-pane-head"><span>Divisions</span><span id="geo-div-cnt">0</span></div>
                        <div class="adm-geo-list" id="geo-div-list"></div>
                    </div>
                    <div class="adm-geo-pane">
                        <div class="adm-geo-pane-head"><span>Districts</span><span id="geo-dist-cnt">0</span></div>
                        <div class="adm-geo-list" id="geo-dist-list"></div>
                    </div>
                    <div class="adm-geo-pane">
                        <div class="adm-geo-pane-head"><span>Upazilas &amp; Terminals</span><span id="geo-upa-cnt">0</span></div>
                        <div class="adm-geo-list" id="geo-upa-list"></div>
                    </div>
                </div>
            `;

            document.getElementById('geo-search').addEventListener('input', e => {
                state.search = e.target.value.trim().toLowerCase();
                this.paintTrees();
            });
            document.getElementById('geo-add-btn').addEventListener('click', () => this.openLocationDrawer());

            await this.fetchAll();
        },

        async fetchAll() {
            try {
                const [sumRes, divRes, distRes, upaRes] = await Promise.all([
                    API.request('/api/tour-planner/locations/summary'),
                    API.request('/api/tour-planner/locations/divisions'),
                    API.request('/api/tour-planner/locations/districts'),
                    API.request('/api/tour-planner/locations/upazilas')
                ]);
                state.divisions = divRes.data || divRes.divisions || [];
                state.districts = distRes.data || distRes.districts || [];
                state.upazilas = upaRes.data || upaRes.upazilas || [];

                if (!state.selectedDiv && state.divisions.length > 0) {
                    state.selectedDiv = state.divisions[0].division_id;
                }
                const matchingDists = state.districts.filter(d => d.division_id === state.selectedDiv);
                if (!state.selectedDist || !matchingDists.some(d => d.district_id === state.selectedDist)) {
                    state.selectedDist = matchingDists[0] ? matchingDists[0].district_id : null;
                }

                const s = sumRes.summary || sumRes.data || {};
                const chip = document.getElementById('geo-summary-chip');
                if (chip) {
                    chip.textContent = `${s.divisions || state.divisions.length} Div • ${s.districts || state.districts.length} Dist • ${s.upazilas || state.upazilas.length} Upazilas`;
                }
                this.paintTrees();
            } catch (err) {
                PortalShell.toast(err.message || 'Failed to load Bangladesh locations', 'error');
            }
        },

        paintTrees() {
            const q = state.search;
            const divs = state.divisions.filter(d => !q || String(d.name_en || '').toLowerCase().includes(q) || String(d.name_bn || '').toLowerCase().includes(q));
            const dists = state.districts.filter(d => (!q ? d.division_id === state.selectedDiv : (String(d.name_en || '').toLowerCase().includes(q) || String(d.name_bn || '').toLowerCase().includes(q))));
            const upas = state.upazilas.filter(u => (!q ? u.district_id === state.selectedDist : (String(u.name_en || '').toLowerCase().includes(q) || String(u.name_bn || '').toLowerCase().includes(q))));

            const divEl = document.getElementById('geo-div-list');
            const distEl = document.getElementById('geo-dist-list');
            const upaEl = document.getElementById('geo-upa-list');
            if (!divEl || !distEl || !upaEl) return;

            document.getElementById('geo-div-cnt').textContent = divs.length;
            document.getElementById('geo-dist-cnt').textContent = dists.length;
            document.getElementById('geo-upa-cnt').textContent = upas.length;

            const pillsEl = document.getElementById('geo-div-pills');
            if (pillsEl) {
                pillsEl.innerHTML = `<button type="button" class="adm-filter-pill ${!q ? '' : 'active'}" data-geo-pill="all">All</button>` +
                    state.divisions.map(d => `<button type="button" class="adm-filter-pill ${!q && d.division_id === state.selectedDiv ? 'active' : ''}" data-geo-pill="${AdminApp.esc(d.division_id)}">${AdminApp.esc(d.name_en)}</button>`).join('');
                pillsEl.querySelectorAll('[data-geo-pill]').forEach(btn => btn.addEventListener('click', () => {
                    const id = btn.dataset.geoPill;
                    state.search = '';
                    const searchInp = document.getElementById('geo-search');
                    if (searchInp) searchInp.value = '';
                    if (id !== 'all') {
                        state.selectedDiv = id;
                        const firstDist = state.districts.find(d => d.division_id === id);
                        state.selectedDist = firstDist ? firstDist.district_id : null;
                    }
                    this.paintTrees();
                }));
            }

            divEl.innerHTML = divs.map(d => `
                <div class="adm-geo-item ${d.division_id === state.selectedDiv ? 'selected' : ''}" data-div="${AdminApp.esc(d.division_id)}">
                    <span>${AdminApp.esc(d.name_en)} <span style="opacity:0.6;font-size:0.7rem;">${AdminApp.esc(d.name_bn || '')}</span></span>
                    <button type="button" class="adm-icon-btn" title="Toggle Active" data-toggle="division:${AdminApp.esc(d.division_id)}">
                        <i class="material-icons">${d.is_active ? 'visibility' : 'visibility_off'}</i>
                    </button>
                </div>
            `).join('') || AdminApp.emptyState('map', 'No divisions match');

            distEl.innerHTML = dists.map(d => `
                <div class="adm-geo-item ${d.district_id === state.selectedDist ? 'selected' : ''}" data-dist="${AdminApp.esc(d.district_id)}">
                    <span>${AdminApp.esc(d.name_en)} <span style="opacity:0.6;font-size:0.7rem;">${AdminApp.esc(d.name_bn || '')}</span></span>
                    <div class="adm-actions-cell">
                        <button type="button" class="adm-icon-btn" data-edit="district:${AdminApp.esc(d.district_id)}" title="Edit"><i class="material-icons">edit</i></button>
                        <button type="button" class="adm-icon-btn" data-toggle="district:${AdminApp.esc(d.district_id)}" title="Toggle Active"><i class="material-icons">${d.is_active ? 'visibility' : 'visibility_off'}</i></button>
                    </div>
                </div>
            `).join('') || AdminApp.emptyState('map', 'Select a division');

            upaEl.innerHTML = upas.map(u => `
                <div class="adm-geo-item">
                    <span>${AdminApp.esc(u.name_en)} <span style="opacity:0.6;font-size:0.7rem;">${AdminApp.esc(u.name_bn || '')}</span></span>
                    <div class="adm-actions-cell">
                        <button type="button" class="adm-icon-btn" data-edit="upazila:${AdminApp.esc(u.upazila_id)}" title="Edit"><i class="material-icons">edit</i></button>
                        <button type="button" class="adm-icon-btn" data-toggle="upazila:${AdminApp.esc(u.upazila_id)}" title="Toggle"><i class="material-icons">${u.is_active ? 'visibility' : 'visibility_off'}</i></button>
                        <button type="button" class="adm-icon-btn danger" data-del="upazila:${AdminApp.esc(u.upazila_id)}" title="Delete"><i class="material-icons">delete</i></button>
                    </div>
                </div>
            `).join('') || AdminApp.emptyState('place', 'Select a district');

            divEl.querySelectorAll('[data-div]').forEach(el => {
                el.addEventListener('click', (e) => {
                    if (e.target.closest('button')) return;
                    state.selectedDiv = el.dataset.div;
                    const firstDist = state.districts.find(d => d.division_id === state.selectedDiv);
                    state.selectedDist = firstDist ? firstDist.district_id : null;
                    this.paintTrees();
                });
            });
            distEl.querySelectorAll('[data-dist]').forEach(el => {
                el.addEventListener('click', (e) => {
                    if (e.target.closest('button')) return;
                    state.selectedDist = el.dataset.dist;
                    this.paintTrees();
                });
            });

            document.querySelectorAll('[data-toggle]').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    const [type, id] = btn.dataset.toggle.split(':');
                    try {
                        await API.request(`/api/tour-planner/locations/${type}/${encodeURIComponent(id)}/status`, { method: 'PATCH' });
                        PortalShell.toast(`${type} visibility updated`, 'success');
                        await this.fetchAll();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            });

            document.querySelectorAll('[data-edit]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const [type, id] = btn.dataset.edit.split(':');
                    const item = type === 'district'
                        ? state.districts.find(d => d.district_id === id)
                        : state.upazilas.find(u => u.upazila_id === id);
                    if (item) this.openLocationDrawer({ type, id, item });
                });
            });

            document.querySelectorAll('[data-del]').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    const [type, id] = btn.dataset.del.split(':');
                    if (!confirm(`Delete ${type} ${id}?`)) return;
                    try {
                        await API.request(`/api/tour-planner/locations/${type}/${encodeURIComponent(id)}`, { method: 'DELETE' });
                        PortalShell.toast('Location deleted', 'success');
                        await this.fetchAll();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            });
        },

        openLocationDrawer(editCfg = null) {
            const isEdit = Boolean(editCfg);
            const item = editCfg ? editCfg.item : {};
            const type = editCfg ? editCfg.type : 'upazila';

            AdminApp.openDrawer({
                title: isEdit ? `Edit ${type}: ${item.name_en}` : 'Add BD Location / Terminal',
                width: 480,
                bodyHtml: `
                    <form id="geo-loc-form" class="adm-form-2">
                        <div class="adm-field">
                            <label class="adm-label">Level</label>
                            <select id="loc-type" class="tug-select" ${isEdit ? 'disabled' : ''}>
                                <option value="upazila" ${type === 'upazila' ? 'selected' : ''}>Upazila</option>
                                <option value="district" ${type === 'district' ? 'selected' : ''}>District</option>
                                <option value="division" ${type === 'division' ? 'selected' : ''}>Division</option>
                            </select>
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Parent</label>
                            <select id="loc-parent" class="tug-select">
                                <optgroup label="Districts">
                                    ${state.districts.map(d => `<option value="${AdminApp.esc(d.district_id)}" ${(item.district_id || state.selectedDist) === d.district_id ? 'selected' : ''}>${AdminApp.esc(d.name_en)}</option>`).join('')}
                                </optgroup>
                                <optgroup label="Divisions">
                                    ${state.divisions.map(d => `<option value="${AdminApp.esc(d.division_id)}" ${item.division_id === d.division_id ? 'selected' : ''}>${AdminApp.esc(d.name_en)}</option>`).join('')}
                                </optgroup>
                            </select>
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">English</label>
                            <input type="text" id="loc-name-en" class="tug-input" required value="${AdminApp.esc(item.name_en || '')}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Bangla</label>
                            <input type="text" id="loc-name-bn" class="tug-input" value="${AdminApp.esc(item.name_bn || '')}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Code</label>
                            <input type="text" id="loc-code" class="tug-input" value="${AdminApp.esc(item.code || '')}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Hub</label>
                            <select id="loc-featured" class="tug-select">
                                <option value="0" ${!item.is_featured ? 'selected' : ''}>Standard</option>
                                <option value="1" ${item.is_featured ? 'selected' : ''}>Hub</option>
                            </select>
                        </div>
                        <div class="adm-field adm-span-full">
                            <label class="adm-label">Notes</label>
                            <textarea id="loc-desc" class="tug-textarea">${AdminApp.esc(item.description || '')}</textarea>
                        </div>
                    </form>
                `,
                footHtml: `
                    <button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button>
                    <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="geo-save-btn">Save Location</button>
                `
            });

            document.getElementById('geo-save-btn').addEventListener('click', async () => {
                const payload = {
                    type: document.getElementById('loc-type').value,
                    parent_id: document.getElementById('loc-parent').value,
                    name_en: document.getElementById('loc-name-en').value.trim(),
                    name_bn: document.getElementById('loc-name-bn').value.trim(),
                    code: document.getElementById('loc-code').value.trim(),
                    is_featured: parseInt(document.getElementById('loc-featured').value, 10),
                    description: document.getElementById('loc-desc').value.trim(),
                    is_active: 1
                };
                if (!payload.name_en) return PortalShell.toast('Location name is required.', 'warn');
                try {
                    if (isEdit) {
                        await API.request(`/api/tour-planner/locations/${type}/${encodeURIComponent(editCfg.id)}`, { method: 'PUT', body: JSON.stringify(payload) });
                    } else {
                        await API.request('/api/tour-planner/locations', { method: 'POST', body: JSON.stringify(payload) });
                    }
                    PortalShell.toast('Location saved to MySQL.', 'success');
                    AdminApp.closeDrawer();
                    await this.fetchAll();
                } catch (err) {
                    PortalShell.toast(err.message, 'error');
                }
            });
        }
    };

    window.AdminLocationsBD = LocationsBD;
})();
