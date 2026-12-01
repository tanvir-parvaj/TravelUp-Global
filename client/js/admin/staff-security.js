/**
 * TravelUp Global — Page 7: Members, Partners, RBAC, 6-Digit PIN & Security Audit Center
 */
(function () {
    'use strict';

    const ALL_ROLES = [
        'super_admin', 'ops_manager', 'catalog_editor', 'finance_officer', 'support_agent',
        'operator_owner', 'operator_staff', 'corporate_admin', 'corporate_hr'
    ];

    const StaffSecurityView = {
        async render(container) {
            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title">
                            <span>Security</span>
                            <span class="tug-badge tug-badge-danger">Super Admin</span>
                        </h1>
                    </div>
                </div>

                <div class="adm-split-2">
                    <!-- Direct Assign / Elevate Role Card -->
                    <div class="tug-card" style="margin-bottom:0;">
                        <div class="tug-card-head"><h2 class="tug-card-title">Assign Role</h2></div>
                        <form id="stf-assign-form" class="adm-form-3">
                            <div class="adm-field adm-span-2"><label class="adm-label">Email</label><input type="email" id="stf-email" class="tug-input" required></div>
                            <div class="adm-field"><label class="adm-label">Role</label><select id="stf-role" class="tug-select">${ALL_ROLES.map(r => `<option value="${r}">${r.replace('_', ' ')}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Name</label><input type="text" id="stf-name" class="tug-input"></div>
                            <div class="adm-field"><label class="adm-label">Org</label><input type="text" id="stf-org" class="tug-input"></div>
                            <div class="adm-field" style="justify-content:flex-end;"><button type="submit" class="tug-btn tug-btn-primary tug-btn-sm" style="height:36px;">Assign</button></div>
                        </form>
                    </div>

                    <!-- Single-Use Invite Code Minting + 6-Digit Security PIN -->
                    <div class="tug-card" style="margin-bottom:0;">
                        <div class="tug-card-head"><h2 class="tug-card-title">Invite &amp; PIN</h2></div>
                        <form id="stf-code-form" class="adm-form-3" style="margin-bottom:12px;">
                            <div class="adm-field"><label class="adm-label">Role</label><select id="ic-role" class="tug-select">${ALL_ROLES.map(r => `<option value="${r}">${r.replace('_', ' ')}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Mins</label><input type="number" id="ic-mins" class="tug-input" value="60"></div>
                            <div class="adm-field" style="justify-content:flex-end;"><button type="submit" class="tug-btn tug-btn-primary tug-btn-sm" style="height:36px;">Generate</button></div>
                        </form>
                        <form id="stf-pin-form" class="adm-form-3" style="padding-top:10px;border-top:1px solid var(--tug-border);">
                            <div class="adm-field"><label class="adm-label">PIN</label><input type="password" id="pin-val" maxlength="6" class="tug-input tug-mono"></div>
                            <div class="adm-field"><label class="adm-label">Password</label><input type="password" id="pin-pw" class="tug-input"></div>
                            <div class="adm-field" style="justify-content:flex-end;"><button type="submit" class="tug-btn tug-btn-sm" style="height:36px;">Save PIN</button></div>
                        </form>
                    </div>
                </div>

                <!-- Active Staff & Partner Accounts Table -->
                <div class="tug-card">
                    <div class="tug-card-head">
                        <div><h2 class="tug-card-title">Managed Staff, Partner &amp; Corporate Accounts</h2></div>
                        <span class="tug-badge" id="stf-count">0 Users</span>
                    </div>
                    <div id="stf-users-table"></div>
                </div>

                <div class="adm-split-2">
                    <div class="tug-card" style="margin-bottom:0;">
                        <div class="tug-card-head"><h2 class="tug-card-title">Invitation Codes</h2></div>
                        <div id="stf-codes-table"></div>
                    </div>
                    <div class="tug-card" style="margin-bottom:0;">
                        <div class="tug-card-head"><h2 class="tug-card-title">Security Forensics Audit Log</h2></div>
                        <div id="stf-logs-table"></div>
                    </div>
                </div>

                <div class="tug-card" style="margin-top:16px;">
                    <div class="tug-card-head">
                        <h2 class="tug-card-title">Demo Dataset &amp; Email Dispatch</h2>
                        <div class="adm-toolbar-right">
                            <span class="tug-badge tug-badge-warn" id="demo-total-badge">0 Demo</span>
                            <button type="button" class="tug-btn tug-btn-danger tug-btn-sm" id="purge-all-demo-btn">
                                <i class="material-icons" style="font-size:15px;">cleaning_services</i> Purge All Demo
                            </button>
                        </div>
                    </div>
                    <div id="stf-demo-summary" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;"></div>
                    <div id="stf-email-logs-table"></div>
                </div>
            `;

            document.getElementById('stf-assign-form').addEventListener('submit', async e => {
                e.preventDefault();
                try {
                    const res = await API.inviteStaff({
                        email: document.getElementById('stf-email').value.trim(),
                        role: document.getElementById('stf-role').value,
                        name: document.getElementById('stf-name').value.trim() || undefined,
                        organization: document.getElementById('stf-org').value.trim() || undefined
                    });
                    PortalShell.toast(res.user && res.user.tempPassword ? `${res.message} Temp PW: ${res.user.tempPassword}` : res.message, 'success', 6000);
                    e.target.reset();
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });

            document.getElementById('stf-code-form').addEventListener('submit', async e => {
                e.preventDefault();
                try {
                    const res = await API.generateInviteCode({
                        role: document.getElementById('ic-role').value,
                        validity_minutes: parseInt(document.getElementById('ic-mins').value, 10) || 60
                    });
                    if (res.invite && res.invite.invite_code && navigator.clipboard) {
                        navigator.clipboard.writeText(res.invite.invite_code).catch(() => {});
                    }
                    PortalShell.toast(`Code ${res.invite.invite_code} minted & copied!`, 'success', 5000);
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });

            document.getElementById('stf-pin-form').addEventListener('submit', async e => {
                e.preventDefault();
                const pin = document.getElementById('pin-val').value.trim();
                const pw = document.getElementById('pin-pw').value;
                if (!/^\d{6}$/.test(pin)) return PortalShell.toast('PIN must be 6 digits.', 'warn');
                try {
                    await API.setSecurityPin(pin, pw);
                    PortalShell.toast('6-Digit Staff Security PIN saved.', 'success');
                    e.target.reset();
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });

            await this.loadData();
            document.getElementById('purge-all-demo-btn').addEventListener('click', async () => {
                if (!confirm('Delete ALL demo records across all database tables? Real user records remain untouched.')) return;
                try {
                    const res = await API.purgeDemoData('all');
                    PortalShell.toast(res.message, 'success', 5000);
                    await this.loadData();
                } catch (err) { PortalShell.toast(err.message, 'error'); }
            });
        },

        async loadData() {
            try {
                const [stfRes, codeRes, logRes, demoRes, mailRes] = await Promise.all([
                    API.getStaffList(),
                    API.getInviteCodes(),
                    API.getAuditLogs(),
                    API.getDemoSummary().catch(() => ({ total_demo: 0, tables: {} })),
                    API.getAdminEmailLogs().catch(() => ({ logs: [] }))
                ]);
                const staff = stfRes.staff || [];
                const codes = codeRes.codes || [];
                const logs = logRes.logs || [];

                document.getElementById('stf-count').textContent = `${staff.length} Accounts`;

                document.getElementById('stf-users-table').innerHTML = `
                    <div class="tug-table-wrap">
                        <table class="tug-table adm-table">
                            <thead><tr><th>Member</th><th>Organization</th><th>Role Assignment</th><th>PIN &amp; Last Login</th><th>Status</th></tr></thead>
                            <tbody>
                                ${staff.map(u => `
                                    <tr>
                                        <td><div class="adm-row-title">${AdminApp.esc(u.name)}</div><div class="adm-row-sub">${AdminApp.esc(u.email)}</div></td>
                                        <td>${AdminApp.esc(u.organization || 'TravelUp HQ')}</td>
                                        <td>
                                            <select class="tug-select adm-select-sm" style="width:auto;" data-role-user="${u.id}">
                                                ${ALL_ROLES.map(r => `<option value="${r}" ${u.normalized_role === r ? 'selected' : ''}>${r}</option>`).join('')}
                                            </select>
                                        </td>
                                        <td>${u.has_pin ? '<span class="tug-badge tug-badge-success">PIN Set</span>' : '<span class="tug-badge">No PIN</span>'}<div class="adm-row-sub">${AdminApp.fmtDateTime(u.last_login_at)}</div></td>
                                        <td>
                                            <label class="adm-switch">
                                                <input type="checkbox" ${u.status === 'active' ? 'checked' : ''} data-status-user="${u.id}">
                                                <span class="adm-switch-track"></span>
                                            </label>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `;

                document.getElementById('stf-codes-table').innerHTML = `
                    <div class="tug-table-wrap">
                        <table class="tug-table adm-table">
                            <thead><tr><th>Code</th><th>Role</th><th>Status</th><th>Action</th></tr></thead>
                            <tbody>
                                ${codes.map(c => `
                                    <tr>
                                        <td class="tug-mono" style="font-weight:700;">${AdminApp.esc(c.invite_code)}</td>
                                        <td>${AdminApp.esc(c.role)}</td>
                                        <td>${AdminApp.badge(c.calculated_status || c.status)}</td>
                                        <td>${(c.calculated_status === 'active') ? `<button type="button" class="adm-icon-btn danger" data-rev-code="${c.id}" title="Revoke"><i class="material-icons">block</i></button>` : '—'}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `;

                document.getElementById('stf-logs-table').innerHTML = `
                    <div class="tug-table-wrap" style="max-height:360px;overflow:auto;">
                        <table class="tug-table adm-table">
                            <thead><tr><th>Time</th><th>Actor</th><th>Action &amp; Target</th></tr></thead>
                            <tbody>
                                ${logs.slice(0, 40).map(l => `
                                    <tr>
                                        <td class="tug-mono" style="font-size:0.7rem;">${AdminApp.fmtDateTime(l.created_at)}</td>
                                        <td>${AdminApp.esc(l.actor_email || l.email || 'System')}</td>
                                        <td><span class="tug-badge">${AdminApp.esc(l.action)}</span><div class="adm-row-sub">${AdminApp.esc(l.target_type || '')} ${l.target_id ? '#' + l.target_id : ''}</div></td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `;

                document.querySelectorAll('[data-role-user]').forEach(sel => sel.addEventListener('change', async () => {
                    try {
                        await API.updateStaffRole(sel.dataset.roleUser, { role: sel.value });
                        PortalShell.toast('Role updated & old tokens invalidated.', 'success');
                        await this.loadData();
                    } catch (err) { PortalShell.toast(err.message, 'error'); await this.loadData(); }
                }));

                document.querySelectorAll('[data-status-user]').forEach(chk => chk.addEventListener('change', async () => {
                    try {
                        await API.updateStaffRole(chk.dataset.statusUser, { status: chk.checked ? 'active' : 'inactive' });
                        PortalShell.toast('Account status updated.', 'success');
                    } catch (err) { PortalShell.toast(err.message, 'error'); chk.checked = !chk.checked; }
                }));

                document.querySelectorAll('[data-rev-code]').forEach(btn => btn.addEventListener('click', async () => {
                    await API.revokeInviteCode(btn.dataset.revCode);
                    PortalShell.toast('Invite code revoked.', 'warn');
                    await this.loadData();
                }));

                const totalDemo = Number(demoRes.total_demo || 0);
                const badgeEl = document.getElementById('demo-total-badge');
                if (badgeEl) badgeEl.textContent = `${totalDemo} Demo`;
                const sumEl = document.getElementById('stf-demo-summary');
                if (sumEl && demoRes.tables) {
                    const activeTables = Object.entries(demoRes.tables).filter(([, v]) => v.demo > 0);
                    sumEl.innerHTML = activeTables.length === 0
                        ? '<span class="tug-badge tug-badge-success">0 Demo Records</span>'
                        : activeTables.map(([k, v]) => `<span class="tug-badge">${AdminApp.esc(k)}: ${v.demo}/${v.total}</span>`).join('');
                }
                const mailEl = document.getElementById('stf-email-logs-table');
                if (mailEl) {
                    const mails = mailRes.logs || [];
                    mailEl.innerHTML = mails.length === 0
                        ? AdminApp.emptyState('mail', 'No emails logged yet.')
                        : `<div class="tug-table-wrap" style="max-height:240px;overflow:auto;"><table class="tug-table adm-table"><thead><tr><th>Time</th><th>To</th><th>Subject</th><th>Mode</th><th>Preview</th></tr></thead><tbody>${mails.slice(0, 20).map(m => `<tr><td class="tug-mono" style="font-size:0.7rem;">${AdminApp.fmtDateTime(m.created_at)}</td><td>${AdminApp.esc(m.recipient)}</td><td>${AdminApp.esc(m.subject)}</td><td><span class="tug-badge">${AdminApp.esc(m.delivery_mode)}</span></td><td style="font-size:0.74rem;">${AdminApp.esc(m.body_preview || '')}</td></tr>`).join('')}</tbody></table></div>`;
                }
            } catch (err) { PortalShell.toast(err.message, 'error'); }
        }
    };

    AdminApp.registerModule('staff', StaffSecurityView);
})();
