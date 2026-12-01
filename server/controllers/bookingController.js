const { pool } = require('../config/db');
const crypto = require('crypto');
const pricingService = require('../services/pricingService');
const { normalizeRole, INTERNAL_STAFF_ROLES } = require('../utils/security');

async function buildSplitGroupResponse(bookingRef) {
    const [[group]] = await pool.query('SELECT * FROM split_bill_groups WHERE booking_ref = ? LIMIT 1', [bookingRef]);
    if (!group) return null;

    const [members] = await pool.query(
        'SELECT id, member_index, name, email, share_amount, paid, payment_method, trx_id, paid_at FROM split_bill_members WHERE group_id = ? ORDER BY member_index ASC',
        [group.id]
    );

    const paidCount = members.filter(m => Boolean(m.paid)).length;
    const totalCount = Math.max(1, members.length || group.travelers_count);

    return {
        booking_ref: group.booking_ref,
        total_amount: parseFloat(group.total_amount),
        travelers_count: group.travelers_count,
        share_per_person: parseFloat(group.share_per_person),
        currency: group.currency || 'BDT',
        members: members.map(m => ({
            id: m.member_index,
            db_id: m.id,
            name: m.name,
            email: m.email,
            share: parseFloat(m.share_amount),
            paid: Boolean(m.paid),
            method: m.payment_method,
            trx_id: m.trx_id,
            paid_at: m.paid_at
        })),
        quorum_percentage: Math.round((paidCount / totalCount) * 100),
        shareable_link: `/traveler-portal.html?split=${encodeURIComponent(group.booking_ref)}`
    };
}

// Create a booking (Authenticated user required; user_id derived strictly from req.user)
exports.createBooking = async (req, res) => {
    const conn = await pool.getConnection();
    try {
        const userId = req.user.id;
        const {
            destination_id = 1,
            package_id = null,
            start_date,
            travelers_count = 1,
            total_price,
            currency = 'BDT',
            coupon_code = null,
            payment_method = 'SSLCommerz',
            special_notes = '',
            passport_expiry_date = null,
            is_split_bill = false,
            split_members = []
        } = req.body || {};

        const pax = Math.max(1, parseInt(travelers_count, 10) || 1);

        // ICAO Passport 6-Month (180-Day) Validity Guard
        if (passport_expiry_date && start_date) {
            const departure = new Date(start_date);
            const expiry = new Date(passport_expiry_date);
            const diffDays = Math.ceil((expiry - departure) / (1000 * 60 * 60 * 24));

            if (diffDays < 180) {
                return res.status(400).json({
                    success: false,
                    is_passport_violation: true,
                    days_remaining: diffDays,
                    message: `ICAO Compliance Violation: Passport expires in only ${diffDays} days from departure date. International aviation law requires at least 180 days (6 months) validity.`
                });
            }
        }

        const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
        const bookingRef = 'TB-' + Date.now().toString(36).toUpperCase() + '-' + randSuffix;
        const startDateStr = start_date || new Date().toISOString().slice(0, 10);

        await conn.beginTransaction();

        // Recompute authoritative price & promo discount strictly on server
        const pricing = await pricingService.recomputePackageBooking(conn, {
            package_id,
            destination_id,
            travelers_count: pax,
            coupon_code,
            fallback_amount: total_price
        });
        const amount = pricing.final_total_bdt;

        const [result] = await conn.query(
            `INSERT INTO bookings
             (booking_ref, user_id, destination_id, package_id, start_date, travelers_count, total_price, currency, coupon_code, discount_amount, status, payment_status, special_notes, is_group)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'unpaid', ?, ?)`,
            [bookingRef, userId, destination_id || null, package_id || null, startDateStr, pax, amount, currency, pricing.coupon_code, pricing.discount_amount, special_notes, is_split_bill ? 1 : 0]
        );

        const gatewayRef = 'PAY-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
        await conn.query(
            `INSERT INTO payment_transactions (gateway_ref, entity_type, entity_id, entity_ref, user_id, method, amount_bdt, currency, status, sandbox_mode)
             VALUES (?, 'package_booking', ?, ?, ?, ?, ?, ?, 'initiated', 1)`,
            [gatewayRef, result.insertId, bookingRef, userId, payment_method, amount, currency]
        );

        let splitBillData = null;
        if (is_split_bill && pax > 1) {
            const sharePerPerson = Math.round(amount / pax);
            const [grpIns] = await conn.query(
                `INSERT INTO split_bill_groups (booking_ref, owner_user_id, total_amount, travelers_count, share_per_person, currency)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [bookingRef, userId, amount, pax, sharePerPerson, currency]
            );

            const memberRows = Array.isArray(split_members) && split_members.length > 0
                ? split_members
                : Array.from({ length: pax }, (_, i) => ({
                    name: i === 0 ? (req.user.name || 'Lead Traveler') : `Traveler ${i + 1}`,
                    email: i === 0 ? req.user.email : null,
                    share: sharePerPerson,
                    paid: false
                }));

            for (let i = 0; i < memberRows.length; i++) {
                const m = memberRows[i];
                const paid = Boolean(m.paid);
                const trxId = paid ? (m.trx_id || gatewayRef) : null;
                await conn.query(
                    `INSERT INTO split_bill_members (group_id, member_index, name, email, share_amount, paid, payment_method, trx_id, paid_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        grpIns.insertId,
                        i + 1,
                        m.name || `Traveler ${i + 1}`,
                        m.email || null,
                        parseFloat(m.share_amount || m.share) || sharePerPerson,
                        paid ? 1 : 0,
                        paid ? payment_method : null,
                        trxId,
                        paid ? new Date() : null
                    ]
                );
            }
        }

        await conn.commit();
        if (is_split_bill && pax > 1) {
            splitBillData = await buildSplitGroupResponse(bookingRef);
        }

        return res.status(201).json({
            success: true,
            message: 'Booking created. Complete payment to confirm voucher.',
            booking_id: result.insertId,
            booking_ref: bookingRef,
            gateway_ref: gatewayRef,
            payment_required: true,
            status: 'pending',
            payment_status: 'unpaid',
            pricing,
            split_bill: splitBillData
        });
    } catch (error) {
        await conn.rollback().catch(() => {});
        console.error('Booking creation error:', error);
        return res.status(error.statusCode || 500).json({ success: false, message: error.message || 'Failed to create booking' });
    } finally {
        conn.release();
    }
};

// Get Split-Bill status from MySQL
exports.getSplitBillStatus = async (req, res) => {
    try {
        const { ref } = req.params;
        const splitData = await buildSplitGroupResponse(ref);
        if (!splitData) {
            return res.status(404).json({ success: false, message: `Split-bill group '${ref}' not found.` });
        }
        return res.json({ success: true, data: splitData });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Failed to fetch split-bill status', error: error.message });
    }
};

// Pay individual split-bill share (MySQL persisted)
exports.paySplitShare = async (req, res) => {
    try {
        const { ref } = req.params;
        const { member_id, trx_id, payment_method = 'bKash' } = req.body || {};

        const [[group]] = await pool.query('SELECT * FROM split_bill_groups WHERE booking_ref = ? LIMIT 1', [ref]);
        if (!group) {
            return res.status(404).json({ success: false, message: `Split-bill group '${ref}' not found.` });
        }

        const idx = parseInt(member_id, 10) || 1;
        const resolvedTrx = trx_id || ('TRX-' + Date.now().toString(36).toUpperCase());

        const [upd] = await pool.query(
            `UPDATE split_bill_members
             SET paid = 1, payment_method = ?, trx_id = ?, paid_at = NOW()
             WHERE group_id = ? AND (member_index = ? OR id = ?)`,
            [payment_method, resolvedTrx, group.id, idx, idx]
        );

        if (upd.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Group member not found in split ledger.' });
        }

        const updated = await buildSplitGroupResponse(ref);
        return res.json({
            success: true,
            message: `Share marked as paid via ${payment_method}!`,
            trx_id: resolvedTrx,
            data: updated
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Failed to process split payment', error: error.message });
    }
};

// Get authenticated user's bookings (staff may optionally filter by user_id)
exports.getUserBookings = async (req, res) => {
    try {
        const normRole = normalizeRole(req.user.role);
        const canQueryOthers = INTERNAL_STAFF_ROLES.includes(normRole);
        const userId = (canQueryOthers && req.query.user_id) ? parseInt(req.query.user_id, 10) : req.user.id;

        const query = `
            SELECT b.*,
                   COALESCE(d.name_en, p.title_en, 'Custom Travel Package') AS destination_name,
                   COALESCE(d.image_url, p.image_url) AS destination_image,
                   d.city, d.country
            FROM bookings b
            LEFT JOIN destinations d ON b.destination_id = d.id
            LEFT JOIN packages p ON b.package_id = p.id
            WHERE b.user_id = ?
            ORDER BY b.id DESC
        `;
        const [bookings] = await pool.query(query, [userId]);

        // Also include MySQL split-bill groups owned by or paid by user
        const [splits] = await pool.query(
            `SELECT DISTINCT g.booking_ref, g.total_amount, g.travelers_count, g.share_per_person, g.currency, g.created_at
             FROM split_bill_groups g
             LEFT JOIN split_bill_members m ON m.group_id = g.id
             WHERE g.owner_user_id = ? OR LOWER(m.email) = LOWER(?)
             ORDER BY g.id DESC LIMIT 20`,
            [userId, req.user.email]
        );

        return res.json({ success: true, data: bookings, split_groups: splits });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Failed to fetch user bookings', error: error.message });
    }
};

// Wishlist management (MySQL wishlists table)
exports.getWishlist = async (req, res) => {
    try {
        const [rows] = await pool.query(
            `SELECT w.*, d.name_en AS destination_name, d.image_url AS destination_image,
                    p.title_en AS package_title, p.price_bdt AS package_price, p.image_url AS package_image
             FROM wishlists w
             LEFT JOIN destinations d ON w.destination_id = d.id
             LEFT JOIN packages p ON w.package_id = p.id
             WHERE w.user_id = ?
             ORDER BY w.id DESC`,
            [req.user.id]
        );
        return res.json({ success: true, items: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load wishlist', error: err.message });
    }
};

exports.toggleWishlist = async (req, res) => {
    try {
        const { destination_id = null, package_id = null } = req.body || {};
        if (!destination_id && !package_id) {
            return res.status(400).json({ success: false, message: 'destination_id or package_id required.' });
        }
        const [ex] = await pool.query(
            `SELECT id FROM wishlists WHERE user_id = ? AND ((? IS NOT NULL AND package_id = ?) OR (? IS NOT NULL AND destination_id = ?)) LIMIT 1`,
            [req.user.id, package_id, package_id, destination_id, destination_id]
        );
        if (ex.length > 0) {
            await pool.query('DELETE FROM wishlists WHERE id = ?', [ex[0].id]);
            return res.json({ success: true, saved: false, message: 'Removed from wishlist.' });
        }
        await pool.query(
            `INSERT INTO wishlists (user_id, destination_id, package_id) VALUES (?, ?, ?)`,
            [req.user.id, destination_id || null, package_id || null]
        );
        return res.status(201).json({ success: true, saved: true, message: 'Saved to wishlist!' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Wishlist update failed', error: err.message });
    }
};
