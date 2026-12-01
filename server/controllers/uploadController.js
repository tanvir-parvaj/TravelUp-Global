/**
 * TravelUp Global — Shared Media & Image Upload Handler
 * Saves validated uploaded images into client/uploads/ and returns public path /uploads/<filename>.
 */
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const UPLOAD_DIR = path.resolve(__dirname, '../../client/uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        const safeExt = ALLOWED_EXT.has(ext) ? ext : '.png';
        const suffix = crypto.randomBytes(4).toString('hex');
        cb(null, `tug-${Date.now()}-${suffix}${safeExt}`);
    }
});

const imageUpload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (ALLOWED_EXT.has(ext) || String(file.mimetype || '').startsWith('image/')) {
            return cb(null, true);
        }
        return cb(new Error('Only image files (PNG, JPG, WEBP, GIF, SVG) are allowed.'));
    }
});

function handleSingleImageUpload(req, res) {
    if (!req.file) {
        return res.status(400).json({ success: false, message: 'No image file received.' });
    }
    const relUrl = `uploads/${req.file.filename}`;
    return res.status(201).json({
        success: true,
        url: relUrl,
        filename: req.file.filename,
        size: req.file.size
    });
}

module.exports = { imageUpload, handleSingleImageUpload };
