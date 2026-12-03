require('dotenv').config();

const express = require('express');
const expressProxy = require('express-http-proxy');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const app = express();

const USER_SERVICE_URL =
    process.env.USER_SERVICE_URL || 'http://localhost:3001';

const CAPTAIN_SERVICE_URL =
    process.env.CAPTAIN_SERVICE_URL || 'http://localhost:3002';

const RIDE_SERVICE_URL =
    process.env.RIDE_SERVICE_URL || 'http://localhost:3003';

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
        service: 'api-gateway',
        status: 'UP',
        timestamp: new Date().toISOString()
    });
});

app.use(
    rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 500,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: {
            success: false,
            message: 'Too many requests. Try again later.'
        }
    })
);

const createProxy = (serviceUrl, serviceName) => {

    return expressProxy(serviceUrl, {

        timeout: 35000,

        limit: '16kb',

        parseReqBody: false,

        proxyReqPathResolver: (req) => {
            return req.url;
        },

        proxyErrorHandler: (error, res, next) => {

            if (res.headersSent) {
                return next(error);
            }

            console.error('[API Gateway]', {
                service: serviceName,
                error: error.code || error.name
            });

            const isTimeout = [
                'ETIMEDOUT',
                'ESOCKETTIMEDOUT',
                'ECONNABORTED'
            ].includes(error.code);

            return res.status(isTimeout ? 504 : 502).json({
                success: false,
                message: isTimeout
                    ? `${serviceName} request timed out`
                    : `${serviceName} temporarily unavailable`
            });
        }
    });
};

app.use(
    '/user',
    createProxy(USER_SERVICE_URL, 'User Service')
);

app.use(
    '/captain',
    createProxy(CAPTAIN_SERVICE_URL, 'Captain Service')
);

app.use(
    '/ride',
    createProxy(RIDE_SERVICE_URL, 'Ride Service')
);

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

    console.error('[API Gateway]', {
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