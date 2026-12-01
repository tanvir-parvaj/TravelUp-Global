const bcrypt = require('bcryptjs');
const xlsx = require('xlsx');
const { pool } = require('../config/db');
const { normalizeSlug } = require('../utils/slugs');
const { cascadeDeleteInventory, cascadeDeletePackages } = require('../utils/cascadeDelete');
const {
    INTERNAL_STAFF_ROLES,
    PARTNER_ROLES,
    CORPORATE_ROLES,
    normalizeRole,
    validateStrongPassword,
    generateSecureCode,
    logSecurityAudit,
    getClientIp
} = require('../utils/security');

const ALL_MANAGED_ROLES = [
    ...INTERNAL_STAFF_ROLES,
    ...PARTNER_ROLES,
    ...CORPORATE_ROLES,
    'admin', 'manager', 'accountant', 'support', 'moderator', 'uploader'
];

function inferDomainKey(slotKey) {
    const s = String(slotKey || '').toLowerCase();
    if (['transit', 'transport', 'bus', 'coach', 'train', 'flight', 'launch', 'jeep', 'microbus', 'taxi', 'cng', 'car', 'ferry', 'ship'].includes(s)) return 'transit';
    if (['hotel', 'resort', 'cottage', 'villa', 'freshup', 'stay', 'homestay'].includes(s)) return 'accommodation';
    if (['activity', 'activities', 'scuba', 'trekking', 'parasailing', 'speedboat', 'jetski', 'lounge', 'cruise'].includes(s)) return 'activities';
    if (['attraction', 'attractions', 'ticket', 'historical', 'parks', 'waterfalls', 'beaches', 'permit'].includes(s)) return 'attractions';
    if (['food', 'dining', 'restaurant', 'breakfast', 'lunch', 'dinner', 'bbq', 'buffet', 'cafe', 'traditionalfood'].includes(s)) return 'dining';
    if (['guide', 'city_guide', 'adventure_leader', 'naturalist', 'honeymoon', 'support'].includes(s)) return 'guide_support';
    if (['cargo', 'luggage', 'parcel', 'truck'].includes(s)) return 'cargo_logistics';
    if (['package', 'corporate', 'addon', 'domestic_pkg', 'intl_pkg', 'corporate_b2b'].includes(s)) return 'packages_b2b';
    return 'transit';
}

/**
 * 1. Role-Adaptive Live Dashboard Metrics
 */
exports.getMetrics = async (req, res) => {
    try {
        const userRole = normalizeRole(req.user.role);
        const metrics = { role: userRole, raw_role: req.user.rawRole || req.user.role };

        const [[fleetCount]] = await pool.query('SELECT COUNT(*) AS count FROM transit_vehicles WHERE is_active = 1');
        const [[flightsCount]] = await pool.query("SELECT COUNT(*) AS count FROM flights WHERE status = 'active'");
        const [[transCount]] = await pool.query('SELECT COUNT(*) AS count FROM transportation WHERE is_active = 1');
        const [[operatorsCount]] = await pool.query("SELECT COUNT(*) AS count FROM transit_operators WHERE status = 'active'");
        const [[hotelsInvCount]] = await pool.query("SELECT COUNT(*) AS count FROM tour_planner_inventory WHERE is_active = 1 AND domain_key = 'accommodation'");
        const [[hotelsMasterCount]] = await pool.query('SELECT COUNT(*) AS count FROM hotels WHERE is_active = 1');
        const [[bookingsCount]] = await pool.query('SELECT COUNT(*) AS count FROM bookings');
        const [[tripsCount]] = await pool.query('SELECT COUNT(*) AS count FROM tour_planner_trips');
        const [[packagesCount]] = await pool.query('SELECT COUNT(*) AS count FROM packages WHERE is_active = 1');
        const [[domainsCount]] = await pool.query('SELECT COUNT(*) AS count FROM catalog_categories WHERE is_active = 1');
        const [[corpCount]] = await pool.query('SELECT COUNT(*) AS count FROM corporate_quotations');

        metrics.live_fleet_count = fleetCount.count || 0;
        metrics.flights_count = flightsCount.count || 0;
        metrics.local_transfers_count = transCount.count || 0;
        metrics.total_vehicles = (fleetCount.count || 0) + (flightsCount.count || 0) + (transCount.count || 0);
        metrics.total_operators = operatorsCount.count || 0;
        metrics.total_hotels = (hotelsInvCount.count || 0) + (hotelsMasterCount.count || 0);
        metrics.hotels_master_count = hotelsMasterCount.count || 0;
        metrics.package_bookings_count = bookingsCount.count || 0;
        metrics.custom_trips_count = tripsCount.count || 0;
        metrics.total_bookings = (bookingsCount.count || 0) + (tripsCount.count || 0);
        metrics.total_packages = packagesCount.count || 0;
        metrics.total_domains = domainsCount.count || 8;
        metrics.total_corporate_quotes = corpCount.count || 0;

        // Financial Metrics (ONLY accessible to Super Admin and Finance Officer)
        if (userRole === 'super_admin' || userRole === 'finance_officer') {
            const [[bkRev]] = await pool.query("SELECT COALESCE(SUM(total_price), 0) AS total FROM bookings WHERE status = 'confirmed'");
            const [[tpRev]] = await pool.query("SELECT COALESCE(SUM(grand_total), 0) AS total FROM tour_planner_trips WHERE status = 'confirmed'");
            const [[corpRev]] = await pool.query("SELECT COALESCE(SUM(grand_total_bdt), 0) AS total FROM corporate_quotations WHERE status IN ('approved','invoiced')");
            const [[pendingPay]] = await pool.query("SELECT COALESCE(SUM(total_price), 0) AS total FROM bookings WHERE status = 'pending'");
            const [[pendingTp]] = await pool.query("SELECT COALESCE(SUM(grand_total), 0) AS total FROM tour_planner_trips WHERE status IN ('pending','saved')");
            metrics.total_revenue_bdt = (parseFloat(bkRev.total) || 0) + (parseFloat(tpRev.total) || 0) + (parseFloat(corpRev.total) || 0);
            metrics.pending_revenue_bdt = (parseFloat(pendingPay.total) || 0) + (parseFloat(pendingTp.total) || 0);
        }

        // System & User Metrics (Super Admin only)
        if (userRole === 'super_admin') {
            const [[staffRow]] = await pool.query("SELECT COUNT(*) AS cnt FROM users WHERE role IN ('admin','superadmin','super_admin','manager','ops_manager','accountant','finance_officer','support','support_agent','moderator','uploader','catalog_editor')");
            const [[partnerRow]] = await pool.query("SELECT COUNT(*) AS cnt FROM users WHERE role IN ('operator_owner','operator_staff')");
            const [[corpUserRow]] = await pool.query("SELECT COUNT(*) AS cnt FROM users WHERE role IN ('corporate_admin','corporate_hr')");
            const [[customerRow]] = await pool.query("SELECT COUNT(*) AS cnt FROM users WHERE role = 'customer'");
            metrics.total_staff = staffRow.cnt;
            metrics.total_partners = partnerRow.cnt;
            metrics.total_corporate_users = corpUserRow.cnt;
            metrics.total_customers = customerRow.cnt;
        }

        return res.json({ success: true, metrics });
    } catch (err) {
        console.error('getMetrics error:', err);
        return res.status(500).json({ success: false, message: 'Failed to load metrics', error: err.message });
    }
};

/**
 * 2. Portal User & RBAC Management (Super Admin Exclusive)
 */
exports.getStaffList = async (req, res) => {
    try {
        const [users] = await pool.query(`
            SELECT id, name, email, role, status, phone, organization, organization_id,
                   last_login_at, (security_pin_hash IS NOT NULL) AS has_pin, created_at
            FROM users
            WHERE role != 'customer'
            ORDER BY created_at DESC
        `);
        const staff = users.map(u => ({
            ...u,
            normalized_role: normalizeRole(u.role),
            has_pin: Boolean(u.has_pin)
        }));
        return res.json({ success: true, staff });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to fetch staff list', error: err.message });
    }
};

exports.inviteOrAssignStaff = async (req, res) => {
    try {
        const { email, name, role, phone, password, organization } = req.body || {};

        if (!email || !role) {
            return res.status(400).json({ success: false, message: 'Email and role are required' });
        }

        if (!ALL_MANAGED_ROLES.includes(String(role).trim().toLowerCase())) {
            return res.status(400).json({ success: false, message: `Invalid managed role.` });
        }

        const canonicalRole = normalizeRole(role);
        const cleanEmail = email.trim().toLowerCase();

        // Resolve operator organization_id if assigning a partner role
        let orgId = null;
        const orgName = organization ? organization.trim() : null;
        if (orgName) {
            const [ops] = await pool.query('SELECT id FROM transit_operators WHERE LOWER(name) = LOWER(?) LIMIT 1', [orgName]);
            if (ops.length > 0) orgId = ops[0].id;
            else if (PARTNER_ROLES.includes(canonicalRole)) {
                const [insOp] = await pool.query(
                    `INSERT INTO transit_operators (name, domain_key, subcategory_slug, verified, status) VALUES (?, 'transit', 'bus', 1, 'active')`,
                    [orgName]
                );
                orgId = insOp.insertId;
            }
        }

        const [existing] = await pool.query('SELECT id, name, email, role FROM users WHERE email = ? LIMIT 1', [cleanEmail]);

        if (existing.length > 0) {
            const userId = existing[0].id;
            await pool.query(
                `UPDATE users SET role = ?, status = 'active', phone = COALESCE(?, phone),
                 organization = COALESCE(?, organization), organization_id = COALESCE(?, organization_id),
                 token_version = token_version + 1 WHERE id = ?`,
                [canonicalRole, phone || null, orgName, orgId, userId]
            );

            await logSecurityAudit(pool, {
                userId: req.user.id,
                email: req.user.email,
                role: req.user.role,
                action: 'STAFF_ROLE_ELEVATED',
                targetType: 'users',
                targetId: userId,
                ip: getClientIp(req),
                metadata: { targetEmail: cleanEmail, newRole: canonicalRole, orgName }
            });

            return res.json({
                success: true,
                message: `Portal role for ${cleanEmail} updated to '${canonicalRole}'. Existing sessions invalidated.`,
                user: { id: userId, email: cleanEmail, role: canonicalRole, organization: orgName }
            });
        }

        const staffName = (name || cleanEmail.split('@')[0]).trim();
        let rawPassword = password;
        if (!rawPassword) {
            rawPassword = generateSecureCode('Tp') + '@9a';
        } else {
            const pwErr = validateStrongPassword(rawPassword);
            if (pwErr) return res.status(400).json({ success: false, message: pwErr });
        }

        const hashedPassword = await bcrypt.hash(rawPassword, 12);
        const [result] = await pool.query(
            `INSERT INTO users (name, email, password, role, status, phone, organization, organization_id, preferred_lang, token_version)
             VALUES (?, ?, ?, ?, 'active', ?, ?, ?, 'en', 1)`,
            [staffName, cleanEmail, hashedPassword, canonicalRole, phone || null, orgName, orgId]
        );

        await logSecurityAudit(pool, {
            userId: req.user.id,
            email: req.user.email,
            role: req.user.role,
            action: 'STAFF_CREATED',
            targetType: 'users',
            targetId: result.insertId,
            ip: getClientIp(req),
            metadata: { targetEmail: cleanEmail, role: canonicalRole, orgName }
        });

        return res.status(201).json({
            success: true,
            message: `New portal user ${cleanEmail} created (${canonicalRole}). One-time temporary password generated.`,
            user: { id: result.insertId, email: cleanEmail, name: staffName, role: canonicalRole, tempPassword: rawPassword }
        });
    } catch (err) {
        console.error('inviteOrAssignStaff error:', err);
        return res.status(500).json({ success: false, message: 'Failed to assign staff', error: err.message });
    }
};

exports.updateStaffRole = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, status, organization } = req.body || {};

        if (parseInt(id, 10) === req.user.id && role && normalizeRole(role) !== 'super_admin') {
            return res.status(400).json({ success: false, message: 'You cannot demote your own Super Admin account.' });
        }

        const updates = [];
        const params = [];
        if (role) {
            if (!ALL_MANAGED_ROLES.includes(String(role).trim().toLowerCase()) && role !== 'customer') {
                return res.status(400).json({ success: false, message: 'Invalid role provided.' });
            }
            updates.push('role = ?');
            params.push(normalizeRole(role));
        }
        if (status) {
            if (!['active', 'inactive'].includes(status)) {
                return res.status(400).json({ success: false, message: 'Status must be active or inactive.' });
            }
            updates.push('status = ?');
            params.push(status);
        }
        if (organization !== undefined) {
            updates.push('organization = ?');
            params.push(organization || null);
        }

        if (updates.length === 0) {
            return res.status(400).json({ success: false, message: 'No changes provided' });
        }

        // Always bump token_version when role/status changes to revoke old sessions
        updates.push('token_version = token_version + 1');
        params.push(id);
        await pool.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

        await logSecurityAudit(pool, {
            userId: req.user.id,
            email: req.user.email,
            role: req.user.role,
            action: 'STAFF_UPDATED',
            targetType: 'users',
            targetId: id,
            ip: getClientIp(req),
            metadata: { role: role ? normalizeRole(role) : undefined, status }
        });

        return res.json({ success: true, message: 'Portal account updated & active sessions refreshed.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update staff', error: err.message });
    }
};

/**
 * 2.1 Dynamic Cryptographic Invitation Code Generator
 */
exports.generateInviteCode = async (req, res) => {
    try {
        const adminId = req.user.id;
        const { role = 'ops_manager', validity_minutes = 30, organization } = req.body || {};

        const requested = String(role || '').trim().toLowerCase();
        const targetRole = ALL_MANAGED_ROLES.includes(requested) ? normalizeRole(requested) : 'ops_manager';

        let orgName = organization ? organization.trim() : null;
        let orgId = null;
        if (orgName) {
            const [ops] = await pool.query('SELECT id FROM transit_operators WHERE LOWER(name) = LOWER(?) LIMIT 1', [orgName]);
            if (ops.length > 0) orgId = ops[0].id;
            else if (PARTNER_ROLES.includes(targetRole)) {
                const [insOp] = await pool.query(
                    `INSERT INTO transit_operators (name, domain_key, subcategory_slug, verified, status) VALUES (?, 'transit', 'bus', 1, 'active')`,
                    [orgName]
                );
                orgId = insOp.insertId;
            }
        } else {
            const [[adminUser]] = await pool.query('SELECT organization FROM users WHERE id = ?', [adminId]);
            if (adminUser && adminUser.organization) orgName = adminUser.organization;
        }

        let prefix = 'STF';
        if (targetRole === 'super_admin') prefix = 'ADM';
        else if (PARTNER_ROLES.includes(targetRole)) prefix = 'PRT';
        else if (CORPORATE_ROLES.includes(targetRole)) prefix = 'CRP';

        const inviteCode = generateSecureCode(prefix);
        const minutes = Math.max(5, Math.min(parseInt(validity_minutes, 10) || 30, 10080));
        const expiresAt = new Date(Date.now() + minutes * 60 * 1000);

        const [result] = await pool.query(
            `INSERT INTO staff_invitations
             (invite_code, role, invited_by, organization, organization_id, expires_at, status, is_used)
             VALUES (?, ?, ?, ?, ?, ?, 'pending', 0)`,
            [inviteCode, targetRole, adminId, orgName, orgId, expiresAt]
        );

        await logSecurityAudit(pool, {
            userId: adminId,
            email: req.user.email,
            role: req.user.role,
            action: 'INVITE_CODE_GENERATED',
            targetType: 'staff_invitations',
            targetId: result.insertId,
            ip: getClientIp(req),
            metadata: { role: targetRole, organization: orgName, minutes }
        });

        return res.status(201).json({
            success: true,
            message: `Single-use invite code '${inviteCode}' generated (${minutes} min validity).`,
            invite: {
                id: result.insertId,
                invite_code: inviteCode,
                role: targetRole,
                organization: orgName,
                organization_id: orgId,
                expires_at: expiresAt,
                validity_minutes: minutes
            }
        });
    } catch (err) {
        console.error('generateInviteCode error:', err);
        return res.status(500).json({ success: false, message: 'Failed to generate invite code', error: err.message });
    }
};

exports.getInviteCodes = async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT si.id, si.invite_code, si.role, si.organization, si.organization_id, si.expires_at, si.is_used, si.status, si.created_at,
                   u.name AS invited_by_name,
                   used_user.name AS used_by_name,
                   used_user.email AS used_by_email,
                   CASE
                       WHEN si.status = 'revoked' THEN 'revoked'
                       WHEN si.is_used = 1 THEN 'used'
                       WHEN si.expires_at IS NOT NULL AND si.expires_at < NOW() THEN 'expired'
                       ELSE 'active'
                   END AS calculated_status
            FROM staff_invitations si
            LEFT JOIN users u ON si.invited_by = u.id
            LEFT JOIN users used_user ON si.used_by = used_user.id
            WHERE si.invite_code IS NOT NULL
            ORDER BY si.created_at DESC
            LIMIT 50
        `);
        return res.json({ success: true, codes: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load invite codes', error: err.message });
    }
};

exports.revokeInviteCode = async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query(`UPDATE staff_invitations SET is_used = 1, status = 'revoked' WHERE id = ?`, [id]);
        await logSecurityAudit(pool, {
            userId: req.user.id,
            email: req.user.email,
            role: req.user.role,
            action: 'INVITE_CODE_REVOKED',
            targetType: 'staff_invitations',
            targetId: id,
            ip: getClientIp(req)
        });
        return res.json({ success: true, message: 'Invitation code revoked.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to revoke code', error: err.message });
    }
};

exports.getAuditLogs = async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM security_audit_logs ORDER BY id DESC LIMIT 100');
        return res.json({ success: true, logs: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to fetch security audit logs', error: err.message });
    }
};

/**
 * 3. Vehicle & Route Management (Product Catalog)
 * Accessible to Admin, Uploader, Moderator
 */
exports.getTransitRoutes = async (req, res) => {
    try {
        const { search = '', tier = '', limit = 50, offset = 0 } = req.query;

        let query = 'SELECT * FROM transit_routes WHERE 1=1';
        const params = [];

        if (search) {
            query += ' AND (operator_name LIKE ? OR origin_district LIKE ? OR destination_district LIKE ? OR origin_point LIKE ? OR destination_point LIKE ?)';
            const s = `%${search}%`;
            params.push(s, s, s, s, s);
        }

        if (tier) {
            query += ' AND tier_tag = ?';
            params.push(tier);
        }

        query += ' ORDER BY id DESC LIMIT ? OFFSET ?';
        params.push(parseInt(limit), parseInt(offset));

        const [rows] = await pool.query(query, params);
        const [[countRow]] = await pool.query('SELECT COUNT(*) AS total FROM transit_routes');

        return res.json({ success: true, total: countRow.total, routes: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to fetch transit routes', error: err.message });
    }
};

exports.createTransitRoute = async (req, res) => {
    try {
        const {
            operator_name,
            vehicle_type = 'AC Coach',
            vehicle_model = 'Hino 1J / Hyundai Universe',
            service_class = 'Economy',
            origin_district,
            origin_point,
            destination_district,
            destination_point,
            departure_time,
            arrival_time,
            duration_hours = 0,
            base_fare,
            total_seats = 36,
            available_seats = 36,
            seat_layout_type = '2x2',
            stoppages = [],
            amenities = ['AC', 'Charging Port', 'Reading Light'],
            image_url = 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80',
            tier_tag = 'recommended'
        } = req.body;

        if (!operator_name || !origin_district || !destination_district || !base_fare || !departure_time) {
            return res.status(400).json({
                success: false,
                message: 'Required fields missing: operator_name, origin_district, destination_district, base_fare, departure_time'
            });
        }

        const stoppagesJson = typeof stoppages === 'string' ? stoppages : JSON.stringify(stoppages);
        const amenitiesJson = typeof amenities === 'string' ? amenities : JSON.stringify(amenities);

        // 1. Insert into transit_routes table
        const [result] = await pool.query(`
            INSERT INTO transit_routes 
            (operator_name, vehicle_type, vehicle_model, service_class, origin_district, origin_point, 
             destination_district, destination_point, departure_time, arrival_time, duration_hours, 
             base_fare, total_seats, available_seats, seat_layout_type, stoppages_json, amenities_json, 
             image_url, tier_tag, is_active, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        `, [
            operator_name, vehicle_type, vehicle_model, service_class, origin_district, origin_point || origin_district,
            destination_district, destination_point || destination_district, departure_time, arrival_time || 'N/A',
            parseFloat(duration_hours) || 0, parseFloat(base_fare), parseInt(total_seats), parseInt(available_seats),
            seat_layout_type, stoppagesJson, amenitiesJson, image_url, tier_tag, req.user ? req.user.id : null
        ]);

        const routeId = result.insertId;

        // 2. Also auto-sync as a product in tour_planner_inventory for instant live display
        const inventoryName = `${operator_name} ${vehicle_type} (${service_class})`;
        const inventorySub = `${origin_point || origin_district} ➔ ${destination_point || destination_district} • Dep: ${departure_time}`;
        
        await pool.query(`
            INSERT INTO tour_planner_inventory 
            (slot_key, destination_slug, name, sub, price, img, has_seats, has_rooms, details_json, is_active)
            VALUES ('transport', 'all', ?, ?, ?, ?, 1, 0, ?, 1)
        `, [
            inventoryName, inventorySub, parseFloat(base_fare), image_url,
            JSON.stringify({
                transit_route_id: routeId,
                operator: operator_name,
                vehicle_type,
                origin: origin_point || origin_district,
                destination: destination_point || destination_district,
                departure_time,
                arrival_time,
                seats_available: available_seats,
                amenities: Array.isArray(amenities) ? amenities : ['AC', 'Water'],
                stoppages: Array.isArray(stoppages) ? stoppages : []
            })
        ]);

        return res.status(201).json({
            success: true,
            message: 'Vehicle & Route product created and synced to live catalog successfully!',
            route_id: routeId
        });
    } catch (err) {
        console.error('createTransitRoute error:', err);
        return res.status(500).json({ success: false, message: 'Failed to create route', error: err.message });
    }
};

exports.updateTransitRoute = async (req, res) => {
    try {
        const { id } = req.params;
        const b = req.body;

        await pool.query(`
            UPDATE transit_routes SET
                operator_name = COALESCE(?, operator_name),
                vehicle_type = COALESCE(?, vehicle_type),
                service_class = COALESCE(?, service_class),
                origin_district = COALESCE(?, origin_district),
                origin_point = COALESCE(?, origin_point),
                destination_district = COALESCE(?, destination_district),
                destination_point = COALESCE(?, destination_point),
                departure_time = COALESCE(?, departure_time),
                arrival_time = COALESCE(?, arrival_time),
                base_fare = COALESCE(?, base_fare),
                available_seats = COALESCE(?, available_seats),
                tier_tag = COALESCE(?, tier_tag),
                is_active = COALESCE(?, is_active)
            WHERE id = ?
        `, [
            b.operator_name, b.vehicle_type, b.service_class, b.origin_district, b.origin_point,
            b.destination_district, b.destination_point, b.departure_time, b.arrival_time,
            b.base_fare, b.available_seats, b.tier_tag, b.is_active, id
        ]);

        return res.json({ success: true, message: 'Route updated successfully' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update route', error: err.message });
    }
};

exports.deleteTransitRoute = async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query('DELETE FROM transit_routes WHERE id = ?', [id]);
        return res.json({ success: true, message: 'Route deleted successfully' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to delete route', error: err.message });
    }
};

/**
 * 4. Bulk Excel Importer & Template Downloader for Live Fleet (writes directly into transit_operators + transit_vehicles)
 */
exports.downloadExcelTemplate = async (req, res) => {
    try {
        const sampleRows = [
            {
                Operator: 'Ena Transport',
                CoachName: 'Ena Hyundai Universe AC',
                Mode: 'bus',
                Class: 'Business AC Chair',
                OriginDistrict: 'Dhaka',
                OriginTerminal: 'Gabtoli Terminal',
                DestDistrict: "Cox's Bazar",
                DestTerminal: 'Kolatoli Counter',
                DepartureTime: '10:30 PM',
                ArrivalTime: '06:30 AM',
                Duration: '8h 00m',
                FareBDT: 1650,
                TotalSeats: 36,
                LinkedDestination: 'coxsbazar'
            },
            {
                Operator: 'Green Line Paribahan',
                CoachName: 'Green Line Double Decker',
                Mode: 'bus',
                Class: 'Sleeper Luxury',
                OriginDistrict: 'Dhaka',
                OriginTerminal: 'Arambagh Counter',
                DestDistrict: 'Chattogram',
                DestTerminal: 'Dampara Counter',
                DepartureTime: '09:00 PM',
                ArrivalTime: '03:00 AM',
                Duration: '6h 00m',
                FareBDT: 1500,
                TotalSeats: 40,
                LinkedDestination: 'chattogram'
            }
        ];
        const wb = xlsx.utils.book_new();
        const ws = xlsx.utils.json_to_sheet(sampleRows);
        xlsx.utils.book_append_sheet(wb, ws, '01_Intercity_Fleet');
        const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename="TravelUp_Fleet_Template.xlsx"');
        return res.send(buf);
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to generate Excel template', error: err.message });
    }
};

exports.importExcelRoutes = async (req, res) => {
    try {
        if (!req.file || !req.file.buffer) {
            return res.status(400).json({ success: false, message: 'No Excel file uploaded' });
        }

        const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
        const sheetNames = workbook.SheetNames;
        const targetSheet = workbook.Sheets['01_Intercity_Fleet'] || workbook.Sheets['01_Intercity_Routes'] || workbook.Sheets[sheetNames[0]];
        const rows = xlsx.utils.sheet_to_json(targetSheet);

        if (!rows || rows.length === 0) {
            return res.status(400).json({ success: false, message: 'The uploaded Excel sheet contains no data rows.' });
        }

        const normalized = [];
        const errors = [];
        rows.forEach((row, idx) => {
            const operator = String(row['অপারেটরের নাম (Operator)'] || row['Operator'] || row['operator_name'] || row['Operator Name'] || '').trim();
            const originDist = String(row['শুরুর জেলা (Origin District)'] || row['OriginDistrict'] || row['Origin District'] || row['origin_district'] || '').trim();
            const originPt = String(row['নির্দিষ্ট কাউন্টার / স্ট্যান্ড (Origin Point)'] || row['OriginTerminal'] || row['Origin Point'] || originDist).trim();
            const destDist = String(row['গন্তব্যের জেলা (Destination District)'] || row['DestDistrict'] || row['Destination District'] || row['destination_district'] || '').trim();
            const destPt = String(row['গন্তব্যের স্পট / স্ট্যান্ড (Destination Point)'] || row['DestTerminal'] || row['Destination Point'] || destDist).trim();
            const depTime = String(row['ছাড়ার সময় (Departure)'] || row['DepartureTime'] || row['Departure Time'] || row['departure_time'] || '08:00 AM').trim();
            const arrTime = String(row['পৌঁছানোর সময় (Arrival)'] || row['ArrivalTime'] || row['Arrival Time'] || row['arrival_time'] || '04:00 PM').trim();
            const duration = String(row['Duration'] || '8h 00m').trim();
            const fare = parseFloat(row['ভাড়া (Fare BDT)'] || row['FareBDT'] || row['Fare'] || row['base_fare'] || 800);
            const rawMode = String(row['Mode'] || row['গাড়ির ধরন (Vehicle Type)'] || row['Vehicle Type'] || 'bus').toLowerCase();
            const sClass = String(row['Class'] || row['শ্রেণি (Class)'] || 'AC Chair').trim();
            const coachName = String(row['CoachName'] || row['Coach Name'] || `${operator} ${sClass}`).trim();
            const totalSeats = Math.max(4, parseInt(row['TotalSeats'] || row['Total Seats'] || 36, 10) || 36);
            const linkedDest = String(row['LinkedDestination'] || destDist.toLowerCase().replace(/[^a-z0-9]/g, '') || 'all');

            let modeType = 'bus';
            if (rawMode.includes('train') || rawMode.includes('rail')) modeType = 'train';
            else if (rawMode.includes('flight') || rawMode.includes('air')) modeType = 'flight';
            else if (rawMode.includes('launch') || rawMode.includes('ship') || rawMode.includes('ferry')) modeType = 'launch';
            else if (rawMode.includes('jeep') || rawMode.includes('chander')) modeType = 'jeep';
            else if (rawMode.includes('micro') || rawMode.includes('hiace')) modeType = 'microbus';
            else if (rawMode.includes('taxi') || rawMode.includes('sedan')) modeType = 'taxi';
            else if (rawMode.includes('cng')) modeType = 'cng';

            if (!operator || !originDist || !destDist || isNaN(fare)) {
                errors.push(`Row ${idx + 2}: Missing Operator, Origin, Destination or valid Fare.`);
                return;
            }
            normalized.push({
                operator, coachName, modeType, sClass, originDist, originPt, destDist, destPt,
                depTime, arrTime, duration, fare, totalSeats, linkedDest
            });
        });

        if (req.query.preview === '1') {
            return res.json({
                success: true,
                preview: true,
                valid_count: normalized.length,
                error_count: errors.length,
                errors,
                rows: normalized.slice(0, 100)
            });
        }

        let insertedCount = 0;
        for (const r of normalized) {
            let [[op]] = await pool.query('SELECT id FROM transit_operators WHERE LOWER(name) = LOWER(?) LIMIT 1', [r.operator]);
            if (!op) {
                const [insOp] = await pool.query(
                    `INSERT INTO transit_operators (name, domain_key, subcategory_slug, verified, status) VALUES (?, 'transit', ?, 1, 'active')`,
                    [r.operator, r.modeType]
                );
                op = { id: insOp.insertId };
            }
            const preset = r.totalSeats <= 4 ? 'sedan-4' : r.totalSeats <= 12 ? 'hiace-11' : '2x2-40';
            await pool.query(
                `INSERT INTO transit_vehicles
                 (operator_id, operator_name, coach_name, mode_type, class_type, base_fare, duration,
                  origin_upazila, dest_upazila, origin_terminal, dest_terminal, dep_time, arr_time,
                  linked_destination, seat_preset, total_seats, available_seats, is_active, created_by)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
                [
                    op.id, r.operator, r.coachName, r.modeType, r.sClass, r.fare, r.duration,
                    r.originDist, r.destDist, r.originPt, r.destPt, r.depTime, r.arrTime,
                    r.linkedDest, preset, r.totalSeats, r.totalSeats, req.user ? req.user.id : null
                ]
            );
            insertedCount++;
        }

        await logSecurityAudit(pool, {
            userId: req.user.id, email: req.user.email, role: req.user.role,
            action: 'EXCEL_FLEET_IMPORT', targetType: 'transit_vehicles', ip: getClientIp(req),
            metadata: { insertedCount, errorsCount: errors.length }
        });

        return res.json({
            success: true,
            message: `Imported ${insertedCount} fleet vehicles directly into MySQL transit_vehicles!`,
            imported_count: insertedCount,
            error_count: errors.length,
            errors
        });
    } catch (err) {
        console.error('importExcelRoutes error:', err);
        return res.status(500).json({ success: false, message: 'Failed to import Excel file', error: err.message });
    }
};

/**
 * 5. Bookings & Operations Management
 * Accessible to Admin, Manager, Accountant, Support
 */
exports.getAllBookings = async (req, res) => {
    try {
        const { search = '', status = '', limit = 50 } = req.query;
        let query = `
            SELECT b.*, u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone
            FROM bookings b
            LEFT JOIN users u ON b.user_id = u.id
            WHERE 1=1
        `;
        const params = [];

        if (search) {
            query += ' AND (b.booking_ref LIKE ? OR u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)';
            const s = `%${search}%`;
            params.push(s, s, s, s);
        }

        if (status) {
            query += ' AND b.status = ?';
            params.push(status);
        }

        query += ' ORDER BY b.id DESC LIMIT ?';
        params.push(parseInt(limit));

        const [rows] = await pool.query(query, params);
        return res.json({ success: true, bookings: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load bookings', error: err.message });
    }
};

exports.updateBookingStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body; // 'confirmed', 'pending', 'cancelled'

        await pool.query('UPDATE bookings SET status = ? WHERE id = ?', [status, id]);
        return res.json({ success: true, message: `Booking status updated to '${status}'` });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update booking status', error: err.message });
    }
};

/**
 * 6. Financial & Payment Verification
 * Accessible strictly to Admin and Accountant
 */
exports.getFinancialTransactions = async (req, res) => {
    try {
        const [bookings] = await pool.query(`
            SELECT b.id, b.booking_ref, b.total_price, b.currency, b.status, b.created_at,
                   u.name AS customer_name, u.email AS customer_email, u.phone AS customer_phone
            FROM bookings b
            LEFT JOIN users u ON b.user_id = u.id
            ORDER BY b.id DESC LIMIT 100
        `);

        const [[summary]] = await pool.query(`
            SELECT 
                COALESCE(SUM(CASE WHEN status = 'confirmed' THEN total_price ELSE 0 END), 0) AS total_collected,
                COALESCE(SUM(CASE WHEN status = 'pending' THEN total_price ELSE 0 END), 0) AS pending_collection,
                COUNT(id) AS total_transactions
            FROM bookings
        `);

        return res.json({
            success: true,
            summary: {
                total_collected: parseFloat(summary.total_collected),
                pending_collection: parseFloat(summary.pending_collection),
                total_transactions: summary.total_transactions
            },
            transactions: bookings
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to fetch financial transactions', error: err.message });
    }
};

/**
 * 7. Tour Planner Inventory Management (CRM Component Catalog)
 * Covers Transit, Hotel/Resort, Dining/Restaurant, Recreation/Activity, Tourist Guide
 */
exports.getInventoryComponents = async (req, res) => {
    try {
        const { slot_key, domain_key, search, include_inactive } = req.query;
        let query = 'SELECT * FROM tour_planner_inventory WHERE 1=1';
        const params = [];

        if (include_inactive !== '1') {
            query += ' AND is_active = 1';
        }
        if (domain_key && domain_key !== 'all') {
            query += ' AND domain_key = ?';
            params.push(domain_key);
        }
        if (slot_key && slot_key !== 'all') {
            query += ' AND slot_key = ?';
            params.push(slot_key);
        }
        if (search) {
            query += ' AND (name LIKE ? OR sub LIKE ? OR destination_slug LIKE ?)';
            const s = `%${search}%`;
            params.push(s, s, s);
        }

        query += ' ORDER BY id DESC LIMIT 200';
        const [rows] = await pool.query(query, params);

        const items = rows.map(r => {
            let details = null;
            if (r.details_json) {
                try { details = JSON.parse(r.details_json); } catch(e) {}
            }
            return {
                id: r.id,
                slot_key: r.slot_key,
                domain_key: r.domain_key || inferDomainKey(r.slot_key),
                operator_id: r.operator_id || null,
                destination_slug: r.destination_slug,
                name: r.name,
                sub: r.sub,
                price: parseFloat(r.price),
                img: r.img,
                has_seats: Boolean(r.has_seats),
                has_rooms: Boolean(r.has_rooms),
                is_active: Boolean(r.is_active),
                details: details,
                created_at: r.created_at
            };
        });

        return res.json({ success: true, count: items.length, items });
    } catch (err) {
        console.error('getInventoryComponents error:', err);
        return res.status(500).json({ success: false, message: 'Failed to fetch inventory components', error: err.message });
    }
};

exports.createInventoryComponent = async (req, res) => {
    try {
        const {
            slot_key,
            domain_key,
            destination_slug = 'all',
            name,
            sub = '',
            price = 0,
            img = 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80',
            has_seats = 0,
            has_rooms = 0,
            details = {}
        } = req.body;

        if (!slot_key || !name) {
            return res.status(400).json({ success: false, message: 'Slot key and component name are required.' });
        }

        const resolvedDomain = domain_key || inferDomainKey(slot_key);
        const detailsJson = typeof details === 'string' ? details : JSON.stringify(details);

        const [result] = await pool.query(`
            INSERT INTO tour_planner_inventory 
            (slot_key, domain_key, destination_slug, name, sub, price, img, has_seats, has_rooms, details_json, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        `, [
            slot_key,
            resolvedDomain,
            normalizeSlug(destination_slug || 'all'),
            name,
            sub,
            parseFloat(price) || 0,
            img,
            has_seats ? 1 : 0,
            has_rooms ? 1 : 0,
            detailsJson
        ]);

        return res.status(201).json({
            success: true,
            message: `${slot_key.toUpperCase()} component added successfully!`,
            id: result.insertId
        });
    } catch (err) {
        console.error('createInventoryComponent error:', err);
        return res.status(500).json({ success: false, message: 'Failed to create inventory component', error: err.message });
    }
};

exports.updateInventoryComponent = async (req, res) => {
    try {
        const { id } = req.params;
        const { slot_key, domain_key, destination_slug, name, sub, price, img, has_seats, has_rooms, details, is_active } = req.body || {};
        const resolvedDomain = domain_key || (slot_key ? inferDomainKey(slot_key) : null);
        const detailsJson = details !== undefined ? (typeof details === 'string' ? details : JSON.stringify(details)) : null;
        const normDest = destination_slug ? normalizeSlug(destination_slug) : null;

        await pool.query(
            `UPDATE tour_planner_inventory SET
                slot_key = COALESCE(?, slot_key),
                domain_key = COALESCE(?, domain_key),
                destination_slug = COALESCE(?, destination_slug),
                name = COALESCE(?, name),
                sub = COALESCE(?, sub),
                price = COALESCE(?, price),
                img = COALESCE(?, img),
                has_seats = COALESCE(?, has_seats),
                has_rooms = COALESCE(?, has_rooms),
                details_json = COALESCE(?, details_json),
                is_active = COALESCE(?, is_active)
             WHERE id = ?`,
            [
                slot_key || null, resolvedDomain, normDest, name || null, sub !== undefined ? sub : null,
                price !== undefined ? (parseFloat(price) || 0) : null, img || null,
                has_seats !== undefined ? (has_seats ? 1 : 0) : null,
                has_rooms !== undefined ? (has_rooms ? 1 : 0) : null,
                detailsJson, is_active !== undefined ? (is_active ? 1 : 0) : null, id
            ]
        );
        return res.json({ success: true, message: 'Inventory component updated.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update component', error: err.message });
    }
};

exports.toggleInventoryComponent = async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query('UPDATE tour_planner_inventory SET is_active = 1 - is_active WHERE id = ?', [id]);
        return res.json({ success: true, message: 'Inventory visibility toggled.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to toggle component', error: err.message });
    }
};

function extractHighlightsObj(raw) {
    if (!raw) return {};
    try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (Array.isArray(parsed)) return { items: parsed };
        if (parsed && typeof parsed === 'object') return { ...parsed };
    } catch {}
    return {};
}

function cleanIdArray(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    return list.map(n => parseInt(n, 10)).filter(n => Number.isInteger(n) && n > 0 && !seen.has(n) && seen.add(n));
}

exports.deleteInventoryComponent = async (req, res) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        await cascadeDeleteInventory(conn, [req.params.id]);
        await conn.commit();
        return res.json({ success: true, message: 'Inventory item removed from all synced modules.' });
    } catch (err) {
        await conn.rollback().catch(() => {});
        return res.status(500).json({ success: false, message: 'Failed to delete component', error: err.message });
    } finally {
        conn.release();
    }
};

/**
 * 8. Tour Packages Management (Package Creator & Studio)
 */
exports.getAdminPackages = async (req, res) => {
    try {
        const [packages] = await pool.query(`
            SELECT p.*, d.name_en AS destination_name, d.image_url AS destination_image
            FROM packages p
            LEFT JOIN destinations d ON p.destination_id = d.id
            ORDER BY p.id DESC
        `);
        const enriched = packages.map(p => {
            const hl = extractHighlightsObj(p.highlights_json);
            return {
                ...p,
                vehicle_ids: cleanIdArray(hl.vehicle_ids),
                highlights: Array.isArray(hl.items) ? hl.items : []
            };
        });
        return res.json({ success: true, count: enriched.length, packages: enriched });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load packages', error: err.message });
    }
};

exports.createAdminPackage = async (req, res) => {
    try {
        const {
            destination_id = 9,
            title_en,
            title_bn = '',
            duration_days = 3,
            price_bdt = 10000,
            price_usd = 100,
            included_services = 'AC Bus Transport, Luxury Hotel Stay, Breakfast, Sightseeing Guide',
            discount_percent = 0,
            category = 'Beach & Adventure',
            image_url = null,
            operator_name = 'TravelUp Curated',
            itinerary_json = null,
            highlights_json = null,
            vehicle_ids = []
        } = req.body;

        if (!title_en) {
            return res.status(400).json({ success: false, message: 'Package title is required.' });
        }

        const itJson = itinerary_json ? (typeof itinerary_json === 'string' ? itinerary_json : JSON.stringify(itinerary_json)) : null;
        const baseHl = extractHighlightsObj(highlights_json);
        const cleanVeh = cleanIdArray(vehicle_ids);
        if (cleanVeh.length) baseHl.vehicle_ids = cleanVeh;
        const hlJson = Object.keys(baseHl).length ? JSON.stringify(baseHl) : null;

        const [result] = await pool.query(`
            INSERT INTO packages 
            (destination_id, title_en, title_bn, duration_days, price_bdt, price_usd, included_services, discount_percent, category, image_url, operator_name, itinerary_json, highlights_json, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        `, [
            destination_id,
            title_en,
            title_bn || title_en,
            parseInt(duration_days) || 3,
            parseFloat(price_bdt) || 0,
            parseFloat(price_usd) || 0,
            included_services,
            parseFloat(discount_percent) || 0,
            category,
            image_url,
            operator_name,
            itJson,
            hlJson
        ]);

        return res.status(201).json({
            success: true,
            message: 'Tour Package created and published successfully!',
            package_id: result.insertId
        });
    } catch (err) {
        console.error('createAdminPackage error:', err);
        return res.status(500).json({ success: false, message: 'Failed to create tour package', error: err.message });
    }
};

exports.updateAdminPackage = async (req, res) => {
    try {
        const { id } = req.params;
        const b = req.body || {};
        const itJson = b.itinerary_json !== undefined ? (typeof b.itinerary_json === 'string' ? b.itinerary_json : JSON.stringify(b.itinerary_json)) : null;

        let nextHlJson = null;
        if (b.vehicle_ids !== undefined || b.highlights_json !== undefined) {
            const [cur] = await pool.query('SELECT highlights_json FROM packages WHERE id = ?', [id]);
            const curObj = extractHighlightsObj(cur[0]?.highlights_json);
            const patchObj = b.highlights_json !== undefined ? extractHighlightsObj(b.highlights_json) : {};
            const merged = { ...curObj, ...patchObj };
            if (b.vehicle_ids !== undefined) merged.vehicle_ids = cleanIdArray(b.vehicle_ids);
            nextHlJson = JSON.stringify(merged);
        }

        await pool.query(
            `UPDATE packages SET
                destination_id = COALESCE(?, destination_id),
                title_en = COALESCE(?, title_en),
                title_bn = COALESCE(?, title_bn),
                duration_days = COALESCE(?, duration_days),
                price_bdt = COALESCE(?, price_bdt),
                price_usd = COALESCE(?, price_usd),
                included_services = COALESCE(?, included_services),
                discount_percent = COALESCE(?, discount_percent),
                category = COALESCE(?, category),
                image_url = COALESCE(?, image_url),
                operator_name = COALESCE(?, operator_name),
                itinerary_json = COALESCE(?, itinerary_json),
                highlights_json = COALESCE(?, highlights_json),
                is_active = COALESCE(?, is_active)
             WHERE id = ?`,
            [
                b.destination_id || null, b.title_en || null, b.title_bn || null,
                b.duration_days !== undefined ? parseInt(b.duration_days, 10) : null,
                b.price_bdt !== undefined ? parseFloat(b.price_bdt) : null,
                b.price_usd !== undefined ? parseFloat(b.price_usd) : null,
                b.included_services !== undefined ? b.included_services : null,
                b.discount_percent !== undefined ? parseInt(b.discount_percent, 10) : null,
                b.category || null, b.image_url || null, b.operator_name || null, itJson,
                nextHlJson,
                b.is_active !== undefined ? (b.is_active ? 1 : 0) : null, id
            ]
        );
        return res.json({ success: true, message: 'Tour package updated.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update package', error: err.message });
    }
};

exports.toggleAdminPackage = async (req, res) => {
    try {
        await pool.query('UPDATE packages SET is_active = 1 - is_active WHERE id = ?', [req.params.id]);
        return res.json({ success: true, message: 'Package status toggled.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to toggle package', error: err.message });
    }
};

exports.deleteAdminPackage = async (req, res) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        await cascadeDeletePackages(conn, [req.params.id]);
        await conn.commit();
        return res.json({ success: true, message: 'Package deleted from all linked modules.' });
    } catch (err) {
        await conn.rollback().catch(() => {});
        return res.status(500).json({ success: false, message: 'Failed to delete package', error: err.message });
    } finally {
        conn.release();
    }
};
