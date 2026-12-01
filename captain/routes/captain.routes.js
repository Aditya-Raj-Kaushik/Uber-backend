const express = require('express');
const rateLimit = require('express-rate-limit');

const captainController = require('../controllers/captain.controller');
const authMiddleware = require('../middleware/auth.middleware');

const router = express.Router();


// ==================== RATE LIMITERS ====================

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

const registerLimiter = createRateLimiter(
    5,
    'Too many registration attempts. Try again later.'
);

const loginLimiter = createRateLimiter(
    10,
    'Too many login attempts. Try again later.'
);

const logoutLimiter = createRateLimiter(
    20,
    'Too many logout attempts. Try again later.'
);

const profileLimiter = createRateLimiter(
    100,
    'Too many profile requests. Try again later.'
);

const availabilityLimiter = createRateLimiter(
    30,
    'Too many availability updates. Try again later.'
);

const ridePollingLimiter = createRateLimiter(
    180,
    'Too many ride polling requests. Try again later.'
);


// ==================== AUTHENTICATION ROUTES ====================

router.post(
    '/register',
    registerLimiter,
    captainController.register
);

router.post(
    '/login',
    loginLimiter,
    captainController.login
);

router.post(
    '/logout',
    logoutLimiter,
    captainController.logout
);


// ==================== PROFILE ROUTES ====================

router.get(
    '/profile',
    profileLimiter,
    authMiddleware.captainAuth,
    captainController.profile
);


// ==================== AVAILABILITY ROUTES ====================

router.patch(
    '/toggle-availability',
    availabilityLimiter,
    authMiddleware.captainAuth,
    captainController.toggleAvailability
);


// ==================== RIDE ROUTES ====================

router.get(
    '/new-ride',
    ridePollingLimiter,
    authMiddleware.captainAuth,
    captainController.waitForNewRide
);


// ==================== EXPORT ====================

module.exports = router;