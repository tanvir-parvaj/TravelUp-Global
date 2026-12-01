const { pool } = require('../config/db');
const catalogController = require('./catalogController');
const { normalizeSlug } = require('../utils/slugs');
const { logSecurityAudit, getClientIp } = require('../utils/security');

// Helper: resolve partner operator record
async function getPartnerOperator(user) {
    if (user.organization_id) {
        const [rows] = await pool.query('SELECT * FROM transit_operators WHERE id = ? LIMIT 1', [user.organization_id]);
        if (rows.length > 0) return rows[0];
    }
    if (user.organization) {
        const [rows] = await pool.query('SELECT * FROM transit_operators WHERE LOWER(name) = LOWER(?) LIMIT 1', [user.organization]);
        if (rows.length > 0) return rows[0];
    }
    return null;
}

exports.getPartnerOverview = async (req, res) => {
    try {
        const op = await getPartnerOperator(req.user);
        if (!op) {
            return res.json({
                success: true,
                operator: null,
                stats: { vehicles: 0, inventory_items: 0, bookings: 0, revenue_bdt: 0 }
            });
        }

        const [[vehRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM transit_vehicles WHERE operator_id = ? AND is_active = 1', [op.id]);
        const [[invRow]] = await pool.query('SELECT COUNT(*) AS cnt FROM tour_planner_inventory WHERE operator_id = ? AND is_active = 1', [op.id]);
        const [trips] = await pool.query(
            `SELECT id, trip_code, origin_upazila, destination_slug, departure_date, travelers_count, grand_total, status, lead_name, lead_phone, components_data
             FROM tour_planner_trips
             WHERE components_data LIKE CONCAT('%"operator_id":', ?, '%')
                OR components_data LIKE CONCAT('%', ?, '%')
             ORDER BY id DESC LIMIT 50`,
            [op.id, op.name]
        );

        const revenue = trips.reduce((acc, t) => acc + (parseFloat(t.grand_total) || 0), 0);

        return res.json({
            success: true,
            operator: op,
            stats: {
                vehicles: vehRow.cnt,
                inventory_items: invRow.cnt,
                bookings: trips.length,
                revenue_bdt: revenue
            }
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load partner overview', error: err.message });
    }
};

exports.getPartnerVehicles = async (req, res) => {
    try {
        const op = await getPartnerOperator(req.user);
        if (!op) return res.json({ success: true, vehicles: [] });
        const [rows] = await pool.query('SELECT * FROM transit_vehicles WHERE operator_id = ? ORDER BY id DESC', [op.id]);
        return res.json({ success: true, vehicles: rows.map(catalogController.formatVehicleRow) });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load partner vehicles', error: err.message });
    }
};

exports.getPartnerInventory = async (req, res) => {
    try {
        const op = await getPartnerOperator(req.user);
        if (!op) return res.json({ success: true, items: [] });
        const [rows] = await pool.query('SELECT * FROM tour_planner_inventory WHERE operator_id = ? ORDER BY id DESC', [op.id]);
        return res.json({ success: true, items: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load partner inventory', error: err.message });
    }
};

exports.createPartnerInventory = async (req, res) => {
    try {
        const op = await getPartnerOperator(req.user);
        if (!op) return res.status(403).json({ success: false, message: 'No linked operator organization found.' });

        const { slot_key = 'hotel', domain_key = 'accommodation', destination_slug = 'all', name, sub = '', price = 0, img, has_rooms = 0 } = req.body || {};
        if (!name) return res.status(400).json({ success: false, message: 'Service/Property name is required.' });

        const [ins] = await pool.query(
            `INSERT INTO tour_planner_inventory
             (slot_key, domain_key, operator_id, destination_slug, name, sub, price, img, has_seats, has_rooms, details_json, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 1)`,
            [slot_key, domain_key, op.id, normalizeSlug(destination_slug || 'all'), name.trim(), sub, parseFloat(price) || 0, img || 'images/categories/cat_accommodation.png', has_rooms ? 1 : 0, JSON.stringify({ operator: op.name })]
        );
        return res.status(201).json({ success: true, message: 'Inventory item published!', id: ins.insertId });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to create inventory item', error: err.message });
    }
};

exports.deletePartnerInventory = async (req, res) => {
    try {
        const op = await getPartnerOperator(req.user);
        if (!op) return res.status(403).json({ success: false, message: 'No linked operator organization.' });
        await pool.query('DELETE FROM tour_planner_inventory WHERE id = ? AND operator_id = ?', [req.params.id, op.id]);
        return res.json({ success: true, message: 'Inventory item deleted.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to delete inventory item', error: err.message });
    }
};

exports.getPartnerBookings = async (req, res) => {
    try {
        const op = await getPartnerOperator(req.user);
        if (!op) return res.json({ success: true, bookings: [] });
        const [rows] = await pool.query(
            `SELECT id, trip_code, trip_type, origin_upazila, destination_slug, departure_date,
                    travelers_count, grand_total, lead_name, lead_phone, status, payment_status, created_at
             FROM tour_planner_trips
             WHERE components_data LIKE CONCAT('%"operator_id":', ?, '%')
                OR components_data LIKE CONCAT('%', ?, '%')
             ORDER BY id DESC LIMIT 100`,
            [op.id, op.name]
        );
        return res.json({ success: true, bookings: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load partner bookings', error: err.message });
    }
};

exports.verifyBoardingTicket = async (req, res) => {
    try {
        const op = await getPartnerOperator(req.user);
        const { trip_code } = req.body || {};
        if (!trip_code) return res.status(400).json({ success: false, message: 'PNR / Trip Code is required.' });

        const [rows] = await pool.query('SELECT * FROM tour_planner_trips WHERE trip_code = ? LIMIT 1', [trip_code.trim()]);
        if (rows.length === 0) return res.status(404).json({ success: false, message: 'Ticket PNR not found.' });

        const trip = rows[0];
        if (op && !String(trip.components_data || '').includes(op.name) && req.user.role !== 'super_admin') {
            return res.status(403).json({ success: false, message: 'This ticket does not belong to your operator fleet.' });
        }

        await logSecurityAudit(pool, {
            userId: req.user.id,
            email: req.user.email,
            role: req.user.role,
            action: 'TICKET_BOARDING_VERIFIED',
            targetType: 'tour_planner_trips',
            targetId: trip.trip_code,
            ip: getClientIp(req)
        });

        return res.json({
            success: true,
            message: `Boarding verified for PNR ${trip.trip_code}`,
            ticket: {
                trip_code: trip.trip_code,
                lead_name: trip.lead_name,
                lead_phone: trip.lead_phone,
                route: `${trip.origin_upazila} -> ${trip.destination_slug}`,
                departure_date: trip.departure_date,
                travelers_count: trip.travelers_count,
                status: trip.status,
                payment_status: trip.payment_status
            }
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to verify boarding ticket', error: err.message });
    }
};
