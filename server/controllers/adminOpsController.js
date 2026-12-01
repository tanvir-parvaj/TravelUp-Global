/**
 * TravelUp Global — Extended Admin Operations, Analytics, Unified Resources & Finance Controller
 * Clean declarative resource descriptors + real SQL analytics (Zero static mock numbers)
 */
const { pool } = require('../config/db');
const { normalizeRole, logSecurityAudit, getClientIp } = require('../utils/security');
const { cascadeDeleteVehicles, cascadeDeleteInventory, cascadeDeletePackages, cascadeDeleteDestinations } = require('../utils/cascadeDelete');

const RESOURCE_CONFIG = {
    destinations: {
        table: 'destinations',
        order: 'id DESC',
        searchCols: ['name_en', 'slug', 'city', 'country', 'category'],
        fields: [
            'name_en', 'name_bn', 'slug', 'country', 'city', 'category', 'travel_type',
            'division_state', 'price_bdt', 'price_usd', 'image_url', 'rating',
            'short_desc_en', 'description_en', 'best_time_en', 'average_duration',
            'is_featured', 'is_popular', 'is_active', 'status'
        ]
    },
    hotels: {
        table: 'hotels',
        order: 'id DESC',
        searchCols: ['name_en', 'hotel_code', 'hotel_type', 'city', 'area_name'],
        fields: [
            'destination_id', 'hotel_code', 'name_en', 'name_bn', 'star_rating', 'hotel_type',
            'area_name', 'city', 'country', 'address', 'phone', 'email', 'cover_image',
            'tier', 'base_price', 'selling_price', 'short_desc_en', 'description_en', 'is_active', 'status'
        ]
    },
    hotel_rooms: {
        table: 'hotel_rooms',
        order: 'id DESC',
        searchCols: ['room_name_en', 'room_type'],
        fields: ['hotel_id', 'room_name_en', 'room_type', 'capacity_adults', 'capacity_children', 'image_url']
    },
    restaurants: {
        table: 'restaurants',
        order: 'id DESC',
        searchCols: ['name_en', 'cuisine_type', 'restaurant_type', 'address'],
        fields: [
            'destination_id', 'restaurant_code', 'name_en', 'name_bn', 'cuisine_type', 'restaurant_type',
            'price_level', 'is_halal', 'is_vegetarian', 'is_vegan', 'is_family_friendly',
            'opening_hours', 'address', 'phone', 'image_url', 'rating', 'short_desc_en', 'description_en',
            'is_active', 'status'
        ]
    },
    foods: {
        table: 'foods',
        order: 'id DESC',
        searchCols: ['name_en', 'local_name', 'category', 'cuisine'],
        fields: [
            'destination_id', 'food_code', 'name_en', 'name_bn', 'local_name', 'category', 'cuisine',
            'is_halal', 'is_vegetarian', 'spicy_level', 'price_range', 'where_to_find',
            'description_en', 'image_url', 'status'
        ]
    },
    activities: {
        table: 'activities',
        order: 'id DESC',
        searchCols: ['name_en', 'category', 'operator_name'],
        fields: [
            'destination_id', 'activity_code', 'name_en', 'name_bn', 'category', 'duration_hours',
            'duration', 'difficulty_level', 'min_age', 'price_bdt', 'price_usd', 'price_type',
            'min_participants', 'max_participants', 'is_guide_included', 'is_pickup_available',
            'operator_name', 'image_url', 'short_desc_en', 'description_en', 'is_active', 'status'
        ]
    },
    attractions: {
        table: 'attractions',
        order: 'id DESC',
        searchCols: ['name_en', 'category', 'address'],
        fields: [
            'destination_id', 'attraction_code', 'name_en', 'name_bn', 'category', 'distance_km',
            'travel_time_min', 'entry_fee_bdt', 'entry_fee_usd', 'opening_hours', 'best_time',
            'recommended_duration', 'is_family_friendly', 'is_wheelchair_friendly',
            'address', 'highlights', 'image_url', 'rating', 'short_desc_en', 'description_en', 'status'
        ]
    },
    guides: {
        table: 'tour_guides',
        order: 'id DESC',
        searchCols: ['name', 'full_name', 'specialization', 'languages'],
        fields: [
            'destination_id', 'guide_code', 'name', 'full_name', 'languages', 'specialization',
            'experience_years', 'certification', 'daily_rate', 'hourly_rate', 'availability_status',
            'contact_phone', 'phone', 'contact_email', 'rating', 'profile_photo', 'bio', 'status'
        ]
    },
    flights: {
        table: 'flights',
        order: 'id DESC',
        searchCols: ['flight_code', 'airline_name', 'origin_city', 'destination_city'],
        fields: [
            'flight_code', 'airline_name', 'airline_code', 'flight_type', 'origin_city', 'destination_city',
            'departure_time', 'arrival_time', 'duration', 'cabin_class', 'base_price', 'selling_price',
            'currency', 'baggage_allowance', 'status'
        ]
    },
    transportation: {
        table: 'transportation',
        order: 'id DESC',
        searchCols: ['title_en', 'provider_name', 'origin', 'destination'],
        fields: [
            'destination_id', 'service_code', 'title_en', 'title_bn', 'vehicle_type', 'service_type',
            'city', 'country', 'capacity_passengers', 'base_price', 'selling_price', 'provider_name',
            'route_name', 'origin', 'destination', 'duration', 'class_type', 'baggage_allowance',
            'image_url', 'is_active', 'status'
        ]
    },
    addons: {
        table: 'package_addons',
        order: 'id DESC',
        searchCols: ['addon_title_en', 'description'],
        fields: ['package_id', 'addon_title_en', 'addon_title_bn', 'description', 'price', 'is_active']
    },
    coupons: {
        table: 'coupons',
        order: 'id DESC',
        searchCols: ['code', 'title'],
        fields: [
            'code', 'title', 'discount_type', 'discount_value', 'min_booking_amount',
            'max_discount_amount', 'travel_type', 'valid_until', 'usage_limit', 'used_count', 'status'
        ]
    }
};

function sanitizeRecordPayload(cfg, body = {}, isUpdate = false) {
    const cols = [];
    const vals = [];
    for (const field of cfg.fields) {
        if (Object.prototype.hasOwnProperty.call(body, field) && body[field] !== undefined) {
            cols.push(field);
            let v = body[field];
            if (v === '' && (field.endsWith('_id') || field.endsWith('_price') || field.endsWith('_bdt') || field.endsWith('_usd') || field.endsWith('_date') || field === 'valid_until' || field === 'rating' || field.startsWith('min_') || field.startsWith('max_') || field.endsWith('_limit') || field.endsWith('_years') || field.endsWith('_hours'))) {
                v = null;
            }
            if (field === 'code' && typeof v === 'string') v = v.trim().toUpperCase();
            vals.push(v);
        }
    }
    if (!isUpdate && cfg.table === 'tour_guides' && !cols.includes('full_name') && body.name) {
        cols.push('full_name');
        vals.push(body.name);
    }
    if (!isUpdate && cfg.table === 'destinations' && !cols.includes('slug') && body.name_en) {
        cols.push('slug');
        vals.push(String(body.name_en).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
    }
    return { cols, vals };
}

/**
 * 1. Real SQL Analytics Endpoint (Replaces all static fake dashboard charts & mock tables)
 */
exports.getAnalytics = async (req, res) => {
    try {
        const range = String(req.query.range || '30d').toLowerCase();
        let dateCondition = '1=1';
        let daysLimit = null;
        if (range === 'today') {
            dateCondition = 'DATE(created_at) = CURDATE()';
        } else if (range === '7d') {
            daysLimit = 7;
            dateCondition = 'created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)';
        } else if (range === '30d') {
            daysLimit = 30;
            dateCondition = 'created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)';
        } else if (range === '90d') {
            daysLimit = 90;
            dateCondition = 'created_at >= DATE_SUB(NOW(), INTERVAL 90 DAY)';
        }

        const [bkRows] = await pool.query(`
            SELECT b.id, b.booking_ref, b.total_price, b.status, b.payment_status, b.created_at,
                   COALESCE(d.name_en, p.title_en, 'Package Booking') AS target_label,
                   u.name AS customer_name
            FROM bookings b
            LEFT JOIN destinations d ON b.destination_id = d.id
            LEFT JOIN packages p ON b.package_id = p.id
            LEFT JOIN users u ON b.user_id = u.id
            WHERE ${dateCondition.replace(/created_at/g, 'b.created_at')}
            ORDER BY b.created_at ASC
        `);

        const [tpRows] = await pool.query(`
            SELECT t.id, t.trip_code, t.grand_total, t.status, t.payment_status, t.payment_method,
                   t.origin_upazila, t.destination_slug, t.lead_name, t.created_at
            FROM tour_planner_trips t
            WHERE ${dateCondition.replace(/created_at/g, 't.created_at')}
            ORDER BY t.created_at ASC
        `);

        const [corpRows] = await pool.query(`
            SELECT id, quotation_ref, company_name, destination, grand_total_bdt, status, created_at
            FROM corporate_quotations
            WHERE ${dateCondition}
            ORDER BY created_at ASC
        `);

        // Compute real aggregates
        const dayMap = new Map();
        const addBucket = (dt, rev, count) => {
            const key = dt ? new Date(dt).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
            if (!dayMap.has(key)) dayMap.set(key, { date: key, revenue: 0, count: 0 });
            const cur = dayMap.get(key);
            cur.revenue += rev;
            cur.count += count;
        };

        let pkgRev = 0, pkgPending = 0, pkgPaidCount = 0;
        let tripRev = 0, tripPending = 0, tripPaidCount = 0;
        let corpRev = 0;
        const statusCounts = { confirmed: 0, pending: 0, cancelled: 0, other: 0 };
        const destStats = new Map();

        const trackDest = (label, rev) => {
            const key = String(label || 'Bangladesh Route').trim() || 'Other';
            if (!destStats.has(key)) destStats.set(key, { label: key, count: 0, revenue: 0 });
            const d = destStats.get(key);
            d.count += 1;
            d.revenue += rev;
        };

        bkRows.forEach(r => {
            const amt = parseFloat(r.total_price) || 0;
            const st = String(r.status || 'pending').toLowerCase();
            if (st === 'confirmed') {
                pkgRev += amt;
                pkgPaidCount += 1;
                statusCounts.confirmed += 1;
                addBucket(r.created_at, amt, 1);
            } else if (st === 'pending') {
                pkgPending += amt;
                statusCounts.pending += 1;
                addBucket(r.created_at, 0, 1);
            } else if (st === 'cancelled') {
                statusCounts.cancelled += 1;
            } else {
                statusCounts.other += 1;
            }
            trackDest(r.target_label, st === 'confirmed' ? amt : 0);
        });

        tpRows.forEach(t => {
            const amt = parseFloat(t.grand_total) || 0;
            const st = String(t.status || 'pending').toLowerCase();
            if (st === 'confirmed') {
                tripRev += amt;
                tripPaidCount += 1;
                statusCounts.confirmed += 1;
                addBucket(t.created_at, amt, 1);
            } else if (st === 'pending' || st === 'saved') {
                tripPending += amt;
                statusCounts.pending += 1;
                addBucket(t.created_at, 0, 1);
            } else if (st === 'cancelled') {
                statusCounts.cancelled += 1;
            } else {
                statusCounts.other += 1;
            }
            const routeLabel = t.origin_upazila ? `${t.origin_upazila} -> ${t.destination_slug}` : t.destination_slug;
            trackDest(routeLabel, st === 'confirmed' ? amt : 0);
        });

        corpRows.forEach(c => {
            const amt = parseFloat(c.grand_total_bdt) || 0;
            if (c.status === 'approved' || c.status === 'invoiced') {
                corpRev += amt;
                addBucket(c.created_at, amt, 1);
            }
        });

        const timeline = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
        let peakDay = null;
        timeline.forEach(b => {
            if (!peakDay || b.revenue > peakDay.revenue) peakDay = b;
        });

        const totalConfirmed = pkgRev + tripRev + corpRev;
        const confirmedOrdersCount = pkgPaidCount + tripPaidCount + corpRows.filter(c => c.status === 'approved' || c.status === 'invoiced').length;
        const totalOrders = bkRows.length + tpRows.length + corpRows.length;

        // Latest merged activity feed (top 8 from DB regardless of range filter so feed is never empty if older)
        const [recentBk] = await pool.query(`
            SELECT 'package_booking' AS channel, b.id, b.booking_ref AS ref_code,
                   COALESCE(u.name, 'Guest Customer') AS customer_name,
                   COALESCE(d.name_en, p.title_en, 'Package') AS route_label,
                   b.total_price AS amount_bdt, b.status, b.payment_status, b.created_at
            FROM bookings b
            LEFT JOIN users u ON b.user_id = u.id
            LEFT JOIN destinations d ON b.destination_id = d.id
            LEFT JOIN packages p ON b.package_id = p.id
            ORDER BY b.id DESC LIMIT 6
        `);
        const [recentTp] = await pool.query(`
            SELECT 'custom_trip' AS channel, id, trip_code AS ref_code,
                   COALESCE(lead_name, 'Custom Traveler') AS customer_name,
                   CONCAT(COALESCE(origin_upazila, 'Origin'), ' -> ', COALESCE(destination_slug, 'Dest')) AS route_label,
                   grand_total AS amount_bdt, status, payment_status, created_at
            FROM tour_planner_trips
            ORDER BY id DESC LIMIT 6
        `);
        const recentFeed = [...recentBk, ...recentTp]
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
            .slice(0, 8);

        // Operational queues & active alerts
        const [activeAlerts] = await pool.query(
            `SELECT a.id, a.title_en, a.severity, a.message_en, a.created_at, d.name_en AS destination_name
             FROM travel_alerts a LEFT JOIN destinations d ON a.destination_id = d.id
             WHERE a.is_active = 1 ORDER BY a.id DESC LIMIT 5`
        );
        const [[pendingOps]] = await pool.query(`SELECT COUNT(*) AS cnt FROM transit_operators WHERE status = 'pending'`);
        const [[newLeads]] = await pool.query(`SELECT COUNT(*) AS cnt FROM leads WHERE status = 'new'`);
        const [[pendingVisas]] = await pool.query(`SELECT COUNT(*) AS cnt FROM visa_applications WHERE status IN ('pending','submitted','processing')`);

        const topCorridors = Array.from(destStats.values())
            .sort((a, b) => b.count - a.count || b.revenue - a.revenue)
            .slice(0, 6);

        return res.json({
            success: true,
            range,
            days_window: daysLimit,
            kpis: {
                confirmed_revenue_bdt: totalConfirmed,
                pending_revenue_bdt: pkgPending + tripPending,
                total_orders: totalOrders,
                package_bookings_count: bkRows.length,
                custom_trips_count: tpRows.length,
                corporate_quotes_count: corpRows.length,
                average_order_value: confirmedOrdersCount > 0 ? Math.round(totalConfirmed / confirmedOrdersCount) : 0,
                confirmation_rate: totalOrders > 0 ? Math.round((statusCounts.confirmed / totalOrders) * 100) : 0,
                peak_daily_revenue: peakDay ? peakDay.revenue : 0,
                peak_day_date: peakDay ? peakDay.date : null
            },
            timeline,
            channel_share: [
                { key: 'packages', label: 'Package Bookings', count: bkRows.length, revenue: pkgRev },
                { key: 'custom_trips', label: 'Custom 360° Trips', count: tpRows.length, revenue: tripRev },
                { key: 'corporate', label: 'Corporate B2B', count: corpRows.length, revenue: corpRev }
            ],
            status_counts: statusCounts,
            top_corridors: topCorridors,
            recent_activity: recentFeed,
            ops_attention: {
                active_alerts: activeAlerts,
                pending_operators: Number(pendingOps.cnt || 0),
                new_leads: Number(newLeads.cnt || 0),
                pending_visas: Number(pendingVisas.cnt || 0)
            }
        });
    } catch (err) {
        console.error('getAnalytics error:', err);
        return res.status(500).json({ success: false, message: 'Failed to load analytics', error: err.message });
    }
};

/**
 * 2. Unified Parameterized CRUD across Dedicated MySQL Service & Catalog Tables
 */
exports.listResource = async (req, res) => {
    try {
        const key = String(req.params.resource || '').toLowerCase();
        const cfg = RESOURCE_CONFIG[key];
        if (!cfg) return res.status(404).json({ success: false, message: `Unknown catalog resource '${key}'.` });

        const search = String(req.query.search || '').trim();
        let sql = `SELECT * FROM \`${cfg.table}\``;
        const params = [];
        if (search && cfg.searchCols.length > 0) {
            const likes = cfg.searchCols.map(c => `\`${c}\` LIKE ?`).join(' OR ');
            sql += ` WHERE (${likes})`;
            cfg.searchCols.forEach(() => params.push(`%${search}%`));
        }
        sql += ` ORDER BY ${cfg.order} LIMIT 200`;
        const [rows] = await pool.query(sql, params);
        return res.json({ success: true, resource: key, count: rows.length, rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load resource', error: err.message });
    }
};

exports.createResource = async (req, res) => {
    try {
        const key = String(req.params.resource || '').toLowerCase();
        const cfg = RESOURCE_CONFIG[key];
        if (!cfg) return res.status(404).json({ success: false, message: `Unknown catalog resource '${key}'.` });

        const { cols, vals } = sanitizeRecordPayload(cfg, req.body, false);
        if (cols.length === 0) return res.status(400).json({ success: false, message: 'No valid fields provided.' });

        const placeholders = cols.map(() => '?').join(', ');
        const colNames = cols.map(c => `\`${c}\``).join(', ');
        const [ins] = await pool.query(`INSERT INTO \`${cfg.table}\` (${colNames}) VALUES (${placeholders})`, vals);

        await logSecurityAudit(pool, {
            userId: req.user.id, email: req.user.email, role: req.user.role,
            action: `RESOURCE_CREATE_${key.toUpperCase()}`, targetType: cfg.table, targetId: ins.insertId, ip: getClientIp(req)
        });

        return res.status(201).json({ success: true, message: `${key} item created in MySQL.`, id: ins.insertId });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to create resource', error: err.message });
    }
};

exports.updateResource = async (req, res) => {
    try {
        const key = String(req.params.resource || '').toLowerCase();
        const { id } = req.params;
        const cfg = RESOURCE_CONFIG[key];
        if (!cfg) return res.status(404).json({ success: false, message: `Unknown catalog resource '${key}'.` });

        const { cols, vals } = sanitizeRecordPayload(cfg, req.body, true);
        if (cols.length === 0) return res.status(400).json({ success: false, message: 'No editable fields provided.' });

        const setClause = cols.map(c => `\`${c}\` = ?`).join(', ');
        await pool.query(`UPDATE \`${cfg.table}\` SET ${setClause} WHERE id = ?`, [...vals, id]);

        await logSecurityAudit(pool, {
            userId: req.user.id, email: req.user.email, role: req.user.role,
            action: `RESOURCE_UPDATE_${key.toUpperCase()}`, targetType: cfg.table, targetId: id, ip: getClientIp(req)
        });

        return res.json({ success: true, message: `${key} record #${id} updated.` });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update resource', error: err.message });
    }
};

exports.deleteResource = async (req, res) => {
    let conn;
    try {
        const key = String(req.params.resource || '').toLowerCase();
        const { id } = req.params;
        const cfg = RESOURCE_CONFIG[key];
        if (!cfg) return res.status(404).json({ success: false, message: `Unknown catalog resource '${key}'.` });

        if (key === 'destinations') {
            conn = await pool.getConnection();
            await conn.beginTransaction();
            await cascadeDeleteDestinations(conn, [id]);
            await conn.commit();
        } else {
            await pool.query(`DELETE FROM \`${cfg.table}\` WHERE id = ?`, [id]);
        }
        return res.json({ success: true, message: `${key} record deleted.` });
    } catch (err) {
        if (conn) await conn.rollback().catch(() => {});
        return res.status(500).json({ success: false, message: 'Failed to delete resource', error: err.message });
    } finally {
        if (conn) conn.release();
    }
};

/**
 * 3. Unified Bookings & Operations Center (Trips, Split-Bills, Corporate, Visas, Leads, Reviews, Alerts)
 */
exports.getCustomTrips = async (req, res) => {
    try {
        await pool.query('DELETE FROM tour_planner_seat_holds WHERE held_until < NOW()');
        const [trips] = await pool.query('SELECT * FROM tour_planner_trips ORDER BY id DESC LIMIT 120');
        const [holds] = await pool.query("SELECT * FROM tour_planner_seat_holds WHERE status = 'held' ORDER BY id DESC LIMIT 50");
        return res.json({ success: true, trips, active_holds: holds });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load custom trips', error: err.message });
    }
};

exports.updateCustomTripStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, payment_status } = req.body || {};
        await pool.query(
            `UPDATE tour_planner_trips SET
                status = COALESCE(?, status),
                payment_status = COALESCE(?, payment_status)
             WHERE id = ?`,
            [status || null, payment_status || null, id]
        );
        return res.json({ success: true, message: 'Custom trip updated.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update custom trip', error: err.message });
    }
};

exports.getSplitBillsAdmin = async (req, res) => {
    try {
        const [groups] = await pool.query(`
            SELECT g.*, u.name AS owner_name, u.email AS owner_email,
                   (SELECT COUNT(*) FROM split_bill_members m WHERE m.group_id = g.id AND m.paid = 1) AS paid_members,
                   (SELECT COUNT(*) FROM split_bill_members m WHERE m.group_id = g.id) AS total_members
            FROM split_bill_groups g
            LEFT JOIN users u ON g.owner_user_id = u.id
            ORDER BY g.id DESC LIMIT 80
        `);
        return res.json({ success: true, groups });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load split-bill groups', error: err.message });
    }
};

exports.getQuotationsAdmin = async (req, res) => {
    try {
        const [quotations] = await pool.query('SELECT * FROM corporate_quotations ORDER BY id DESC LIMIT 100');
        return res.json({ success: true, quotations });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load quotations', error: err.message });
    }
};

exports.updateQuotationAdmin = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, discount_percent } = req.body || {};
        if (discount_percent !== undefined) {
            const [[q]] = await pool.query('SELECT gross_subtotal FROM corporate_quotations WHERE id = ?', [id]);
            if (q) {
                const sub = parseFloat(q.gross_subtotal) || 0;
                const dPct = Math.max(0, Math.min(40, parseInt(discount_percent, 10) || 0));
                const dAmt = Math.round((sub * dPct) / 100);
                const net = sub - dAmt;
                const vat = Math.round(net * 0.15);
                const ait = Math.round(net * 0.05);
                const grand = net + vat + ait;
                await pool.query(
                    `UPDATE corporate_quotations SET discount_percent = ?, discount_amount = ?, net_taxable_base = ?, vat_amount = ?, ait_amount = ?, grand_total_bdt = ?, status = COALESCE(?, status) WHERE id = ?`,
                    [dPct, dAmt, net, vat, ait, grand, status || null, id]
                );
                return res.json({ success: true, message: 'Quotation recalculated and updated.' });
            }
        }
        await pool.query('UPDATE corporate_quotations SET status = COALESCE(?, status) WHERE id = ?', [status || null, id]);
        return res.json({ success: true, message: 'Corporate quotation status updated.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update quotation', error: err.message });
    }
};

exports.getVisasAdmin = async (req, res) => {
    try {
        const [visas] = await pool.query('SELECT * FROM visa_applications ORDER BY id DESC LIMIT 100');
        return res.json({ success: true, visas });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load visas', error: err.message });
    }
};

exports.updateVisaStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, notes } = req.body || {};
        await pool.query('UPDATE visa_applications SET status = COALESCE(?, status), notes = COALESCE(?, notes) WHERE id = ?', [status || null, notes || null, id]);
        return res.json({ success: true, message: 'Visa application updated.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update visa status', error: err.message });
    }
};

exports.getLeadsAndReviews = async (req, res) => {
    try {
        const [leads] = await pool.query('SELECT * FROM leads ORDER BY id DESC LIMIT 100');
        const [reviews] = await pool.query(`
            SELECT r.*, u.name AS customer_name, u.email AS customer_email, d.name_en AS destination_name
            FROM reviews r
            LEFT JOIN users u ON r.user_id = u.id
            LEFT JOIN destinations d ON r.destination_id = d.id
            ORDER BY r.id DESC LIMIT 100
        `);
        return res.json({ success: true, leads, reviews });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load leads & reviews', error: err.message });
    }
};

exports.updateLeadStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, notes } = req.body || {};
        await pool.query('UPDATE leads SET status = COALESCE(?, status), notes = COALESCE(?, notes) WHERE id = ?', [status || null, notes || null, id]);
        return res.json({ success: true, message: 'Lead updated.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update lead', error: err.message });
    }
};

exports.deleteReview = async (req, res) => {
    try {
        await pool.query('DELETE FROM reviews WHERE id = ?', [req.params.id]);
        return res.json({ success: true, message: 'Review removed.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to remove review', error: err.message });
    }
};

exports.getAllAlertsAdmin = async (req, res) => {
    try {
        const [alerts] = await pool.query(`
            SELECT a.*, d.name_en AS destination_name
            FROM travel_alerts a LEFT JOIN destinations d ON a.destination_id = d.id
            ORDER BY a.id DESC LIMIT 50
        `);
        return res.json({ success: true, alerts });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load alerts', error: err.message });
    }
};

exports.toggleAlertStatus = async (req, res) => {
    try {
        await pool.query('UPDATE travel_alerts SET is_active = 1 - is_active WHERE id = ?', [req.params.id]);
        return res.json({ success: true, message: 'Travel alert status toggled.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to toggle alert', error: err.message });
    }
};

/**
 * 4. Unified Multi-Channel Finance Reconciliation Ledger + NBR VAT/AIT Summary
 */
exports.getUnifiedFinance = async (req, res) => {
    try {
        const [bkRows] = await pool.query(`
            SELECT 'package' AS source, b.id, b.booking_ref AS ref_code, b.total_price AS amount,
                   b.currency, b.status, b.payment_status, 'Gateway' AS method,
                   b.created_at, u.name AS customer_name, u.email AS customer_email
            FROM bookings b LEFT JOIN users u ON b.user_id = u.id
            ORDER BY b.id DESC LIMIT 100
        `);
        const [tpRows] = await pool.query(`
            SELECT 'custom_trip' AS source, t.id, t.trip_code AS ref_code, t.grand_total AS amount,
                   'BDT' AS currency, t.status, t.payment_status, COALESCE(t.payment_method, 'bKash') AS method,
                   t.created_at, COALESCE(t.lead_name, 'Traveler') AS customer_name, t.lead_email AS customer_email
            FROM tour_planner_trips t
            ORDER BY t.id DESC LIMIT 100
        `);
        const [corpRows] = await pool.query(`
            SELECT 'corporate' AS source, c.id, c.quotation_ref AS ref_code, c.grand_total_bdt AS amount,
                   'BDT' AS currency, c.status,
                   CASE WHEN c.status = 'invoiced' THEN 'paid' ELSE 'unpaid' END AS payment_status,
                   'Corporate Invoice' AS method, c.created_at, c.company_name AS customer_name, c.email AS customer_email
            FROM corporate_quotations c
            WHERE c.status IN ('approved', 'invoiced')
            ORDER BY c.id DESC LIMIT 50
        `);

        const ledger = [...bkRows, ...tpRows, ...corpRows]
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
            .map(row => {
                const gross = parseFloat(row.amount) || 0;
                const vat15 = Math.round(gross * 0.15);
                const ait5 = Math.round(gross * 0.05);
                return { ...row, amount: gross, vat_15: vat15, ait_5: ait5 };
            });

        const totalCollected = ledger
            .filter(r => r.status === 'confirmed' || r.payment_status === 'paid' || r.status === 'invoiced')
            .reduce((s, r) => s + r.amount, 0);
        const pendingCollection = ledger
            .filter(r => (r.status === 'pending' || r.status === 'saved' || r.status === 'approved') && r.payment_status !== 'paid')
            .reduce((s, r) => s + r.amount, 0);
        const refundedVolume = ledger
            .filter(r => r.payment_status === 'refunded' || r.status === 'cancelled')
            .reduce((s, r) => s + r.amount, 0);
        const estimatedVat15 = Math.round(totalCollected * 0.15);

        return res.json({
            success: true,
            summary: {
                total_collected: totalCollected,
                pending_collection: pendingCollection,
                refunded_volume: refundedVolume,
                estimated_vat_15: estimatedVat15,
                total_transactions: ledger.length
            },
            transactions: ledger
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to build unified finance ledger', error: err.message });
    }
};

exports.markPaymentStatus = async (req, res) => {
    try {
        const { source, id } = req.params;
        const { payment_status, status } = req.body || {};
        if (source === 'package') {
            await pool.query(
                `UPDATE bookings SET payment_status = COALESCE(?, payment_status), status = COALESCE(?, status) WHERE id = ?`,
                [payment_status || null, status || null, id]
            );
        } else if (source === 'custom_trip') {
            await pool.query(
                `UPDATE tour_planner_trips SET payment_status = COALESCE(?, payment_status), status = COALESCE(?, status) WHERE id = ?`,
                [payment_status || null, status || null, id]
            );
        } else if (source === 'corporate') {
            const mapped = payment_status === 'paid' ? 'invoiced' : (status || 'approved');
            await pool.query(`UPDATE corporate_quotations SET status = ? WHERE id = ?`, [mapped, id]);
        } else {
            return res.status(400).json({ success: false, message: 'Invalid ledger source.' });
        }

        await logSecurityAudit(pool, {
            userId: req.user.id, email: req.user.email, role: req.user.role,
            action: 'FINANCE_PAYMENT_UPDATED', targetType: source, targetId: id, ip: getClientIp(req),
            metadata: { payment_status, status }
        });
        return res.json({ success: true, message: 'Ledger record updated.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update payment ledger', error: err.message });
    }
};

/**
 * 5. Multi-Select Bulk Delete & Demo Data Purge Engine
 */
const BULK_DELETE_TABLES = {
    transit_vehicles: 'transit_vehicles',
    transit_operators: 'transit_operators',
    transit_routes: 'transit_routes',
    tour_planner_inventory: 'tour_planner_inventory',
    packages: 'packages',
    addons: 'package_addons',
    coupons: 'coupons',
    destinations: 'destinations',
    hotels: 'hotels',
    restaurants: 'restaurants',
    foods: 'foods',
    activities: 'activities',
    attractions: 'attractions',
    guides: 'tour_guides',
    flights: 'flights',
    transportation: 'transportation',
    bookings: 'bookings',
    custom_trips: 'tour_planner_trips',
    corporate_quotations: 'corporate_quotations',
    alerts: 'travel_alerts',
    blogs: 'blogs',
    users: 'users'
};

exports.bulkDeleteRecords = async (req, res) => {
    try {
        const resource = String((req.body && req.body.resource) || '').toLowerCase();
        const rawIds = Array.isArray(req.body && req.body.ids) ? req.body.ids : [];
        const ids = rawIds.map(x => parseInt(x, 10)).filter(n => Number.isInteger(n) && n > 0);

        const table = BULK_DELETE_TABLES[resource];
        if (!table) {
            return res.status(400).json({ success: false, message: `Unsupported bulk resource '${resource}'.` });
        }
        if (ids.length === 0) {
            return res.status(400).json({ success: false, message: 'Select at least one record ID.' });
        }

        const role = normalizeRole(req.user.role);
        if (['users', 'bookings', 'custom_trips', 'corporate_quotations'].includes(resource) && role !== 'super_admin' && role !== 'ops_manager') {
            return res.status(403).json({ success: false, message: 'Higher privilege required to delete transactional or user records.' });
        }

        let deleted = 0;
        if (['transit_vehicles', 'tour_planner_inventory', 'packages', 'destinations'].includes(resource)) {
            const conn = await pool.getConnection();
            try {
                await conn.beginTransaction();
                if (resource === 'transit_vehicles') deleted = await cascadeDeleteVehicles(conn, ids);
                else if (resource === 'tour_planner_inventory') deleted = await cascadeDeleteInventory(conn, ids);
                else if (resource === 'packages') deleted = await cascadeDeletePackages(conn, ids);
                else if (resource === 'destinations') deleted = await cascadeDeleteDestinations(conn, ids);
                await conn.commit();
            } catch (txErr) {
                await conn.rollback().catch(() => {});
                throw txErr;
            } finally {
                conn.release();
            }
        } else {
            const placeholders = ids.map(() => '?').join(', ');
            let sql = `DELETE FROM \`${table}\` WHERE id IN (${placeholders})`;
            const params = [...ids];
            if (resource === 'users') {
                sql += ` AND id != ? AND role NOT IN ('admin', 'superadmin', 'super_admin')`;
                params.push(req.user.id);
            }

            const [result] = await pool.query(sql, params);
            deleted = result.affectedRows || 0;
        }
        await logSecurityAudit(pool, {
            userId: req.user.id, email: req.user.email, role: req.user.role,
            action: `BULK_DELETE_${resource.toUpperCase()}`, targetType: table,
            ip: getClientIp(req), metadata: { count: deleted, ids: ids.slice(0, 20) }
        });

        return res.json({
            success: true,
            deleted,
            message: `Deleted ${deleted} record(s) from ${resource}.`
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Bulk delete failed (record may be linked)', error: err.message });
    }
};

exports.getDemoSummary = async (req, res) => {
    try {
        const keys = Object.keys(BULK_DELETE_TABLES);
        const counts = {};
        let totalDemo = 0;
        for (const k of keys) {
            const tbl = BULK_DELETE_TABLES[k];
            const [[row]] = await pool.query(`SELECT COUNT(*) AS total, COALESCE(SUM(is_demo), 0) AS demo FROM \`${tbl}\``);
            const demoNum = Number(row.demo || 0);
            counts[k] = { total: Number(row.total || 0), demo: demoNum };
            totalDemo += demoNum;
        }
        return res.json({ success: true, total_demo: totalDemo, tables: counts });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to inspect demo data', error: err.message });
    }
};

exports.purgeDemoData = async (req, res) => {
    try {
        const target = String((req.body && req.body.resource) || 'all').toLowerCase();
        // Ordered leaf-to-parent so FK constraints never block purge
        const orderedKeys = target === 'all'
            ? [
                'corporate_quotations', 'custom_trips', 'bookings', 'travel_alerts', 'blogs',
                'addons', 'coupons', 'packages', 'tour_planner_inventory',
                'transit_routes', 'transit_vehicles', 'flights', 'transportation',
                'hotels', 'restaurants', 'foods', 'activities', 'attractions', 'guides',
                'destinations', 'transit_operators', 'users'
              ]
            : (BULK_DELETE_TABLES[target] ? [target] : []);

        if (orderedKeys.length === 0) {
            return res.status(400).json({ success: false, message: 'Invalid purge target.' });
        }

        const removed = {};
        let totalRemoved = 0;
        for (const k of orderedKeys) {
            const tbl = BULK_DELETE_TABLES[k];
            let sql = `DELETE FROM \`${tbl}\` WHERE is_demo = 1`;
            const params = [];
            if (k === 'users') {
                sql += ` AND id != ? AND role NOT IN ('admin', 'superadmin', 'super_admin')`;
                params.push(req.user.id);
            }
            const [resDel] = await pool.query(sql, params);
            if (resDel.affectedRows > 0) {
                removed[k] = resDel.affectedRows;
                totalRemoved += resDel.affectedRows;
            }
        }

        await logSecurityAudit(pool, {
            userId: req.user.id, email: req.user.email, role: req.user.role,
            action: 'DEMO_DATA_PURGED', targetType: target,
            ip: getClientIp(req), metadata: { totalRemoved, removed }
        });

        return res.json({
            success: true,
            total_removed: totalRemoved,
            removed,
            message: totalRemoved > 0
                ? `Removed ${totalRemoved} demo record(s) cleanly.`
                : 'No remaining demo records found.'
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to purge demo data', error: err.message });
    }
};

exports.getEmailLogsAdmin = async (req, res) => {
    try {
        const [logs] = await pool.query('SELECT * FROM email_logs ORDER BY id DESC LIMIT 60');
        return res.json({ success: true, logs });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load email logs', error: err.message });
    }
};
