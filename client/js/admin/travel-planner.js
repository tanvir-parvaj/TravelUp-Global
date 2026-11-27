/**
 * TravelUp Global — Page 2: Travel Planner Admin (Point-to-Point Multi-Modal Transit Engine)
 * Consolidates Operators, Live Fleet & 4-Tab Vehicle/Stoppage/Stage-Fare/Seat-Map Drawer,
 * Flights, Local Transfers, Transit Planner Slots, BD Hubs (495), and Excel Bulk Import.
 */
(function () {
    'use strict';

    const state = {
        activeTab: 'fleet',
        search: '',
        modeFilter: 'all',
        operators: [],
        fleet: [],
        flights: [],
        transfers: [],
        transitSlots: [],
        excelPreviewRows: null,
        excelFile: null
    };

    const SEAT_PRESETS = {
        '2x2-40': { cols: 5, labels: ['A1','A2',null,'A3','A4','B1','B2',null,'B3','B4','C1','C2',null,'C3','C4','D1','D2',null,'D3','D4','E1','E2',null,'E3','E4','F1','F2',null,'F3','F4','G1','G2',null,'G3','G4','H1','H2',null,'H3','H4','I1','I2',null,'I3','I4','J1','J2',null,'J3','J4'], total: 40 },
        '2x1-30': { cols: 4, labels: ['A1',null,'A2','A3','B1',null,'B2','B3','C1',null,'C2','C3','D1',null,'D2','D3','E1',null,'E2','E3','F1',null,'F2','F3','G1',null,'G2','G3','H1',null,'H2','H3','I1',null,'I2','I3','J1',null,'J2','J3'], total: 30 },
        'hiace-11': { cols: 4, labels: ['D',null,null,'F1','M1','M2',null,'M3','R1','R2','R3','R4','B1','B2','B3','B4'], total: 12 },
        'jeep-12': { cols: 4, labels: ['F1','L1','L2','L3','L4','R1','R2','R3','R4','C1','C2','C3'], total: 12 },
        'sedan-4': { cols: 3, labels: ['DRV',null,'F1','R1','R2','R3'], total: 4 }
    };

    const TravelPlannerView = {
        async render(container, opts = {}) {
            if (opts.tab) state.activeTab = opts.tab;

            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title">
                            <span>Travel Planner Admin</span>
                            <span class="tug-badge tug-badge-primary">Point-to-Point Transit</span>
                        </h1>
                        <p class="adm-page-sub">Manage transport operators, buses, trains, domestic/intl flights, launches, stage fares, seat maps &amp; BD terminals.</p>
                    </div>
                    <div class="adm-head-actions">
                        <button type="button" class="tug-btn tug-btn-sm" id="tp-open-xl-cta">
                            <i class="material-icons" style="font-size:16px;">upload_file</i> Bulk Import
                        </button>
                        <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="tp-primary-cta">
                            <i class="material-icons" style="font-size:16px;">add</i> Add Vehicle / Route
                        </button>
                    </div>
                </div>

                <!-- Transit Operations KPI Summary Strip -->
                <div class="adm-kpi-grid" id="tp-kpis" style="margin-bottom:14px;"></div>

                <!-- 4-Stage Multimodal Transit Architecture Selector -->
                <div class="adm-domain-grid" id="tp-stage-strip" style="margin-bottom:16px;">
                    <button type="button" class="adm-domain-card" data-stage-filter="microbus">
                        <div class="adm-domain-icon"><i class="material-icons">hail</i></div>
                        <div class="adm-domain-meta"><div class="adm-domain-name">1. First-Mile Pickup</div><div class="adm-domain-stats">CNG &bull; Sedan &bull; Microbus</div></div>
                    </button>
                    <button type="button" class="adm-domain-card" data-stage-filter="bus">
                        <div class="adm-domain-icon"><i class="material-icons">directions_bus</i></div>
                        <div class="adm-domain-meta"><div class="adm-domain-name">2. Long-Haul Trunk</div><div class="adm-domain-stats">Coach &bull; Train &bull; Flight &bull; Launch</div></div>
                    </button>
                    <button type="button" class="adm-domain-card" data-stage-filter="transfers">
                        <div class="adm-domain-icon"><i class="material-icons">transfer_within_a_station</i></div>
                        <div class="adm-domain-meta"><div class="adm-domain-name">3. Terminal Shuttle</div><div class="adm-domain-stats">Airport &amp; Inter-Hub Transfers</div></div>
                    </button>
                    <button type="button" class="adm-domain-card" data-stage-filter="jeep">
                        <div class="adm-domain-icon"><i class="material-icons">terrain</i></div>
                        <div class="adm-domain-meta"><div class="adm-domain-name">4. Last-Mile &amp; Cargo</div><div class="adm-domain-stats">Chander Gari 4WD &bull; Cargo Truck</div></div>
                    </button>
                </div>

                <div class="adm-tabs" id="tp-tabs">
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'fleet' ? 'active' : ''}" data-tp-tab="fleet"><i class="material-icons">directions_bus</i>Fleet &amp; Coaches <span class="adm-tab-count" id="tp-cnt-fleet">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'operators' ? 'active' : ''}" data-tp-tab="operators"><i class="material-icons">verified_user</i>Operators <span class="adm-tab-count" id="tp-cnt-ops">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'flights' ? 'active' : ''}" data-tp-tab="flights"><i class="material-icons">flight</i>Flights <span class="adm-tab-count" id="tp-cnt-flights">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'transfers' ? 'active' : ''}" data-tp-tab="transfers"><i class="material-icons">local_taxi</i>Local Transfers <span class="adm-tab-count" id="tp-cnt-transfers">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'slots' ? 'active' : ''}" data-tp-tab="slots"><i class="material-icons">commute</i>Planner Slots <span class="adm-tab-count" id="tp-cnt-slots">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'locations' ? 'active' : ''}" data-tp-tab="locations"><i class="material-icons">location_on</i>BD Hubs (495)</button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'excel' ? 'active' : ''}" data-tp-tab="excel"><i class="material-icons">table_view</i>Excel Bulk Sync</button>
                </div>

                <div id="tp-body"></div>
            `;

            const xlQuick = document.getElementById('tp-open-xl-cta');
            if (xlQuick) xlQuick.addEventListener('click', () => { state.activeTab = 'excel'; this.render(container); });

            container.querySelectorAll('[data-stage-filter]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const target = btn.dataset.stageFilter;
                    if (target === 'transfers') {
                        state.activeTab = 'transfers';
                    } else {
                        state.activeTab = 'fleet';
                        state.modeFilter = target;
                    }
                    this.render(container);
                });
            });

            container.querySelectorAll('[data-tp-tab]').forEach(btn => {
                btn.addEventListener('click', () => {
                    state.activeTab = btn.dataset.tpTab;
                    this.render(container);
                });
            });

            document.getElementById('tp-primary-cta').addEventListener('click', () => {
                if (state.activeTab === 'operators') this.openOperatorDrawer();
                else if (state.activeTab === 'flights') this.openFlightDrawer();
                else if (state.activeTab === 'transfers') this.openTransferDrawer();
                else if (state.activeTab === 'slots') this.openTransitSlotDrawer();
                else if (state.activeTab === 'locations') AdminLocationsBD.openLocationDrawer();
                else this.openVehicleDrawer();
            });

            await this.loadData();
            if (opts.openNew) {
                this.openVehicleDrawer();
            }
        },

        async loadData() {
            try {
                const [opRes, fltRes, fliRes, trnRes, slotRes] = await Promise.all([
                    API.getOperators(),
                    API.getFleet({ include_inactive: '1' }),
                    API.listResource('flights'),
                    API.listResource('transportation'),
                    API.getInventoryComponents({ domain_key: 'transit', include_inactive: '1' })
                ]);
                state.operators = opRes.operators || [];
                state.fleet = fltRes.vehicles || [];
                state.flights = fliRes.rows || [];
                state.transfers = trnRes.rows || [];
                state.transitSlots = slotRes.items || [];

                const setTxt = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = n; };
                setTxt('tp-cnt-fleet', state.fleet.length);
                setTxt('tp-cnt-ops', state.operators.length);
                setTxt('tp-cnt-flights', state.flights.length);
                setTxt('tp-cnt-transfers', state.transfers.length);
                setTxt('tp-cnt-slots', state.transitSlots.length);

                const kpiWrap = document.getElementById('tp-kpis');
                if (kpiWrap) {
                    const activeFleet = state.fleet.filter(v => v.isActive).length;
                    const activeOps = state.operators.filter(o => o.status === 'active').length;
                    const activeFlights = state.flights.filter(f => f.status !== 'inactive').length;
                    kpiWrap.innerHTML = `
                        <div class="adm-kpi-card"><div class="adm-kpi-top"><div><div class="tug-kpi-label">Fleet Schedules</div><div class="adm-kpi-val">${activeFleet} / ${state.fleet.length}</div></div><div class="tug-kpi-icon"><i class="material-icons">directions_bus</i></div></div><div class="adm-kpi-foot"><span class="tug-badge tug-badge-success">Live Fleet</span><span class="adm-kpi-sub-line">${state.transitSlots.length} planner mode slots</span></div></div>
                        <div class="adm-kpi-card"><div class="adm-kpi-top"><div><div class="tug-kpi-label">Transit Operators</div><div class="adm-kpi-val">${activeOps} Active</div></div><div class="tug-kpi-icon"><i class="material-icons">verified_user</i></div></div><div class="adm-kpi-foot"><span class="tug-badge tug-badge-primary">Partners</span><span class="adm-kpi-sub-line">${state.operators.length - activeOps} pending / paused</span></div></div>
                        <div class="adm-kpi-card"><div class="adm-kpi-top"><div><div class="tug-kpi-label">Air &amp; Local Transfers</div><div class="adm-kpi-val">${activeFlights + state.transfers.length}</div></div><div class="tug-kpi-icon"><i class="material-icons">flight</i></div></div><div class="adm-kpi-foot"><span class="tug-badge tug-badge-info">Synced</span><span class="adm-kpi-sub-line">${activeFlights} flights &bull; ${state.transfers.length} transfers</span></div></div>
                        <div class="adm-kpi-card"><div class="adm-kpi-top"><div><div class="tug-kpi-label">Bangladesh Hubs</div><div class="adm-kpi-val">8 / 64 / 495</div></div><div class="tug-kpi-icon"><i class="material-icons">place</i></div></div><div class="adm-kpi-foot"><span class="tug-badge tug-badge-success">Coverage</span><span class="adm-kpi-sub-line">Divisions &bull; Dist &bull; Upazilas</span></div></div>
                    `;
                }

                this.paintTab();
            } catch (err) {
                PortalShell.toast(err.message || 'Failed to load transit catalog', 'error');
            }
        },

        paintTab() {
            const body = document.getElementById('tp-body');
            if (!body) return;
            const ctaBtn = document.getElementById('tp-primary-cta');
            if (ctaBtn) {
                const ctaLabels = {
                    fleet: 'Add Fleet Coach',
                    operators: 'Add Operator',
                    flights: 'Add Flight Route',
                    transfers: 'Add Local Transfer',
                    slots: 'Add Transit Slot',
                    locations: 'Add BD Location',
                    excel: 'Download Sample Excel'
                };
                ctaBtn.innerHTML = `<i class="material-icons" style="font-size:16px;">${state.activeTab === 'excel' ? 'download' : 'add'}</i> ${ctaLabels[state.activeTab] || 'Add New'}`;
                if (state.activeTab === 'excel') ctaBtn.onclick = () => this.downloadTemplate();
            }

            if (state.activeTab === 'locations') {
                return AdminLocationsBD.render(body);
            }
            if (state.activeTab === 'excel') {
                return this.renderExcelTab(body);
            }
            if (state.activeTab === 'operators') return this.renderOperatorsTab(body);
            if (state.activeTab === 'flights') return this.renderFlightsTab(body);
            if (state.activeTab === 'transfers') return this.renderTransfersTab(body);
            if (state.activeTab === 'slots') return this.renderSlotsTab(body);
            return this.renderFleetTab(body);
        },

        renderFleetTab(body) {
            const modes = ['all', 'bus', 'train', 'flight', 'launch', 'jeep', 'microbus', 'taxi', 'cng'];
            const q = state.search.toLowerCase();
            const list = state.fleet.filter(v => {
                const matchMode = state.modeFilter === 'all' || String(v.modeType).toLowerCase() === state.modeFilter;
                const matchQ = !q || `${v.operator} ${v.name} ${v.from} ${v.to} ${v.regNo}`.toLowerCase().includes(q);
                return matchMode && matchQ;
            });

            body.innerHTML = `
                <div class="tug-card">
                    <div class="adm-toolbar">
                        <div class="adm-toolbar-left">
                            <div class="adm-search-box">
                                <i class="material-icons">search</i>
                                <input type="text" id="tp-search-inp" class="tug-input" value="${AdminApp.esc(state.search)}" placeholder="Search coach, operator, route...">
                            </div>
                            <select id="tp-mode-sel" class="tug-select" style="width:auto;">
                                ${modes.map(m => `<option value="${m}" ${state.modeFilter === m ? 'selected' : ''}>${m === 'all' ? 'All Modes' : m.toUpperCase()}</option>`).join('')}
                            </select>
                        </div>
                        <span class="tug-badge">${list.length} Vehicles Synced</span>
                    </div>
                    ${list.length === 0 ? AdminApp.emptyState('directions_bus', 'No fleet schedules match this filter.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead>
                                    <tr>
                                        <th>Coach / Vehicle</th>
                                        <th>Mode &amp; Class</th>
                                        <th>Corridor &amp; Schedule</th>
                                        <th>Seat Config</th>
                                        <th>Base Fare</th>
                                        <th>Live</th>
                                        <th style="text-align:right;">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${list.map(v => `
                                        <tr>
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
                                                <span class="tug-badge tug-badge-primary">${AdminApp.esc(v.modeType.toUpperCase())}</span>
                                                <div class="adm-row-sub">${AdminApp.esc(v.specs)}</div>
                                            </td>
                                            <td>
                                                <div class="adm-row-title">${AdminApp.esc(v.from)} &rarr; ${AdminApp.esc(v.to)}</div>
                                                <div class="adm-row-sub">${AdminApp.esc(v.depTime)} - ${AdminApp.esc(v.arrTime)} (${AdminApp.esc(v.duration)}) • ${(v.stoppages || []).length} stops</div>
                                            </td>
                                            <td>
                                                <div class="tug-mono">${v.seatPlan ? v.seatPlan.availableSeats : 40} / ${v.seatPlan ? v.seatPlan.totalSeats : 40}</div>
                                                <div class="adm-row-sub">${AdminApp.esc(v.seatPlan ? v.seatPlan.preset : '2x2-40')}</div>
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
                                                    <button type="button" class="adm-icon-btn" title="Edit Stops, Stage Fares & Seats" data-edit-veh="${v.id}"><i class="material-icons">edit</i></button>
                                                    <button type="button" class="adm-icon-btn danger" title="Delete" data-del-veh="${v.id}"><i class="material-icons">delete</i></button>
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

            document.getElementById('tp-search-inp').addEventListener('input', e => {
                state.search = e.target.value;
                this.paintTab();
            });
            document.getElementById('tp-mode-sel').addEventListener('change', e => {
                state.modeFilter = e.target.value;
                this.paintTab();
            });
            body.querySelectorAll('[data-toggle-veh]').forEach(chk => {
                chk.addEventListener('change', async () => {
                    try {
                        await API.toggleFleetStatus(chk.dataset.toggleVeh);
                        PortalShell.toast('Vehicle status updated in MySQL.', 'success');
                    } catch (err) { PortalShell.toast(err.message, 'error'); chk.checked = !chk.checked; }
                });
            });
            body.querySelectorAll('[data-edit-veh]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const v = state.fleet.find(x => String(x.id) === btn.dataset.editVeh);
                    if (v) this.openVehicleDrawer(v);
                });
            });
            body.querySelectorAll('[data-del-veh]').forEach(btn => {
                btn.addEventListener('click', async () => {
                    if (!confirm('Remove this vehicle schedule permanently?')) return;
                    try {
                        await API.deleteFleetVehicle(btn.dataset.delVeh);
                        PortalShell.toast('Vehicle deleted.', 'success');
                        await this.loadData();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            });
        },

        renderOperatorsTab(body) {
            body.innerHTML = `
                <div class="tug-card">
                    ${state.operators.length === 0 ? AdminApp.emptyState('verified_user', 'No transport operators registered yet.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead>
                                    <tr>
                                        <th>Operator</th>
                                        <th>Mode</th>
                                        <th>Contact</th>
                                        <th>Rating</th>
                                        <th>Status</th>
                                        <th style="text-align:right;">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${state.operators.map(op => `
                                        <tr>
                                            <td>
                                                <div class="adm-row-title">${AdminApp.esc(op.name)}</div>
                                                <div class="adm-row-sub">${AdminApp.esc(op.about || 'Verified Transit Partner')}</div>
                                            </td>
                                            <td><span class="tug-badge tug-badge-primary">${AdminApp.esc((op.subcategory_slug || op.domain_key || 'bus').toUpperCase())}</span></td>
                                            <td>
                                                <div>${AdminApp.esc(op.contact_phone || '—')}</div>
                                                <div class="adm-row-sub">${AdminApp.esc(op.contact_email || '')}</div>
                                            </td>
                                            <td class="tug-mono">${op.rating || '4.5'} ★</td>
                                            <td>${AdminApp.badge(op.status)}</td>
                                            <td>
                                                <div class="adm-actions-cell">
                                                    ${op.status !== 'active' ? `<button type="button" class="adm-icon-btn" title="Approve" data-op-approve="${op.id}"><i class="material-icons">check_circle</i></button>` : `<button type="button" class="adm-icon-btn" title="Suspend" data-op-suspend="${op.id}"><i class="material-icons">pause_circle</i></button>`}
                                                    <button type="button" class="adm-icon-btn" title="Edit" data-edit-op="${op.id}"><i class="material-icons">edit</i></button>
                                                    <button type="button" class="adm-icon-btn danger" title="Delete" data-del-op="${op.id}"><i class="material-icons">delete</i></button>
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

            body.querySelectorAll('[data-op-approve]').forEach(btn => {
                btn.addEventListener('click', async () => {
                    try {
                        await API.updateOperatorStatus(btn.dataset.opApprove, { status: 'active', verified: 1 });
                        PortalShell.toast('Operator verified & activated.', 'success');
                        await this.loadData();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            });
            body.querySelectorAll('[data-op-suspend]').forEach(btn => {
                btn.addEventListener('click', async () => {
                    try {
                        await API.updateOperatorStatus(btn.dataset.opSuspend, { status: 'suspended' });
                        PortalShell.toast('Operator suspended.', 'warn');
                        await this.loadData();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            });
            body.querySelectorAll('[data-edit-op]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const op = state.operators.find(o => String(o.id) === btn.dataset.editOp);
                    if (op) this.openOperatorDrawer(op);
                });
            });
            body.querySelectorAll('[data-del-op]').forEach(btn => {
                btn.addEventListener('click', async () => {
                    if (!confirm('Delete this operator?')) return;
                    try {
                        await API.deleteOperator(btn.dataset.delOp);
                        PortalShell.toast('Operator removed.', 'success');
                        await this.loadData();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            });
        },

        renderFlightsTab(body) {
            body.innerHTML = `
                <div class="tug-card">
                    <div class="tug-table-wrap">
                        <table class="tug-table adm-table">
                            <thead><tr><th>Code</th><th>Airline</th><th>Route</th><th>Schedule</th><th>Class &amp; Price</th><th>Status</th><th style="text-align:right;">Actions</th></tr></thead>
                            <tbody>
                                ${state.flights.map(f => `
                                    <tr>
                                        <td class="tug-mono" style="font-weight:700;">${AdminApp.esc(f.flight_code)}</td>
                                        <td><div class="adm-row-title">${AdminApp.esc(f.airline_name)}</div><div class="adm-row-sub">${AdminApp.esc(f.flight_type)}</div></td>
                                        <td>${AdminApp.esc(f.origin_city)} &rarr; ${AdminApp.esc(f.destination_city)}</td>
                                        <td>${AdminApp.esc(f.departure_time)} - ${AdminApp.esc(f.arrival_time)}<div class="adm-row-sub">${AdminApp.esc(f.duration)}</div></td>
                                        <td><div>${AdminApp.esc(f.cabin_class)}</div><div class="adm-row-title tug-mono">${AdminApp.esc(f.currency || 'USD')} ${f.selling_price}</div></td>
                                        <td>${AdminApp.badge(f.status)}</td>
                                        <td>
                                            <div class="adm-actions-cell">
                                                <button type="button" class="adm-icon-btn" data-edit-flt="${f.id}"><i class="material-icons">edit</i></button>
                                                <button type="button" class="adm-icon-btn danger" data-del-flt="${f.id}"><i class="material-icons">delete</i></button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            body.querySelectorAll('[data-edit-flt]').forEach(btn => btn.addEventListener('click', () => {
                const row = state.flights.find(x => String(x.id) === btn.dataset.editFlt);
                if (row) this.openFlightDrawer(row);
            }));
            body.querySelectorAll('[data-del-flt]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete flight record?')) return;
                await API.deleteResource('flights', btn.dataset.delFlt);
                PortalShell.toast('Flight deleted.', 'success');
                await this.loadData();
            }));
        },

        renderTransfersTab(body) {
            body.innerHTML = `
                <div class="tug-card">
                    <div class="tug-table-wrap">
                        <table class="tug-table adm-table">
                            <thead><tr><th>Service</th><th>Type &amp; Class</th><th>Capacity</th><th>Rate</th><th>Status</th><th style="text-align:right;">Actions</th></tr></thead>
                            <tbody>
                                ${state.transfers.map(t => `
                                    <tr>
                                        <td><div class="adm-row-title">${AdminApp.esc(t.title_en)}</div><div class="adm-row-sub">${AdminApp.esc(t.origin || t.city || 'Bangladesh')} ${t.destination ? '-> ' + AdminApp.esc(t.destination) : ''}</div></td>
                                        <td><span class="tug-badge">${AdminApp.esc(t.vehicle_type || 'car')}</span> <span class="adm-row-sub">${AdminApp.esc(t.service_type)}</span></td>
                                        <td class="tug-mono">${t.capacity_passengers || 4} pax</td>
                                        <td class="tug-mono" style="font-weight:700;">$${t.selling_price || t.base_price}</td>
                                        <td>${AdminApp.badge(t.status || (t.is_active ? 'active' : 'inactive'))}</td>
                                        <td>
                                            <div class="adm-actions-cell">
                                                <button type="button" class="adm-icon-btn" data-edit-trn="${t.id}"><i class="material-icons">edit</i></button>
                                                <button type="button" class="adm-icon-btn danger" data-del-trn="${t.id}"><i class="material-icons">delete</i></button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            body.querySelectorAll('[data-edit-trn]').forEach(btn => btn.addEventListener('click', () => {
                const row = state.transfers.find(x => String(x.id) === btn.dataset.editTrn);
                if (row) this.openTransferDrawer(row);
            }));
            body.querySelectorAll('[data-del-trn]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete transfer service?')) return;
                await API.deleteResource('transportation', btn.dataset.delTrn);
                PortalShell.toast('Transfer deleted.', 'success');
                await this.loadData();
            }));
        },

        renderSlotsTab(body) {
            body.innerHTML = `
                <div class="tug-card">
                    <div class="tug-table-wrap">
                        <table class="tug-table adm-table">
                            <thead><tr><th>Planner Component</th><th>Slot</th><th>Destination</th><th>Price (BDT)</th><th>Live</th><th style="text-align:right;">Actions</th></tr></thead>
                            <tbody>
                                ${state.transitSlots.map(s => `
                                    <tr>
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
                                                <input type="checkbox" ${s.is_active ? 'checked' : ''} data-toggle-slot="${s.id}">
                                                <span class="adm-switch-track"></span>
                                            </label>
                                        </td>
                                        <td>
                                            <div class="adm-actions-cell">
                                                <button type="button" class="adm-icon-btn" data-edit-slot="${s.id}"><i class="material-icons">edit</i></button>
                                                <button type="button" class="adm-icon-btn danger" data-del-slot="${s.id}"><i class="material-icons">delete</i></button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            body.querySelectorAll('[data-toggle-slot]').forEach(chk => chk.addEventListener('change', async () => {
                await API.toggleInventoryComponent(chk.dataset.toggleSlot);
                PortalShell.toast('Slot updated.', 'success');
            }));
            body.querySelectorAll('[data-edit-slot]').forEach(btn => btn.addEventListener('click', () => {
                const row = state.transitSlots.find(x => String(x.id) === btn.dataset.editSlot);
                if (row) this.openTransitSlotDrawer(row);
            }));
            body.querySelectorAll('[data-del-slot]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete slot component?')) return;
                await API.deleteInventoryComponent(btn.dataset.delSlot);
                PortalShell.toast('Slot deleted.', 'success');
                await this.loadData();
            }));
        },

        renderExcelTab(body) {
            body.innerHTML = `
                <div class="tug-card">
                    <div class="tug-card-head">
                        <div>
                            <h2 class="tug-card-title">Excel Bulk Fleet Importer (Writes Directly to transit_vehicles)</h2>
                            <p class="tug-card-sub">Upload .xlsx sheets to validate routes and commit them straight to live Travel Planner MySQL tables.</p>
                        </div>
                        <button type="button" class="tug-btn tug-btn-sm" id="xl-dl-template"><i class="material-icons" style="font-size:16px;">download</i> Download Template</button>
                    </div>
                    <div class="adm-dropzone" id="xl-dropzone">
                        <i class="material-icons" style="font-size:32px;color:var(--tug-primary);">upload_file</i>
                        <div style="font-weight:700;margin-top:6px;">Select or Drop .xlsx Schedule Sheet</div>
                        <div class="adm-row-sub">Supports Operator, CoachName, Mode, Class, OriginDistrict, OriginTerminal, DestDistrict, DestTerminal, DepartureTime, ArrivalTime, FareBDT</div>
                        <input type="file" id="xl-file-input" accept=".xlsx,.xls" style="display:none;">
                    </div>
                    <div id="xl-preview-area" style="margin-top:16px;"></div>
                </div>
            `;

            document.getElementById('xl-dl-template').addEventListener('click', () => this.downloadTemplate());
            const dz = document.getElementById('xl-dropzone');
            const inp = document.getElementById('xl-file-input');
            dz.addEventListener('click', () => inp.click());
            dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('dragover'); });
            dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
            dz.addEventListener('drop', e => {
                e.preventDefault();
                dz.classList.remove('dragover');
                if (e.dataTransfer.files[0]) this.previewExcel(e.dataTransfer.files[0]);
            });
            inp.addEventListener('change', e => {
                if (e.target.files[0]) this.previewExcel(e.target.files[0]);
            });
        },

        async downloadTemplate() {
            try {
                const res = await fetch(`${API.BASE_URL}/api/admin/transit/excel-template`, {
                    headers: { Authorization: `Bearer ${API.getToken()}` }
                });
                if (!res.ok) throw new Error('Template download failed');
                const blob = await res.blob();
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'TravelUp_Fleet_Template.xlsx';
                a.click();
            } catch (err) { PortalShell.toast(err.message, 'error'); }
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
                        <div class="adm-toolbar-left">
                            <span class="tug-badge tug-badge-success">${res.valid_count || 0} Valid Rows Ready</span>
                            ${res.error_count ? `<span class="tug-badge tug-badge-danger">${res.error_count} Warnings</span>` : ''}
                        </div>
                        <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="xl-commit-btn">Commit ${res.valid_count || 0} Rows to MySQL</button>
                    </div>
                    ${(res.errors || []).length ? `<div class="adm-alert-item"><div>${res.errors.map(e => AdminApp.esc(e)).join('<br>')}</div></div>` : ''}
                    <div class="tug-table-wrap">
                        <table class="tug-table adm-table">
                            <thead><tr><th>Operator</th><th>Coach</th><th>Mode</th><th>Corridor</th><th>Time</th><th>Fare</th></tr></thead>
                            <tbody>
                                ${state.excelPreviewRows.map(r => `
                                    <tr>
                                        <td>${AdminApp.esc(r.operator)}</td>
                                        <td>${AdminApp.esc(r.coachName)}</td>
                                        <td><span class="tug-badge">${AdminApp.esc(r.modeType)}</span></td>
                                        <td>${AdminApp.esc(r.originDist)} &rarr; ${AdminApp.esc(r.destDist)}</td>
                                        <td>${AdminApp.esc(r.depTime)} - ${AdminApp.esc(r.arrTime)}</td>
                                        <td class="tug-mono">${AdminApp.fmtTaka(r.fare)}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `;
                document.getElementById('xl-commit-btn').addEventListener('click', async () => {
                    try {
                        const commitFd = new FormData();
                        commitFd.append('file', state.excelFile);
                        const cRes = await API.importFleetExcel(commitFd, false);
                        PortalShell.toast(cRes.message, 'success');
                        state.activeTab = 'fleet';
                        await this.loadData();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            } catch (err) {
                PortalShell.toast(err.message, 'error');
            }
        },

        // Compact 4-Tab Right Slide-Over Drawer for Fleet Vehicles, Stoppages, Stage Fares & Seat Map
        openVehicleDrawer(vehicle = null) {
            const isEdit = Boolean(vehicle && vehicle.id);
            const draft = {
                operator: (vehicle && vehicle.operator) || (state.operators[0] && state.operators[0].name) || 'Ena Transport',
                name: (vehicle && vehicle.name) || '',
                regNo: (vehicle && vehicle.regNo) || '',
                modeType: (vehicle && vehicle.modeType) || 'bus',
                specs: (vehicle && vehicle.specs) || 'AC Business Class',
                fare: (vehicle && vehicle.fare) || 1200,
                duration: (vehicle && vehicle.duration) || '8h 00m',
                originUpazila: (vehicle && vehicle.originUpazila) || 'Dhaka',
                from: (vehicle && vehicle.from) || 'Gabtoli Terminal',
                destUpazila: (vehicle && vehicle.destUpazila) || "Cox's Bazar",
                to: (vehicle && vehicle.to) || 'Kolatoli Counter',
                depTime: (vehicle && vehicle.depTime) || '10:30 PM',
                arrTime: (vehicle && vehicle.arrTime) || '06:30 AM',
                linkedDestination: (vehicle && vehicle.linkedDestination) || 'coxsbazar',
                photo: (vehicle && vehicle.photo) || 'images/operators/bus_ena_sleeper_exact.png',
                stoppages: JSON.parse(JSON.stringify((vehicle && vehicle.stoppages) || [])),
                stageFares: JSON.parse(JSON.stringify((vehicle && vehicle.stageFares) || [])),
                seatPlan: JSON.parse(JSON.stringify((vehicle && vehicle.seatPlan) || { preset: '2x2-40', totalSeats: 40, seatMap: {} }))
            };

            let activeDrawerTab = 'identity';

            const renderDrawerContent = () => {
                const bodyEl = document.getElementById('adm-drawer-body');
                if (!bodyEl) return;

                if (activeDrawerTab === 'identity') {
                    bodyEl.innerHTML = `
                        <div class="adm-form-2">
                            <div class="adm-field">
                                <label class="adm-label">Operator</label>
                                <input type="text" id="vd-op" list="vd-op-list" class="tug-input" value="${AdminApp.esc(draft.operator)}">
                                <datalist id="vd-op-list">${state.operators.map(o => `<option value="${AdminApp.esc(o.name)}">`).join('')}</datalist>
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Mode Type</label>
                                <select id="vd-mode" class="tug-select">
                                    ${['bus', 'train', 'flight', 'launch', 'jeep', 'microbus', 'taxi', 'cng'].map(m => `<option value="${m}" ${draft.modeType === m ? 'selected' : ''}>${m.toUpperCase()}</option>`).join('')}
                                </select>
                            </div>
                            <div class="adm-field adm-span-2">
                                <label class="adm-label">Coach / Vessel / Route Title</label>
                                <input type="text" id="vd-name" class="tug-input" value="${AdminApp.esc(draft.name)}">
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Class / Specs</label>
                                <input type="text" id="vd-specs" class="tug-input" value="${AdminApp.esc(draft.specs)}">
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Registration / Code</label>
                                <input type="text" id="vd-reg" class="tug-input" value="${AdminApp.esc(draft.regNo)}">
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Base Fare</label>
                                <div class="adm-input-unit">
                                    <input type="number" id="vd-fare" value="${draft.fare}">
                                    <span class="adm-unit-tag">BDT</span>
                                </div>
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Journey Duration</label>
                                <input type="text" id="vd-dur" class="tug-input" value="${AdminApp.esc(draft.duration)}">
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Departure</label>
                                <input type="text" id="vd-dep" class="tug-input" value="${AdminApp.esc(draft.depTime)}">
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Arrival</label>
                                <input type="text" id="vd-arr" class="tug-input" value="${AdminApp.esc(draft.arrTime)}">
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Destination Slug</label>
                                <input type="text" id="vd-dest-slug" class="tug-input" value="${AdminApp.esc(draft.linkedDestination)}">
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Photo URL</label>
                                <input type="text" id="vd-photo" class="tug-input" value="${AdminApp.esc(draft.photo)}">
                            </div>
                        </div>
                    `;
                    const bind = (id, key, num = false) => {
                        const el = document.getElementById(id);
                        if (el) el.addEventListener('input', () => { draft[key] = num ? (parseFloat(el.value) || 0) : el.value; });
                    };
                    bind('vd-op', 'operator'); bind('vd-mode', 'modeType'); bind('vd-name', 'name');
                    bind('vd-specs', 'specs'); bind('vd-reg', 'regNo'); bind('vd-fare', 'fare', true);
                    bind('vd-dur', 'duration'); bind('vd-dep', 'depTime'); bind('vd-arr', 'arrTime');
                    bind('vd-dest-slug', 'linkedDestination'); bind('vd-photo', 'photo');
                } else if (activeDrawerTab === 'stops') {
                    bodyEl.innerHTML = `
                        <div class="adm-form-2" style="margin-bottom:14px;">
                            <div class="adm-field">
                                <label class="adm-label">Origin City / Upazila</label>
                                <input type="text" id="vd-orig-u" class="tug-input" value="${AdminApp.esc(draft.originUpazila)}">
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Origin Terminal</label>
                                <input type="text" id="vd-from" class="tug-input" value="${AdminApp.esc(draft.from)}">
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Destination City / Upazila</label>
                                <input type="text" id="vd-dest-u" class="tug-input" value="${AdminApp.esc(draft.destUpazila)}">
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Destination Counter</label>
                                <input type="text" id="vd-to" class="tug-input" value="${AdminApp.esc(draft.to)}">
                            </div>
                        </div>
                        <div class="adm-toolbar">
                            <span class="adm-label">Intermediate Stoppages (${draft.stoppages.length})</span>
                            <button type="button" class="tug-btn tug-btn-sm" id="vd-add-stop"><i class="material-icons" style="font-size:15px;">add</i> Add Stop</button>
                        </div>
                        <div id="vd-stops-list" style="display:flex;flex-direction:column;gap:8px;">
                            ${draft.stoppages.map((st, idx) => `
                                <div class="adm-form-4" style="padding:8px;border:1px solid var(--tug-border);border-radius:9px;background:var(--tug-subtle);">
                                    <input type="text" class="tug-input" placeholder="Terminal Name" value="${AdminApp.esc(st.name || '')}" data-st="${idx}:name">
                                    <input type="text" class="tug-input" placeholder="Arr Time" value="${AdminApp.esc(st.arrTime || '')}" data-st="${idx}:arrTime">
                                    <input type="text" class="tug-input" placeholder="Dep Time" value="${AdminApp.esc(st.depTime || '')}" data-st="${idx}:depTime">
                                    <div style="display:flex;gap:6px;">
                                        <input type="number" class="tug-input" value="${st.halt || 5}" data-st="${idx}:halt" style="width:70px;">
                                        <button type="button" class="adm-icon-btn danger" data-del-st="${idx}"><i class="material-icons">close</i></button>
                                    </div>
                                </div>
                            `).join('') || '<div class="adm-row-sub">Direct non-stop corridor. Click Add Stop to define intermediate counters.</div>'}
                        </div>
                    `;
                    document.getElementById('vd-orig-u').addEventListener('input', e => draft.originUpazila = e.target.value);
                    document.getElementById('vd-from').addEventListener('input', e => draft.from = e.target.value);
                    document.getElementById('vd-dest-u').addEventListener('input', e => draft.destUpazila = e.target.value);
                    document.getElementById('vd-to').addEventListener('input', e => draft.to = e.target.value);
                    document.getElementById('vd-add-stop').addEventListener('click', () => {
                        draft.stoppages.push({ name: '', arrTime: '', depTime: '', halt: 5, stopType: 'Both' });
                        renderDrawerContent();
                    });
                    bodyEl.querySelectorAll('[data-st]').forEach(inp => inp.addEventListener('input', () => {
                        const [i, k] = inp.dataset.st.split(':');
                        draft.stoppages[Number(i)][k] = k === 'halt' ? (parseInt(inp.value, 10) || 0) : inp.value;
                    }));
                    bodyEl.querySelectorAll('[data-del-st]').forEach(btn => btn.addEventListener('click', () => {
                        draft.stoppages.splice(Number(btn.dataset.delSt), 1);
                        renderDrawerContent();
                    }));
                } else if (activeDrawerTab === 'fares') {
                    bodyEl.innerHTML = `
                        <div class="adm-toolbar">
                            <span class="adm-label">Stage-Wise Segment Fares (${draft.stageFares.length})</span>
                            <div style="display:flex;gap:6px;">
                                <button type="button" class="tug-btn tug-btn-sm" id="vd-gen-fares">Auto-Generate</button>
                                <button type="button" class="tug-btn tug-btn-sm" id="vd-add-fare"><i class="material-icons" style="font-size:15px;">add</i> Add Stage</button>
                            </div>
                        </div>
                        <div style="display:flex;flex-direction:column;gap:8px;">
                            ${draft.stageFares.map((sf, idx) => `
                                <div class="adm-form-3" style="padding:8px;border:1px solid var(--tug-border);border-radius:9px;background:var(--tug-subtle);">
                                    <input type="text" class="tug-input" value="${AdminApp.esc(sf.from || '')}" data-sf="${idx}:from">
                                    <input type="text" class="tug-input" value="${AdminApp.esc(sf.to || '')}" data-sf="${idx}:to">
                                    <div style="display:flex;gap:6px;">
                                        <input type="number" class="tug-input" value="${sf.fare || 0}" data-sf="${idx}:fare">
                                        <button type="button" class="adm-icon-btn danger" data-del-sf="${idx}"><i class="material-icons">close</i></button>
                                    </div>
                                </div>
                            `).join('') || '<div class="adm-row-sub">No segment override defined. Base fare applies end-to-end.</div>'}
                        </div>
                    `;
                    document.getElementById('vd-add-fare').addEventListener('click', () => {
                        draft.stageFares.push({ from: draft.from, to: draft.to, stageType: 'segment', fare: draft.fare });
                        renderDrawerContent();
                    });
                    document.getElementById('vd-gen-fares').addEventListener('click', () => {
                        const stops = [draft.from, ...draft.stoppages.map(s => s.name).filter(Boolean), draft.to];
                        const generated = [];
                        for (let i = 0; i < stops.length - 1; i++) {
                            generated.push({
                                from: stops[i],
                                to: stops[stops.length - 1],
                                stageType: i === 0 ? 'full' : 'boarding_segment',
                                fare: Math.round(draft.fare * ((stops.length - 1 - i) / Math.max(1, stops.length - 1)))
                            });
                        }
                        draft.stageFares = generated;
                        renderDrawerContent();
                    });
                    bodyEl.querySelectorAll('[data-sf]').forEach(inp => inp.addEventListener('input', () => {
                        const [i, k] = inp.dataset.sf.split(':');
                        draft.stageFares[Number(i)][k] = k === 'fare' ? (parseFloat(inp.value) || 0) : inp.value;
                    }));
                    bodyEl.querySelectorAll('[data-del-sf]').forEach(btn => btn.addEventListener('click', () => {
                        draft.stageFares.splice(Number(btn.dataset.delSf), 1);
                        renderDrawerContent();
                    }));
                } else {
                    const preset = SEAT_PRESETS[draft.seatPlan.preset] || SEAT_PRESETS['2x2-40'];
                    draft.seatPlan.totalSeats = preset.total;
                    const seatMap = draft.seatPlan.seatMap || (draft.seatPlan.seatMap = {});
                    const counts = { female: 0, vip: 0, blocked: 0 };
                    Object.values(seatMap).forEach(v => { if (counts[v] !== undefined) counts[v]++; });

                    bodyEl.innerHTML = `
                        <div class="adm-form-2">
                            <div class="adm-field">
                                <label class="adm-label">Layout Preset</label>
                                <select id="vd-seat-preset" class="tug-select">
                                    ${Object.keys(SEAT_PRESETS).map(k => `<option value="${k}" ${draft.seatPlan.preset === k ? 'selected' : ''}>${k.toUpperCase()} (${SEAT_PRESETS[k].total} seats)</option>`).join('')}
                                </select>
                            </div>
                            <div class="adm-field">
                                <label class="adm-label">Cycle Mode on Click</label>
                                <div class="adm-row-sub" style="padding-top:6px;">Standard &rarr; Female &rarr; VIP &rarr; Blocked</div>
                            </div>
                        </div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
                            <span class="tug-badge">Total: ${preset.total}</span>
                            <span class="tug-badge tug-badge-info">Female: ${counts.female}</span>
                            <span class="tug-badge tug-badge-warn">VIP: ${counts.vip}</span>
                            <span class="tug-badge tug-badge-danger">Blocked: ${counts.blocked}</span>
                        </div>
                        <div class="adm-seat-grid" style="grid-template-columns:repeat(${preset.cols}, 1fr);">
                            ${preset.labels.map(lbl => {
                                if (!lbl) return '<div class="adm-seat-aisle"></div>';
                                const st = seatMap[lbl] || 'standard';
                                return `<button type="button" class="adm-seat-cell ${st !== 'standard' ? 'is-' + st : ''}" data-seat-btn="${AdminApp.esc(lbl)}">${AdminApp.esc(lbl)}</button>`;
                            }).join('')}
                        </div>
                    `;
                    document.getElementById('vd-seat-preset').addEventListener('change', e => {
                        draft.seatPlan.preset = e.target.value;
                        draft.seatPlan.seatMap = {};
                        renderDrawerContent();
                    });
                    bodyEl.querySelectorAll('[data-seat-btn]').forEach(btn => btn.addEventListener('click', () => {
                        const code = btn.dataset.seatBtn;
                        const order = ['standard', 'female', 'vip', 'blocked'];
                        const cur = seatMap[code] || 'standard';
                        const next = order[(order.indexOf(cur) + 1) % order.length];
                        if (next === 'standard') delete seatMap[code];
                        else seatMap[code] = next;
                        renderDrawerContent();
                    }));
                }
            };

            AdminApp.openDrawer({
                title: isEdit ? `Edit Fleet: ${draft.name}` : 'Add Transit Fleet Vehicle',
                width: 600,
                activeTab: 'identity',
                tabs: [
                    { id: 'identity', label: 'Identity', icon: 'directions_bus' },
                    { id: 'stops', label: 'Route & Stops', icon: 'route' },
                    { id: 'fares', label: 'Stage Fares', icon: 'payments' },
                    { id: 'seats', label: 'Seat Map', icon: 'event_seat' }
                ],
                onTabSwitch: (tabId) => {
                    activeDrawerTab = tabId;
                    renderDrawerContent();
                },
                footHtml: `
                    <button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button>
                    <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="vd-save-btn">Save Vehicle Schedule</button>
                `
            });
            renderDrawerContent();

            document.getElementById('vd-save-btn').addEventListener('click', async () => {
                if (!draft.operator || !draft.name || !draft.from || !draft.to) {
                    return PortalShell.toast('Operator, Coach Title, Origin Terminal and Dest Counter are required.', 'warn');
                }
                try {
                    if (isEdit) await API.updateFleetVehicle(vehicle.id, draft);
                    else await API.createFleetVehicle(draft);
                    PortalShell.toast('Transit schedule persisted to MySQL.', 'success');
                    AdminApp.closeDrawer();
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        },

        openOperatorDrawer(op = null) {
            const isEdit = Boolean(op && op.id);
            AdminApp.openDrawer({
                title: isEdit ? `Edit Operator: ${op.name}` : 'New Transit Operator',
                width: 480,
                bodyHtml: `
                    <div class="adm-form-2">
                        <div class="adm-field adm-span-2">
                            <label class="adm-label">Company Name</label>
                            <input type="text" id="op-name" class="tug-input" value="${AdminApp.esc((op && op.name) || '')}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Primary Mode</label>
                            <select id="op-sub" class="tug-select">
                                ${['bus', 'train', 'flight', 'launch', 'jeep', 'microbus', 'taxi', 'cargo'].map(s => `<option value="${s}" ${(op && op.subcategory_slug) === s ? 'selected' : ''}>${s.toUpperCase()}</option>`).join('')}
                            </select>
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Rating</label>
                            <input type="number" step="0.1" max="5" id="op-rating" class="tug-input" value="${(op && op.rating) || 4.7}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Phone</label>
                            <input type="text" id="op-phone" class="tug-input" value="${AdminApp.esc((op && op.contact_phone) || '')}">
                        </div>
                        <div class="adm-field">
                            <label class="adm-label">Email</label>
                            <input type="email" id="op-email" class="tug-input" value="${AdminApp.esc((op && op.contact_email) || '')}">
                        </div>
                        <div class="adm-field adm-span-2">
                            <label class="adm-label">About / Fleet Summary</label>
                            <textarea id="op-about" class="tug-textarea">${AdminApp.esc((op && op.about) || '')}</textarea>
                        </div>
                    </div>
                `,
                footHtml: `
                    <button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button>
                    <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="op-save-btn">Save Operator</button>
                `
            });
            document.getElementById('op-save-btn').addEventListener('click', async () => {
                const payload = {
                    name: document.getElementById('op-name').value.trim(),
                    domain_key: 'transit',
                    subcategory_slug: document.getElementById('op-sub').value,
                    rating: parseFloat(document.getElementById('op-rating').value) || 4.7,
                    contact_phone: document.getElementById('op-phone').value.trim(),
                    contact_email: document.getElementById('op-email').value.trim(),
                    about: document.getElementById('op-about').value.trim(),
                    status: 'active',
                    verified: 1
                };
                if (!payload.name) return PortalShell.toast('Operator name required.', 'warn');
                try {
                    if (isEdit) await API.updateOperator(op.id, payload);
                    else await API.createOperator(payload);
                    PortalShell.toast('Operator saved.', 'success');
                    AdminApp.closeDrawer();
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        },

        openFlightDrawer(row = null) {
            const isEdit = Boolean(row && row.id);
            AdminApp.openDrawer({
                title: isEdit ? `Edit Flight: ${row.flight_code}` : 'Add Flight Schedule',
                width: 500,
                bodyHtml: `
                    <div class="adm-form-2">
                        <div class="adm-field"><label class="adm-label">Flight Code</label><input type="text" id="fl-code" class="tug-input" value="${AdminApp.esc((row && row.flight_code) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">Airline</label><input type="text" id="fl-air" class="tug-input" value="${AdminApp.esc((row && row.airline_name) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">Type</label><select id="fl-type" class="tug-select"><option value="domestic" ${(row && row.flight_type) === 'domestic' ? 'selected' : ''}>Domestic</option><option value="international" ${(row && row.flight_type) === 'international' ? 'selected' : ''}>International</option></select></div>
                        <div class="adm-field"><label class="adm-label">Cabin Class</label><select id="fl-cabin" class="tug-select">${['Economy', 'Premium Economy', 'Business', 'First'].map(c => `<option value="${c}" ${(row && row.cabin_class) === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
                        <div class="adm-field"><label class="adm-label">Origin Airport</label><input type="text" id="fl-orig" class="tug-input" value="${AdminApp.esc((row && row.origin_city) || 'Dhaka (DAC)')}"></div>
                        <div class="adm-field"><label class="adm-label">Dest Airport</label><input type="text" id="fl-dest" class="tug-input" value="${AdminApp.esc((row && row.destination_city) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">Dep Time</label><input type="text" id="fl-dep" class="tug-input" value="${AdminApp.esc((row && row.departure_time) || '09:30 AM')}"></div>
                        <div class="adm-field"><label class="adm-label">Arr Time</label><input type="text" id="fl-arr" class="tug-input" value="${AdminApp.esc((row && row.arrival_time) || '10:35 AM')}"></div>
                        <div class="adm-field"><label class="adm-label">Selling Price</label><input type="number" id="fl-price" class="tug-input" value="${(row && row.selling_price) || 65}"></div>
                        <div class="adm-field"><label class="adm-label">Status</label><select id="fl-status" class="tug-select"><option value="active" ${(row && row.status) !== 'inactive' ? 'selected' : ''}>Active</option><option value="inactive" ${(row && row.status) === 'inactive' ? 'selected' : ''}>Inactive</option></select></div>
                    </div>
                `,
                footHtml: `<button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="fl-save-btn">Save Flight</button>`
            });
            document.getElementById('fl-save-btn').addEventListener('click', async () => {
                const payload = {
                    flight_code: document.getElementById('fl-code').value.trim(),
                    airline_name: document.getElementById('fl-air').value.trim(),
                    flight_type: document.getElementById('fl-type').value,
                    cabin_class: document.getElementById('fl-cabin').value,
                    origin_city: document.getElementById('fl-orig').value.trim(),
                    destination_city: document.getElementById('fl-dest').value.trim(),
                    departure_time: document.getElementById('fl-dep').value.trim(),
                    arrival_time: document.getElementById('fl-arr').value.trim(),
                    selling_price: parseFloat(document.getElementById('fl-price').value) || 0,
                    base_price: parseFloat(document.getElementById('fl-price').value) || 0,
                    status: document.getElementById('fl-status').value
                };
                if (!payload.flight_code || !payload.airline_name) return PortalShell.toast('Flight code and airline required.', 'warn');
                try {
                    if (isEdit) await API.updateResource('flights', row.id, payload);
                    else await API.createResource('flights', payload);
                    PortalShell.toast('Flight saved.', 'success');
                    AdminApp.closeDrawer();
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        },

        openTransferDrawer(row = null) {
            const isEdit = Boolean(row && row.id);
            AdminApp.openDrawer({
                title: isEdit ? `Edit Transfer: ${row.title_en}` : 'Add Local Transfer / Rental',
                width: 500,
                bodyHtml: `
                    <div class="adm-form-2">
                        <div class="adm-field adm-span-2"><label class="adm-label">Service Title</label><input type="text" id="tr-title" class="tug-input" value="${AdminApp.esc((row && row.title_en) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">Vehicle Type</label><select id="tr-vt" class="tug-select">${['private_car', 'public', 'flight', 'scooter', 'boat'].map(v => `<option value="${v}" ${(row && row.vehicle_type) === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
                        <div class="adm-field"><label class="adm-label">Service Type</label><select id="tr-st" class="tug-select">${['airport_transfer', 'daily_rental', 'intercity', 'guided_driver'].map(s => `<option value="${s}" ${(row && row.service_type) === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
                        <div class="adm-field"><label class="adm-label">City</label><input type="text" id="tr-city" class="tug-input" value="${AdminApp.esc((row && row.city) || "Cox's Bazar")}"></div>
                        <div class="adm-field"><label class="adm-label">Capacity (Pax)</label><input type="number" id="tr-cap" class="tug-input" value="${(row && row.capacity_passengers) || 4}"></div>
                        <div class="adm-field"><label class="adm-label">Rate</label><input type="number" id="tr-price" class="tug-input" value="${(row && (row.selling_price || row.base_price)) || 35}"></div>
                        <div class="adm-field"><label class="adm-label">Status</label><select id="tr-status" class="tug-select"><option value="active" ${(row && row.status) !== 'inactive' ? 'selected' : ''}>Active</option><option value="inactive" ${(row && row.status) === 'inactive' ? 'selected' : ''}>Inactive</option></select></div>
                    </div>
                `,
                footHtml: `<button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="tr-save-btn">Save Transfer</button>`
            });
            document.getElementById('tr-save-btn').addEventListener('click', async () => {
                const p = parseFloat(document.getElementById('tr-price').value) || 0;
                const payload = {
                    title_en: document.getElementById('tr-title').value.trim(),
                    vehicle_type: document.getElementById('tr-vt').value,
                    service_type: document.getElementById('tr-st').value,
                    city: document.getElementById('tr-city').value.trim(),
                    capacity_passengers: parseInt(document.getElementById('tr-cap').value, 10) || 4,
                    base_price: p,
                    selling_price: p,
                    status: document.getElementById('tr-status').value,
                    is_active: document.getElementById('tr-status').value === 'active' ? 1 : 0
                };
                if (!payload.title_en) return PortalShell.toast('Title is required.', 'warn');
                try {
                    if (isEdit) await API.updateResource('transportation', row.id, payload);
                    else await API.createResource('transportation', payload);
                    PortalShell.toast('Transfer saved.', 'success');
                    AdminApp.closeDrawer();
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        },

        openTransitSlotDrawer(row = null) {
            const isEdit = Boolean(row && row.id);
            AdminApp.openDrawer({
                title: isEdit ? `Edit Slot: ${row.name}` : 'Add Planner Transit Component',
                width: 480,
                bodyHtml: `
                    <div class="adm-form-2">
                        <div class="adm-field"><label class="adm-label">Slot Key</label><select id="ts-slot" class="tug-select">${['bus', 'coach', 'train', 'flight', 'launch', 'jeep', 'microbus', 'cng'].map(s => `<option value="${s}" ${(row && row.slot_key) === s ? 'selected' : ''}>${s.toUpperCase()}</option>`).join('')}</select></div>
                        <div class="adm-field"><label class="adm-label">Destination Slug</label><input type="text" id="ts-dest" class="tug-input" value="${AdminApp.esc((row && row.destination_slug) || 'all')}"></div>
                        <div class="adm-field adm-span-2"><label class="adm-label">Title</label><input type="text" id="ts-name" class="tug-input" value="${AdminApp.esc((row && row.name) || '')}"></div>
                        <div class="adm-field adm-span-2"><label class="adm-label">Subtitle / Schedule Spec</label><input type="text" id="ts-sub" class="tug-input" value="${AdminApp.esc((row && row.sub) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">Price (BDT)</label><input type="number" id="ts-price" class="tug-input" value="${(row && row.price) || 900}"></div>
                        <div class="adm-field"><label class="adm-label">Image URL</label><input type="text" id="ts-img" class="tug-input" value="${AdminApp.esc((row && row.img) || '')}"></div>
                    </div>
                `,
                footHtml: `<button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="ts-save-btn">Save Component</button>`
            });
            document.getElementById('ts-save-btn').addEventListener('click', async () => {
                const payload = {
                    slot_key: document.getElementById('ts-slot').value,
                    domain_key: 'transit',
                    destination_slug: document.getElementById('ts-dest').value.trim() || 'all',
                    name: document.getElementById('ts-name').value.trim(),
                    sub: document.getElementById('ts-sub').value.trim(),
                    price: parseFloat(document.getElementById('ts-price').value) || 0,
                    img: document.getElementById('ts-img').value.trim() || 'images/categories/cat_transit.png',
                    has_seats: 1
                };
                if (!payload.name) return PortalShell.toast('Component title required.', 'warn');
                try {
                    if (isEdit) await API.updateInventoryComponent(row.id, payload);
                    else await API.createInventoryComponent(payload);
                    PortalShell.toast('Planner slot saved.', 'success');
                    AdminApp.closeDrawer();
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        }
    };

    AdminApp.registerModule('travel-planner', TravelPlannerView);
})();
