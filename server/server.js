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

// Serve Client Static Files (HTML, CSS, JS, Images)
app.use(express.static(path.join(__dirname, '../client')));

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

// Fallback to requested HTML file or client/index.html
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
    if (req.path.endsWith('.html') || req.path.includes('.')) {
        return res.sendFile(filePath, err => {
            if (err) res.sendFile(path.join(clientRoot, 'index.html'));
        });
    }
    return res.sendFile(path.join(clientRoot, 'index.html'));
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
