/**
 * TravelUp Global — Migration v3.1 (8-Domain Inventory Backfill & Unified Schema Sync)
 * Fixes all 56+ tour_planner_inventory rows previously defaulted to 'transit'
 * and adds non-destructive itinerary/catalog columns needed by the Redesigned Super Admin Portal.
 */
const path = require('path');
const { pool } = require(path.join(__dirname, '../server/config/db'));

const SLOT_DOMAIN_SQL_MAP = {
    transit: ['transit', 'transport', 'bus', 'coach', 'train', 'flight', 'launch', 'jeep', 'microbus', 'taxi', 'cng', 'car', 'ferry', 'ship'],
    accommodation: ['hotel', 'resort', 'cottage', 'villa', 'freshup', 'stay', 'homestay'],
    dining: ['food', 'dining', 'restaurant', 'breakfast', 'lunch', 'dinner', 'bbq', 'buffet', 'cafe', 'traditionalfood'],
    activities: ['activity', 'activities', 'scuba', 'trekking', 'parasailing', 'speedboat', 'jetski', 'lounge', 'cruise'],
    attractions: ['attraction', 'attractions', 'ticket', 'historical', 'parks', 'waterfalls', 'beaches', 'permit'],
    guide_support: ['guide', 'city_guide', 'adventure_leader', 'naturalist', 'honeymoon', 'support'],
    cargo_logistics: ['cargo', 'luggage', 'parcel', 'truck'],
    packages_b2b: ['package', 'corporate', 'addon', 'domestic_pkg', 'intl_pkg', 'corporate_b2b']
};

async function getColumns(conn, tableName) {
    const [rows] = await conn.query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
        [tableName]
    );
    return new Set(rows.map(r => r.COLUMN_NAME));
}

async function addColIfMissing(conn, tableName, colSet, colName, colDef) {
    if (!colSet.has(colName)) {
        await conn.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${colName}\` ${colDef}`);
        colSet.add(colName);
        console.log(`  + Added column ${tableName}.${colName}`);
    }
}

async function run() {
    const conn = await pool.getConnection();
    try {
        console.log('=== Running TravelUp Migration v3.1 (8-Domain Backfill & Schema Sync) ===');

        const pkgCols = await getColumns(conn, 'packages');
        await addColIfMissing(conn, 'packages', pkgCols, 'itinerary_json', 'LONGTEXT NULL');
        await addColIfMissing(conn, 'packages', pkgCols, 'highlights_json', 'LONGTEXT NULL');
        await addColIfMissing(conn, 'packages', pkgCols, 'operator_name', 'VARCHAR(150) NULL');

        const invCols = await getColumns(conn, 'tour_planner_inventory');
        await addColIfMissing(conn, 'tour_planner_inventory', invCols, 'linked_table', 'VARCHAR(60) NULL');
        await addColIfMissing(conn, 'tour_planner_inventory', invCols, 'linked_id', 'INT NULL');
        await addColIfMissing(conn, 'tour_planner_inventory', invCols, 'updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');

        // Ensure index on domain_key + slot_key
        const [idxRows] = await conn.query(
            `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tour_planner_inventory' AND INDEX_NAME = 'idx_tpi_domain_slot'`
        );
        if (idxRows.length === 0) {
            await conn.query(`CREATE INDEX idx_tpi_domain_slot ON tour_planner_inventory (domain_key, slot_key)`);
            console.log('  + Created index idx_tpi_domain_slot');
        }

        // Backfill domain_key cleanly based on slot_key
        for (const [domainKey, slots] of Object.entries(SLOT_DOMAIN_SQL_MAP)) {
            const placeholders = slots.map(() => '?').join(', ');
            const [res] = await conn.query(
                `UPDATE tour_planner_inventory SET domain_key = ? WHERE LOWER(slot_key) IN (${placeholders})`,
                [domainKey, ...slots]
            );
            console.log(`  * Backfilled domain '${domainKey}': ${res.affectedRows} rows matched.`);
        }

        // Verify live distribution
        const [summary] = await conn.query(
            `SELECT domain_key, COUNT(*) AS active_count, GROUP_CONCAT(DISTINCT slot_key ORDER BY slot_key) AS slots
             FROM tour_planner_inventory WHERE is_active = 1
             GROUP BY domain_key ORDER BY active_count DESC`
        );
        console.log('\nLive tour_planner_inventory domain summary:');
        console.table(summary);
    } finally {
        conn.release();
        await pool.end();
    }
}

run().catch(err => {
    console.error('Migration v3.1 failed:', err);
    process.exit(1);
});
