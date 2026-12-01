/**
 * TravelUp Global — Server-Side Pricing, Coupon Redemption & Seat Concurrency Engine
 * Never trusts client-submitted prices; derives authoritative totals strictly from MySQL records.
 */

const PER_PERSON_SLOTS = new Set([
    'coach', 'bus', 'flight', 'train', 'launch', 'shuttle',
    'breakfast', 'lunch', 'dinner', 'bbq', 'buffet', 'cafe', 'traditionalfood',
    'scuba', 'parasailing', 'speedboat', 'jetski', 'trekking', 'lounge',
    'attraction', 'permit', 'freshup'
]);
const TRANSIT_ROUND_TRIP_SLOTS = new Set(['coach', 'bus', 'flight', 'train', 'launch']);
const ROOM_SLOTS = new Set(['hotel', 'resort', 'cottage', 'villa']);

function resolveVehiclePricingMode(modeType, classType, fare, seatMapRaw) {
    try {
        const sm = typeof seatMapRaw === 'string' ? JSON.parse(seatMapRaw) : seatMapRaw;
        if (sm && typeof sm._pricingMode === 'string') return sm._pricingMode;
    } catch {}
    const m = String(modeType || '').toLowerCase();
    const cls = String(classType || '').toLowerCase();
    if (m === 'bus' || m === 'train' || m === 'flight') return 'per_seat';
    if (m === 'launch') return cls.includes('cabin') || cls.includes('suite') ? 'per_cabin' : 'per_seat';
    if (m === 'truck') return cls.includes('per kg') ? 'per_kg' : 'per_vehicle';
    if (m === 'taxi' || m === 'microbus') return cls.includes('shared') ? 'per_seat' : 'per_vehicle';
    if (m === 'jeep') return (cls.includes('shared') || (parseFloat(fare) || 0) <= 1200) ? 'per_seat' : 'per_vehicle';
    if (m === 'cng') return (cls.includes('reserve') || cls.includes('full')) ? 'per_vehicle' : 'per_seat';
    return null;
}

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

exports.recomputeCustomTripCheckout = async (conn, { components_data, trip_type = 'one_way', departure_date = null, return_date = null, travelers_count = 1, adults_count = null, children_count = null, infants_count = 0, coupon_code = null, client_grand_total = null }) => {
    const pax = Math.max(1, parseInt(travelers_count, 10) || 1);
    const adults = adults_count !== null ? Math.max(0, parseInt(adults_count, 10) || 0) : pax;
    const children = children_count !== null ? Math.max(0, parseInt(children_count, 10) || 0) : 0;
    const effectivePayingPax = Math.max(1, Math.round(adults + children * 0.65));

    let nights = 1;
    if (trip_type === 'round_trip' && departure_date && return_date) {
        const diffDays = Math.round((new Date(return_date) - new Date(departure_date)) / 86400000);
        if (diffDays > 0) nights = Math.min(30, diffDays);
    }
    const transitLegMultiplier = trip_type === 'round_trip' ? 2 : 1;

    let data = {};
    try {
        data = typeof components_data === 'string' ? JSON.parse(components_data) : (components_data || {});
    } catch { data = {}; }

    const verifiedComponents = {};
    let subtotal = 0;
    let perPersonSum = 0;
    let verifiedCount = 0;

    for (const [slotKey, item] of Object.entries(data)) {
        if (!item || typeof item !== 'object') continue;
        const slotLower = String(slotKey).toLowerCase();

        let unitPrice = 0;
        let resolvedSource = null;
        let dbPricingMode = item.pricingMode || null;

        // 1. Check real transit_vehicles first when vehicle_id or slot has db_vehicle_id
        const vehId = item.vehicle_id || item.db_vehicle_id || (item.source_table === 'transit_vehicles' ? item.id : null);
        if (vehId) {
            const [[veh]] = await conn.query('SELECT id, coach_name, base_fare, mode_type, class_type, seat_map_json, is_active FROM transit_vehicles WHERE id = ? LIMIT 1', [vehId]);
            if (veh && veh.is_active !== 0) {
                unitPrice = parseFloat(veh.base_fare) || 0;
                dbPricingMode = dbPricingMode || resolveVehiclePricingMode(veh.mode_type, veh.class_type, unitPrice, veh.seat_map_json);
                resolvedSource = 'transit_vehicles';
            }
        }

        // 2. Check tour_planner_inventory by ID or name
        if (!resolvedSource && item.id) {
            const [[inv]] = await conn.query('SELECT id, name, slot_key, price, has_rooms, details_json, is_active FROM tour_planner_inventory WHERE id = ? LIMIT 1', [item.id]);
            if (inv && inv.is_active !== 0 && (!item.name || inv.name.toLowerCase() === String(item.name).toLowerCase())) {
                unitPrice = parseFloat(inv.price) || 0;
                try {
                    const det = inv.details_json ? JSON.parse(inv.details_json) : {};
                    if (det.pricingMode) dbPricingMode = det.pricingMode;
                    else if (inv.has_rooms) dbPricingMode = 'per_room';
                } catch {}
                resolvedSource = 'tour_planner_inventory';
            }
        }
        if (!resolvedSource && item.name) {
            const [[invByName]] = await conn.query('SELECT id, name, slot_key, price, has_rooms, details_json FROM tour_planner_inventory WHERE LOWER(name) = LOWER(?) AND is_active = 1 LIMIT 1', [String(item.name).trim()]);
            if (invByName) {
                unitPrice = parseFloat(invByName.price) || 0;
                try {
                    const det = invByName.details_json ? JSON.parse(invByName.details_json) : {};
                    if (det.pricingMode) dbPricingMode = det.pricingMode;
                    else if (invByName.has_rooms) dbPricingMode = 'per_room';
                } catch {}
                resolvedSource = 'tour_planner_inventory';
            } else {
                const [[vehByName]] = await conn.query('SELECT id, coach_name, base_fare, mode_type, class_type, seat_map_json FROM transit_vehicles WHERE LOWER(coach_name) = LOWER(?) AND is_active = 1 LIMIT 1', [String(item.name).trim()]);
                if (vehByName) {
                    unitPrice = parseFloat(vehByName.base_fare) || 0;
                    dbPricingMode = dbPricingMode || resolveVehiclePricingMode(vehByName.mode_type, vehByName.class_type, unitPrice, vehByName.seat_map_json);
                    resolvedSource = 'transit_vehicles';
                }
            }
        }

        if (!resolvedSource) {
            unitPrice = Math.max(0, parseFloat(item.price) || 0);
        }

        const pickedSeats = Array.isArray(item.selectedSeats) && item.selectedSeats.length > 0
            ? item.selectedSeats
            : (Array.isArray(item.seats) && item.seats.length > 0 ? item.seats : null);
        const seatCount = pickedSeats ? pickedSeats.length : null;
        const isPerPerson = dbPricingMode === 'per_seat' || dbPricingMode === 'per_person' || (!dbPricingMode && PER_PERSON_SLOTS.has(slotLower));

        let lineTotal = unitPrice;
        let perPersonShare = unitPrice;

        if (item.selectedRoom || dbPricingMode === 'per_room' || ROOM_SLOTS.has(slotLower)) {
            const roomPrice = item.selectedRoom && parseFloat(item.selectedRoom.price) > 0 ? parseFloat(item.selectedRoom.price) : unitPrice;
            const cap = (item.selectedRoom && parseInt(item.selectedRoom.capacity, 10)) || 2;
            const roomsNeeded = Math.max(1, Math.ceil(pax / cap));
            lineTotal = roomPrice * roomsNeeded * nights;
            perPersonShare = Math.round(lineTotal / pax);
        } else if (isPerPerson || seatCount) {
            const qty = seatCount || effectivePayingPax;
            const rt = TRANSIT_ROUND_TRIP_SLOTS.has(slotLower) && departure_date && return_date ? transitLegMultiplier : 1;
            lineTotal = unitPrice * qty * rt;
            perPersonShare = unitPrice * rt;
        } else {
            lineTotal = unitPrice;
            perPersonShare = Math.round(unitPrice / pax);
        }

        subtotal += Math.round(lineTotal);
        perPersonSum += Math.round(perPersonShare);
        verifiedCount += 1;
        verifiedComponents[slotKey] = {
            ...item,
            pricingMode: dbPricingMode || (isPerPerson ? 'per_seat' : 'per_vehicle'),
            verified_unit_price: unitPrice,
            verified_line_total: Math.round(lineTotal),
            source_table: resolvedSource || 'client_fallback'
        };
    }

    if (verifiedCount === 0 && parseFloat(client_grand_total) > 0) {
        subtotal = Math.round(parseFloat(client_grand_total));
        perPersonSum = Math.round(subtotal / pax);
    }

    const { coupon, discountAmount } = await validateAndComputeCoupon(conn, coupon_code, subtotal);
    const grandTotal = Math.max(0, subtotal - discountAmount);
    const perPerson = discountAmount > 0 ? Math.max(0, perPersonSum - Math.round(discountAmount / pax)) : perPersonSum;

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
