const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const mongoose = require('mongoose');

const captainModel = require('../models/captain.model');
const blacklistTokenModel = require('../models/blacklisttoken.model');


// ==================== CONFIGURATION ====================

const TOKEN_ISSUER = 'uber-captain-service';
const TOKEN_AUDIENCE = 'uber-captain';
const COOKIE_NAME = 'captain_token';


// ==================== HELPER FUNCTIONS ====================

const hashToken = (token) => {
    return crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');
};

const unauthorized = (res, message = 'Unauthorized') => {
    return res.status(401).json({
        success: false,
        message
    });
};


// ==================== CAPTAIN AUTHENTICATION ====================

module.exports.captainAuth = async (req, res, next) => {
    try {

        // Extract authentication token
        const token = req.cookies?.[COOKIE_NAME];

        if (typeof token !== 'string' || !token.length) {
            return unauthorized(res, 'Authentication required');
        }

        // Verify JWT signature and claims
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms: ['HS256'],
                issuer: TOKEN_ISSUER,
                audience: TOKEN_AUDIENCE
            }
        );

        // Validate token payload
        if (
            !decoded ||
            typeof decoded !== 'object' ||
            typeof decoded.id !== 'string' ||
            !mongoose.isObjectIdOrHexString(decoded.id) ||
            decoded.role !== 'captain' ||
            !Number.isFinite(decoded.exp) ||
            typeof decoded.jti !== 'string' ||
            !decoded.jti.length
        ) {
            return unauthorized(res, 'Invalid authentication token');
        }

        // Check whether the token has been revoked
        const isBlacklisted = await blacklistTokenModel.exists({
            token: hashToken(token)
        });

        if (isBlacklisted) {
            return unauthorized(res, 'Session has been revoked');
        }

        // Retrieve captain without sensitive information
        const captain = await captainModel
            .findById(decoded.id)
            .select('_id name email isAvailable')
            .lean();

        if (!captain) {
            return unauthorized(res, 'Captain account not found');
        }

        // Attach authenticated captain
        req.captain = captain;

        // Attach authentication metadata
        req.auth = {
            captainId: decoded.id,
            role: decoded.role,
            tokenId: decoded.jti,
            expiresAt: decoded.exp
        };

        return next();

    } catch (error) {

        if (error.name === 'TokenExpiredError') {
            return unauthorized(res, 'Session has expired');
        }

        if (
            error.name === 'JsonWebTokenError' ||
            error.name === 'NotBeforeError'
        ) {
            return unauthorized(res, 'Invalid authentication token');
        }

        return next(error);
    }
};