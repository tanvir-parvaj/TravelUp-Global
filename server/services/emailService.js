/**
 * TravelUp Global — Email & Notification Service (Nodemailer SMTP + Sandbox Audit Log)
 * Uses real SMTP when SMTP_HOST/SMTP_USER/SMTP_PASS are set; persists every dispatch in `email_logs`.
 */
const nodemailer = require('nodemailer');

let cachedTransporter = null;

function getTransporter() {
    if (cachedTransporter) return cachedTransporter;
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
    if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
        cachedTransporter = nodemailer.createTransport({
            host: SMTP_HOST,
            port: Number(SMTP_PORT) || 587,
            secure: Number(SMTP_PORT) === 465,
            auth: { user: SMTP_USER, pass: SMTP_PASS }
        });
        return cachedTransporter;
    }
    return null;
}

async function dispatchEmail(pool, { to, subject, templateKey, html, previewText }) {
    const cleanTo = String(to || '').trim().toLowerCase();
    if (!cleanTo) return { sent: false, mode: 'skipped' };

    const transporter = getTransporter();
    const fromAddr = process.env.SMTP_FROM || 'TravelUp Global <no-reply@travelupglobal.com>';
    let mode = 'sandbox_log';
    let status = 'sent';
    let errorMsg = null;

    if (transporter) {
        try {
            await transporter.sendMail({
                from: fromAddr,
                to: cleanTo,
                subject,
                text: previewText || subject,
                html: html || `<p>${previewText || subject}</p>`
            });
            mode = 'smtp';
        } catch (err) {
            mode = 'smtp';
            status = 'failed';
            errorMsg = err.message;
        }
    }

    try {
        await pool.query(
            `INSERT INTO email_logs (recipient, subject, template_key, body_preview, delivery_mode, status, error_msg)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [cleanTo, subject, templateKey || 'generic', previewText || '', mode, status, errorMsg]
        );
    } catch (logErr) {
        console.error('Email audit insert warning:', logErr.message);
    }

    return { sent: status === 'sent', mode, errorMsg };
}

exports.sendOtpEmail = async (pool, email, otp) => {
    const preview = `Your TravelUp Global password recovery OTP is ${otp} (valid for 10 minutes).`;
    const html = `
        <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
            <h2 style="margin:0 0 12px;color:#40189D;">TravelUp Global Security</h2>
            <p style="color:#334155;font-size:14px;">Use this 6-digit verification code to reset your password. Valid for 10 minutes:</p>
            <div style="font-size:28px;font-weight:800;letter-spacing:6px;color:#40189D;background:#f5f3ff;padding:14px 20px;border-radius:8px;text-align:center;margin:16px 0;">${otp}</div>
            <p style="color:#64748b;font-size:12px;">If you did not request this reset, ignore this message.</p>
        </div>
    `;
    return dispatchEmail(pool, {
        to: email,
        subject: 'TravelUp Global — Password Recovery OTP',
        templateKey: 'password_reset_otp',
        html,
        previewText: preview
    });
};

exports.sendBookingConfirmationEmail = async (pool, { email, name, ref, routeOrTitle, amountBdt, method }) => {
    const preview = `Confirmed ${ref} for ${name || 'Traveler'}: ${routeOrTitle} — Paid BDT ${Number(amountBdt || 0).toLocaleString()} via ${method || 'SSLCommerz'}.`;
    const html = `
        <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
            <h2 style="margin:0 0 8px;color:#40189D;">Booking Confirmed — ${ref}</h2>
            <p style="color:#334155;font-size:14px;">Hello <strong>${name || 'Traveler'}</strong>, your reservation on TravelUp Global is confirmed.</p>
            <table style="width:100%;border-collapse:collapse;margin:14px 0;font-size:13px;">
                <tr><td style="padding:8px;border-bottom:1px solid #f1f5f9;color:#64748b;">Service</td><td style="padding:8px;border-bottom:1px solid #f1f5f9;font-weight:700;">${routeOrTitle}</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #f1f5f9;color:#64748b;">Amount Paid</td><td style="padding:8px;border-bottom:1px solid #f1f5f9;font-weight:700;">BDT ${Number(amountBdt || 0).toLocaleString()}</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #f1f5f9;color:#64748b;">Method</td><td style="padding:8px;border-bottom:1px solid #f1f5f9;">${method || 'SSLCommerz'}</td></tr>
            </table>
            <p style="color:#64748b;font-size:12px;">Open your Traveler Portal anytime to download or print your electronic voucher.</p>
        </div>
    `;
    return dispatchEmail(pool, {
        to: email,
        subject: `Booking Voucher Confirmed (${ref}) — TravelUp Global`,
        templateKey: 'booking_confirmation',
        html,
        previewText: preview
    });
};

exports.dispatchEmail = dispatchEmail;
