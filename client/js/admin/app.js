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

    const VIEW_TITLES = {
        dashboard: 'Executive Overview',
        'travel-planner': 'Travel Planner (Transit Engine)',
        'tour-planner': 'Tour Planner (Experience Catalog)',
        packages: 'Packages & Coupons Studio',
        bookings: 'Bookings & Operations Center',
        finance: 'Payments & Finance Ledger',
        staff: 'Members, Partners & Security'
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

        canAccess(viewId) {
            const allowed = ROLE_NAV_ACCESS[this.role] || ROLE_NAV_ACCESS.support_agent;
            return allowed.includes(viewId);
        },

        navigate(viewId, opts = {}) {
            if (!this.canAccess(viewId)) {
                PortalShell.toast('Access restricted for your assigned role.', 'warn');
                viewId = 'dashboard';
            }
            this.activeView = viewId;
            const title = VIEW_TITLES[viewId] || viewId;
            PortalShell.setActiveNav(viewId, title);
            if (window.location.hash !== `#${viewId}`) {
                history.replaceState(null, '', `#${viewId}`);
            }

            const container = document.getElementById(`view-${viewId}`);
            const mod = this.modules[viewId];
            if (container && mod && typeof mod.render === 'function') {
                mod.render(container, opts);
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
                        { id: 'travel-planner', label: 'Travel Planner', icon: 'directions_bus' },
                        { id: 'tour-planner', label: 'Tour Planner', icon: 'explore' },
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
            const startView = (initialHash && this.canAccess(initialHash)) ? initialHash : 'dashboard';

            PortalShell.init({
                brandHref: 'index.html',
                brandLogoHtml: '<img src="images/logo.png" alt="TU" onerror="this.remove();this.parentNode.textContent=\'TU\';">',
                brandTitle: 'TravelUp Global',
                portalSubtitle: 'Command Center',
                portalChip: this.role.replace('_', ' ').toUpperCase(),
                pageTitle: VIEW_TITLES[startView] || 'Executive Overview',
                defaultView: startView,
                fallbackUser: this.user,
                sidebarGroups,
                extraCommands: [
                    { label: 'New Transit Fleet Coach', group: 'Quick Create', icon: 'add_road', action: () => this.navigate('travel-planner', { tab: 'fleet', openNew: true }) },
                    { label: 'New Tour Service Item', group: 'Quick Create', icon: 'hotel', action: () => this.navigate('tour-planner', { openNew: true }) },
                    { label: 'New Tour Package', group: 'Quick Create', icon: 'card_travel', action: () => this.navigate('packages', { openNew: true }) },
                    { label: 'Broadcast Weather Alert', group: 'Operations', icon: 'warning', action: () => this.navigate('bookings', { tab: 'alerts' }) }
                ],
                onNavigate: (viewId) => this.navigate(viewId)
            });

            window.addEventListener('tug:unauthorized', () => {
                Auth.clearSession();
                window.location.href = 'staff-login.html?expired=1';
            });

            window.addEventListener('hashchange', () => {
                const h = (window.location.hash || '').replace('#', '').trim();
                if (h && this.canAccess(h) && h !== this.activeView) {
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
