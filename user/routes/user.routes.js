
const express = require('express');
const rateLimit = require('express-rate-limit');

const userController = require('../controllers/user.controller');
const authMiddleware = require('../middleware/auth.middleware');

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
    'Too many logout requests. Try again later.'
);

const profileLimiter = createRateLimiter(
    100,
    'Too many profile requests. Try again later.'
);


router.post(
    '/register',
    registerLimiter,
    userController.register
);


router.post(
    '/login',
    loginLimiter,
    userController.login
);


router.post(
    '/logout',
    logoutLimiter,
    userController.logout
);


router.get(
    '/profile',
    profileLimiter,
    authMiddleware.authUser,
    userController.profile
);


module.exports = router;
