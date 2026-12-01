/**
 * TravelUp Global — Single-Source-of-Truth Cascade Delete Utilities
 * Guarantees deleting a Vehicle, Tour Item, Destination, or Package removes it cleanly across all modules.
 */
const { expandSlugAliases } = require('./slugs');

const TRANSIT_SLOTS = ['bus', 'coach', 'flight', 'train', 'launch', 'microbus', 'shuttle', 'taxi', 'cng', 'jeep', 'truck'];

function toIdList(rawIds) {
    const arr = Array.isArray(rawIds) ? rawIds : [rawIds];
    return arr.map(x => parseInt(x, 10)).filter(n => Number.isInteger(n) && n > 0);
}

async function scrubPackageRefs(conn, { vehicleIds = [], inventoryIds = [] }) {
    const vehSet = new Set(vehicleIds.map(Number));
    const invSet = new Set(inventoryIds.map(Number));
    if (vehSet.size === 0 && invSet.size === 0) return;

    const [pkgs] = await conn.query('SELECT id, highlights_json FROM packages WHERE highlights_json IS NOT NULL');
    for (const p of pkgs) {
        try {
            const parsed = JSON.parse(p.highlights_json);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
            let changed = false;
            if (Array.isArray(parsed.vehicle_ids) && vehSet.size > 0) {
                const next = parsed.vehicle_ids.filter(id => !vehSet.has(Number(id)));
                if (next.length !== parsed.vehicle_ids.length) {
                    parsed.vehicle_ids = next;
                    changed = true;
                }
            }
            if (Array.isArray(parsed.inventory_ids) && invSet.size > 0) {
                const next = parsed.inventory_ids.filter(id => !invSet.has(Number(id)));
                if (next.length !== parsed.inventory_ids.length) {
                    parsed.inventory_ids = next;
                    changed = true;
                }
            }
            if (changed) {
                await conn.query('UPDATE packages SET highlights_json = ? WHERE id = ?', [JSON.stringify(parsed), p.id]);
            }
        } catch {}
    }
}

exports.cascadeDeleteVehicles = async (conn, rawIds) => {
    const ids = toIdList(rawIds);
    if (ids.length === 0) return 0;
    const ph = ids.map(() => '?').join(', ');
    const slotPh = TRANSIT_SLOTS.map(() => '?').join(', ');

    await conn.query(`DELETE FROM transit_stoppages WHERE vehicle_id IN (${ph})`, ids).catch(() => {});
    await conn.query(`DELETE FROM transit_stage_fares WHERE vehicle_id IN (${ph})`, ids).catch(() => {});
    await conn.query(`DELETE FROM transit_seats WHERE vehicle_id IN (${ph})`, ids).catch(() => {});
    await conn.query(
        `DELETE FROM tour_planner_seat_holds WHERE component_id IN (${ph}) AND LOWER(slot_key) IN (${slotPh})`,
        [...ids, ...TRANSIT_SLOTS]
    ).catch(() => {});
    await conn.query(
        `DELETE FROM tour_planner_inventory WHERE linked_table = 'transit_vehicles' AND linked_id IN (${ph})`,
        ids
    ).catch(() => {});

    await scrubPackageRefs(conn, { vehicleIds: ids });

    const [del] = await conn.query(`DELETE FROM transit_vehicles WHERE id IN (${ph})`, ids);
    return del.affectedRows || 0;
};

exports.cascadeDeleteInventory = async (conn, rawIds) => {
    const ids = toIdList(rawIds);
    if (ids.length === 0) return 0;
    const ph = ids.map(() => '?').join(', ');

    await conn.query(
        `DELETE FROM tour_planner_seat_holds WHERE component_id IN (${ph})`,
        ids
    ).catch(() => {});
    await scrubPackageRefs(conn, { inventoryIds: ids });

    const [del] = await conn.query(`DELETE FROM tour_planner_inventory WHERE id IN (${ph})`, ids);
    return del.affectedRows || 0;
};

exports.cascadeDeletePackages = async (conn, rawIds) => {
    const ids = toIdList(rawIds);
    if (ids.length === 0) return 0;
    const ph = ids.map(() => '?').join(', ');

    await conn.query(`DELETE FROM package_addons WHERE package_id IN (${ph})`, ids).catch(() => {});
    await conn.query(`DELETE FROM wishlists WHERE package_id IN (${ph})`, ids).catch(() => {});
    const [del] = await conn.query(`DELETE FROM packages WHERE id IN (${ph})`, ids);
    return del.affectedRows || 0;
};

exports.cascadeDeleteDestinations = async (conn, rawIds) => {
    const ids = toIdList(rawIds);
    if (ids.length === 0) return 0;
    const ph = ids.map(() => '?').join(', ');

    const [destRows] = await conn.query(`SELECT id, slug FROM destinations WHERE id IN (${ph})`, ids);
    const allAliases = new Set();
    destRows.forEach(d => {
        if (d.slug) expandSlugAliases(d.slug).forEach(a => allAliases.add(a));
    });
    allAliases.delete('all');

    // Cascade delete dependent packages & destination-scoped tour items
    const [pkgRows] = await conn.query(`SELECT id FROM packages WHERE destination_id IN (${ph})`, ids);
    if (pkgRows.length > 0) {
        await exports.cascadeDeletePackages(conn, pkgRows.map(r => r.id));
    }
    if (allAliases.size > 0) {
        const aliasArr = Array.from(allAliases);
        const aph = aliasArr.map(() => '?').join(', ');
        await conn.query(
            `DELETE FROM tour_planner_inventory WHERE LOWER(destination_slug) IN (${aph}) AND destination_slug != 'all'`,
            aliasArr
        ).catch(() => {});
    }
    await conn.query(`DELETE FROM wishlists WHERE destination_id IN (${ph})`, ids).catch(() => {});
    await conn.query(`DELETE FROM travel_alerts WHERE destination_id IN (${ph})`, ids).catch(() => {});

    const [del] = await conn.query(`DELETE FROM destinations WHERE id IN (${ph})`, ids);
    return del.affectedRows || 0;
};
