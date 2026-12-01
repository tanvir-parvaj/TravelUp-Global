/**
 * TravelUp Global — Page 5: Unified Bookings & Multi-Channel Operations Center
 * Handles Package Bookings, Custom 360° Tour Trips (+ Seat Holds), Split-Bill Groups,
 * Corporate B2B Quotations, Visa Applications, Customer Leads & Reviews, and Live Weather Alerts.
 */
(function () {
    'use strict';

    const state = {
        activeTab: 'bookings',
        search: '',
        statusFilter: 'all',
        bookings: [],
        trips: [],
        holds: [],
        splits: [],
        quotations: [],
        visas: [],
        leads: [],
        reviews: [],
        alerts: []
    };

    const BookingsOpsView = {
        async render(container, opts = {}) {
            if (opts.tab) state.activeTab = opts.tab;

            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title">
                            <span>Bookings &amp; Ops</span>
                            <span class="tug-badge tug-badge-success">Live</span>
                        </h1>
                    </div>
                    <div class="adm-head-actions">
                        <button type="button" class="tug-btn tug-btn-danger tug-btn-sm" id="ops-broadcast-btn">
                            <i class="material-icons" style="font-size:16px;">warning</i> Weather Alert
                        </button>
                    </div>
                </div>

                <div class="adm-tabs">
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'bookings' ? 'active' : ''}" data-ops-tab="bookings"><i class="material-icons">confirmation_number</i>Bookings <span class="adm-tab-count" id="oc-bk">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'trips' ? 'active' : ''}" data-ops-tab="trips"><i class="material-icons">route</i>Custom Trips <span class="adm-tab-count" id="oc-tp">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'splits' ? 'active' : ''}" data-ops-tab="splits"><i class="material-icons">group_work</i>Split-Bills <span class="adm-tab-count" id="oc-sp">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'quotations' ? 'active' : ''}" data-ops-tab="quotations"><i class="material-icons">business</i>Corporate B2B <span class="adm-tab-count" id="oc-qt">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'visas' ? 'active' : ''}" data-ops-tab="visas"><i class="material-icons">badge</i>Visas <span class="adm-tab-count" id="oc-vs">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'leads' ? 'active' : ''}" data-ops-tab="leads"><i class="material-icons">support_agent</i>Leads &amp; Reviews <span class="adm-tab-count" id="oc-ld">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'alerts' ? 'active' : ''}" data-ops-tab="alerts"><i class="material-icons">notifications_active</i>Alerts <span class="adm-tab-count" id="oc-al">0</span></button>
                </div>

                <div id="ops-body"></div>
            `;

            container.querySelectorAll('[data-ops-tab]').forEach(btn => btn.addEventListener('click', () => {
                state.activeTab = btn.dataset.opsTab;
                this.render(container);
            }));

            document.getElementById('ops-broadcast-btn').addEventListener('click', () => this.openAlertDrawer());

            await this.loadData();
        },

        async loadData() {
            try {
                const [bk, tp, sp, qt, vs, lr, al] = await Promise.all([
                    API.getAdminBookings({ search: state.search }),
                    API.getAdminTrips(),
                    API.getAdminSplitBills(),
                    API.getAdminQuotations(),
                    API.getAdminVisas(),
                    API.getAdminLeadsReviews(),
                    API.getAdminAlerts()
                ]);
                state.bookings = bk.bookings || [];
                state.trips = tp.trips || [];
                state.holds = tp.active_holds || [];
                state.splits = sp.groups || [];
                state.quotations = qt.quotations || [];
                state.visas = vs.visas || [];
                state.leads = lr.leads || [];
                state.reviews = lr.reviews || [];
                state.alerts = al.alerts || [];

                const setTxt = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = n; };
                setTxt('oc-bk', state.bookings.length);
                setTxt('oc-tp', state.trips.length);
                setTxt('oc-sp', state.splits.length);
                setTxt('oc-qt', state.quotations.length);
                setTxt('oc-vs', state.visas.length);
                setTxt('oc-ld', state.leads.length + state.reviews.length);
                setTxt('oc-al', state.alerts.filter(a => a.is_active).length);

                this.paintTab();
            } catch (err) { PortalShell.toast(err.message, 'error'); }
        },

        paintTab() {
            const body = document.getElementById('ops-body');
            if (!body) return;

            if (state.activeTab === 'trips') return this.renderTrips(body);
            if (state.activeTab === 'splits') return this.renderSplits(body);
            if (state.activeTab === 'quotations') return this.renderQuotations(body);
            if (state.activeTab === 'visas') return this.renderVisas(body);
            if (state.activeTab === 'leads') return this.renderLeadsReviews(body);
            if (state.activeTab === 'alerts') return this.renderAlerts(body);
            return this.renderBookings(body);
        },

        renderBookings(body) {
            const rows = state.statusFilter === 'all'
                ? state.bookings
                : state.bookings.filter(b => String(b.status || '').toLowerCase() === state.statusFilter);
            body.innerHTML = `
                <div class="adm-search-shell">
                    <div class="adm-search-input-wrap">
                        <i class="material-icons">search</i>
                        <input type="text" id="ops-bk-search" value="${AdminApp.esc(state.search)}" aria-label="Search">
                    </div>
                    <div class="adm-filter-pills" id="ops-bk-pills">
                        ${['all', 'pending', 'confirmed', 'cancelled'].map(st => `
                            <button type="button" class="adm-filter-pill ${state.statusFilter === st ? 'active' : ''}" data-bk-filter="${st}">
                                ${st === 'all' ? 'All' : st.charAt(0).toUpperCase() + st.slice(1)}
                            </button>
                        `).join('')}
                    </div>
                    <div class="adm-toolbar-right">
                        <span class="tug-badge">${rows.length} Records</span>
                        ${AdminApp.bulkBarHtml('bookings')}
                    </div>
                </div>
                <div class="tug-card">
                    ${rows.length === 0 ? AdminApp.emptyState('confirmation_number', 'No bookings found.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead><tr><th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="bookings" aria-label="Select all"></th><th>Booking Ref</th><th>Customer</th><th>Start Date &amp; Pax</th><th>Amount</th><th>Status</th><th style="text-align:right;">Actions</th></tr></thead>
                                <tbody>
                                    ${rows.map(b => `
                                        <tr>
                                            <td><input type="checkbox" class="adm-bulk-row" data-bulk-res="bookings" value="${b.id}" aria-label="Select"></td>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.esc(b.booking_ref)}</td>
                                            <td><div class="adm-row-title">${AdminApp.esc(b.customer_name || 'Guest')}</div><div class="adm-row-sub">${AdminApp.esc(b.customer_phone || b.customer_email || '')}</div></td>
                                            <td>${AdminApp.fmtDate(b.start_date)} &bull; ${b.travelers_count || 1} pax</td>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(b.total_price)}</td>
                                            <td>${AdminApp.badge(b.status)} ${AdminApp.badge(b.payment_status || 'unpaid')}</td>
                                            <td>
                                                <div class="adm-actions-cell">
                                                    ${b.status !== 'confirmed' ? `<button type="button" class="adm-icon-btn" title="Confirm" data-bk-st="${b.id}:confirmed"><i class="material-icons">check_circle</i></button>` : ''}
                                                    ${b.status !== 'cancelled' ? `<button type="button" class="adm-icon-btn danger" title="Cancel" data-bk-st="${b.id}:cancelled"><i class="material-icons">cancel</i></button>` : ''}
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
            document.getElementById('ops-bk-search').addEventListener('input', e => {
                state.search = e.target.value;
                clearTimeout(this._deb);
                this._deb = setTimeout(() => this.loadData(), 280);
            });
            body.querySelectorAll('[data-bk-filter]').forEach(btn => btn.addEventListener('click', () => {
                state.statusFilter = btn.dataset.bkFilter;
                this.renderBookings(body);
            }));
            AdminApp.attachBulkTable({ container: body, resource: 'bookings', onDone: () => this.loadData() });
            body.querySelectorAll('[data-bk-st]').forEach(btn => btn.addEventListener('click', async () => {
                const [id, st] = btn.dataset.bkSt.split(':');
                await API.updateBookingStatus(id, st);
                PortalShell.toast(`Booking marked ${st}.`, 'success');
                await this.loadData();
            }));
        },

        renderTrips(body) {
            body.innerHTML = `
                ${state.holds.length ? `<div class="adm-alert-item info"><div><strong>${state.holds.length} Active 10-Min Seat Hold(s)</strong> currently locked in MySQL concurrency queue.</div></div>` : ''}
                <div class="tug-card">
                    ${state.trips.length === 0 ? AdminApp.emptyState('route', 'No custom 360° itineraries booked yet.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead><tr><th>Trip Code</th><th>Lead Traveler</th><th>Corridor &amp; Dates</th><th>Total (BDT)</th><th>Status</th><th style="text-align:right;">Actions</th></tr></thead>
                                <tbody>
                                    ${state.trips.map(t => `
                                        <tr>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.esc(t.trip_code)}</td>
                                            <td><div class="adm-row-title">${AdminApp.esc(t.lead_name || 'Traveler')}</div><div class="adm-row-sub">${AdminApp.esc(t.lead_phone || t.lead_email || '')}</div></td>
                                            <td><div class="adm-row-title">${AdminApp.esc(t.origin_upazila)} &rarr; ${AdminApp.esc(t.destination_slug)}</div><div class="adm-row-sub">${AdminApp.fmtDate(t.departure_date)} • ${t.travelers_count} pax</div></td>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(t.grand_total)}</td>
                                            <td>${AdminApp.badge(t.status)} ${AdminApp.badge(t.payment_status || 'unpaid')}</td>
                                            <td>
                                                <div class="adm-actions-cell">
                                                    <button type="button" class="adm-icon-btn" title="Inspect Components" data-view-tp="${t.id}"><i class="material-icons">visibility</i></button>
                                                    <button type="button" class="adm-icon-btn" title="Confirm Trip" data-tp-st="${t.id}:confirmed"><i class="material-icons">check_circle</i></button>
                                                    <button type="button" class="adm-icon-btn danger" title="Cancel" data-tp-st="${t.id}:cancelled"><i class="material-icons">cancel</i></button>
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
            body.querySelectorAll('[data-tp-st]').forEach(btn => btn.addEventListener('click', async () => {
                const [id, st] = btn.dataset.tpSt.split(':');
                await API.updateAdminTrip(id, { status: st, payment_status: st === 'confirmed' ? 'paid' : undefined });
                PortalShell.toast(`Custom trip marked ${st}.`, 'success');
                await this.loadData();
            }));
            body.querySelectorAll('[data-view-tp]').forEach(btn => btn.addEventListener('click', () => {
                const t = state.trips.find(x => String(x.id) === btn.dataset.viewTp);
                if (!t) return;
                let comps = t.components_data;
                try { if (typeof comps === 'string') comps = JSON.parse(comps); } catch {}
                AdminApp.openDrawer({
                    title: `Trip Itinerary: ${t.trip_code}`,
                    width: 520,
                    bodyHtml: `
                        <div class="adm-form-2" style="margin-bottom:14px;">
                            <div><span class="adm-label">Lead Traveler</span><div class="adm-row-title">${AdminApp.esc(t.lead_name || '—')}</div></div>
                            <div><span class="adm-label">Phone / Email</span><div class="adm-row-sub">${AdminApp.esc(t.lead_phone || '')} ${AdminApp.esc(t.lead_email || '')}</div></div>
                            <div><span class="adm-label">Route</span><div class="adm-row-title">${AdminApp.esc(t.origin_upazila)} &rarr; ${AdminApp.esc(t.destination_slug)}</div></div>
                            <div><span class="adm-label">Total</span><div class="adm-row-title tug-mono">${AdminApp.fmtTaka(t.grand_total)}</div></div>
                        </div>
                        <span class="adm-label">Selected Builder Components</span>
                        <pre style="margin-top:6px;padding:12px;border-radius:10px;background:var(--tug-subtle);border:1px solid var(--tug-border);overflow:auto;font-size:0.75rem;">${AdminApp.esc(JSON.stringify(comps || {}, null, 2))}</pre>
                    `
                });
            }));
        },

        renderSplits(body) {
            body.innerHTML = `
                <div class="tug-card">
                    ${state.splits.length === 0 ? AdminApp.emptyState('group_work', 'No split-bill group pools active right now.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead><tr><th>Group Ref</th><th>Organizer</th><th>Quorum Paid</th><th>Per Person</th><th>Total Pool</th></tr></thead>
                                <tbody>
                                    ${state.splits.map(g => `
                                        <tr>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.esc(g.booking_ref)}</td>
                                            <td>${AdminApp.esc(g.owner_name || g.owner_email || 'Organizer')}</td>
                                            <td><span class="tug-badge tug-badge-info">${g.paid_members || 0} / ${g.total_members || g.travelers_count} Paid</span></td>
                                            <td class="tug-mono">${AdminApp.fmtTaka(g.share_per_person)}</td>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(g.total_amount)}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>
            `;
        },

        renderQuotations(body) {
            body.innerHTML = `
                <div class="tug-card">
                    ${state.quotations.length === 0 ? AdminApp.emptyState('business', 'No corporate B2B quotes submitted yet.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead><tr><th>Quote Ref</th><th>Company &amp; Contact</th><th>Delegates &amp; Dest</th><th>Grand Total (w/ VAT+AIT)</th><th>Status</th><th style="text-align:right;">Actions</th></tr></thead>
                                <tbody>
                                    ${state.quotations.map(q => `
                                        <tr>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.esc(q.quotation_ref)}</td>
                                            <td><div class="adm-row-title">${AdminApp.esc(q.company_name)}</div><div class="adm-row-sub">${AdminApp.esc(q.contact_person)} • ${AdminApp.esc(q.phone)}</div></td>
                                            <td>${q.delegates_count} pax &bull; ${AdminApp.esc(q.destination)} (${q.duration_days}d)</td>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(q.grand_total_bdt)}</td>
                                            <td>${AdminApp.badge(q.status)}</td>
                                            <td>
                                                <div class="adm-actions-cell">
                                                    <button type="button" class="adm-icon-btn" title="Approve Quote" data-qt-st="${q.id}:approved"><i class="material-icons">check_circle</i></button>
                                                    <button type="button" class="adm-icon-btn" title="Mark Invoiced" data-qt-st="${q.id}:invoiced"><i class="material-icons">receipt</i></button>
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
            body.querySelectorAll('[data-qt-st]').forEach(btn => btn.addEventListener('click', async () => {
                const [id, status] = btn.dataset.qtSt.split(':');
                await API.updateAdminQuotation(id, { status });
                PortalShell.toast(`Quotation marked ${status}.`, 'success');
                await this.loadData();
            }));
        },

        renderVisas(body) {
            body.innerHTML = `
                <div class="tug-card">
                    ${state.visas.length === 0 ? AdminApp.emptyState('badge', 'No visa applications filed yet.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead><tr><th>App No</th><th>Applicant</th><th>Country &amp; Type</th><th>Fee (BDT)</th><th>Status</th><th style="text-align:right;">Update</th></tr></thead>
                                <tbody>
                                    ${state.visas.map(v => `
                                        <tr>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.esc(v.application_no)}</td>
                                            <td><div class="adm-row-title">${AdminApp.esc(v.traveler_name)}</div><div class="adm-row-sub">${AdminApp.esc(v.passport_number || '')}</div></td>
                                            <td>${AdminApp.esc(v.country)} (${AdminApp.esc(v.visa_type)})</td>
                                            <td class="tug-mono">${AdminApp.fmtTaka(v.total_price)}</td>
                                            <td>${AdminApp.badge(v.status)}</td>
                                            <td style="text-align:right;">
                                                <select class="tug-select adm-select-sm" style="width:auto;" data-visa-sel="${v.id}">
                                                    ${['pending', 'submitted', 'processing', 'approved', 'rejected'].map(st => `<option value="${st}" ${v.status === st ? 'selected' : ''}>${st.toUpperCase()}</option>`).join('')}
                                                </select>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>
            `;
            body.querySelectorAll('[data-visa-sel]').forEach(sel => sel.addEventListener('change', async () => {
                await API.updateAdminVisa(sel.dataset.visaSel, { status: sel.value });
                PortalShell.toast(`Visa status changed to ${sel.value}.`, 'success');
                await this.loadData();
            }));
        },

        renderLeadsReviews(body) {
            body.innerHTML = `
                <div class="adm-split-2">
                    <div class="tug-card" style="margin-bottom:0;">
                        <div class="tug-card-head"><h2 class="tug-card-title">Website Customer Leads (${state.leads.length})</h2></div>
                        ${state.leads.length === 0 ? AdminApp.emptyState('mark_email_read', 'No leads submitted.') : `
                            <div class="tug-table-wrap">
                                <table class="tug-table adm-table">
                                    <thead><tr><th>Lead</th><th>Interest</th><th>Status</th></tr></thead>
                                    <tbody>
                                        ${state.leads.map(l => `
                                            <tr>
                                                <td><div class="adm-row-title">${AdminApp.esc(l.name)}</div><div class="adm-row-sub">${AdminApp.esc(l.phone)} • ${AdminApp.esc(l.email || '')}</div></td>
                                                <td>${AdminApp.esc(l.destination_interest || 'General')} (${l.travelers_count || 1} pax)</td>
                                                <td>
                                                    <select class="tug-select adm-select-sm" style="width:auto;" data-lead-sel="${l.id}">
                                                        ${['new', 'contacted', 'qualified', 'booked', 'closed'].map(st => `<option value="${st}" ${l.status === st ? 'selected' : ''}>${st.toUpperCase()}</option>`).join('')}
                                                    </select>
                                                </td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                        `}
                    </div>

                    <div class="tug-card" style="margin-bottom:0;">
                        <div class="tug-card-head"><h2 class="tug-card-title">Traveler Reviews (${state.reviews.length})</h2></div>
                        ${state.reviews.length === 0 ? AdminApp.emptyState('reviews', 'No reviews submitted.') : `
                            <div class="tug-table-wrap">
                                <table class="tug-table adm-table">
                                    <thead><tr><th>Traveler</th><th>Rating &amp; Comment</th><th>Action</th></tr></thead>
                                    <tbody>
                                        ${state.reviews.map(r => `
                                            <tr>
                                                <td><div class="adm-row-title">${AdminApp.esc(r.customer_name || 'Traveler')}</div><div class="adm-row-sub">${AdminApp.esc(r.destination_name || '')}</div></td>
                                                <td><strong>${r.rating} ★</strong> ${AdminApp.esc(r.comment)}</td>
                                                <td><button type="button" class="adm-icon-btn danger" data-del-rev="${r.id}"><i class="material-icons">delete</i></button></td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                        `}
                    </div>
                </div>
            `;
            body.querySelectorAll('[data-lead-sel]').forEach(sel => sel.addEventListener('change', async () => {
                await API.updateAdminLead(sel.dataset.leadSel, { status: sel.value });
                PortalShell.toast('Lead status updated.', 'success');
                await this.loadData();
            }));
            body.querySelectorAll('[data-del-rev]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Remove review?')) return;
                await API.deleteAdminReview(btn.dataset.delRev);
                PortalShell.toast('Review removed.', 'success');
                await this.loadData();
            }));
        },

        renderAlerts(body) {
            body.innerHTML = `
                <div class="tug-card">
                    <div class="tug-card-head">
                        <div>
                            <h2 class="tug-card-title">Travel Alerts</h2>
                        </div>
                        <button type="button" class="tug-btn tug-btn-danger tug-btn-sm" id="ops-al-new">+ Broadcast</button>
                    </div>
                    ${state.alerts.map(a => `
                        <div class="adm-alert-item ${AdminApp.esc(a.severity)}">
                            <div>
                                <div class="adm-row-title">${AdminApp.esc(a.title_en)} <span class="tug-badge">${AdminApp.esc(a.severity.toUpperCase())}</span></div>
                                <div class="adm-row-sub">${AdminApp.esc(a.message_en)} ${a.destination_name ? '• Scope: ' + AdminApp.esc(a.destination_name) : ''}</div>
                            </div>
                            <label class="adm-switch">
                                <input type="checkbox" ${a.is_active ? 'checked' : ''} data-toggle-al="${a.id}">
                                <span class="adm-switch-track"></span>
                            </label>
                        </div>
                    `).join('') || AdminApp.emptyState('notifications_off', 'No travel alerts recorded.')}
                </div>
            `;
            document.getElementById('ops-al-new').addEventListener('click', () => this.openAlertDrawer());
            body.querySelectorAll('[data-toggle-al]').forEach(chk => chk.addEventListener('change', async () => {
                await API.toggleAdminAlert(chk.dataset.toggleAl);
                PortalShell.toast('Alert status updated.', 'success');
                await this.loadData();
            }));
        },

        openAlertDrawer() {
            AdminApp.openDrawer({
                title: 'Broadcast Meteorological / Ops Alert',
                width: 480,
                bodyHtml: `
                    <div class="adm-form-2">
                        <div class="adm-field adm-span-2"><label class="adm-label">Headline</label><input type="text" id="al-title" class="tug-input"></div>
                        <div class="adm-field"><label class="adm-label">Severity</label><select id="al-sev" class="tug-select"><option value="warning">Warning</option><option value="critical">Critical</option><option value="info">Info</option></select></div>
                        <div class="adm-field"><label class="adm-label">Auto-Refund</label><select id="al-refund" class="tug-select"><option value="0">No</option><option value="1">Yes (Dest #1)</option></select></div>
                        <div class="adm-field adm-span-2"><label class="adm-label">Message</label><textarea id="al-msg" class="tug-textarea"></textarea></div>
                    </div>
                `,
                footHtml: `<button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button><button type="button" class="tug-btn tug-btn-danger tug-btn-sm" id="al-send-btn">Publish Live Alert</button>`
            });
            document.getElementById('al-send-btn').addEventListener('click', async () => {
                const title_en = document.getElementById('al-title').value.trim();
                const message_en = document.getElementById('al-msg').value.trim();
                if (!title_en || !message_en) return PortalShell.toast('Headline and message required.', 'warn');
                try {
                    await API.broadcastAlert({
                        title_en,
                        message_en,
                        severity: document.getElementById('al-sev').value,
                        destination_id: document.getElementById('al-refund').value === '1' ? 1 : null,
                        trigger_auto_refund: document.getElementById('al-refund').value === '1'
                    });
                    PortalShell.toast('Alert persisted and broadcasted across portals.', 'success');
                    AdminApp.closeDrawer();
                    state.activeTab = 'alerts';
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        }
    };

    AdminApp.registerModule('bookings', BookingsOpsView);
})();
