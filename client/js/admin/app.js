/**
 * TravelUp Global — Modular Super Admin Application Shell & Controller
 * Handles Auth Guard, RBAC Nav Routing, Slide-Over Inspector Drawer, and Shared UI Helpers
 */
(function () {
    'use strict';

    window.escapeHtml = window.escapeHtml || function (str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };

    const ROLE_NAV_ACCESS = {
        super_admin: ['dashboard', 'travel-planner', 'tour-planner', 'packages', 'bookings', 'finance', 'staff'],
        ops_manager: ['dashboard', 'travel-planner', 'tour-planner', 'packages', 'bookings'],
        catalog_editor: ['dashboard', 'travel-planner', 'tour-planner', 'packages'],
        finance_officer: ['dashboard', 'bookings', 'finance'],
        support_agent: ['dashboard', 'bookings']
    };

    const SUBPAGE_MAP = {
        'travel-bus': { module: 'travel-planner', subPage: 'bus', title: 'Intercity Bus', hash: 'travel-planner/bus' },
        'travel-train': { module: 'travel-planner', subPage: 'train', title: 'Railway / Train', hash: 'travel-planner/train' },
        'travel-flight': { module: 'travel-planner', subPage: 'flight', title: 'Air / Flight', hash: 'travel-planner/flight' },
        'travel-launch': { module: 'travel-planner', subPage: 'launch', title: 'Launch / Ship', hash: 'travel-planner/launch' },
        'travel-first-mile': { module: 'travel-planner', subPage: 'first-mile', title: 'First-Mile', hash: 'travel-planner/first-mile' },
        'travel-shuttle': { module: 'travel-planner', subPage: 'shuttle', title: 'Shuttle', hash: 'travel-planner/shuttle' },
        'travel-last-mile': { module: 'travel-planner', subPage: 'last-mile', title: 'Last-Mile', hash: 'travel-planner/last-mile' },
        'travel-cargo': { module: 'travel-planner', subPage: 'cargo', title: 'Cargo', hash: 'travel-planner/cargo' },
        'travel-operators': { module: 'travel-planner', subPage: 'operators', title: 'Operators & Sync', hash: 'travel-planner/operators' },
        'tour-destinations': { module: 'tour-planner', subPage: 'destinations', title: 'Destinations', hash: 'tour-planner/destinations' },
        'tour-transit': { module: 'tour-planner', subPage: 'transit', title: 'Travel & Transit', hash: 'tour-planner/transit' },
        'tour-accommodation': { module: 'tour-planner', subPage: 'accommodation', title: 'Stays & Fresh-up', hash: 'tour-planner/accommodation' },
        'tour-dining': { module: 'tour-planner', subPage: 'dining', title: 'Food & Dining', hash: 'tour-planner/dining' },
        'tour-activities': { module: 'tour-planner', subPage: 'activities', title: 'Activities', hash: 'tour-planner/activities' },
        'tour-attractions': { module: 'tour-planner', subPage: 'attractions', title: 'Attractions', hash: 'tour-planner/attractions' },
        'tour-guide_support': { module: 'tour-planner', subPage: 'guide_support', title: 'Guides & Add-ons', hash: 'tour-planner/guide_support' }
    };

    const VIEW_TITLES = {
        dashboard: 'Dashboard',
        'travel-planner': 'Travel Planner',
        'tour-planner': 'Tour Planner',
        packages: 'Packages & Coupons',
        bookings: 'Bookings & Ops',
        finance: 'Finance',
        staff: 'Security'
    };

    const AdminApp = {
        user: null,
        role: 'super_admin',
        activeView: 'dashboard',
        modules: {},
        drawerSubmitHandler: null,

        esc(str) {
            return window.escapeHtml(str);
        },

        fmtBDT(val) {
            const num = Math.round(parseFloat(val) || 0);
            return `BDT ${num.toLocaleString('en-US')}`;
        },

        fmtTaka(val) {
            const num = Math.round(parseFloat(val) || 0);
            return `৳ ${num.toLocaleString('en-US')}`;
        },

        fmtDate(dt) {
            if (!dt) return '—';
            const d = new Date(dt);
            if (isNaN(d.getTime())) return String(dt);
            return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        },

        fmtDateTime(dt) {
            if (!dt) return '—';
            const d = new Date(dt);
            if (isNaN(d.getTime())) return String(dt);
            return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
        },

        badge(status, labelOverride) {
            const st = String(status || 'unknown').toLowerCase();
            const map = {
                active: 'tug-badge-success',
                confirmed: 'tug-badge-success',
                paid: 'tug-badge-success',
                approved: 'tug-badge-success',
                invoiced: 'tug-badge-success',
                available: 'tug-badge-success',
                qualified: 'tug-badge-info',
                processing: 'tug-badge-info',
                submitted: 'tug-badge-info',
                contacted: 'tug-badge-info',
                pending: 'tug-badge-warn',
                saved: 'tug-badge-warn',
                draft: 'tug-badge-warn',
                new: 'tug-badge-warn',
                unpaid: 'tug-badge-warn',
                cancelled: 'tug-badge-danger',
                rejected: 'tug-badge-danger',
                suspended: 'tug-badge-danger',
                inactive: 'tug-badge-danger',
                revoked: 'tug-badge-danger',
                refunded: 'tug-badge-danger'
            };
            const cls = map[st] || '';
            const txt = labelOverride || st.replace(/_/g, ' ').toUpperCase();
            return `<span class="tug-badge ${cls}">${this.esc(txt)}</span>`;
        },

        emptyState(icon, text, actionHtml = '') {
            return `
                <div class="tug-empty">
                    <i class="material-icons" style="font-size:32px;opacity:0.55;display:block;margin-bottom:8px;">${this.esc(icon || 'inbox')}</i>
                    <div>${this.esc(text)}</div>
                    ${actionHtml ? `<div style="margin-top:12px;">${actionHtml}</div>` : ''}
                </div>
            `;
        },

        registerModule(viewId, mod) {
            this.modules[viewId] = mod;
        },

        resolveRoute(rawHash) {
            const clean = String(rawHash || '').replace(/^#/, '').trim();
            if (!clean) return { navId: 'dashboard', moduleId: 'dashboard', subPage: null };
            if (SUBPAGE_MAP[clean]) {
                const m = SUBPAGE_MAP[clean];
                return { navId: clean, moduleId: m.module, subPage: m.subPage };
            }
            if (clean.includes('/')) {
                const [mod, sub] = clean.split('/');
                const found = Object.entries(SUBPAGE_MAP).find(([, v]) => v.module === mod && v.subPage === sub);
                if (found) return { navId: found[0], moduleId: mod, subPage: sub };
                return { navId: mod, moduleId: mod, subPage: sub };
            }
            if (clean === 'travel-planner') return { navId: 'travel-bus', moduleId: 'travel-planner', subPage: 'bus' };
            if (clean === 'tour-planner') return { navId: 'tour-accommodation', moduleId: 'tour-planner', subPage: 'accommodation' };
            return { navId: clean, moduleId: clean, subPage: null };
        },

        canAccess(viewId) {
            const resolved = this.resolveRoute(viewId);
            const allowed = ROLE_NAV_ACCESS[this.role] || ROLE_NAV_ACCESS.support_agent;
            return allowed.includes(resolved.moduleId);
        },

        navigate(viewId, opts = {}) {
            let resolved = this.resolveRoute(viewId);
            if (!this.canAccess(resolved.moduleId)) {
                PortalShell.toast('Access restricted for your assigned role.', 'warn');
                resolved = { navId: 'dashboard', moduleId: 'dashboard', subPage: null };
            }
            if (opts.subPage) {
                resolved.subPage = opts.subPage;
                const found = Object.entries(SUBPAGE_MAP).find(([, v]) => v.module === resolved.moduleId && v.subPage === opts.subPage);
                if (found) resolved.navId = found[0];
            }

            this.activeView = resolved.navId;
            const meta = SUBPAGE_MAP[resolved.navId];
            const title = (meta && meta.title) || VIEW_TITLES[resolved.moduleId] || resolved.moduleId;
            const targetHash = '#' + ((meta && meta.hash) || resolved.moduleId);

            PortalShell.setActiveNav(resolved.navId, title, `view-${resolved.moduleId}`);
            if (window.location.hash !== targetHash) {
                history.replaceState(null, '', targetHash);
            }

            const container = document.getElementById(`view-${resolved.moduleId}`);
            const mod = this.modules[resolved.moduleId];
            if (container && mod && typeof mod.render === 'function') {
                mod.render(container, { ...opts, subPage: resolved.subPage });
            }
        },

        openDrawer({ title, tabs = [], activeTab = '', bodyHtml = '', footHtml = '', width = 580, onTabSwitch = null }) {
            const bd = document.getElementById('adm-drawer-backdrop');
            const dr = document.getElementById('adm-drawer');
            const tEl = document.getElementById('adm-drawer-title');
            const tabsEl = document.getElementById('adm-drawer-tabs');
            const bodyEl = document.getElementById('adm-drawer-body');
            const footEl = document.getElementById('adm-drawer-foot');
            if (!bd || !dr) return;

            dr.style.width = `min(${width}px, 100vw)`;
            tEl.textContent = title || 'Inspector';

            if (tabs.length > 0) {
                tabsEl.style.display = 'flex';
                tabsEl.innerHTML = tabs.map(t => `
                    <button type="button" class="adm-tab-btn ${t.id === activeTab ? 'active' : ''}" data-drawer-tab="${this.esc(t.id)}">
                        ${t.icon ? `<i class="material-icons">${this.esc(t.icon)}</i>` : ''}${this.esc(t.label)}
                    </button>
                `).join('');
                tabsEl.querySelectorAll('[data-drawer-tab]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        tabsEl.querySelectorAll('[data-drawer-tab]').forEach(b => b.classList.remove('active'));
                        btn.classList.add('active');
                        if (typeof onTabSwitch === 'function') onTabSwitch(btn.dataset.drawerTab);
                    });
                });
            } else {
                tabsEl.style.display = 'none';
                tabsEl.innerHTML = '';
            }

            bodyEl.innerHTML = bodyHtml;
            footEl.innerHTML = footHtml || `
                <button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.closeDrawer()">Close</button>
            `;
            bd.classList.add('open');
        },

        closeDrawer() {
            const bd = document.getElementById('adm-drawer-backdrop');
            if (bd) bd.classList.remove('open');
        },

        bulkBarHtml(resource) {
            const canPurge = this.role === 'super_admin';
            return `
                <button type="button" class="tug-btn tug-btn-danger tug-btn-sm" data-bulk-del="${this.esc(resource)}" style="display:none;">
                    <i class="material-icons" style="font-size:15px;">delete_sweep</i> <span>Delete (0)</span>
                </button>
                ${canPurge ? `<button type="button" class="tug-btn tug-btn-sm" data-bulk-purge="${this.esc(resource)}"><i class="material-icons" style="font-size:15px;">cleaning_services</i> Purge Demo</button>` : ''}
            `;
        },

        attachBulkTable({ container, resource, onDone }) {
            if (!container) return;
            const master = container.querySelector(`.adm-bulk-master[data-bulk-res="${resource}"]`);
            const rows = () => Array.from(container.querySelectorAll(`.adm-bulk-row[data-bulk-res="${resource}"]`));
            const delBtn = container.querySelector(`[data-bulk-del="${resource}"]`);
            const purgeBtn = container.querySelector(`[data-bulk-purge="${resource}"]`);

            const refreshBtn = () => {
                const picked = rows().filter(c => c.checked);
                if (delBtn) {
                    delBtn.style.display = picked.length > 0 ? 'inline-flex' : 'none';
                    const sp = delBtn.querySelector('span');
                    if (sp) sp.textContent = `Delete (${picked.length})`;
                }
                if (master) {
                    const all = rows();
                    master.checked = all.length > 0 && picked.length === all.length;
                }
            };

            if (master) {
                master.addEventListener('change', () => {
                    rows().forEach(c => { c.checked = master.checked; });
                    refreshBtn();
                });
            }
            rows().forEach(c => c.addEventListener('change', refreshBtn));

            if (delBtn) {
                delBtn.addEventListener('click', async () => {
                    const ids = rows().filter(c => c.checked).map(c => c.value);
                    if (!ids.length || !confirm(`Delete ${ids.length} selected item(s)?`)) return;
                    try {
                        const res = await API.bulkDelete(resource, ids);
                        PortalShell.toast(res.message, 'success');
                        if (onDone) await onDone();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            }

            if (purgeBtn) {
                purgeBtn.addEventListener('click', async () => {
                    if (!confirm(`Delete all demo records in ${resource}?`)) return;
                    try {
                        const res = await API.purgeDemoData(resource);
                        PortalShell.toast(res.message, res.total_removed > 0 ? 'success' : 'info');
                        if (onDone) await onDone();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            }
        },

        uploadFieldHtml(inputId, value = '') {
            return `
                <div style="display:flex;gap:6px;align-items:center;">
                    <input type="text" id="${this.esc(inputId)}" class="tug-input" value="${this.esc(value)}" style="flex:1;">
                    <label class="tug-btn tug-btn-sm" style="cursor:pointer;white-space:nowrap;margin:0;">
                        <i class="material-icons" style="font-size:15px;">upload</i>
                        <input type="file" accept="image/*" data-upload-target="${this.esc(inputId)}" style="display:none;">
                    </label>
                </div>
            `;
        },

        bindUploadFields(rootEl = document) {
            rootEl.querySelectorAll('[data-upload-target]').forEach(inp => {
                inp.addEventListener('change', async () => {
                    const file = inp.files && inp.files[0];
                    if (!file) return;
                    const fd = new FormData();
                    fd.append('file', file);
                    try {
                        const res = await API.uploadImage(fd, 'admin');
                        const target = document.getElementById(inp.dataset.uploadTarget);
                        if (target) {
                            target.value = res.url;
                            target.dispatchEvent(new Event('input', { bubbles: true }));
                        }
                        PortalShell.toast('Image uploaded.', 'success');
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            });
        },

        async boot() {
            const guard = await Auth.requirePortalGuard('admin');
            if (!guard) return;

            this.user = guard.user;
            this.role = Auth.normalizeRole(this.user.role);

            const allowed = ROLE_NAV_ACCESS[this.role] || ROLE_NAV_ACCESS.support_agent;
            const sidebarGroups = [
                {
                    title: 'Core Operations',
                    items: [
                        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
                        {
                            id: 'travel-planner',
                            label: 'Travel Planner',
                            icon: 'directions_bus',
                            children: [
                                { id: 'travel-bus', label: 'Intercity Bus', icon: 'directions_bus' },
                                { id: 'travel-train', label: 'Railway / Train', icon: 'train' },
                                { id: 'travel-flight', label: 'Air / Flight', icon: 'flight' },
                                { id: 'travel-launch', label: 'Launch / Ship', icon: 'directions_boat' },
                                { id: 'travel-first-mile', label: 'First-Mile', icon: 'hail' },
                                { id: 'travel-shuttle', label: 'Shuttle', icon: 'airport_shuttle' },
                                { id: 'travel-last-mile', label: 'Last-Mile', icon: 'terrain' },
                                { id: 'travel-cargo', label: 'Cargo', icon: 'local_shipping' },
                                { id: 'travel-operators', label: 'Operators & Sync', icon: 'sync_alt' }
                            ]
                        },
                        {
                            id: 'tour-planner',
                            label: 'Tour Planner',
                            icon: 'explore',
                            children: [
                                { id: 'tour-destinations', label: 'Destinations', icon: 'public' },
                                { id: 'tour-transit', label: 'Travel & Transit', icon: 'directions_bus' },
                                { id: 'tour-accommodation', label: 'Stays & Fresh-up', icon: 'hotel' },
                                { id: 'tour-dining', label: 'Food & Dining', icon: 'restaurant' },
                                { id: 'tour-activities', label: 'Activities', icon: 'surfing' },
                                { id: 'tour-attractions', label: 'Attractions', icon: 'confirmation_number' },
                                { id: 'tour-guide_support', label: 'Guides & Add-ons', icon: 'support_agent' }
                            ]
                        },
                        { id: 'packages', label: 'Packages & Coupons', icon: 'card_travel' }
                    ].filter(i => allowed.includes(i.id))
                },
                {
                    title: 'Transactions & Governance',
                    items: [
                        { id: 'bookings', label: 'Bookings & Ops', icon: 'confirmation_number' },
                        { id: 'finance', label: 'Payments & Finance', icon: 'account_balance_wallet' },
                        { id: 'staff', label: 'Members & Security', icon: 'admin_panel_settings' }
                    ].filter(i => allowed.includes(i.id))
                }
            ].filter(g => g.items.length > 0);

            const initialHash = (window.location.hash || '').replace('#', '').trim();
            const initRoute = this.resolveRoute(initialHash);
            const startView = this.canAccess(initRoute.moduleId) ? initRoute.navId : 'dashboard';

            PortalShell.init({
                brandHref: 'index.html',
                brandLogoHtml: '<img src="images/logo.png" alt="TU" onerror="this.remove();this.parentNode.textContent=\'TU\';">',
                brandTitle: 'TravelUp Global',
                portalSubtitle: 'Command Center',
                portalChip: this.role.replace('_', ' ').toUpperCase(),
                pageTitle: (SUBPAGE_MAP[startView] && SUBPAGE_MAP[startView].title) || VIEW_TITLES[startView] || 'Dashboard',
                defaultView: startView,
                fallbackUser: this.user,
                sidebarGroups,
                extraCommands: [
                    { label: 'New Intercity Bus', group: 'Travel Planner', icon: 'directions_bus', action: () => this.navigate('travel-bus', { openNew: true }) },
                    { label: 'New Train Route', group: 'Travel Planner', icon: 'train', action: () => this.navigate('travel-train', { openNew: true }) },
                    { label: 'New Flight Route', group: 'Travel Planner', icon: 'flight', action: () => this.navigate('travel-flight', { openNew: true }) },
                    { label: 'New Launch / Ship', group: 'Travel Planner', icon: 'directions_boat', action: () => this.navigate('travel-launch', { openNew: true }) },
                    { label: 'New First-Mile Ride', group: 'Travel Planner', icon: 'hail', action: () => this.navigate('travel-first-mile', { openNew: true }) },
                    { label: 'New Hotel / Fresh-up', group: 'Tour Planner', icon: 'hotel', action: () => this.navigate('tour-accommodation', { openNew: true }) },
                    { label: 'New Destination', group: 'Tour Planner', icon: 'public', action: () => this.navigate('tour-destinations', { openNew: true }) },
                    { label: 'New Tour Package', group: 'Operations', icon: 'card_travel', action: () => this.navigate('packages', { openNew: true }) }
                ],
                onNavigate: (viewId) => this.navigate(viewId)
            });

            window.addEventListener('tug:unauthorized', () => {
                Auth.clearSession();
                window.location.href = 'staff-login.html?expired=1';
            });

            window.addEventListener('hashchange', () => {
                const h = (window.location.hash || '').replace('#', '').trim();
                const r = this.resolveRoute(h);
                if (h && this.canAccess(r.moduleId) && r.navId !== this.activeView) {
                    this.navigate(h);
                }
            });

            document.addEventListener('keydown', e => {
                if (e.key === 'Escape') this.closeDrawer();
            });

            this.navigate(startView);
        }
    };

    window.AdminApp = AdminApp;
    document.addEventListener('DOMContentLoaded', () => AdminApp.boot());
})();
