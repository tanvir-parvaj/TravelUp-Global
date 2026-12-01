const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { testConnection } = require('./config/db');
const { getJwtSecret } = require('./utils/security');

// Fail fast if JWT_SECRET is missing or weak
getJwtSecret();

// Import Clean Modular Route Handlers
const authRoutes = require('./routes/authRoutes');
const destinationRoutes = require('./routes/destinationRoutes');
const packageRoutes = require('./routes/packageRoutes');
const tripBuilderRoutes = require('./routes/tripBuilderRoutes');
const tourPlannerRoutes = require('./routes/tourPlannerRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const quotationRoutes = require('./routes/quotationRoutes');
const alertRoutes = require('./routes/alertRoutes');
const adminRoutes = require('./routes/adminRoutes');
const catalogRoutes = require('./routes/catalogRoutes');
const partnerRoutes = require('./routes/partnerRoutes');
const paymentRoutes = require('./routes/paymentRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

// Configured CORS origins (strict in production via ALLOWED_ORIGINS, flexible for local dev ports)
const configuredOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

function isAllowedOrigin(origin) {
    if (!origin) return true; // Same-origin or server-to-server / file:// null origin in desktop dev
    if (configuredOrigins.includes(origin)) return true;
    try {
        const u = new URL(origin);
        if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
        if (u.hostname.endsWith('.github.io')) return true;
    } catch {}
    return false;
}

app.use(cors({
    origin: (origin, cb) => {
        if (isAllowedOrigin(origin)) return cb(null, true);
        return cb(new Error('Origin not allowed by CORS policy'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    credentials: true
}));

app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
});

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Serve Client Static Files (HTML, CSS, JS, Images) with no-store on HTML so UI updates apply immediately
app.use(express.static(path.join(__dirname, '../client'), {
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
    }
}));

// Fix nested accidental URLs like /index.html/trip-planner.html or /client/login.html
app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    if (/\/index\.html\/.+/i.test(req.path)) {
        const cleaned = req.path.replace(/^.*\/index\.html/i, '');
        return res.redirect(302, cleaned.startsWith('/') ? cleaned : '/' + cleaned);
    }
    if (/^\/client\/.+/i.test(req.path)) {
        const cleaned = req.path.replace(/^\/client/i, '');
        return res.redirect(302, cleaned.startsWith('/') ? cleaned : '/' + cleaned);
    }
    next();
});

// Mount API Endpoints
app.use('/api/auth', authRoutes);
app.use('/api/destinations', destinationRoutes);
app.use('/api/packages', packageRoutes);
app.use('/api/trip-builder', tripBuilderRoutes);
app.use('/api/tour-planner', tourPlannerRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/corporate', quotationRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/partner', partnerRoutes);
app.use('/api/payments', paymentRoutes);

// Health Check API
app.get('/api/health', (req, res) => {
    res.json({
        status: 'UP',
        service: 'TravelUp Global Platform API (v3.0)',
        academic_project: 'DIU CSE Markup & Scripting Languages Lab',
        database: 'MySQL Connected',
        timestamp: new Date().toISOString()
    });
});

// Fallback: redirect broken page paths to canonical root instead of serving index.html at wrong depth
app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ success: false, message: 'API endpoint not found.' });
    }
    const cleanRel = req.path.replace(/^\/+/, '');
    const clientRoot = path.resolve(__dirname, '../client');
    const filePath = path.resolve(clientRoot, cleanRel);
    if (!filePath.startsWith(clientRoot)) {
        return res.status(403).send('Forbidden');
    }

    // Never return index.html for missing JS/CSS/image/font assets
    const ext = path.extname(req.path).toLowerCase();
    if (ext && ext !== '.html') {
        return res.sendFile(filePath, err => {
            if (err) res.status(404).send('Asset not found');
        });
    }

    if (req.path.endsWith('.html')) {
        return res.sendFile(filePath, err => {
            if (err) res.redirect(302, '/index.html');
        });
    }
    return res.redirect(302, '/index.html');
});

// Global error handler (including CORS rejection)
app.use((err, req, res, next) => {
    if (err && err.message && err.message.includes('CORS')) {
        return res.status(403).json({ success: false, message: err.message });
    }
    console.error('Unhandled server error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
});

app.listen(PORT, async () => {
    console.log(`\n============================================================`);
    console.log(`TravelUp Global Engine v3.0 running on port ${PORT}`);
    console.log(`Local URL: http://localhost:${PORT}`);
    console.log(`============================================================\n`);
    await testConnection();
});
