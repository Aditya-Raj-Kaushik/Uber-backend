require('dotenv').config();

const http = require('http');
const app = require('./app');
const database = require('./db/db');
const rabbitMq = require('./service/rabbit');

const PORT = Number(process.env.PORT || 3003);
const HOST = process.env.HOST || '0.0.0.0';
const SHUTDOWN_TIMEOUT = 10000;

let server = null;
let isShuttingDown = false;

function validateEnvironment() {

    const requiredVariables = [
        'MONGO_URI',
        'RABBITMQ_URL',
        'USER_SERVICE_URL',
        'CAPTAIN_SERVICE_URL'
    ];

    for (const variable of requiredVariables) {
        if (!process.env[variable]?.trim()) {
            throw new Error(`${variable} is not configured`);
        }
    }

    if (
        !Number.isInteger(PORT) ||
        PORT < 1 ||
        PORT > 65535
    ) {
        throw new Error('Invalid PORT configuration');
    }
}

async function startServer() {
    try {

        validateEnvironment();

        await database();

        if (isShuttingDown) return;

        await rabbitMq.connect();

        if (isShuttingDown) return;

        server = http.createServer(app);

        server.requestTimeout = 30000;
        server.headersTimeout = 15000;
        server.keepAliveTimeout = 5000;

        server.on('error', (error) => {
            console.error(
                '[Ride Service] Server error:',
                error.message
            );

            void shutdown('SERVER_ERROR', 1);
        });

        server.listen(PORT, HOST, () => {
            console.info(
                `[Ride Service] Running on ${HOST}:${PORT}`
            );
        });

    } catch (error) {

        console.error(
            '[Ride Service] Startup failed:',
            error.name
        );

        await shutdown('STARTUP_FAILURE', 1);
    }
}

async function shutdown(signal, exitCode = 0) {

    if (isShuttingDown) return;

    isShuttingDown = true;

    console.info(
        `[Ride Service] Shutdown initiated: ${signal}`
    );

    const forceShutdown = setTimeout(() => {
        console.error('[Ride Service] Shutdown timed out');
        process.exit(1);
    }, SHUTDOWN_TIMEOUT);

    forceShutdown.unref();

    try {

        if (server?.listening) {
            await new Promise((resolve, reject) => {

                server.close((error) => {
                    if (error) {
                        return reject(error);
                    }

                    resolve();
                });

                server.closeIdleConnections();
            });
        }

        const results = await Promise.allSettled([
            rabbitMq.disconnect(),
            database.disconnect()
        ]);

        if (results.some(result => result.status === 'rejected')) {
            exitCode = 1;
        }

        console.info('[Ride Service] Shutdown completed');

    } catch (error) {

        console.error(
            '[Ride Service] Shutdown failed:',
            error.name
        );

        exitCode = 1;

    } finally {

        clearTimeout(forceShutdown);
        process.exit(exitCode);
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
        '[Ride Service] Uncaught exception:',
        error.name
    );

    void shutdown('UNCAUGHT_EXCEPTION', 1);
});

process.on('unhandledRejection', () => {
    console.error('[Ride Service] Unhandled rejection');

    void shutdown('UNHANDLED_REJECTION', 1);
});

startServer();