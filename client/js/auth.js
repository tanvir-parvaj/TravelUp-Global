/**
 * TravelUp Global - Hardened Unified Authentication & Portal Router (v3.0)
 * Strictly validates roles against backend JWT verification (no email-substring backdoors).
 */
(function () {
    const ROLE_ALIASES = {
        admin: 'super_admin',
        superadmin: 'super_admin',
        super_admin: 'super_admin',
        manager: 'ops_manager',
        ops_manager: 'ops_manager',
        accountant: 'finance_officer',
        finance_officer: 'finance_officer',
        uploader: 'catalog_editor',
        moderator: 'catalog_editor',
        catalog_editor: 'catalog_editor',
        support: 'support_agent',
        support_agent: 'support_agent',
        operator_owner: 'operator_owner',
        operator_staff: 'operator_staff',
        corporate_admin: 'corporate_admin',
        corporate_hr: 'corporate_hr',
        customer: 'customer'
    };

    const STAFF_ROLES = ['super_admin', 'ops_manager', 'catalog_editor', 'finance_officer', 'support_agent'];
    const PARTNER_ROLES = ['operator_owner', 'operator_staff'];
    const CORPORATE_ROLES = ['corporate_admin', 'corporate_hr'];

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    const Auth = {
        escapeHtml,

        normalizeRole(role) {
            if (!role) return 'customer';
            return ROLE_ALIASES[String(role).trim().toLowerCase()] || 'customer';
        },

        getPortalForRole(role) {
            const norm = this.normalizeRole(role);
            if (STAFF_ROLES.includes(norm)) return 'admin';
            if (PARTNER_ROLES.includes(norm)) return 'partner';
            if (CORPORATE_ROLES.includes(norm)) return 'corporate';
            return 'traveler';
        },

        getPortalUrl(role) {
            const portal = this.getPortalForRole(role);
            if (portal === 'admin') return 'admin.html';
            if (portal === 'partner') return 'partner-portal.html';
            if (portal === 'corporate') return 'corporate-portal.html';
            return 'traveler-portal.html';
        },

        getUser() {
            try {
                const raw = localStorage.getItem('travelup_user') || localStorage.getItem('travelup_admin_user');
                return raw ? JSON.parse(raw) : null;
            } catch {
                return null;
            }
        },

        getToken() {
            return localStorage.getItem('travelup_token') || localStorage.getItem('travelup_admin_token');
        },

        setUser(user, token) {
            if (user) {
                const normRole = this.normalizeRole(user.role);
                const cleanUser = { ...user, role: normRole, portal: user.portal || this.getPortalForRole(normRole) };
                localStorage.setItem('travelup_user', JSON.stringify(cleanUser));
                if (STAFF_ROLES.includes(normRole)) {
                    localStorage.setItem('travelup_admin_user', JSON.stringify(cleanUser));
                } else {
                    localStorage.removeItem('travelup_admin_user');
                }
            }
            if (token) {
                localStorage.setItem('travelup_token', token);
                const currentUser = user || this.getUser();
                if (currentUser && STAFF_ROLES.includes(this.normalizeRole(currentUser.role))) {
                    localStorage.setItem('travelup_admin_token', token);
                } else {
                    localStorage.removeItem('travelup_admin_token');
                }
            }
            this.updateNavUI();
        },

        clearSession() {
            localStorage.removeItem('travelup_user');
            localStorage.removeItem('travelup_token');
            localStorage.removeItem('travelup_admin_token');
            localStorage.removeItem('travelup_admin_user');
        },

        logout(redirectTo = 'logout.html') {
            this.clearSession();
            window.location.href = redirectTo;
        },

        isLoggedIn() {
            return Boolean(this.getToken() && this.getUser());
        },

        isAdmin() {
            const u = this.getUser();
            if (!u || !this.getToken()) return false;
            return this.normalizeRole(u.role) === 'super_admin';
        },

        isStaff() {
            const u = this.getUser();
            if (!u || !this.getToken()) return false;
            return STAFF_ROLES.includes(this.normalizeRole(u.role));
        },

        isPartner() {
            const u = this.getUser();
            if (!u || !this.getToken()) return false;
            return PARTNER_ROLES.includes(this.normalizeRole(u.role));
        },

        isCorporate() {
            const u = this.getUser();
            if (!u || !this.getToken()) return false;
            return CORPORATE_ROLES.includes(this.normalizeRole(u.role));
        },

        // Verifies live session token with Express /api/auth/profile
        async verifySession() {
            const token = this.getToken();
            if (!token || !window.API) return null;
            try {
                const res = await window.API.getProfile();
                if (res && res.success && res.user) {
                    this.setUser(res.user, token);
                    return res.user;
                }
                return null;
            } catch (err) {
                if (err.status === 401) {
                    this.clearSession();
                    this.updateNavUI();
                }
                return null;
            }
        },

        // Enforce portal-level guard on protected portal pages
        async requirePortalGuard(requiredPortal) {
            if (window.API && window.API.isOfflinePreviewMode()) {
                const existing = this.getUser();
                const previewRoleMap = {
                    admin: 'super_admin',
                    partner: 'operator_owner',
                    corporate: 'corporate_admin',
                    traveler: 'customer'
                };
                const demoUser = existing && this.getPortalForRole(existing.role) === requiredPortal
                    ? existing
                    : {
                        id: 0,
                        name: requiredPortal === 'admin' ? 'Preview Admin' : 'Demo Member',
                        email: 'preview@travelupglobal.com',
                        role: previewRoleMap[requiredPortal] || 'customer',
                        organization: requiredPortal === 'partner' ? 'Ena Transport' : 'TravelUp Global (Static Showcase)',
                        isPreview: true
                    };
                return { preview: true, user: demoUser };
            }
            const token = this.getToken();
            if (!token) {
                if (requiredPortal === 'admin' && window.location.hash) {
                    sessionStorage.setItem('tug_redirect_hash', window.location.hash);
                }
                window.location.href = requiredPortal === 'admin' ? 'staff-login.html' : `login.html?portal=${requiredPortal}`;
                return null;
            }
            try {
                const res = await window.API.getProfile();
                if (!res || !res.success || !res.user) throw new Error('Invalid session');
                this.setUser(res.user, token);

                const userPortal = this.getPortalForRole(res.user.role);
                const role = this.normalizeRole(res.user.role);

                if (requiredPortal === 'admin' && userPortal !== 'admin') {
                    window.location.href = 'staff-login.html?error=forbidden';
                    return null;
                }
                if (requiredPortal === 'partner' && userPortal !== 'partner' && !['super_admin', 'ops_manager'].includes(role)) {
                    window.location.href = `login.html?portal=partner&error=role`;
                    return null;
                }
                if (requiredPortal === 'corporate' && userPortal !== 'corporate' && !['super_admin', 'ops_manager'].includes(role)) {
                    window.location.href = `login.html?portal=corporate&error=role`;
                    return null;
                }
                return { preview: false, user: res.user };
            } catch (err) {
                if (err.status === 401 || !err.status) {
                    this.clearSession();
                    window.location.href = requiredPortal === 'admin' ? 'staff-login.html?expired=1' : `login.html?portal=${requiredPortal}`;
                    return null;
                }
                return null;
            }
        },

        toggleDropdown(e) {
            if (e) e.stopPropagation();
            const menu = document.getElementById('nav-user-dropdown-menu');
            if (menu) menu.style.display = (menu.style.display === 'block') ? 'none' : 'block';
        },

        updateNavUI() {
            const authContainer = document.getElementById('nav-auth-slot');
            if (!authContainer) return;

            if (!document.getElementById('travelup-nav-auth-styles')) {
                const style = document.createElement('style');
                style.id = 'travelup-nav-auth-styles';
                style.textContent = `
                    .nav-login-btn {
                        display: inline-flex; align-items: center; gap: 0.4rem;
                        padding: 0.45rem 1.15rem; border: 1px solid #40189D; color: #40189D;
                        background: transparent; border-radius: 9999px; font-size: 0.85rem;
                        font-weight: 700; text-decoration: none; transition: all 0.2s ease;
                    }
                    .nav-login-btn:hover { background: rgba(64,24,157,0.08); }
                    .nav-profile-pill-wrap { position: relative; display: flex; align-items: center; }
                    .nav-profile-trigger {
                        display: inline-flex; align-items: center; justify-content: center;
                        padding: 2px; border-radius: 9999px; border: 2px solid #e2e8f0;
                        background: #fff; cursor: pointer; transition: all 0.2s ease;
                    }
                    .nav-profile-trigger:hover { border-color: #40189D; transform: scale(1.04); }
                    .nav-user-avatar { width: 36px; height: 36px; border-radius: 9999px; object-fit: cover; }
                    .nav-user-dropdown {
                        position: absolute; top: calc(100% + 10px); right: 0; width: 245px;
                        background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px;
                        box-shadow: 0 20px 45px rgba(15, 23, 42, 0.16); padding: 0.65rem 0;
                        z-index: 9999; display: none;
                    }
                    .nav-dropdown-header { padding: 0.5rem 1rem 0.75rem; border-bottom: 1px solid #f1f5f9; }
                    .nav-dropdown-title { font-size: 0.875rem; font-weight: 800; color: #0f172a; }
                    .nav-dropdown-role {
                        display: inline-block; font-size: 0.68rem; font-weight: 800;
                        text-transform: uppercase; padding: 0.15rem 0.55rem; border-radius: 9999px;
                        background: rgba(64, 24, 157, 0.10); color: #40189D; margin-top: 0.25rem;
                    }
                    .nav-dropdown-item {
                        display: flex; align-items: center; gap: 0.65rem; padding: 0.65rem 1rem;
                        color: #334155; font-size: 0.84rem; font-weight: 600; text-decoration: none;
                        cursor: pointer; transition: all 0.15s; border: none; background: transparent;
                        width: 100%; text-align: left;
                    }
                    .nav-dropdown-item:hover { background: #f8fafc; color: #40189D; }
                    .nav-dropdown-item.danger { color: #e11d48; }
                    .nav-dropdown-item.danger:hover { background: #fff1f2; }
                    .nav-dropdown-item i { font-size: 1.15rem; }
                `;
                document.head.appendChild(style);
                document.addEventListener('click', () => {
                    const menu = document.getElementById('nav-user-dropdown-menu');
                    if (menu) menu.style.display = 'none';
                });
            }

            const user = this.getUser();
            const token = this.getToken();

            if (user && token) {
                const safeName = escapeHtml(user.name || 'Traveler');
                const safeAvatar = escapeHtml(user.avatar_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80');
                const normRole = this.normalizeRole(user.role);
                const roleLabel = escapeHtml(normRole.replace('_', ' ').toUpperCase());
                const portalUrl = this.getPortalUrl(normRole);
                const portalLabel = STAFF_ROLES.includes(normRole)
                    ? 'Operations Control Center'
                    : PARTNER_ROLES.includes(normRole)
                        ? 'Partner Operator Portal'
                        : CORPORATE_ROLES.includes(normRole)
                            ? 'Corporate B2B Portal'
                            : 'Traveler Portal';

                authContainer.innerHTML = `
                    <div class="nav-profile-pill-wrap">
                        <button type="button" class="nav-profile-trigger" onclick="Auth.toggleDropdown(event)" title="${safeName} (${roleLabel})">
                            <img src="${safeAvatar}" alt="${safeName}" class="nav-user-avatar" onerror="this.src='https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80'">
                        </button>
                        <div class="nav-user-dropdown" id="nav-user-dropdown-menu" onclick="event.stopPropagation()">
                            <div class="nav-dropdown-header">
                                <div class="nav-dropdown-title">${safeName}</div>
                                <span class="nav-dropdown-role">${roleLabel}</span>
                            </div>
                            <a href="${portalUrl}" class="nav-dropdown-item" style="color: #40189D;">
                                <i class="material-icons">dashboard</i>
                                <span>${escapeHtml(portalLabel)}</span>
                            </a>
                            <a href="profile.html" class="nav-dropdown-item">
                                <i class="material-icons">person</i>
                                <span>My Profile & Vouchers</span>
                            </a>
                            <div style="border-top: 1px solid #f1f5f9; margin: 0.35rem 0;"></div>
                            <button type="button" class="nav-dropdown-item danger" onclick="Auth.logout()">
                                <i class="material-icons">logout</i>
                                <span>Log Out</span>
                            </button>
                        </div>
                    </div>
                `;
            } else {
                authContainer.innerHTML = `
                    <a href="login.html" class="nav-login-btn">
                        <i class="material-icons" style="font-size: 18px;">account_circle</i>
                        <span>Sign In</span>
                    </a>
                `;
            }
        }
    };

    window.escapeHtml = escapeHtml;
    window.Auth = Auth;
    document.addEventListener('DOMContentLoaded', () => {
        Auth.updateNavUI();
    });
})();
