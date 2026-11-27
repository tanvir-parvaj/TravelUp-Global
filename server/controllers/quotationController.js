const { pool } = require('../config/db');
const { normalizeRole } = require('../utils/security');

/**
 * Scenario 11: Corporate B2B Automated Quotation Engine (Persisted in MySQL)
 * Calculates volume tiered discounts, 15% NBR VAT (Mushak-6.3), and 5% AIT
 */
exports.generateCorporateQuotation = async (req, res) => {
    try {
        const {
            company_name,
            contact_person,
            email,
            phone,
            destination = 'Sreemangal',
            delegates_count = 25,
            duration_days = 3,
            bus_type = '30_seat_ac_charter',
            rooms_type = 'twin_sharing',
            include_conference_hall = true,
            include_buffet_catering = true
        } = req.body || {};

        const count = Math.max(1, parseInt(delegates_count, 10) || 25);
        const days = Math.max(1, parseInt(duration_days, 10) || 3);

        // Server-calculated rates
        let busCharterRate = 35000;
        if (bus_type === 'scania_vip') busCharterRate = 55000;
        if (count > 30) busCharterRate *= Math.ceil(count / 30);

        const roomCount = rooms_type === 'single_executive' ? count : Math.ceil(count / 2);
        const roomNightRate = rooms_type === 'single_executive' ? 5800 : 4200;
        const totalRoomCost = roomCount * roomNightRate * Math.max(1, days - 1);

        const conferenceHallRate = include_conference_hall ? (15000 * Math.max(1, days - 1)) : 0;
        const cateringPerPersonPerDay = include_buffet_catering ? 1200 : 0;
        const totalCateringCost = count * cateringPerPersonPerDay * days;

        const subtotal = busCharterRate + totalRoomCost + conferenceHallRate + totalCateringCost;

        let discountPercent = 0;
        if (count >= 50) discountPercent = 10;
        else if (count >= 20) discountPercent = 5;

        const discountAmount = Math.round((subtotal * discountPercent) / 100);
        const netBaseAmount = subtotal - discountAmount;

        // 15% NBR VAT + 5% AIT
        const vatAmount = Math.round(netBaseAmount * 0.15);
        const aitAmount = Math.round(netBaseAmount * 0.05);
        const grandTotal = netBaseAmount + vatAmount + aitAmount;
        const perEmployeeCost = Math.round(grandTotal / count);

        const quotationRef = 'CORP-' + Date.now().toString(36).toUpperCase() + '-' + count;
        const compName = (company_name || (req.user && req.user.organization) || 'Corporate Client').trim();
        const contPerson = (contact_person || (req.user && req.user.name) || 'HR Coordinator').trim();
        const contEmail = (email || (req.user && req.user.email) || 'corporate@travelupglobal.com').trim();
        const contPhone = (phone || '+880 1800-000000').trim();
        const ownerId = req.user ? req.user.id : null;

        await pool.query(
            `INSERT INTO corporate_quotations
             (quotation_ref, user_id, company_name, contact_person, email, phone, destination, delegates_count, duration_days,
              bus_type, rooms_type, include_conference_hall, include_buffet_catering, gross_subtotal, discount_percent,
              discount_amount, net_taxable_base, vat_amount, ait_amount, grand_total_bdt, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted')`,
            [
                quotationRef, ownerId, compName, contPerson, contEmail, contPhone, destination, count, days,
                bus_type, rooms_type, include_conference_hall ? 1 : 0, include_buffet_catering ? 1 : 0,
                subtotal, discountPercent, discountAmount, netBaseAmount, vatAmount, aitAmount, grandTotal
            ]
        );

        return res.status(201).json({
            success: true,
            quotation_ref: quotationRef,
            generated_at: new Date().toISOString(),
            company: { name: compName, contact_person: contPerson, email: contEmail, phone: contPhone },
            specifications: {
                destination,
                delegates_count: count,
                duration: `${days} Days, ${Math.max(1, days - 1)} Nights`,
                transport: bus_type === 'scania_vip' ? 'VIP Scania Multi-Axle Charter' : 'Dedicated 30-Seat AC Bus Charter',
                lodging: `${roomCount} Rooms (${rooms_type})`,
                conference_hall: include_conference_hall ? 'Complimentary Audio-Visual Conference Hall' : 'Not Included',
                catering: include_buffet_catering ? 'Full Board Corporate Buffet' : 'Basic'
            },
            financial_breakdown: {
                bus_charter: busCharterRate,
                lodging_rooms: totalRoomCost,
                conference_facility: conferenceHallRate,
                catering: totalCateringCost,
                gross_subtotal: subtotal,
                volume_discount_percent: discountPercent,
                volume_discount_amount: discountAmount,
                net_taxable_base: netBaseAmount,
                nbr_vat_15_percent: vatAmount,
                advance_income_tax_ait_5_percent: aitAmount,
                grand_total_bdt: grandTotal,
                per_employee_cost_bdt: perEmployeeCost
            },
            compliance_notice: 'Official NBR VAT (Mushak-6.3) and AIT tax invoice issued upon corporate PO approval.'
        });
    } catch (error) {
        console.error('Corporate quotation error:', error);
        return res.status(500).json({ success: false, message: 'Failed to generate quotation', error: error.message });
    }
};

exports.getMyQuotations = async (req, res) => {
    try {
        const role = normalizeRole(req.user.role);
        let rows;
        if (role === 'super_admin' || role === 'ops_manager' || role === 'finance_officer') {
            [rows] = await pool.query('SELECT * FROM corporate_quotations ORDER BY id DESC LIMIT 100');
        } else {
            [rows] = await pool.query(
                'SELECT * FROM corporate_quotations WHERE user_id = ? OR LOWER(email) = LOWER(?) ORDER BY id DESC LIMIT 50',
                [req.user.id, req.user.email]
            );
        }
        return res.json({ success: true, count: rows.length, quotations: rows });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to load quotations', error: err.message });
    }
};

exports.updateQuotationStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body || {};
        if (!['draft', 'submitted', 'approved', 'invoiced'].includes(status)) {
            return res.status(400).json({ success: false, message: 'Invalid quotation status.' });
        }
        await pool.query('UPDATE corporate_quotations SET status = ? WHERE id = ?', [status, id]);
        return res.json({ success: true, message: `Quotation status updated to '${status}'.` });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update quotation', error: err.message });
    }
};
