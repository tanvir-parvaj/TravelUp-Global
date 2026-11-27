const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const {
    INTERNAL_STAFF_ROLES,
    PARTNER_ROLES,
    CORPORATE_ROLES,
    normalizeRole,
    getPortalForRole,
    getJwtSecret
} = require('../utils/security');

async function resolveUserFromToken(token) {
    const decoded = jwt.verify(token, getJwtSecret());
    const [rows] = await pool.query(
        'SELECT id, name, email, role, status, organization, organization_id, token_version FROM users WHERE id = ? LIMIT 1',
        [decoded.id]
    );
    if (rows.length === 0) {
        throw new Error('Account no longer exists.');
    }
    const dbUser = rows[0];
    if (dbUser.status && dbUser.status !== 'active') {
        throw new Error('Account is inactive or suspended.');
    }
    if (decoded.tv !== undefined && dbUser.token_version !== undefined && Number(decoded.tv) !== Number(dbUser.token_version)) {
        throw new Error('Session invalidated after security update. Please sign in again.');
    }

    const normRole = normalizeRole(dbUser.role);
    return {
        id: dbUser.id,
        email: dbUser.email,
        name: dbUser.name,
        rawRole: dbUser.role,
        role: normRole,
        portal: getPortalForRole(normRole),
        organization: dbUser.organization || null,
        organization_id: dbUser.organization_id || null
    };
}

// 1. Strict JWT verification against live DB state
async function verifyToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    if (!authHeader) {
        return res.status(401).json({ success: false, message: 'Access denied. Authentication token required.' });
    }

    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
    if (!token) {
        return res.status(401).json({ success: false, message: 'Access denied. Empty token.' });
    }

    try {
        req.user = await resolveUserFromToken(token);
        next();
    } catch (error) {
        return res.status(401).json({ success: false, message: error.message || 'Invalid or expired authentication session.' });
    }
}

// Optional auth middleware (attaches req.user when valid token present; never fails request)
async function optionalAuth(req, res, next) {
    const authHeader = req.headers['authorization'];
    if (!authHeader) {
        req.user = null;
        return next();
    }
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
    if (!token) {
        req.user = null;
        return next();
    }
    try {
        req.user = await resolveUserFromToken(token);
    } catch {
        req.user = null;
    }
    next();
}

// 2. Role validator generator (normalizes both user role and allowed roles)
function requireRoles(...allowedRoles) {
    const normalizedAllowed = allowedRoles.map(normalizeRole);
    return (req, res, next) => {
        const userRole = req.user ? normalizeRole(req.user.role) : null;
        if (!userRole || (!normalizedAllowed.includes(userRole) && userRole !== 'super_admin')) {
            return res.status(403).json({
                success: false,
                message: `Forbidden: Insufficient role privilege. Required: [${normalizedAllowed.join(', ')}].`
            });
        }
        next();
    };
}

// 3. Portal & Role Guards
const requireInternalStaff = requireRoles(...INTERNAL_STAFF_ROLES);
const requireSuperAdmin = (req, res, next) => {
    const userRole = req.user ? normalizeRole(req.user.role) : null;
    if (userRole !== 'super_admin') {
        return res.status(403).json({ success: false, message: 'Forbidden: Super Administrator privilege required.' });
    }
    next();
};
const requireCatalogStaff = requireRoles('super_admin', 'ops_manager', 'catalog_editor');
const requireOpsManager = requireRoles('super_admin', 'ops_manager');
const requireFinance = requireRoles('super_admin', 'finance_officer');
const requireBookingsStaff = requireRoles('super_admin', 'ops_manager', 'finance_officer', 'support_agent');
const requirePartner = requireRoles('super_admin', 'ops_manager', ...PARTNER_ROLES);
const requirePartnerOwner = requireRoles('super_admin', 'ops_manager', 'operator_owner');
const requireCorporate = requireRoles('super_admin', 'ops_manager', ...CORPORATE_ROLES);

// Legacy aliases preserved for backward compatibility
const requireStaff = requireInternalStaff;
const requireUploaderOrAdmin = requireCatalogStaff;
const requireManagerOrAdmin = requireOpsManager;
const requireSupportOrAdmin = requireRoles('super_admin', 'ops_manager', 'support_agent');
const requireContentStaff = requireCatalogStaff;
const requireAdmin = requireInternalStaff;

module.exports = {
    verifyToken,
    optionalAuth,
    requireRoles,
    requireInternalStaff,
    requireStaff,
    requireSuperAdmin,
    requireCatalogStaff,
    requireOpsManager,
    requireFinance,
    requireBookingsStaff,
    requirePartner,
    requirePartnerOwner,
    requireCorporate,
    requireUploaderOrAdmin,
    requireManagerOrAdmin,
    requireSupportOrAdmin,
    requireContentStaff,
    requireAdmin,
    STAFF_ROLES: INTERNAL_STAFF_ROLES
};
