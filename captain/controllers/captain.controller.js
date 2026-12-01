
const captainModel = require('../models/captain.model');
const blacklistTokenModel = require('../models/blacklisttoken.model');

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');

const { subscribeToQueue } = require('../service/rabbit');


// ==================== CONFIGURATION ====================

const BCRYPT_ROUNDS = 12;

const TOKEN_EXPIRY = '1h';
const TOKEN_ISSUER = 'uber-captain-service';
const TOKEN_AUDIENCE = 'uber-captain';

const COOKIE_NAME = 'captain_token';

const LONG_POLL_TIMEOUT = 25000;
const MAX_PENDING_REQUESTS = 1000;

const pendingRequests = new Map();

const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/'
};


// ==================== HELPER FUNCTIONS ====================

const generateToken = (captainId) => {
    return jwt.sign(
        {
            id: captainId.toString(),
            role: 'captain'
        },
        process.env.JWT_SECRET,
        {
            algorithm: 'HS256',
            expiresIn: TOKEN_EXPIRY,
            issuer: TOKEN_ISSUER,
            audience: TOKEN_AUDIENCE,
            jwtid: crypto.randomUUID()
        }
    );
};


const verifyToken = (token) => {
    return jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: TOKEN_ISSUER,
        audience: TOKEN_AUDIENCE
    });
};


const hashToken = (token) => {
    return crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');
};


const sanitizeCaptain = (captain) => {
    return {
        id: captain._id.toString(),
        name: captain.name,
        email: captain.email,
        isAvailable: captain.isAvailable
    };
};


const setAuthCookie = (res, token) => {
    res.cookie(COOKIE_NAME, token, {
        ...cookieOptions,
        maxAge: 60 * 60 * 1000
    });
};


const isValidEmail = (email) => {
    return (
        typeof email === 'string' &&
        email.length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    );
};


const isValidPassword = (password) => {
    return (
        typeof password === 'string' &&
        password.length >= 8 &&
        Buffer.byteLength(password, 'utf8') <= 72
    );
};


// ==================== REGISTER ====================

module.exports.register = async (req, res, next) => {
    try {

        const { name, email, password } = req.body || {};

        if (
            typeof name !== 'string' ||
            name.trim().length < 2 ||
            name.trim().length > 100
        ) {
            return res.status(400).json({
                success: false,
                message: 'Name must contain 2 to 100 characters'
            });
        }

        const normalizedEmail =
            typeof email === 'string'
                ? email.trim().toLowerCase()
                : '';

        if (!isValidEmail(normalizedEmail)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email address'
            });
        }

        if (!isValidPassword(password)) {
            return res.status(400).json({
                success: false,
                message: 'Password must contain at least 8 characters and at most 72 bytes'
            });
        }

        const existingCaptain = await captainModel.exists({
            email: normalizedEmail
        });

        if (existingCaptain) {
            return res.status(409).json({
                success: false,
                message: 'Captain already exists'
            });
        }

        const hashedPassword = await bcrypt.hash(
            password,
            BCRYPT_ROUNDS
        );

        const captain = await captainModel.create({
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            isAvailable: false
        });

        const token = generateToken(captain._id);

        setAuthCookie(res, token);

        return res.status(201).json({
            success: true,
            message: 'Captain registered successfully',
            captain: sanitizeCaptain(captain)
        });

    } catch (error) {

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'Captain already exists'
            });
        }

        return next(error);
    }
};


// ==================== LOGIN ====================

module.exports.login = async (req, res, next) => {
    try {

        const { email, password } = req.body || {};

        const normalizedEmail =
            typeof email === 'string'
                ? email.trim().toLowerCase()
                : '';

        if (
            !isValidEmail(normalizedEmail) ||
            typeof password !== 'string' ||
            !password.length ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email or password format'
            });
        }

        const captain = await captainModel
            .findOne({ email: normalizedEmail })
            .select('+password');

        if (
            !captain ||
            !(await bcrypt.compare(password, captain.password))
        ) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const token = generateToken(captain._id);

        setAuthCookie(res, token);

        return res.status(200).json({
            success: true,
            message: 'Captain logged in successfully',
            captain: sanitizeCaptain(captain)
        });

    } catch (error) {
        return next(error);
    }
};


// ==================== LOGOUT ====================

module.exports.logout = async (req, res, next) => {
    try {

        const token = req.cookies?.[COOKIE_NAME];

        if (typeof token === 'string' && token.length) {

            let decoded;

            try {
                decoded = verifyToken(token);
            } catch (error) {

                if (![
                    'JsonWebTokenError',
                    'TokenExpiredError',
                    'NotBeforeError'
                ].includes(error.name)) {
                    throw error;
                }
            }

            if (
                decoded &&
                decoded.role === 'captain' &&
                Number.isFinite(decoded.exp)
            ) {

                const tokenHash = hashToken(token);

                try {

                    await blacklistTokenModel.updateOne(
                        { token: tokenHash },
                        {
                            $setOnInsert: {
                                token: tokenHash,
                                expiresAt: new Date(
                                    decoded.exp * 1000
                                )
                            }
                        },
                        {
                            upsert: true,
                            runValidators: true
                        }
                    );

                } catch (error) {
                    if (error.code !== 11000) {
                        throw error;
                    }
                }
            }
        }

        res.clearCookie(COOKIE_NAME, cookieOptions);

        return res.status(200).json({
            success: true,
            message: 'Captain logged out successfully'
        });

    } catch (error) {
        return next(error);
    }
};


// ==================== PROFILE ====================

module.exports.profile = async (req, res, next) => {
    try {

        if (!req.captain) {
            return res.status(401).json({
                success: false,
                message: 'Unauthorized'
            });
        }

        return res.status(200).json({
            success: true,
            captain: sanitizeCaptain(req.captain)
        });

    } catch (error) {
        return next(error);
    }
};


// ==================== AVAILABILITY ====================

module.exports.toggleAvailability = async (req, res, next) => {
    try {

        const captain = await captainModel.findOneAndUpdate(
            { _id: req.captain._id },
            [
                {
                    $set: {
                        isAvailable: {
                            $not: [
                                {
                                    $ifNull: [
                                        '$isAvailable',
                                        false
                                    ]
                                }
                            ]
                        }
                    }
                }
            ],
            {
                new: true
            }
        );

        if (!captain) {
            return res.status(404).json({
                success: false,
                message: 'Captain not found'
            });
        }

        // Close pending ride requests when going offline
        if (!captain.isAvailable) {

            const captainId = captain._id.toString();
            const pending = pendingRequests.get(captainId);

            if (pending) {
                pending.finish(204);
            }
        }

        return res.status(200).json({
            success: true,
            message: captain.isAvailable
                ? 'Captain is now available'
                : 'Captain is now unavailable',
            captain: sanitizeCaptain(captain)
        });

    } catch (error) {
        return next(error);
    }
};


// ==================== LONG POLLING ====================

module.exports.waitForNewRide = async (req, res, next) => {
    try {

        const captainId = req.captain._id.toString();

        const captain = await captainModel
            .findById(captainId)
            .select('isAvailable')
            .lean();

        if (res.destroyed || res.writableEnded) {
            return;
        }

        if (!captain) {
            return res.status(404).json({
                success: false,
                message: 'Captain not found'
            });
        }

        if (!captain.isAvailable) {
            return res.status(409).json({
                success: false,
                message: 'Captain must be available to receive rides'
            });
        }

        // Prevent multiple polling connections per captain
        const existingRequest = pendingRequests.get(captainId);

        if (existingRequest) {
            existingRequest.finish(204);
        }

        // Protect server resources
        if (pendingRequests.size >= MAX_PENDING_REQUESTS) {
            return res.status(503).json({
                success: false,
                message: 'Server is busy. Please retry later.'
            });
        }

        res.set('Cache-Control', 'no-store');

        let timeout;
        let completed = false;

        const cleanup = () => {

            if (completed) {
                return;
            }

            completed = true;

            clearTimeout(timeout);

            if (pendingRequests.get(captainId) === entry) {
                pendingRequests.delete(captainId);
            }

            res.removeListener('close', cleanup);
            res.removeListener('finish', cleanup);
        };

        const finish = (status, payload) => {

            if (completed) {
                return;
            }

            cleanup();

            if (
                res.headersSent ||
                res.writableEnded ||
                res.destroyed
            ) {
                return;
            }

            if (status === 204) {
                return res.status(204).end();
            }

            return res.status(status).json(payload);
        };

        const entry = { finish };

        pendingRequests.set(captainId, entry);

        timeout = setTimeout(() => {
            finish(204);
        }, LONG_POLL_TIMEOUT);

        res.once('close', cleanup);
        res.once('finish', cleanup);

    } catch (error) {
        return next(error);
    }
};


// ==================== RIDE EVENT HANDLER ====================

const handleNewRide = async (data) => {

    const rideData = JSON.parse(data.toString());

    if (
        !rideData ||
        typeof rideData !== 'object' ||
        typeof rideData.rideId !== 'string'
    ) {
        throw new Error('Invalid new-ride event');
    }

    const waitingCaptains = [...pendingRequests.entries()];

    if (!waitingCaptains.length) {
        return;
    }

    // Recheck availability before delivering the ride
    const availableCaptains = await captainModel.find({
        _id: {
            $in: waitingCaptains.map(([id]) => id)
        },
        isAvailable: true
    })
    .select('_id')
    .lean();

    const availableIds = new Set(
        availableCaptains.map(
            captain => captain._id.toString()
        )
    );

    for (const [captainId, entry] of waitingCaptains) {

        if (pendingRequests.get(captainId) !== entry) {
            continue;
        }

        if (!availableIds.has(captainId)) {
            entry.finish(204);
            continue;
        }

        entry.finish(200, {
            success: true,
            message: 'New ride available',
            ride: rideData
        });
    }
};


// ==================== RABBITMQ INITIALIZATION ====================

let subscriptionPromise;

module.exports.initializeRideSubscriber = () => {

    if (!subscriptionPromise) {

        subscriptionPromise = Promise.resolve()
            .then(() => subscribeToQueue(
                'new-ride',
                handleNewRide
            ))
            .catch(error => {
                subscriptionPromise = undefined;
                throw error;
            });
    }

    return subscriptionPromise;
};


// ==================== POLLING SHUTDOWN ====================

module.exports.closePendingRequests = () => {

    for (const entry of pendingRequests.values()) {
        entry.finish(503, {
            success: false,
            message: 'Service is shutting down'
        });
    }
};
