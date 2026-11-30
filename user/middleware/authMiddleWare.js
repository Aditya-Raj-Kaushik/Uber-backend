
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const mongoose = require('mongoose');

const userModel = require('../models/user.model');
const blacklistTokenModel = require('../models/blacklisttoken.model');



const TOKEN_ISSUER = 'uber-user-service';
const TOKEN_AUDIENCE = 'uber-user';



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



module.exports.authUser = async (req, res, next) => {
    try {

        const token = req.cookies?.token;

        if (typeof token !== 'string' || !token) {
            return unauthorized(res, 'Authentication required');
        }


        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms: ['HS256'],
                issuer: TOKEN_ISSUER,
                audience: TOKEN_AUDIENCE
            }
        );


        if (
            !decoded ||
            typeof decoded !== 'object' ||
            typeof decoded.id !== 'string' ||
            !mongoose.isObjectIdOrHexString(decoded.id) ||
            decoded.role !== 'user' ||
            !Number.isFinite(decoded.exp) ||
            typeof decoded.jti !== 'string' ||
            !decoded.jti
        ) {
            return unauthorized(res, 'Invalid token payload');
        }


        const tokenHash = hashToken(token);


        const isBlacklisted = await blacklistTokenModel.exists({
            token: tokenHash
        });

        if (isBlacklisted) {
            return unauthorized(res, 'Session has been revoked');
        }


        const user = await userModel
            .findById(decoded.id)
            .select('_id name email')
            .lean();

        if (!user) {
            return unauthorized(res, 'User not found');
        }


        req.user = user;

        req.auth = {
            userId: decoded.id,
            role: decoded.role,
            tokenId: decoded.jti,
            expiresAt: decoded.exp
        };


        return next();

    } catch (error) {

        if (
            error instanceof jwt.TokenExpiredError ||
            error instanceof jwt.JsonWebTokenError ||
            error instanceof jwt.NotBeforeError
        ) {
            return unauthorized(res, 'Invalid or expired token');
        }

        // Forward unexpected server/database errors
        return next(error);
    }
};
