const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const emailService = require('../services/emailService');
const {
    INTERNAL_STAFF_ROLES,
    PARTNER_ROLES,
    CORPORATE_ROLES,
    normalizeRole,
    getPortalForRole,
    getJwtSecret,
    checkRateLimit,
    validateStrongPassword,
    getClientIp,
    logSecurityAudit
} = require('../utils/security');

const BCRYPT_ROUNDS = 12;

function signAuthToken(user) {
    const normRole = normalizeRole(user.role);
    return jwt.sign(
        {
            id: user.id,
            email: user.email,
            role: normRole,
            rawRole: user.role,
            portal: getPortalForRole(normRole),
            organization: user.organization || null,
            organization_id: user.organization_id || null,
            tv: user.token_version || 1
        },
        getJwtSecret(),
        { expiresIn: '7d' }
    );
}

function serializeUser(u) {
    const normRole = normalizeRole(u.role);
    return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: normRole,
        rawRole: u.role,
        portal: getPortalForRole(normRole),
        phone: u.phone || null,
        organization: u.organization || null,
        organization_id: u.organization_id || null,
        preferred_lang: u.preferred_lang || 'en',
        avatar_url: u.avatar_url || null,
        passport_number: u.passport_number || null,
        passport_expiry: u.passport_expiry || null,
        emergency_contact: u.emergency_contact || null,
        has_pin: Boolean(u.security_pin_hash)
    };
}

// 1. Register User (Traveler, Partner Operator, Corporate Admin, or Invite-Verified Staff)
exports.register = async (req, res) => {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`register:${ip}`, 15, 60_000);
    if (!rl.allowed) {
        return res.status(429).json({ success: false, message: `Too many signup attempts. Retry in ${rl.retryAfterSec}s.` });
    }

    const conn = await pool.getConnection();
    try {
        const { name, email, password, role, staff_code, phone, organization } = req.body;
        if (!name || !email || !password) {
            return res.status(400).json({ success: false, message: 'Name, email, and password are required.' });
        }

        const cleanEmail = String(email).trim().toLowerCase();
        const pwErr = validateStrongPassword(password);
        if (pwErr) {
            return res.status(400).json({ success: false, message: pwErr });
        }

        await conn.beginTransaction();

        const [existing] = await conn.query('SELECT id FROM users WHERE email = ? LIMIT 1', [cleanEmail]);
        if (existing.length > 0) {
            await conn.rollback();
            return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
        }

        let requestedRole = normalizeRole(role || 'customer');
        let assignedRole = requestedRole;
        let validatedOrg = organization ? String(organization).trim() : null;
        let validatedOrgId = null;
        let matchedInviteId = null;

        // Internal staff roles MUST provide a valid single-use cryptographic invite code (or explicit env MASTER_ADMIN_KEY)
        if (INTERNAL_STAFF_ROLES.includes(requestedRole)) {
            const rawCode = String(staff_code || '').trim().toUpperCase();
            if (!rawCode) {
                await conn.rollback();
                return res.status(403).json({
                    success: false,
                    message: 'Authorization Reference Code is required for internal staff registration.'
                });
            }

            const envMaster = process.env.MASTER_ADMIN_KEY ? process.env.MASTER_ADMIN_KEY.trim().toUpperCase() : null;
            const isEnvMaster = Boolean(envMaster && rawCode === envMaster);

            if (!isEnvMaster) {
                const [invites] = await conn.query(
                    `SELECT * FROM staff_invitations
                     WHERE UPPER(invite_code) = ?
                       AND is_used = 0
                       AND status != 'revoked'
                       AND (expires_at IS NULL OR expires_at > NOW())
                     LIMIT 1 FOR UPDATE`,
                    [rawCode]
                );
                if (invites.length === 0) {
                    await conn.rollback();
                    return res.status(403).json({
                        success: false,
                        message: 'Invalid, expired, or already claimed authorization code.'
                    });
                }
                const inv = invites[0];
                matchedInviteId = inv.id;
                assignedRole = normalizeRole(inv.role || requestedRole);
                if (inv.organization) validatedOrg = inv.organization;
                if (inv.organization_id) validatedOrgId = inv.organization_id;
            }
        } else if (PARTNER_ROLES.includes(requestedRole)) {
            if (!validatedOrg) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: 'Organization / Operator name is required for Partner registration.'
                });
            }
            // Optional invite code can pre-verify a partner; otherwise register as operator_owner with pending operator profile
            if (requestedRole === 'operator_staff') {
                const rawCode = String(staff_code || '').trim().toUpperCase();
                if (!rawCode) {
                    await conn.rollback();
                    return res.status(403).json({ success: false, message: 'Operator staff accounts require an invite code.' });
                }
                const [invites] = await conn.query(
                    `SELECT * FROM staff_invitations
                     WHERE UPPER(invite_code) = ? AND is_used = 0 AND status != 'revoked'
                       AND (expires_at IS NULL OR expires_at > NOW()) LIMIT 1 FOR UPDATE`,
                    [rawCode]
                );
                if (invites.length === 0) {
                    await conn.rollback();
                    return res.status(403).json({ success: false, message: 'Invalid or expired partner invite code.' });
                }
                matchedInviteId = invites[0].id;
                validatedOrg = invites[0].organization || validatedOrg;
                validatedOrgId = invites[0].organization_id || null;
            } else {
                const [existingOp] = await conn.query('SELECT id FROM transit_operators WHERE LOWER(name) = LOWER(?) LIMIT 1', [validatedOrg]);
                if (existingOp.length > 0) {
                    validatedOrgId = existingOp[0].id;
                } else {
                    const [opIns] = await conn.query(
                        `INSERT INTO transit_operators (name, domain_key, subcategory_slug, contact_phone, contact_email, verified, status)
                         VALUES (?, 'transit', 'bus', ?, ?, 0, 'pending')`,
                        [validatedOrg, phone || null, cleanEmail]
                    );
                    validatedOrgId = opIns.insertId;
                }
            }
        } else if (CORPORATE_ROLES.includes(requestedRole)) {
            if (!validatedOrg) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: 'Company name is required for Corporate B2B registration.'
                });
            }
        } else {
            assignedRole = 'customer';
        }

        const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);
        const defaultAvatar = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80';

        const [result] = await conn.query(
            `INSERT INTO users (name, email, password, role, status, phone, organization, organization_id, token_version, preferred_lang, avatar_url)
             VALUES (?, ?, ?, ?, 'active', ?, ?, ?, 1, 'en', ?)`,
            [String(name).trim(), cleanEmail, hashedPassword, assignedRole, phone || null, validatedOrg, validatedOrgId, defaultAvatar]
        );

        const newUserId = result.insertId;
        if (assignedRole === 'operator_owner' && validatedOrgId) {
            await conn.query('UPDATE transit_operators SET owner_user_id = COALESCE(owner_user_id, ?) WHERE id = ?', [newUserId, validatedOrgId]);
        }

        if (matchedInviteId) {
            await conn.query(
                `UPDATE staff_invitations SET is_used = 1, status = 'active', email = ?, name = ?, used_by = ? WHERE id = ?`,
                [cleanEmail, String(name).trim(), newUserId, matchedInviteId]
            );
        }

        await conn.commit();

        const userObj = {
            id: newUserId,
            name: String(name).trim(),
            email: cleanEmail,
            role: assignedRole,
            phone: phone || null,
            organization: validatedOrg,
            organization_id: validatedOrgId,
            preferred_lang: 'en',
            avatar_url: defaultAvatar,
            token_version: 1
        };
        const token = signAuthToken(userObj);

        await logSecurityAudit(pool, {
            userId: newUserId,
            email: cleanEmail,
            role: assignedRole,
            action: 'USER_REGISTER',
            targetType: 'user',
            targetId: newUserId,
            ip
        });

        return res.status(201).json({
            success: true,
            message: 'Account created successfully',
            token,
            user: serializeUser(userObj)
        });
    } catch (error) {
        await conn.rollback();
        console.error('Registration Error:', error);
        return res.status(500).json({ success: false, message: 'Server error during registration', error: error.message });
    } finally {
        conn.release();
    }
};

// 2. Login User (Strict Portal Isolation)
exports.login = async (req, res) => {
    const ip = getClientIp(req);
    const { email, password, portal } = req.body || {};

    if (!email || !password) {
        return res.status(400).json({ success: false, message: 'Email/phone and password are required.' });
    }

    const identifier = String(email).trim();
    const rl = checkRateLimit(`login:${ip}:${identifier.toLowerCase()}`, 12, 60_000);
    if (!rl.allowed) {
        return res.status(429).json({ success: false, message: `Too many login attempts. Please wait ${rl.retryAfterSec}s.` });
    }

    try {
        const [users] = await pool.query(
            'SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR phone = ? LIMIT 1',
            [identifier, identifier]
        );
        if (users.length === 0) {
            await logSecurityAudit(pool, { email: identifier, action: 'LOGIN_FAILED_NOT_FOUND', ip });
            return res.status(401).json({ success: false, message: 'Invalid email/phone or password.' });
        }

        const user = users[0];
        if (user.status && user.status !== 'active') {
            return res.status(403).json({ success: false, message: 'Account is inactive or suspended. Contact administrator.' });
        }

        const isMatch = await bcrypt.compare(password, user.password).catch(() => false);
        if (!isMatch) {
            await logSecurityAudit(pool, { userId: user.id, email: user.email, role: user.role, action: 'LOGIN_FAILED_BAD_PASSWORD', ip });
            return res.status(401).json({ success: false, message: 'Invalid email/phone or password.' });
        }

        const normRole = normalizeRole(user.role);
        const actualPortal = getPortalForRole(normRole);

        // Strict Portal Isolation Enforcement
        if (portal) {
            const requested = String(portal).toLowerCase();
            if (requested === 'staff' || requested === 'admin') {
                if (actualPortal !== 'admin') {
                    return res.status(403).json({
                        success: false,
                        message: 'Access denied: This account does not have internal Operations/Admin staff privileges.'
                    });
                }
            } else if (requested === 'partner' && actualPortal !== 'partner') {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied: Please use a Partner/Operator account for the Partner Hub.'
                });
            } else if (requested === 'corporate' && actualPortal !== 'corporate') {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied: Please use a Corporate B2B account for the Corporate Portal.'
                });
            } else if (requested === 'customer' || requested === 'traveler') {
                if (actualPortal === 'admin') {
                    return res.status(403).json({
                        success: false,
                        redirectTo: 'staff-login.html',
                        message: 'Internal Staff account detected. Please authorize through the dedicated Staff Gate (staff-login.html).'
                    });
                }
            }
        }

        await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
        const token = signAuthToken(user);

        await logSecurityAudit(pool, {
            userId: user.id,
            email: user.email,
            role: normRole,
            action: 'LOGIN_SUCCESS',
            targetType: 'portal',
            targetId: actualPortal,
            ip
        });

        return res.json({
            success: true,
            message: 'Login successful',
            token,
            user: serializeUser(user)
        });
    } catch (error) {
        console.error('Login Error:', error);
        return res.status(500).json({ success: false, message: 'Server error during login', error: error.message });
    }
};

// 3. Staff Security PIN Login (Dedicated Staff Gate Quick Auth)
exports.pinLogin = async (req, res) => {
    const ip = getClientIp(req);
    const { email, pin } = req.body || {};

    if (!email || !pin || !/^\d{6}$/.test(String(pin).trim())) {
        return res.status(400).json({ success: false, message: 'Staff email and 6-digit Security PIN are required.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const rl = checkRateLimit(`pin:${ip}:${cleanEmail}`, 6, 300_000);
    if (!rl.allowed) {
        return res.status(429).json({ success: false, message: `Too many PIN attempts. Locked for ${rl.retryAfterSec}s.` });
    }

    try {
        const [users] = await pool.query('SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1', [cleanEmail]);
        if (users.length === 0) {
            return res.status(401).json({ success: false, message: 'Invalid staff credentials or PIN.' });
        }
        const user = users[0];
        const normRole = normalizeRole(user.role);
        if (!INTERNAL_STAFF_ROLES.includes(normRole) || user.status !== 'active') {
            return res.status(403).json({ success: false, message: 'PIN login is restricted to active internal staff.' });
        }
        if (!user.security_pin_hash) {
            return res.status(400).json({ success: false, message: 'Security PIN has not been configured for this account yet. Sign in with password first.' });
        }

        const ok = await bcrypt.compare(String(pin).trim(), user.security_pin_hash);
        if (!ok) {
            await logSecurityAudit(pool, { userId: user.id, email: user.email, role: normRole, action: 'PIN_LOGIN_FAILED', ip });
            return res.status(401).json({ success: false, message: 'Invalid 6-digit Security PIN.' });
        }

        await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
        const token = signAuthToken(user);
        await logSecurityAudit(pool, { userId: user.id, email: user.email, role: normRole, action: 'PIN_LOGIN_SUCCESS', ip });

        return res.json({ success: true, message: 'PIN authentication verified', token, user: serializeUser(user) });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'PIN authentication failed', error: err.message });
    }
};

// 4. Set / Update 6-Digit Staff Security PIN
exports.setSecurityPin = async (req, res) => {
    try {
        const { pin, current_password } = req.body || {};
        if (!pin || !/^\d{6}$/.test(String(pin).trim())) {
            return res.status(400).json({ success: false, message: 'Security PIN must be exactly 6 numeric digits.' });
        }
        if (!current_password) {
            return res.status(400).json({ success: false, message: 'Current password required to set Security PIN.' });
        }

        const [users] = await pool.query('SELECT password FROM users WHERE id = ? LIMIT 1', [req.user.id]);
        if (users.length === 0) return res.status(404).json({ success: false, message: 'User not found.' });

        const ok = await bcrypt.compare(current_password, users[0].password);
        if (!ok) return res.status(401).json({ success: false, message: 'Current password is incorrect.' });

        const hash = await bcrypt.hash(String(pin).trim(), BCRYPT_ROUNDS);
        await pool.query('UPDATE users SET security_pin_hash = ? WHERE id = ?', [hash, req.user.id]);

        await logSecurityAudit(pool, { userId: req.user.id, email: req.user.email, role: req.user.role, action: 'PIN_UPDATED', ip: getClientIp(req) });
        return res.json({ success: true, message: '6-digit Security PIN configured successfully.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to set PIN', error: err.message });
    }
};

// 5. Change Password (Invalidates old JWTs via token_version)
exports.changePassword = async (req, res) => {
    try {
        const { current_password, new_password } = req.body || {};
        if (!current_password || !new_password) {
            return res.status(400).json({ success: false, message: 'Current and new passwords are required.' });
        }
        const pwErr = validateStrongPassword(new_password);
        if (pwErr) return res.status(400).json({ success: false, message: pwErr });

        const [users] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [req.user.id]);
        if (users.length === 0) return res.status(404).json({ success: false, message: 'User not found.' });

        const ok = await bcrypt.compare(current_password, users[0].password);
        if (!ok) return res.status(401).json({ success: false, message: 'Current password is incorrect.' });

        const newHash = await bcrypt.hash(new_password, BCRYPT_ROUNDS);
        const nextVersion = (users[0].token_version || 1) + 1;
        await pool.query('UPDATE users SET password = ?, token_version = ? WHERE id = ?', [newHash, nextVersion, req.user.id]);

        const freshUser = { ...users[0], token_version: nextVersion };
        const token = signAuthToken(freshUser);

        await logSecurityAudit(pool, { userId: req.user.id, email: req.user.email, role: req.user.role, action: 'PASSWORD_CHANGED', ip: getClientIp(req) });
        return res.json({ success: true, message: 'Password updated and previous sessions invalidated.', token });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to update password', error: err.message });
    }
};

// 6. Forgot Password OTP Request
exports.forgotPassword = async (req, res) => {
    const ip = getClientIp(req);
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ success: false, message: 'Email is required.' });

    const cleanEmail = String(email).trim().toLowerCase();
    const rl = checkRateLimit(`forgot:${ip}:${cleanEmail}`, 5, 300_000);
    if (!rl.allowed) {
        return res.status(429).json({ success: false, message: `Too many reset requests. Retry in ${rl.retryAfterSec}s.` });
    }

    try {
        const [users] = await pool.query('SELECT id, email FROM users WHERE LOWER(email) = ? LIMIT 1', [cleanEmail]);
        if (users.length > 0) {
            const otp = String(crypto.randomInt(100000, 999999));
            const otpHash = await bcrypt.hash(otp, 10);
            const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
            await pool.query('UPDATE password_resets SET used = 1 WHERE email = ? AND used = 0', [cleanEmail]);
            await pool.query(
                'INSERT INTO password_resets (user_id, email, otp_hash, expires_at, used) VALUES (?, ?, ?, ?, 0)',
                [users[0].id, cleanEmail, otpHash, expiresAt]
            );
            await emailService.sendOtpEmail(pool, cleanEmail, otp);
            await logSecurityAudit(pool, { userId: users[0].id, email: cleanEmail, action: 'PASSWORD_RESET_REQUESTED', ip });
        }

        // Generic response to prevent account enumeration
        return res.json({
            success: true,
            message: 'If an account matches that email, a 6-digit recovery OTP has been issued (valid 10 minutes).'
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Could not process recovery request', error: err.message });
    }
};

// 7. Reset Password via OTP
exports.resetPassword = async (req, res) => {
    const ip = getClientIp(req);
    const { email, otp, new_password } = req.body || {};
    if (!email || !otp || !new_password) {
        return res.status(400).json({ success: false, message: 'Email, 6-digit OTP, and new password are required.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const pwErr = validateStrongPassword(new_password);
    if (pwErr) return res.status(400).json({ success: false, message: pwErr });

    try {
        const [resets] = await pool.query(
            `SELECT * FROM password_resets WHERE email = ? AND used = 0 AND expires_at > NOW() ORDER BY id DESC LIMIT 1`,
            [cleanEmail]
        );
        if (resets.length === 0) {
            return res.status(400).json({ success: false, message: 'Recovery code is invalid or expired.' });
        }
        const match = await bcrypt.compare(String(otp).trim(), resets[0].otp_hash);
        if (!match) {
            return res.status(400).json({ success: false, message: 'Invalid verification code.' });
        }

        const newHash = await bcrypt.hash(new_password, BCRYPT_ROUNDS);
        await pool.query('UPDATE users SET password = ?, token_version = token_version + 1 WHERE id = ?', [newHash, resets[0].user_id]);
        await pool.query('UPDATE password_resets SET used = 1 WHERE id = ?', [resets[0].id]);

        await logSecurityAudit(pool, { userId: resets[0].user_id, email: cleanEmail, action: 'PASSWORD_RESET_COMPLETED', ip });
        return res.json({ success: true, message: 'Password has been reset successfully. Please sign in.' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Failed to reset password', error: err.message });
    }
};

// 8. Get Current Verified Profile
exports.getProfile = async (req, res) => {
    try {
        const [users] = await pool.query(
            `SELECT id, name, email, role, status, phone, organization, organization_id,
                    preferred_lang, avatar_url, budget_range, passport_number, passport_expiry,
                    emergency_contact, security_pin_hash, created_at
             FROM users WHERE id = ? LIMIT 1`,
            [req.user.id]
        );
        if (users.length === 0) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        return res.json({ success: true, user: serializeUser(users[0]) });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Failed to fetch profile', error: error.message });
    }
};

// 9. Update Current Profile
exports.updateProfile = async (req, res) => {
    try {
        const { name, phone, preferred_lang, avatar_url, passport_number, passport_expiry, emergency_contact } = req.body || {};
        await pool.query(
            `UPDATE users
             SET name = COALESCE(?, name),
                 phone = COALESCE(?, phone),
                 preferred_lang = COALESCE(?, preferred_lang),
                 avatar_url = COALESCE(?, avatar_url),
                 passport_number = COALESCE(?, passport_number),
                 passport_expiry = COALESCE(?, passport_expiry),
                 emergency_contact = COALESCE(?, emergency_contact)
             WHERE id = ?`,
            [
                name ? String(name).trim() : null,
                phone || null,
                preferred_lang || null,
                avatar_url || null,
                passport_number || null,
                passport_expiry || null,
                emergency_contact || null,
                req.user.id
            ]
        );

        const [users] = await pool.query(
            `SELECT id, name, email, role, status, phone, organization, organization_id,
                    preferred_lang, avatar_url, budget_range, passport_number, passport_expiry,
                    emergency_contact, security_pin_hash, created_at
             FROM users WHERE id = ? LIMIT 1`,
            [req.user.id]
        );
        return res.json({ success: true, message: 'Profile updated successfully', user: serializeUser(users[0]) });
    } catch (error) {
        console.error('Update Profile Error:', error);
        return res.status(500).json({ success: false, message: 'Failed to update profile', error: error.message });
    }
};

// 10. Invalidate All Active JWT Sessions (Bumps token_version)
exports.logoutAll = async (req, res) => {
    try {
        await pool.query('UPDATE users SET token_version = token_version + 1 WHERE id = ?', [req.user.id]);
        await logSecurityAudit(pool, {
            userId: req.user.id,
            email: req.user.email,
            role: req.user.role,
            action: 'LOGOUT_ALL_DEVICES',
            ip: getClientIp(req)
        });
        return res.json({ success: true, message: 'All active sessions across all devices have been revoked.' });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Failed to revoke sessions', error: error.message });
    }
};
