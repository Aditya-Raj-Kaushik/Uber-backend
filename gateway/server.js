require('dotenv').config();

const http = require('http');
const app = require('./app');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const SHUTDOWN_TIMEOUT = 40000;

let server = null;
let isShuttingDown = false;

function validateEnvironment() {

    const requiredVariables = [
        'USER_SERVICE_URL',
        'CAPTAIN_SERVICE_URL',
        'RIDE_SERVICE_URL'
    ];

    for (const variable of requiredVariables) {

        if (!process.env[variable]?.trim()) {
            throw new Error(`${variable} is not configured`);
        }

        const url = new URL(process.env[variable]);

        if (!['http:', 'https:'].includes(url.protocol)) {
            throw new Error(`Invalid protocol for ${variable}`);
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

        server = http.createServer(app);

        server.requestTimeout = 30000;
        server.headersTimeout = 15000;
        server.keepAliveTimeout = 5000;

        server.on('error', (error) => {

            console.error(
                '[API Gateway] Server error:',
                error.name
            );

            void shutdown('SERVER_ERROR', 1);
        });

        server.listen(PORT, HOST, () => {
            console.info(
                `[API Gateway] Running on ${HOST}:${PORT}`
            );
        });

    } catch (error) {

        console.error(
            '[API Gateway] Startup failed:',
            error.name
        );

        await shutdown('STARTUP_FAILURE', 1);
    }
}

async function shutdown(signal, exitCode = 0) {

    if (isShuttingDown) return;

    isShuttingDown = true;

    console.info(
        `[API Gateway] Shutdown initiated: ${signal}`
    );

    const forceShutdown = setTimeout(() => {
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

        console.info('[API Gateway] Shutdown completed');

    } catch (error) {

        console.error(
            '[API Gateway] Shutdown failed:',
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
        '[API Gateway] Uncaught exception:',
        error.name
    );

    void shutdown('UNCAUGHT_EXCEPTION', 1);
});

process.on('unhandledRejection', () => {
    void shutdown('UNHANDLED_REJECTION', 1);
});

startServer();