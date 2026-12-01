/**
 * TravelUp Global — Affordable Bangladesh & Cross-Border Market Rates + Mode-Specific Metadata Seed (v4)
 * Idempotently calibrates transit_vehicles, tour_planner_inventory, and domestic packages to verified affordable BDT fares
 * and attaches explicit pricingMode & modeMeta fields inside JSON columns.
 */
const path = require('path');
const serverDir = path.resolve(__dirname, '../server');
require(require.resolve('dotenv', { paths: [serverDir] })).config({ path: path.join(serverDir, '.env') });
const { pool } = require('../server/config/db');

async function seed() {
    const conn = await pool.getConnection();
    try {
        console.log('Calibrating Hostinger MySQL to affordable Bangladesh rates & mode metadata...');

        // Ensure 'truck' is valid in transit_vehicles.mode_type ENUM
        await conn.query(
            `ALTER TABLE transit_vehicles MODIFY COLUMN mode_type ENUM('bus','train','flight','launch','jeep','microbus','taxi','cng','truck') DEFAULT 'bus'`
        ).catch(() => {});

        // 1. Update existing transit_vehicles with affordable market fares + explicit _pricingMode & _meta
        const vehicleUpdates = [
            { id: 1, base_fare: 1450, class_type: 'AC Sleeper 2+1', seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic' }, A1: 'vip', A2: 'vip', B1: 'female' } },
            { id: 2, base_fare: 1350, class_type: 'AC Business 2+1', seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic' }, A1: 'vip', A2: 'vip' } },
            { id: 3, base_fare: 750, class_type: 'Non-AC Chair', origin_terminal: 'Gabtoli / Sayedabad', dest_terminal: 'Khagrachhari Stand', seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic' } } },
            { id: 4, base_fare: 1500, class_type: 'AC Business', origin_terminal: 'Arambagh Counter', dest_terminal: 'Teknaf Counter', seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic' } } },
            { id: 5, base_fare: 850, class_type: 'AC Ekonomi 2+2', seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic' } } },
            { id: 6, base_fare: 650, class_type: 'Non-AC Chair', seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic' } } },
            { id: 7, base_fare: 1250, class_type: 'Snigdha AC Chair', seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic', bogieCode: 'Ka', railLayout: '2+2 Facing Chair' } } },
            { id: 8, base_fare: 720, class_type: 'Snigdha AC Chair', seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic', bogieCode: 'Kha', railLayout: '2+2 Facing Chair' } } },
            { id: 9, base_fare: 4100, class_type: 'Economy Saver', origin_terminal: 'Dhaka (DAC)', dest_terminal: "Cox's Bazar (CXB)", seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic', flightCode: 'BS-141', aircraft: 'ATR 72-600', baggageKg: '20 kg' } } },
            { id: 10, base_fare: 3500, class_type: 'Economy Saver', origin_terminal: 'Dhaka (DAC)', dest_terminal: 'Sylhet (ZYL)', seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic', flightCode: 'BG-433', aircraft: 'Dash 8-400', baggageKg: '20 kg' } } },
            { id: 11, base_fare: 750, class_type: 'Main Tourist Deck', origin_terminal: 'Teknaf Jetty', dest_terminal: 'Saint Martin Ghat', seat_map: { _pricingMode: 'per_seat', _meta: { launchUnit: 'Open Deck', deckLevel: '2nd Deck', boardingGate: 'Jetty 01' } } },
            { id: 12, base_fare: 1500, class_type: 'Single AC Cabin', origin_terminal: 'Dhaka (Sadarghat)', dest_terminal: 'Barishal Launch Ghat', seat_map: { _pricingMode: 'per_cabin', _meta: { launchUnit: 'Single AC Cabin', deckLevel: '2nd Deck', boardingGate: 'Pontoon 04' } } },
            { id: 13, base_fare: 6500, class_type: 'Full 4x4 Jeep Reserve', origin_terminal: 'Khagrachhari Stand', dest_terminal: 'Sajek Gate', seat_map: { _pricingMode: 'per_vehicle', _meta: { maxBags: '12 Bags', corridorScope: 'Domestic' } } },
            { id: 14, base_fare: 2800, class_type: 'HiAce 11-Seat AC Reserve', origin_terminal: 'Dhaka Terminal', dest_terminal: 'Intercity Drop Hub', seat_map: { _pricingMode: 'per_vehicle', _meta: { maxBags: '10 Bags', corridorScope: 'Domestic' } } },
            { id: 15, base_fare: 1100, class_type: 'Private AC Sedan Reserve', origin_terminal: 'Dhaka Pickup Zone', dest_terminal: 'Airport / Station', seat_map: { _pricingMode: 'per_vehicle', _meta: { maxBags: '3 Bags', corridorScope: 'Domestic' } } },
            { id: 16, base_fare: 120, class_type: 'Shared Per-Seat CNG', origin_terminal: 'Local Upazila Stand', dest_terminal: 'Highway Bus Counter', seat_map: { _pricingMode: 'per_seat', _meta: { maxBags: '1 Bag', corridorScope: 'Domestic' } } }
        ];

        for (const u of vehicleUpdates) {
            await conn.query(
                `UPDATE transit_vehicles SET
                    base_fare = ?,
                    class_type = COALESCE(?, class_type),
                    origin_terminal = COALESCE(?, origin_terminal),
                    dest_terminal = COALESCE(?, dest_terminal),
                    seat_map_json = ?
                 WHERE id = ?`,
                [u.base_fare, u.class_type || null, u.origin_terminal || null, u.dest_terminal || null, JSON.stringify(u.seat_map), u.id]
            );
        }

        // Insert missing affordable mode variants (Shovon Chair, Launch Deck 350, Cross-Border Dhaka->Kolkata, Shared Chander Gari, Cargo Truck)
        const extraVehicles = [
            {
                operator_name: 'Bangladesh Railway',
                coach_name: 'Coxs Bazar Express (Shovon Chair)',
                reg_no: 'TRN-814-SC',
                mode_type: 'train',
                class_type: 'Shovon Chair',
                base_fare: 695,
                duration: '8h 45m',
                origin_upazila: 'Dhaka',
                dest_upazila: 'Coxsbazar',
                origin_terminal: 'Dhaka (Kamalapur)',
                dest_terminal: "Cox's Bazar Railway Station",
                dep_time: '10:30 PM',
                arr_time: '07:15 AM',
                linked_destination: 'coxsbazar',
                photo_url: 'images/subcategories/sub_transit_train.png',
                seat_preset: '2x2-40',
                total_seats: 40,
                seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic', bogieCode: 'Ga', railLayout: '2+2 Facing Chair' } }
            },
            {
                operator_name: 'Bangladesh Railway',
                coach_name: 'Suborna Express (Shovon Chair)',
                reg_no: 'TRN-701-SC',
                mode_type: 'train',
                class_type: 'Shovon Chair',
                base_fare: 380,
                duration: '5h 15m',
                origin_upazila: 'Dhaka',
                dest_upazila: 'Chattogram',
                origin_terminal: 'Dhaka (Kamalapur)',
                dest_terminal: 'Chattogram Station',
                dep_time: '04:30 PM',
                arr_time: '09:45 PM',
                linked_destination: 'all',
                photo_url: 'images/subcategories/sub_transit_train.png',
                seat_preset: '2x2-40',
                total_seats: 40,
                seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic', bogieCode: 'Kha', railLayout: '2+2 Facing Chair' } }
            },
            {
                operator_name: 'MV Sundarban Navigation',
                coach_name: 'MV Sundarban-16 Launch Deck / Chair',
                reg_no: 'SHP-S16-DK',
                mode_type: 'launch',
                class_type: 'AC Chair Deck',
                base_fare: 450,
                duration: '8h 00m',
                origin_upazila: 'Dhaka',
                dest_upazila: 'Barishal',
                origin_terminal: 'Dhaka (Sadarghat)',
                dest_terminal: 'Barishal Launch Ghat',
                dep_time: '08:30 PM',
                arr_time: '04:30 AM',
                linked_destination: 'all',
                photo_url: 'images/subcategories/sub_transit_vessel.png',
                seat_preset: '2x2-40',
                total_seats: 40,
                seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic', launchUnit: 'AC Chair Deck', deckLevel: 'Lower Deck', boardingGate: 'Pontoon 02' } }
            },
            {
                operator_name: 'Shyamoli NR Travels',
                coach_name: 'Dhaka - Kolkata Direct AC Express',
                reg_no: 'INTL-DHK-CCU-01',
                mode_type: 'bus',
                class_type: 'AC Cross-Border Coach',
                base_fare: 1800,
                duration: '10h 30m',
                origin_upazila: 'Dhaka',
                dest_upazila: 'Kolkata',
                origin_terminal: 'Dhaka (Kamlapur / Gabtoli)',
                dest_terminal: 'Kolkata (Salt Lake Karunamoyee)',
                dep_time: '07:00 AM',
                arr_time: '05:30 PM',
                linked_destination: 'all',
                photo_url: 'images/operators/bus_ena.png',
                seat_preset: '2x2-40',
                total_seats: 40,
                seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'International' } }
            },
            {
                operator_name: 'Hill Convoy Fleet',
                coach_name: 'Shared Chander Gari Seat (Hill Convoy)',
                reg_no: 'KHG-JEEP-SH01',
                mode_type: 'jeep',
                class_type: 'Per Seat Shared Jeep',
                base_fare: 650,
                duration: '3h 00m',
                origin_upazila: 'Khagrachhari',
                dest_upazila: 'Sajek',
                origin_terminal: 'Khagrachhari / Dighinala Stand',
                dest_terminal: 'Sajek Valley Ruilui',
                dep_time: '09:30 AM',
                arr_time: '12:30 PM',
                linked_destination: 'sajek',
                photo_url: 'images/subcategories/sub_act_trekking.png',
                seat_preset: '2x1-30',
                total_seats: 12,
                seat_map: { _pricingMode: 'per_seat', _meta: { corridorScope: 'Domestic', maxBags: '12 Bags' } }
            },
            {
                operator_name: 'TravelUp Cargo',
                coach_name: 'Express 1.5-Ton Covered Luggage & Bike Van',
                reg_no: 'CRG-DHK-015',
                mode_type: 'truck',
                class_type: '1.5-Ton Covered Van',
                base_fare: 3800,
                duration: '8h 30m',
                origin_upazila: 'Dhaka',
                dest_upazila: 'Chattogram',
                origin_terminal: 'Dhaka Cargo Depot',
                dest_terminal: 'Chattogram Logistics Hub',
                dep_time: '11:00 PM',
                arr_time: '07:30 AM',
                linked_destination: 'all',
                photo_url: 'images/categories/cat_cargo.png',
                seat_preset: '2x1-30',
                total_seats: 1,
                seat_map: { _pricingMode: 'per_vehicle', _meta: { corridorScope: 'Domestic', cargoClass: '1.5-Ton Covered Van', maxWeightKg: '1500' } }
            }
        ];

        for (const ev of extraVehicles) {
            const [[exists]] = await conn.query('SELECT id FROM transit_vehicles WHERE reg_no = ? OR LOWER(coach_name) = LOWER(?) LIMIT 1', [ev.reg_no, ev.coach_name]);
            if (!exists) {
                const [[opRow]] = await conn.query('SELECT id FROM transit_operators WHERE LOWER(name) = LOWER(?) LIMIT 1', [ev.operator_name]);
                const opId = opRow ? opRow.id : 1;
                await conn.query(
                    `INSERT INTO transit_vehicles
                     (operator_id, operator_name, coach_name, reg_no, mode_type, class_type, base_fare, duration,
                      origin_upazila, dest_upazila, origin_terminal, dest_terminal, dep_time, arr_time,
                      linked_destination, photo_url, seat_preset, total_seats, available_seats, seat_map_json, is_active, is_demo)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)`,
                    [
                        opId, ev.operator_name, ev.coach_name, ev.reg_no, ev.mode_type, ev.class_type,
                        ev.base_fare, ev.duration, ev.origin_upazila, ev.dest_upazila, ev.origin_terminal, ev.dest_terminal,
                        ev.dep_time, ev.arr_time, ev.linked_destination, ev.photo_url, ev.seat_preset,
                        ev.total_seats, ev.total_seats, JSON.stringify(ev.seat_map)
                    ]
                );
            }
        }

        // 2. Calibrate tour_planner_inventory to affordable domestic prices & attach pricingMode in details_json
        const invPriceMap = {
            1: 850, 2: 800, 3: 850, 4: 1450, 5: 1250, 6: 1150,
            7: 3600, 8: 4100, 9: 3900, 10: 695, 11: 420,
            12: 3200, 13: 2800, 14: 1600, 15: 4200, 16: 4600,
            17: 2200, 18: 1900, 19: 6800, 20: 400, 21: 250,
            22: 150, 23: 320, 24: 380, 25: 550, 26: 750, 27: 180,
            28: 120, 29: 550, 30: 750, 31: 380, 32: 150, 33: 320,
            34: 2800, 35: 2200, 36: 6500, 37: 4500, 38: 450, 39: 150,
            40: 1500, 41: 450, 42: 3500, 43: 5500, 44: 1200, 45: 1900,
            46: 550, 47: 650, 48: 100, 49: 300, 50: 1600, 52: 750,
            53: 1200, 54: 150, 55: 150, 56: 650, 57: 1200
        };

        const [invRows] = await conn.query('SELECT id, slot_key, price, has_rooms, details_json FROM tour_planner_inventory');
        for (const r of invRows) {
            let det = {};
            try { if (r.details_json) det = JSON.parse(r.details_json); } catch {}
            const sk = String(r.slot_key || '').toLowerCase();
            if (!det.pricingMode) {
                if (['hotel', 'resort', 'cottage', 'villa'].includes(sk) || r.has_rooms) det.pricingMode = 'per_room';
                else if (['microbus', 'jeep', 'truck', 'honeymoon'].includes(sk)) det.pricingMode = 'per_vehicle';
                else if (sk === 'guide') det.pricingMode = 'per_group';
                else det.pricingMode = 'per_person';
            }
            const nextPrice = invPriceMap[r.id] !== undefined ? invPriceMap[r.id] : parseFloat(r.price);
            await conn.query('UPDATE tour_planner_inventory SET price = ?, details_json = ? WHERE id = ?', [nextPrice, JSON.stringify(det), r.id]);
        }

        // 3. Make domestic packages affordable (id 5..8)
        const pkgUpdates = [
            [5, 6500],
            [6, 5200],
            [7, 5800],
            [8, 9500]
        ];
        for (const [id, price] of pkgUpdates) {
            await conn.query('UPDATE packages SET price_bdt = ? WHERE id = ?', [price, id]);
        }

        console.log('✅ Affordable rates & mode metadata calibrated cleanly in Hostinger MySQL.');
    } finally {
        conn.release();
        process.exit(0);
    }
}

seed().catch(err => {
    console.error('❌ Seed v4 error:', err);
    process.exit(1);
});
