/**
 * TravelUp Global — Page 3: Tour Planner Admin (Curated Experience Engine)
 * Parameterized Catalog Controller bridging Master MySQL Service Tables (hotels, restaurants,
 * activities, attractions, tour_guides, destinations) AND live Planner Slots (tour_planner_inventory)
 * with 1-click "Publish to Planner" synchronization.
 */
(function () {
    'use strict';

    const DOMAIN_TABS = [
        { key: 'destinations', label: 'Destinations', icon: 'public', resource: 'destinations', slots: [] },
        { key: 'accommodation', label: 'Stays & Fresh-up', icon: 'hotel', resource: 'hotels', slots: ['hotel', 'resort', 'cottage', 'villa', 'freshup'] },
        { key: 'dining', label: 'Food & Dining', icon: 'restaurant', resource: 'restaurants', slots: ['breakfast', 'lunch', 'dinner', 'bbq', 'buffet', 'cafe', 'traditionalfood'] },
        { key: 'activities', label: 'Activities & Cruises', icon: 'landscape', resource: 'activities', slots: ['scuba', 'parasailing', 'speedboat', 'trekking', 'lounge'] },
        { key: 'attractions', label: 'Attractions & Permits', icon: 'confirmation_number', resource: 'attractions', slots: ['permit', 'attraction'] },
        { key: 'guide_support', label: 'Guides & Logistics', icon: 'support_agent', resource: 'guides', slots: ['guide', 'honeymoon', 'truck'] }
    ];

    const state = {
        activeDomain: 'accommodation',
        search: '',
        slotFilter: 'all',
        destFilter: 'all',
        slotRows: [],
        masterRows: [],
        destinations: []
    };

    const TourPlannerView = {
        async render(container, opts = {}) {
            if (opts.domain && DOMAIN_TABS.some(t => t.key === opts.domain)) {
                state.activeDomain = opts.domain;
            } else if (opts.domain === 'cargo_logistics') {
                state.activeDomain = 'guide_support';
            }

            const tabCfg = DOMAIN_TABS.find(t => t.key === state.activeDomain) || DOMAIN_TABS[1];

            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title">
                            <span>Tour Planner</span>
                            <span class="tug-badge tug-badge-info">Catalog</span>
                        </h1>
                    </div>
                    <div class="adm-head-actions">
                        <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="tp-tour-add-btn">
                            <i class="material-icons" style="font-size:16px;">add</i> Add
                        </button>
                    </div>
                </div>

                <div class="adm-tabs">
                    ${DOMAIN_TABS.map(t => `
                        <button type="button" class="adm-tab-btn ${t.key === state.activeDomain ? 'active' : ''}" data-tour-tab="${t.key}">
                            <i class="material-icons">${t.icon}</i>${AdminApp.esc(t.label)}
                        </button>
                    `).join('')}
                </div>

                <div id="tour-admin-body"></div>
            `;

            container.querySelectorAll('[data-tour-tab]').forEach(btn => {
                btn.addEventListener('click', () => {
                    state.activeDomain = btn.dataset.tourTab;
                    state.slotFilter = 'all';
                    state.destFilter = 'all';
                    this.render(container);
                });
            });

            document.getElementById('tp-tour-add-btn').addEventListener('click', () => {
                if (state.activeDomain === 'destinations') this.openDestinationDrawer();
                else this.openSlotComponentDrawer();
            });

            await this.loadDomainData();
            if (opts.openNew) {
                if (state.activeDomain === 'destinations') this.openDestinationDrawer();
                else this.openSlotComponentDrawer();
            }
        },

        async loadDomainData() {
            const tabCfg = DOMAIN_TABS.find(t => t.key === state.activeDomain) || DOMAIN_TABS[1];
            try {
                const calls = [
                    API.listResource(tabCfg.resource, { search: state.search }),
                    API.listResource('destinations')
                ];
                if (tabCfg.slots.length > 0) {
                    const invDomain = state.activeDomain === 'guide_support' ? 'all' : state.activeDomain;
                    calls.push(API.getInventoryComponents({ domain_key: invDomain, include_inactive: '1', search: state.search }));
                }

                const [masterRes, destRes, invRes] = await Promise.all(calls);
                state.masterRows = masterRes.rows || [];
                state.destinations = destRes.rows || [];

                if (invRes) {
                    const rawItems = invRes.items || [];
                    state.slotRows = state.activeDomain === 'guide_support'
                        ? rawItems.filter(r => r.domain_key === 'guide_support' || r.domain_key === 'cargo_logistics')
                        : rawItems;
                } else {
                    state.slotRows = [];
                }

                this.paintBody();
            } catch (err) {
                PortalShell.toast(err.message || 'Failed to load domain records', 'error');
            }
        },

        paintBody() {
            const body = document.getElementById('tour-admin-body');
            if (!body) return;
            const tabCfg = DOMAIN_TABS.find(t => t.key === state.activeDomain) || DOMAIN_TABS[1];

            if (state.activeDomain === 'destinations') {
                return this.renderDestinationsTable(body);
            }

            const visibleSlots = state.slotFilter === 'all'
                ? state.slotRows
                : state.slotRows.filter(s => s.slot_key === state.slotFilter);

            body.innerHTML = `
                <div class="adm-search-shell">
                    <div class="adm-search-input-wrap">
                        <i class="material-icons">search</i>
                        <input type="text" id="tour-search-inp" value="${AdminApp.esc(state.search)}" aria-label="Search">
                    </div>
                    <div class="adm-filter-pills" id="tour-slot-pills">
                        <button type="button" class="adm-filter-pill ${state.slotFilter === 'all' ? 'active' : ''}" data-tour-slot="all">All</button>
                        ${tabCfg.slots.map(sk => `
                            <button type="button" class="adm-filter-pill ${state.slotFilter === sk ? 'active' : ''}" data-tour-slot="${sk}">${sk.toUpperCase()}</button>
                        `).join('')}
                    </div>
                    <div class="adm-toolbar-right">
                        <span class="tug-badge tug-badge-success">${visibleSlots.length} Slots</span>
                        <span class="tug-badge tug-badge-info">${state.masterRows.length} Master</span>
                        ${AdminApp.bulkBarHtml('tour_planner_inventory')}
                        <button type="button" class="tug-btn tug-btn-sm" id="tour-add-master-btn">
                            <i class="material-icons" style="font-size:15px;">add</i> Master
                        </button>
                    </div>
                </div>

                <div class="tug-card">
                    <div class="tug-card-head">
                        <div>
                            <h2 class="tug-card-title">Planner Inventory</h2>
                        </div>
                    </div>
                    ${visibleSlots.length === 0 ? AdminApp.emptyState('inventory_2', 'No slots found.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead><tr><th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="tour_planner_inventory" aria-label="Select all"></th><th>Component</th><th>Slot Type</th><th>Destination</th><th>Unit Rate (BDT)</th><th>Live</th><th style="text-align:right;">Actions</th></tr></thead>
                                <tbody>
                                    ${visibleSlots.map(s => `
                                        <tr>
                                            <td><input type="checkbox" class="adm-bulk-row" data-bulk-res="tour_planner_inventory" value="${s.id}" aria-label="Select"></td>
                                            <td>
                                                <div style="display:flex;align-items:center;gap:10px;">
                                                    <img src="${AdminApp.esc(s.img)}" class="adm-thumb" onerror="this.src='images/logo.png'">
                                                    <div>
                                                        <div class="adm-row-title">${AdminApp.esc(s.name)}</div>
                                                        <div class="adm-row-sub">${AdminApp.esc(s.sub)}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td><span class="tug-badge tug-badge-primary">${AdminApp.esc(s.slot_key.toUpperCase())}</span></td>
                                            <td>${AdminApp.esc(s.destination_slug)}</td>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(s.price)}</td>
                                            <td>
                                                <label class="adm-switch">
                                                    <input type="checkbox" ${s.is_active ? 'checked' : ''} data-toggle-inv="${s.id}">
                                                    <span class="adm-switch-track"></span>
                                                </label>
                                            </td>
                                            <td>
                                                <div class="adm-actions-cell">
                                                    <button type="button" class="adm-icon-btn" title="Edit" data-edit-inv="${s.id}"><i class="material-icons">edit</i></button>
                                                    <button type="button" class="adm-icon-btn danger" title="Delete" data-del-inv="${s.id}"><i class="material-icons">delete</i></button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>

                <div class="tug-card">
                    <div class="tug-card-head">
                        <div>
                            <h2 class="tug-card-title">Master Directory (${AdminApp.esc(tabCfg.resource)})</h2>
                        </div>
                    </div>
                    ${this.renderMasterTableHtml(tabCfg.resource, state.masterRows)}
                </div>
            `;

            document.getElementById('tour-search-inp').addEventListener('input', e => {
                state.search = e.target.value;
                clearTimeout(this._deb);
                this._deb = setTimeout(() => this.loadDomainData(), 260);
            });
            body.querySelectorAll('[data-tour-slot]').forEach(btn => btn.addEventListener('click', () => {
                state.slotFilter = btn.dataset.tourSlot;
                this.paintBody();
            }));
            AdminApp.attachBulkTable({ container: body, resource: 'tour_planner_inventory', onDone: () => this.loadDomainData() });
            document.getElementById('tour-add-master-btn').addEventListener('click', () => this.openMasterResourceDrawer(tabCfg.resource));

            body.querySelectorAll('[data-toggle-inv]').forEach(chk => chk.addEventListener('change', async () => {
                await API.toggleInventoryComponent(chk.dataset.toggleInv);
                PortalShell.toast('Component visibility toggled.', 'success');
            }));
            body.querySelectorAll('[data-edit-inv]').forEach(btn => btn.addEventListener('click', () => {
                const row = state.slotRows.find(r => String(r.id) === btn.dataset.editInv);
                if (row) this.openSlotComponentDrawer(row);
            }));
            body.querySelectorAll('[data-del-inv]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete planner component?')) return;
                await API.deleteInventoryComponent(btn.dataset.delInv);
                PortalShell.toast('Component deleted.', 'success');
                await this.loadDomainData();
            }));

            body.querySelectorAll('[data-push-master]').forEach(btn => btn.addEventListener('click', async () => {
                const row = state.masterRows.find(r => String(r.id) === btn.dataset.pushMaster);
                if (row) await this.pushMasterToPlanner(tabCfg.resource, row);
            }));
            body.querySelectorAll('[data-edit-master]').forEach(btn => btn.addEventListener('click', () => {
                const row = state.masterRows.find(r => String(r.id) === btn.dataset.editMaster);
                if (row) this.openMasterResourceDrawer(tabCfg.resource, row);
            }));
            body.querySelectorAll('[data-del-master]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm(`Delete ${tabCfg.resource} record?`)) return;
                await API.deleteResource(tabCfg.resource, btn.dataset.delMaster);
                PortalShell.toast('Master record deleted.', 'success');
                await this.loadDomainData();
            }));
        },

        renderMasterTableHtml(resource, rows) {
            if (!rows || rows.length === 0) return AdminApp.emptyState('folder_open', `No records found in ${resource}.`);
            return `
                <div class="tug-table-wrap">
                    <table class="tug-table adm-table">
                        <thead><tr><th>Title / Name</th><th>Category / Location</th><th>Rate</th><th>Status</th><th style="text-align:right;">Actions</th></tr></thead>
                        <tbody>
                            ${rows.map(r => {
                                const title = r.name_en || r.name || r.full_name || r.title_en || 'Untitled';
                                const sub = r.hotel_type || r.cuisine_type || r.category || r.specialization || r.city || r.address || '';
                                const img = r.cover_image || r.image_url || r.profile_photo || 'images/logo.png';
                                const rate = r.selling_price || r.base_price || r.price_bdt || r.entry_fee_bdt || r.daily_rate || 0;
                                const isUsd = (resource === 'hotels' || resource === 'activities') && !r.price_bdt;
                                const st = r.status || (r.is_active ? 'active' : 'inactive');
                                return `
                                    <tr>
                                        <td>
                                            <div style="display:flex;align-items:center;gap:10px;">
                                                <img src="${AdminApp.esc(img)}" class="adm-thumb" onerror="this.src='images/logo.png'">
                                                <div>
                                                    <div class="adm-row-title">${AdminApp.esc(title)}</div>
                                                    <div class="adm-row-sub">${AdminApp.esc(r.short_desc_en || r.languages || r.opening_hours || '')}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td>${AdminApp.esc(sub || 'Bangladesh')}</td>
                                        <td class="tug-mono" style="font-weight:700;">${rate ? (isUsd ? '$' + rate : AdminApp.fmtTaka(rate)) : 'Free / Varies'}</td>
                                        <td>${AdminApp.badge(st)}</td>
                                        <td>
                                            <div class="adm-actions-cell">
                                                <button type="button" class="tug-btn tug-btn-sm" data-push-master="${r.id}" title="Publish to Trip Planner"><i class="material-icons" style="font-size:14px;">publish</i>Sync</button>
                                                <button type="button" class="adm-icon-btn" data-edit-master="${r.id}"><i class="material-icons">edit</i></button>
                                                <button type="button" class="adm-icon-btn danger" data-del-master="${r.id}"><i class="material-icons">delete</i></button>
                                            </div>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        },

        async pushMasterToPlanner(resource, r) {
            const slotDefault = {
                hotels: 'hotel',
                restaurants: 'lunch',
                activities: 'speedboat',
                attractions: 'permit',
                guides: 'guide'
            }[resource] || 'hotel';

            const dest = state.destinations.find(d => Number(d.id) === Number(r.destination_id));
            const rawPrice = parseFloat(r.price_bdt || r.entry_fee_bdt || r.daily_rate || r.selling_price || r.base_price || 1500);
            // Convert USD master rates cleanly if under 300 USD for hotels
            const normalizedBdt = (resource === 'hotels' && rawPrice > 0 && rawPrice < 500) ? Math.round(rawPrice * 115) : rawPrice;

            try {
                await API.createInventoryComponent({
                    slot_key: slotDefault,
                    domain_key: state.activeDomain,
                    destination_slug: dest ? dest.slug : 'all',
                    name: r.name_en || r.name || r.full_name,
                    sub: r.short_desc_en || r.hotel_type || r.cuisine_type || r.specialization || 'Verified Master Service',
                    price: normalizedBdt,
                    img: r.cover_image || r.image_url || r.profile_photo || 'images/categories/cat_accommodation.png',
                    has_rooms: resource === 'hotels' ? 1 : 0
                });
                PortalShell.toast(`Synced "${r.name_en || r.name}" live into Trip Planner!`, 'success');
                await this.loadDomainData();
            } catch (err) { PortalShell.toast(err.message, 'error'); }
        },

        renderDestinationsTable(body) {
            const destRows = state.destFilter === 'featured'
                ? state.masterRows.filter(d => d.is_featured)
                : state.destFilter === 'active'
                    ? state.masterRows.filter(d => (d.status || 'active') === 'active')
                    : state.masterRows;
            body.innerHTML = `
                <div class="adm-search-shell">
                    <div class="adm-search-input-wrap">
                        <i class="material-icons">search</i>
                        <input type="text" id="dest-search-inp" value="${AdminApp.esc(state.search)}" aria-label="Search">
                    </div>
                    <div class="adm-filter-pills">
                        <button type="button" class="adm-filter-pill ${state.destFilter === 'all' ? 'active' : ''}" data-dest-filter="all">All</button>
                        <button type="button" class="adm-filter-pill ${state.destFilter === 'featured' ? 'active' : ''}" data-dest-filter="featured">Featured</button>
                        <button type="button" class="adm-filter-pill ${state.destFilter === 'active' ? 'active' : ''}" data-dest-filter="active">Active</button>
                    </div>
                    <div class="adm-toolbar-right">
                        <span class="tug-badge tug-badge-primary">${destRows.length} Destinations</span>
                        ${AdminApp.bulkBarHtml('destinations')}
                    </div>
                </div>
                <div class="tug-card">
                    <div class="tug-table-wrap">
                        <table class="tug-table adm-table">
                            <thead><tr><th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="destinations" aria-label="Select all"></th><th>Destination</th><th>Slug &amp; Region</th><th>Est. Base (BDT)</th><th>Duration</th><th>Status</th><th style="text-align:right;">Actions</th></tr></thead>
                            <tbody>
                                ${destRows.map(d => `
                                    <tr>
                                        <td><input type="checkbox" class="adm-bulk-row" data-bulk-res="destinations" value="${d.id}" aria-label="Select"></td>
                                        <td>
                                            <div style="display:flex;align-items:center;gap:10px;">
                                                <img src="${AdminApp.esc(d.image_url)}" class="adm-thumb" onerror="this.src='images/logo.png'">
                                                <div>
                                                    <div class="adm-row-title">${AdminApp.esc(d.name_en)} ${d.is_featured ? '<span class="tug-badge tug-badge-warn">Featured</span>' : ''}</div>
                                                    <div class="adm-row-sub">${AdminApp.esc(d.name_bn || d.short_desc_en || '')}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td><span class="tug-mono">${AdminApp.esc(d.slug)}</span><div class="adm-row-sub">${AdminApp.esc(d.city || '')}, ${AdminApp.esc(d.country || 'Bangladesh')}</div></td>
                                        <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(d.price_bdt)}</td>
                                        <td>${AdminApp.esc(d.average_duration || '3 Days')}</td>
                                        <td>${AdminApp.badge(d.status || 'active')}</td>
                                        <td>
                                            <div class="adm-actions-cell">
                                                <button type="button" class="adm-icon-btn" data-edit-dest="${d.id}"><i class="material-icons">edit</i></button>
                                                <button type="button" class="adm-icon-btn danger" data-del-dest="${d.id}"><i class="material-icons">delete</i></button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            document.getElementById('dest-search-inp').addEventListener('input', e => {
                state.search = e.target.value;
                clearTimeout(this._deb);
                this._deb = setTimeout(() => this.loadDomainData(), 260);
            });
            body.querySelectorAll('[data-dest-filter]').forEach(btn => btn.addEventListener('click', () => {
                state.destFilter = btn.dataset.destFilter;
                this.renderDestinationsTable(body);
            }));
            AdminApp.attachBulkTable({ container: body, resource: 'destinations', onDone: () => this.loadDomainData() });
            body.querySelectorAll('[data-edit-dest]').forEach(btn => btn.addEventListener('click', () => {
                const row = state.masterRows.find(d => String(d.id) === btn.dataset.editDest);
                if (row) this.openDestinationDrawer(row);
            }));
            body.querySelectorAll('[data-del-dest]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete destination?')) return;
                await API.deleteResource('destinations', btn.dataset.delDest);
                PortalShell.toast('Destination deleted.', 'success');
                await this.loadDomainData();
            }));
        },

        openSlotComponentDrawer(row = null) {
            const isEdit = Boolean(row && row.id);
            const tabCfg = DOMAIN_TABS.find(t => t.key === state.activeDomain) || DOMAIN_TABS[1];
            const slots = tabCfg.slots;

            AdminApp.openDrawer({
                title: isEdit ? `Edit Component: ${row.name}` : `New ${tabCfg.label} Component`,
                width: 490,
                bodyHtml: `
                    <div class="adm-form-2">
                        <div class="adm-field">
                            <label class="adm-label">Slot</label>
                            <select id="sc-slot" class="tug-select">
                                ${slots.map(s => `<option value="${s}" ${(row && row.slot_key) === s ? 'selected' : ''}>${s.toUpperCase()}</option>`).join('')}
                            </select>
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Scope</label>
                            <select id="sc-dest" class="tug-select">
                                <option value="all">All</option>
                                ${state.destinations.map(d => `<option value="${AdminApp.esc(d.slug)}" ${(row && row.destination_slug) === d.slug ? 'selected' : ''}>${AdminApp.esc(d.name_en)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="adm-field adm-span-2">
                            <label class="adm-label">Title</label>
                            <input type="text" id="sc-name" class="tug-input" value="${AdminApp.esc((row && row.name) || '')}">
                        </div>
                        <div class="adm-field adm-span-2">
                            <label class="adm-label">Subtitle</label>
                            <input type="text" id="sc-sub" class="tug-input" value="${AdminApp.esc((row && row.sub) || '')}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Rate</label>
                            <div class="adm-input-unit">
                                <input type="number" id="sc-price" value="${(row && row.price) || 1200}">
                                <span class="adm-unit-tag">BDT</span>
                            </div>
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Type</label>
                            <select id="sc-rooms" class="tug-select">
                                <option value="0" ${!(row && row.has_rooms) ? 'selected' : ''}>Unit</option>
                                <option value="1" ${(row && row.has_rooms) ? 'selected' : ''}>Room</option>
                            </select>
                        </div>
                        <div class="adm-field adm-span-2">
                            <label class="adm-label">Image</label>
                            ${AdminApp.uploadFieldHtml('sc-img', (row && row.img) || '')}
                        </div>
                    </div>
                `,
                footHtml: `<button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="sc-save-btn">Save Component</button>`
            });
            AdminApp.bindUploadFields(document.getElementById('adm-drawer-body'));
            document.getElementById('sc-save-btn').addEventListener('click', async () => {
                const slotKey = document.getElementById('sc-slot').value;
                const payload = {
                    slot_key: slotKey,
                    domain_key: slotKey === 'truck' ? 'cargo_logistics' : state.activeDomain,
                    destination_slug: document.getElementById('sc-dest').value,
                    name: document.getElementById('sc-name').value.trim(),
                    sub: document.getElementById('sc-sub').value.trim(),
                    price: parseFloat(document.getElementById('sc-price').value) || 0,
                    has_rooms: parseInt(document.getElementById('sc-rooms').value, 10),
                    img: document.getElementById('sc-img').value.trim() || 'images/categories/cat_accommodation.png'
                };
                if (!payload.name) return PortalShell.toast('Component title is required.', 'warn');
                try {
                    if (isEdit) await API.updateInventoryComponent(row.id, payload);
                    else await API.createInventoryComponent(payload);
                    PortalShell.toast('Component saved live in MySQL.', 'success');
                    AdminApp.closeDrawer();
                    await this.loadDomainData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        },

        openMasterResourceDrawer(resource, row = null) {
            const isEdit = Boolean(row && row.id);
            const nameVal = row ? (row.name_en || row.name || '') : '';
            const priceVal = row ? (row.selling_price || row.price_bdt || row.entry_fee_bdt || row.daily_rate || 1500) : 1500;
            AdminApp.openDrawer({
                title: `${isEdit ? 'Edit' : 'Add'} ${resource.toUpperCase()}`,
                width: 490,
                bodyHtml: `
                    <div class="adm-form-2">
                        <div class="adm-field adm-span-2">
                            <label class="adm-label">Name</label>
                            <input type="text" id="mr-name" class="tug-input" value="${AdminApp.esc(nameVal)}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Destination</label>
                            <select id="mr-dest" class="tug-select">
                                ${state.destinations.map(d => `<option value="${d.id}" ${(row && Number(row.destination_id) === Number(d.id)) ? 'selected' : ''}>${AdminApp.esc(d.name_en)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">${resource === 'hotels' ? 'Price USD' : 'Rate'}</label>
                            <input type="number" id="mr-price" class="tug-input" value="${priceVal}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Category</label>
                            <input type="text" id="mr-cat" class="tug-input" value="${AdminApp.esc((row && (row.hotel_type || row.cuisine_type || row.category || row.specialization)) || '')}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Status</label>
                            <select id="mr-status" class="tug-select">
                                <option value="active" ${(row && row.status) !== 'inactive' ? 'selected' : ''}>Active</option>
                                <option value="inactive" ${(row && row.status) === 'inactive' ? 'selected' : ''}>Inactive</option>
                            </select>
                        </div>
                        <div class="adm-field adm-span-2">
                            <label class="adm-label">Image</label>
                            <input type="text" id="mr-img" class="tug-input" value="${AdminApp.esc((row && (row.cover_image || row.image_url || row.profile_photo)) || '')}">
                        </div>
                    </div>
                `,
                footHtml: `<button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="mr-save-btn">Save ${AdminApp.esc(resource)}</button>`
            });
            document.getElementById('mr-save-btn').addEventListener('click', async () => {
                const name = document.getElementById('mr-name').value.trim();
                const destId = parseInt(document.getElementById('mr-dest').value, 10) || 1;
                const price = parseFloat(document.getElementById('mr-price').value) || 0;
                const cat = document.getElementById('mr-cat').value.trim();
                const status = document.getElementById('mr-status').value;
                const img = document.getElementById('mr-img').value.trim();
                if (!name) return PortalShell.toast('Name is required.', 'warn');

                const payload = { destination_id: destId, status };
                if (resource === 'hotels') {
                    Object.assign(payload, { name_en: name, hotel_type: cat || 'Resort', selling_price: price, base_price: price, cover_image: img, is_active: status === 'active' ? 1 : 0 });
                } else if (resource === 'restaurants') {
                    Object.assign(payload, { name_en: name, cuisine_type: cat || 'Bengali & Seafood', image_url: img, is_active: status === 'active' ? 1 : 0 });
                } else if (resource === 'activities') {
                    Object.assign(payload, { name_en: name, category: cat || 'Adventure', price_bdt: price, image_url: img, is_active: status === 'active' ? 1 : 0 });
                } else if (resource === 'attractions') {
                    Object.assign(payload, { name_en: name, category: cat || 'Attraction', entry_fee_bdt: price, image_url: img });
                } else if (resource === 'guides') {
                    Object.assign(payload, { name, full_name: name, specialization: cat || 'Certified Guide', daily_rate: price, profile_photo: img });
                }

                try {
                    if (isEdit) await API.updateResource(resource, row.id, payload);
                    else await API.createResource(resource, payload);
                    PortalShell.toast(`${resource} record saved.`, 'success');
                    AdminApp.closeDrawer();
                    await this.loadDomainData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        },

        openDestinationDrawer(row = null) {
            const isEdit = Boolean(row && row.id);
            AdminApp.openDrawer({
                title: isEdit ? `Edit Destination: ${row.name_en}` : 'Add Destination Zone',
                width: 500,
                bodyHtml: `
                    <div class="adm-form-2">
                        <div class="adm-field"><label class="adm-label">Name</label><input type="text" id="dd-name" class="tug-input" value="${AdminApp.esc((row && row.name_en) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">Slug</label><input type="text" id="dd-slug" class="tug-input" value="${AdminApp.esc((row && row.slug) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">City</label><input type="text" id="dd-city" class="tug-input" value="${AdminApp.esc((row && row.city) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">Country</label><input type="text" id="dd-country" class="tug-input" value="${AdminApp.esc((row && row.country) || 'Bangladesh')}"></div>
                        <div class="adm-field"><label class="adm-label">Type</label><select id="dd-tt" class="tug-select"><option value="domestic" ${(row && row.travel_type) === 'domestic' ? 'selected' : ''}>Domestic</option><option value="international" ${(row && row.travel_type) === 'international' ? 'selected' : ''}>International</option></select></div>
                        <div class="adm-field"><label class="adm-label">Price BDT</label><input type="number" id="dd-bdt" class="tug-input" value="${(row && row.price_bdt) || 6500}"></div>
                        <div class="adm-field"><label class="adm-label">Duration</label><input type="text" id="dd-dur" class="tug-input" value="${AdminApp.esc((row && row.average_duration) || '3 Days 2 Nights')}"></div>
                        <div class="adm-field"><label class="adm-label">Featured</label><select id="dd-feat" class="tug-select"><option value="1" ${(row && row.is_featured) ? 'selected' : ''}>Featured</option><option value="0" ${!(row && row.is_featured) ? 'selected' : ''}>Standard</option></select></div>
                        <div class="adm-field adm-span-2"><label class="adm-label">Image</label><input type="text" id="dd-img" class="tug-input" value="${AdminApp.esc((row && row.image_url) || '')}"></div>
                        <div class="adm-field adm-span-2"><label class="adm-label">Summary</label><textarea id="dd-desc" class="tug-textarea">${AdminApp.esc((row && row.short_desc_en) || '')}</textarea></div>
                    </div>
                `,
                footHtml: `<button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="dd-save-btn">Save Destination</button>`
            });
            document.getElementById('dd-save-btn').addEventListener('click', async () => {
                const payload = {
                    name_en: document.getElementById('dd-name').value.trim(),
                    slug: document.getElementById('dd-slug').value.trim() || undefined,
                    city: document.getElementById('dd-city').value.trim(),
                    country: document.getElementById('dd-country').value.trim() || 'Bangladesh',
                    travel_type: document.getElementById('dd-tt').value,
                    price_bdt: parseFloat(document.getElementById('dd-bdt').value) || 0,
                    average_duration: document.getElementById('dd-dur').value.trim(),
                    is_featured: parseInt(document.getElementById('dd-feat').value, 10),
                    image_url: document.getElementById('dd-img').value.trim(),
                    short_desc_en: document.getElementById('dd-desc').value.trim(),
                    status: 'active',
                    is_active: 1
                };
                if (!payload.name_en) return PortalShell.toast('Destination name required.', 'warn');
                try {
                    if (isEdit) await API.updateResource('destinations', row.id, payload);
                    else await API.createResource('destinations', payload);
                    PortalShell.toast('Destination saved.', 'success');
                    AdminApp.closeDrawer();
                    await this.loadDomainData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        }
    };

    AdminApp.registerModule('tour-planner', TourPlannerView);
})();
