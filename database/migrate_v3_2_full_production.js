/**
 * TravelUp Global v3.2 — Full Production Schema & Curated Demo Dataset Migration
 * 1. Adds `is_demo` flag across all catalog, booking, and user tables for safe bulk purge.
 * 2. Creates `payment_transactions` & `email_logs` tables and booking pricing audit columns.
 * 3. Fixes legacy mismatched destination/package data & seeds realistic Google-researched BD demo records.
 */
const path = require('path');
const fs = require('fs');
const modulePaths = [
    path.join(__dirname, '../server/node_modules'),
    path.join(__dirname, 'node_modules')
];
for (const mp of modulePaths) {
    if (fs.existsSync(mp)) module.paths.push(mp);
}
require('dotenv').config({ path: path.join(__dirname, '../server/.env') });
const bcrypt = require('bcryptjs');
const { pool } = require('../server/config/db');

async function addColumnIfMissing(table, column, definition) {
    const [cols] = await pool.query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [table, column]
    );
    if (cols.length === 0) {
        await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
        console.log(`+ Added ${table}.${column}`);
    }
}

async function run() {
    console.log('Starting TravelUp Global v3.2 Migration & Curated Seed...');

    // 1. Add is_demo column across editable/seedable tables
    const demoTables = [
        'transit_operators', 'transit_vehicles', 'transit_routes', 'tour_planner_inventory',
        'destinations', 'packages', 'package_addons', 'coupons', 'hotels', 'hotel_rooms',
        'restaurants', 'activities', 'attractions', 'tour_guides', 'flights',
        'transportation', 'travel_alerts', 'blogs', 'bookings', 'tour_planner_trips',
        'corporate_quotations', 'users'
    ];
    for (const t of demoTables) {
        await addColumnIfMissing(t, 'is_demo', 'TINYINT(1) NOT NULL DEFAULT 0');
    }

    // 2. Add booking & trip coupon/seat-lock audit columns
    await addColumnIfMissing('bookings', 'coupon_code', 'VARCHAR(64) NULL');
    await addColumnIfMissing('bookings', 'discount_amount', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00');
    await addColumnIfMissing('tour_planner_trips', 'coupon_code', 'VARCHAR(64) NULL');
    await addColumnIfMissing('tour_planner_trips', 'discount_amount', 'DECIMAL(12,2) NOT NULL DEFAULT 0.00');
    await addColumnIfMissing('tour_planner_trips', 'selected_seats_json', 'TEXT NULL');

    // 3. Create payment_transactions and email_logs tables
    await pool.query(`
        CREATE TABLE IF NOT EXISTS payment_transactions (
            id INT AUTO_INCREMENT PRIMARY KEY,
            gateway_ref VARCHAR(64) NOT NULL UNIQUE,
            entity_type ENUM('package_booking', 'custom_trip', 'split_share', 'corporate_quote') NOT NULL,
            entity_id INT NOT NULL,
            entity_ref VARCHAR(64) NOT NULL,
            user_id INT NULL,
            method VARCHAR(40) NOT NULL DEFAULT 'SSLCommerz',
            amount_bdt DECIMAL(12,2) NOT NULL DEFAULT 0.00,
            currency VARCHAR(10) NOT NULL DEFAULT 'BDT',
            status ENUM('initiated', 'verified', 'failed', 'refunded') NOT NULL DEFAULT 'initiated',
            sandbox_mode TINYINT(1) NOT NULL DEFAULT 1,
            gateway_payload TEXT NULL,
            verified_at DATETIME NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_pay_entity (entity_type, entity_ref),
            INDEX idx_pay_status (status)
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS email_logs (
            id INT AUTO_INCREMENT PRIMARY KEY,
            recipient VARCHAR(191) NOT NULL,
            subject VARCHAR(255) NOT NULL,
            template_key VARCHAR(64) NOT NULL DEFAULT 'generic',
            body_preview TEXT NULL,
            delivery_mode VARCHAR(32) NOT NULL DEFAULT 'sandbox_log',
            status VARCHAR(32) NOT NULL DEFAULT 'sent',
            error_msg TEXT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS corporate_quotations (
            id INT AUTO_INCREMENT PRIMARY KEY,
            quotation_ref VARCHAR(64) NOT NULL UNIQUE,
            user_id INT NULL,
            company_name VARCHAR(191) NOT NULL,
            contact_person VARCHAR(191) NOT NULL,
            email VARCHAR(191) NOT NULL,
            phone VARCHAR(64) NULL,
            destination VARCHAR(128) NOT NULL,
            delegates_count INT NOT NULL DEFAULT 25,
            duration_days INT NOT NULL DEFAULT 3,
            bus_type VARCHAR(64) NULL,
            rooms_type VARCHAR(64) NULL,
            include_conference_hall TINYINT(1) DEFAULT 1,
            include_buffet_catering TINYINT(1) DEFAULT 1,
            gross_subtotal DECIMAL(12,2) DEFAULT 0,
            discount_percent DECIMAL(5,2) DEFAULT 0,
            discount_amount DECIMAL(12,2) DEFAULT 0,
            net_taxable_base DECIMAL(12,2) DEFAULT 0,
            vat_amount DECIMAL(12,2) DEFAULT 0,
            ait_amount DECIMAL(12,2) DEFAULT 0,
            grand_total_bdt DECIMAL(12,2) DEFAULT 0,
            status VARCHAR(32) DEFAULT 'submitted',
            is_demo TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // 4. Clean up legacy mismatched destination & package metadata
    const destFixes = [
        [1, 'bali-indonesia', 'Indonesia', 'images/subcategories/sub_acc_villa.png'],
        [2, 'santorini-greece', 'Greece', 'images/subcategories/sub_acc_resort.png'],
        [3, 'tokyo-japan', 'Japan', 'images/subcategories/sub_transit_train.png'],
        [4, 'maldives-paradise', 'Maldives', 'images/subcategories/sub_att_beaches.png'],
        [5, 'bangkok-thailand', 'Thailand', 'images/subcategories/sub_acc_hotel.png'],
        [6, 'coxs-bazar-inani', 'Bangladesh', 'images/subcategories/sub_att_beaches.png'],
        [7, 'dubai-luxury-city', 'United Arab Emirates', 'images/subcategories/sub_transit_flight.png'],
        [8, 'paris-europe-discovery', 'France', 'images/subcategories/sub_att_history.png']
    ];
    for (const [id, slug, country, img] of destFixes) {
        await pool.query(
            `UPDATE destinations SET slug = COALESCE(slug, ?), country = ?, image_url = COALESCE(NULLIF(image_url, ''), ?), status = 'active' WHERE id = ?`,
            [slug, country, img, id]
        );
    }
    await pool.query(`UPDATE destinations SET name_en = 'Nilgiri Hill Top, Bandarban', image_url = 'images/subcategories/sub_act_trekking.png' WHERE id = 21`);
    await pool.query(`UPDATE destinations SET image_url = 'images/subcategories/sub_att_beaches.png' WHERE id IN (9,10) AND (image_url LIKE '%unsplash%' OR image_url IS NULL)`);
    await pool.query(`UPDATE destinations SET image_url = 'images/subcategories/sub_act_trekking.png' WHERE id IN (11,13) AND (image_url LIKE '%unsplash%' OR image_url IS NULL)`);
    await pool.query(`UPDATE destinations SET image_url = 'images/subcategories/sub_att_waterfalls.png' WHERE id = 12 AND (image_url LIKE '%unsplash%' OR image_url IS NULL)`);
    await pool.query(`UPDATE destinations SET image_url = 'images/subcategories/sub_att_parks.png' WHERE id = 14 AND (image_url LIKE '%unsplash%' OR image_url IS NULL)`);

    // Ensure local asset images work seamlessly in tour_planner_inventory too
    await pool.query(`UPDATE tour_planner_inventory SET img = 'images/subcategories/sub_att_beaches.png' WHERE img LIKE '%photo-1622308644420%'`);

    // 5. Enrich existing packages with real realistic BDT pricing, images & multi-day itineraries
    const pkgUpdates = [
        [1, 19, 'Bali Island Escape (4D/3N)', 4, 68500, 620, 'images/subcategories/sub_acc_villa.png', 'TravelUp Global Holidays', [
            { day: 1, title: 'Ngurah Rai Arrival & Seminyak', detail: 'Private airport transfer, beachfront resort check-in & Uluwatu sunset temple.' },
            { day: 2, title: 'Nusa Penida Island Hopping', detail: 'Fast boat excursion to Kelingking Cliff, Crystal Bay & snorkeling.' },
            { day: 3, title: 'Ubud Rice Terraces & Swing', detail: 'Tegalalang terraces, coffee plantation tasting & Kintamani volcano view.' },
            { day: 4, title: 'Souvenir Market & Departure', detail: 'Breakfast buffet, last-minute shopping & return flight drop-off.' }
        ]],
        [2, 16, 'Dubai City & Desert Safari (4D/3N)', 4, 89000, 810, 'images/subcategories/sub_transit_flight.png', 'TravelUp Global Holidays', [
            { day: 1, title: 'DXB Arrival & Marina Dhow Cruise', detail: 'Meet & greet, Deira check-in and evening Marina dinner cruise.' },
            { day: 2, title: 'Burj Khalifa & Dubai Mall', detail: 'Half-day city tour, Dubai Frame & 124th floor observation deck.' },
            { day: 3, title: 'Red Dune Desert Safari', detail: '4x4 dune bashing, camel ride, Tanoura show & BBQ buffet dinner.' },
            { day: 4, title: 'Gold Souk & Departure', detail: 'Morning leisure & DXB airport drop.' }
        ]],
        [3, 15, 'Bangkok & Pattaya Classic (4D/3N)', 4, 49500, 450, 'images/subcategories/sub_acc_hotel.png', 'TravelUp Global Holidays', [
            { day: 1, title: 'Suvarnabhumi Arrival -> Pattaya', detail: 'Private transfer to Pattaya beachfront hotel & Alcazar cabaret.' },
            { day: 2, title: 'Coral Island Speedboat Tour', detail: 'Koh Larn parasailing, sea walking & seafood lunch.' },
            { day: 3, title: 'Bangkok Safari World & Cruise', detail: 'Transfer back to Bangkok & Chao Phraya Princess dinner cruise.' },
            { day: 4, title: 'Pratunam Shopping & Flight Home', detail: 'Check-out & private airport transfer.' }
        ]],
        [4, 8, 'Paris & Swiss Alps Express (6D/5N)', 6, 178000, 1620, 'images/subcategories/sub_att_history.png', 'TravelUp Global Holidays', [
            { day: 1, title: 'Paris Arrival & Seine Cruise', detail: 'CDG transfer & evening Eiffel Tower river cruise.' },
            { day: 2, title: 'Louvre & Montmartre Walk', detail: 'Guided city landmarks pass with Metro travel card.' },
            { day: 3, title: 'TGV Express to Lucerne', detail: 'Scenic high-speed rail arrival in Switzerland.' },
            { day: 4, title: 'Mt. Titlis Cliff Walk & Cable Car', detail: 'Full-day Alpine glacier snow experience.' },
            { day: 5, title: 'Zurich Old Town & Lake Boat', detail: 'Evening chocolate factory visit & lakeside dinner.' },
            { day: 6, title: 'Zurich Airport Departure', detail: 'Breakfast & rail transfer to ZRH terminal.' }
        ]],
        [5, 9, "Cox's Bazar Luxury Beach Break (3D/2N)", 3, 12500, 115, 'images/subcategories/sub_acc_resort.png', 'Sea Pearl & Green Line Desk', [
            { day: 1, title: 'Overnight Volvo AC / Flight -> Inani', detail: 'Check-in at Marine Drive beachfront resort & Himchari sunset.' },
            { day: 2, title: 'Marine Drive, Parasailing & Reef Point', detail: 'Breakfast buffet, adventure sports & Burmese market visit.' },
            { day: 3, title: 'Sugandha Morning & Return Transit', detail: 'Sunrise beach walk, late fresh-up & return departure.' }
        ]],
        [6, 11, 'Sajek Valley Cloud Kingdom Explorer (3D/2N)', 3, 9800, 90, 'images/subcategories/sub_act_trekking.png', 'Shanti & Meghpunji Collective', [
            { day: 1, title: 'Dhaka -> Khagrachari -> Chander Gari', detail: 'Morning army convoy ascent to Konglak Para hill cottage.' },
            { day: 2, title: 'Cloud Sunrise, Helipad & Alutila Cave', detail: 'Sunrise above clouds, bamboo chicken lunch & Risang Waterfall.' },
            { day: 3, title: 'Tarikh Para Descent & Return Bus', detail: 'Morning valley viewpoint & overnight return to Dhaka.' }
        ]]
    ];
    for (const [id, destId, title, days, bdt, usd, img, op, itin] of pkgUpdates) {
        await pool.query(
            `UPDATE packages SET destination_id = ?, title_en = ?, duration_days = ?, price_bdt = ?, price_usd = ?, image_url = ?, operator_name = ?, itinerary_json = ?, is_active = 1 WHERE id = ?`,
            [destId, title, days, bdt, usd, img, op, JSON.stringify(itin), id]
        );
    }

    // Seed 2 additional curated Bangladesh demo packages if fewer than 8 exist
    const [[pkgCnt]] = await pool.query('SELECT COUNT(*) c FROM packages');
    if (pkgCnt.c < 8) {
        const extraPkgs = [
            [12, 'Sylhet Tea Trails & Ratargul Escape (3D/2N)', 'সিলেট চা বাগান ও রাতারগুল ভ্রমণ', 3, 11500, 105, 'Parabat Express Snigdha Train, Eco Resort, Boat Pass, Guide', 10, 'Nature & Heritage', 'images/subcategories/sub_att_waterfalls.png', 'Grand Sylhet & BR Rail Desk', [
                { day: 1, title: 'Parabat Express -> Ratargul Swamp Forest', detail: 'Scenic railway arrival, boat ride through submerged swamp & hotel check-in.' },
                { day: 2, title: 'Jaflong, Bisnakandi & Seven-Layer Tea', detail: 'Reserved AC HiAce tour across stone rivers & Lawachara edge.' },
                { day: 3, title: 'Malnicherra Tea Estate & Return', detail: 'Morning tea plantation walk & Upaban/Parabat return.' }
            ]],
            [14, 'Sundarbans Wildlife Cruise Vessel (3D/2N)', 'সুন্দরবন রয়েল ক্রুজ ওয়াইল্ডলাইফ ট্যুর', 3, 16500, 150, 'MV Sundarban Cruiser Cabin, Forest Permits, Armed Guard, Full Board', 5, 'Wildlife & Cruise', 'images/subcategories/sub_act_cruise.png', 'Sundarban Eco Cruises', [
                { day: 1, title: 'Khulna Boarding -> Harbaria Eco Point', detail: 'Vessel welcome, mangrove canal boat ride & river sunset dinner.' },
                { day: 2, title: 'Kotka Wildlife Sanctuary & Jamtola Beach', detail: 'Guided watchtower spotted deer walk & quiet creek paddling.' },
                { day: 3, title: 'Koromjol Crocodile Centre & Return', detail: 'Final wooden trail walk before Khulna evening disembarkation.' }
            ]]
        ];
        for (const [destId, tEn, tBn, days, bdt, usd, inc, disc, cat, img, op, itin] of extraPkgs) {
            await pool.query(
                `INSERT INTO packages (destination_id, title_en, title_bn, duration_days, price_bdt, price_usd, included_services, discount_percent, category, image_url, operator_name, itinerary_json, is_active, is_demo)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)`,
                [destId, tEn, tBn, days, bdt, usd, inc, disc, cat, img, op, JSON.stringify(itin)]
            );
        }
    }

    // 6. Seed Partner Operators across all 8 transport/service modes (demo flagged)
    const demoOperators = [
        ['Shyamoli NR Travels', 'transit', 'bus', 'images/operators/logo_shyamoli.png', 'images/operators/bus_shyamoli.png', '+880 1711-009911', 'desk@shyamolinr-demo.com', 'Intercity AC Volvo & Sleeper network across Bangladesh'],
        ['Saint Martin Paribahan', 'transit', 'bus', 'images/operators/logo_saintmartin.png', 'images/operators/bus_saintmartin.png', '+880 1811-223344', 'ops@saintmartinbus-demo.com', 'Coastal Marine Drive & Teknaf Sleeper coaches'],
        ['Biman Bangladesh Airlines', 'transit', 'flight', 'images/operators/logo_biman.png', 'images/operators/bus_biman.png', '+880 2-8901600', 'domestic@biman-demo.com', 'National flag carrier serving DAC, CXB, CGP, ZYL, SPD, BZL'],
        ['Novoair', 'transit', 'flight', 'images/subcategories/sub_transit_flight.png', 'images/subcategories/sub_transit_flight.png', '+880 1755-656660', 'fly@novoair-demo.com', 'Domestic ATR 72-500 reliable regional flights'],
        ['Sundarban Navigation Co.', 'transit', 'launch', 'images/subcategories/sub_transit_ferry.png', 'images/subcategories/sub_transit_ferry.png', '+880 1712-445566', 'sadarghat@sundarbanlaunch-demo.com', 'Luxury multi-deck river cruisers on Dhaka-Barishal corridor'],
        ['Sajek Chander Gari Co-op', 'transit', 'jeep', 'images/subcategories/sub_act_trekking.png', 'images/subcategories/sub_act_trekking.png', '+880 1855-778899', 'hillconvoy@sajekjeep-demo.com', 'Military-convoy cleared 4x4 hill jeeps from Khagrachari & Dighinala'],
        ['TravelUp Last-Mile Fleet', 'transit', 'microbus', 'images/subcategories/sub_transit_vancar.png', 'images/subcategories/sub_transit_taxi.png', '+880 1700-112233', 'fleet@travelup-demo.com', 'First-mile CNG, airport sedan taxi, HiAce microbus & cargo pickup']
    ];
    for (const op of demoOperators) {
        const [ex] = await pool.query('SELECT id FROM transit_operators WHERE LOWER(name) = LOWER(?) LIMIT 1', [op[0]]);
        if (ex.length === 0) {
            await pool.query(
                `INSERT INTO transit_operators (name, domain_key, subcategory_slug, logo_url, banner_url, contact_phone, contact_email, about, rating, verified, status, is_demo)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 4.8, 1, 'active', 1)`,
                op
            );
        }
    }

    const [allOps] = await pool.query('SELECT id, name FROM transit_operators');
    const opIdByName = Object.fromEntries(allOps.map(o => [o.name.toLowerCase(), o.id]));

    // 7. Seed Multi-Modal `transit_vehicles` covering ALL 8 modes (Bus, Train, Flight, Launch, Jeep, Microbus, Taxi, CNG, Truck)
    const demoVehicles = [
        // Buses
        ['Saint Martin Paribahan', 'Saint Martin Hyundai Universe AC Sleeper', 'DHAKA METRO-BA-14-9201', 'bus', 'AC Business Sleeper', 2200, '9h 30m', 'Dhaka', 'Teknaf', 'Dhaka Arambagh Counter', 'Teknaf Ghat Jetty Counter', '09:30 PM', '07:00 AM', 'saint-martin', 'images/operators/bus_saintmartin.png', 'sleeper-32', 32, [{ upazila: 'Cumilla', name: 'Cumilla Bypass', arrTime: '12:15 AM', depTime: '12:40 AM', halt: 25, stopType: 'Rest' }, { upazila: 'Coxsbazar Sadar', name: 'Kolatoli Dolphin More', arrTime: '05:30 AM', depTime: '05:45 AM', halt: 15, stopType: 'Drop' }], [{ from: 'Dhaka', to: "Cox's Bazar", fare: 2000 }, { from: 'Dhaka', to: 'Teknaf', fare: 2200 }]],
        ['Shyamoli NR Travels', 'Shyamoli Scania 14.5m Highway Express', 'DHAKA METRO-BA-15-6110', 'bus', 'AC Luxury 2x1', 1100, '5h 30m', 'Dhaka', 'Sylhet Sadar', 'Dhaka Gabtoli / Kallayanpur', 'Sylhet Kadamtali Central', '11:30 PM', '05:00 AM', 'sylhet', 'images/operators/bus_shyamoli.png', '2x1-30', 30, [{ upazila: 'Bhairab', name: 'Bhairab Bridge', arrTime: '01:20 AM', depTime: '01:25 AM', halt: 5, stopType: 'Pickup' }, { upazila: 'Habiganj', name: 'Shaistaganj', arrTime: '03:15 AM', depTime: '03:25 AM', halt: 10, stopType: 'Both' }], [{ from: 'Dhaka', to: 'Sreemangal', fare: 950 }, { from: 'Dhaka', to: 'Sylhet', fare: 1100 }]],
        ['Hanif Enterprise', 'Hanif Shanti-Line Hill Cruiser', 'DHAKA METRO-BA-12-4418', 'bus', 'Non-AC Hino 1J', 850, '7h 00m', 'Dhaka', 'Khagrachhari Sadar', 'Sayedabad Terminal', 'Khagrachhari Shapla Chattar', '11:00 PM', '06:00 AM', 'sajek-valley', 'images/operators/bus_hanif.png', '2x2-40', 40, [{ upazila: 'Feni', name: 'Feni Mohipal', arrTime: '02:00 AM', depTime: '02:15 AM', halt: 15, stopType: 'Rest' }], [{ from: 'Dhaka', to: 'Khagrachari', fare: 850 }]],
        // Trains
        ['Bangladesh Railway', "Cox's Bazar Express (814) Snigdha AC", 'BR-814-SNIGDHA', 'train', 'Train • Snigdha AC Chair', 1320, '8h 30m', 'Dhaka', 'Coxsbazar Sadar', 'Kamalapur Railway Station', "Cox's Bazar Iconic Railway Station", '10:30 PM', '07:00 AM', 'cox-s-bazar', 'images/subcategories/sub_transit_train.png', '2x2-40', 40, [{ upazila: 'Bimanbandar', name: 'Dhaka Airport Station', arrTime: '10:55 PM', depTime: '11:00 PM', halt: 5, stopType: 'Pickup' }, { upazila: 'Chattogram', name: 'Chattogram Junction', arrTime: '04:00 AM', depTime: '04:20 AM', halt: 20, stopType: 'Both' }], [{ from: 'Dhaka', to: 'Chattogram', fare: 750 }, { from: 'Dhaka', to: "Cox's Bazar", fare: 1320 }]],
        ['Bangladesh Railway', 'Parabat Express (709) Snigdha AC', 'BR-709-PARABAT', 'train', 'Train • Snigdha AC Chair', 880, '6h 20m', 'Dhaka', 'Sylhet Sadar', 'Kamalapur Railway Station', 'Sylhet Central Railway Station', '06:20 AM', '12:40 PM', 'sylhet', 'images/subcategories/sub_transit_train.png', '2x2-40', 40, [{ upazila: 'Sreemangal', name: 'Sreemangal Station', arrTime: '10:45 AM', depTime: '10:50 AM', halt: 5, stopType: 'Drop' }], [{ from: 'Dhaka', to: 'Sreemangal', fare: 680 }, { from: 'Dhaka', to: 'Sylhet', fare: 880 }]],
        // Flights
        ['US-Bangla Airlines', 'US-Bangla BS-141 ATR-72 Domestic Jet', 'BS-141-CXB', 'flight', 'Flight • Economy + 20kg', 5200, '1h 05m', 'Dhaka', 'Coxsbazar Sadar', 'Hazrat Shahjalal Int. (DAC)', "Cox's Bazar Airport (CXB)", '08:30 AM', '09:35 AM', 'cox-s-bazar', 'images/operators/bus_biman.png', '2x2-40', 40, [], [{ from: 'DAC', to: 'CXB', fare: 5200 }]],
        ['Biman Bangladesh Airlines', 'Biman BG-433 Dash 8-400', 'BG-433-ZYL', 'flight', 'Flight • Super Saver', 4400, '0h 50m', 'Dhaka', 'Sylhet Sadar', 'Hazrat Shahjalal Int. (DAC)', 'Osmani Int. Airport (ZYL)', '01:15 PM', '02:05 PM', 'sylhet', 'images/subcategories/sub_transit_flight.png', '2x2-40', 40, [], [{ from: 'DAC', to: 'ZYL', fare: 4400 }]],
        // Launch / Cruise Ship
        ['Keari Sindbad Cruises', 'Keari Sindbad Upper Deck Sea Cruiser', 'MV-KEARI-SM01', 'launch', 'Launch / Ship • Pearl Lounge', 1400, '2h 15m', 'Teknaf', 'Saint Martin', 'Teknaf Damdamiya Jetty', "Saint Martin's North Jetty", '09:30 AM', '11:45 AM', 'saint-martin', 'images/subcategories/sub_transit_ferry.png', '2x2-40', 40, [], [{ from: 'Teknaf', to: 'Saint Martin', fare: 1400 }]],
        ['Sundarban Navigation Co.', 'MV Sundarban-12 River Launch VIP Cabin', 'MV-SUN-12', 'launch', 'Launch • Double AC Cabin', 2600, '8h 30m', 'Dhaka', 'Barishal Sadar', 'Sadarghat Launch Terminal', 'Barishal River Port Terminal', '08:30 PM', '05:00 AM', 'all', 'images/subcategories/sub_act_cruise.png', 'sleeper-32', 32, [], [{ from: 'Sadarghat', to: 'Barishal', fare: 2600 }]],
        // Jeep / Chander Gari (4x4 Last Mile)
        ['Sajek Chander Gari Co-op', 'Mahindra Bolero 4x4 Chander Gari Convoy', 'KHAGRA-CHA-1104', 'jeep', 'Jeep • 4x4 12-Pax Charter', 6000, '2h 30m', 'Khagrachhari Sadar', 'Baghaichhari', 'Khagrachhari Shapla / Baghaihat', 'Sajek Valley Ruilui Helipad', '10:00 AM', '12:30 PM', 'sajek-valley', 'images/subcategories/sub_act_trekking.png', '2x1-30', 12, [{ upazila: 'Dighinala', name: 'Baghaihat Army Checkpost', arrTime: '10:50 AM', depTime: '11:00 AM', halt: 10, stopType: 'Both' }], [{ from: 'Khagrachari', to: 'Sajek Valley', fare: 6000 }]],
        // Microbus & Shuttle
        ['TravelUp Last-Mile Fleet', 'Toyota HiAce Super GL AC Transfer', 'DHAKA-CHA-19-4002', 'microbus', 'Microbus • 11-Seat AC Charter', 4200, 'Full Day', 'Dhaka', 'all', 'Origin Doorstep / Airport', 'Main Counter / Resort Gate', 'Flexible', '12 Hours', 'all', 'images/subcategories/sub_transit_vancar.png', '2x1-30', 11, [], [{ from: 'City Center', to: 'Airport / Hub', fare: 4200 }]],
        // Taxi Sedan
        ['TravelUp Last-Mile Fleet', 'Toyota Axio Hybrid Airport Sedan', 'DHAKA-GA-31-8812', 'taxi', 'Private Taxi • 4-Seat AC', 1450, '45m', 'Dhaka', 'all', 'Traveler Home / Office', 'Kamalapur / Airport / Arambagh', 'On Demand', '+45 mins', 'all', 'images/subcategories/sub_transit_taxi.png', '2x1-30', 4, [], [{ from: 'Doorstep', to: 'Departure Terminal', fare: 1450 }]],
        // First-Mile CNG
        ['TravelUp Last-Mile Fleet', 'Registered Metro Green CNG Auto', 'DHAKA-THA-11-5092', 'cng', 'First-Mile CNG • Upazila Shuttle', 320, '25m', 'Dhaka', 'all', 'Local Bazar / Upazila Stand', 'Highway Bus Counter', 'On Demand', '+25 mins', 'all', 'images/subcategories/sub_transit_taxi.png', '2x1-30', 3, [], [{ from: 'Doorstep', to: 'Highway Stand', fare: 320 }]],
        // Cargo Truck
        ['TravelUp Last-Mile Fleet', 'Tata Covered Luggage & Camping Pickup', 'DHAKA-TA-18-3341', 'truck', 'Cargo Logistics • 1.5 Ton Seal', 5200, 'Direct', 'Dhaka', 'all', 'Group Assembly Warehouse', 'Basecamp / Hotel Gate', 'Scheduled', 'Direct Freight', 'all', 'images/categories/cat_cargo.png', '2x1-30', 2, [], [{ from: 'Origin', to: 'Destination', fare: 5200 }]]
    ];

    for (const v of demoVehicles) {
        const [opName, coach, reg, mode, cls, fare, dur, oUpa, dUpa, oTerm, dTerm, dep, arr, destSlug, photo, preset, seats, stops, stages] = v;
        const [ex] = await pool.query('SELECT id FROM transit_vehicles WHERE coach_name = ? LIMIT 1', [coach]);
        if (ex.length === 0) {
            const opId = opIdByName[opName.toLowerCase()] || 1;
            const [ins] = await pool.query(
                `INSERT INTO transit_vehicles
                 (operator_id, operator_name, coach_name, reg_no, mode_type, class_type, base_fare, duration,
                  origin_upazila, dest_upazila, origin_terminal, dest_terminal, dep_time, arr_time,
                  linked_destination, photo_url, seat_preset, total_seats, available_seats,
                  seat_map_json, stoppages_json, stage_fares_json, is_active, is_demo)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?, 1, 1)`,
                [opId, opName, coach, reg, mode, cls, fare, dur, oUpa, dUpa, oTerm, dTerm, dep, arr, destSlug, photo, preset, seats, seats, JSON.stringify(stops), JSON.stringify(stages)]
            );
            const vehId = ins.insertId;
            for (let i = 0; i < stops.length; i++) {
                const s = stops[i];
                await pool.query(
                    `INSERT INTO transit_stoppages (vehicle_id, stop_order, upazila, terminal_name, arr_time, dep_time, halt_mins, stop_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [vehId, i + 1, s.upazila, s.name, s.arrTime, s.depTime, s.halt, s.stopType]
                );
            }
            for (const sf of stages) {
                await pool.query(
                    `INSERT INTO transit_stage_fares (vehicle_id, from_terminal, to_terminal, stage_type, fare) VALUES (?, ?, ?, 'segment', ?)`,
                    [vehId, sf.from, sf.to, sf.fare]
                );
            }
        }
    }

    // 8. Seed `transit_routes` if empty
    const [[trCnt]] = await pool.query('SELECT COUNT(*) c FROM transit_routes');
    if (trCnt.c === 0) {
        const routesSeed = [
            ['Ena Transport', 'AC Sleeper Coach', 'Scania Multi-Axle', 'VIP Sleeper', 'Dhaka', 'Arambagh Counter', "Cox's Bazar", 'Kolatoli Beach', '10:30 PM', '06:45 AM', 8.25, 2200, 32, 32, 'sleeper', 'images/operators/bus_ena.png', 'luxury'],
            ['Green Line Paribahan', 'Double-Decker Volvo', 'Volvo B11R', 'Business Class', 'Dhaka', 'Rajarbagh Terminal', "Cox's Bazar", 'Kolatoli Dolphin More', '10:00 PM', '06:30 AM', 8.5, 2000, 30, 30, '2x1', 'images/operators/bus_greenline.png', 'recommended'],
            ['Bangladesh Railway', 'Intercity Express', 'BR-814 Snigdha', 'AC Chair', 'Dhaka', 'Kamalapur Station', "Cox's Bazar", 'Iconic Railway Station', '10:30 PM', '07:00 AM', 8.5, 1320, 40, 40, '2x2', 'images/subcategories/sub_transit_train.png', 'recommended'],
            ['Hanif Enterprise', 'AC Hino Chair', 'Hino 1J Express', 'Standard AC', 'Dhaka', 'Sayedabad Counter', 'Khagrachari', 'Shapla Chattar', '11:00 PM', '06:30 AM', 7.5, 1200, 40, 40, '2x2', 'images/operators/bus_hanif.png', 'budget']
        ];
        for (const r of routesSeed) {
            await pool.query(
                `INSERT INTO transit_routes
                 (operator_name, vehicle_type, vehicle_model, service_class, origin_district, origin_point,
                  destination_district, destination_point, departure_time, arrival_time, duration_hours,
                  base_fare, total_seats, available_seats, seat_layout_type, stoppages_json, amenities_json,
                  image_url, tier_tag, is_active, is_demo)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '["AC","WiFi","USB"]', ?, ?, 1, 1)`,
                r
            );
        }
    }

    // 9. Enrich `hotels`, `hotel_rooms`, `restaurants`, `activities`, `blogs` with verified BD landmark demo entries
    const demoHotels = [
        [9, 'HTL-CXB-SP01', 'Sea Pearl Beach Resort & Spa (Inani)', 'সী পার্ল বিচ রিসোর্ট অ্যান্ড স্পা', 5, 'Resort', 'Inani Beach, Marine Drive', "Cox's Bazar", 'Bangladesh', 'Jaliapalong, Inani, Ukhiya', '+880 1844-016001', 'res@seapearl-demo.com', 'images/subcategories/sub_acc_resort.png', 'luxury', 14500, 16500, '5-star beachfront eco resort overlooking Bay of Bengal private beach.'],
        [12, 'HTL-SYL-GS01', 'Grand Sultan Tea Resort & Golf', 'গ্র্যান্ড সুলতান টি রিসোর্ট', 5, 'Resort', 'Sreemangal Valley', 'Moulvibazar', 'Bangladesh', 'Radhanagar, Sreemangal', '+880 1730-793552', 'stay@grandsultan-demo.com', 'images/subcategories/sub_acc_villa.png', 'luxury', 15500, 17800, '5-star luxury golf & tea resort surrounded by Lush Lawachara hills.'],
        [11, 'HTL-SAJ-MP01', 'Meghpunji Eco Cottage Sajek', 'মেঘপুঞ্জি ইকো কটেজ', 4, 'Cottage', 'Ruilui Para Cliff', 'Rangamati', 'Bangladesh', 'Konglak View Road, Sajek', '+880 1815-761051', 'book@meghpunji-demo.com', 'images/subcategories/sub_acc_homestay.png', 'midrange', 4500, 5200, 'Panoramic wooden hillside cottage above the clouds at Sajek Valley.'],
        [13, 'HTL-BAN-SR01', 'Sairu Hill Resort Bandarban', 'সাইরু হিল রিসোর্ট', 5, 'Resort', 'Chimbuk Hill Ridge', 'Bandarban', 'Bangladesh', '18 Km Thanchi Road, Chimbuk', '+880 1531-411111', 'hello@sairuhill-demo.com', 'images/subcategories/sub_act_trekking.png', 'luxury', 11000, 12800, 'Boutique mountain infinity-view hill resort overlooking Sangu valley.']
    ];
    for (const h of demoHotels) {
        const [ex] = await pool.query('SELECT id FROM hotels WHERE hotel_code = ? LIMIT 1', [h[1]]);
        if (ex.length === 0) {
            const [ins] = await pool.query(
                `INSERT INTO hotels
                 (destination_id, hotel_code, name_en, name_bn, star_rating, hotel_type, area_name, city, country, address, phone, email, cover_image, tier, base_price, selling_price, short_desc_en, is_active, status, is_demo)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'active', 1)`,
                h
            );
            await pool.query(
                `INSERT INTO hotel_rooms (hotel_id, room_name_en, room_type, capacity_adults, capacity_children, image_url, is_demo)
                 VALUES (?, 'Superior Hill/Sea View King', 'Deluxe', 2, 1, ?, 1)`,
                [ins.insertId, h[12]]
            );
        }
    }

    // Seed demo partner & corporate accounts for live portal testing (easily purged via is_demo=1)
    const demoPassHash = await bcrypt.hash('TravelUp@2026!', 12);
    const demoPortalAccounts = [
        ['Ena Operator Partner', 'partner.ena@travelupglobal.com', 'operator_owner', 'Ena Transport', opIdByName['ena transport'] || 1, '+880 1711-889900'],
        ['Apex Corporate HR Admin', 'corp.hr@travelupglobal.com', 'corporate_admin', 'Apex Textiles BD', null, '+880 1712-990011'],
        ['Demo Traveler Account', 'traveler.demo@travelupglobal.com', 'customer', null, null, '+880 1713-112244']
    ];
    for (const [name, email, role, org, orgId, phone] of demoPortalAccounts) {
        const [ex] = await pool.query('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1', [email]);
        if (ex.length === 0) {
            await pool.query(
                `INSERT INTO users (name, email, password, role, status, organization, organization_id, phone, preferred_lang, is_demo)
                 VALUES (?, ?, ?, ?, 'active', ?, ?, ?, 'en', 1)`,
                [name, email, demoPassHash, role, org, orgId, phone]
            );
        }
    }

    // Ensure blogs have clean local images (fallback fix if Unsplash broken)
    await pool.query(`UPDATE blogs SET image_url = 'images/subcategories/sub_act_trekking.png', is_demo = 1 WHERE image_url IS NULL OR image_url = '' OR image_url LIKE '%unsplash%'`);

    // 10. Sync summary output
    const [[tvCnt]] = await pool.query('SELECT COUNT(*) total, SUM(is_demo) demo FROM transit_vehicles');
    const [[opCnt]] = await pool.query('SELECT COUNT(*) total, SUM(is_demo) demo FROM transit_operators');
    const [[htCnt]] = await pool.query('SELECT COUNT(*) total, SUM(is_demo) demo FROM hotels');
    const [[pkCnt]] = await pool.query('SELECT COUNT(*) total, SUM(is_demo) demo FROM packages');

    console.log('Migration v3.2 complete:', { transit_vehicles: tvCnt, transit_operators: opCnt, hotels: htCnt, packages: pkCnt });
    process.exit(0);
}

run().catch(err => {
    console.error('Migration v3.2 failed:', err);
    process.exit(1);
});
