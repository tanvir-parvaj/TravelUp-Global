/**
 * TravelUp Global — Admin Travel Planner (Mode-Specific Route & Fleet Workbenches)
 * Strictly A-to-B Route Transit (Domestic & International). No Tour Destination clutter.
 * Zero duplicate fields, zero placeholders, distinct form schema per transport mode.
 */
(function () {
    'use strict';

    const MODE_WORKBENCH = {
        bus: {
            title: 'Intercity Bus',
            icon: 'directions_bus',
            modes: ['bus'],
            columns: ['Coach', 'Class', 'Corridor Route', 'Departure', 'Fare / Seat'],
            steps: ['1. Bus Route', '2. Coach Specs', '3. Seat Deck'],
            defaults: { operator: 'Hanif Enterprise', specs: 'AC Business 2+1', fare: 1100, preset: '2x1-30', totalSeats: 30, pricingMode: 'per_seat', from: 'Dhaka (Sayedabad)', to: 'Chattogram (Dampara)', depTime: '10:30 PM', arrTime: '05:00 AM', duration: '6h 30m', photo: 'images/operators/bus_ena.png' }
        },
        train: {
            title: 'Railway / Train',
            icon: 'train',
            modes: ['train'],
            columns: ['Train & Bogie', 'Class', 'Stations', 'Timing', 'Fare / Seat'],
            steps: ['1. Station Route', '2. Bogie & Class', '3. Seat Layout'],
            defaults: { operator: 'Bangladesh Railway', specs: 'Snigdha AC Chair', fare: 720, preset: '2x2-40', totalSeats: 40, pricingMode: 'per_seat', from: 'Dhaka (Kamalapur)', to: 'Sylhet Station', depTime: '06:20 AM', arrTime: '01:00 PM', duration: '6h 40m', photo: 'images/subcategories/sub_transit_train.png' }
        },
        flight: {
            title: 'Air / Flight',
            icon: 'flight',
            modes: ['flight'],
            columns: ['Flight', 'Cabin & Bag', 'Airports', 'Schedule', 'Ticket Fare'],
            steps: ['1. Airport Corridor', '2. Aircraft & Bag', '3. Cabin Grid'],
            defaults: { operator: 'US-Bangla Airlines', specs: 'Economy Saver', fare: 4200, preset: '2x2-40', totalSeats: 40, pricingMode: 'per_seat', from: 'Dhaka (DAC)', to: "Cox's Bazar (CXB)", depTime: '09:30 AM', arrTime: '10:35 AM', duration: '1h 05m', photo: 'images/subcategories/sub_transit_flight.png' }
        },
        launch: {
            title: 'Launch / Ship',
            icon: 'directions_boat',
            modes: ['launch'],
            columns: ['Vessel', 'Deck / Cabin', 'Ghats', 'Sailing', 'Fare'],
            steps: ['1. Waterway Route', '2. Deck / Cabin', '3. Units & Photo'],
            defaults: { operator: 'MV Sundarban Navigation', specs: 'AC Chair Deck', fare: 450, preset: '2x2-40', totalSeats: 40, pricingMode: 'per_seat', from: 'Dhaka (Sadarghat)', to: 'Barishal Ghat', depTime: '08:30 PM', arrTime: '04:30 AM', duration: '8h 00m', photo: 'images/subcategories/sub_transit_vessel.png' }
        },
        'first-mile': {
            title: 'First-Mile Rides',
            icon: 'hail',
            modes: ['cng', 'taxi'],
            columns: ['Vehicle', 'Charge Basis', 'Pickup -> Hub', 'ETA', 'Rate'],
            steps: ['1. Pickup Route', '2. Vehicle & Pricing', '3. Photo'],
            defaults: { operator: 'TravelUp City Fleet', specs: 'Shared Per Seat', fare: 120, preset: '2x1-30', totalSeats: 3, pricingMode: 'per_seat', from: 'Local Bazar Stand', to: 'City Bus Terminal', depTime: 'On Demand', arrTime: '+30m', duration: '30m', photo: 'images/subcategories/sub_transit_taxi.png' }
        },
        shuttle: {
            title: 'Shuttle Vans',
            icon: 'airport_shuttle',
            modes: ['microbus'],
            columns: ['Shuttle Van', 'Charge Basis', 'Transfer Route', 'ETA', 'Rate'],
            steps: ['1. Transfer Route', '2. Van & Capacity', '3. Photo'],
            defaults: { operator: 'TravelUp Transfer Fleet', specs: 'HiAce 11-Seat AC', fare: 2600, preset: '2x1-30', totalSeats: 11, pricingMode: 'per_vehicle', from: 'Airport Terminal', to: 'Central Station', depTime: 'Flexible', arrTime: '+45m', duration: '45m', photo: 'images/subcategories/sub_transit_vancar.png' }
        },
        'last-mile': {
            title: 'Last-Mile & Jeep',
            icon: 'terrain',
            modes: ['jeep', 'cng'],
            columns: ['Vehicle', 'Charge Basis', 'Corridor', 'ETA', 'Rate'],
            steps: ['1. Route Segment', '2. Terrain & Pricing', '3. Photo'],
            defaults: { operator: 'Hill Convoy Fleet', specs: 'Shared Chander Seat', fare: 650, preset: '2x1-30', totalSeats: 12, pricingMode: 'per_seat', from: 'Khagrachhari Stand', to: 'Dighinala / Sajek Gate', depTime: '09:30 AM', arrTime: '12:30 PM', duration: '3h 00m', photo: 'images/subcategories/sub_act_trekking.png' }
        },
        cargo: {
            title: 'Cargo & Parcel',
            icon: 'local_shipping',
            modes: ['truck'],
            columns: ['Carrier', 'Cargo Spec', 'Hubs', 'ETA', 'Rate'],
            steps: ['1. Cargo Route', '2. Load & Rate', '3. Photo'],
            defaults: { operator: 'TravelUp Cargo', specs: '1.5-Ton Covered Van', fare: 3800, preset: '2x1-30', totalSeats: 1, pricingMode: 'per_vehicle', from: 'Dhaka Depot', to: 'Chattogram Hub', depTime: 'Night Dispatch', arrTime: 'Next Day', duration: '9h 00m', photo: 'images/categories/cat_cargo.png' }
        },
        operators: { title: 'Operators & Sync', icon: 'sync_alt', modes: [] }
    };

    const PRESET_COUNT = { '2x2-40': 40, '2x1-30': 30, 'sleeper-32': 32, '3x2-50': 50 };

    const state = {
        subPage: 'bus',
        opsTab: 'operators',
        search: '',
        modeFilter: 'all',
        fleet: [],
        operators: [],
        wizardOpen: false,
        wizardStep: 1,
        seatBrush: 'vip',
        editId: null,
        draft: null,
        excelFile: null,
        excelPreviewRows: []
    };

    function freshDraft(subPage) {
        const cfg = MODE_WORKBENCH[subPage] || MODE_WORKBENCH.bus;
        const def = cfg.defaults || MODE_WORKBENCH.bus.defaults;
        return {
            corridorScope: 'Domestic',
            operator: (state.operators[0] && state.operators[0].name) || def.operator,
            modeType: cfg.modes[0] || 'bus',
            name: '',
            specs: def.specs,
            regNo: '',
            from: def.from,
            to: def.to,
            originTerminal: '',
            destTerminal: '',
            fare: def.fare,
            pricingMode: def.pricingMode,
            depTime: def.depTime,
            arrTime: def.arrTime,
            duration: def.duration,
            photo: def.photo,
            modeMeta: {
                corridorScope: 'Domestic',
                bogieCode: 'Ka',
                railLayout: '2+2 Facing Chair',
                flightCode: 'BS-141',
                aircraft: 'ATR 72-600',
                baggageKg: '20 kg',
                cabinBagKg: '7 kg',
                launchUnit: 'Chair Deck',
                deckLevel: '2nd Deck',
                boardingGate: 'Pontoon 04',
                maxBags: '2 Bags',
                maxWeightKg: '1500',
                cargoClass: '1.5-Ton Covered Van'
            },
            stoppages: [],
            seatPlan: { preset: def.preset, totalSeats: def.totalSeats, seatMap: {}, pricingMode: def.pricingMode }
        };
    }

    function generatePreviewSeatIds(preset) {
        const rows = preset === 'sleeper-32' ? ['L1', 'L2', 'L3', 'L4', 'U1', 'U2', 'U3', 'U4']
            : preset === '2x1-30' ? ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']
            : ['A', 'B', 'C', 'D', 'E', 'F'];
        const cols = preset === '2x1-30' ? 3 : 4;
        const ids = [];
        rows.forEach(r => { for (let c = 1; c <= cols; c++) ids.push(`${r}${c}`); });
        return ids;
    }

    const TravelPlannerView = {
        async render(container, opts = {}) {
            if (opts.subPage && MODE_WORKBENCH[opts.subPage]) {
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
                const [fleetRes, opRes] = await Promise.all([
                    API.getFleet({ include_inactive: '1' }),
                    API.getOperators()
                ]);
                state.fleet = fleetRes.vehicles || [];
                state.operators = opRes.operators || [];
                if (state.wizardOpen && state.draft && !state.editId && !state.draft.operator && state.operators[0]) {
                    state.draft.operator = state.operators[0].name;
                }
                this.paint();
            } catch (err) {
                if (this.container) this.container.innerHTML = `<div class="tug-card">${AdminApp.esc(err.message)}</div>`;
            }
        },

        paint() {
            const container = this.container;
            if (!container) return;
            if (state.subPage === 'operators') return this.renderOperatorsPage(container);

            const cfg = MODE_WORKBENCH[state.subPage] || MODE_WORKBENCH.bus;
            const stageVehicles = state.fleet.filter(v => cfg.modes.includes(String(v.modeType || 'bus').toLowerCase()));
            const q = state.search.trim().toLowerCase();
            const list = stageVehicles.filter(v => {
                if (state.modeFilter !== 'all' && v.modeType !== state.modeFilter) return false;
                if (!q) return true;
                return `${v.name} ${v.operator} ${v.from} ${v.to} ${v.specs} ${v.regNo}`.toLowerCase().includes(q);
            });

            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title">
                            <i class="material-icons" style="color:var(--tug-primary);">${cfg.icon}</i>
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
                    ${list.length === 0 ? AdminApp.emptyState(cfg.icon, 'No routes in this mode.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead>
                                    <tr>
                                        <th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="transit_vehicles" aria-label="Select all"></th>
                                        ${cfg.columns.map(col => `<th>${AdminApp.esc(col)}</th>`).join('')}
                                        <th>Live</th>
                                        <th style="text-align:right;">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${list.map(v => this.renderTableRow(v)).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>
            `;

            this.bindPageEvents(container, cfg);
        },

        renderTableRow(v) {
            const pMode = (v.pricingMode || 'per_seat').replace('_', ' ').toUpperCase();
            const meta = v.modeMeta || {};
            const scopeTag = meta.corridorScope ? `${meta.corridorScope} • ` : '';
            const extraSpec = state.subPage === 'flight' ? `${meta.flightCode || ''} ${meta.baggageKg || '20 kg'}`
                : state.subPage === 'train' ? `Bogie ${meta.bogieCode || 'Ka'} • ${meta.railLayout || 'Chair'}`
                : state.subPage === 'launch' ? `${meta.launchUnit || v.specs} • ${meta.deckLevel || 'Deck'}`
                : `${pMode} (${v.seatPlan?.totalSeats || 0})`;

            return `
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
                        <span class="tug-badge tug-badge-primary">${AdminApp.esc(v.specs)}</span>
                        <div class="adm-row-sub">${AdminApp.esc(extraSpec)}</div>
                    </td>
                    <td>
                        <div class="adm-row-title">${AdminApp.esc(v.from)} &rarr; ${AdminApp.esc(v.to)}</div>
                        <div class="adm-row-sub">${AdminApp.esc(scopeTag)}${AdminApp.esc(v.duration || '')}</div>
                    </td>
                    <td>${AdminApp.esc(v.depTime || '—')} - ${AdminApp.esc(v.arrTime || '—')}</td>
                    <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(v.fare)}<div class="adm-row-sub">${AdminApp.esc(pMode)}</div></td>
                    <td>
                        <label class="adm-switch">
                            <input type="checkbox" ${v.isActive ? 'checked' : ''} data-toggle-veh="${v.id}">
                            <span class="adm-switch-track"></span>
                        </label>
                    </td>
                    <td>
                        <div class="adm-actions-cell">
                            <a class="adm-icon-btn" href="preview.html?type=transit&id=${v.id}" target="_blank" title="Preview"><i class="material-icons">visibility</i></a>
                            <button type="button" class="adm-icon-btn" data-edit-veh="${v.id}"><i class="material-icons">edit</i></button>
                            <button type="button" class="adm-icon-btn danger" data-del-veh="${v.id}"><i class="material-icons">delete</i></button>
                        </div>
                    </td>
                </tr>
            `;
        },

        renderWizardHtml(cfg) {
            const d = state.draft || freshDraft(state.subPage);
            const m = d.modeMeta || {};
            const step = state.wizardStep;
            const sub = state.subPage;
            let body = '';

            if (step === 1) {
                if (sub === 'bus') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Corridor</label><select id="wz-scope" class="tug-select"><option value="Domestic" ${m.corridorScope === 'Domestic' ? 'selected' : ''}>Domestic</option><option value="International" ${m.corridorScope === 'International' ? 'selected' : ''}>International</option></select></div>
                            <div class="adm-field"><label class="adm-label">Bus Operator</label><input type="text" id="wz-op" list="wz-op-dl" class="tug-input" value="${AdminApp.esc(d.operator)}"><datalist id="wz-op-dl">${state.operators.map(o => `<option value="${AdminApp.esc(o.name)}">`).join('')}</datalist></div>
                            <div class="adm-field"><label class="adm-label">From City</label><input type="text" id="wz-from" class="tug-input" value="${AdminApp.esc(d.from)}"></div>
                            <div class="adm-field"><label class="adm-label">To City</label><input type="text" id="wz-to" class="tug-input" value="${AdminApp.esc(d.to)}"></div>
                            <div class="adm-field"><label class="adm-label">Departure</label><input type="text" id="wz-dep" class="tug-input" value="${AdminApp.esc(d.depTime)}"></div>
                            <div class="adm-field"><label class="adm-label">Arrival</label><input type="text" id="wz-arr" class="tug-input" value="${AdminApp.esc(d.arrTime)}"></div>
                        </div>`;
                } else if (sub === 'train') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Corridor</label><select id="wz-scope" class="tug-select"><option value="Domestic" ${m.corridorScope === 'Domestic' ? 'selected' : ''}>Domestic</option><option value="International" ${m.corridorScope === 'International' ? 'selected' : ''}>Cross-Border Rail</option></select></div>
                            <div class="adm-field"><label class="adm-label">Railway</label><input type="text" id="wz-op" class="tug-input" value="${AdminApp.esc(d.operator)}"></div>
                            <div class="adm-field"><label class="adm-label">From Station</label><input type="text" id="wz-from" class="tug-input" value="${AdminApp.esc(d.from)}"></div>
                            <div class="adm-field"><label class="adm-label">To Station</label><input type="text" id="wz-to" class="tug-input" value="${AdminApp.esc(d.to)}"></div>
                            <div class="adm-field"><label class="adm-label">Departure</label><input type="text" id="wz-dep" class="tug-input" value="${AdminApp.esc(d.depTime)}"></div>
                            <div class="adm-field"><label class="adm-label">Arrival</label><input type="text" id="wz-arr" class="tug-input" value="${AdminApp.esc(d.arrTime)}"></div>
                        </div>`;
                } else if (sub === 'flight') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Corridor</label><select id="wz-scope" class="tug-select"><option value="Domestic" ${m.corridorScope === 'Domestic' ? 'selected' : ''}>Domestic</option><option value="International" ${m.corridorScope === 'International' ? 'selected' : ''}>International</option></select></div>
                            <div class="adm-field"><label class="adm-label">Airline</label><input type="text" id="wz-op" class="tug-input" value="${AdminApp.esc(d.operator)}"></div>
                            <div class="adm-field"><label class="adm-label">From Airport</label><input type="text" id="wz-from" class="tug-input" value="${AdminApp.esc(d.from)}"></div>
                            <div class="adm-field"><label class="adm-label">To Airport</label><input type="text" id="wz-to" class="tug-input" value="${AdminApp.esc(d.to)}"></div>
                            <div class="adm-field"><label class="adm-label">Takeoff</label><input type="text" id="wz-dep" class="tug-input" value="${AdminApp.esc(d.depTime)}"></div>
                            <div class="adm-field"><label class="adm-label">Landing</label><input type="text" id="wz-arr" class="tug-input" value="${AdminApp.esc(d.arrTime)}"></div>
                        </div>`;
                } else if (sub === 'launch') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Shipping Line</label><input type="text" id="wz-op" class="tug-input" value="${AdminApp.esc(d.operator)}"></div>
                            <div class="adm-field"><label class="adm-label">Pontoon Gate</label><input type="text" id="wz-gate" class="tug-input" value="${AdminApp.esc(m.boardingGate || '')}"></div>
                            <div class="adm-field"><label class="adm-label">From Ghat</label><input type="text" id="wz-from" class="tug-input" value="${AdminApp.esc(d.from)}"></div>
                            <div class="adm-field"><label class="adm-label">To Ghat</label><input type="text" id="wz-to" class="tug-input" value="${AdminApp.esc(d.to)}"></div>
                            <div class="adm-field"><label class="adm-label">Sailing</label><input type="text" id="wz-dep" class="tug-input" value="${AdminApp.esc(d.depTime)}"></div>
                            <div class="adm-field"><label class="adm-label">Arrival</label><input type="text" id="wz-arr" class="tug-input" value="${AdminApp.esc(d.arrTime)}"></div>
                        </div>`;
                } else {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Operator</label><input type="text" id="wz-op" class="tug-input" value="${AdminApp.esc(d.operator)}"></div>
                            <div class="adm-field"><label class="adm-label">ETA</label><input type="text" id="wz-dur" class="tug-input" value="${AdminApp.esc(d.duration)}"></div>
                            <div class="adm-field"><label class="adm-label">From Stand</label><input type="text" id="wz-from" class="tug-input" value="${AdminApp.esc(d.from)}"></div>
                            <div class="adm-field"><label class="adm-label">To Drop</label><input type="text" id="wz-to" class="tug-input" value="${AdminApp.esc(d.to)}"></div>
                        </div>`;
                }
            } else if (step === 2) {
                if (sub === 'bus') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Coach Name</label><input type="text" id="wz-name" class="tug-input" value="${AdminApp.esc(d.name)}"></div>
                            <div class="adm-field"><label class="adm-label">Coach Class</label><select id="wz-specs" class="tug-select">${['AC Business 2+1', 'AC Sleeper', 'AC Ekonomi 2+2', 'Non-AC Chair'].map(c => `<option value="${c}" ${d.specs === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Seat Fare</label><div class="adm-input-unit"><input type="number" id="wz-fare" value="${d.fare}"><span class="adm-unit-tag">BDT</span></div></div>
                            <div class="adm-field"><label class="adm-label">Coach No</label><input type="text" id="wz-reg" class="tug-input" value="${AdminApp.esc(d.regNo)}"></div>
                            <div class="adm-field"><label class="adm-label">Travel Time</label><input type="text" id="wz-dur" class="tug-input" value="${AdminApp.esc(d.duration)}"></div>
                        </div>`;
                } else if (sub === 'train') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Train Name</label><input type="text" id="wz-name" class="tug-input" value="${AdminApp.esc(d.name)}"></div>
                            <div class="adm-field"><label class="adm-label">Train No</label><input type="text" id="wz-reg" class="tug-input" value="${AdminApp.esc(d.regNo)}"></div>
                            <div class="adm-field"><label class="adm-label">Rail Class</label><select id="wz-specs" class="tug-select">${['Shovon Chair', 'Snigdha AC Chair', 'AC Seat', 'AC Berth', 'First Class'].map(c => `<option value="${c}" ${d.specs === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Bogie Code</label><select id="wz-bogie" class="tug-select">${['Ka', 'Kha', 'Ga', 'Gha', 'Uma', 'Cha'].map(b => `<option value="${b}" ${m.bogieCode === b ? 'selected' : ''}>${b}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Seat Fare</label><div class="adm-input-unit"><input type="number" id="wz-fare" value="${d.fare}"><span class="adm-unit-tag">BDT</span></div></div>
                            <div class="adm-field"><label class="adm-label">Duration</label><input type="text" id="wz-dur" class="tug-input" value="${AdminApp.esc(d.duration)}"></div>
                        </div>`;
                } else if (sub === 'flight') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Flight Title</label><input type="text" id="wz-name" class="tug-input" value="${AdminApp.esc(d.name)}"></div>
                            <div class="adm-field"><label class="adm-label">Flight Code</label><input type="text" id="wz-fcode" class="tug-input" value="${AdminApp.esc(m.flightCode || '')}"></div>
                            <div class="adm-field"><label class="adm-label">Aircraft</label><select id="wz-aircraft" class="tug-select">${['ATR 72-600', 'Dash 8-400', 'Boeing 737-800', 'Airbus A320'].map(a => `<option value="${a}" ${m.aircraft === a ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Cabin Class</label><select id="wz-specs" class="tug-select">${['Economy Saver', 'Economy Flex', 'Business Class'].map(c => `<option value="${c}" ${d.specs === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Ticket Fare</label><div class="adm-input-unit"><input type="number" id="wz-fare" value="${d.fare}"><span class="adm-unit-tag">BDT</span></div></div>
                            <div class="adm-field"><label class="adm-label">Checked Bag</label><select id="wz-bag" class="tug-select">${['15 kg', '20 kg', '30 kg'].map(b => `<option value="${b}" ${m.baggageKg === b ? 'selected' : ''}>${b}</option>`).join('')}</select></div>
                        </div>`;
                } else if (sub === 'launch') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Vessel Name</label><input type="text" id="wz-name" class="tug-input" value="${AdminApp.esc(d.name)}"></div>
                            <div class="adm-field"><label class="adm-label">Unit Type</label><select id="wz-lunit" class="tug-select">${['Open Deck', 'AC Chair Deck', 'Single Non-AC Cabin', 'Single AC Cabin', 'Double AC Cabin', 'VIP Family Suite'].map(u => `<option value="${u}" ${m.launchUnit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Deck Level</label><select id="wz-deck" class="tug-select">${['Lower Deck', '2nd Deck', '3rd Deck'].map(dl => `<option value="${dl}" ${m.deckLevel === dl ? 'selected' : ''}>${dl}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Charge Basis</label><select id="wz-pmode" class="tug-select"><option value="per_seat" ${d.pricingMode === 'per_seat' ? 'selected' : ''}>Per Person</option><option value="per_cabin" ${d.pricingMode === 'per_cabin' ? 'selected' : ''}>Per Cabin</option></select></div>
                            <div class="adm-field"><label class="adm-label">Rate</label><div class="adm-input-unit"><input type="number" id="wz-fare" value="${d.fare}"><span class="adm-unit-tag">BDT</span></div></div>
                            <div class="adm-field"><label class="adm-label">Duration</label><input type="text" id="wz-dur" class="tug-input" value="${AdminApp.esc(d.duration)}"></div>
                        </div>`;
                } else if (sub === 'cargo') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Service Name</label><input type="text" id="wz-name" class="tug-input" value="${AdminApp.esc(d.name)}"></div>
                            <div class="adm-field"><label class="adm-label">Cargo Type</label><select id="wz-cclass" class="tug-select">${['Parcel Box', 'Bike Carrier', '1.5-Ton Covered Van', '3-Ton Heavy Truck'].map(c => `<option value="${c}" ${m.cargoClass === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Charge Basis</label><select id="wz-pmode" class="tug-select"><option value="per_vehicle" ${d.pricingMode === 'per_vehicle' ? 'selected' : ''}>Per Trip</option><option value="per_kg" ${d.pricingMode === 'per_kg' ? 'selected' : ''}>Per Kg</option></select></div>
                            <div class="adm-field"><label class="adm-label">Rate</label><div class="adm-input-unit"><input type="number" id="wz-fare" value="${d.fare}"><span class="adm-unit-tag">BDT</span></div></div>
                            <div class="adm-field"><label class="adm-label">Max Kg</label><input type="number" id="wz-wkg" class="tug-input" value="${AdminApp.esc(m.maxWeightKg || '1500')}"></div>
                            <div class="adm-field"><label class="adm-label">Reg No</label><input type="text" id="wz-reg" class="tug-input" value="${AdminApp.esc(d.regNo)}"></div>
                        </div>`;
                } else {
                    body = `
                        ${cfg.modes.length > 1 ? `
                            <div class="adm-field" style="margin-bottom:10px;">
                                <label class="adm-label">Vehicle Type</label>
                                <div class="adm-choice-grid">${cfg.modes.map(md => `<button type="button" class="adm-choice-btn ${d.modeType === md ? 'active' : ''}" data-wz-mode="${md}">${md.toUpperCase()}</button>`).join('')}</div>
                            </div>
                        ` : ''}
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Model Name</label><input type="text" id="wz-name" class="tug-input" value="${AdminApp.esc(d.name)}"></div>
                            <div class="adm-field"><label class="adm-label">Charge Basis</label><select id="wz-pmode" class="tug-select"><option value="per_seat" ${d.pricingMode === 'per_seat' ? 'selected' : ''}>Per Seat (Shared)</option><option value="per_vehicle" ${d.pricingMode === 'per_vehicle' ? 'selected' : ''}>Full Vehicle</option></select></div>
                            <div class="adm-field"><label class="adm-label">Rate</label><div class="adm-input-unit"><input type="number" id="wz-fare" value="${d.fare}"><span class="adm-unit-tag">BDT</span></div></div>
                            <div class="adm-field"><label class="adm-label">Max Seats</label><input type="number" id="wz-cap" class="tug-input" value="${d.seatPlan.totalSeats || 4}"></div>
                            <div class="adm-field"><label class="adm-label">Class Spec</label><input type="text" id="wz-specs" class="tug-input" value="${AdminApp.esc(d.specs)}"></div>
                            <div class="adm-field"><label class="adm-label">Max Bags</label><input type="text" id="wz-bags" class="tug-input" value="${AdminApp.esc(m.maxBags || '2 Bags')}"></div>
                        </div>`;
                }
            } else {
                const hasSeatGrid = sub === 'bus' || sub === 'train' || sub === 'flight';
                const seatIds = hasSeatGrid ? generatePreviewSeatIds(d.seatPlan.preset) : [];
                const sMap = d.seatPlan.seatMap || {};
                body = `
                    <div class="adm-form-2">
                        ${hasSeatGrid ? `
                            <div class="adm-field">
                                <label class="adm-label">${sub === 'train' ? 'Coach Layout' : sub === 'flight' ? 'Cabin Layout' : 'Deck Layout'}</label>
                                <select id="wz-preset" class="tug-select">
                                    ${sub === 'bus' ? `<option value="2x2-40" ${d.seatPlan.preset === '2x2-40' ? 'selected' : ''}>2+2 Chair (40)</option><option value="2x1-30" ${d.seatPlan.preset === '2x1-30' ? 'selected' : ''}>2+1 Business (30)</option><option value="sleeper-32" ${d.seatPlan.preset === 'sleeper-32' ? 'selected' : ''}>Sleeper Deck (32)</option>`
                                    : sub === 'train' ? `<option value="2x2-40" ${d.seatPlan.preset === '2x2-40' ? 'selected' : ''}>2+2 Facing (40)</option><option value="2x1-30" ${d.seatPlan.preset === '2x1-30' ? 'selected' : ''}>AC Berth (30)</option>`
                                    : `<option value="2x2-40" ${d.seatPlan.preset === '2x2-40' ? 'selected' : ''}>2-2 ATR (40)</option><option value="3x2-50" ${d.seatPlan.preset === '3x2-50' ? 'selected' : ''}>3-3 Jet (50)</option>`}
                                </select>
                            </div>
                            <div class="adm-field"><label class="adm-label">Seat Brush</label>
                                <div class="adm-choice-grid">${['vip', 'female', 'blocked'].map(b => `<button type="button" class="adm-choice-btn ${state.seatBrush === b ? 'active' : ''}" data-seat-brush="${b}">${b.toUpperCase()}</button>`).join('')}</div>
                            </div>
                            <div class="adm-field adm-span-2">
                                <div class="adm-seat-editor">
                                    <div class="adm-seat-grid">${seatIds.map(sid => `<button type="button" class="adm-seat-chip ${sMap[sid] || ''}" data-seat-toggle="${sid}">${sid}</button>`).join('')}</div>
                                </div>
                            </div>
                        ` : `
                            <div class="adm-field"><label class="adm-label">${sub === 'launch' ? 'Total Units' : 'Max Capacity'}</label><input type="number" id="wz-cap" class="tug-input" value="${d.seatPlan.totalSeats || 12}"></div>
                        `}
                        <div class="adm-field adm-span-2"><label class="adm-label">Photo</label>${AdminApp.uploadFieldHtml('wz-photo', d.photo)}</div>
                    </div>`;
            }

            return `
                <div class="adm-wizard" id="tp-wizard">
                    <div class="adm-wizard-head">
                        <div class="adm-step-bar">
                            ${cfg.steps.map((lbl, idx) => `<button type="button" class="adm-step-pill ${step === idx + 1 ? 'active' : step > idx + 1 ? 'done' : ''}" data-wz-jump="${idx + 1}">${AdminApp.esc(lbl)}</button>`).join('')}
                        </div>
                        <span class="tug-badge">${AdminApp.esc(cfg.title)} • ${state.editId ? 'Edit' : 'New'}</span>
                    </div>
                    ${body}
                    <div class="adm-wizard-foot">
                        <div>${step > 1 ? `<button type="button" class="tug-btn tug-btn-sm" id="wz-prev">Back</button>` : `<button type="button" class="tug-btn tug-btn-sm" id="wz-cancel">Cancel</button>`}</div>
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
            if (g('wz-scope')) d.modeMeta.corridorScope = g('wz-scope').value;
            if (g('wz-op')) d.operator = g('wz-op').value.trim();
            if (g('wz-from')) d.from = g('wz-from').value.trim();
            if (g('wz-to')) d.to = g('wz-to').value.trim();
            if (g('wz-dep')) d.depTime = g('wz-dep').value.trim();
            if (g('wz-arr')) d.arrTime = g('wz-arr').value.trim();
            if (g('wz-dur')) d.duration = g('wz-dur').value.trim();
            if (g('wz-name')) d.name = g('wz-name').value.trim();
            if (g('wz-specs')) d.specs = g('wz-specs').value.trim();
            if (g('wz-fare')) d.fare = parseFloat(g('wz-fare').value) || 0;
            if (g('wz-reg')) d.regNo = g('wz-reg').value.trim();
            if (g('wz-pmode')) {
                d.pricingMode = g('wz-pmode').value;
                d.seatPlan.pricingMode = d.pricingMode;
            }
            if (g('wz-bogie')) d.modeMeta.bogieCode = g('wz-bogie').value;
            if (g('wz-fcode')) { d.modeMeta.flightCode = g('wz-fcode').value.trim(); d.regNo = d.modeMeta.flightCode; }
            if (g('wz-aircraft')) d.modeMeta.aircraft = g('wz-aircraft').value;
            if (g('wz-bag')) d.modeMeta.baggageKg = g('wz-bag').value;
            if (g('wz-lunit')) {
                d.modeMeta.launchUnit = g('wz-lunit').value;
                d.specs = d.modeMeta.launchUnit;
                if (!g('wz-pmode')) {
                    d.pricingMode = d.modeMeta.launchUnit.toLowerCase().includes('cabin') || d.modeMeta.launchUnit.toLowerCase().includes('suite') ? 'per_cabin' : 'per_seat';
                    d.seatPlan.pricingMode = d.pricingMode;
                }
            }
            if (g('wz-deck')) d.modeMeta.deckLevel = g('wz-deck').value;
            if (g('wz-gate')) d.modeMeta.boardingGate = g('wz-gate').value.trim();
            if (g('wz-cclass')) { d.modeMeta.cargoClass = g('wz-cclass').value; d.specs = d.modeMeta.cargoClass; }
            if (g('wz-wkg')) d.modeMeta.maxWeightKg = g('wz-wkg').value.trim();
            if (g('wz-bags')) d.modeMeta.maxBags = g('wz-bags').value.trim();
            if (g('wz-preset')) {
                d.seatPlan.preset = g('wz-preset').value;
                d.seatPlan.totalSeats = PRESET_COUNT[d.seatPlan.preset] || 40;
            }
            if (g('wz-cap')) d.seatPlan.totalSeats = parseInt(g('wz-cap').value, 10) || 4;
            if (g('wz-photo')) d.photo = g('wz-photo').value.trim();
        },

        validateStep(step) {
            this.syncWizardInputs();
            const d = state.draft;
            if (step === 1 && (!d.operator || !d.from || !d.to)) {
                PortalShell.toast('Operator, From, and To are required.', 'warn');
                return false;
            }
            if (step === 2 && (!d.name || d.fare <= 0)) {
                PortalShell.toast('Name and Rate are required.', 'warn');
                return false;
            }
            return true;
        },

        bindPageEvents(container) {
            document.getElementById('tp-toggle-wiz').addEventListener('click', () => {
                state.wizardOpen = !state.wizardOpen;
                state.wizardStep = 1;
                state.editId = null;
                state.draft = freshDraft(state.subPage);
                this.paint();
            });

            if (state.wizardOpen) {
                const wiz = document.getElementById('tp-wizard');
                if (wiz) AdminApp.bindUploadFields(wiz);
                container.querySelectorAll('[data-wz-mode]').forEach(b => b.addEventListener('click', () => { this.syncWizardInputs(); state.draft.modeType = b.dataset.wzMode; this.paint(); }));
                container.querySelectorAll('[data-seat-brush]').forEach(b => b.addEventListener('click', () => { this.syncWizardInputs(); state.seatBrush = b.dataset.seatBrush; this.paint(); }));
                container.querySelectorAll('[data-seat-toggle]').forEach(b => b.addEventListener('click', () => {
                    this.syncWizardInputs();
                    const sid = b.dataset.seatToggle;
                    const sm = state.draft.seatPlan.seatMap || {};
                    sm[sid] = sm[sid] === state.seatBrush ? 'standard' : state.seatBrush;
                    if (sm[sid] === 'standard') delete sm[sid];
                    state.draft.seatPlan.seatMap = sm;
                    this.paint();
                }));
                const presetEl = document.getElementById('wz-preset');
                if (presetEl) presetEl.addEventListener('change', () => { this.syncWizardInputs(); this.paint(); });
                container.querySelectorAll('[data-wz-jump]').forEach(b => b.addEventListener('click', () => {
                    const t = parseInt(b.dataset.wzJump, 10);
                    if (t > state.wizardStep && !this.validateStep(state.wizardStep)) return;
                    this.syncWizardInputs();
                    state.wizardStep = t;
                    this.paint();
                }));
                const prev = document.getElementById('wz-prev');
                if (prev) prev.addEventListener('click', () => { this.syncWizardInputs(); state.wizardStep = Math.max(1, state.wizardStep - 1); this.paint(); });
                const cancel = document.getElementById('wz-cancel');
                if (cancel) cancel.addEventListener('click', () => { state.wizardOpen = false; state.editId = null; this.paint(); });
                const next = document.getElementById('wz-next');
                if (next) next.addEventListener('click', () => { if (!this.validateStep(state.wizardStep)) return; state.wizardStep = Math.min(3, state.wizardStep + 1); this.paint(); });
                const save = document.getElementById('wz-save');
                if (save) save.addEventListener('click', async () => {
                    this.syncWizardInputs();
                    const d = state.draft;
                    const payload = {
                        ...d,
                        originUpazila: d.from,
                        destUpazila: d.to,
                        linkedDestination: 'all',
                        seatPlan: { ...d.seatPlan, pricingMode: d.pricingMode, modeMeta: d.modeMeta }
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
            if (sInp) sInp.addEventListener('input', e => {
                state.search = e.target.value;
                this.paint();
                const el = document.getElementById('tp-search-inp');
                if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
            });
            container.querySelectorAll('[data-tp-mode]').forEach(btn => btn.addEventListener('click', () => { state.modeFilter = btn.dataset.tpMode; this.paint(); }));
            container.querySelectorAll('[data-toggle-veh]').forEach(chk => chk.addEventListener('change', async () => {
                try { await API.toggleFleetStatus(chk.dataset.toggleVeh); PortalShell.toast('Status updated.', 'success'); }
                catch (err) { PortalShell.toast(err.message, 'error'); chk.checked = !chk.checked; }
            }));
            container.querySelectorAll('[data-edit-veh]').forEach(btn => btn.addEventListener('click', () => {
                const v = state.fleet.find(x => String(x.id) === btn.dataset.editVeh);
                if (!v) return;
                const def = freshDraft(state.subPage);
                state.editId = v.id;
                state.wizardOpen = true;
                state.wizardStep = 1;
                state.draft = {
                    ...def,
                    operator: v.operator || def.operator,
                    modeType: v.modeType || def.modeType,
                    name: v.name || '',
                    specs: v.specs || def.specs,
                    regNo: v.regNo || '',
                    from: v.from || v.originUpazila || def.from,
                    to: v.to || v.destUpazila || def.to,
                    fare: v.fare || def.fare,
                    pricingMode: v.pricingMode || def.pricingMode,
                    depTime: v.depTime || def.depTime,
                    arrTime: v.arrTime || def.arrTime,
                    duration: v.duration || def.duration,
                    photo: v.photo || def.photo,
                    modeMeta: { ...def.modeMeta, ...(v.modeMeta || {}) },
                    seatPlan: v.seatPlan || def.seatPlan
                };
                this.paint();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }));
            container.querySelectorAll('[data-del-veh]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete this route?')) return;
                await API.deleteFleetVehicle(btn.dataset.delVeh);
                PortalShell.toast('Deleted.', 'success');
                await this.loadData();
            }));
            AdminApp.attachBulkTable({ container, resource: 'transit_vehicles', onDone: () => this.loadData() });
        },

        renderOperatorsPage(container) {
            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap"><h1 class="adm-page-title"><span>Operators &amp; Sync</span></h1></div>
                    <div class="adm-head-actions"><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="tp-add-op-btn"><i class="material-icons" style="font-size:16px;">add</i> Add</button></div>
                </div>
                <div class="adm-tabs">
                    <button type="button" class="adm-tab-btn ${state.opsTab === 'operators' ? 'active' : ''}" data-ops-tab="operators"><i class="material-icons">verified</i>Operators <span class="adm-tab-count">${state.operators.length}</span></button>
                    <button type="button" class="adm-tab-btn ${state.opsTab === 'locations' ? 'active' : ''}" data-ops-tab="locations"><i class="material-icons">location_on</i>Hubs</button>
                    <button type="button" class="adm-tab-btn ${state.opsTab === 'excel' ? 'active' : ''}" data-ops-tab="excel"><i class="material-icons">upload_file</i>Excel Sync</button>
                </div>
                <div id="tp-ops-body"></div>
            `;
            container.querySelectorAll('[data-ops-tab]').forEach(b => b.addEventListener('click', () => { state.opsTab = b.dataset.opsTab; this.renderOperatorsPage(container); }));
            document.getElementById('tp-add-op-btn').addEventListener('click', () => this.openOperatorDrawer());
            const body = document.getElementById('tp-ops-body');
            if (state.opsTab === 'locations' && window.LocationsBD) return window.LocationsBD.render(body);
            if (state.opsTab === 'excel') return this.renderExcelTab(body);

            body.innerHTML = `
                <div class="adm-search-shell"><span class="tug-badge">${state.operators.length} Operators</span>${AdminApp.bulkBarHtml('transit_operators')}</div>
                <div class="tug-card"><div class="tug-table-wrap"><table class="tug-table adm-table">
                    <thead><tr><th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="transit_operators" aria-label="Select all"></th><th>Operator</th><th>Mode</th><th>Phone</th><th>Verified</th><th style="text-align:right;">Actions</th></tr></thead>
                    <tbody>${state.operators.map(o => `
                        <tr>
                            <td><input type="checkbox" class="adm-bulk-row" data-bulk-res="transit_operators" value="${o.id}" aria-label="Select"></td>
                            <td><div class="adm-row-title">${AdminApp.esc(o.name)}</div><div class="adm-row-sub">${AdminApp.esc(o.contact_email || '')}</div></td>
                            <td><span class="tug-badge tug-badge-primary">${AdminApp.esc(o.subcategory_slug || o.domain_key)}</span></td>
                            <td>${AdminApp.esc(o.contact_phone || '—')}</td>
                            <td><label class="adm-switch"><input type="checkbox" ${o.verified ? 'checked' : ''} data-ver-op="${o.id}"><span class="adm-switch-track"></span></label></td>
                            <td><div class="adm-actions-cell"><button type="button" class="adm-icon-btn" data-edit-op="${o.id}"><i class="material-icons">edit</i></button><button type="button" class="adm-icon-btn danger" data-del-op="${o.id}"><i class="material-icons">delete</i></button></div></td>
                        </tr>`).join('')}</tbody>
                </table></div></div>
            `;
            body.querySelectorAll('[data-ver-op]').forEach(c => c.addEventListener('change', async () => { await API.updateOperatorStatus(c.dataset.verOp, { verified: c.checked ? 1 : 0, status: c.checked ? 'active' : 'suspended' }); PortalShell.toast('Updated.', 'success'); }));
            body.querySelectorAll('[data-edit-op]').forEach(b => b.addEventListener('click', () => { const op = state.operators.find(x => String(x.id) === b.dataset.editOp); if (op) this.openOperatorDrawer(op); }));
            body.querySelectorAll('[data-del-op]').forEach(b => b.addEventListener('click', async () => { if (!confirm('Delete?')) return; await API.deleteOperator(b.dataset.delOp); await this.loadData(); }));
            AdminApp.attachBulkTable({ container: body, resource: 'transit_operators', onDone: () => this.loadData() });
        },

        renderExcelTab(body) {
            body.innerHTML = `
                <div class="tug-card">
                    <div class="adm-toolbar"><button type="button" class="tug-btn tug-btn-sm" id="xl-dl-tpl"><i class="material-icons" style="font-size:16px;">download</i> Template</button></div>
                    <div class="adm-dropzone" id="xl-dropzone"><i class="material-icons" style="font-size:32px;color:var(--tug-primary);">upload_file</i><div style="font-weight:700;font-size:0.85rem;">Upload .xlsx</div><input type="file" id="xl-file-inp" accept=".xlsx,.xls" style="display:none;"></div>
                    <div id="xl-preview-area" style="margin-top:14px;"></div>
                </div>
            `;
            document.getElementById('xl-dl-tpl').addEventListener('click', async () => {
                const res = await fetch(`${API.BASE_URL}/api/admin/transit/excel-template`, { headers: { Authorization: `Bearer ${API.getToken()}` } });
                if (!res.ok) return PortalShell.toast('Failed', 'error');
                const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = 'TravelUp_Transit_Template.xlsx'; a.click();
            });
            const dz = document.getElementById('xl-dropzone'), inp = document.getElementById('xl-file-inp');
            dz.addEventListener('click', () => inp.click());
            inp.addEventListener('change', async () => {
                if (!inp.files[0]) return;
                state.excelFile = inp.files[0];
                const fd = new FormData(); fd.append('file', state.excelFile);
                const res = await API.importFleetExcel(fd, true);
                state.excelPreviewRows = res.rows || [];
                const area = document.getElementById('xl-preview-area');
                area.innerHTML = `<div class="adm-toolbar"><span class="tug-badge tug-badge-success">${res.valid_count || 0} Ready</span><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="xl-commit-btn">Import</button></div><div class="tug-table-wrap"><table class="tug-table adm-table"><thead><tr><th>Operator</th><th>Coach</th><th>Mode</th><th>Route</th><th>Fare</th></tr></thead><tbody>${state.excelPreviewRows.map(r => `<tr><td>${AdminApp.esc(r.operator)}</td><td>${AdminApp.esc(r.coachName)}</td><td>${AdminApp.esc(r.modeType)}</td><td>${AdminApp.esc(r.originDist)} -> ${AdminApp.esc(r.destDist)}</td><td class="tug-mono">${AdminApp.fmtTaka(r.fare)}</td></tr>`).join('')}</tbody></table></div>`;
                document.getElementById('xl-commit-btn').addEventListener('click', async () => {
                    const cfd = new FormData(); cfd.append('file', state.excelFile);
                    const cRes = await API.importFleetExcel(cfd, false);
                    PortalShell.toast(cRes.message, 'success'); state.subPage = 'bus'; await this.loadData();
                });
            });
        },

        openOperatorDrawer(op = null) {
            const isEdit = Boolean(op && op.id);
            AdminApp.openDrawer({
                title: isEdit ? 'Edit Operator' : 'New Operator',
                width: 440,
                bodyHtml: `<div class="adm-form-2"><div class="adm-field adm-span-2"><label class="adm-label">Name</label><input type="text" id="op-name" class="tug-input" value="${AdminApp.esc((op && op.name) || '')}"></div><div class="adm-field"><label class="adm-label">Mode</label><select id="op-sub" class="tug-select">${['bus', 'train', 'flight', 'launch', 'jeep', 'microbus', 'taxi', 'cng', 'truck'].map(s => `<option value="${s}" ${(op && op.subcategory_slug) === s ? 'selected' : ''}>${s.toUpperCase()}</option>`).join('')}</select></div><div class="adm-field"><label class="adm-label">Rating</label><input type="number" step="0.1" max="5" id="op-rating" class="tug-input" value="${(op && op.rating) || 4.7}"></div><div class="adm-field"><label class="adm-label">Phone</label><input type="text" id="op-phone" class="tug-input" value="${AdminApp.esc((op && op.contact_phone) || '')}"></div><div class="adm-field"><label class="adm-label">Email</label><input type="email" id="op-email" class="tug-input" value="${AdminApp.esc((op && op.contact_email) || '')}"></div></div>`,
                footHtml: `<button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="op-save-btn">Save</button>`
            });
            document.getElementById('op-save-btn').addEventListener('click', async () => {
                const payload = { name: document.getElementById('op-name').value.trim(), domain_key: 'transit', subcategory_slug: document.getElementById('op-sub').value, rating: parseFloat(document.getElementById('op-rating').value) || 4.7, contact_phone: document.getElementById('op-phone').value.trim(), contact_email: document.getElementById('op-email').value.trim(), status: 'active', verified: 1 };
                if (!payload.name) return PortalShell.toast('Name required.', 'warn');
                if (isEdit) await API.updateOperator(op.id, payload); else await API.createOperator(payload);
                PortalShell.toast('Saved.', 'success'); AdminApp.closeDrawer(); await this.loadData();
            });
        }
    };

    AdminApp.registerModule('travel-planner', TravelPlannerView);
})();
