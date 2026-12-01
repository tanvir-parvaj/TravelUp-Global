/**
 * TravelUp Global — Full-Stack E2E Integration Verification
 * Tests DB connectivity, seeded data, auth & OTP emails, server-side tamper-proof pricing,
 * seat double-booking locks, payment gateway verify, wishlist, upload, bulk delete & demo summary.
 * Cleans up its own test transactions before exiting so DB stays clean.
 */
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { pool } = require('../config/db');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5000';

async function api(route, opts = {}) {
    const res = await fetch(`${BASE}${route}`, opts);
    const text = await res.text();
    let data = {};
    try { data = JSON.parse(text); } catch { data = { raw: text }; }
    return { status: res.status, ok: res.ok, data };
}

function assert(cond, msg) {
    if (!cond) throw new Error('ASSERTION FAILED: ' + msg);
}

async function run() {
    console.log(`Running E2E Suite against ${BASE}...`);
    const createdCleanup = { bookingRefs: [], tripCodes: [], vehicleIds: [], uploadedFiles: [] };
    try {

    // 1. Health & Public Catalog Endpoints
    const health = await api('/api/health');
    assert(health.ok && health.data.status === 'UP', '/api/health must return UP');

    const fleet = await api('/api/catalog/fleet');
    assert(fleet.ok && fleet.data.vehicles.length >= 14, `Expected >=14 live fleet vehicles, got ${fleet.data.vehicles?.length}`);
    const modes = new Set(fleet.data.vehicles.map(v => v.modeType));
    ['bus', 'train', 'flight', 'launch', 'jeep', 'microbus', 'taxi', 'cng'].forEach(m => {
        assert(modes.has(m), `Missing transport mode '${m}' in live fleet`);
    });

    const pkgs = await api('/api/packages');
    assert(pkgs.ok && pkgs.data.data.length >= 6, 'Packages catalog should load');
    const realPkg = pkgs.data.data[0];

    const blogs = await api('/api/catalog/blogs');
    assert(blogs.ok && Array.isArray(blogs.data.blogs), 'Blogs endpoint should load');

    // Canonical Slug Matching (coxsbazar === cox-s-bazar, saintmartin === saint-martin)
    const invCox1 = await api('/api/tour-planner/inventory?destination=coxsbazar');
    const invCox2 = await api('/api/tour-planner/inventory?destination=cox-s-bazar');
    assert(invCox1.ok && invCox2.ok && invCox1.data.count === invCox2.data.count && invCox1.data.count > 0, 'Canonical slug matching failed for Coxs Bazar');

    // 2. Traveler & Partner & Corporate Auth + Forgot Password Email Log
    const travLogin = await api('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'traveler.demo@travelupglobal.com', password: 'TravelUp@2026!', portal: 'customer' })
    });
    assert(travLogin.ok && travLogin.data.token, 'Demo traveler login failed');
    const travHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${travLogin.data.token}` };

    const partnerLogin = await api('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'partner.ena@travelupglobal.com', password: 'TravelUp@2026!', portal: 'partner' })
    });
    assert(partnerLogin.ok && partnerLogin.data.token, 'Demo partner login failed');

    const corpLogin = await api('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'corp.hr@travelupglobal.com', password: 'TravelUp@2026!', portal: 'corporate' })
    });
    assert(corpLogin.ok && corpLogin.data.token, 'Demo corporate login failed');

    const forgot = await api('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'traveler.demo@travelupglobal.com' })
    });
    assert(forgot.ok, 'Forgot password endpoint failed');

    // 3. Tamper-Proof Server Price Verification + Payment Verify
    const tamperedBooking = await api('/api/bookings', {
        method: 'POST',
        headers: travHeaders,
        body: JSON.stringify({
            destination_id: realPkg.destination_id,
            package_id: realPkg.id,
            start_date: '2026-12-20',
            travelers_count: 2,
            total_price: 1, // Deliberately tampered low value!
            coupon_code: 'WELCOME2026'
        })
    });
    assert(tamperedBooking.status === 201 && tamperedBooking.data.gateway_ref, 'Package booking creation failed');
    assert(tamperedBooking.data.pricing.final_total_bdt > 1000, 'Server MUST ignore tampered client price=1 and recompute real DB price');
    createdCleanup.bookingRefs.push(tamperedBooking.data.booking_ref);

    const payVer = await api('/api/payments/verify', {
        method: 'POST',
        headers: travHeaders,
        body: JSON.stringify({ gateway_ref: tamperedBooking.data.gateway_ref, method: 'bKash' })
    });
    assert(payVer.ok && payVer.data.status === 'verified', 'Payment verification failed');

    // 4. Seat Lock Double-Booking Guard
    const seatKey = `Z${Math.floor(10 + Math.random() * 80)}`;
    const firstVeh = fleet.data.vehicles.find(v => ['bus', 'train', 'flight'].includes(v.modeType) && Number(v.fare) >= 500) || fleet.data.vehicles[0];
    const trip1 = await api('/api/tour-planner/save-trip', {
        method: 'POST',
        headers: travHeaders,
        body: JSON.stringify({
            origin_upazila: 'Dhaka',
            destination_slug: 'cox-s-bazar',
            departure_date: '2026-12-22',
            travelers_count: 1,
            components_data: {
                coach: { id: firstVeh.id, vehicle_id: firstVeh.id, name: firstVeh.name, seats: [seatKey], price: 1 }
            }
        })
    });
    assert(trip1.status === 201 && trip1.data.grand_total >= 500, `Custom trip should recompute real fare & confirm seat (got status=${trip1.status}, total=${trip1.data?.grand_total})`);
    createdCleanup.tripCodes.push(trip1.data.trip_code);

    const trip2Conflict = await api('/api/tour-planner/save-trip', {
        method: 'POST',
        headers: travHeaders,
        body: JSON.stringify({
            origin_upazila: 'Dhaka',
            destination_slug: 'cox-s-bazar',
            departure_date: '2026-12-22',
            travelers_count: 1,
            session_id: 'other-user-session',
            components_data: {
                coach: { id: firstVeh.id, vehicle_id: firstVeh.id, name: firstVeh.name, seats: [seatKey] }
            }
        })
    });
    assert(trip2Conflict.status === 409, `Expected 409 seat conflict, got ${trip2Conflict.status}`);

    // 5. Wishlist Toggle
    const wl1 = await api('/api/bookings/wishlist', {
        method: 'POST',
        headers: travHeaders,
        body: JSON.stringify({ package_id: realPkg.id, destination_id: realPkg.destination_id })
    });
    assert(wl1.ok, 'Wishlist save failed');
    const wl2 = await api('/api/bookings/wishlist', {
        method: 'POST',
        headers: travHeaders,
        body: JSON.stringify({ package_id: realPkg.id, destination_id: realPkg.destination_id })
    });
    assert(wl2.ok && wl2.data.saved === false, 'Wishlist toggle off failed');

    // 6. Super Admin Upload + Bulk Delete + Demo Summary
    const [[saUser]] = await pool.query("SELECT id, email FROM users WHERE role IN ('admin','super_admin') AND status = 'active' LIMIT 1");
    assert(saUser, 'Need at least 1 active Super Admin in MySQL');
    const jwt = require('jsonwebtoken');
    const saToken = jwt.sign(
        { id: saUser.id, email: saUser.email, role: 'super_admin', portal: 'admin', tv: 1 },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
    );
    const adminHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${saToken}` };

    // Refresh token_version match just in case
    const [[saFull]] = await pool.query('SELECT token_version FROM users WHERE id = ?', [saUser.id]);
    const validSaToken = jwt.sign(
        { id: saUser.id, email: saUser.email, role: 'super_admin', portal: 'admin', tv: saFull.token_version || 1 },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
    );
    adminHeaders.Authorization = `Bearer ${validSaToken}`;

    const demoSum = await api('/api/admin/demo-summary', { headers: adminHeaders });
    assert(demoSum.ok && demoSum.data.total_demo > 0, 'Demo summary should report active demo records');

    const emailLogs = await api('/api/admin/operations/email-logs', { headers: adminHeaders });
    assert(emailLogs.ok && emailLogs.data.logs.length >= 1, 'Email logs should capture OTP/confirmation dispatches');

    // Image Upload test (1x1 PNG)
    const pngBuf = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const fd = new FormData();
    fd.append('file', new Blob([pngBuf], { type: 'image/png' }), 'test-pixel.png');
    const upRes = await fetch(`${BASE}/api/admin/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${validSaToken}` },
        body: fd
    });
    const upJson = await upRes.json();
    assert(upRes.ok && upJson.url && upJson.url.startsWith('uploads/'), 'Image upload endpoint failed');
    createdCleanup.uploadedFiles.push(upJson.filename);

    // Scratch fleet vehicle -> Bulk Delete test
    const scratchVeh = await api('/api/catalog/fleet', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ operator: 'Ena Transport', name: 'E2E-Test-Coach', from: 'Dhaka', to: 'Sylhet', fare: 999 })
    });
    assert(scratchVeh.status === 201 && scratchVeh.data.vehicle.id, 'Scratch vehicle create failed');
    const bulkDel = await api('/api/admin/bulk-delete', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ resource: 'transit_vehicles', ids: [scratchVeh.data.vehicle.id] })
    });
    assert(bulkDel.ok && bulkDel.data.deleted === 1, 'Bulk delete failed');

    console.log('✅ ALL E2E CHECKS PASSED:', {
        fleetModes: Array.from(modes),
        packagesCount: pkgs.data.data.length,
        demoTotal: demoSum.data.total_demo,
        emailLogsCount: emailLogs.data.logs.length
    });
    } finally {
        // Always clean up test rows & uploaded file so DB stays pristine
        for (const ref of createdCleanup.bookingRefs) {
            await pool.query('DELETE FROM payment_transactions WHERE entity_ref = ?', [ref]).catch(() => {});
            await pool.query('DELETE FROM bookings WHERE booking_ref = ?', [ref]).catch(() => {});
        }
        for (const tc of createdCleanup.tripCodes) {
            await pool.query('DELETE FROM payment_transactions WHERE entity_ref = ?', [tc]).catch(() => {});
            await pool.query('DELETE FROM tour_planner_seat_holds WHERE held_by_session = ?', [tc]).catch(() => {});
            await pool.query('DELETE FROM tour_planner_trips WHERE trip_code = ?', [tc]).catch(() => {});
        }
        for (const fn of createdCleanup.uploadedFiles) {
            const p = path.resolve(__dirname, '../../client/uploads', fn);
            if (fs.existsSync(p)) fs.unlinkSync(p);
        }
    }
    process.exit(0);
}

run().catch(err => {
    console.error('❌ E2E FAILED:', err);
    process.exit(1);
});
