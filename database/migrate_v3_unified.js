/**
 * TravelUp Global - Unified Idempotent Schema Migration (v3.0)
 * Consolidates RBAC roles, staff invitations, 8-domain service catalog,
 * persistent transit fleets/stoppages/stage-fares/seats, split-bill ledger,
 * corporate B2B quotations, password resets, and security audit logs.
 */
const path = require('path');
const { pool } = require(path.join(__dirname, '../server/config/db'));

async function getTableColumns(conn, tableName) {
    const [cols] = await conn.query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
        [tableName]
    );
    return new Set(cols.map(c => c.COLUMN_NAME));
}

async function addColIfMissing(conn, tableName, colSet, colName, colDef) {
    if (!colSet.has(colName)) {
        await conn.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${colName}\` ${colDef}`);
        colSet.add(colName);
        console.log(`  + Added ${tableName}.${colName}`);
    }
}

const CANONICAL_DOMAINS = [
    {
        domain_key: 'transit',
        name: 'Transit & Fleet',
        subtitle: 'Intercity buses, trains, flights, launches & last-mile 4WD/transfers',
        badge_type: 'Transport',
        icon: 'directions_bus',
        image: 'images/categories/cat_transit.png',
        sort_order: 1,
        subcategories: [
            { slug: 'bus', name: 'Bus & AC Coach', desc: 'AC Sleeper, Business Chair & Economy highway coaches', image: 'images/subcategories/sub_transit_bus.png' },
            { slug: 'train', name: 'Intercity Train', desc: 'Bangladesh Railway Shovon, Snigdha & AC Berth', image: 'images/subcategories/sub_transit_train.png' },
            { slug: 'flight', name: 'Domestic Flight', desc: 'Domestic & regional air routes', image: 'images/subcategories/sub_transit_flight.png' },
            { slug: 'launch', name: 'Launch & Ferry', desc: 'River cruises, Bay of Bengal tourist ships & ferries', image: 'images/subcategories/sub_transit_ferry.png' },
            { slug: 'jeep', name: 'Chander Gari (4WD)', desc: 'Hill Tracts & mountain 4WD off-road convoys', image: 'images/subcategories/sub_transit_vancar.png' },
            { slug: 'microbus', name: 'Microbus & HiAce', desc: 'AC HiAce, Noah & group tourist vans', image: 'images/subcategories/sub_transit_vancar.png' },
            { slug: 'taxi', name: 'Sedan & Taxi', desc: 'Private doorstep AC sedan & airport transfers', image: 'images/subcategories/sub_transit_taxi.png' },
            { slug: 'cng', name: 'CNG & Last-Mile Auto', desc: 'Feeder & local spot transfers', image: 'images/subcategories/sub_transit_taxi.png' }
        ]
    },
    {
        domain_key: 'accommodation',
        name: 'Accommodation & Stays',
        subtitle: 'Verified hotels, scenic resorts, eco cottages, villas & early fresh-up rooms',
        badge_type: 'Accommodation',
        icon: 'hotel',
        image: 'images/categories/cat_accommodation.png',
        sort_order: 2,
        subcategories: [
            { slug: 'hotel', name: 'Hotel (3-5 Star)', desc: 'City & beachfront hotels with verified amenities', image: 'images/subcategories/sub_acc_hotel.png' },
            { slug: 'resort', name: 'Beach & Hill Resort', desc: 'Scenic coastal and mountain luxury resorts', image: 'images/subcategories/sub_acc_resort.png' },
            { slug: 'cottage', name: 'Eco Cottage & Homestay', desc: 'Wooden cottages & authentic local stays', image: 'images/subcategories/sub_acc_homestay.png' },
            { slug: 'villa', name: 'Private Villa', desc: 'Executive pool villas for families and groups', image: 'images/subcategories/sub_acc_villa.png' },
            { slug: 'freshup', name: 'Early Fresh-up Room', desc: '5:30 AM early arrival half-day fresh-up suites', image: 'images/subcategories/sub_acc_hotel.png' }
        ]
    },
    {
        domain_key: 'activities',
        name: 'Activities & Experiences',
        subtitle: 'Disaggregated water sports, hill trekking, island cruises & adventure experiences',
        badge_type: 'Activity',
        icon: 'landscape',
        image: 'images/categories/cat_activities.png',
        sort_order: 3,
        subcategories: [
            { slug: 'scuba', name: 'Scuba & Snorkeling', desc: 'Certified coral reef diving & marine exploration', image: 'images/subcategories/sub_act_scuba.png' },
            { slug: 'trekking', name: 'Trekking & Hiking', desc: 'Guided mountain trails, caves & waterfall treks', image: 'images/subcategories/sub_act_trekking.png' },
            { slug: 'parasailing', name: 'Parasailing & Air Sports', desc: 'Coastal parasailing & adventure flights', image: 'images/subcategories/sub_act_parasailing.png' },
            { slug: 'speedboat', name: 'Speedboat & Cruises', desc: 'Island safaris, sunset cruises & beach lounges', image: 'images/subcategories/sub_act_cruise.png' }
        ]
    },
    {
        domain_key: 'attractions',
        name: 'Attractions & Permits',
        subtitle: 'Heritage landmarks, national parks, waterfalls, beaches & entry/convoy permits',
        badge_type: 'Service',
        icon: 'confirmation_number',
        image: 'images/categories/cat_attractions.png',
        sort_order: 4,
        subcategories: [
            { slug: 'historical', name: 'Heritage & Historical Sites', desc: 'Forts, mosques, palaces & UNESCO landmarks', image: 'images/subcategories/sub_att_history.png' },
            { slug: 'parks', name: 'National Parks & Wildlife', desc: 'Protected sanctuaries, rainforests & mangrove parks', image: 'images/subcategories/sub_att_parks.png' },
            { slug: 'waterfalls', name: 'Waterfalls & Viewpoints', desc: 'Cascading falls & cloud viewpoints', image: 'images/subcategories/sub_att_waterfalls.png' },
            { slug: 'beaches', name: 'Beaches & Islands', desc: 'Coastal beaches & offshore coral islands', image: 'images/subcategories/sub_att_beaches.png' },
            { slug: 'permit', name: 'Entry Permits & Passes', desc: 'Registered boat permits, park passes & army convoy clearance', image: 'images/subcategories/sub_att_parks.png' }
        ]
    },
    {
        domain_key: 'dining',
        name: 'Food & Dining',
        subtitle: 'Meal plans, traditional local cuisine, live seafood BBQ & specialty cafes',
        badge_type: 'Service',
        icon: 'restaurant',
        image: 'images/categories/cat_food.png',
        sort_order: 5,
        subcategories: [
            { slug: 'breakfast', name: 'Breakfast Plans', desc: 'Buffet & continental morning meal plans', image: 'images/categories/cat_food.png' },
            { slug: 'lunch', name: 'Traditional & Local Lunch', desc: 'Authentic regional Bengali & tribal feasts', image: 'images/categories/cat_food.png' },
            { slug: 'dinner', name: 'Live Seafood BBQ & Dinner', desc: 'Beachfront charcoal coral fish & lobster BBQ', image: 'images/categories/cat_food.png' },
            { slug: 'cafe', name: 'Cafes & 7-Layer Tea', desc: 'Artisan cafes, Sreemangal 7-color tea & snacks', image: 'images/categories/cat_food.png' }
        ]
    },
    {
        domain_key: 'guide_support',
        name: 'Guide & Travel Support',
        subtitle: 'Licensed tour guides, mountain leaders, naturalists & 24/7 emergency escort',
        badge_type: 'Service',
        icon: 'support_agent',
        image: 'images/categories/cat_guide.png',
        sort_order: 6,
        subcategories: [
            { slug: 'city_guide', name: 'Certified City Guide', desc: 'Multilingual licensed heritage & city guides', image: 'images/categories/cat_guide.png' },
            { slug: 'adventure_leader', name: 'Mountain & Adventure Leader', desc: 'Hill Tracts & expedition safety leaders', image: 'images/categories/cat_guide.png' },
            { slug: 'naturalist', name: 'Wildlife Naturalist', desc: 'Sundarbans & Lawachara eco-specialists', image: 'images/categories/cat_guide.png' },
            { slug: 'honeymoon', name: 'Concierge & Celebration Add-ons', desc: 'Honeymoon decor, photography & VIP escort', image: 'images/categories/cat_guide.png' }
        ]
    },
    {
        domain_key: 'cargo_logistics',
        name: 'Cargo & Baggage Logistics',
        subtitle: 'Door-to-door luggage transfer, express parcels & tour equipment freight',
        badge_type: 'Logistics',
        icon: 'local_shipping',
        image: 'images/categories/cat_cargo.png',
        sort_order: 7,
        subcategories: [
            { slug: 'luggage', name: 'Luggage Transfer', desc: 'Door-to-door tourist baggage handling & storage', image: 'images/categories/cat_cargo.png' },
            { slug: 'parcel', name: 'Express Parcel', desc: 'Same-day intercity courier & parcel transit', image: 'images/categories/cat_cargo.png' },
            { slug: 'truck', name: 'Group & Equipment Freight', desc: 'Corporate event & expedition cargo trucks', image: 'images/categories/cat_cargo.png' }
        ]
    },
    {
        domain_key: 'packages_b2b',
        name: 'Tour Packages & Corporate B2B',
        subtitle: 'All-inclusive curated tour packages, add-ons & NBR-compliant corporate quotes',
        badge_type: 'Package',
        icon: 'luggage',
        image: 'images/categories/cat_activities.png',
        sort_order: 8,
        subcategories: [
            { slug: 'domestic_pkg', name: 'Domestic Packages', desc: 'Curated multi-day packages across Bangladesh', image: 'images/categories/cat_activities.png' },
            { slug: 'intl_pkg', name: 'International Holidays', desc: 'Curated international packages with visa notes', image: 'images/categories/cat_activities.png' },
            { slug: 'corporate_b2b', name: 'Corporate MICE & Retreats', desc: 'Volume discounts with 15% VAT & 5% AIT invoices', image: 'images/categories/cat_guide.png' }
        ]
    }
];

async function migrate() {
    console.log('🚀 Running TravelUp Global Unified Migration (v3.0)...');
    const conn = await pool.getConnection();

    try {
        // 1. Expand & harden users table
        const userCols = await getTableColumns(conn, 'users');
        await conn.query(`
            ALTER TABLE users MODIFY COLUMN role ENUM(
                'customer',
                'admin','superadmin','super_admin',
                'manager','ops_manager',
                'accountant','finance_officer',
                'support','support_agent',
                'moderator','uploader','catalog_editor',
                'operator_owner','operator_staff',
                'corporate_admin','corporate_hr'
            ) DEFAULT 'customer'
        `);
        await addColIfMissing(conn, 'users', userCols, 'status', "ENUM('active','inactive','suspended') DEFAULT 'active'");
        await addColIfMissing(conn, 'users', userCols, 'organization', 'VARCHAR(150) DEFAULT NULL');
        await addColIfMissing(conn, 'users', userCols, 'organization_id', 'INT DEFAULT NULL');
        await addColIfMissing(conn, 'users', userCols, 'token_version', 'INT NOT NULL DEFAULT 1');
        await addColIfMissing(conn, 'users', userCols, 'security_pin_hash', 'VARCHAR(255) DEFAULT NULL');
        await addColIfMissing(conn, 'users', userCols, 'passport_number', 'VARCHAR(60) DEFAULT NULL');
        await addColIfMissing(conn, 'users', userCols, 'passport_expiry', 'DATE DEFAULT NULL');
        await addColIfMissing(conn, 'users', userCols, 'emergency_contact', 'VARCHAR(100) DEFAULT NULL');
        await addColIfMissing(conn, 'users', userCols, 'last_login_at', 'DATETIME DEFAULT NULL');

        // 2. Align staff_invitations table (make email/name nullable for dynamic code generation)
        await conn.query(`
            CREATE TABLE IF NOT EXISTS staff_invitations (
                id INT AUTO_INCREMENT PRIMARY KEY,
                invite_code VARCHAR(50) UNIQUE DEFAULT NULL,
                email VARCHAR(150) NULL,
                name VARCHAR(100) NULL,
                role VARCHAR(50) NOT NULL DEFAULT 'ops_manager',
                invited_by INT DEFAULT NULL,
                used_by INT DEFAULT NULL,
                organization VARCHAR(150) DEFAULT NULL,
                organization_id INT DEFAULT NULL,
                expires_at DATETIME DEFAULT NULL,
                is_used TINYINT(1) DEFAULT 0,
                status ENUM('pending','active','revoked') DEFAULT 'pending',
                temp_password VARCHAR(255) DEFAULT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
        const invCols = await getTableColumns(conn, 'staff_invitations');
        await conn.query(`ALTER TABLE staff_invitations MODIFY COLUMN email VARCHAR(150) NULL`);
        await conn.query(`ALTER TABLE staff_invitations MODIFY COLUMN name VARCHAR(100) NULL`);
        await conn.query(`ALTER TABLE staff_invitations MODIFY COLUMN role VARCHAR(50) NOT NULL DEFAULT 'ops_manager'`);
        await addColIfMissing(conn, 'staff_invitations', invCols, 'invite_code', 'VARCHAR(50) UNIQUE DEFAULT NULL');
        await addColIfMissing(conn, 'staff_invitations', invCols, 'organization', 'VARCHAR(150) DEFAULT NULL');
        await addColIfMissing(conn, 'staff_invitations', invCols, 'organization_id', 'INT DEFAULT NULL');
        await addColIfMissing(conn, 'staff_invitations', invCols, 'expires_at', 'DATETIME DEFAULT NULL');
        await addColIfMissing(conn, 'staff_invitations', invCols, 'is_used', 'TINYINT(1) DEFAULT 0');
        await addColIfMissing(conn, 'staff_invitations', invCols, 'used_by', 'INT DEFAULT NULL');

        // 3. Password resets & security audit logs
        await conn.query(`
            CREATE TABLE IF NOT EXISTS password_resets (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                email VARCHAR(150) NOT NULL,
                otp_hash VARCHAR(255) NOT NULL,
                expires_at DATETIME NOT NULL,
                used TINYINT(1) DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_reset_email (email, used)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        await conn.query(`
            CREATE TABLE IF NOT EXISTS security_audit_logs (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT DEFAULT NULL,
                actor_email VARCHAR(150) DEFAULT NULL,
                actor_role VARCHAR(50) DEFAULT NULL,
                action VARCHAR(100) NOT NULL,
                target_type VARCHAR(80) DEFAULT NULL,
                target_id VARCHAR(80) DEFAULT NULL,
                ip_address VARCHAR(64) DEFAULT NULL,
                metadata_json TEXT DEFAULT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_audit_action (action, created_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        // 4. Unified 8-Domain Catalog Tables
        await conn.query(`
            CREATE TABLE IF NOT EXISTS catalog_categories (
                id INT AUTO_INCREMENT PRIMARY KEY,
                domain_key VARCHAR(50) NOT NULL UNIQUE,
                name VARCHAR(120) NOT NULL,
                subtitle VARCHAR(255) DEFAULT NULL,
                badge_type VARCHAR(50) DEFAULT 'Service',
                icon VARCHAR(60) DEFAULT 'category',
                image_url VARCHAR(500) DEFAULT NULL,
                sort_order INT DEFAULT 0,
                is_active TINYINT(1) DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        await conn.query(`
            CREATE TABLE IF NOT EXISTS catalog_subcategories (
                id INT AUTO_INCREMENT PRIMARY KEY,
                domain_key VARCHAR(50) NOT NULL,
                slug VARCHAR(60) NOT NULL,
                name VARCHAR(120) NOT NULL,
                description VARCHAR(255) DEFAULT NULL,
                image_url VARCHAR(500) DEFAULT NULL,
                is_active TINYINT(1) DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uniq_domain_sub (domain_key, slug)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        // Seed canonical 8 domains & subcategories
        for (const dom of CANONICAL_DOMAINS) {
            await conn.query(`
                INSERT INTO catalog_categories (domain_key, name, subtitle, badge_type, icon, image_url, sort_order, is_active)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1)
                ON DUPLICATE KEY UPDATE
                    name = VALUES(name),
                    subtitle = VALUES(subtitle),
                    badge_type = VALUES(badge_type),
                    icon = VALUES(icon),
                    image_url = VALUES(image_url),
                    sort_order = VALUES(sort_order)
            `, [dom.domain_key, dom.name, dom.subtitle, dom.badge_type, dom.icon, dom.image, dom.sort_order]);

            for (const sub of dom.subcategories) {
                await conn.query(`
                    INSERT INTO catalog_subcategories (domain_key, slug, name, description, image_url, is_active)
                    VALUES (?, ?, ?, ?, ?, 1)
                    ON DUPLICATE KEY UPDATE
                        name = VALUES(name),
                        description = VALUES(description),
                        image_url = VALUES(image_url)
                `, [dom.domain_key, sub.slug, sub.name, sub.desc, sub.image]);
            }
        }
        console.log('  + Seeded 8 canonical domains & normalized subcategories');

        // 5. Persistent Transit Operators, Vehicles, Stoppages, Stage Fares, Seats
        await conn.query(`
            CREATE TABLE IF NOT EXISTS transit_operators (
                id INT AUTO_INCREMENT PRIMARY KEY,
                owner_user_id INT DEFAULT NULL,
                name VARCHAR(150) NOT NULL UNIQUE,
                domain_key VARCHAR(50) DEFAULT 'transit',
                subcategory_slug VARCHAR(60) DEFAULT 'bus',
                logo_url VARCHAR(500) DEFAULT NULL,
                banner_url VARCHAR(500) DEFAULT NULL,
                rating DECIMAL(3,1) DEFAULT 4.7,
                verified TINYINT(1) DEFAULT 1,
                contact_phone VARCHAR(50) DEFAULT NULL,
                contact_email VARCHAR(150) DEFAULT NULL,
                about TEXT DEFAULT NULL,
                status ENUM('active','pending','suspended') DEFAULT 'active',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        await conn.query(`
            CREATE TABLE IF NOT EXISTS transit_vehicles (
                id INT AUTO_INCREMENT PRIMARY KEY,
                operator_id INT DEFAULT NULL,
                operator_name VARCHAR(150) NOT NULL,
                coach_name VARCHAR(200) NOT NULL,
                reg_no VARCHAR(80) DEFAULT NULL,
                mode_type ENUM('bus','train','flight','launch','jeep','microbus','taxi','cng') DEFAULT 'bus',
                class_type VARCHAR(100) DEFAULT 'AC Chair',
                base_fare DECIMAL(10,2) NOT NULL DEFAULT 1000.00,
                duration VARCHAR(50) DEFAULT '8h 00m',
                origin_upazila VARCHAR(150) DEFAULT NULL,
                dest_upazila VARCHAR(150) DEFAULT NULL,
                origin_terminal VARCHAR(200) NOT NULL,
                dest_terminal VARCHAR(200) NOT NULL,
                dep_time VARCHAR(40) DEFAULT '10:30 PM',
                arr_time VARCHAR(40) DEFAULT '06:30 AM',
                linked_destination VARCHAR(100) DEFAULT 'coxsbazar',
                photo_url TEXT DEFAULT NULL,
                seat_preset VARCHAR(40) DEFAULT '2x2-40',
                total_seats INT DEFAULT 40,
                available_seats INT DEFAULT 36,
                seat_map_json LONGTEXT DEFAULT NULL,
                stoppages_json LONGTEXT DEFAULT NULL,
                stage_fares_json LONGTEXT DEFAULT NULL,
                is_active TINYINT(1) DEFAULT 1,
                created_by INT DEFAULT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                INDEX idx_tv_operator (operator_id),
                INDEX idx_tv_dest (linked_destination),
                INDEX idx_tv_mode (mode_type)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        await conn.query(`
            CREATE TABLE IF NOT EXISTS transit_stoppages (
                id INT AUTO_INCREMENT PRIMARY KEY,
                vehicle_id INT NOT NULL,
                stop_order INT NOT NULL DEFAULT 1,
                upazila VARCHAR(150) DEFAULT NULL,
                terminal_name VARCHAR(200) NOT NULL,
                arr_time VARCHAR(40) DEFAULT NULL,
                dep_time VARCHAR(40) DEFAULT NULL,
                halt_mins INT DEFAULT 5,
                stop_type VARCHAR(60) DEFAULT 'Both',
                FOREIGN KEY (vehicle_id) REFERENCES transit_vehicles(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        await conn.query(`
            CREATE TABLE IF NOT EXISTS transit_stage_fares (
                id INT AUTO_INCREMENT PRIMARY KEY,
                vehicle_id INT NOT NULL,
                from_terminal VARCHAR(200) NOT NULL,
                to_terminal VARCHAR(200) NOT NULL,
                stage_type VARCHAR(50) DEFAULT 'segment',
                fare DECIMAL(10,2) NOT NULL,
                FOREIGN KEY (vehicle_id) REFERENCES transit_vehicles(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        await conn.query(`
            CREATE TABLE IF NOT EXISTS transit_seats (
                id INT AUTO_INCREMENT PRIMARY KEY,
                vehicle_id INT NOT NULL,
                seat_number VARCHAR(20) NOT NULL,
                category ENUM('standard','female','vip','blocked') DEFAULT 'standard',
                is_blocked TINYINT(1) DEFAULT 0,
                UNIQUE KEY uniq_veh_seat (vehicle_id, seat_number),
                FOREIGN KEY (vehicle_id) REFERENCES transit_vehicles(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        // Seed baseline transit operators & vehicles if empty
        const [[opCount]] = await conn.query('SELECT COUNT(*) AS c FROM transit_operators');
        if (opCount.c === 0) {
            const seedOps = [
                ['Ena Transport', 'transit', 'bus', 'images/operators/bus_ena_sleeper_exact.png', 4.8, '+880 1711-000101', 'ops@enatransport.bd', 'Leading intercity AC Sleeper & Scania highway fleet across Bangladesh.'],
                ['Green Line Paribahan', 'transit', 'bus', 'images/operators/bus_greenline.png', 4.9, '+880 1711-000102', 'ops@greenline.bd', 'Premium Double-Decker Volvo & Business Class highway coaches.'],
                ['Hanif Enterprise', 'transit', 'bus', 'images/operators/bus_ena_regular_exact.png', 4.6, '+880 1711-000103', 'ops@hanif.bd', 'Nationwide express coach operator connecting 64 districts.'],
                ['Bangladesh Railway', 'transit', 'train', 'images/subcategories/sub_transit_train.png', 4.5, '131', 'info@railway.gov.bd', 'Intercity Express Rail network across major divisions.'],
                ['US-Bangla Airlines', 'transit', 'flight', 'images/subcategories/sub_transit_flight.png', 4.8, '13605', 'support@usbair.com', 'Domestic ATR 72-600 & Boeing jet air connectivity.'],
                ['Keari Sindbad Cruises', 'transit', 'launch', 'images/subcategories/sub_transit_ferry.png', 4.7, '+880 1819-000205', 'booking@keari.bd', 'Teknaf to Saint Martin Island maritime cruise vessels.']
            ];
            for (const o of seedOps) {
                await conn.query(
                    `INSERT IGNORE INTO transit_operators (name, domain_key, subcategory_slug, logo_url, rating, verified, contact_phone, contact_email, about, status)
                     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, 'active')`,
                    o
                );
            }
        }

        const [[vehCount]] = await conn.query('SELECT COUNT(*) AS c FROM transit_vehicles');
        if (vehCount.c === 0) {
            const [ops] = await conn.query('SELECT id, name FROM transit_operators');
            const opMap = Object.fromEntries(ops.map(o => [o.name, o.id]));
            const seedVehicles = [
                {
                    operator_name: 'Ena Transport',
                    coach_name: 'Ena Scania Multi-Axle AC Sleeper',
                    reg_no: 'ঢাকা মেট্রো-ব ১৫-৪১২৩',
                    mode_type: 'bus',
                    class_type: 'AC Sleeper',
                    base_fare: 2200,
                    duration: '8h 15m',
                    origin_upazila: 'Dhaka',
                    dest_upazila: 'Coxsbazar Sadar',
                    origin_terminal: 'Dhaka (Arambagh Counter)',
                    dest_terminal: "Cox's Bazar (Kolatoli Beach)",
                    dep_time: '10:30 PM',
                    arr_time: '06:45 AM',
                    linked_destination: 'coxsbazar',
                    photo_url: 'images/operators/bus_ena_sleeper_exact.png',
                    seat_preset: 'sleeper-32',
                    total_seats: 32,
                    available_seats: 28,
                    stoppages: [
                        { upazila: 'Comilla Sadar', name: 'Comilla Paduar Bazar', arrTime: '12:30 AM', depTime: '12:40 AM', halt: '10m', stopType: 'Both (Boarding & Dropping)' },
                        { upazila: 'Chattogram', name: 'Chattogram Dampara Counter', arrTime: '03:15 AM', depTime: '03:35 AM', halt: '20m', stopType: 'Both (Boarding & Dropping)' }
                    ],
                    stageFares: [
                        { from: 'Dhaka (Arambagh Counter)', to: 'Comilla Paduar Bazar', stageType: 'segment', fare: 550 },
                        { from: 'Dhaka (Arambagh Counter)', to: 'Chattogram Dampara Counter', stageType: 'segment', fare: 1300 },
                        { from: 'Comilla Paduar Bazar', to: "Cox's Bazar (Kolatoli Beach)", stageType: 'segment', fare: 1650 },
                        { from: 'Chattogram Dampara Counter', to: "Cox's Bazar (Kolatoli Beach)", stageType: 'segment', fare: 850 }
                    ]
                },
                {
                    operator_name: 'Green Line Paribahan',
                    coach_name: 'Green Line Double-Decker Volvo VIP',
                    reg_no: 'ঢাকা মেট্রো-ব ১৪-৮৮১২',
                    mode_type: 'bus',
                    class_type: 'Executive AC Chair (2+1)',
                    base_fare: 2000,
                    duration: '8h 30m',
                    origin_upazila: 'Dhaka',
                    dest_upazila: 'Coxsbazar Sadar',
                    origin_terminal: 'Dhaka (Rajarbagh Terminal)',
                    dest_terminal: "Cox's Bazar (Kolatoli)",
                    dep_time: '10:00 PM',
                    arr_time: '06:30 AM',
                    linked_destination: 'coxsbazar',
                    photo_url: 'images/operators/bus_greenline.png',
                    seat_preset: '2x1-30',
                    total_seats: 30,
                    available_seats: 26,
                    stoppages: [
                        { upazila: 'Feni Sadar', name: 'Feni Mohipal Highway Stop', arrTime: '01:00 AM', depTime: '01:10 AM', halt: '10m', stopType: 'Both (Boarding & Dropping)' },
                        { upazila: 'Chattogram', name: 'Chattogram GEC Circle', arrTime: '03:00 AM', depTime: '03:20 AM', halt: '20m', stopType: 'Both (Boarding & Dropping)' }
                    ],
                    stageFares: [
                        { from: 'Dhaka (Rajarbagh Terminal)', to: 'Chattogram GEC Circle', stageType: 'segment', fare: 1250 },
                        { from: 'Chattogram GEC Circle', to: "Cox's Bazar (Kolatoli)", stageType: 'segment', fare: 750 }
                    ]
                },
                {
                    operator_name: 'Hanif Enterprise',
                    coach_name: 'Hanif Hino 1J Hill Express',
                    reg_no: 'ঢাকা মেট্রো-ব ১১-৩০৫৪',
                    mode_type: 'bus',
                    class_type: 'Standard AC Chair (2+2)',
                    base_fare: 1200,
                    duration: '7h 30m',
                    origin_upazila: 'Dhaka',
                    dest_upazila: 'Khagrachhari Sadar',
                    origin_terminal: 'Dhaka (Sayedabad)',
                    dest_terminal: 'Khagrachhari (Sajek Convoy Gate)',
                    dep_time: '11:00 PM',
                    arr_time: '06:30 AM',
                    linked_destination: 'sajek',
                    photo_url: 'images/operators/bus_ena_regular_exact.png',
                    seat_preset: '2x2-40',
                    total_seats: 40,
                    available_seats: 34,
                    stoppages: [
                        { upazila: 'Comilla Sadar', name: 'Comilla Cantonment', arrTime: '01:15 AM', depTime: '01:25 AM', halt: '10m', stopType: 'Both (Boarding & Dropping)' }
                    ],
                    stageFares: [
                        { from: 'Comilla Cantonment', to: 'Khagrachhari (Sajek Convoy Gate)', stageType: 'segment', fare: 850 }
                    ]
                }
            ];

            for (const v of seedVehicles) {
                const opId = opMap[v.operator_name] || null;
                const [ins] = await conn.query(`
                    INSERT INTO transit_vehicles
                    (operator_id, operator_name, coach_name, reg_no, mode_type, class_type, base_fare, duration,
                     origin_upazila, dest_upazila, origin_terminal, dest_terminal, dep_time, arr_time,
                     linked_destination, photo_url, seat_preset, total_seats, available_seats,
                     seat_map_json, stoppages_json, stage_fares_json, is_active)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
                `, [
                    opId, v.operator_name, v.coach_name, v.reg_no, v.mode_type, v.class_type,
                    v.base_fare, v.duration, v.origin_upazila, v.dest_upazila, v.origin_terminal, v.dest_terminal,
                    v.dep_time, v.arr_time, v.linked_destination, v.photo_url, v.seat_preset,
                    v.total_seats, v.available_seats, JSON.stringify({ A1: 'female', A2: 'female', B1: 'vip', B2: 'vip' }),
                    JSON.stringify(v.stoppages), JSON.stringify(v.stageFares)
                ]);

                const vehId = ins.insertId;
                for (let i = 0; i < v.stoppages.length; i++) {
                    const st = v.stoppages[i];
                    await conn.query(
                        `INSERT INTO transit_stoppages (vehicle_id, stop_order, upazila, terminal_name, arr_time, dep_time, halt_mins, stop_type)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                        [vehId, i + 1, st.upazila, st.name, st.arrTime, st.depTime, parseInt(st.halt) || 10, st.stopType]
                    );
                }
                for (const sf of v.stageFares) {
                    await conn.query(
                        `INSERT INTO transit_stage_fares (vehicle_id, from_terminal, to_terminal, stage_type, fare)
                         VALUES (?, ?, ?, ?, ?)`,
                        [vehId, sf.from, sf.to, sf.stageType, sf.fare]
                    );
                }
            }
            console.log('  + Seeded persistent transit_operators & transit_vehicles');
        }

        // 6. Tour planner trips user ownership & booking split-bill + corporate quotations persistence
        const tripCols = await getTableColumns(conn, 'tour_planner_trips');
        await addColIfMissing(conn, 'tour_planner_trips', tripCols, 'user_id', 'INT DEFAULT NULL');

        const invCols2 = await getTableColumns(conn, 'tour_planner_inventory');
        await addColIfMissing(conn, 'tour_planner_inventory', invCols2, 'operator_id', 'INT DEFAULT NULL');
        await addColIfMissing(conn, 'tour_planner_inventory', invCols2, 'domain_key', "VARCHAR(50) DEFAULT 'transit'");

        const pkgCols = await getTableColumns(conn, 'packages');
        await addColIfMissing(conn, 'packages', pkgCols, 'is_active', 'TINYINT(1) DEFAULT 1');
        await addColIfMissing(conn, 'packages', pkgCols, 'category', "VARCHAR(50) DEFAULT 'beach'");
        await addColIfMissing(conn, 'packages', pkgCols, 'image_url', 'TEXT DEFAULT NULL');

        await conn.query(`
            CREATE TABLE IF NOT EXISTS split_bill_groups (
                id INT AUTO_INCREMENT PRIMARY KEY,
                booking_ref VARCHAR(60) NOT NULL UNIQUE,
                owner_user_id INT DEFAULT NULL,
                total_amount DECIMAL(10,2) NOT NULL,
                travelers_count INT NOT NULL DEFAULT 2,
                share_per_person DECIMAL(10,2) NOT NULL,
                currency VARCHAR(10) DEFAULT 'BDT',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        await conn.query(`
            CREATE TABLE IF NOT EXISTS split_bill_members (
                id INT AUTO_INCREMENT PRIMARY KEY,
                group_id INT NOT NULL,
                member_index INT NOT NULL,
                name VARCHAR(120) NOT NULL,
                email VARCHAR(150) DEFAULT NULL,
                share_amount DECIMAL(10,2) NOT NULL,
                paid TINYINT(1) DEFAULT 0,
                payment_method VARCHAR(50) DEFAULT NULL,
                trx_id VARCHAR(100) DEFAULT NULL,
                paid_at DATETIME DEFAULT NULL,
                FOREIGN KEY (group_id) REFERENCES split_bill_groups(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        await conn.query(`
            CREATE TABLE IF NOT EXISTS corporate_quotations (
                id INT AUTO_INCREMENT PRIMARY KEY,
                quotation_ref VARCHAR(60) NOT NULL UNIQUE,
                user_id INT DEFAULT NULL,
                company_name VARCHAR(180) NOT NULL,
                contact_person VARCHAR(120) NOT NULL,
                email VARCHAR(150) NOT NULL,
                phone VARCHAR(50) DEFAULT NULL,
                destination VARCHAR(150) NOT NULL,
                delegates_count INT NOT NULL,
                duration_days INT NOT NULL,
                bus_type VARCHAR(80) DEFAULT '30_seat_ac_charter',
                rooms_type VARCHAR(80) DEFAULT 'twin_sharing',
                include_conference_hall TINYINT(1) DEFAULT 1,
                include_buffet_catering TINYINT(1) DEFAULT 1,
                gross_subtotal DECIMAL(12,2) NOT NULL,
                discount_percent INT DEFAULT 0,
                discount_amount DECIMAL(12,2) DEFAULT 0,
                net_taxable_base DECIMAL(12,2) NOT NULL,
                vat_amount DECIMAL(12,2) NOT NULL,
                ait_amount DECIMAL(12,2) NOT NULL,
                grand_total_bdt DECIMAL(12,2) NOT NULL,
                status ENUM('draft','submitted','approved','invoiced') DEFAULT 'submitted',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        // 7. Seed demo Partner & Corporate accounts cleanly if absent (password: Partner@2026 / Corp@2026 hashed via bcrypt when sync script runs)
        console.log('🎉 TravelUp Global Unified Migration (v3.0) completed successfully!');
    } catch (err) {
        console.error('❌ Migration v3 error:', err);
        throw err;
    } finally {
        conn.release();
    }
}

migrate().then(() => process.exit(0)).catch(() => process.exit(1));
