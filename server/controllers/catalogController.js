const { pool } = require('../config/db');
const { normalizeRole, logSecurityAudit, getClientIp } = require('../utils/security');
const { expandSlugAliases, normalizeSlug } = require('../utils/slugs');
const { cascadeDeleteVehicles } = require('../utils/cascadeDelete');

// 1. Get Canonical 8 Domains + Subcategories + Live Dual-Table Counts
exports.getDomains = async (req, res) => {
    try {
        const [cats] = await pool.query('SELECT * FROM catalog_categories ORDER BY sort_order ASC, id ASC');
        const [subs] = await pool.query('SELECT * FROM catalog_subcategories ORDER BY id ASC');
        const [invCounts] = await pool.query(
            'SELECT domain_key, COUNT(*) AS cnt FROM tour_planner_inventory WHERE is_active = 1 GROUP BY domain_key'
        );
        const [[vehRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM transit_vehicles WHERE is_active = 1');
        const [[flightRow]] = await pool.query("SELECT COUNT(*) AS cnt FROM flights WHERE status = 'active'");
        const [[transRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM transportation WHERE is_active = 1');
        const [[hotelRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM hotels WHERE is_active = 1');
        const [[restRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM restaurants WHERE is_active = 1');
        const [[actRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM activities WHERE is_active = 1');
        const [[attRow]] = await pool.query("SELECT COUNT(*) AS cnt FROM attractions WHERE (status IS NULL OR status = 'active')");
        const [[guideRow]] = await pool.query("SELECT COUNT(*) AS cnt FROM tour_guides WHERE status = 'active'");
        const [[pkgRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM packages WHERE is_active = 1');
        const [[addonRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM package_addons WHERE is_active = 1');
        const [[couponRow]] = await pool.query("SELECT COUNT(*) AS cnt FROM coupons WHERE status = 'active'");

        const invMap = Object.fromEntries(invCounts.map(r => [r.domain_key, Number(r.cnt)]));
        const masterMap = {
            transit: Number(vehRow.cnt || 0) + Number(flightRow.cnt || 0) + Number(transRow.cnt || 0),
            accommodation: Number(hotelRow.cnt || 0),
            dining: Number(restRow.cnt || 0),
            activities: Number(actRow.cnt || 0),
            attractions: Number(attRow.cnt || 0),
            guide_support: Number(guideRow.cnt || 0),
            cargo_logistics: 0,
            packages_b2b: Number(pkgRow.cnt || 0) + Number(addonRow.cnt || 0) + Number(couponRow.cnt || 0)
        };

        const domains = cats.map(c => {
            const plannerCount = invMap[c.domain_key] || 0;
            const catalogCount = masterMap[c.domain_key] || 0;
            const itemCount = c.domain_key === 'transit'
                ? plannerCount + Number(vehRow.cnt || 0)
                : c.domain_key === 'packages_b2b'
                    ? plannerCount + catalogCount
                    : plannerCount;
            return {
                ...c,
                inventory_count: plannerCount,
                catalog_count: catalogCount,
                item_count: itemCount,
                total_supply: plannerCount + catalogCount,
                subcategories: subs.filter(s => s.domain_key === c.domain_key)
            };
        });

        return res.json({ success: true, domains });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load catalog domains', error: err.message });
    }
};

// 2. Create / Toggle Domain Category (Catalog Staff)
exports.upsertDomain = async (req, res) => {
    try {
        const { domain_key, name, subtitle, badge_type = 'Service', icon = 'category', image_url, is_active = 1 } = req.body || {};
        if (!domain_key || !name) {
            return res.status(400).json({ success: false, message: 'domain_key and name are required.' });
        }
        await pool.query(
            `INSERT INTO catalog_categories (domain_key, name, subtitle, badge_type, icon, image_url, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                name = VALUES(name), subtitle = VALUES(subtitle), badge_type = VALUES(badge_type),
                icon = VALUES(icon), image_url = COALESCE(VALUES(image_url), image_url), is_active = VALUES(is_active)`,
            [domain_key.trim().toLowerCase(), name.trim(), subtitle || null, badge_type, icon, image_url || null, is_active ? 1 : 0]
        );
        return res.json({ success: true, message: `Domain '${name}' saved.` });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to save domain', error: err.message });
    }
};

// 3. Get Operators (optionally filtered by domain or verification status)
exports.getOperators = async (req, res) => {
    try {
        const { domain_key, status } = req.query;
        let sql = 'SELECT * FROM transit_operators WHERE 1=1';
        const params = [];
        if (domain_key) {
            sql += ' AND domain_key = ?';
            params.push(domain_key);
        }
        if (status) {
            sql += ' AND status = ?';
            params.push(status);
        }
        sql += ' ORDER BY verified DESC, rating DESC, name ASC';
        const [rows] = await pool.query(sql, params);
        return res.json({ success: true, count: rows.length, operators: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load operators', error: err.message });
    }
};

// 4. Create Operator (Admin / Catalog Staff)
exports.createOperator = async (req, res) => {
    try {
        const { name, domain_key = 'transit', subcategory_slug = 'bus', logo_url, banner_url, contact_phone, contact_email, about } = req.body || {};
        if (!name) return res.status(400).json({ success: false, message: 'Operator name is required.' });

        const [ins] = await pool.query(
            `INSERT INTO transit_operators (name, domain_key, subcategory_slug, logo_url, banner_url, contact_phone, contact_email, about, verified, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'active')`,
            [name.trim(), domain_key, subcategory_slug, logo_url || null, banner_url || null, contact_phone || null, contact_email || null, about || null]
        );
        return res.status(201).json({ success: true, message: 'Operator created', id: ins.insertId });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to create operator', error: err.message });
    }
};

// 5. Update Operator Status (Verify / Suspend)
exports.updateOperatorStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status, verified } = req.body || {};
        await pool.query(
            `UPDATE transit_operators SET status = COALESCE(?, status), verified = COALESCE(?, verified) WHERE id = ?`,
            [status || null, verified !== undefined ? (verified ? 1 : 0) : null, id]
        );
        await logSecurityAudit(pool, {
            userId: req.user.id,
            email: req.user.email,
            role: req.user.role,
            action: 'OPERATOR_STATUS_UPDATED',
            targetType: 'transit_operator',
            targetId: id,
            ip: getClientIp(req),
            metadata: { status, verified }
        });
        return res.json({ success: true, message: 'Operator status updated.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update operator', error: err.message });
    }
};

function inferDefaultPricingMode(modeType, classType, fare) {
    const m = String(modeType || 'bus').toLowerCase();
    const cls = String(classType || '').toLowerCase();
    const numFare = parseFloat(fare) || 0;
    if (m === 'bus' || m === 'train' || m === 'flight') return 'per_seat';
    if (m === 'launch') return cls.includes('cabin') || cls.includes('suite') ? 'per_cabin' : 'per_seat';
    if (m === 'truck') return cls.includes('per kg') || cls.includes('parcel') ? 'per_kg' : 'per_vehicle';
    if (m === 'taxi' || m === 'microbus') return cls.includes('shared') || cls.includes('seat') ? 'per_seat' : 'per_vehicle';
    if (m === 'jeep') return (cls.includes('shared') || cls.includes('per seat') || (numFare > 0 && numFare <= 1200)) ? 'per_seat' : 'per_vehicle';
    if (m === 'cng') return (cls.includes('reserve') || cls.includes('full')) ? 'per_vehicle' : 'per_seat';
    return 'per_seat';
}

function formatVehicleRow(v) {
    let rawSeatMap = {};
    let stoppages = [];
    let stageFares = [];
    try { if (v.seat_map_json) rawSeatMap = JSON.parse(v.seat_map_json); } catch {}
    try { if (v.stoppages_json) stoppages = JSON.parse(v.stoppages_json); } catch {}
    try { if (v.stage_fares_json) stageFares = JSON.parse(v.stage_fares_json); } catch {}

    const pricingMode = (rawSeatMap && typeof rawSeatMap._pricingMode === 'string')
        ? rawSeatMap._pricingMode
        : inferDefaultPricingMode(v.mode_type, v.class_type, v.base_fare);
    const modeMeta = (rawSeatMap && rawSeatMap._meta && typeof rawSeatMap._meta === 'object') ? rawSeatMap._meta : {};

    const seatMap = {};
    Object.entries(rawSeatMap || {}).forEach(([k, val]) => {
        if (!k.startsWith('_')) seatMap[k] = val;
    });

    const seatValues = Object.values(seatMap);
    const femaleSeats = seatValues.filter(x => x === 'female').length;
    const vipSeats = seatValues.filter(x => x === 'vip').length;
    const blockedSeats = seatValues.filter(x => x === 'blocked').length;

    return {
        id: v.id,
        operator_id: v.operator_id,
        operator: v.operator_name,
        name: v.coach_name,
        regNo: v.reg_no || '',
        modeType: v.mode_type || 'bus',
        specs: v.class_type || 'AC Chair',
        categoryType: v.class_type || 'AC Chair',
        pricingMode,
        modeMeta,
        fare: parseFloat(v.base_fare) || 0,
        duration: v.duration || '8h 00m',
        originUpazila: v.origin_upazila || '',
        destUpazila: v.dest_upazila || '',
        from: v.origin_terminal,
        to: v.dest_terminal,
        depTime: v.dep_time || '',
        arrTime: v.arr_time || '',
        linkedDestination: v.linked_destination || '',
        photo: v.photo_url || 'images/operators/bus_ena_sleeper_exact.png',
        stoppages,
        stageFares,
        seatPlan: {
            preset: v.seat_preset || '2x2-40',
            totalSeats: Number(v.total_seats) || 40,
            availableSeats: Math.max(0, (Number(v.total_seats) || 40) - blockedSeats),
            femaleSeats,
            vipSeats,
            blockedSeats,
            pricingMode,
            modeMeta,
            seatMap
        },
        isActive: Boolean(v.is_active)
    };
}

// 6. Get Persistent Live Transit Fleet (Public for Tour & Travel Planners, or scoped for Partner)
exports.getLiveFleet = async (req, res) => {
    try {
        const { mode, destination, operator_id, include_inactive } = req.query;
        let sql = 'SELECT * FROM transit_vehicles WHERE 1=1';
        const params = [];

        if (include_inactive !== '1') {
            sql += ' AND is_active = 1';
        }
        if (mode && mode !== 'all') {
            sql += ' AND mode_type = ?';
            params.push(mode.toLowerCase());
        }
        if (destination && destination !== 'all') {
            const aliases = expandSlugAliases(destination);
            const placeholders = aliases.map(() => '?').join(', ');
            sql += ` AND (LOWER(linked_destination) IN (${placeholders}) OR linked_destination = "all" OR linked_destination IS NULL)`;
            params.push(...aliases);
        }
        if (operator_id) {
            sql += ' AND operator_id = ?';
            params.push(operator_id);
        }

        sql += ' ORDER BY id DESC';
        const [rows] = await pool.query(sql, params);
        return res.json({ success: true, count: rows.length, vehicles: rows.map(formatVehicleRow) });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load live fleet', error: err.message });
    }
};

// Shared Save Logic (Admin Catalog Staff OR Partner Owner for their own org)
async function saveVehicleInternal(req, res, existingId = null) {
    const conn = await pool.getConnection();
    try {
        const b = req.body || {};
        const role = normalizeRole(req.user.role);
        const isPartner = role === 'operator_owner' || role === 'operator_staff';

        let operatorId = b.operator_id || null;
        let operatorName = (b.operator || b.operator_name || '').trim();

        if (isPartner) {
            if (!req.user.organization_id && !req.user.organization) {
                return res.status(403).json({ success: false, message: 'Partner account is not linked to an operator organization.' });
            }
            operatorId = req.user.organization_id;
            operatorName = req.user.organization || operatorName;
        }

        if (!operatorName && operatorId) {
            const [[opRow]] = await conn.query('SELECT id, name FROM transit_operators WHERE id = ?', [operatorId]);
            if (opRow) operatorName = opRow.name;
        }
        if (!operatorId && operatorName) {
            const [opRows] = await conn.query('SELECT id FROM transit_operators WHERE LOWER(name) = LOWER(?) LIMIT 1', [operatorName]);
            if (opRows.length > 0) operatorId = opRows[0].id;
            else {
                const [newOp] = await conn.query(
                    `INSERT INTO transit_operators (name, domain_key, subcategory_slug, verified, status) VALUES (?, 'transit', 'bus', 1, 'active')`,
                    [operatorName]
                );
                operatorId = newOp.insertId;
            }
        }

        const coachName = (b.name || b.coach_name || '').trim();
        const originTerminal = (b.from || b.origin_terminal || '').trim();
        const destTerminal = (b.to || b.dest_terminal || '').trim();

        if (!coachName || !originTerminal || !destTerminal || !operatorName) {
            return res.status(400).json({ success: false, message: 'operator, coach name, origin terminal, and destination terminal are required.' });
        }

        const stoppages = Array.isArray(b.stoppages) ? b.stoppages : [];
        const stageFares = Array.isArray(b.stageFares) ? b.stageFares : [];
        const seatPlan = b.seatPlan && typeof b.seatPlan === 'object' ? b.seatPlan : { preset: '2x2-40', totalSeats: 40, seatMap: {} };
        const cleanSeatMap = {};
        Object.entries(seatPlan.seatMap || {}).forEach(([k, val]) => {
            if (!k.startsWith('_')) cleanSeatMap[k] = val;
        });
        const blockedCount = Object.values(cleanSeatMap).filter(v => v === 'blocked').length;
        const totalSeats = Number(seatPlan.totalSeats) || 40;
        const availableSeats = Math.max(0, totalSeats - blockedCount);

        let modeType = (b.modeType || b.mode_type || 'bus').toLowerCase();
        const specsLower = (b.specs || b.class_type || '').toLowerCase();
        if (!b.modeType && !b.mode_type) {
            if (specsLower.includes('train')) modeType = 'train';
            else if (specsLower.includes('flight') || specsLower.includes('air')) modeType = 'flight';
            else if (specsLower.includes('launch') || specsLower.includes('ship') || specsLower.includes('ferry')) modeType = 'launch';
            else if (specsLower.includes('jeep') || specsLower.includes('chander')) modeType = 'jeep';
            else if (specsLower.includes('micro') || specsLower.includes('hiace')) modeType = 'microbus';
            else if (specsLower.includes('truck') || specsLower.includes('cargo')) modeType = 'truck';
        }
        const resolvedPricingMode = b.pricingMode || seatPlan.pricingMode || inferDefaultPricingMode(modeType, b.specs || b.class_type, b.fare);
        const resolvedMeta = (b.modeMeta && typeof b.modeMeta === 'object') ? b.modeMeta : (seatPlan.modeMeta && typeof seatPlan.modeMeta === 'object' ? seatPlan.modeMeta : {});
        const seatMap = {
            ...cleanSeatMap,
            _pricingMode: resolvedPricingMode,
            _meta: resolvedMeta
        };
        const canonicalDest = b.linkedDestination ? normalizeSlug(b.linkedDestination) : 'all';

        await conn.beginTransaction();

        let vehId = existingId;
        if (existingId) {
            const [[existing]] = await conn.query('SELECT id, operator_id FROM transit_vehicles WHERE id = ? LIMIT 1', [existingId]);
            if (!existing) {
                await conn.rollback();
                return res.status(404).json({ success: false, message: 'Vehicle not found' });
            }
            if (isPartner && Number(existing.operator_id) !== Number(req.user.organization_id)) {
                await conn.rollback();
                return res.status(403).json({ success: false, message: 'Forbidden: You can only edit vehicles belonging to your own operator.' });
            }

            await conn.query(`
                UPDATE transit_vehicles SET
                    operator_id = ?, operator_name = ?, coach_name = ?, reg_no = ?, mode_type = ?, class_type = ?,
                    base_fare = ?, duration = ?, origin_upazila = ?, dest_upazila = ?, origin_terminal = ?, dest_terminal = ?,
                    dep_time = ?, arr_time = ?, linked_destination = ?, photo_url = ?, seat_preset = ?,
                    total_seats = ?, available_seats = ?, seat_map_json = ?, stoppages_json = ?, stage_fares_json = ?
                WHERE id = ?
            `, [
                operatorId, operatorName, coachName, b.regNo || null, modeType, b.specs || b.categoryType || 'AC Chair',
                parseFloat(b.fare) || 0, b.duration || '8h 00m', b.originUpazila || null, b.destUpazila || null,
                originTerminal, destTerminal, b.depTime || '10:30 PM', b.arrTime || '06:30 AM',
                canonicalDest, b.photo || 'images/operators/bus_ena_sleeper_exact.png',
                seatPlan.preset || '2x2-40', totalSeats, availableSeats, JSON.stringify(seatMap),
                JSON.stringify(stoppages), JSON.stringify(stageFares), existingId
            ]);
            await conn.query('DELETE FROM transit_stoppages WHERE vehicle_id = ?', [existingId]);
            await conn.query('DELETE FROM transit_stage_fares WHERE vehicle_id = ?', [existingId]);
            await conn.query('DELETE FROM transit_seats WHERE vehicle_id = ?', [existingId]);
        } else {
            const [ins] = await conn.query(`
                INSERT INTO transit_vehicles
                (operator_id, operator_name, coach_name, reg_no, mode_type, class_type, base_fare, duration,
                 origin_upazila, dest_upazila, origin_terminal, dest_terminal, dep_time, arr_time,
                 linked_destination, photo_url, seat_preset, total_seats, available_seats,
                 seat_map_json, stoppages_json, stage_fares_json, is_active, created_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            `, [
                operatorId, operatorName, coachName, b.regNo || null, modeType, b.specs || b.categoryType || 'AC Chair',
                parseFloat(b.fare) || 0, b.duration || '8h 00m', b.originUpazila || null, b.destUpazila || null,
                originTerminal, destTerminal, b.depTime || '10:30 PM', b.arrTime || '06:30 AM',
                canonicalDest, b.photo || 'images/operators/bus_ena_sleeper_exact.png',
                seatPlan.preset || '2x2-40', totalSeats, availableSeats, JSON.stringify(seatMap),
                JSON.stringify(stoppages), JSON.stringify(stageFares), req.user.id
            ]);
            vehId = ins.insertId;
        }

        for (let i = 0; i < stoppages.length; i++) {
            const st = stoppages[i];
            await conn.query(
                `INSERT INTO transit_stoppages (vehicle_id, stop_order, upazila, terminal_name, arr_time, dep_time, halt_mins, stop_type)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [vehId, i + 1, st.upazila || null, st.name || st.upazila || 'Stop', st.arrTime || null, st.depTime || null, parseInt(st.halt) || 5, st.stopType || 'Both']
            );
        }

        for (const sf of stageFares) {
            if (sf.from && sf.to) {
                await conn.query(
                    `INSERT INTO transit_stage_fares (vehicle_id, from_terminal, to_terminal, stage_type, fare)
                     VALUES (?, ?, ?, ?, ?)`,
                    [vehId, sf.from, sf.to, sf.stageType || 'segment', parseFloat(sf.fare) || 0]
                );
            }
        }

        for (const [seatNum, cat] of Object.entries(seatMap)) {
            if (['standard', 'female', 'vip', 'blocked'].includes(cat)) {
                await conn.query(
                    `INSERT INTO transit_seats (vehicle_id, seat_number, category, is_blocked) VALUES (?, ?, ?, ?)`,
                    [vehId, seatNum, cat, cat === 'blocked' ? 1 : 0]
                );
            }
        }

        await conn.commit();
        const [[savedRow]] = await conn.query('SELECT * FROM transit_vehicles WHERE id = ?', [vehId]);
        return res.status(existingId ? 200 : 201).json({
            success: true,
            message: existingId ? 'Vehicle & schedule updated in MySQL!' : 'Vehicle & schedule created in MySQL!',
            vehicle: formatVehicleRow(savedRow)
        });
    } catch (err) {
        await conn.rollback();
        console.error('saveVehicleInternal error:', err);
        return res.status(500).json({ success: false, message: 'Failed to save vehicle', error: err.message });
    } finally {
        conn.release();
    }
}

exports.createFleetVehicle = (req, res) => saveVehicleInternal(req, res, null);
exports.updateFleetVehicle = (req, res) => saveVehicleInternal(req, res, req.params.id);

exports.deleteFleetVehicle = async (req, res) => {
    const conn = await pool.getConnection();
    try {
        const { id } = req.params;
        const role = normalizeRole(req.user.role);
        const [[existing]] = await conn.query('SELECT id, operator_id FROM transit_vehicles WHERE id = ? LIMIT 1', [id]);
        if (!existing) return res.status(404).json({ success: false, message: 'Vehicle not found' });

        if ((role === 'operator_owner' || role === 'operator_staff') && Number(existing.operator_id) !== Number(req.user.organization_id)) {
            return res.status(403).json({ success: false, message: 'Forbidden: You can only delete your own organization vehicles.' });
        }

        await conn.beginTransaction();
        await cascadeDeleteVehicles(conn, [id]);
        await conn.commit();
        return res.json({ success: true, message: 'Vehicle deleted everywhere.' });
    } catch (err) {
        await conn.rollback().catch(() => {});
        return res.status(500).json({ success: false, message: 'Failed to delete vehicle', error: err.message });
    } finally {
        conn.release();
    }
};

// 5b. Update Full Operator Details
exports.updateOperator = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, domain_key, subcategory_slug, logo_url, banner_url, contact_phone, contact_email, about, rating, status, verified } = req.body || {};
        await pool.query(
            `UPDATE transit_operators SET
                name = COALESCE(?, name),
                domain_key = COALESCE(?, domain_key),
                subcategory_slug = COALESCE(?, subcategory_slug),
                logo_url = COALESCE(?, logo_url),
                banner_url = COALESCE(?, banner_url),
                contact_phone = COALESCE(?, contact_phone),
                contact_email = COALESCE(?, contact_email),
                about = COALESCE(?, about),
                rating = COALESCE(?, rating),
                status = COALESCE(?, status),
                verified = COALESCE(?, verified)
             WHERE id = ?`,
            [
                name ? name.trim() : null, domain_key || null, subcategory_slug || null,
                logo_url || null, banner_url || null, contact_phone || null,
                contact_email || null, about || null, rating !== undefined ? parseFloat(rating) : null,
                status || null, verified !== undefined ? (verified ? 1 : 0) : null, id
            ]
        );
        return res.json({ success: true, message: 'Operator details updated.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update operator', error: err.message });
    }
};

exports.deleteOperator = async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query('DELETE FROM transit_operators WHERE id = ?', [id]);
        return res.json({ success: true, message: 'Operator deleted.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to delete operator', error: err.message });
    }
};

exports.toggleFleetStatus = async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query('UPDATE transit_vehicles SET is_active = 1 - is_active WHERE id = ?', [id]);
        const [[row]] = await pool.query('SELECT id, is_active FROM transit_vehicles WHERE id = ?', [id]);
        return res.json({ success: true, message: 'Vehicle status toggled.', is_active: row ? Boolean(row.is_active) : null });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to toggle vehicle status', error: err.message });
    }
};

exports.getPublicBlogs = async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM blogs ORDER BY id DESC LIMIT 12');
        return res.json({ success: true, blogs: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load blogs', error: err.message });
    }
};

exports.getPreviewItem = async (req, res) => {
    try {
        const type = String(req.params.type || '').toLowerCase();
        const id = parseInt(req.params.id, 10);
        if (!id) return res.status(400).json({ success: false, message: 'Valid ID required.' });

        if (type === 'transit') {
            const [[v]] = await pool.query('SELECT * FROM transit_vehicles WHERE id = ? LIMIT 1', [id]);
            if (!v) return res.status(404).json({ success: false, message: 'Transit item not found.' });
            let rawSm = {};
            try { if (v.seat_map_json) rawSm = JSON.parse(v.seat_map_json); } catch {}
            const formatted = formatVehicleRow(v);
            return res.json({
                success: true,
                type: 'transit',
                item: { ...formatted, design: rawSm._design || {} }
            });
        }

        if (type === 'inventory') {
            const [[row]] = await pool.query('SELECT * FROM tour_planner_inventory WHERE id = ? LIMIT 1', [id]);
            if (!row) return res.status(404).json({ success: false, message: 'Tour item not found.' });
            let det = {};
            try { if (row.details_json) det = JSON.parse(row.details_json); } catch {}
            return res.json({
                success: true,
                type: 'inventory',
                item: {
                    ...row,
                    price: parseFloat(row.price) || 0,
                    details: det,
                    design: det._design || {}
                }
            });
        }

        if (type === 'destination') {
            const [[d]] = await pool.query('SELECT * FROM destinations WHERE id = ? LIMIT 1', [id]);
            if (!d) return res.status(404).json({ success: false, message: 'Destination not found.' });
            let addInfo = {};
            try { if (d.additional_info_json) addInfo = JSON.parse(d.additional_info_json); } catch {}
            const aliases = expandSlugAliases(d.slug || d.name_en);
            const ph = aliases.map(() => '?').join(', ');
            const [linkedInv] = await pool.query(
                `SELECT id, slot_key, domain_key, name, price, img FROM tour_planner_inventory WHERE is_active = 1 AND (LOWER(destination_slug) IN (${ph}) OR destination_slug = 'all') LIMIT 12`,
                aliases
            );
            const [linkedVehicles] = await pool.query(
                `SELECT id, mode_type, coach_name, operator_name, base_fare, origin_terminal, dest_terminal, photo_url FROM transit_vehicles WHERE is_active = 1 AND (LOWER(linked_destination) IN (${ph}) OR linked_destination = 'all') LIMIT 8`,
                aliases
            );
            return res.json({
                success: true,
                type: 'destination',
                item: {
                    ...d,
                    price_bdt: parseFloat(d.price_bdt) || 0,
                    additional_info: addInfo,
                    design: addInfo._design || {},
                    linked_services: linkedInv,
                    linked_vehicles: linkedVehicles
                }
            });
        }

        if (type === 'package') {
            const [[p]] = await pool.query(
                `SELECT p.*, d.name_en AS destination_name, d.slug AS destination_slug, d.city, d.country, d.image_url AS destination_image
                 FROM packages p LEFT JOIN destinations d ON p.destination_id = d.id WHERE p.id = ? LIMIT 1`,
                [id]
            );
            if (!p) return res.status(404).json({ success: false, message: 'Package not found.' });
            let hl = {};
            try { if (p.highlights_json) hl = JSON.parse(p.highlights_json); } catch {}
            if (Array.isArray(hl)) hl = { items: hl };
            let itinerary = [];
            try { if (p.itinerary_json) itinerary = JSON.parse(p.itinerary_json); } catch {}
            const vehIds = Array.isArray(hl.vehicle_ids) ? hl.vehicle_ids.map(Number).filter(Boolean) : [];
            let linkedVehicles = [];
            if (vehIds.length > 0) {
                const ph = vehIds.map(() => '?').join(', ');
                const [vRows] = await pool.query(`SELECT * FROM transit_vehicles WHERE id IN (${ph}) AND is_active = 1`, vehIds);
                linkedVehicles = vRows.map(formatVehicleRow);
            }
            return res.json({
                success: true,
                type: 'package',
                item: {
                    ...p,
                    price_bdt: parseFloat(p.price_bdt) || 0,
                    itinerary,
                    highlights: hl.items || [],
                    vehicle_ids: vehIds,
                    linked_vehicles: linkedVehicles,
                    design: hl._design || {}
                }
            });
        }

        return res.status(400).json({ success: false, message: `Unsupported preview type '${type}'.` });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load preview item', error: err.message });
    }
};

exports.savePreviewDesign = async (req, res) => {
    try {
        const type = String(req.params.type || '').toLowerCase();
        const id = parseInt(req.params.id, 10);
        const design = (req.body && req.body.design && typeof req.body.design === 'object') ? req.body.design : (req.body || {});
        if (!id) return res.status(400).json({ success: false, message: 'Valid ID required.' });

        if (type === 'transit') {
            const [[v]] = await pool.query('SELECT id, seat_map_json FROM transit_vehicles WHERE id = ? LIMIT 1', [id]);
            if (!v) return res.status(404).json({ success: false, message: 'Vehicle not found.' });
            let sm = {};
            try { if (v.seat_map_json) sm = JSON.parse(v.seat_map_json); } catch {}
            sm._design = { ...(sm._design || {}), ...design };
            await pool.query(
                `UPDATE transit_vehicles SET seat_map_json = ?, photo_url = COALESCE(?, photo_url) WHERE id = ?`,
                [JSON.stringify(sm), design.heroImage || null, id]
            );
            return res.json({ success: true, message: 'Preview design saved.', design: sm._design });
        }

        if (type === 'inventory') {
            const [[row]] = await pool.query('SELECT id, details_json FROM tour_planner_inventory WHERE id = ? LIMIT 1', [id]);
            if (!row) return res.status(404).json({ success: false, message: 'Item not found.' });
            let det = {};
            try { if (row.details_json) det = JSON.parse(row.details_json); } catch {}
            det._design = { ...(det._design || {}), ...design };
            await pool.query(
                `UPDATE tour_planner_inventory SET details_json = ?, img = COALESCE(?, img) WHERE id = ?`,
                [JSON.stringify(det), design.heroImage || null, id]
            );
            return res.json({ success: true, message: 'Preview design saved.', design: det._design });
        }

        if (type === 'destination') {
            const [[d]] = await pool.query('SELECT id, additional_info_json FROM destinations WHERE id = ? LIMIT 1', [id]);
            if (!d) return res.status(404).json({ success: false, message: 'Destination not found.' });
            let addInfo = {};
            try { if (d.additional_info_json) addInfo = JSON.parse(d.additional_info_json); } catch {}
            addInfo._design = { ...(addInfo._design || {}), ...design };
            await pool.query(
                `UPDATE destinations SET additional_info_json = ?, image_url = COALESCE(?, image_url) WHERE id = ?`,
                [JSON.stringify(addInfo), design.heroImage || null, id]
            );
            return res.json({ success: true, message: 'Destination preview design saved.', design: addInfo._design });
        }

        if (type === 'package') {
            const [[p]] = await pool.query('SELECT id, highlights_json FROM packages WHERE id = ? LIMIT 1', [id]);
            if (!p) return res.status(404).json({ success: false, message: 'Package not found.' });
            let hl = {};
            try { if (p.highlights_json) hl = JSON.parse(p.highlights_json); } catch {}
            if (Array.isArray(hl)) hl = { items: hl };
            hl._design = { ...(hl._design || {}), ...design };
            await pool.query(
                `UPDATE packages SET highlights_json = ?, image_url = COALESCE(?, image_url) WHERE id = ?`,
                [JSON.stringify(hl), design.heroImage || null, id]
            );
            return res.json({ success: true, message: 'Package preview design saved.', design: hl._design });
        }

        return res.status(400).json({ success: false, message: `Unsupported preview type '${type}'.` });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to save preview design', error: err.message });
    }
};

exports.formatVehicleRow = formatVehicleRow;
