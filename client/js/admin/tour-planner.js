/**
 * TravelUp Global — Admin Tour Planner (6 Dedicated Single-Table Sub-Pages)
 * Zero "Master vs Inventory" duplication; guided 3-step entry synced 1-to-1 with Public Tour Planner.
 */
(function () {
    'use strict';

    const SUBPAGE_CFG = {
        destinations: {
            title: 'Destinations',
            icon: 'public',
            slots: [],
            steps: ['1. Place', '2. Rate & Photo']
        },
        accommodation: {
            title: 'Stays & Fresh-up',
            icon: 'hotel',
            slots: ['hotel', 'resort', 'cottage', 'villa', 'freshup'],
            defaultImg: 'images/subcategories/sub_acc_hotel.png',
            hasRooms: true,
            steps: ['1. Place & Type', '2. Name & Rate', '3. Photo & Save']
        },
        dining: {
            title: 'Food & Dining',
            icon: 'restaurant',
            slots: ['breakfast', 'lunch', 'dinner', 'bbq', 'buffet', 'cafe', 'traditionalfood'],
            defaultImg: 'images/categories/cat_food.png',
            hasRooms: false,
            steps: ['1. Place & Meal', '2. Menu & Rate', '3. Photo & Save']
        },
        activities: {
            title: 'Activities',
            icon: 'surfing',
            slots: ['scuba', 'parasailing', 'speedboat', 'trekking', 'lounge'],
            defaultImg: 'images/subcategories/sub_act_parasailing.png',
            hasRooms: false,
            steps: ['1. Place & Activity', '2. Name & Rate', '3. Photo & Save']
        },
        attractions: {
            title: 'Attractions',
            icon: 'confirmation_number',
            slots: ['attraction', 'permit'],
            defaultImg: 'images/subcategories/sub_att_waterfalls.png',
            hasRooms: false,
            steps: ['1. Place & Spot', '2. Entry & Fee', '3. Photo & Save']
        },
        guide_support: {
            title: 'Guides & Add-ons',
            icon: 'support_agent',
            slots: ['guide', 'honeymoon'],
            defaultImg: 'images/categories/cat_guide.png',
            hasRooms: false,
            steps: ['1. Place & Type', '2. Service & Rate', '3. Photo & Save']
        }
    };

    const CANON_DESTS = [
        { slug: 'coxsbazar', label: "Cox's Bazar" },
        { slug: 'saintmartin', label: 'Saint Martin' },
        { slug: 'sajek', label: 'Sajek Valley' },
        { slug: 'sylhet', label: 'Sylhet' },
        { slug: 'sreemangal', label: 'Sreemangal' },
        { slug: 'bandarban', label: 'Bandarban' },
        { slug: 'sundarbans', label: 'Sundarbans' },
        { slug: 'all', label: 'All' }
    ];

    function toCanonicalSlug(raw) {
        const s = String(raw || '').trim().toLowerCase();
        if (!s || s === 'all') return 'all';
        if (s.includes('cox')) return 'coxsbazar';
        if (s.includes('saint') || s.includes('martin')) return 'saintmartin';
        if (s.includes('sajek')) return 'sajek';
        if (s.includes('sreemangal')) return 'sreemangal';
        if (s.includes('sylhet')) return 'sylhet';
        if (s.includes('bandarban') || s.includes('nilgiri')) return 'bandarban';
        if (s.includes('sundarban')) return 'sundarbans';
        return s;
    }

    const state = {
        subPage: 'accommodation',
        search: '',
        slotFilter: 'all',
        destFilter: 'all',
        rows: [],
        destRows: [],
        destinations: CANON_DESTS,
        wizardOpen: false,
        wizardStep: 1,
        editId: null,
        draft: null
    };

    function freshDraft(subPage) {
        const cfg = SUBPAGE_CFG[subPage] || SUBPAGE_CFG.accommodation;
        if (subPage === 'destinations') {
            return {
                name_en: '',
                slug: '',
                city: '',
                country: 'Bangladesh',
                travel_type: 'domestic',
                price_bdt: 9500,
                average_duration: '3 Days 2 Nights',
                is_featured: 1,
                image_url: 'images/subcategories/sub_att_beaches.png'
            };
        }
        return {
            destination_slug: 'coxsbazar',
            slot_key: cfg.slots[0] || 'hotel',
            domain_key: subPage,
            name: '',
            sub: '',
            price: 2500,
            has_rooms: cfg.hasRooms ? 1 : 0,
            img: cfg.defaultImg || 'images/categories/cat_accommodation.png'
        };
    }

    const TourPlannerView = {
        async render(container, opts = {}) {
            const targetSub = opts.subPage || opts.domain;
            if (targetSub && SUBPAGE_CFG[targetSub]) {
                if (state.subPage !== targetSub) {
                    state.wizardOpen = false;
                    state.slotFilter = 'all';
                    state.destFilter = 'all';
                    state.search = '';
                }
                state.subPage = targetSub;
            } else if (targetSub === 'cargo_logistics') {
                state.subPage = 'guide_support';
            }

            if (opts.openNew) {
                state.wizardOpen = true;
                state.wizardStep = 1;
                state.editId = null;
                state.draft = freshDraft(state.subPage);
            }

            this.container = container;
            await this.loadData();
        },

        async loadData() {
            try {
                const destRes = await API.listResource('destinations');
                state.destRows = destRes.rows || [];
                const merged = [...CANON_DESTS];
                state.destRows.forEach(d => {
                    const sl = toCanonicalSlug(d.slug || d.name_en);
                    if (sl && !merged.some(x => x.slug === sl)) {
                        merged.push({ slug: sl, label: d.name_en });
                    }
                });
                state.destinations = merged;

                if (state.subPage !== 'destinations') {
                    const invDomain = state.subPage === 'guide_support' ? 'all' : state.subPage;
                    const invRes = await API.getInventoryComponents({ domain_key: invDomain, include_inactive: '1' });
                    const raw = invRes.items || [];
                    const cfg = SUBPAGE_CFG[state.subPage];
                    state.rows = raw.filter(r => cfg.slots.includes(r.slot_key));
                }

                this.paint();
            } catch (err) {
                PortalShell.toast(err.message || 'Load failed', 'error');
            }
        },

        paint() {
            const container = this.container;
            if (!container) return;
            const cfg = SUBPAGE_CFG[state.subPage] || SUBPAGE_CFG.accommodation;

            if (state.subPage === 'destinations') {
                this.paintDestinations(container, cfg);
                return;
            }

            const q = state.search.trim().toLowerCase();
            const list = state.rows.filter(r => {
                if (state.slotFilter !== 'all' && r.slot_key !== state.slotFilter) return false;
                if (state.destFilter !== 'all' && toCanonicalSlug(r.destination_slug) !== state.destFilter && r.destination_slug !== 'all') return false;
                if (!q) return true;
                return `${r.name} ${r.sub} ${r.slot_key} ${r.destination_slug}`.toLowerCase().includes(q);
            });

            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title">
                            <span>${AdminApp.esc(cfg.title)}</span>
                            <span class="tug-badge tug-badge-info">${state.rows.length}</span>
                        </h1>
                    </div>
                    <div class="adm-head-actions">
                        <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="tp-tour-add-btn">
                            <i class="material-icons" style="font-size:16px;">${state.wizardOpen ? 'close' : 'add'}</i>
                            ${state.wizardOpen ? 'Close' : 'Add'}
                        </button>
                    </div>
                </div>

                ${state.wizardOpen ? this.renderServiceWizardHtml(cfg) : ''}

                <div class="adm-search-shell">
                    <div class="adm-search-input-wrap">
                        <i class="material-icons">search</i>
                        <input type="text" id="tour-search-inp" value="${AdminApp.esc(state.search)}" aria-label="Search">
                    </div>
                    <select id="tour-dest-filter" class="tug-select adm-select-sm" style="width:auto;min-width:130px;">
                        <option value="all" ${state.destFilter === 'all' ? 'selected' : ''}>All Destinations</option>
                        ${state.destinations.filter(d => d.slug !== 'all').map(d => `<option value="${AdminApp.esc(d.slug)}" ${state.destFilter === d.slug ? 'selected' : ''}>${AdminApp.esc(d.label)}</option>`).join('')}
                    </select>
                    <div class="adm-filter-pills">
                        <button type="button" class="adm-filter-pill ${state.slotFilter === 'all' ? 'active' : ''}" data-tour-slot="all">All</button>
                        ${cfg.slots.map(sk => `<button type="button" class="adm-filter-pill ${state.slotFilter === sk ? 'active' : ''}" data-tour-slot="${sk}">${sk.toUpperCase()}</button>`).join('')}
                    </div>
                    <div class="adm-toolbar-right">
                        <span class="tug-badge tug-badge-success">${list.length} / ${state.rows.length}</span>
                        ${AdminApp.bulkBarHtml('tour_planner_inventory')}
                    </div>
                </div>

                <div class="tug-card">
                    ${list.length === 0 ? AdminApp.emptyState(cfg.icon, 'No items match.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead>
                                    <tr>
                                        <th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="tour_planner_inventory" aria-label="Select all"></th>
                                        <th>Name</th>
                                        <th>Type</th>
                                        <th>Destination</th>
                                        <th>Rate</th>
                                        <th>Live</th>
                                        <th style="text-align:right;">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${list.map(s => `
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
                                            <td><span class="tug-badge tug-badge-primary">${AdminApp.esc(String(s.slot_key).toUpperCase())}</span></td>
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
                                                    <button type="button" class="adm-icon-btn" data-edit-inv="${s.id}"><i class="material-icons">edit</i></button>
                                                    <button type="button" class="adm-icon-btn danger" data-del-inv="${s.id}"><i class="material-icons">delete</i></button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>
            `;

            this.bindServiceEvents(container, cfg);
        },

        renderServiceWizardHtml(cfg) {
            const d = state.draft || freshDraft(state.subPage);
            const step = state.wizardStep;

            let stepHtml = '';
            if (step === 1) {
                stepHtml = `
                    <div class="adm-form-2" style="margin-bottom:12px;">
                        <div class="adm-field">
                            <label class="adm-label">Destination</label>
                            <select id="tw-dest" class="tug-select">
                                ${state.destinations.map(ds => `<option value="${AdminApp.esc(ds.slug)}" ${toCanonicalSlug(d.destination_slug) === ds.slug ? 'selected' : ''}>${AdminApp.esc(ds.label)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Type</label>
                            <div class="adm-choice-grid">
                                ${cfg.slots.map(sk => `
                                    <button type="button" class="adm-choice-btn ${d.slot_key === sk ? 'active' : ''}" data-tw-slot="${sk}">${sk.toUpperCase()}</button>
                                `).join('')}
                            </div>
                        </div>
                    </div>
                `;
            } else if (step === 2) {
                stepHtml = `
                    <div class="adm-form-2">
                        <div class="adm-field">
                            <label class="adm-label">Name</label>
                            <input type="text" id="tw-name" class="tug-input" value="${AdminApp.esc(d.name)}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Rate</label>
                            <div class="adm-input-unit">
                                <input type="number" id="tw-price" value="${d.price}">
                                <span class="adm-unit-tag">BDT</span>
                            </div>
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Area / Note</label>
                            <input type="text" id="tw-sub" class="tug-input" value="${AdminApp.esc(d.sub)}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Charge</label>
                            <select id="tw-rooms" class="tug-select">
                                <option value="0" ${!d.has_rooms ? 'selected' : ''}>Unit</option>
                                <option value="1" ${d.has_rooms ? 'selected' : ''}>Room</option>
                            </select>
                        </div>
                    </div>
                `;
            } else {
                stepHtml = `
                    <div class="adm-form-2">
                        <div class="adm-field adm-span-2">
                            <label class="adm-label">Photo</label>
                            ${AdminApp.uploadFieldHtml('tw-img', d.img)}
                        </div>
                    </div>
                `;
            }

            return `
                <div class="adm-wizard" id="tour-wizard">
                    <div class="adm-wizard-head">
                        <div class="adm-step-bar">
                            ${cfg.steps.map((lbl, i) => {
                                const n = i + 1;
                                const cls = step === n ? 'active' : step > n ? 'done' : '';
                                return `<button type="button" class="adm-step-pill ${cls}" data-tw-jump="${n}">${AdminApp.esc(lbl)}</button>`;
                            }).join('')}
                        </div>
                        <span class="tug-badge">${AdminApp.esc(String(d.slot_key).toUpperCase())} • ${AdminApp.esc(d.destination_slug)}</span>
                    </div>
                    ${stepHtml}
                    <div class="adm-wizard-foot">
                        <div>
                            ${step > 1 ? `<button type="button" class="tug-btn tug-btn-sm" id="tw-prev">Back</button>` : `<button type="button" class="tug-btn tug-btn-sm" id="tw-cancel">Cancel</button>`}
                        </div>
                        <div style="display:flex;gap:8px;">
                            ${step < 3 ? `<button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="tw-next">Next</button>` : `<button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="tw-save">Save</button>`}
                        </div>
                    </div>
                </div>
            `;
        },

        syncServiceInputs() {
            const d = state.draft;
            if (!d) return;
            const g = id => document.getElementById(id);
            if (g('tw-dest')) d.destination_slug = g('tw-dest').value;
            if (g('tw-name')) d.name = g('tw-name').value.trim();
            if (g('tw-price')) d.price = parseFloat(g('tw-price').value) || 0;
            if (g('tw-sub')) d.sub = g('tw-sub').value.trim();
            if (g('tw-rooms')) d.has_rooms = parseInt(g('tw-rooms').value, 10) || 0;
            if (g('tw-img')) d.img = g('tw-img').value.trim();
        },

        bindServiceEvents(container, cfg) {
            document.getElementById('tp-tour-add-btn').addEventListener('click', () => {
                if (state.wizardOpen) {
                    state.wizardOpen = false;
                    state.editId = null;
                } else {
                    state.wizardOpen = true;
                    state.wizardStep = 1;
                    state.editId = null;
                    state.draft = freshDraft(state.subPage);
                }
                this.paint();
            });

            if (state.wizardOpen) {
                const wiz = document.getElementById('tour-wizard');
                if (wiz) AdminApp.bindUploadFields(wiz);
                container.querySelectorAll('[data-tw-slot]').forEach(btn => btn.addEventListener('click', () => {
                    this.syncServiceInputs();
                    state.draft.slot_key = btn.dataset.twSlot;
                    state.draft.has_rooms = (cfg.hasRooms && btn.dataset.twSlot !== 'freshup') ? 1 : 0;
                    this.paint();
                }));
                container.querySelectorAll('[data-tw-jump]').forEach(btn => btn.addEventListener('click', () => {
                    const target = parseInt(btn.dataset.twJump, 10);
                    this.syncServiceInputs();
                    if (target > 2 && (!state.draft.name || state.draft.price <= 0)) {
                        return PortalShell.toast('Name and Rate required.', 'warn');
                    }
                    state.wizardStep = target;
                    this.paint();
                }));
                const prev = document.getElementById('tw-prev');
                if (prev) prev.addEventListener('click', () => { this.syncServiceInputs(); state.wizardStep = Math.max(1, state.wizardStep - 1); this.paint(); });
                const cancel = document.getElementById('tw-cancel');
                if (cancel) cancel.addEventListener('click', () => { state.wizardOpen = false; state.editId = null; this.paint(); });
                const next = document.getElementById('tw-next');
                if (next) next.addEventListener('click', () => {
                    this.syncServiceInputs();
                    if (state.wizardStep === 2 && (!state.draft.name || state.draft.price <= 0)) {
                        return PortalShell.toast('Name and valid Rate are required.', 'warn');
                    }
                    state.wizardStep = Math.min(3, state.wizardStep + 1);
                    this.paint();
                });
                const save = document.getElementById('tw-save');
                if (save) save.addEventListener('click', async () => {
                    this.syncServiceInputs();
                    const d = state.draft;
                    if (!d.name) return PortalShell.toast('Name is required.', 'warn');
                    const payload = {
                        slot_key: d.slot_key,
                        domain_key: state.subPage,
                        destination_slug: toCanonicalSlug(d.destination_slug),
                        name: d.name,
                        sub: d.sub || `${d.slot_key.toUpperCase()} • ${d.destination_slug}`,
                        price: d.price,
                        has_rooms: d.has_rooms,
                        img: d.img || cfg.defaultImg
                    };
                    try {
                        if (state.editId) await API.updateInventoryComponent(state.editId, payload);
                        else await API.createInventoryComponent(payload);
                        PortalShell.toast('Saved cleanly to MySQL.', 'success');
                        state.wizardOpen = false;
                        state.editId = null;
                        await this.loadData();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            }

            const sInp = document.getElementById('tour-search-inp');
            if (sInp) {
                sInp.addEventListener('input', e => {
                    state.search = e.target.value;
                    this.paint();
                    const el = document.getElementById('tour-search-inp');
                    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
                });
            }
            const df = document.getElementById('tour-dest-filter');
            if (df) df.addEventListener('change', e => { state.destFilter = e.target.value; this.paint(); });
            container.querySelectorAll('[data-tour-slot]').forEach(btn => btn.addEventListener('click', () => { state.slotFilter = btn.dataset.tourSlot; this.paint(); }));
            container.querySelectorAll('[data-toggle-inv]').forEach(chk => chk.addEventListener('change', async () => {
                await API.toggleInventoryComponent(chk.dataset.toggleInv);
                PortalShell.toast('Updated.', 'success');
            }));
            container.querySelectorAll('[data-edit-inv]').forEach(btn => btn.addEventListener('click', () => {
                const row = state.rows.find(r => String(r.id) === btn.dataset.editInv);
                if (!row) return;
                state.editId = row.id;
                state.wizardOpen = true;
                state.wizardStep = 1;
                state.draft = {
                    destination_slug: toCanonicalSlug(row.destination_slug || 'coxsbazar'),
                    slot_key: row.slot_key || cfg.slots[0],
                    domain_key: state.subPage,
                    name: row.name || '',
                    sub: row.sub || '',
                    price: parseFloat(row.price) || 1000,
                    has_rooms: row.has_rooms ? 1 : 0,
                    img: row.img || cfg.defaultImg
                };
                this.paint();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }));
            container.querySelectorAll('[data-del-inv]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete item?')) return;
                await API.deleteInventoryComponent(btn.dataset.delInv);
                PortalShell.toast('Deleted.', 'success');
                await this.loadData();
            }));

            AdminApp.attachBulkTable({ container, resource: 'tour_planner_inventory', onDone: () => this.loadData() });
        },

        paintDestinations(container, cfg) {
            const q = state.search.trim().toLowerCase();
            const list = state.destRows.filter(d => {
                if (state.slotFilter === 'featured' && !d.is_featured) return false;
                if (state.slotFilter === 'domestic' && d.travel_type !== 'domestic' && d.country !== 'Bangladesh') return false;
                if (state.slotFilter === 'international' && (d.travel_type === 'domestic' || d.country === 'Bangladesh')) return false;
                if (!q) return true;
                return `${d.name_en} ${d.slug} ${d.city} ${d.country}`.toLowerCase().includes(q);
            });
            const d = state.draft || freshDraft('destinations');

            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title"><span>Destinations</span> <span class="tug-badge tug-badge-primary">${state.destRows.length}</span></h1>
                    </div>
                    <div class="adm-head-actions">
                        <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="dest-toggle-wiz">
                            <i class="material-icons" style="font-size:16px;">${state.wizardOpen ? 'close' : 'add'}</i>
                            ${state.wizardOpen ? 'Close' : 'Add'}
                        </button>
                    </div>
                </div>

                ${state.wizardOpen ? `
                    <div class="adm-wizard" id="dest-wizard">
                        <div class="adm-wizard-head">
                            <div class="adm-step-bar">
                                <button type="button" class="adm-step-pill ${state.wizardStep === 1 ? 'active' : 'done'}" data-dw-step="1">1. Place</button>
                                <button type="button" class="adm-step-pill ${state.wizardStep === 2 ? 'active' : ''}" data-dw-step="2">2. Rate &amp; Photo</button>
                            </div>
                            <span class="tug-badge">${state.editId ? 'Edit' : 'New'}</span>
                        </div>
                        ${state.wizardStep === 1 ? `
                            <div class="adm-form-2">
                                <div class="adm-field"><label class="adm-label">Name</label><input type="text" id="dd-name" class="tug-input" value="${AdminApp.esc(d.name_en)}"></div>
                                <div class="adm-field"><label class="adm-label">Slug</label><input type="text" id="dd-slug" class="tug-input" value="${AdminApp.esc(d.slug)}"></div>
                                <div class="adm-field"><label class="adm-label">City</label><input type="text" id="dd-city" class="tug-input" value="${AdminApp.esc(d.city)}"></div>
                                <div class="adm-field"><label class="adm-label">Country</label><input type="text" id="dd-country" class="tug-input" value="${AdminApp.esc(d.country)}"></div>
                            </div>
                        ` : `
                            <div class="adm-form-2">
                                <div class="adm-field"><label class="adm-label">Fare BDT</label><input type="number" id="dd-bdt" class="tug-input" value="${d.price_bdt}"></div>
                                <div class="adm-field"><label class="adm-label">Duration</label><input type="text" id="dd-dur" class="tug-input" value="${AdminApp.esc(d.average_duration)}"></div>
                                <div class="adm-field"><label class="adm-label">Type</label><select id="dd-tt" class="tug-select"><option value="domestic" ${d.travel_type === 'domestic' ? 'selected' : ''}>Domestic</option><option value="international" ${d.travel_type === 'international' ? 'selected' : ''}>International</option></select></div>
                                <div class="adm-field"><label class="adm-label">Featured</label><select id="dd-feat" class="tug-select"><option value="1" ${d.is_featured ? 'selected' : ''}>Yes</option><option value="0" ${!d.is_featured ? 'selected' : ''}>No</option></select></div>
                                <div class="adm-field adm-span-2"><label class="adm-label">Photo</label>${AdminApp.uploadFieldHtml('dd-img', d.image_url)}</div>
                            </div>
                        `}
                        <div class="adm-wizard-foot">
                            <button type="button" class="tug-btn tug-btn-sm" id="dw-back">${state.wizardStep === 2 ? 'Back' : 'Cancel'}</button>
                            ${state.wizardStep === 1 ? `<button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="dw-next">Next</button>` : `<button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="dw-save">Save</button>`}
                        </div>
                    </div>
                ` : ''}

                <div class="adm-search-shell">
                    <div class="adm-search-input-wrap">
                        <i class="material-icons">search</i>
                        <input type="text" id="dest-search-inp" value="${AdminApp.esc(state.search)}" aria-label="Search">
                    </div>
                    <div class="adm-filter-pills">
                        ${['all', 'featured', 'domestic', 'international'].map(f => `<button type="button" class="adm-filter-pill ${state.slotFilter === f ? 'active' : ''}" data-dest-f="${f}">${f.charAt(0).toUpperCase() + f.slice(1)}</button>`).join('')}
                    </div>
                    <div class="adm-toolbar-right">
                        <span class="tug-badge tug-badge-primary">${list.length} / ${state.destRows.length}</span>
                        ${AdminApp.bulkBarHtml('destinations')}
                    </div>
                </div>

                <div class="tug-card">
                    <div class="tug-table-wrap">
                        <table class="tug-table adm-table">
                            <thead><tr><th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="destinations" aria-label="Select all"></th><th>Name</th><th>Slug</th><th>Region</th><th>Fare BDT</th><th>Status</th><th style="text-align:right;">Actions</th></tr></thead>
                            <tbody>
                                ${list.map(row => `
                                    <tr>
                                        <td><input type="checkbox" class="adm-bulk-row" data-bulk-res="destinations" value="${row.id}" aria-label="Select"></td>
                                        <td>
                                            <div style="display:flex;align-items:center;gap:10px;">
                                                <img src="${AdminApp.esc(row.image_url)}" class="adm-thumb" onerror="this.src='images/logo.png'">
                                                <div><div class="adm-row-title">${AdminApp.esc(row.name_en)}</div></div>
                                            </div>
                                        </td>
                                        <td class="tug-mono">${AdminApp.esc(row.slug || '')}</td>
                                        <td>${AdminApp.esc(row.city || '')}, ${AdminApp.esc(row.country || 'Bangladesh')}</td>
                                        <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(row.price_bdt)}</td>
                                        <td>${AdminApp.badge(row.status || 'active')}</td>
                                        <td>
                                            <div class="adm-actions-cell">
                                                <button type="button" class="adm-icon-btn" data-edit-dest="${row.id}"><i class="material-icons">edit</i></button>
                                                <button type="button" class="adm-icon-btn danger" data-del-dest="${row.id}"><i class="material-icons">delete</i></button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            const syncDest = () => {
                const g = id => document.getElementById(id);
                if (g('dd-name')) state.draft.name_en = g('dd-name').value.trim();
                if (g('dd-slug')) state.draft.slug = g('dd-slug').value.trim();
                if (g('dd-city')) state.draft.city = g('dd-city').value.trim();
                if (g('dd-country')) state.draft.country = g('dd-country').value.trim();
                if (g('dd-bdt')) state.draft.price_bdt = parseFloat(g('dd-bdt').value) || 0;
                if (g('dd-dur')) state.draft.average_duration = g('dd-dur').value.trim();
                if (g('dd-tt')) state.draft.travel_type = g('dd-tt').value;
                if (g('dd-feat')) state.draft.is_featured = parseInt(g('dd-feat').value, 10);
                if (g('dd-img')) state.draft.image_url = g('dd-img').value.trim();
            };

            document.getElementById('dest-toggle-wiz').addEventListener('click', () => {
                state.wizardOpen = !state.wizardOpen;
                state.wizardStep = 1;
                state.editId = null;
                state.draft = freshDraft('destinations');
                this.paint();
            });
            if (state.wizardOpen) {
                const dw = document.getElementById('dest-wizard');
                if (dw) AdminApp.bindUploadFields(dw);
                container.querySelectorAll('[data-dw-step]').forEach(b => b.addEventListener('click', () => { syncDest(); state.wizardStep = parseInt(b.dataset.dwStep, 10); this.paint(); }));
                document.getElementById('dw-back').addEventListener('click', () => {
                    syncDest();
                    if (state.wizardStep === 2) { state.wizardStep = 1; this.paint(); }
                    else { state.wizardOpen = false; state.editId = null; this.paint(); }
                });
                const nxt = document.getElementById('dw-next');
                if (nxt) nxt.addEventListener('click', () => { syncDest(); if (!state.draft.name_en) return PortalShell.toast('Name required.', 'warn'); state.wizardStep = 2; this.paint(); });
                const sv = document.getElementById('dw-save');
                if (sv) sv.addEventListener('click', async () => {
                    syncDest();
                    const payload = { ...state.draft, status: 'active', is_active: 1 };
                    try {
                        if (state.editId) await API.updateResource('destinations', state.editId, payload);
                        else await API.createResource('destinations', payload);
                        PortalShell.toast('Saved.', 'success');
                        state.wizardOpen = false;
                        state.editId = null;
                        await this.loadData();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            }

            document.getElementById('dest-search-inp').addEventListener('input', e => {
                state.search = e.target.value;
                this.paint();
                const el = document.getElementById('dest-search-inp');
                if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
            });
            container.querySelectorAll('[data-dest-f]').forEach(b => b.addEventListener('click', () => { state.slotFilter = b.dataset.destF; this.paint(); }));
            container.querySelectorAll('[data-edit-dest]').forEach(btn => btn.addEventListener('click', () => {
                const r = state.destRows.find(x => String(x.id) === btn.dataset.editDest);
                if (!r) return;
                state.editId = r.id;
                state.wizardOpen = true;
                state.wizardStep = 1;
                state.draft = {
                    name_en: r.name_en || '',
                    slug: r.slug || '',
                    city: r.city || '',
                    country: r.country || 'Bangladesh',
                    travel_type: r.travel_type || 'domestic',
                    price_bdt: parseFloat(r.price_bdt) || 6500,
                    average_duration: r.average_duration || '3 Days 2 Nights',
                    is_featured: r.is_featured ? 1 : 0,
                    image_url: r.image_url || 'images/subcategories/sub_att_beaches.png'
                };
                this.paint();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }));
            container.querySelectorAll('[data-del-dest]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete destination?')) return;
                await API.deleteResource('destinations', btn.dataset.delDest);
                PortalShell.toast('Deleted.', 'success');
                await this.loadData();
            }));
            AdminApp.attachBulkTable({ container, resource: 'destinations', onDone: () => this.loadData() });
        }
    };

    AdminApp.registerModule('tour-planner', TourPlannerView);
})();
