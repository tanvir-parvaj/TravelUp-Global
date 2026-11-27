/**
 * TravelUp Global — Dashboard Overview Module
 * 100% Live Hostinger MySQL KPIs, 8-Domain Health Grid, Dynamic Trajectory & Channel Share
 * Zero fake SVG numbers, zero hardcoded demo rows, zero wrapping pill issues.
 */
(function () {
    'use strict';

    let currentRange = 'all';

    function renderLineChart(timeline, emptyMsg) {
        if (!Array.isArray(timeline) || timeline.length === 0) {
            return `<div class="tug-empty" style="padding:40px 12px;">${AdminApp.esc(emptyMsg)}</div>`;
        }
        // If only 1 bucket exists, pad gracefully with a zero baseline point so curve renders cleanly
        const ptsData = timeline.length === 1
            ? [{ date: 'Prior', revenue: 0, count: 0 }, timeline[0]]
            : timeline;

        const w = 640, h = 190, padL = 44, padR = 16, padT = 16, padB = 28;
        const innerW = w - padL - padR;
        const innerH = h - padT - padB;
        const maxRev = Math.max(1000, ...ptsData.map(p => Number(p.revenue) || 0));
        const maxCnt = Math.max(1, ...ptsData.map(p => Number(p.count) || 0));

        const xAt = (i) => padL + (i / Math.max(1, ptsData.length - 1)) * innerW;
        const yRev = (v) => padT + innerH - ((Number(v) || 0) / maxRev) * innerH;
        const yCnt = (c) => padT + innerH - ((Number(c) || 0) / maxCnt) * (innerH * 0.72);

        const revCoords = ptsData.map((p, i) => `${xAt(i).toFixed(1)},${yRev(p.revenue).toFixed(1)}`);
        const cntCoords = ptsData.map((p, i) => `${xAt(i).toFixed(1)},${yCnt(p.count).toFixed(1)}`);
        const areaPath = `M ${xAt(0).toFixed(1)},${(padT + innerH).toFixed(1)} L ${revCoords.join(' L ')} L ${xAt(ptsData.length - 1).toFixed(1)},${(padT + innerH).toFixed(1)} Z`;

        const labelIndices = ptsData.length <= 5
            ? ptsData.map((_, i) => i)
            : [0, Math.floor(ptsData.length / 2), ptsData.length - 1];

        return `
            <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;max-height:215px;overflow:visible;" role="img" aria-label="Revenue and booking trajectory">
                <defs>
                    <linearGradient id="admRevFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="var(--tug-primary)" stop-opacity="0.28"/>
                        <stop offset="100%" stop-color="var(--tug-primary)" stop-opacity="0.01"/>
                    </linearGradient>
                </defs>
                ${[0, 0.5, 1].map(f => {
                    const y = (padT + innerH * (1 - f)).toFixed(1);
                    const lbl = Math.round((maxRev * f) / 1000);
                    return `
                        <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="var(--tug-border)" stroke-dasharray="3 3"/>
                        <text x="${padL - 6}" y="${Number(y) + 3}" text-anchor="end" fill="var(--tug-faint)" font-size="10">${lbl}k</text>
                    `;
                }).join('')}
                <path d="${areaPath}" fill="url(#admRevFill)"/>
                <polyline points="${revCoords.join(' ')}" fill="none" stroke="var(--tug-primary)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
                <polyline points="${cntCoords.join(' ')}" fill="none" stroke="var(--tug-info)" stroke-width="2" stroke-dasharray="4 3" stroke-linecap="round" stroke-linejoin="round"/>
                ${ptsData.map((p, i) => `
                    <circle cx="${xAt(i).toFixed(1)}" cy="${yRev(p.revenue).toFixed(1)}" r="3.5" fill="var(--tug-primary)" stroke="var(--tug-card)" stroke-width="1.5">
                        <title>${AdminApp.esc(p.date)}: ${AdminApp.fmtTaka(p.revenue)} (${p.count} orders)</title>
                    </circle>
                `).join('')}
                ${labelIndices.map(i => `
                    <text x="${xAt(i).toFixed(1)}" y="${h - 6}" text-anchor="middle" fill="var(--tug-muted)" font-size="10">${AdminApp.esc(ptsData[i].date.slice(5))}</text>
                `).join('')}
            </svg>
        `;
    }

    function renderDonut(channels) {
        const list = Array.isArray(channels) ? channels : [];
        const total = list.reduce((s, c) => s + (Number(c.count) || 0), 0);
        const colors = ['#5BCFC5', '#38BDF8', '#A855F7', '#F59E0B'];
        const r = 46, c = 2 * Math.PI * r;
        let offset = 0;

        const segments = total > 0 ? list.map((item, idx) => {
            const pct = (Number(item.count) || 0) / total;
            const len = pct * c;
            const seg = `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${colors[idx % colors.length]}" stroke-width="14" stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 60 60)"/>`;
            offset += len;
            return seg;
        }).join('') : `<circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--tug-border-strong)" stroke-width="14"/>`;

        return `
            <div class="adm-donut-wrap">
                <svg width="120" height="120" viewBox="0 0 120 120" style="flex-shrink:0;">
                    <circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--tug-subtle)" stroke-width="14"/>
                    ${segments}
                    <text x="60" y="57" text-anchor="middle" fill="var(--tug-heading)" font-size="18" font-weight="800">${total}</text>
                    <text x="60" y="72" text-anchor="middle" fill="var(--tug-muted)" font-size="9" font-weight="700">ORDERS</text>
                </svg>
                <div class="adm-donut-list">
                    ${list.map((item, idx) => {
                        const pct = total > 0 ? Math.round(((Number(item.count) || 0) / total) * 100) : 0;
                        return `
                            <div class="adm-donut-item">
                                <span style="display:flex;align-items:center;gap:7px;min-width:0;">
                                    <span class="adm-dot" style="background:${colors[idx % colors.length]};"></span>
                                    <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${AdminApp.esc(item.label)}</span>
                                </span>
                                <span class="tug-mono" style="font-weight:700;color:var(--tug-heading);white-space:nowrap;">${item.count} (${pct}%)</span>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    function openDomainTarget(domainKey) {
        if (domainKey === 'transit') {
            AdminApp.navigate('travel-planner', { tab: 'fleet' });
        } else if (domainKey === 'packages_b2b') {
            AdminApp.navigate('packages');
        } else {
            AdminApp.navigate('tour-planner', { domain: domainKey });
        }
    }

    const DashboardView = {
        async render(container) {
            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title">
                            <span>Executive Overview</span>
                            <span class="tug-badge tug-badge-success">Live MySQL</span>
                        </h1>
                        <p class="adm-page-sub">Real-time bookings, multi-modal fleet supply, curated services, and operational queues.</p>
                    </div>
                    <div class="adm-head-actions">
                        <div class="adm-seg" id="dash-range-seg">
                            ${['today', '7d', '30d', '90d', 'all'].map(r => `
                                <button type="button" class="adm-seg-btn ${r === currentRange ? 'active' : ''}" data-range="${r}">
                                    ${r === 'today' ? 'Today' : r === 'all' ? 'All Time' : r.toUpperCase()}
                                </button>
                            `).join('')}
                        </div>
                        <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" onclick="AdminApp.navigate('travel-planner', { tab: 'fleet', openNew: true })">
                            <i class="material-icons" style="font-size:16px;">add</i> Transit Vehicle
                        </button>
                        <button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.navigate('tour-planner', { openNew: true })">
                            <i class="material-icons" style="font-size:16px;">explore</i> Tour Service
                        </button>
                    </div>
                </div>

                <div id="dash-kpis" class="adm-kpi-grid"></div>
                <div id="dash-domains" class="adm-domain-grid"></div>

                <div class="adm-analytics-grid">
                    <div class="tug-card" style="margin-bottom:0;">
                        <div class="tug-card-head" style="margin-bottom:10px;padding-bottom:10px;">
                            <div>
                                <h2 class="tug-card-title">Revenue &amp; Booking Trajectory</h2>
                                <p class="tug-card-sub" id="dash-chart-sub">Aggregated across confirmed package &amp; custom trip orders</p>
                            </div>
                            <div class="adm-legend-row">
                                <span class="adm-legend-chip"><span class="adm-dot" style="background:var(--tug-primary);"></span>Revenue (BDT)</span>
                                <span class="adm-legend-chip"><span class="adm-dot" style="background:var(--tug-info);"></span>Orders</span>
                            </div>
                        </div>
                        <div id="dash-line-chart" class="adm-chart-area"></div>
                        <div id="dash-stat-strip" class="adm-stat-strip"></div>
                    </div>

                    <div class="tug-card" style="margin-bottom:0;">
                        <div class="tug-card-head" style="margin-bottom:10px;padding-bottom:10px;">
                            <div>
                                <h2 class="tug-card-title">Booking Channel Share</h2>
                                <p class="tug-card-sub">Live distribution by product engine</p>
                            </div>
                        </div>
                        <div id="dash-donut-wrap"></div>
                    </div>
                </div>

                <div class="adm-split-2">
                    <div class="tug-card" style="margin-bottom:0;">
                        <div class="tug-card-head">
                            <div>
                                <h2 class="tug-card-title">Latest Bookings &amp; Custom Trips</h2>
                                <p class="tug-card-sub">Direct live feed from packages &amp; 360° planner</p>
                            </div>
                            <button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.navigate('bookings')">Manage All</button>
                        </div>
                        <div id="dash-recent-feed"></div>
                    </div>

                    <div class="tug-card" style="margin-bottom:0;">
                        <div class="tug-card-head">
                            <div>
                                <h2 class="tug-card-title">Top Corridors &amp; Ops Queues</h2>
                                <p class="tug-card-sub">Most requested routes and items needing attention</p>
                            </div>
                            <button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.navigate('bookings', { tab: 'alerts' })">Alerts</button>
                        </div>
                        <div id="dash-corridors-ops"></div>
                    </div>
                </div>
            `;

            container.querySelectorAll('#dash-range-seg [data-range]').forEach(btn => {
                btn.addEventListener('click', () => {
                    currentRange = btn.dataset.range;
                    this.render(container);
                });
            });

            await this.loadData();
        },

        async loadData() {
            try {
                const [metricsRes, domainsRes, analyticsRes] = await Promise.all([
                    API.getAdminMetrics(),
                    API.getDomains(),
                    API.getAdminAnalytics(currentRange)
                ]);

                const m = metricsRes.metrics || {};
                const domains = domainsRes.domains || [];
                const a = analyticsRes || {};
                const k = a.kpis || {};
                const canSeeFinance = ['super_admin', 'finance_officer'].includes(AdminApp.role);
                const canSeeUsers = AdminApp.role === 'super_admin';

                const kpiEl = document.getElementById('dash-kpis');
                if (kpiEl) {
                    const revCard = canSeeFinance ? `
                        <div class="adm-kpi-card">
                            <div class="adm-kpi-top">
                                <div>
                                    <div class="tug-kpi-label">Confirmed Revenue</div>
                                    <div class="adm-kpi-val">${AdminApp.fmtTaka(m.total_revenue_bdt)}</div>
                                </div>
                                <div class="tug-kpi-icon"><i class="material-icons">payments</i></div>
                            </div>
                            <div class="adm-kpi-foot">
                                <span class="tug-badge tug-badge-success">Live DB</span>
                                <span class="adm-kpi-sub-line">${AdminApp.fmtTaka(m.pending_revenue_bdt)} pending</span>
                            </div>
                        </div>
                    ` : `
                        <div class="adm-kpi-card">
                            <div class="adm-kpi-top">
                                <div>
                                    <div class="tug-kpi-label">Tour Packages</div>
                                    <div class="adm-kpi-val">${m.total_packages || 0}</div>
                                </div>
                                <div class="tug-kpi-icon"><i class="material-icons">card_travel</i></div>
                            </div>
                            <div class="adm-kpi-foot">
                                <span class="tug-badge tug-badge-primary">Catalog</span>
                                <span class="adm-kpi-sub-line">${m.total_domains || 8} active domains</span>
                            </div>
                        </div>
                    `;

                    const usersCard = canSeeUsers ? `
                        <div class="adm-kpi-card">
                            <div class="adm-kpi-top">
                                <div>
                                    <div class="tug-kpi-label">Platform Users</div>
                                    <div class="adm-kpi-val">${(m.total_customers || 0) + (m.total_partners || 0) + (m.total_staff || 0) + (m.total_corporate_users || 0)}</div>
                                </div>
                                <div class="tug-kpi-icon"><i class="material-icons">group</i></div>
                            </div>
                            <div class="adm-kpi-foot">
                                <span class="tug-badge tug-badge-info">RBAC</span>
                                <span class="adm-kpi-sub-line">${m.total_customers || 0} Travelers &bull; ${m.total_partners || 0} Partners &bull; ${m.total_staff || 0} Staff</span>
                            </div>
                        </div>
                    ` : `
                        <div class="adm-kpi-card">
                            <div class="adm-kpi-top">
                                <div>
                                    <div class="tug-kpi-label">Corporate B2B Quotes</div>
                                    <div class="adm-kpi-val">${m.total_corporate_quotes || 0}</div>
                                </div>
                                <div class="tug-kpi-icon"><i class="material-icons">business</i></div>
                            </div>
                            <div class="adm-kpi-foot">
                                <span class="tug-badge tug-badge-info">B2B</span>
                                <span class="adm-kpi-sub-line">Active enterprise pipeline</span>
                            </div>
                        </div>
                    `;

                    kpiEl.innerHTML = `
                        ${revCard}
                        <div class="adm-kpi-card">
                            <div class="adm-kpi-top">
                                <div>
                                    <div class="tug-kpi-label">Bookings &amp; Custom Trips</div>
                                    <div class="adm-kpi-val">${m.total_bookings || 0}</div>
                                </div>
                                <div class="tug-kpi-icon"><i class="material-icons">confirmation_number</i></div>
                            </div>
                            <div class="adm-kpi-foot">
                                <span class="tug-badge tug-badge-info">Synced</span>
                                <span class="adm-kpi-sub-line">${m.package_bookings_count || 0} Pkg &bull; ${m.custom_trips_count || 0} Custom Trips</span>
                            </div>
                        </div>
                        <div class="adm-kpi-card">
                            <div class="adm-kpi-top">
                                <div>
                                    <div class="tug-kpi-label">Active Supply Network</div>
                                    <div class="adm-kpi-val">${m.total_operators || 0} Ops / ${m.total_vehicles || 0} Transit</div>
                                </div>
                                <div class="tug-kpi-icon"><i class="material-icons">directions_bus</i></div>
                            </div>
                            <div class="adm-kpi-foot">
                                <span class="tug-badge tug-badge-primary">Fleet</span>
                                <span class="adm-kpi-sub-line">${m.hotels_master_count || 0} Hotels &bull; ${m.flights_count || 0} Flights</span>
                            </div>
                        </div>
                        ${usersCard}
                    `;
                }

                // 8-Domain Grid (Live SQL Counts — zero truncation & zero fake zeroes)
                const domEl = document.getElementById('dash-domains');
                if (domEl) {
                    domEl.innerHTML = domains.map(d => {
                        const totalItems = Number(d.item_count || 0);
                        const catalogExtra = Number(d.catalog_count || 0);
                        const subCount = (d.subcategories || []).length;
                        const detailText = catalogExtra > 0
                            ? `${totalItems} active &bull; ${catalogExtra} master`
                            : `${totalItems} active &bull; ${subCount} sub`;
                        return `
                            <button type="button" class="adm-domain-card" data-domain-jump="${AdminApp.esc(d.domain_key)}">
                                <div class="adm-domain-icon">
                                    <i class="material-icons" style="font-size:20px;">${AdminApp.esc(d.icon || 'category')}</i>
                                </div>
                                <div class="adm-domain-meta">
                                    <div class="adm-domain-name">${AdminApp.esc(d.name)}</div>
                                    <div class="adm-domain-stats">${detailText}</div>
                                </div>
                            </button>
                        `;
                    }).join('');
                    domEl.querySelectorAll('[data-domain-jump]').forEach(btn => {
                        btn.addEventListener('click', () => openDomainTarget(btn.dataset.domainJump));
                    });
                }

                // Line Chart & Real Bottom Strip
                const chartEl = document.getElementById('dash-line-chart');
                if (chartEl) {
                    chartEl.innerHTML = renderLineChart(a.timeline || [], `No confirmed bookings or custom trips recorded in selected range (${currentRange}).`);
                }

                const stripEl = document.getElementById('dash-stat-strip');
                if (stripEl) {
                    const ops = a.ops_attention || {};
                    const alertCnt = (ops.active_alerts || []).length;
                    stripEl.innerHTML = `
                        <div>
                            <div class="adm-stat-mini-label">Peak Daily Revenue</div>
                            <div class="adm-stat-mini-val">${k.peak_day_date ? `${AdminApp.fmtTaka(k.peak_daily_revenue)}` : '৳ 0'}</div>
                        </div>
                        <div>
                            <div class="adm-stat-mini-label">Average Order Value</div>
                            <div class="adm-stat-mini-val">${AdminApp.fmtTaka(k.average_order_value || 0)}</div>
                        </div>
                        <div>
                            <div class="adm-stat-mini-label">Confirmation Rate</div>
                            <div class="adm-stat-mini-val">${k.confirmation_rate || 0}%</div>
                        </div>
                        <div>
                            <div class="adm-stat-mini-label">Active Weather Alerts</div>
                            <div class="adm-stat-mini-val" style="color:${alertCnt > 0 ? 'var(--tug-warn)' : 'var(--tug-success)'};">${alertCnt} Live</div>
                        </div>
                    `;
                }

                // Channel Donut
                const donutEl = document.getElementById('dash-donut-wrap');
                if (donutEl) {
                    donutEl.innerHTML = renderDonut(a.channel_share || []);
                }

                // Recent Activity Table
                const feedEl = document.getElementById('dash-recent-feed');
                const feed = a.recent_activity || [];
                if (feedEl) {
                    if (feed.length === 0) {
                        feedEl.innerHTML = AdminApp.emptyState('receipt_long', 'No bookings or custom trips recorded in MySQL yet.');
                    } else {
                        feedEl.innerHTML = `
                            <div class="tug-table-wrap">
                                <table class="tug-table adm-table">
                                    <thead>
                                        <tr>
                                            <th>Reference</th>
                                            <th>Customer</th>
                                            <th>Amount</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${feed.map(r => `
                                            <tr>
                                                <td>
                                                    <div class="adm-row-title tug-mono">${AdminApp.esc(r.ref_code)}</div>
                                                    <div class="adm-row-sub">${AdminApp.esc(r.channel === 'custom_trip' ? 'Custom 360°' : 'Package')} &bull; ${AdminApp.fmtDate(r.created_at)}</div>
                                                </td>
                                                <td>
                                                    <div>${AdminApp.esc(r.customer_name)}</div>
                                                    <div class="adm-row-sub">${AdminApp.esc(r.route_label)}</div>
                                                </td>
                                                <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(r.amount_bdt)}</td>
                                                <td>${AdminApp.badge(r.status)}</td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                        `;
                    }
                }

                // Top Corridors & Operational Attention Queues
                const corrEl = document.getElementById('dash-corridors-ops');
                if (corrEl) {
                    const corridors = a.top_corridors || [];
                    const ops = a.ops_attention || {};
                    const maxCorr = Math.max(1, ...corridors.map(c => c.count));

                    const queueBadges = `
                        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
                            <button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.navigate('travel-planner', { tab: 'operators' })">
                                Pending Operators <span class="tug-badge ${ops.pending_operators ? 'tug-badge-warn' : ''}">${ops.pending_operators || 0}</span>
                            </button>
                            <button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.navigate('bookings', { tab: 'leads' })">
                                New Leads <span class="tug-badge ${ops.new_leads ? 'tug-badge-info' : ''}">${ops.new_leads || 0}</span>
                            </button>
                            <button type="button" class="tug-btn tug-btn-sm" onclick="AdminApp.navigate('bookings', { tab: 'visas' })">
                                Visa Queue <span class="tug-badge ${ops.pending_visas ? 'tug-badge-warn' : ''}">${ops.pending_visas || 0}</span>
                            </button>
                        </div>
                    `;

                    const barsHtml = corridors.length === 0
                        ? AdminApp.emptyState('route', 'No route volume in selected range.')
                        : corridors.map(c => {
                            const wPct = Math.round((c.count / maxCorr) * 100);
                            return `
                                <div style="margin-bottom:10px;">
                                    <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:4px;">
                                        <span style="font-weight:600;color:var(--tug-heading);">${AdminApp.esc(c.label)}</span>
                                        <span class="tug-mono" style="color:var(--tug-muted);">${c.count} orders &bull; ${AdminApp.fmtTaka(c.revenue)}</span>
                                    </div>
                                    <div style="height:6px;border-radius:9999px;background:var(--tug-subtle);overflow:hidden;">
                                        <div style="height:100%;width:${wPct}%;background:var(--tug-primary);border-radius:9999px;"></div>
                                    </div>
                                </div>
                            `;
                        }).join('');

                    corrEl.innerHTML = queueBadges + barsHtml;
                }
            } catch (err) {
                PortalShell.toast(err.message || 'Failed to load dashboard data.', 'error');
            }
        }
    };

    AdminApp.registerModule('dashboard', DashboardView);
})();
