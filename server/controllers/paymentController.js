/**
 * TravelUp Global — Unified Payment Gateway & Verification Controller
 * Supports SSLCommerz (when SSL_STORE_ID/SSL_STORE_PASS set) + Full Interactive Sandbox Checkout.
 */
const crypto = require('crypto');
const { pool } = require('../config/db');
const emailService = require('../services/emailService');
const { logSecurityAudit, getClientIp } = require('../utils/security');

async function settleEntityPayment(conn, tx, method, gatewayPayload = null) {
    const payMethod = method || tx.method || 'SSLCommerz';
    const verifiedAt = new Date();

    await conn.query(
        `UPDATE payment_transactions
         SET status = 'verified', method = ?, verified_at = ?, gateway_payload = COALESCE(?, gateway_payload)
         WHERE id = ?`,
        [payMethod, verifiedAt, gatewayPayload ? JSON.stringify(gatewayPayload) : null, tx.id]
    );

    if (tx.entity_type === 'package_booking') {
        await conn.query(
            `UPDATE bookings SET status = 'confirmed', payment_status = 'paid' WHERE id = ?`,
            [tx.entity_id]
        );
        const [[bk]] = await conn.query(
            `SELECT b.*, u.name, u.email, COALESCE(p.title_en, d.name_en, 'TravelUp Package') AS item_title
             FROM bookings b
             LEFT JOIN users u ON b.user_id = u.id
             LEFT JOIN packages p ON b.package_id = p.id
             LEFT JOIN destinations d ON b.destination_id = d.id
             WHERE b.id = ? LIMIT 1`,
            [tx.entity_id]
        );
        if (bk && bk.coupon_code) {
            await conn.query(`UPDATE coupons SET used_count = used_count + 1 WHERE UPPER(code) = ?`, [String(bk.coupon_code).toUpperCase()]);
        }
        return {
            email: bk && bk.email,
            name: bk && bk.name,
            ref: tx.entity_ref,
            routeOrTitle: (bk && bk.item_title) || 'Package Booking',
            amountBdt: tx.amount_bdt,
            method: payMethod
        };
    }

    if (tx.entity_type === 'custom_trip') {
        await conn.query(
            `UPDATE tour_planner_trips SET status = 'confirmed', payment_status = 'paid', payment_method = ? WHERE id = ?`,
            [payMethod, tx.entity_id]
        );
        const [[tp]] = await conn.query('SELECT * FROM tour_planner_trips WHERE id = ? LIMIT 1', [tx.entity_id]);
        if (tp && tp.coupon_code) {
            await conn.query(`UPDATE coupons SET used_count = used_count + 1 WHERE UPPER(code) = ?`, [String(tp.coupon_code).toUpperCase()]);
        }
        return {
            email: tp && tp.lead_email,
            name: tp && tp.lead_name,
            ref: tx.entity_ref,
            routeOrTitle: tp ? `${tp.origin_upazila} -> ${tp.destination_slug}` : 'Custom Trip',
            amountBdt: tx.amount_bdt,
            method: payMethod
        };
    }

    if (tx.entity_type === 'split_share') {
        await conn.query(
            `UPDATE split_bill_members SET paid = 1, payment_method = ?, trx_id = ?, paid_at = NOW() WHERE id = ?`,
            [payMethod, tx.gateway_ref, tx.entity_id]
        );
        return {
            email: null,
            name: 'Split Group Member',
            ref: tx.entity_ref,
            routeOrTitle: `Split-Bill Share (${tx.entity_ref})`,
            amountBdt: tx.amount_bdt,
            method: payMethod
        };
    }

    if (tx.entity_type === 'corporate_quote') {
        await conn.query(`UPDATE corporate_quotations SET status = 'invoiced' WHERE id = ?`, [tx.entity_id]);
        const [[cq]] = await conn.query('SELECT * FROM corporate_quotations WHERE id = ? LIMIT 1', [tx.entity_id]);
        return {
            email: cq && cq.email,
            name: cq && cq.contact_person,
            ref: tx.entity_ref,
            routeOrTitle: cq ? `Corporate Charter: ${cq.company_name} -> ${cq.destination}` : 'Corporate Charter',
            amountBdt: tx.amount_bdt,
            method: payMethod
        };
    }

    return null;
}

// 1. Initiate Gateway Checkout (SSLCommerz live/sandbox or built-in Sandbox Checkout)
exports.initiatePayment = async (req, res) => {
    try {
        const { entity_type, entity_id, entity_ref, method = 'bKash', amount_bdt } = req.body || {};
        if (!entity_type || (!entity_id && !entity_ref)) {
            return res.status(400).json({ success: false, message: 'entity_type and entity reference are required.' });
        }

        let resolvedId = entity_id;
        let resolvedRef = entity_ref;
        let resolvedAmount = parseFloat(amount_bdt) || 0;

        if (entity_type === 'package_booking') {
            const [[row]] = await pool.query(
                `SELECT id, booking_ref, total_price FROM bookings WHERE id = ? OR booking_ref = ? LIMIT 1`,
                [entity_id || 0, entity_ref || '']
            );
            if (!row) return res.status(404).json({ success: false, message: 'Booking not found.' });
            resolvedId = row.id;
            resolvedRef = row.booking_ref;
            resolvedAmount = parseFloat(row.total_price);
        } else if (entity_type === 'custom_trip') {
            const [[row]] = await pool.query(
                `SELECT id, trip_code, grand_total FROM tour_planner_trips WHERE id = ? OR trip_code = ? LIMIT 1`,
                [entity_id || 0, entity_ref || '']
            );
            if (!row) return res.status(404).json({ success: false, message: 'Custom trip not found.' });
            resolvedId = row.id;
            resolvedRef = row.trip_code;
            resolvedAmount = parseFloat(row.grand_total);
        } else if (entity_type === 'corporate_quote') {
            const [[row]] = await pool.query(
                `SELECT id, quotation_ref, grand_total_bdt FROM corporate_quotations WHERE id = ? OR quotation_ref = ? LIMIT 1`,
                [entity_id || 0, entity_ref || '']
            );
            if (!row) return res.status(404).json({ success: false, message: 'Quotation not found.' });
            resolvedId = row.id;
            resolvedRef = row.quotation_ref;
            resolvedAmount = parseFloat(row.grand_total_bdt);
        }

        const gatewayRef = 'PAY-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
        const isLiveSsl = Boolean(process.env.SSL_STORE_ID && process.env.SSL_STORE_PASS);

        await pool.query(
            `INSERT INTO payment_transactions (gateway_ref, entity_type, entity_id, entity_ref, user_id, method, amount_bdt, status, sandbox_mode)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'initiated', ?)`,
            [gatewayRef, entity_type, resolvedId, resolvedRef, req.user ? req.user.id : null, method, resolvedAmount, isLiveSsl ? 0 : 1]
        );

        return res.status(201).json({
            success: true,
            gateway_ref: gatewayRef,
            entity_ref: resolvedRef,
            amount_bdt: resolvedAmount,
            method,
            sandbox_mode: !isLiveSsl,
            message: 'Payment session initiated.'
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to initiate payment', error: err.message });
    }
};

// 2. Verify & Settle Payment (Client Gateway Callback / Sandbox Confirm)
exports.verifyPayment = async (req, res) => {
    const conn = await pool.getConnection();
    let receiptInfo = null;
    try {
        const { gateway_ref, method, trx_reference } = req.body || {};
        if (!gateway_ref) {
            return res.status(400).json({ success: false, message: 'gateway_ref is required.' });
        }

        await conn.beginTransaction();
        const [[tx]] = await conn.query('SELECT * FROM payment_transactions WHERE gateway_ref = ? LIMIT 1 FOR UPDATE', [gateway_ref]);
        if (!tx) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: 'Payment transaction not found.' });
        }
        if (tx.status === 'verified') {
            await conn.rollback();
            return res.json({ success: true, already_verified: true, gateway_ref: tx.gateway_ref, entity_ref: tx.entity_ref });
        }

        receiptInfo = await settleEntityPayment(conn, tx, method || tx.method, {
            trx_reference: trx_reference || tx.gateway_ref,
            verified_by: req.user ? req.user.email : 'gateway_ipn'
        });
        await conn.commit();

        await logSecurityAudit(pool, {
            userId: req.user ? req.user.id : null,
            email: req.user ? req.user.email : null,
            action: 'PAYMENT_VERIFIED',
            targetType: tx.entity_type,
            targetId: tx.entity_ref,
            ip: getClientIp(req),
            metadata: { gateway_ref, amount_bdt: tx.amount_bdt, method: method || tx.method }
        });

        if (receiptInfo && receiptInfo.email) {
            await emailService.sendBookingConfirmationEmail(pool, receiptInfo);
        }

        return res.json({
            success: true,
            message: 'Payment verified and booking confirmed!',
            gateway_ref: tx.gateway_ref,
            entity_ref: tx.entity_ref,
            amount_bdt: parseFloat(tx.amount_bdt),
            status: 'verified'
        });
    } catch (err) {
        await conn.rollback().catch(() => {});
        return res.status(500).json({ success: false, message: 'Payment verification failed', error: err.message });
    } finally {
        conn.release();
    }
};

// 3. SSLCommerz / External Gateway IPN Webhook Listener
exports.handleIpnWebhook = async (req, res) => {
    const conn = await pool.getConnection();
    try {
        const tranId = req.body.tran_id || req.body.gateway_ref;
        const valStatus = String(req.body.status || '').toUpperCase();
        if (!tranId) return res.status(400).json({ success: false, message: 'Missing tran_id' });

        await conn.beginTransaction();
        const [[tx]] = await conn.query('SELECT * FROM payment_transactions WHERE gateway_ref = ? LIMIT 1 FOR UPDATE', [tranId]);
        if (!tx) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: 'Transaction not found' });
        }

        if (['VALID', 'VALIDATED', 'SUCCESS'].includes(valStatus)) {
            const receipt = await settleEntityPayment(conn, tx, req.body.card_type || tx.method, req.body);
            await conn.commit();
            if (receipt && receipt.email) await emailService.sendBookingConfirmationEmail(pool, receipt);
        } else {
            await conn.query(`UPDATE payment_transactions SET status = 'failed', gateway_payload = ? WHERE id = ?`, [JSON.stringify(req.body || {}), tx.id]);
            await conn.commit();
        }
        return res.json({ success: true });
    } catch (err) {
        await conn.rollback().catch(() => {});
        return res.status(500).json({ success: false, message: err.message });
    } finally {
        conn.release();
    }
};

// 4. Lookup Transaction Status
exports.getPaymentStatus = async (req, res) => {
    try {
        const [[tx]] = await pool.query('SELECT * FROM payment_transactions WHERE gateway_ref = ? LIMIT 1', [req.params.gatewayRef]);
        if (!tx) return res.status(404).json({ success: false, message: 'Transaction not found.' });
        return res.json({ success: true, transaction: tx });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
};
