const express = require('express');
const rateLimit = require('express-rate-limit');

const authMiddleware = require('../middleware/auth.middleware');
const rideController = require('../controllers/ride.controller');

const router = express.Router();

const createRateLimiter = (limit, message) => {
    return rateLimit({
        windowMs: 15 * 60 * 1000,
        limit,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: {
            success: false,
            message
        }
    });
};

const createRideLimiter = createRateLimiter(
    10,
    'Too many ride requests. Try again later.'
);

const acceptRideLimiter = createRateLimiter(
    30,
    'Too many ride acceptance attempts. Try again later.'
);

router.post(
    '/create-ride',
    createRideLimiter,
    authMiddleware.userAuth,
    rideController.createRide
);

router.put(
    '/accept-ride',
    acceptRideLimiter,
    authMiddleware.captainAuth,
    rideController.acceptRide
);

module.exports = router;