const { pool } = require('../config/db');
const { logSecurityAudit, getClientIp } = require('../utils/security');

const FALLBACK_ALERTS = [
    {
        id: 1,
        destination_id: 1,
        title_en: 'Maritime Cautionary Signal No. 3 Advisory',
        title_bn: 'সমুদ্রবন্দরে ৩ নম্বর স্থানীয় সতর্ক সংকেত',
        severity: 'warning',
        message_en: 'Monitor Bay of Bengal ferry schedules before Teknaf - Saint Martin transit departures.',
        message_bn: 'টেকনাফ-সেন্টমার্টিন নৌযান যাত্রার পূর্বে আবহাওয়া সতর্কতা যাচাই করুন।',
        is_active: 1,
        created_at: new Date().toISOString()
    }
];

// Public active travel alerts (MySQL persisted)
exports.getActiveAlerts = async (req, res) => {
    try {
        const [alerts] = await pool.query(
            `SELECT a.*, d.name_en AS destination_name
             FROM travel_alerts a
             LEFT JOIN destinations d ON a.destination_id = d.id
             WHERE a.is_active = 1
             ORDER BY a.id DESC LIMIT 10`
        );
        return res.json({ success: true, count: alerts.length, data: alerts });
    } catch (error) {
        return res.json({ success: true, count: FALLBACK_ALERTS.length, data: FALLBACK_ALERTS });
    }
};

// Protected Ops Manager / Super Admin Alert Broadcast (Persisted in MySQL)
exports.broadcastAlert = async (req, res) => {
    try {
        const {
            destination_id = null,
            title_en,
            title_bn,
            severity = 'warning',
            message_en,
            message_bn,
            trigger_auto_refund = false
        } = req.body || {};

        if (!title_en || !message_en) {
            return res.status(400).json({ success: false, message: 'title_en and message_en are required.' });
        }

        const safeSeverity = ['info', 'warning', 'critical'].includes(severity) ? severity : 'warning';
        const [ins] = await pool.query(
            `INSERT INTO travel_alerts (destination_id, title_en, title_bn, severity, message_en, message_bn, is_active)
             VALUES (?, ?, ?, ?, ?, ?, 1)`,
            [destination_id || null, title_en.trim(), (title_bn || title_en).trim(), safeSeverity, message_en.trim(), (message_bn || message_en).trim()]
        );

        await logSecurityAudit(pool, {
            userId: req.user.id,
            email: req.user.email,
            role: req.user.role,
            action: 'TRAVEL_ALERT_BROADCAST',
            targetType: 'travel_alerts',
            targetId: ins.insertId,
            ip: getClientIp(req),
            metadata: { severity: safeSeverity, title_en }
        });

        let refundAudit = null;
        if (trigger_auto_refund && destination_id) {
            const [affected] = await pool.query(
                `UPDATE bookings SET status = 'cancelled', payment_status = 'refunded'
                 WHERE destination_id = ? AND status = 'confirmed' AND start_date >= CURDATE()`,
                [destination_id]
            );
            refundAudit = {
                event: 'Automated Meteorological Cancellation & Refund Queue',
                impacted_destination_id: destination_id,
                cancelled_reservations_count: affected.affectedRows || 0
            };
        }

        return res.status(201).json({
            success: true,
            message: 'Alert persisted and broadcasted successfully',
            alert: {
                id: ins.insertId,
                destination_id,
                title_en,
                severity: safeSeverity,
                message_en,
                is_active: 1,
                created_at: new Date().toISOString()
            },
            refund_audit: refundAudit
        });
    } catch (error) {
        console.error('Alert broadcast error:', error);
        return res.status(500).json({ success: false, message: 'Failed to broadcast alert', error: error.message });
    }
};
