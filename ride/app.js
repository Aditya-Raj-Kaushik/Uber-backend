require('dotenv').config();

const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const rideRoutes = require('./routes/ride.routes');
const database = require('./db/db');
const rabbitMq = require('./service/rabbit');

const app = express();

app.disable('x-powered-by');

app.use(helmet());

app.use(
    morgan(
        process.env.NODE_ENV === 'production'
            ? 'combined'
            : 'dev'
    )
);

app.get('/health', (req, res) => {
    return res.status(200).json({
        success: true,
        service: 'ride-service',
        status: 'UP',
        timestamp: new Date().toISOString()
    });
});

app.get('/ready', (req, res) => {
    const databaseReady = database.isConnected();
    const rabbitReady = rabbitMq.isConnected();

    const ready = databaseReady && rabbitReady;

    return res.status(ready ? 200 : 503).json({
        success: ready,
        service: 'ride-service',
        status: ready ? 'READY' : 'NOT_READY',
        dependencies: {
            mongodb: databaseReady ? 'UP' : 'DOWN',
            rabbitmq: rabbitReady ? 'UP' : 'DOWN'
        }
    });
});

app.use(
    rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 200,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: {
            success: false,
            message: 'Too many requests. Try again later.'
        }
    })
);

app.use(express.json({
    limit: '16kb'
}));

app.use(express.urlencoded({
    extended: false,
    limit: '16kb',
    parameterLimit: 100
}));

app.use(cookieParser());

app.use('/', rideRoutes);

app.use((req, res) => {
    return res.status(404).json({
        success: false,
        message: 'Route not found'
    });
});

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
            message: 'Request payload too large'
        });
    }

    if (error.name === 'ValidationError') {
        return res.status(400).json({
            success: false,
            message: 'Validation failed'
        });
    }

    if (error.name === 'CastError') {
        return res.status(400).json({
            success: false,
            message: 'Invalid resource identifier'
        });
    }

    if (error.code === 11000) {
        return res.status(409).json({
            success: false,
            message: 'Resource conflict'
        });
    }

    if (
        error.name === 'MongoServerSelectionError' ||
        error.name === 'MongooseServerSelectionError' ||
        error.name === 'MongoNetworkError'
    ) {
        return res.status(503).json({
            success: false,
            message: 'Database temporarily unavailable'
        });
    }

    console.error('[Ride Service]', {
        error: error.name,
        method: req.method,
        path: req.path
    });

    return res.status(500).json({
        success: false,
        message: 'Internal server error'
    });
});

module.exports = app;