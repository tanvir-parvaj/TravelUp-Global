/**
 * TravelUp Global — Page 6: Unified Payments & Finance Reconciliation Ledger
 */
(function () {
    'use strict';

    const state = {
        channelFilter: 'all',
        search: '',
        transactions: [],
        summary: {}
    };

    const FinanceView = {
        async render(container) {
            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title">
                            <span>Finance</span>
                            <span class="tug-badge tug-badge-success">NBR Tax</span>
                        </h1>
                    </div>
                    <div class="adm-head-actions">
                        <button type="button" class="tug-btn tug-btn-sm" id="fin-csv-btn"><i class="material-icons" style="font-size:16px;">download</i> CSV</button>
                        <button type="button" class="tug-btn tug-btn-sm" onclick="window.print()"><i class="material-icons" style="font-size:16px;">print</i> Print</button>
                    </div>
                </div>
                <div id="fin-kpis" class="adm-kpi-grid"></div>
                <div class="adm-search-shell">
                    <div class="adm-search-input-wrap">
                        <i class="material-icons">search</i>
                        <input type="text" id="fin-search-inp" value="${AdminApp.esc(state.search)}" aria-label="Search">
                    </div>
                    <div class="adm-filter-pills" id="fin-filter-pills">
                        ${['all', 'package', 'custom_trip', 'corporate'].map(c => `
                            <button type="button" class="adm-filter-pill ${c === state.channelFilter ? 'active' : ''}" data-fin-src="${c}">
                                ${c === 'all' ? 'All' : c === 'custom_trip' ? 'Custom Trip' : c.charAt(0).toUpperCase() + c.slice(1)}
                            </button>
                        `).join('')}
                    </div>
                    <span class="tug-badge" id="fin-cnt">0 Records</span>
                </div>
                <div class="tug-card">
                    <div id="fin-table-wrap"></div>
                </div>
            `;

            document.getElementById('fin-search-inp').addEventListener('input', e => {
                state.search = e.target.value.trim().toLowerCase();
                this.paint();
            });
            container.querySelectorAll('[data-fin-src]').forEach(btn => btn.addEventListener('click', () => {
                state.channelFilter = btn.dataset.finSrc;
                this.render(container);
            }));

            document.getElementById('fin-csv-btn').addEventListener('click', () => this.exportCsv());
            await this.loadData();
        },

        async loadData() {
            try {
                const res = await API.getFinanceTransactions();
                state.summary = res.summary || {};
                state.transactions = res.transactions || [];
                this.paint();
            } catch (err) { PortalShell.toast(err.message, 'error'); }
        },

        paint() {
            const s = state.summary;
            document.getElementById('fin-kpis').innerHTML = `
                <div class="adm-kpi-card"><div class="adm-kpi-top"><div><div class="tug-kpi-label">Collected</div><div class="adm-kpi-val">${AdminApp.fmtTaka(s.total_collected)}</div></div><div class="tug-kpi-icon"><i class="material-icons">account_balance</i></div></div><div class="adm-kpi-foot"><span class="tug-badge tug-badge-success">Verified</span><span class="adm-kpi-sub-line">${s.total_transactions || 0}</span></div></div>
                <div class="adm-kpi-card"><div class="adm-kpi-top"><div><div class="tug-kpi-label">Pending</div><div class="adm-kpi-val">${AdminApp.fmtTaka(s.pending_collection)}</div></div><div class="tug-kpi-icon"><i class="material-icons">hourglass_top</i></div></div><div class="adm-kpi-foot"><span class="tug-badge tug-badge-warn">Awaiting</span></div></div>
                <div class="adm-kpi-card"><div class="adm-kpi-top"><div><div class="tug-kpi-label">15% VAT</div><div class="adm-kpi-val">${AdminApp.fmtTaka(s.estimated_vat_15)}</div></div><div class="tug-kpi-icon"><i class="material-icons">receipt_long</i></div></div><div class="adm-kpi-foot"><span class="tug-badge tug-badge-info">Mushak-6.3</span></div></div>
                <div class="adm-kpi-card"><div class="adm-kpi-top"><div><div class="tug-kpi-label">Refunded</div><div class="adm-kpi-val">${AdminApp.fmtTaka(s.refunded_volume)}</div></div><div class="tug-kpi-icon"><i class="material-icons">assignment_return</i></div></div><div class="adm-kpi-foot"><span class="tug-badge tug-badge-danger">Reversal</span></div></div>
            `;

            const q = state.search;
            const list = state.transactions.filter(t => {
                if (state.channelFilter !== 'all' && t.source !== state.channelFilter) return false;
                if (!q) return true;
                return `${t.ref_code || ''} ${t.customer_name || ''} ${t.customer_email || ''} ${t.method || ''}`.toLowerCase().includes(q);
            });

            document.getElementById('fin-cnt').textContent = `${list.length} Entries`;
            const wrap = document.getElementById('fin-table-wrap');
            if (list.length === 0) {
                wrap.innerHTML = AdminApp.emptyState('receipt_long', 'No financial entries match this channel filter.');
                return;
            }

            wrap.innerHTML = `
                <div class="tug-table-wrap">
                    <table class="tug-table adm-table">
                        <thead><tr><th>Ref &amp; Date</th><th>Channel</th><th>Customer / Org</th><th>Gross (BDT)</th><th>VAT 15%</th><th>Status</th><th style="text-align:right;">Reconcile</th></tr></thead>
                        <tbody>
                            ${list.map(r => `
                                <tr>
                                    <td><div class="adm-row-title tug-mono">${AdminApp.esc(r.ref_code)}</div><div class="adm-row-sub">${AdminApp.fmtDate(r.created_at)}</div></td>
                                    <td><span class="tug-badge">${AdminApp.esc(r.source)}</span><div class="adm-row-sub">${AdminApp.esc(r.method || '')}</div></td>
                                    <td><div class="adm-row-title">${AdminApp.esc(r.customer_name || 'Guest')}</div><div class="adm-row-sub">${AdminApp.esc(r.customer_email || '')}</div></td>
                                    <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(r.amount)}</td>
                                    <td class="tug-mono">${AdminApp.fmtTaka(r.vat_15)}</td>
                                    <td>${AdminApp.badge(r.payment_status || r.status)}</td>
                                    <td>
                                        <div class="adm-actions-cell">
                                            ${r.payment_status !== 'paid' ? `<button type="button" class="tug-btn tug-btn-sm" data-mark-paid="${AdminApp.esc(r.source)}:${r.id}">Verify Paid</button>` : ''}
                                            ${r.payment_status !== 'refunded' ? `<button type="button" class="adm-icon-btn danger" title="Mark Refunded" data-mark-ref="${AdminApp.esc(r.source)}:${r.id}"><i class="material-icons">undo</i></button>` : ''}
                                        </div>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;

            wrap.querySelectorAll('[data-mark-paid]').forEach(btn => btn.addEventListener('click', async () => {
                const [source, id] = btn.dataset.markPaid.split(':');
                await API.updateFinancePayment(source, id, { payment_status: 'paid', status: 'confirmed' });
                PortalShell.toast('Payment verified.', 'success');
                await this.loadData();
            }));
            wrap.querySelectorAll('[data-mark-ref]').forEach(btn => btn.addEventListener('click', async () => {
                const [source, id] = btn.dataset.markRef.split(':');
                await API.updateFinancePayment(source, id, { payment_status: 'refunded', status: 'cancelled' });
                PortalShell.toast('Marked as refunded.', 'warn');
                await this.loadData();
            }));
        },

        exportCsv() {
            const headers = ['Ref', 'Source', 'Customer', 'Method', 'GrossBDT', 'VAT15', 'Status', 'Date'];
            const rows = state.transactions.map(r => [r.ref_code, r.source, `"${(r.customer_name || '').replace(/"/g, '""')}"`, r.method, r.amount, r.vat_15, r.payment_status || r.status, r.created_at]);
            const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
            a.download = `TravelUp_Finance_${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
        }
    };

    AdminApp.registerModule('finance', FinanceView);
})();
