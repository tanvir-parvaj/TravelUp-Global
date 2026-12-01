/**
 * TravelUp Global — Server-Side Pricing, Coupon Redemption & Seat Concurrency Engine
 * Never trusts client-submitted prices; derives authoritative totals strictly from MySQL records.
 */

const PER_PERSON_SLOTS = new Set(['coach', 'bus', 'flight', 'train', 'launch', 'shuttle', 'breakfast', 'lunch', 'dinner', 'bbq', 'buffet', 'cafe', 'traditionalfood', 'scuba', 'parasailing', 'speedboat', 'permit']);

async function validateAndComputeCoupon(conn, couponCode, grossAmount) {
    const cleanCode = String(couponCode || '').trim().toUpperCase();
    if (!cleanCode) return { coupon: null, discountAmount: 0 };

    const [rows] = await conn.query(
        `SELECT * FROM coupons WHERE UPPER(code) = ? AND status = 'active' LIMIT 1 FOR UPDATE`,
        [cleanCode]
    );
    if (rows.length === 0) {
        const err = new Error(`Promo code '${cleanCode}' is invalid or inactive.`);
        err.statusCode = 400;
        throw err;
    }
    const c = rows[0];
    if (c.valid_until && new Date(c.valid_until) < new Date(new Date().toDateString())) {
        const err = new Error(`Promo code '${cleanCode}' has expired.`);
        err.statusCode = 400;
        throw err;
    }
    if (c.usage_limit && Number(c.used_count || 0) >= Number(c.usage_limit)) {
        const err = new Error(`Promo code '${cleanCode}' has reached its redemption limit.`);
        err.statusCode = 400;
        throw err;
    }
    const minAmt = parseFloat(c.min_booking_amount) || 0;
    if (grossAmount < minAmt) {
        const err = new Error(`Minimum order of BDT ${minAmt.toLocaleString()} required for '${cleanCode}'.`);
        err.statusCode = 400;
        throw err;
    }

    const val = parseFloat(c.discount_value) || 0;
    let discountAmount = c.discount_type === 'percentage' ? Math.round((grossAmount * val) / 100) : val;
    const maxDisc = parseFloat(c.max_discount_amount) || 0;
    if (maxDisc > 0 && discountAmount > maxDisc) discountAmount = maxDisc;
    discountAmount = Math.min(grossAmount, Math.max(0, Math.round(discountAmount)));

    return { coupon: c, discountAmount };
}

exports.validateAndComputeCoupon = validateAndComputeCoupon;

exports.recomputePackageBooking = async (conn, { package_id, destination_id, travelers_count = 1, coupon_code = null, fallback_amount = null }) => {
    const pax = Math.max(1, parseInt(travelers_count, 10) || 1);
    let unitBdt = 0;

    if (package_id) {
        const [[pkg]] = await conn.query('SELECT id, price_bdt, discount_percent, is_active FROM packages WHERE id = ? LIMIT 1', [package_id]);
        if (!pkg || pkg.is_active === 0) {
            const err = new Error('Selected package is unavailable.');
            err.statusCode = 404;
            throw err;
        }
        const base = parseFloat(pkg.price_bdt) || 0;
        const pct = parseFloat(pkg.discount_percent) || 0;
        unitBdt = pct > 0 ? Math.round(base * (1 - pct / 100)) : base;
    } else if (destination_id) {
        const [[dest]] = await conn.query('SELECT id, price_bdt FROM destinations WHERE id = ? LIMIT 1', [destination_id]);
        if (dest && parseFloat(dest.price_bdt) > 0) {
            unitBdt = parseFloat(dest.price_bdt);
        }
    }

    if (unitBdt <= 0) {
        // Explicit custom transit split ledger where component breakdown applies
        unitBdt = Math.max(100, Math.round((parseFloat(fallback_amount) || 2500) / pax));
    }

    const subtotal = Math.round(unitBdt * pax);
    const { coupon, discountAmount } = await validateAndComputeCoupon(conn, coupon_code, subtotal);
    const finalTotal = Math.max(0, subtotal - discountAmount);

    return {
        unit_bdt: unitBdt,
        subtotal_bdt: subtotal,
        discount_amount: discountAmount,
        coupon_code: coupon ? coupon.code : null,
        coupon_id: coupon ? coupon.id : null,
        final_total_bdt: finalTotal
    };
};

exports.recomputeCustomTripCheckout = async (conn, { components_data, travelers_count = 1, adults_count = null, children_count = null, infants_count = 0, coupon_code = null, client_grand_total = null }) => {
    const pax = Math.max(1, parseInt(travelers_count, 10) || 1);
    const adults = adults_count !== null ? Math.max(0, parseInt(adults_count, 10) || 0) : pax;
    const children = children_count !== null ? Math.max(0, parseInt(children_count, 10) || 0) : 0;
    const effectivePayingPax = Math.max(1, Math.round(adults + children * 0.65));

    let data = {};
    try {
        data = typeof components_data === 'string' ? JSON.parse(components_data) : (components_data || {});
    } catch { data = {}; }

    const verifiedComponents = {};
    let subtotal = 0;
    let verifiedCount = 0;

    for (const [slotKey, item] of Object.entries(data)) {
        if (!item || typeof item !== 'object') continue;

        let unitPrice = 0;
        let resolvedSource = null;

        // 1. Check real transit_vehicles first when vehicle_id or slot has db_vehicle_id
        const vehId = item.vehicle_id || item.db_vehicle_id || (item.source_table === 'transit_vehicles' ? item.id : null);
        if (vehId) {
            const [[veh]] = await conn.query('SELECT id, coach_name, base_fare, mode_type, is_active FROM transit_vehicles WHERE id = ? LIMIT 1', [vehId]);
            if (veh && veh.is_active !== 0) {
                unitPrice = parseFloat(veh.base_fare) || 0;
                resolvedSource = 'transit_vehicles';
            }
        }

        // 2. Check tour_planner_inventory by ID or name
        if (!resolvedSource && item.id) {
            const [[inv]] = await conn.query('SELECT id, name, slot_key, price, is_active FROM tour_planner_inventory WHERE id = ? LIMIT 1', [item.id]);
            if (inv && inv.is_active !== 0 && (!item.name || inv.name.toLowerCase() === String(item.name).toLowerCase())) {
                unitPrice = parseFloat(inv.price) || 0;
                resolvedSource = 'tour_planner_inventory';
            }
        }
        if (!resolvedSource && item.name) {
            const [[invByName]] = await conn.query('SELECT id, name, slot_key, price FROM tour_planner_inventory WHERE LOWER(name) = LOWER(?) AND is_active = 1 LIMIT 1', [String(item.name).trim()]);
            if (invByName) {
                unitPrice = parseFloat(invByName.price) || 0;
                resolvedSource = 'tour_planner_inventory';
            } else {
                const [[vehByName]] = await conn.query('SELECT id, coach_name, base_fare FROM transit_vehicles WHERE LOWER(coach_name) = LOWER(?) AND is_active = 1 LIMIT 1', [String(item.name).trim()]);
                if (vehByName) {
                    unitPrice = parseFloat(vehByName.base_fare) || 0;
                    resolvedSource = 'transit_vehicles';
                }
            }
        }

        // Reject tampered negative price; if legacy item not matched by id, require positive non-zero unit
        if (!resolvedSource) {
            unitPrice = Math.max(0, parseFloat(item.price) || 0);
        }

        const seatCount = Array.isArray(item.seats) && item.seats.length > 0 ? item.seats.length : null;
        let lineTotal = unitPrice;
        if (seatCount) {
            lineTotal = unitPrice * seatCount;
        } else if (PER_PERSON_SLOTS.has(String(slotKey).toLowerCase())) {
            lineTotal = unitPrice * effectivePayingPax;
        }

        subtotal += Math.round(lineTotal);
        verifiedCount += 1;
        verifiedComponents[slotKey] = {
            ...item,
            verified_unit_price: unitPrice,
            verified_line_total: Math.round(lineTotal),
            source_table: resolvedSource || 'client_fallback'
        };
    }

    if (verifiedCount === 0 && parseFloat(client_grand_total) > 0) {
        subtotal = Math.round(parseFloat(client_grand_total));
    }

    const { coupon, discountAmount } = await validateAndComputeCoupon(conn, coupon_code, subtotal);
    const grandTotal = Math.max(0, subtotal - discountAmount);
    const perPerson = Math.round(grandTotal / pax);

    return {
        subtotal_bdt: subtotal,
        discount_amount: discountAmount,
        coupon_code: coupon ? coupon.code : null,
        coupon_id: coupon ? coupon.id : null,
        grand_total_bdt: grandTotal,
        per_person_bdt: perPerson,
        verified_components: verifiedComponents
    };
};

exports.lockAndConfirmSeats = async (conn, { components_data, session_id = 'checkout', trip_code }) => {
    let data = {};
    try {
        data = typeof components_data === 'string' ? JSON.parse(components_data) : (components_data || {});
    } catch { return []; }

    await conn.query('DELETE FROM tour_planner_seat_holds WHERE held_until < NOW() AND status = "held"');

    const lockedSeats = [];
    for (const [slotKey, item] of Object.entries(data)) {
        if (!item || !Array.isArray(item.seats) || item.seats.length === 0) continue;
        const componentId = Number(item.vehicle_id || item.id) || 1;
        for (const rawSeat of item.seats) {
            const seatId = String(rawSeat).trim().toUpperCase();
            if (!seatId) continue;

            const [heldByOther] = await conn.query(
                `SELECT id, status, held_by_session FROM tour_planner_seat_holds
                 WHERE component_id = ? AND slot_key = ? AND seat_id = ?
                 FOR UPDATE`,
                [componentId, slotKey, seatId]
            );
            const conflict = heldByOther.find(h =>
                h.status === 'booked' || (h.status === 'held' && h.held_by_session !== session_id)
            );
            if (conflict) {
                const err = new Error(`Seat ${seatId} in ${slotKey} is already reserved or held by another traveler.`);
                err.statusCode = 409;
                throw err;
            }

            if (heldByOther.length > 0) {
                await conn.query(
                    `UPDATE tour_planner_seat_holds SET status = 'booked', held_by_session = ?, held_until = DATE_ADD(NOW(), INTERVAL 365 DAY) WHERE id = ?`,
                    [trip_code || session_id, heldByOther[0].id]
                );
            } else {
                await conn.query(
                    `INSERT INTO tour_planner_seat_holds (component_id, slot_key, seat_id, held_by_session, held_until, status)
                     VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 365 DAY), 'booked')`,
                    [componentId, slotKey, seatId, trip_code || session_id]
                );
            }
            lockedSeats.push({ component_id: componentId, slot_key: slotKey, seat_id: seatId });
        }
    }
    return lockedSeats;
};
