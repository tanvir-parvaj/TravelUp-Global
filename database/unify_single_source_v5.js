/**
 * TravelUp Global — Single-Source-of-Truth Consolidation Script (v5)
 * Migrates any unique transit items from tour_planner_inventory into transit_vehicles
 * and removes duplicate transit rows from tour_planner_inventory so both Travel Planner,
 * Tour Planner, and Tour Packages share one live MySQL transit_vehicles pool.
 */
const path = require('path');
const serverDir = path.resolve(__dirname, '../server');
require(require.resolve('dotenv', { paths: [serverDir] })).config({ path: path.join(serverDir, '.env') });
const { pool } = require('../server/config/db');
const { normalizeSlug } = require('../server/utils/slugs');

const TRANSIT_SLOTS = ['bus', 'coach', 'flight', 'train', 'launch', 'microbus', 'shuttle', 'taxi', 'cng', 'jeep', 'truck'];

async function run() {
    const conn = await pool.getConnection();
    try {
        console.log('Unifying transit inventory into single-source transit_vehicles...');
        const slotPh = TRANSIT_SLOTS.map(() => '?').join(', ');
        const [dupRows] = await conn.query(
            `SELECT * FROM tour_planner_inventory WHERE LOWER(slot_key) IN (${slotPh}) ORDER BY id ASC`,
            TRANSIT_SLOTS
        );

        let migrated = 0;
        for (const r of dupRows) {
            const modeMap = { coach: 'bus', shuttle: 'microbus' };
            const sk = String(r.slot_key || 'bus').toLowerCase();
            const modeType = modeMap[sk] || sk;
            const [[existing]] = await conn.query(
                `SELECT id FROM transit_vehicles WHERE LOWER(coach_name) = LOWER(?) OR LOWER(operator_name) = LOWER(?) AND mode_type = ? LIMIT 1`,
                [r.name, r.name, modeType]
            );
            if (!existing) {
                let det = {};
                try { if (r.details_json) det = JSON.parse(r.details_json); } catch {}
                const pMode = det.pricingMode || (['bus', 'coach', 'train', 'flight'].includes(sk) ? 'per_seat' : (sk === 'cng' ? 'per_seat' : 'per_vehicle'));
                const sm = { _pricingMode: pMode, _meta: det || {} };
                const destSlug = r.destination_slug ? normalizeSlug(r.destination_slug) : 'all';
                await conn.query(
                    `INSERT INTO transit_vehicles
                     (operator_id, operator_name, coach_name, mode_type, class_type, base_fare, duration,
                      origin_upazila, dest_upazila, origin_terminal, dest_terminal, dep_time, arr_time,
                      linked_destination, photo_url, seat_preset, total_seats, available_seats, seat_map_json, is_active, is_demo)
                     VALUES (1, ?, ?, ?, ?, ?, ?, 'Dhaka', ?, 'Dhaka Terminal', ?, 'Flexible', 'Arrival', ?, ?, '2x2-40', ?, ?, ?, 1, ?)`,
                    [
                        r.name.split('(')[0].trim().slice(0, 120) || 'TravelUp Carrier',
                        r.name,
                        modeType,
                        r.sub || (sk === 'coach' ? 'AC Coach' : modeType.toUpperCase()),
                        parseFloat(r.price) || 800,
                        det.duration || 'Direct',
                        destSlug === 'all' ? 'Bangladesh' : destSlug,
                        destSlug === 'all' ? 'Major Hub' : destSlug,
                        destSlug,
                        r.img || 'images/categories/cat_transit.png',
                        modeType === 'truck' ? 1 : (modeType === 'cng' ? 3 : 40),
                        modeType === 'truck' ? 1 : (modeType === 'cng' ? 3 : 40),
                        JSON.stringify(sm),
                        r.is_demo ? 1 : 0
                    ]
                );
                migrated++;
            }
        }

        const [delRes] = await conn.query(
            `DELETE FROM tour_planner_inventory WHERE LOWER(slot_key) IN (${slotPh})`,
            TRANSIT_SLOTS
        );

        // Attach sensible default vehicle_ids into packages highlights_json for instant Travel Planner package integration
        const [domVehicles] = await conn.query(`SELECT id, mode_type, linked_destination FROM transit_vehicles WHERE is_active = 1`);
        const [pkgs] = await conn.query(`SELECT p.id, p.destination_id, d.slug AS dest_slug, p.highlights_json FROM packages p LEFT JOIN destinations d ON p.destination_id = d.id`);
        for (const p of pkgs) {
            let hl = {};
            try { if (p.highlights_json) hl = JSON.parse(p.highlights_json); } catch {}
            if (Array.isArray(hl)) hl = { items: hl };
            if (!Array.isArray(hl.vehicle_ids) || hl.vehicle_ids.length === 0) {
                const sl = normalizeSlug(p.dest_slug || '');
                const matched = domVehicles.filter(v => normalizeSlug(v.linked_destination) === sl || v.linked_destination === 'all').slice(0, 4).map(v => v.id);
                hl.vehicle_ids = matched;
                await conn.query('UPDATE packages SET highlights_json = ? WHERE id = ?', [JSON.stringify(hl), p.id]);
            }
        }

        console.log(`✅ Single-source unification done: migrated=${migrated}, removedDuplicates=${delRes.affectedRows}`);
    } finally {
        conn.release();
        process.exit(0);
    }
}

run().catch(err => { console.error(err); process.exit(1); });
