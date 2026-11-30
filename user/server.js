
require('dotenv').config();

const http = require('node:http');
const database = require('./db/db');

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';

const SHUTDOWN_TIMEOUT = 10000;

let server;
let isShuttingDown = false;


// ==================== ENVIRONMENT VALIDATION ====================

function validateEnvironment() {

    const requiredVariables = [
        'MONGO_URI',
        'JWT_SECRET'
    ];

    for (const variable of requiredVariables) {
        if (!process.env[variable]?.trim()) {
            throw new Error(
                `Missing environment variable: ${variable}`
            );
        }
    }

    if (Buffer.byteLength(process.env.JWT_SECRET) < 32) {
        throw new Error(
            'JWT_SECRET must contain at least 32 bytes'
        );
    }

    if (
        !Number.isInteger(PORT) ||
        PORT < 1 ||
        PORT > 65535
    ) {
        throw new Error('Invalid server port');
    }
}


// ==================== SERVER STARTUP ====================

async function startServer() {
    try {

        // Validate configuration
        validateEnvironment();

        const app = require('./app');

        // Establish database connection
        await database();

        // Create HTTP server
        server = http.createServer(app);

        // HTTP timeout configuration
        server.requestTimeout = 30000;
        server.headersTimeout = 15000;
        server.keepAliveTimeout = 5000;

        // Handle server-level errors
        server.on('error', (error) => {

            console.error(
                '[User Service] Server error:',
                error.code || error.name
            );

            void shutdown('SERVER_ERROR', 1);
        });

        // Start accepting requests
        server.listen(PORT, HOST, () => {

            console.info(
                `[User Service] Running on ${HOST}:${PORT}`
            );

            console.info(
                `[User Service] Environment: ${
                    process.env.NODE_ENV || 'development'
                }`
            );
        });

    } catch (error) {

        console.error(
            '[User Service] Startup failed:',
            error.message
        );

        await shutdown('STARTUP_FAILURE', 1);
    }
}


// ==================== GRACEFUL SHUTDOWN ====================

async function shutdown(signal, exitCode = 0) {

    if (isShuttingDown) {
        return;
    }

    isShuttingDown = true;

    console.info(
        `[User Service] Shutdown initiated: ${signal}`
    );

    // Force termination if shutdown takes too long
    const forceShutdown = setTimeout(() => {

        console.error(
            '[User Service] Shutdown timeout exceeded'
        );

        process.exit(1);

    }, SHUTDOWN_TIMEOUT);

    forceShutdown.unref();

    try {

        // Stop accepting new HTTP requests
        if (server?.listening) {

            await new Promise((resolve, reject) => {

                server.close((error) => {
                    if (error) {
                        return reject(error);
                    }

                    resolve();
                });

                server.closeIdleConnections?.();
            });
        }

        console.info(
            '[User Service] HTTP server closed'
        );

        // Close database connections
        await database.disconnect();

        console.info(
            '[User Service] MongoDB disconnected'
        );

        clearTimeout(forceShutdown);

        process.exit(exitCode);

    } catch (error) {

        console.error(
            '[User Service] Shutdown failed:',
            error.name
        );

        clearTimeout(forceShutdown);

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
        '[User Service] Uncaught exception:',
        error.name
    );

    void shutdown('UNCAUGHT_EXCEPTION', 1);
});

process.on('unhandledRejection', (reason) => {

    console.error(
        '[User Service] Unhandled rejection:',
        reason instanceof Error
            ? reason.name
            : 'Unknown rejection'
    );

    void shutdown('UNHANDLED_REJECTION', 1);
});



void startServer();
