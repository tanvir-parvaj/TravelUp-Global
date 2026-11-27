const { pool } = require('../config/db');

// Get all packages with destination info
exports.getAllPackages = async (req, res) => {
    try {
        const query = `
            SELECT p.*, d.name_en AS destination_name_en, d.name_bn AS destination_name_bn, 
                   d.image_url AS destination_image, d.city, d.country
            FROM packages p
            JOIN destinations d ON p.destination_id = d.id
            ORDER BY p.id ASC
        `;
        const [packages] = await pool.query(query);

        return res.json({
            success: true,
            count: packages.length,
            data: packages
        });
    } catch (error) {
        console.error('Error fetching packages:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch packages', error: error.message });
    }
};

// Get single package details
exports.getPackageById = async (req, res) => {
    try {
        const { id } = req.params;
        const query = `
            SELECT p.*, d.name_en AS destination_name_en, d.name_bn AS destination_name_bn, 
                   d.image_url AS destination_image, d.city, d.country, d.description_en AS dest_desc
            FROM packages p
            JOIN destinations d ON p.destination_id = d.id
            WHERE p.id = ?
        `;
        const [packages] = await pool.query(query, [id]);

        if (packages.length === 0) {
            return res.status(404).json({ success: false, message: 'Package not found' });
        }

        return res.json({
            success: true,
            data: packages[0]
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Failed to fetch package', error: error.message });
    }
};

// Public Live Coupon Validator (MySQL coupons table)
exports.validateCoupon = async (req, res) => {
    try {
        const code = String(req.query.code || (req.body && req.body.code) || '').trim().toUpperCase();
        const amount = parseFloat(req.query.amount || (req.body && req.body.amount) || 0) || 0;
        if (!code) {
            return res.status(400).json({ success: false, message: 'Coupon code is required.' });
        }
        const [rows] = await pool.query(
            `SELECT * FROM coupons WHERE UPPER(code) = ? AND status = 'active' LIMIT 1`,
            [code]
        );
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: `Coupon '${code}' is invalid or inactive.` });
        }
        const c = rows[0];
        if (c.valid_until && new Date(c.valid_until) < new Date(new Date().toDateString())) {
            return res.status(400).json({ success: false, message: `Coupon '${code}' expired on ${c.valid_until}.` });
        }
        if (c.usage_limit && c.used_count >= c.usage_limit) {
            return res.status(400).json({ success: false, message: `Coupon '${code}' has reached its redemption limit.` });
        }
        const minAmt = parseFloat(c.min_booking_amount) || 0;
        if (amount > 0 && amount < minAmt) {
            return res.status(400).json({ success: false, message: `Minimum order of BDT ${minAmt.toLocaleString()} required for '${code}'.` });
        }

        const val = parseFloat(c.discount_value) || 0;
        let discount = c.discount_type === 'percentage' ? Math.round((amount * val) / 100) : val;
        const maxDisc = parseFloat(c.max_discount_amount) || 0;
        if (maxDisc > 0 && discount > maxDisc) discount = maxDisc;

        return res.json({
            success: true,
            coupon: {
                id: c.id,
                code: c.code,
                title: c.title,
                discount_type: c.discount_type,
                discount_value: val,
                calculated_discount: discount
            }
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to validate coupon', error: err.message });
    }
};
