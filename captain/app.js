require('dotenv').config();

const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const captainRoutes = require('./routes/captain.routes');
const database = require('./db/db');

const app = express();


// ==================== SECURITY ====================

app.disable('x-powered-by');

app.use(helmet());


// ==================== LOGGING ====================

app.use(
    morgan(
        process.env.NODE_ENV === 'production'
            ? 'combined'
            : 'dev'
    )
);


// ==================== HEALTH CHECK ====================

app.get('/health', (req, res) => {
    return res.status(200).json({
        success: true,
        service: 'captain-service',
        status: 'UP',
        timestamp: new Date().toISOString()
    });
});


// ==================== READINESS CHECK ====================

app.get('/ready', (req, res) => {

    const isReady =
        database.isConnected() &&
        app.locals.rabbitReady === true;

    return res.status(isReady ? 200 : 503).json({
        success: isReady,
        service: 'captain-service',
        status: isReady ? 'READY' : 'NOT_READY'
    });
});


// ==================== GLOBAL RATE LIMITER ====================

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many requests. Please try again later.'
    }
});

app.use(apiLimiter);


// ==================== BODY PARSING ====================

app.use(express.json({
    limit: '16kb'
}));

app.use(express.urlencoded({
    extended: false,
    limit: '16kb',
    parameterLimit: 100
}));

app.use(cookieParser());


// ==================== ROUTES ====================

app.use('/', captainRoutes);


// ==================== 404 HANDLER ====================

app.use((req, res) => {
    return res.status(404).json({
        success: false,
        message: 'Route not found'
    });
});


// ==================== GLOBAL ERROR HANDLER ====================

app.use((error, req, res, next) => {

    if (res.headersSent) {
        return next(error);
    }

    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({
            success: false,
            message: 'Invalid JSON payload'
        });
    }

    if (error.type === 'entity.too.large') {
        return res.status(413).json({
            success: false,
            message: 'Request payload is too large'
        });
    }

    if (error.name === 'ValidationError') {
        return res.status(400).json({
            success: false,
            message: 'Data validation failed'
        });
    }

    if (error.code === 11000) {
        return res.status(409).json({
            success: false,
            message: 'Resource already exists'
        });
    }

    if ([
        'MongoServerSelectionError',
        'MongooseServerSelectionError',
        'MongoNetworkError'
    ].includes(error.name)) {
        return res.status(503).json({
            success: false,
            message: 'Database temporarily unavailable'
        });
    }

    console.error('[Captain Service] Request failed', {
        method: req.method,
        path: req.path,
        error: error.name
    });

    return res.status(500).json({
        success: false,
        message: 'Internal server error'
    });
});


// ==================== EXPORT ====================

module.exports = app;