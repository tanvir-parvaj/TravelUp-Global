/**
 * TravelUp Global — Page 4: Tour Packages, Add-ons & Promo Coupons Studio
 */
(function () {
    'use strict';

    const state = {
        activeTab: 'packages',
        search: '',
        filter: 'all',
        packages: [],
        addons: [],
        coupons: [],
        destinations: []
    };

    const PackagesView = {
        async render(container, opts = {}) {
            if (opts.tab) state.activeTab = opts.tab;

            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title">
                            <span>Packages &amp; Coupons</span>
                            <span class="tug-badge tug-badge-primary">Live</span>
                        </h1>
                    </div>
                    <div class="adm-head-actions">
                        <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="pkg-add-btn">
                            <i class="material-icons" style="font-size:16px;">add</i> Create
                        </button>
                    </div>
                </div>

                <div class="adm-tabs">
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'packages' ? 'active' : ''}" data-pkg-tab="packages"><i class="material-icons">card_travel</i>Packages <span class="adm-tab-count" id="pkg-c-pkg">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'addons' ? 'active' : ''}" data-pkg-tab="addons"><i class="material-icons">extension</i>Package Add-ons <span class="adm-tab-count" id="pkg-c-add">0</span></button>
                    <button type="button" class="adm-tab-btn ${state.activeTab === 'coupons' ? 'active' : ''}" data-pkg-tab="coupons"><i class="material-icons">local_offer</i>Promo Coupons <span class="adm-tab-count" id="pkg-c-cpn">0</span></button>
                </div>

                <div id="pkg-body"></div>
            `;

            container.querySelectorAll('[data-pkg-tab]').forEach(btn => btn.addEventListener('click', () => {
                state.activeTab = btn.dataset.pkgTab;
                this.render(container);
            }));

            document.getElementById('pkg-add-btn').addEventListener('click', () => {
                if (state.activeTab === 'addons') this.openAddonDrawer();
                else if (state.activeTab === 'coupons') this.openCouponDrawer();
                else this.openPackageDrawer();
            });

            await this.loadData();
            if (opts.openNew) this.openPackageDrawer();
        },

        async loadData() {
            try {
                const [pkgRes, addRes, cpnRes, destRes, fleetRes] = await Promise.all([
                    API.getAdminPackages(),
                    API.listResource('addons'),
                    API.listResource('coupons'),
                    API.listResource('destinations'),
                    API.getFleet({ include_inactive: '1' }).catch(() => ({ fleet: [] }))
                ]);
                state.packages = pkgRes.packages || [];
                state.addons = addRes.rows || [];
                state.coupons = cpnRes.rows || [];
                state.destinations = destRes.rows || [];
                state.fleet = fleetRes.vehicles || [];

                document.getElementById('pkg-c-pkg').textContent = state.packages.length;
                document.getElementById('pkg-c-add').textContent = state.addons.length;
                document.getElementById('pkg-c-cpn').textContent = state.coupons.length;

                this.paintTab();
            } catch (err) { PortalShell.toast(err.message, 'error'); }
        },

        paintTab() {
            const body = document.getElementById('pkg-body');
            const cta = document.getElementById('pkg-add-btn');
            if (!body) return;

            if (cta) {
                cta.innerHTML = `<i class="material-icons" style="font-size:16px;">add</i> ${state.activeTab === 'addons' ? 'New Add-on' : state.activeTab === 'coupons' ? 'New Coupon' : 'Create Package'}`;
            }

            if (state.activeTab === 'addons') {
                body.innerHTML = `
                    <div class="tug-card">
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead><tr><th>Add-on Service</th><th>Description</th><th>Price (BDT)</th><th>Status</th><th style="text-align:right;">Actions</th></tr></thead>
                                <tbody>
                                    ${state.addons.map(a => `
                                        <tr>
                                            <td><div class="adm-row-title">${AdminApp.esc(a.addon_title_en)}</div><div class="adm-row-sub">${AdminApp.esc(a.addon_title_bn || '')}</div></td>
                                            <td>${AdminApp.esc(a.description || '—')}</td>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(a.price)}</td>
                                            <td>${AdminApp.badge(a.is_active ? 'active' : 'inactive')}</td>
                                            <td>
                                                <div class="adm-actions-cell">
                                                    <button type="button" class="adm-icon-btn" data-edit-add="${a.id}"><i class="material-icons">edit</i></button>
                                                    <button type="button" class="adm-icon-btn danger" data-del-add="${a.id}"><i class="material-icons">delete</i></button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `;
                body.querySelectorAll('[data-edit-add]').forEach(btn => btn.addEventListener('click', () => {
                    const row = state.addons.find(x => String(x.id) === btn.dataset.editAdd);
                    if (row) this.openAddonDrawer(row);
                }));
                body.querySelectorAll('[data-del-add]').forEach(btn => btn.addEventListener('click', async () => {
                    if (!confirm('Delete add-on?')) return;
                    await API.deleteResource('addons', btn.dataset.delAdd);
                    PortalShell.toast('Add-on deleted.', 'success');
                    await this.loadData();
                }));
                return;
            }

            if (state.activeTab === 'coupons') {
                body.innerHTML = `
                    <div class="tug-card">
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead><tr><th>Code</th><th>Campaign</th><th>Discount</th><th>Min Spend &amp; Usage</th><th>Expiry</th><th>Status</th><th style="text-align:right;">Actions</th></tr></thead>
                                <tbody>
                                    ${state.coupons.map(c => `
                                        <tr>
                                            <td class="tug-mono" style="font-weight:800;color:var(--tug-primary);">${AdminApp.esc(c.code)}</td>
                                            <td><div class="adm-row-title">${AdminApp.esc(c.title)}</div><div class="adm-row-sub">${AdminApp.esc(c.travel_type || 'all')}</div></td>
                                            <td class="tug-mono" style="font-weight:700;">${c.discount_type === 'percentage' ? c.discount_value + '%' : AdminApp.fmtTaka(c.discount_value)}</td>
                                            <td class="tug-mono">${AdminApp.fmtTaka(c.min_booking_amount)} &bull; ${c.used_count || 0}/${c.usage_limit || '∞'}</td>
                                            <td>${AdminApp.fmtDate(c.valid_until)}</td>
                                            <td>${AdminApp.badge(c.status)}</td>
                                            <td>
                                                <div class="adm-actions-cell">
                                                    <button type="button" class="adm-icon-btn" data-edit-cpn="${c.id}"><i class="material-icons">edit</i></button>
                                                    <button type="button" class="adm-icon-btn danger" data-del-cpn="${c.id}"><i class="material-icons">delete</i></button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `;
                body.querySelectorAll('[data-edit-cpn]').forEach(btn => btn.addEventListener('click', () => {
                    const row = state.coupons.find(x => String(x.id) === btn.dataset.editCpn);
                    if (row) this.openCouponDrawer(row);
                }));
                body.querySelectorAll('[data-del-cpn]').forEach(btn => btn.addEventListener('click', async () => {
                    if (!confirm('Delete coupon?')) return;
                    await API.deleteResource('coupons', btn.dataset.delCpn);
                    PortalShell.toast('Coupon deleted.', 'success');
                    await this.loadData();
                }));
                return;
            }

            const q = state.search.trim().toLowerCase();
            const pkgRows = state.packages.filter(p => {
                if (state.filter === 'active' && !p.is_active) return false;
                if (state.filter === 'discount' && !p.discount_percent) return false;
                if (!q) return true;
                return `${p.title_en || ''} ${p.destination_name || ''} ${p.included_services || ''}`.toLowerCase().includes(q);
            });

            body.innerHTML = `
                <div class="adm-search-shell">
                    <div class="adm-search-input-wrap">
                        <i class="material-icons">search</i>
                        <input type="text" id="pkg-search-inp" value="${AdminApp.esc(state.search)}" aria-label="Search">
                    </div>
                    <div class="adm-filter-pills">
                        <button type="button" class="adm-filter-pill ${state.filter === 'all' ? 'active' : ''}" data-pkg-filter="all">All</button>
                        <button type="button" class="adm-filter-pill ${state.filter === 'active' ? 'active' : ''}" data-pkg-filter="active">Live</button>
                        <button type="button" class="adm-filter-pill ${state.filter === 'discount' ? 'active' : ''}" data-pkg-filter="discount">Discounted</button>
                    </div>
                    <div class="adm-toolbar-right">
                        <span class="tug-badge tug-badge-primary">${pkgRows.length} Packages</span>
                        ${AdminApp.bulkBarHtml('packages')}
                    </div>
                </div>
                <div class="tug-card">
                    <div class="tug-table-wrap">
                        <table class="tug-table adm-table">
                            <thead><tr><th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="packages" aria-label="Select all"></th><th>Package</th><th>Destination</th><th>Duration</th><th>Pricing (BDT / USD)</th><th>Live</th><th style="text-align:right;">Actions</th></tr></thead>
                            <tbody>
                                ${pkgRows.map(p => `
                                    <tr>
                                        <td><input type="checkbox" class="adm-bulk-row" data-bulk-res="packages" value="${p.id}" aria-label="Select"></td>
                                        <td>
                                            <div style="display:flex;align-items:center;gap:10px;">
                                                <img src="${AdminApp.esc(p.image_url || p.destination_image)}" class="adm-thumb" onerror="this.src='images/logo.png'">
                                                <div>
                                                    <div class="adm-row-title">${AdminApp.esc(p.title_en)} ${p.discount_percent ? `<span class="tug-badge tug-badge-warn">-${p.discount_percent}%</span>` : ''}</div>
                                                    <div class="adm-row-sub">${AdminApp.esc(p.included_services || '')}${Array.isArray(p.vehicle_ids) && p.vehicle_ids.length ? ` • ${p.vehicle_ids.length} Fleet` : ''}</div>
                                                </div>
                                            </div>
                                        </td>
                                        <td>${AdminApp.esc(p.destination_name || 'Bangladesh')}</td>
                                        <td class="tug-mono">${p.duration_days || 3} Days</td>
                                        <td><div class="adm-row-title tug-mono">${AdminApp.fmtTaka(p.price_bdt)}</div><div class="adm-row-sub tug-mono">$${p.price_usd || 0}</div></td>
                                        <td>
                                            <label class="adm-switch">
                                                <input type="checkbox" ${p.is_active ? 'checked' : ''} data-toggle-pkg="${p.id}">
                                                <span class="adm-switch-track"></span>
                                            </label>
                                        </td>
                                        <td>
                                            <div class="adm-actions-cell">
                                                <a class="adm-icon-btn" href="preview.html?type=package&id=${p.id}" target="_blank" title="Preview"><i class="material-icons">visibility</i></a>
                                                <button type="button" class="adm-icon-btn" data-edit-pkg="${p.id}"><i class="material-icons">edit</i></button>
                                                <button type="button" class="adm-icon-btn danger" data-del-pkg="${p.id}"><i class="material-icons">delete</i></button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            document.getElementById('pkg-search-inp').addEventListener('input', e => {
                state.search = e.target.value;
                this.paintTab();
                const el = document.getElementById('pkg-search-inp');
                if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
            });
            body.querySelectorAll('[data-pkg-filter]').forEach(btn => btn.addEventListener('click', () => {
                state.filter = btn.dataset.pkgFilter;
                this.paintTab();
            }));
            AdminApp.attachBulkTable({ container: body, resource: 'packages', onDone: () => this.loadData() });
            body.querySelectorAll('[data-toggle-pkg]').forEach(chk => chk.addEventListener('change', async () => {
                await API.toggleAdminPackage(chk.dataset.togglePkg);
                PortalShell.toast('Package status updated.', 'success');
            }));
            body.querySelectorAll('[data-edit-pkg]').forEach(btn => btn.addEventListener('click', () => {
                const row = state.packages.find(x => String(x.id) === btn.dataset.editPkg);
                if (row) this.openPackageDrawer(row);
            }));
            body.querySelectorAll('[data-del-pkg]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete package?')) return;
                await API.deleteAdminPackage(btn.dataset.delPkg);
                PortalShell.toast('Package removed.', 'success');
                await this.loadData();
            }));
        },

        openPackageDrawer(row = null) {
            const isEdit = Boolean(row && row.id);
            let days = [];
            try { if (row && row.itinerary_json) days = JSON.parse(row.itinerary_json); } catch {}
            if (!Array.isArray(days) || days.length === 0) {
                days = [{ day: 1, title: 'Arrival & Beach Orientation', detail: 'Morning welcome check-in and sunset tour.' }];
            }
            const selectedVeh = new Set((Array.isArray(row?.vehicle_ids) ? row.vehicle_ids : []).map(Number));
            const fleetList = state.fleet || [];

            const renderForm = () => `
                <div class="adm-form-2">
                    <div class="adm-field adm-span-2"><label class="adm-label">Title</label><input type="text" id="pk-title" class="tug-input" value="${AdminApp.esc((row && row.title_en) || '')}"></div>
                    <div class="adm-field"><label class="adm-label">Destination</label><select id="pk-dest" class="tug-select">${state.destinations.map(d => `<option value="${d.id}" ${(row && Number(row.destination_id) === Number(d.id)) ? 'selected' : ''}>${AdminApp.esc(d.name_en)}</option>`).join('')}</select></div>
                    <div class="adm-field"><label class="adm-label">Days</label><input type="number" id="pk-days" class="tug-input" value="${(row && row.duration_days) || 3}"></div>
                    <div class="adm-field"><label class="adm-label">BDT</label><input type="number" id="pk-bdt" class="tug-input" value="${(row && row.price_bdt) || 12500}"></div>
                    <div class="adm-field"><label class="adm-label">USD</label><input type="number" id="pk-usd" class="tug-input" value="${(row && row.price_usd) || 115}"></div>
                    <div class="adm-field"><label class="adm-label">Discount %</label><input type="number" id="pk-disc" class="tug-input" value="${(row && row.discount_percent) || 0}"></div>
                    <div class="adm-field"><label class="adm-label">Category</label><input type="text" id="pk-cat" class="tug-input" value="${AdminApp.esc((row && row.category) || 'Beach & Adventure')}"></div>
                    <div class="adm-field adm-span-2"><label class="adm-label">Inclusions</label><input type="text" id="pk-svc" class="tug-input" value="${AdminApp.esc((row && row.included_services) || 'AC Coach, 4-Star Resort, Breakfast, Guide')}"></div>
                    <div class="adm-field adm-span-2">
                        <label class="adm-label">Travel Fleet</label>
                        <div style="max-height:150px;overflow-y:auto;border:1px solid var(--tug-border);border-radius:10px;padding:8px;display:grid;gap:6px;background:var(--tug-subtle);">
                            ${fleetList.map(v => `
                                <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:8px;background:var(--tug-surface);border:1px solid var(--tug-border);cursor:pointer;font-size:12px;">
                                    <span style="display:flex;align-items:center;gap:8px;min-width:0;">
                                        <input type="checkbox" class="pk-veh-chk" value="${v.id}" ${selectedVeh.has(Number(v.id)) ? 'checked' : ''}>
                                        <strong>${AdminApp.esc(v.name)}</strong>
                                        <span style="opacity:.7;">(${AdminApp.esc(String(v.modeType || '').toUpperCase())} • ${AdminApp.esc(v.from)} &rarr; ${AdminApp.esc(v.to)})</span>
                                    </span>
                                    <span class="tug-mono" style="font-weight:700;white-space:nowrap;">${AdminApp.fmtTaka(v.fare)}</span>
                                </label>
                            `).join('') || '<span style="font-size:12px;opacity:.7;">No fleet found.</span>'}
                        </div>
                    </div>
                    <div class="adm-field adm-span-2"><label class="adm-label">Image</label>${AdminApp.uploadFieldHtml('pk-img', (row && row.image_url) || '')}</div>
                </div>
                <div class="adm-toolbar" style="margin-top:14px;">
                    <span class="adm-label">Itinerary (${days.length} Days)</span>
                    <button type="button" class="tug-btn tug-btn-sm" id="pk-add-day"><i class="material-icons" style="font-size:15px;">add</i> Day</button>
                </div>
                <div id="pk-days-list" style="display:flex;flex-direction:column;gap:8px;">
                    ${days.map((d, i) => `
                        <div style="padding:8px;border:1px solid var(--tug-border);border-radius:9px;background:var(--tug-subtle);">
                            <div style="display:flex;gap:6px;margin-bottom:6px;">
                                <input type="text" class="tug-input" value="${AdminApp.esc(d.title || '')}" data-day="${i}:title">
                                <button type="button" class="adm-icon-btn danger" data-del-day="${i}"><i class="material-icons">close</i></button>
                            </div>
                            <input type="text" class="tug-input" value="${AdminApp.esc(d.detail || '')}" data-day="${i}:detail">
                        </div>
                    `).join('')}
                </div>
            `;

            AdminApp.openDrawer({
                title: isEdit ? `Edit Package: ${row.title_en}` : 'Create Tour Package',
                width: 560,
                bodyHtml: renderForm(),
                footHtml: `<button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="pk-save-btn">Publish Package</button>`
            });

            const bindDays = () => {
                AdminApp.bindUploadFields(document.getElementById('adm-drawer-body'));
                document.querySelectorAll('.pk-veh-chk').forEach(chk => chk.addEventListener('change', () => {
                    const id = Number(chk.value);
                    if (chk.checked) selectedVeh.add(id);
                    else selectedVeh.delete(id);
                }));
                document.getElementById('pk-add-day').addEventListener('click', () => {
                    days.push({ day: days.length + 1, title: '', detail: '' });
                    document.getElementById('adm-drawer-body').innerHTML = renderForm();
                    bindDays();
                });
                document.querySelectorAll('[data-day]').forEach(inp => inp.addEventListener('input', () => {
                    const [idx, k] = inp.dataset.day.split(':');
                    days[Number(idx)][k] = inp.value;
                }));
                document.querySelectorAll('[data-del-day]').forEach(btn => btn.addEventListener('click', () => {
                    days.splice(Number(btn.dataset.delDay), 1);
                    document.getElementById('adm-drawer-body').innerHTML = renderForm();
                    bindDays();
                }));
            };
            bindDays();

            document.getElementById('pk-save-btn').addEventListener('click', async () => {
                const payload = {
                    title_en: document.getElementById('pk-title').value.trim(),
                    destination_id: parseInt(document.getElementById('pk-dest').value, 10) || 1,
                    duration_days: parseInt(document.getElementById('pk-days').value, 10) || 3,
                    price_bdt: parseFloat(document.getElementById('pk-bdt').value) || 0,
                    price_usd: parseFloat(document.getElementById('pk-usd').value) || 0,
                    discount_percent: parseInt(document.getElementById('pk-disc').value, 10) || 0,
                    category: document.getElementById('pk-cat').value.trim(),
                    included_services: document.getElementById('pk-svc').value.trim(),
                    image_url: document.getElementById('pk-img').value.trim(),
                    vehicle_ids: Array.from(selectedVeh),
                    itinerary_json: days
                };
                if (!payload.title_en) return PortalShell.toast('Package title required.', 'warn');
                try {
                    if (isEdit) await API.updateAdminPackage(row.id, payload);
                    else await API.createAdminPackage(payload);
                    PortalShell.toast('Package saved.', 'success');
                    AdminApp.closeDrawer();
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        },

        openAddonDrawer(row = null) {
            const isEdit = Boolean(row && row.id);
            AdminApp.openDrawer({
                title: isEdit ? 'Edit Package Add-on' : 'New Package Add-on',
                width: 460,
                bodyHtml: `
                    <div class="adm-form-2">
                        <div class="adm-field adm-span-2"><label class="adm-label">Title</label><input type="text" id="ad-title" class="tug-input" value="${AdminApp.esc((row && row.addon_title_en) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">Price</label><input type="number" id="ad-price" class="tug-input" value="${(row && row.price) || 1500}"></div>
                        <div class="adm-field"><label class="adm-label">Package</label><select id="ad-pkg" class="tug-select"><option value="">All</option>${state.packages.map(p => `<option value="${p.id}" ${(row && Number(row.package_id) === Number(p.id)) ? 'selected' : ''}>${AdminApp.esc(p.title_en)}</option>`).join('')}</select></div>
                        <div class="adm-field adm-span-2"><label class="adm-label">Notes</label><textarea id="ad-desc" class="tug-textarea">${AdminApp.esc((row && row.description) || '')}</textarea></div>
                    </div>
                `,
                footHtml: `<button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="ad-save-btn">Save Add-on</button>`
            });
            document.getElementById('ad-save-btn').addEventListener('click', async () => {
                const payload = {
                    addon_title_en: document.getElementById('ad-title').value.trim(),
                    price: parseFloat(document.getElementById('ad-price').value) || 0,
                    package_id: document.getElementById('ad-pkg').value || null,
                    description: document.getElementById('ad-desc').value.trim(),
                    is_active: 1
                };
                if (!payload.addon_title_en) return PortalShell.toast('Add-on title required.', 'warn');
                try {
                    if (isEdit) await API.updateResource('addons', row.id, payload);
                    else await API.createResource('addons', payload);
                    PortalShell.toast('Add-on saved.', 'success');
                    AdminApp.closeDrawer();
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        },

        openCouponDrawer(row = null) {
            const isEdit = Boolean(row && row.id);
            AdminApp.openDrawer({
                title: isEdit ? `Edit Coupon: ${row.code}` : 'New Promo Coupon',
                width: 480,
                bodyHtml: `
                    <div class="adm-form-2">
                        <div class="adm-field"><label class="adm-label">Code</label><input type="text" id="cp-code" class="tug-input tug-mono" value="${AdminApp.esc((row && row.code) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">Title</label><input type="text" id="cp-title" class="tug-input" value="${AdminApp.esc((row && row.title) || '')}"></div>
                        <div class="adm-field"><label class="adm-label">Type</label><select id="cp-type" class="tug-select"><option value="percentage" ${(row && row.discount_type) === 'percentage' ? 'selected' : ''}>%</option><option value="fixed" ${(row && row.discount_type) === 'fixed' ? 'selected' : ''}>BDT</option></select></div>
                        <div class="adm-field"><label class="adm-label">Value</label><input type="number" id="cp-val" class="tug-input" value="${(row && row.discount_value) || 10}"></div>
                        <div class="adm-field"><label class="adm-label">Min Order</label><input type="number" id="cp-min" class="tug-input" value="${(row && row.min_booking_amount) || 2000}"></div>
                        <div class="adm-field"><label class="adm-label">Limit</label><input type="number" id="cp-lim" class="tug-input" value="${(row && row.usage_limit) || 200}"></div>
                        <div class="adm-field"><label class="adm-label">Expiry</label><input type="date" id="cp-exp" class="tug-input" value="${row && row.valid_until ? String(row.valid_until).slice(0, 10) : '2026-12-31'}"></div>
                        <div class="adm-field"><label class="adm-label">Status</label><select id="cp-status" class="tug-select"><option value="active" ${(row && row.status) !== 'inactive' ? 'selected' : ''}>Active</option><option value="inactive" ${(row && row.status) === 'inactive' ? 'selected' : ''}>Inactive</option></select></div>
                    </div>
                `,
                footHtml: `<button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Cancel</button><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="cp-save-btn">Save Coupon</button>`
            });
            document.getElementById('cp-save-btn').addEventListener('click', async () => {
                const payload = {
                    code: document.getElementById('cp-code').value.trim().toUpperCase(),
                    title: document.getElementById('cp-title').value.trim() || 'Promo Discount',
                    discount_type: document.getElementById('cp-type').value,
                    discount_value: parseFloat(document.getElementById('cp-val').value) || 0,
                    min_booking_amount: parseFloat(document.getElementById('cp-min').value) || 0,
                    usage_limit: parseInt(document.getElementById('cp-lim').value, 10) || 100,
                    valid_until: document.getElementById('cp-exp').value || null,
                    status: document.getElementById('cp-status').value
                };
                if (!payload.code) return PortalShell.toast('Coupon code required.', 'warn');
                try {
                    if (isEdit) await API.updateResource('coupons', row.id, payload);
                    else await API.createResource('coupons', payload);
                    PortalShell.toast('Coupon saved.', 'success');
                    AdminApp.closeDrawer();
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        }
    };

    AdminApp.registerModule('packages', PackagesView);
})();
