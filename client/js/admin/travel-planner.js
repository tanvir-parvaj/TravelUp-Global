/**
 * TravelUp Global — Admin Travel Planner (6 Dedicated Stage Sub-Pages)
 * Zero duplicate tables, zero duplicate fields, guided 3-step validation matching Public Travel Planner 1-to-1.
 */
(function () {
    'use strict';

    const STAGE_CFG = {
        'first-mile': {
            title: '1. First-Mile',
            icon: 'hail',
            modes: ['cng', 'taxi'],
            hasSchedule: false,
            hasSeatsGrid: false,
            defaultFrom: 'Local Upazila Hub',
            defaultTo: 'Main Bus Terminal',
            defaultPhoto: 'images/subcategories/sub_transit_taxi.png',
            steps: ['1. Route', '2. Ride', '3. Save']
        },
        intercity: {
            title: '2. Intercity',
            icon: 'directions_bus',
            modes: ['bus', 'train', 'flight', 'launch'],
            hasSchedule: true,
            hasSeatsGrid: true,
            defaultFrom: 'Dhaka Terminal / DAC',
            defaultTo: "Cox's Bazar / Destination",
            defaultPhoto: 'images/operators/bus_ena.png',
            steps: ['1. Corridor', '2. Fleet', '3. Schedule & Seats']
        },
        shuttle: {
            title: '3. Shuttle',
            icon: 'airport_shuttle',
            modes: ['microbus'],
            hasSchedule: false,
            hasSeatsGrid: false,
            defaultFrom: 'Airport / Station',
            defaultTo: 'Hotel / Terminal',
            defaultPhoto: 'images/subcategories/sub_transit_vancar.png',
            steps: ['1. Route', '2. Van', '3. Save']
        },
        'last-mile': {
            title: '4. Last-Mile',
            icon: 'terrain',
            modes: ['jeep', 'cng'],
            hasSchedule: false,
            hasSeatsGrid: false,
            defaultFrom: 'District Hub',
            defaultTo: 'Resort / Valley Spot',
            defaultPhoto: 'images/subcategories/sub_act_trekking.png',
            steps: ['1. Hub & Spot', '2. Vehicle', '3. Save']
        },
        cargo: {
            title: '5. Cargo',
            icon: 'local_shipping',
            modes: ['truck'],
            hasSchedule: false,
            hasSeatsGrid: false,
            defaultFrom: 'Origin Address',
            defaultTo: 'Destination Point',
            defaultPhoto: 'images/categories/cat_cargo.png',
            steps: ['1. Corridor', '2. Truck', '3. Save']
        },
        operators: {
            title: 'Operators & Sync',
            icon: 'sync_alt',
            modes: []
        }
    };

    const MODE_ICONS = {
        cng: 'electric_rickshaw',
        taxi: 'local_taxi',
        bus: 'directions_bus',
        train: 'train',
        flight: 'flight',
        launch: 'directions_boat',
        microbus: 'airport_shuttle',
        jeep: 'terrain',
        truck: 'local_shipping'
    };

    const CANON_DESTS = [
        { slug: 'all', label: 'All' },
        { slug: 'coxsbazar', label: "Cox's Bazar" },
        { slug: 'saintmartin', label: 'Saint Martin' },
        { slug: 'sajek', label: 'Sajek Valley' },
        { slug: 'sylhet', label: 'Sylhet' },
        { slug: 'sreemangal', label: 'Sreemangal' },
        { slug: 'bandarban', label: 'Bandarban' },
        { slug: 'sundarbans', label: 'Sundarbans' }
    ];

    const state = {
        subPage: 'intercity',
        opsTab: 'operators',
        search: '',
        modeFilter: 'all',
        fleet: [],
        operators: [],
        destinations: CANON_DESTS,
        wizardOpen: false,
        wizardStep: 1,
        editId: null,
        draft: null,
        excelFile: null,
        excelPreviewRows: []
    };

    function freshDraft(stageKey) {
        const cfg = STAGE_CFG[stageKey] || STAGE_CFG.intercity;
        return {
            linkedDestination: 'coxsbazar',
            from: cfg.defaultFrom || 'Dhaka',
            to: cfg.defaultTo || "Cox's Bazar",
            operator: (state.operators[0] && state.operators[0].name) || 'Ena Transport',
            modeType: cfg.modes[0] || 'bus',
            name: '',
            specs: cfg.hasSchedule ? 'AC Chair' : 'Standard',
            regNo: '',
            fare: stageKey === 'first-mile' ? 350 : stageKey === 'cargo' ? 5200 : stageKey === 'last-mile' ? 6000 : 1200,
            depTime: '10:30 PM',
            arrTime: '06:30 AM',
            duration: cfg.hasSchedule ? '8h 00m' : '45m',
            photo: cfg.defaultPhoto || 'images/categories/cat_transit.png',
            stoppages: [],
            seatPlan: { preset: '2x2-40', totalSeats: cfg.hasSeatsGrid ? 40 : 4, seatMap: {} }
        };
    }

    const TravelPlannerView = {
        async render(container, opts = {}) {
            if (opts.subPage && STAGE_CFG[opts.subPage]) {
                if (state.subPage !== opts.subPage) {
                    state.wizardOpen = false;
                    state.modeFilter = 'all';
                    state.search = '';
                }
                state.subPage = opts.subPage;
            }
            if (opts.tab === 'operators' || opts.tab === 'excel') state.subPage = 'operators';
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
                const [fleetRes, opRes, destRes] = await Promise.all([
                    API.getFleet({ include_inactive: '1' }),
                    API.getOperators(),
                    API.getDestinations().catch(() => ({ data: [] }))
                ]);
                state.fleet = fleetRes.vehicles || [];
                state.operators = opRes.operators || [];
                const mergedDests = [...CANON_DESTS];
                (destRes.data || []).forEach(d => {
                    const sl = String(d.slug || '').toLowerCase();
                    if (sl && !mergedDests.some(x => x.slug === sl)) {
                        mergedDests.push({ slug: sl, label: d.name_en });
                    }
                });
                state.destinations = mergedDests;
                this.paint();
            } catch (err) {
                PortalShell.toast(err.message || 'Load failed', 'error');
            }
        },

        paint() {
            const container = this.container;
            if (!container) return;
            const cfg = STAGE_CFG[state.subPage] || STAGE_CFG.intercity;

            if (state.subPage === 'operators') {
                this.renderOperatorsPage(container);
                return;
            }

            const stageVehicles = state.fleet.filter(v => cfg.modes.includes(String(v.modeType || 'bus').toLowerCase()));
            const q = state.search.trim().toLowerCase();
            const list = stageVehicles.filter(v => {
                const m = String(v.modeType || '').toLowerCase();
                if (state.modeFilter !== 'all' && m !== state.modeFilter) return false;
                if (!q) return true;
                return `${v.operator} ${v.name} ${v.from} ${v.to} ${v.linkedDestination} ${v.regNo}`.toLowerCase().includes(q);
            });

            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title">
                            <span>${AdminApp.esc(cfg.title)}</span>
                            <span class="tug-badge tug-badge-primary">${stageVehicles.length}</span>
                        </h1>
                    </div>
                    <div class="adm-head-actions">
                        <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="tp-toggle-wiz">
                            <i class="material-icons" style="font-size:16px;">${state.wizardOpen ? 'close' : 'add'}</i>
                            ${state.wizardOpen ? 'Close' : 'Add'}
                        </button>
                    </div>
                </div>

                ${state.wizardOpen ? this.renderWizardHtml(cfg) : ''}

                <div class="adm-search-shell">
                    <div class="adm-search-input-wrap">
                        <i class="material-icons">search</i>
                        <input type="text" id="tp-search-inp" value="${AdminApp.esc(state.search)}" aria-label="Search">
                    </div>
                    ${cfg.modes.length > 1 ? `
                        <div class="adm-filter-pills">
                            <button type="button" class="adm-filter-pill ${state.modeFilter === 'all' ? 'active' : ''}" data-tp-mode="all">All</button>
                            ${cfg.modes.map(m => `<button type="button" class="adm-filter-pill ${state.modeFilter === m ? 'active' : ''}" data-tp-mode="${m}">${m.toUpperCase()}</button>`).join('')}
                        </div>
                    ` : ''}
                    <div class="adm-toolbar-right">
                        <span class="tug-badge">${list.length} / ${stageVehicles.length}</span>
                        ${AdminApp.bulkBarHtml('transit_vehicles')}
                    </div>
                </div>

                <div class="tug-card">
                    ${list.length === 0 ? AdminApp.emptyState(cfg.icon, 'No vehicles in this stage.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead>
                                    <tr>
                                        <th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="transit_vehicles" aria-label="Select all"></th>
                                        <th>Vehicle</th>
                                        <th>Mode</th>
                                        <th>Route</th>
                                        <th>Fare</th>
                                        <th>Live</th>
                                        <th style="text-align:right;">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${list.map(v => `
                                        <tr>
                                            <td><input type="checkbox" class="adm-bulk-row" data-bulk-res="transit_vehicles" value="${v.id}" aria-label="Select"></td>
                                            <td>
                                                <div style="display:flex;align-items:center;gap:10px;">
                                                    <img src="${AdminApp.esc(v.photo)}" class="adm-thumb" onerror="this.src='images/logo.png'">
                                                    <div>
                                                        <div class="adm-row-title">${AdminApp.esc(v.name)}</div>
                                                        <div class="adm-row-sub">${AdminApp.esc(v.operator)}${v.regNo ? ' • ' + AdminApp.esc(v.regNo) : ''}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td>
                                                <span class="tug-badge tug-badge-primary">${AdminApp.esc(String(v.modeType).toUpperCase())}</span>
                                                <div class="adm-row-sub">${AdminApp.esc(v.specs)}</div>
                                            </td>
                                            <td>
                                                <div class="adm-row-title">${AdminApp.esc(v.from)} &rarr; ${AdminApp.esc(v.to)}</div>
                                                <div class="adm-row-sub">${AdminApp.esc(v.linkedDestination || 'all')}${cfg.hasSchedule ? ` • ${AdminApp.esc(v.depTime)} - ${AdminApp.esc(v.arrTime)}` : ''}</div>
                                            </td>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(v.fare)}</td>
                                            <td>
                                                <label class="adm-switch">
                                                    <input type="checkbox" ${v.isActive ? 'checked' : ''} data-toggle-veh="${v.id}">
                                                    <span class="adm-switch-track"></span>
                                                </label>
                                            </td>
                                            <td>
                                                <div class="adm-actions-cell">
                                                    <button type="button" class="adm-icon-btn" data-edit-veh="${v.id}"><i class="material-icons">edit</i></button>
                                                    <button type="button" class="adm-icon-btn danger" data-del-veh="${v.id}"><i class="material-icons">delete</i></button>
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

            this.bindPageEvents(container, cfg);
        },

        renderWizardHtml(cfg) {
            const d = state.draft || freshDraft(state.subPage);
            const step = state.wizardStep;
            const presetSeats = { '2x2-40': 40, '2x1-30': 30, 'sleeper-32': 32, '3x2-50': 50 };

            let stepHtml = '';
            if (step === 1) {
                stepHtml = `
                    <div class="adm-form-2">
                        <div class="adm-field">
                            <label class="adm-label">Destination</label>
                            <select id="wz-dest" class="tug-select">
                                ${state.destinations.map(ds => `<option value="${AdminApp.esc(ds.slug)}" ${d.linkedDestination === ds.slug ? 'selected' : ''}>${AdminApp.esc(ds.label)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Operator</label>
                            <input type="text" id="wz-op" list="wz-op-dl" class="tug-input" value="${AdminApp.esc(d.operator)}">
                            <datalist id="wz-op-dl">${state.operators.map(o => `<option value="${AdminApp.esc(o.name)}">`).join('')}</datalist>
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">From</label>
                            <input type="text" id="wz-from" class="tug-input" value="${AdminApp.esc(d.from)}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">To</label>
                            <input type="text" id="wz-to" class="tug-input" value="${AdminApp.esc(d.to)}">
                        </div>
                    </div>
                `;
            } else if (step === 2) {
                stepHtml = `
                    <div class="adm-field" style="margin-bottom:12px;">
                        <label class="adm-label">Mode</label>
                        <div class="adm-choice-grid">
                            ${cfg.modes.map(m => `
                                <button type="button" class="adm-choice-btn ${d.modeType === m ? 'active' : ''}" data-wz-mode="${m}">
                                    <i class="material-icons" style="font-size:17px;">${MODE_ICONS[m] || 'commute'}</i>${m.toUpperCase()}
                                </button>
                            `).join('')}
                        </div>
                    </div>
                    <div class="adm-form-2">
                        <div class="adm-field adm-span-2">
                            <label class="adm-label">Name</label>
                            <input type="text" id="wz-name" class="tug-input" value="${AdminApp.esc(d.name)}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Class</label>
                            <input type="text" id="wz-specs" class="tug-input" value="${AdminApp.esc(d.specs)}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Fare</label>
                            <div class="adm-input-unit">
                                <input type="number" id="wz-fare" value="${d.fare}">
                                <span class="adm-unit-tag">BDT</span>
                            </div>
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Reg No</label>
                            <input type="text" id="wz-reg" class="tug-input" value="${AdminApp.esc(d.regNo)}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Duration</label>
                            <input type="text" id="wz-dur" class="tug-input" value="${AdminApp.esc(d.duration)}">
                        </div>
                    </div>
                `;
            } else {
                stepHtml = `
                    <div class="adm-form-2">
                        ${cfg.hasSchedule ? `
                            <div class="adm-field"><label class="adm-label">Departure</label><input type="text" id="wz-dep" class="tug-input" value="${AdminApp.esc(d.depTime)}"></div>
                            <div class="adm-field"><label class="adm-label">Arrival</label><input type="text" id="wz-arr" class="tug-input" value="${AdminApp.esc(d.arrTime)}"></div>
                            <div class="adm-field">
                                <label class="adm-label">Seat Map</label>
                                <select id="wz-preset" class="tug-select">
                                    ${Object.keys(presetSeats).map(p => `<option value="${p}" ${d.seatPlan.preset === p ? 'selected' : ''}>${p.toUpperCase()}</option>`).join('')}
                                </select>
                            </div>
                        ` : `
                            <div class="adm-field">
                                <label class="adm-label">Capacity</label>
                                <input type="number" id="wz-cap" class="tug-input" value="${d.seatPlan.totalSeats || 4}">
                            </div>
                        `}
                        <div class="adm-field ${cfg.hasSchedule ? '' : 'adm-span-1'}">
                            <label class="adm-label">Photo</label>
                            ${AdminApp.uploadFieldHtml('wz-photo', d.photo)}
                        </div>
                    </div>
                `;
            }

            return `
                <div class="adm-wizard" id="tp-wizard">
                    <div class="adm-wizard-head">
                        <div class="adm-step-bar">
                            ${cfg.steps.map((lbl, idx) => {
                                const n = idx + 1;
                                const cls = step === n ? 'active' : step > n ? 'done' : '';
                                return `<button type="button" class="adm-step-pill ${cls}" data-wz-jump="${n}">${AdminApp.esc(lbl)}</button>`;
                            }).join('')}
                        </div>
                        <span class="tug-badge">${state.editId ? 'Edit' : 'New'}</span>
                    </div>
                    ${stepHtml}
                    <div class="adm-wizard-foot">
                        <div>
                            ${step > 1 ? `<button type="button" class="tug-btn tug-btn-sm" id="wz-prev">Back</button>` : `<button type="button" class="tug-btn tug-btn-sm" id="wz-cancel">Cancel</button>`}
                        </div>
                        <div style="display:flex;gap:8px;">
                            ${step < 3 ? `<button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="wz-next">Next</button>` : `<button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="wz-save">Save</button>`}
                        </div>
                    </div>
                </div>
            `;
        },

        syncWizardInputs() {
            const d = state.draft;
            if (!d) return;
            const g = id => document.getElementById(id);
            if (g('wz-dest')) d.linkedDestination = g('wz-dest').value;
            if (g('wz-op')) d.operator = g('wz-op').value.trim();
            if (g('wz-from')) d.from = g('wz-from').value.trim();
            if (g('wz-to')) d.to = g('wz-to').value.trim();
            if (g('wz-name')) d.name = g('wz-name').value.trim();
            if (g('wz-specs')) d.specs = g('wz-specs').value.trim();
            if (g('wz-fare')) d.fare = parseFloat(g('wz-fare').value) || 0;
            if (g('wz-reg')) d.regNo = g('wz-reg').value.trim();
            if (g('wz-dur')) d.duration = g('wz-dur').value.trim();
            if (g('wz-dep')) d.depTime = g('wz-dep').value.trim();
            if (g('wz-arr')) d.arrTime = g('wz-arr').value.trim();
            if (g('wz-preset')) {
                const map = { '2x2-40': 40, '2x1-30': 30, 'sleeper-32': 32, '3x2-50': 50 };
                d.seatPlan.preset = g('wz-preset').value;
                d.seatPlan.totalSeats = map[d.seatPlan.preset] || 40;
            }
            if (g('wz-cap')) d.seatPlan.totalSeats = parseInt(g('wz-cap').value, 10) || 4;
            if (g('wz-photo')) d.photo = g('wz-photo').value.trim();
        },

        validateStep(step) {
            this.syncWizardInputs();
            const d = state.draft;
            if (step === 1) {
                if (!d.operator || !d.from || !d.to) {
                    PortalShell.toast('Operator, From, and To are required.', 'warn');
                    return false;
                }
            }
            if (step === 2) {
                if (!d.name || d.fare <= 0) {
                    PortalShell.toast('Vehicle Name and valid Fare are required.', 'warn');
                    return false;
                }
            }
            return true;
        },

        bindPageEvents(container, cfg) {
            document.getElementById('tp-toggle-wiz').addEventListener('click', () => {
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
                const wiz = document.getElementById('tp-wizard');
                if (wiz) AdminApp.bindUploadFields(wiz);
                container.querySelectorAll('[data-wz-mode]').forEach(btn => btn.addEventListener('click', () => {
                    this.syncWizardInputs();
                    state.draft.modeType = btn.dataset.wzMode;
                    this.paint();
                }));
                container.querySelectorAll('[data-wz-jump]').forEach(btn => btn.addEventListener('click', () => {
                    const target = parseInt(btn.dataset.wzJump, 10);
                    if (target > state.wizardStep && !this.validateStep(state.wizardStep)) return;
                    this.syncWizardInputs();
                    state.wizardStep = target;
                    this.paint();
                }));
                const prev = document.getElementById('wz-prev');
                if (prev) prev.addEventListener('click', () => {
                    this.syncWizardInputs();
                    state.wizardStep = Math.max(1, state.wizardStep - 1);
                    this.paint();
                });
                const cancel = document.getElementById('wz-cancel');
                if (cancel) cancel.addEventListener('click', () => {
                    state.wizardOpen = false;
                    state.editId = null;
                    this.paint();
                });
                const next = document.getElementById('wz-next');
                if (next) next.addEventListener('click', () => {
                    if (!this.validateStep(state.wizardStep)) return;
                    state.wizardStep = Math.min(3, state.wizardStep + 1);
                    this.paint();
                });
                const save = document.getElementById('wz-save');
                if (save) save.addEventListener('click', async () => {
                    this.syncWizardInputs();
                    const d = state.draft;
                    const payload = {
                        ...d,
                        originUpazila: d.from,
                        destUpazila: d.to
                    };
                    try {
                        if (state.editId) await API.updateFleetVehicle(state.editId, payload);
                        else await API.createFleetVehicle(payload);
                        PortalShell.toast('Saved cleanly to MySQL.', 'success');
                        state.wizardOpen = false;
                        state.editId = null;
                        await this.loadData();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            }

            const sInp = document.getElementById('tp-search-inp');
            if (sInp) {
                sInp.addEventListener('input', e => {
                    state.search = e.target.value;
                    this.paint();
                    const el = document.getElementById('tp-search-inp');
                    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
                });
            }
            container.querySelectorAll('[data-tp-mode]').forEach(btn => btn.addEventListener('click', () => {
                state.modeFilter = btn.dataset.tpMode;
                this.paint();
            }));
            container.querySelectorAll('[data-toggle-veh]').forEach(chk => chk.addEventListener('change', async () => {
                try {
                    await API.toggleFleetStatus(chk.dataset.toggleVeh);
                    PortalShell.toast('Status updated.', 'success');
                } catch (err) { PortalShell.toast(err.message, 'error'); chk.checked = !chk.checked; }
            }));
            container.querySelectorAll('[data-edit-veh]').forEach(btn => btn.addEventListener('click', () => {
                const v = state.fleet.find(x => String(x.id) === btn.dataset.editVeh);
                if (!v) return;
                state.editId = v.id;
                state.wizardOpen = true;
                state.wizardStep = 1;
                state.draft = {
                    linkedDestination: v.linkedDestination || 'all',
                    from: v.from || v.originUpazila || '',
                    to: v.to || v.destUpazila || '',
                    operator: v.operator || '',
                    modeType: v.modeType || cfg.modes[0],
                    name: v.name || '',
                    specs: v.specs || '',
                    regNo: v.regNo || '',
                    fare: v.fare || 1000,
                    depTime: v.depTime || '10:30 PM',
                    arrTime: v.arrTime || '06:30 AM',
                    duration: v.duration || '8h 00m',
                    photo: v.photo || cfg.defaultPhoto,
                    stoppages: v.stoppages || [],
                    seatPlan: v.seatPlan || { preset: '2x2-40', totalSeats: 40, seatMap: {} }
                };
                this.paint();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }));
            container.querySelectorAll('[data-del-veh]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete this vehicle?')) return;
                await API.deleteFleetVehicle(btn.dataset.delVeh);
                PortalShell.toast('Deleted.', 'success');
                await this.loadData();
            }));

            AdminApp.attachBulkTable({ container, resource: 'transit_vehicles', onDone: () => this.loadData() });
        },

        renderOperatorsPage(container) {
            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title"><span>Operators &amp; Sync</span></h1>
                    </div>
                    <div class="adm-head-actions">
                        <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="tp-add-op-btn">
                            <i class="material-icons" style="font-size:16px;">add</i> Add
                        </button>
                    </div>
                </div>
                <div class="adm-tabs">
                    <button type="button" class="adm-tab-btn ${state.opsTab === 'operators' ? 'active' : ''}" data-ops-tab="operators"><i class="material-icons">verified</i>Operators <span class="adm-tab-count">${state.operators.length}</span></button>
                    <button type="button" class="adm-tab-btn ${state.opsTab === 'locations' ? 'active' : ''}" data-ops-tab="locations"><i class="material-icons">location_on</i>BD Hubs</button>
                    <button type="button" class="adm-tab-btn ${state.opsTab === 'excel' ? 'active' : ''}" data-ops-tab="excel"><i class="material-icons">upload_file</i>Excel Sync</button>
                </div>
                <div id="tp-ops-body"></div>
            `;
            container.querySelectorAll('[data-ops-tab]').forEach(btn => btn.addEventListener('click', () => {
                state.opsTab = btn.dataset.opsTab;
                this.renderOperatorsPage(container);
            }));
            document.getElementById('tp-add-op-btn').addEventListener('click', () => this.openOperatorDrawer());

            const body = document.getElementById('tp-ops-body');
            if (state.opsTab === 'locations' && window.LocationsBD) return window.LocationsBD.render(body);
            if (state.opsTab === 'excel') return this.renderExcelTab(body);

            body.innerHTML = `
                <div class="adm-search-shell">
                    <span class="tug-badge">${state.operators.length} Operators</span>
                    ${AdminApp.bulkBarHtml('transit_operators')}
                </div>
                <div class="tug-card">
                    <div class="tug-table-wrap">
                        <table class="tug-table adm-table">
                            <thead><tr><th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="transit_operators" aria-label="Select all"></th><th>Operator</th><th>Mode</th><th>Phone</th><th>Verified</th><th style="text-align:right;">Actions</th></tr></thead>
                            <tbody>
                                ${state.operators.map(o => `
                                    <tr>
                                        <td><input type="checkbox" class="adm-bulk-row" data-bulk-res="transit_operators" value="${o.id}" aria-label="Select"></td>
                                        <td><div class="adm-row-title">${AdminApp.esc(o.name)}</div><div class="adm-row-sub">${AdminApp.esc(o.contact_email || '')}</div></td>
                                        <td><span class="tug-badge tug-badge-primary">${AdminApp.esc(o.subcategory_slug || o.domain_key)}</span></td>
                                        <td>${AdminApp.esc(o.contact_phone || '—')}</td>
                                        <td>
                                            <label class="adm-switch">
                                                <input type="checkbox" ${o.verified ? 'checked' : ''} data-ver-op="${o.id}">
                                                <span class="adm-switch-track"></span>
                                            </label>
                                        </td>
                                        <td>
                                            <div class="adm-actions-cell">
                                                <button type="button" class="adm-icon-btn" data-edit-op="${o.id}"><i class="material-icons">edit</i></button>
                                                <button type="button" class="adm-icon-btn danger" data-del-op="${o.id}"><i class="material-icons">delete</i></button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            body.querySelectorAll('[data-ver-op]').forEach(chk => chk.addEventListener('change', async () => {
                await API.updateOperatorStatus(chk.dataset.verOp, { verified: chk.checked ? 1 : 0, status: chk.checked ? 'active' : 'suspended' });
                PortalShell.toast('Operator updated.', 'success');
            }));
            body.querySelectorAll('[data-edit-op]').forEach(btn => btn.addEventListener('click', () => {
                const op = state.operators.find(x => String(x.id) === btn.dataset.editOp);
                if (op) this.openOperatorDrawer(op);
            }));
            body.querySelectorAll('[data-del-op]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete operator?')) return;
                await API.deleteOperator(btn.dataset.delOp);
                PortalShell.toast('Deleted.', 'success');
                await this.loadData();
            }));
            AdminApp.attachBulkTable({ container: body, resource: 'transit_operators', onDone: () => this.loadData() });
        },

        renderExcelTab(body) {
            body.innerHTML = `
                <div class="tug-card">
                    <div class="adm-toolbar">
                        <button type="button" class="tug-btn tug-btn-sm" id="xl-dl-tpl"><i class="material-icons" style="font-size:16px;">download</i> Template</button>
                    </div>
                    <div class="adm-dropzone" id="xl-dropzone">
                        <i class="material-icons" style="font-size:32px;color:var(--tug-primary);">upload_file</i>
                        <div style="font-weight:700;font-size:0.85rem;">Upload .xlsx</div>
                        <input type="file" id="xl-file-inp" accept=".xlsx,.xls" style="display:none;">
                    </div>
                    <div id="xl-preview-area" style="margin-top:14px;"></div>
                </div>
            `;
            document.getElementById('xl-dl-tpl').addEventListener('click', () => this.downloadTemplate());
            const dz = document.getElementById('xl-dropzone');
            const inp = document.getElementById('xl-file-inp');
            dz.addEventListener('click', () => inp.click());
            inp.addEventListener('change', () => { if (inp.files[0]) this.previewExcel(inp.files[0]); });
        },

        async downloadTemplate() {
            const token = API.getToken();
            const res = await fetch(`${API.BASE_URL}/api/admin/transit/excel-template`, { headers: { Authorization: `Bearer ${token}` } });
            if (!res.ok) return PortalShell.toast('Download failed', 'error');
            const a = document.createElement('a');
            a.href = URL.createObjectURL(await res.blob());
            a.download = 'TravelUp_Transit_Template.xlsx';
            a.click();
        },

        async previewExcel(file) {
            try {
                state.excelFile = file;
                const fd = new FormData();
                fd.append('file', file);
                const res = await API.importFleetExcel(fd, true);
                state.excelPreviewRows = res.rows || [];
                const area = document.getElementById('xl-preview-area');
                if (!area) return;
                area.innerHTML = `
                    <div class="adm-toolbar">
                        <span class="tug-badge tug-badge-success">${res.valid_count || 0} Ready</span>
                        <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="xl-commit-btn">Import</button>
                    </div>
                    <div class="tug-table-wrap">
                        <table class="tug-table adm-table">
                            <thead><tr><th>Operator</th><th>Coach</th><th>Mode</th><th>Route</th><th>Fare</th></tr></thead>
                            <tbody>${state.excelPreviewRows.map(r => `<tr><td>${AdminApp.esc(r.operator)}</td><td>${AdminApp.esc(r.coachName)}</td><td>${AdminApp.esc(r.modeType)}</td><td>${AdminApp.esc(r.originDist)} -> ${AdminApp.esc(r.destDist)}</td><td class="tug-mono">${AdminApp.fmtTaka(r.fare)}</td></tr>`).join('')}</tbody>
                        </table>
                    </div>
                `;
                document.getElementById('xl-commit-btn').addEventListener('click', async () => {
                    const commitFd = new FormData();
                    commitFd.append('file', state.excelFile);
                    const cRes = await API.importFleetExcel(commitFd, false);
                    PortalShell.toast(cRes.message, 'success');
                    state.subPage = 'intercity';
                    await this.loadData();
                });
            } catch (err) { PortalShell.toast(err.message, 'error'); }
        },

        openOperatorDrawer(op = null) {
            const isEdit = Boolean(op && op.id);
            AdminApp.openDrawer({
                title: isEdit ? 'Edit Operator' : 'New Operator',
                width: 460,
                bodyHtml: `
                    <div class="adm-form-2">
                        <div class="adm-field adm-span-2"><label class="adm-label">Name</label><input type="text" id="op-name" class="tug-input" value="${AdminApp.esc((op && op.name) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">Mode</label><select id="op-sub" class="tug-select">${['bus', 'train', 'flight', 'launch', 'jeep', 'microbus', 'taxi', 'cng', 'truck'].map(s => `<option value="${s}" ${(op && op.subcategory_slug) === s ? 'selected' : ''}>${s.toUpperCase()}</option>`).join('')}</select></div>
                        <div class="adm-field"><label class="adm-label">Rating</label><input type="number" step="0.1" max="5" id="op-rating" class="tug-input" value="${(op && op.rating) || 4.7}"></div>
                        <div class="adm-field"><label class="adm-label">Phone</label><input type="text" id="op-phone" class="tug-input" value="${AdminApp.esc((op && op.contact_phone) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">Email</label><input type="email" id="op-email" class="tug-input" value="${AdminApp.esc((op && op.contact_email) || '')}"></div>
                    </div>
                `,
                footHtml: `<button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="op-save-btn">Save</button>`
            });
            document.getElementById('op-save-btn').addEventListener('click', async () => {
                const payload = {
                    name: document.getElementById('op-name').value.trim(),
                    domain_key: 'transit',
                    subcategory_slug: document.getElementById('op-sub').value,
                    rating: parseFloat(document.getElementById('op-rating').value) || 4.7,
                    contact_phone: document.getElementById('op-phone').value.trim(),
                    contact_email: document.getElementById('op-email').value.trim(),
                    status: 'active',
                    verified: 1
                };
                if (!payload.name) return PortalShell.toast('Name required.', 'warn');
                if (isEdit) await API.updateOperator(op.id, payload);
                else await API.createOperator(payload);
                PortalShell.toast('Saved.', 'success');
                AdminApp.closeDrawer();
                await this.loadData();
            });
        }
    };

    AdminApp.registerModule('travel-planner', TravelPlannerView);
})();
