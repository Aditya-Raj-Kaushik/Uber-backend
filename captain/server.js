require('dotenv').config();

const http = require('node:http');

const database = require('./db/db');
const rabbitMq = require('./service/rabbit');

const PORT = Number(process.env.PORT || 3002);
const HOST = process.env.HOST || '0.0.0.0';
const SHUTDOWN_TIMEOUT = 10000;

let app;
let server;
let captainController;
let isShuttingDown = false;


function validateEnvironment() {

    const requiredVariables = [
        'MONGO_URI',
        'JWT_SECRET',
        'RABBITMQ_URL'
    ];

    for (const variable of requiredVariables) {
        if (!process.env[variable]?.trim()) {
            throw new Error(`${variable} is not configured`);
        }
    }

    if (Buffer.byteLength(process.env.JWT_SECRET, 'utf8') < 32) {
        throw new Error('JWT_SECRET must contain at least 32 bytes');
    }

    if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
        throw new Error('Invalid PORT configuration');
    }
}


async function startServer() {
    try {

        validateEnvironment();

        app = require('./app');

        captainController = require(
            './controllers/captain.controller'
        );

        app.locals.rabbitReady = false;

        await database();

        if (isShuttingDown) return;

        await rabbitMq.connect();

        if (isShuttingDown) return;

        await captainController.initializeRideSubscriber();

        if (isShuttingDown) return;

        app.locals.rabbitReady = true;

        server = http.createServer(app);

        server.requestTimeout = 30000;
        server.headersTimeout = 15000;
        server.keepAliveTimeout = 5000;

        server.on('error', (error) => {
            console.error(
                '[Captain Service] Server error:',
                error.code || error.name
            );

            void shutdown('SERVER_ERROR', 1);
        });

        server.listen(PORT, HOST, () => {
            console.info(
                `[Captain Service] Running on ${HOST}:${PORT}`
            );
        });

    } catch (error) {

        console.error(
            '[Captain Service] Startup failed:',
            error.name
        );

        await shutdown('STARTUP_FAILURE', 1);
    }
}



async function shutdown(signal, exitCode = 0) {

    if (isShuttingDown) {
        return;
    }

    isShuttingDown = true;

    console.info(
        `[Captain Service] Shutdown initiated: ${signal}`
    );

    if (app) {
        app.locals.rabbitReady = false;
    }

    const forceShutdown = setTimeout(() => {

        console.error('[Captain Service] Shutdown timed out');

        process.exit(1);

    }, SHUTDOWN_TIMEOUT);

    forceShutdown.unref();

    try {

        const serverClosed = server?.listening
            ? new Promise((resolve, reject) => {
                server.close((error) => {
                    if (error) {
                        return reject(error);
                    }

                    resolve();
                });

                server.closeIdleConnections?.();
            })
            : Promise.resolve();

        captainController?.closePendingRequests();

        await serverClosed;

        await rabbitMq.disconnect();

        // Disconnect MongoDB
        await database.disconnect();

        clearTimeout(forceShutdown);

        console.info(
            '[Captain Service] Shutdown completed'
        );

        process.exit(exitCode);

    } catch (error) {

        clearTimeout(forceShutdown);

        console.error(
            '[Captain Service] Shutdown failed:',
            error.name
        );

        process.exit(1);
    }
}


process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
});

process.on('SIGINT', () => {
    void shutdown('SIGINT');
});


process.on('uncaughtException', (error) => {

    console.error(
        '[Captain Service] Uncaught exception:',
        error.name
    );

    void shutdown('UNCAUGHT_EXCEPTION', 1);
});

process.on('unhandledRejection', (reason) => {

    console.error(
        '[Captain Service] Unhandled rejection:',
        reason instanceof Error
            ? reason.name
            : 'Unknown rejection'
    );

    void shutdown('UNHANDLED_REJECTION', 1);
});



void startServer();