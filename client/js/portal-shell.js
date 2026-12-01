/**
 * TravelUp Global — Shared Kroxia-Style Workspace Shell Controller
 * Handles Dark/Light theme switching, Collapsible 260px/72px sidebar,
 * Mobile drawer, Ctrl+K Command Palette, Alerts bell & Toasts.
 */
(function () {
    const THEME_KEY = 'travelup_portal_theme';
    const COLLAPSE_KEY = 'travelup_sidebar_collapsed';

    const PortalShell = {
        config: null,
        searchRegistry: [],

        getTheme() {
            return localStorage.getItem(THEME_KEY) || 'dark';
        },

        applyTheme(theme) {
            const resolved = theme === 'light' ? 'light' : 'dark';
            localStorage.setItem(THEME_KEY, resolved);
            document.documentElement.dataset.theme = resolved;
            document.body.classList.remove('tug-dark-software', 'tug-light-software');
            document.body.classList.add(resolved === 'light' ? 'tug-light-software' : 'tug-dark-software', 'tug-portal-body');

            const icon = document.getElementById('tug-theme-icon');
            if (icon) icon.textContent = resolved === 'light' ? 'dark_mode' : 'light_mode';
            if (this.config && typeof this.config.onThemeChange === 'function') {
                this.config.onThemeChange(resolved);
            }
        },

        toggleTheme() {
            this.applyTheme(this.getTheme() === 'light' ? 'dark' : 'light');
        },

        applyCollapsed(collapsed) {
            document.documentElement.dataset.sidebar = collapsed ? 'collapsed' : 'expanded';
            localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
            const icon = document.getElementById('tug-collapse-icon');
            if (icon) icon.textContent = collapsed ? 'chevron_right' : 'chevron_left';
        },

        toggleSidebarCollapse() {
            const current = document.documentElement.dataset.sidebar === 'collapsed';
            this.applyCollapsed(!current);
        },

        toggleMobileDrawer(force) {
            const sb = document.getElementById('tug-sidebar');
            const bd = document.getElementById('tug-mobile-backdrop');
            if (!sb) return;
            const open = force !== undefined ? force : !sb.classList.contains('mobile-open');
            sb.classList.toggle('mobile-open', open);
            if (bd) bd.classList.toggle('open', open);
        },

        toast(message, type = 'info', duration = 3800) {
            let root = document.getElementById('tug-toast-root');
            if (!root) {
                root = document.createElement('div');
                root.id = 'tug-toast-root';
                document.body.appendChild(root);
            }
            const icons = { success: 'check_circle', error: 'error', warn: 'warning', info: 'notifications' };
            const el = document.createElement('div');
            el.className = `tug-toast ${type}`;
            el.innerHTML = `<i class="material-icons" style="font-size:18px;">${icons[type] || 'info'}</i><span>${window.escapeHtml ? window.escapeHtml(message) : message}</span>`;
            root.appendChild(el);
            setTimeout(() => {
                el.style.opacity = '0';
                el.style.transition = 'opacity 0.2s';
                setTimeout(() => el.remove(), 220);
            }, duration);
        },

        openCmdK() {
            const overlay = document.getElementById('tug-cmdk-overlay');
            const input = document.getElementById('tug-cmdk-input');
            if (!overlay) return;
            overlay.classList.add('open');
            this.renderCmdKResults('');
            if (input) {
                input.value = '';
                setTimeout(() => input.focus(), 40);
            }
        },

        closeCmdK() {
            const overlay = document.getElementById('tug-cmdk-overlay');
            if (overlay) overlay.classList.remove('open');
        },

        renderCmdKResults(query) {
            const list = document.getElementById('tug-cmdk-list');
            if (!list) return;
            const q = String(query || '').trim().toLowerCase();
            const matched = this.searchRegistry.filter(item =>
                !q || item.label.toLowerCase().includes(q) || (item.group && item.group.toLowerCase().includes(q))
            );
            if (matched.length === 0) {
                list.innerHTML = `<div class="tug-empty">No matching sections or commands.</div>`;
                return;
            }
            list.innerHTML = matched.map((item, idx) => `
                <div class="tug-cmdk-item" data-cmdk-idx="${idx}">
                    <span style="display:flex;align-items:center;gap:10px;">
                        <i class="material-icons" style="font-size:18px;color:var(--tug-primary);">${window.escapeHtml(item.icon || 'arrow_forward')}</i>
                        <span>${window.escapeHtml(item.label)}</span>
                    </span>
                    <span class="tug-badge">${window.escapeHtml(item.group || 'Navigate')}</span>
                </div>
            `).join('');

            list.querySelectorAll('.tug-cmdk-item').forEach(el => {
                el.addEventListener('click', () => {
                    const entry = matched[parseInt(el.dataset.cmdkIdx, 10)];
                    this.closeCmdK();
                    if (entry && typeof entry.action === 'function') entry.action();
                });
            });
        },

        setActiveNav(viewId, label, domTarget = null) {
            document.querySelectorAll('.tug-nav-item[data-view], .tug-subnav-item[data-view]').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.view === viewId);
            });
            document.querySelectorAll('.tug-nav-branch').forEach(branch => {
                const parentBtn = branch.querySelector('.tug-nav-parent');
                const hasActiveChild = Boolean(branch.querySelector(`.tug-subnav-item[data-view="${viewId}"]`));
                const isSelfActive = Boolean(parentBtn && parentBtn.dataset.parentView === viewId);
                if (hasActiveChild || isSelfActive) {
                    branch.classList.add('open');
                }
                if (parentBtn) {
                    parentBtn.classList.toggle('parent-active', hasActiveChild || isSelfActive);
                }
            });
            const resolvedDomId = domTarget || `view-${viewId}`;
            document.querySelectorAll('.tug-view').forEach(v => {
                v.classList.toggle('active', v.id === resolvedDomId || v.id === `view-${viewId}` || v.id === viewId);
            });
            const crumb = document.getElementById('tug-page-crumb');
            if (crumb && label) crumb.textContent = label;
            this.toggleMobileDrawer(false);
        },

        init(config) {
            this.config = config || {};
            this.applyTheme(this.getTheme());
            this.applyCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1');

            const user = (window.Auth && window.Auth.getUser()) || config.fallbackUser || { name: 'Member', role: 'customer', email: '' };
            const esc = window.escapeHtml || (s => String(s || ''));
            const initials = (user.name || 'U').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'U';
            const roleBadge = (user.role || 'customer').replace('_', ' ').toUpperCase();

            // Build Cmd+K registry
            this.searchRegistry = [];
            (config.sidebarGroups || []).forEach(grp => {
                (grp.items || []).forEach(item => {
                    if (Array.isArray(item.children) && item.children.length > 0) {
                        item.children.forEach(ch => {
                            this.searchRegistry.push({
                                label: ch.label,
                                group: item.label,
                                icon: ch.icon || item.icon,
                                action: () => {
                                    if (config.onNavigate) config.onNavigate(ch.id, ch.label);
                                }
                            });
                        });
                    } else {
                        this.searchRegistry.push({
                            label: item.label,
                            group: grp.title,
                            icon: item.icon,
                            action: () => {
                                if (item.href) window.location.href = item.href;
                                else if (config.onNavigate) config.onNavigate(item.id, item.label);
                            }
                        });
                    }
                });
            });
            (config.extraCommands || []).forEach(c => this.searchRegistry.push(c));
            this.searchRegistry.push({
                label: 'Toggle Dark / Light Theme',
                group: 'Appearance',
                icon: 'brightness_6',
                action: () => this.toggleTheme()
            });

            // Mount shell if placeholders exist
            const sidebarEl = document.getElementById('tug-sidebar');
            if (sidebarEl && config.sidebarGroups) {
                sidebarEl.innerHTML = `
                    <div class="tug-sidebar-brand">
                        <a href="${esc(config.brandHref || 'index.html')}" class="tug-brand-link">
                            <div class="tug-brand-logo">${config.brandLogoHtml || 'TU'}</div>
                            <div class="tug-brand-text">
                                <span class="tug-brand-title">${esc(config.brandTitle || 'TravelUp Global')}</span>
                                <span class="tug-brand-sub">${esc(config.portalSubtitle || 'Workspace')}</span>
                            </div>
                        </a>
                        <button type="button" class="tug-collapse-btn" onclick="PortalShell.toggleSidebarCollapse()" title="Collapse / Expand Sidebar">
                            <i class="material-icons" id="tug-collapse-icon" style="font-size:18px;">${localStorage.getItem(COLLAPSE_KEY) === '1' ? 'chevron_right' : 'chevron_left'}</i>
                        </button>
                    </div>
                    <nav class="tug-sidebar-nav">
                        ${config.sidebarGroups.map(grp => `
                            <div class="tug-nav-group">
                                <div class="tug-group-title">${esc(grp.title)}</div>
                                ${(grp.items || []).map(item => {
                                    if (Array.isArray(item.children) && item.children.length > 0) {
                                        const isParentOpen = item.children.some(c => c.id === config.defaultView) || item.id === config.defaultView;
                                        return `
                                            <div class="tug-nav-branch ${isParentOpen ? 'open' : ''}">
                                                <button type="button" class="tug-nav-item tug-nav-parent ${isParentOpen ? 'parent-active' : ''}" data-parent-view="${esc(item.id)}" title="${esc(item.label)}">
                                                    <span class="tug-nav-icon"><i class="material-icons">${esc(item.icon || 'folder')}</i></span>
                                                    <span class="tug-nav-label">${esc(item.label)}</span>
                                                    <i class="material-icons tug-nav-chevron">expand_more</i>
                                                </button>
                                                <div class="tug-submenu">
                                                    ${item.children.map(ch => `
                                                        <button type="button" class="tug-subnav-item ${ch.id === config.defaultView ? 'active' : ''}" data-view="${esc(ch.id)}" data-label="${esc(ch.label)}" title="${esc(ch.label)}">
                                                            <span class="tug-subnav-dot"></span>
                                                            <span class="tug-nav-label">${esc(ch.label)}</span>
                                                        </button>
                                                    `).join('')}
                                                </div>
                                            </div>
                                        `;
                                    }
                                    if (item.href) {
                                        return `
                                            <a href="${esc(item.href)}" class="tug-nav-item ${item.active ? 'active' : ''}" title="${esc(item.label)}">
                                                <i class="material-icons">${esc(item.icon || 'circle')}</i>
                                                <span class="tug-nav-label">${esc(item.label)}</span>
                                                ${item.badge ? `<span class="tug-nav-badge">${esc(item.badge)}</span>` : ''}
                                            </a>
                                        `;
                                    }
                                    return `
                                        <button type="button" class="tug-nav-item ${item.id === config.defaultView ? 'active' : ''}" data-view="${esc(item.id)}" data-label="${esc(item.label)}" title="${esc(item.label)}">
                                            <span class="tug-nav-icon"><i class="material-icons">${esc(item.icon || 'dashboard')}</i></span>
                                            <span class="tug-nav-label">${esc(item.label)}</span>
                                            ${item.badge ? `<span class="tug-nav-badge" id="nav-badge-${esc(item.id)}">${esc(item.badge)}</span>` : ''}
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                        `).join('')}
                    </nav>
                    <div class="tug-sidebar-footer">
                        <div class="tug-sidebar-theme-row" title="Switch Dark / Light Workspace Theme">
                            <button type="button" class="tug-sb-theme-btn ${this.getTheme() === 'light' ? 'active' : ''}" data-sb-theme="light">
                                <i class="material-icons" style="font-size:14px;">light_mode</i> Light
                            </button>
                            <button type="button" class="tug-sb-theme-btn ${this.getTheme() !== 'light' ? 'active' : ''}" data-sb-theme="dark">
                                <i class="material-icons" style="font-size:14px;">dark_mode</i> Dark
                            </button>
                        </div>
                        <div class="tug-sidebar-footer-card">
                            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:3px;">
                                <span style="font-weight:700;color:inherit;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(user.organization || 'TravelUp HQ')}</span>
                                <span class="tug-sb-live-dot" title="Connected to MySQL"></span>
                            </div>
                            <div style="font-size:0.68rem;opacity:0.82;display:flex;align-items:center;gap:5px;">
                                <i class="material-icons" style="font-size:13px;">verified_user</i>
                                <span>${esc(roleBadge)}</span>
                            </div>
                        </div>
                    </div>
                `;

                sidebarEl.querySelectorAll('[data-sb-theme]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        this.applyTheme(btn.dataset.sbTheme);
                        sidebarEl.querySelectorAll('[data-sb-theme]').forEach(b => b.classList.toggle('active', b.dataset.sbTheme === this.getTheme()));
                    });
                });

                sidebarEl.querySelectorAll('.tug-nav-parent[data-parent-view]').forEach(pBtn => {
                    pBtn.addEventListener('click', () => {
                        const branch = pBtn.closest('.tug-nav-branch');
                        if (!branch) return;
                        const wasOpen = branch.classList.contains('open');
                        branch.classList.toggle('open', !wasOpen);
                        if (!wasOpen) {
                            const firstSub = branch.querySelector('.tug-subnav-item[data-view]');
                            if (firstSub && config.onNavigate) {
                                this.setActiveNav(firstSub.dataset.view, firstSub.dataset.label);
                                config.onNavigate(firstSub.dataset.view, firstSub.dataset.label);
                            }
                        }
                    });
                });

                sidebarEl.querySelectorAll('button.tug-nav-item[data-view], button.tug-subnav-item[data-view]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const vid = btn.dataset.view;
                        const lbl = btn.dataset.label;
                        this.setActiveNav(vid, lbl);
                        if (config.onNavigate) config.onNavigate(vid, lbl);
                    });
                });
            }

            const topbarEl = document.getElementById('tug-topbar');
            if (topbarEl) {
                topbarEl.innerHTML = `
                    <div class="tug-topbar-left">
                        <button type="button" class="tug-mobile-menu-btn" onclick="PortalShell.toggleMobileDrawer()">
                            <i class="material-icons">menu</i>
                        </button>
                        <div class="tug-page-crumb" id="tug-page-crumb">${esc(config.pageTitle || 'Dashboard')}</div>
                        <span class="tug-portal-chip">${esc(config.portalChip || roleBadge)}</span>
                    </div>
                    <div class="tug-topbar-right">
                        <button type="button" class="tug-cmdk-btn" onclick="PortalShell.openCmdK()">
                            <span style="display:inline-flex;align-items:center;gap:7px;">
                                <i class="material-icons" style="font-size:16px;">search</i>
                                <span class="tug-cmdk-label">Search</span>
                            </span>
                            <span class="tug-kbd">Ctrl+K</span>
                        </button>
                        <button type="button" class="tug-icon-btn" onclick="PortalShell.toggleTheme()" title="Switch Dark / Light Theme">
                            <i class="material-icons" id="tug-theme-icon" style="font-size:19px;">${this.getTheme() === 'light' ? 'dark_mode' : 'light_mode'}</i>
                        </button>
                        <button type="button" class="tug-icon-btn" onclick="PortalShell.openAlertsModal()" title="Live Travel Alerts">
                            <i class="material-icons" style="font-size:19px;">notifications</i>
                            <span class="tug-notif-dot"></span>
                        </button>
                        <div class="tug-user-pill">
                            <button type="button" class="tug-user-btn" id="tug-user-menu-trigger">
                                <span class="tug-avatar">${esc(initials)}</span>
                                <span class="tug-user-meta">
                                    <span class="tug-user-name">${esc(user.name || 'Member')}</span>
                                    <span class="tug-user-role">${esc(roleBadge)}</span>
                                </span>
                                <i class="material-icons" style="font-size:16px;color:var(--tug-muted);">expand_more</i>
                            </button>
                            <div class="tug-dropdown" id="tug-user-dropdown">
                                <div style="padding:8px 11px 10px;border-bottom:1px solid var(--tug-border);margin-bottom:4px;">
                                    <div style="font-weight:700;font-size:0.84rem;color:var(--tug-heading);">${esc(user.name || 'Member')}</div>
                                    <div style="font-size:0.72rem;color:var(--tug-muted);word-break:break-all;">${esc(user.email || '')}</div>
                                </div>
                                <a href="index.html" class="tug-dropdown-item"><i class="material-icons" style="font-size:17px;">public</i> Public Storefront</a>
                                <a href="travel-planner.html" class="tug-dropdown-item"><i class="material-icons" style="font-size:17px;">directions_bus</i> Transit Search</a>
                                <a href="trip-planner.html" class="tug-dropdown-item"><i class="material-icons" style="font-size:17px;">explore</i> 360° Trip Planner</a>
                                <div style="height:1px;background:var(--tug-border);margin:4px 0;"></div>
                                <button type="button" class="tug-dropdown-item danger" onclick="Auth.logout()">
                                    <i class="material-icons" style="font-size:17px;">logout</i> Sign Out
                                </button>
                            </div>
                        </div>
                    </div>
                `;

                const trigger = document.getElementById('tug-user-menu-trigger');
                const dd = document.getElementById('tug-user-dropdown');
                if (trigger && dd) {
                    trigger.addEventListener('click', e => {
                        e.stopPropagation();
                        dd.classList.toggle('open');
                    });
                    document.addEventListener('click', () => dd.classList.remove('open'));
                }
            }

            // Inject Mobile Backdrop & Command Palette Overlay if missing
            if (!document.getElementById('tug-mobile-backdrop')) {
                const mb = document.createElement('div');
                mb.id = 'tug-mobile-backdrop';
                mb.className = 'tug-mobile-backdrop';
                mb.addEventListener('click', () => this.toggleMobileDrawer(false));
                document.body.appendChild(mb);
            }

            if (!document.getElementById('tug-cmdk-overlay')) {
                const cmd = document.createElement('div');
                cmd.id = 'tug-cmdk-overlay';
                cmd.className = 'tug-cmdk-overlay';
                cmd.innerHTML = `
                    <div class="tug-cmdk-box" onclick="event.stopPropagation()">
                        <div class="tug-cmdk-input-wrap">
                            <i class="material-icons" style="color:var(--tug-primary);">search</i>
                            <input type="text" id="tug-cmdk-input" class="tug-cmdk-input" aria-label="Search">
                            <span class="tug-kbd">ESC</span>
                        </div>
                        <div id="tug-cmdk-list" class="tug-cmdk-list"></div>
                    </div>
                `;
                cmd.addEventListener('click', () => this.closeCmdK());
                document.body.appendChild(cmd);

                document.getElementById('tug-cmdk-input').addEventListener('input', e => this.renderCmdKResults(e.target.value));
            }

            // Keyboard shortcut Ctrl+K / ESC
            if (!this._kbBound) {
                this._kbBound = true;
                document.addEventListener('keydown', e => {
                    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                        e.preventDefault();
                        this.openCmdK();
                    } else if (e.key === 'Escape') {
                        this.closeCmdK();
                    }
                });
            }
        },

        async openAlertsModal() {
            try {
                const res = window.API ? await window.API.getAlerts() : { data: [] };
                const list = res.data || [];
                const topMsg = list.length > 0
                    ? `${list[0].title_en}: ${list[0].message_en}`
                    : 'All transit routes and weather conditions are operating normally.';
                this.toast(topMsg, list[0]?.severity === 'critical' ? 'warn' : 'info', 5500);
            } catch {
                this.toast('Unable to load live advisories.', 'warn');
            }
        }
    };

    window.PortalShell = PortalShell;
})();
