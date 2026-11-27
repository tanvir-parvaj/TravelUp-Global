const crypto = require('crypto');

const ROLE_ALIASES = {
    admin: 'super_admin',
    superadmin: 'super_admin',
    super_admin: 'super_admin',
    manager: 'ops_manager',
    ops_manager: 'ops_manager',
    accountant: 'finance_officer',
    finance_officer: 'finance_officer',
    uploader: 'catalog_editor',
    moderator: 'catalog_editor',
    catalog_editor: 'catalog_editor',
    support: 'support_agent',
    support_agent: 'support_agent',
    operator_owner: 'operator_owner',
    operator_staff: 'operator_staff',
    corporate_admin: 'corporate_admin',
    corporate_hr: 'corporate_hr',
    customer: 'customer'
};

const INTERNAL_STAFF_ROLES = ['super_admin', 'ops_manager', 'catalog_editor', 'finance_officer', 'support_agent'];
const PARTNER_ROLES = ['operator_owner', 'operator_staff'];
const CORPORATE_ROLES = ['corporate_admin', 'corporate_hr'];

function normalizeRole(role) {
    if (!role) return 'customer';
    const key = String(role).trim().toLowerCase();
    return ROLE_ALIASES[key] || 'customer';
}

function getPortalForRole(role) {
    const norm = normalizeRole(role);
    if (INTERNAL_STAFF_ROLES.includes(norm)) return 'admin';
    if (PARTNER_ROLES.includes(norm)) return 'partner';
    if (CORPORATE_ROLES.includes(norm)) return 'corporate';
    return 'traveler';
}

function getJwtSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 16) {
        throw new Error('FATAL SECURITY ERROR: JWT_SECRET must be configured in server/.env (at least 16 characters).');
    }
    return secret;
}

// Bounded in-memory sliding-window rate limiter
const rateBuckets = new Map();
const MAX_RATE_BUCKETS = 3000;

function checkRateLimit(key, limit = 20, windowMs = 60_000) {
    const now = Date.now();
    if (rateBuckets.size >= MAX_RATE_BUCKETS) {
        for (const [k, rec] of rateBuckets.entries()) {
            if (now > rec.expiresAt) rateBuckets.delete(k);
        }
        if (rateBuckets.size >= MAX_RATE_BUCKETS) {
            const firstKey = rateBuckets.keys().next().value;
            if (firstKey) rateBuckets.delete(firstKey);
        }
    }

    const rec = rateBuckets.get(key);
    if (!rec || now > rec.expiresAt) {
        rateBuckets.set(key, { count: 1, expiresAt: now + windowMs });
        return { allowed: true, remaining: limit - 1 };
    }
    if (rec.count >= limit) {
        return { allowed: false, remaining: 0, retryAfterSec: Math.ceil((rec.expiresAt - now) / 1000) };
    }
    rec.count += 1;
    return { allowed: true, remaining: limit - rec.count };
}

function validateStrongPassword(password) {
    if (typeof password !== 'string' || password.length < 8) {
        return 'Password must be at least 8 characters long.';
    }
    if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
        return 'Password must include uppercase, lowercase letters, and at least one number.';
    }
    return null;
}

function generateSecureCode(prefix = 'STF') {
    const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
    return `${prefix}-${rand}`;
}

function getClientIp(req) {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
    return req.socket?.remoteAddress || 'unknown';
}

async function logSecurityAudit(pool, { userId = null, email = null, role = null, action, targetType = null, targetId = null, ip = null, metadata = null }) {
    try {
        await pool.query(
            `INSERT INTO security_audit_logs (user_id, actor_email, actor_role, action, target_type, target_id, ip_address, metadata_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [userId, email, role, action, targetType, targetId ? String(targetId) : null, ip, metadata ? JSON.stringify(metadata) : null]
        );
    } catch (e) {
        // Never crash primary flow on audit write failure
        console.warn('Audit log skipped:', e.message);
    }
}

module.exports = {
    ROLE_ALIASES,
    INTERNAL_STAFF_ROLES,
    PARTNER_ROLES,
    CORPORATE_ROLES,
    normalizeRole,
    getPortalForRole,
    getJwtSecret,
    checkRateLimit,
    validateStrongPassword,
    generateSecureCode,
    getClientIp,
    logSecurityAudit
};
