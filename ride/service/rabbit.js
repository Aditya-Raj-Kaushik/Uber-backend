const amqp = require('amqplib');

const RABBITMQ_URL = process.env.RABBITMQ_URL;

const QUEUE_OPTIONS = {
    durable: true
};

let connection = null;
let channel = null;
let connectionPromise = null;

async function connect() {

    if (connection && channel) {
        return channel;
    }

    if (connectionPromise) {
        return connectionPromise;
    }

    if (!RABBITMQ_URL) {
        throw new Error('RABBITMQ_URL is not configured');
    }

    connectionPromise = (async () => {

        const activeConnection = await amqp.connect(
            RABBITMQ_URL,
            { timeout: 10000 }
        );

        connection = activeConnection;

        activeConnection.on('error', (error) => {
            console.error(
                '[RabbitMQ] Connection error:',
                error.name
            );
        });

        activeConnection.on('close', () => {
            if (connection === activeConnection) {
                connection = null;
                channel = null;
            }

            console.warn('[RabbitMQ] Connection closed');
        });

        try {

            const activeChannel =
                await activeConnection.createConfirmChannel();

            activeChannel.on('error', (error) => {
                console.error(
                    '[RabbitMQ] Channel error:',
                    error.name
                );
            });

            activeChannel.on('close', () => {
                if (channel === activeChannel) {
                    channel = null;
                }
            });

            await activeChannel.prefetch(10);

            channel = activeChannel;

            console.info('[RabbitMQ] Connected successfully');

            return activeChannel;

        } catch (error) {

            await activeConnection.close().catch(() => {});

            if (connection === activeConnection) {
                connection = null;
                channel = null;
            }

            throw error;
        }

    })();

    try {
        return await connectionPromise;
    } finally {
        connectionPromise = null;
    }
}

async function subscribeToQueue(queueName, callback) {

    if (typeof callback !== 'function') {
        throw new TypeError('Subscriber callback must be a function');
    }

    const activeChannel = await connect();

    await activeChannel.assertQueue(
        queueName,
        QUEUE_OPTIONS
    );

    return activeChannel.consume(
        queueName,
        async (message) => {

            if (!message) {
                console.warn(
                    `[RabbitMQ] Consumer cancelled: ${queueName}`
                );
                return;
            }

            try {

                await callback(
                    message.content.toString()
                );

                activeChannel.ack(message);

            } catch (error) {

                console.error(
                    `[RabbitMQ] Consumer failed: ${queueName}`,
                    error.name
                );

                try {
                    activeChannel.nack(
                        message,
                        false,
                        false
                    );
                } catch (ackError) {
                    console.error(
                        '[RabbitMQ] Acknowledgement failed:',
                        ackError.name
                    );
                }
            }
        },
        {
            noAck: false
        }
    );
}

async function publishToQueue(queueName, data) {

    const activeChannel = await connect();

    await activeChannel.assertQueue(
        queueName,
        QUEUE_OPTIONS
    );

    const payload = Buffer.from(
        typeof data === 'string'
            ? data
            : JSON.stringify(data)
    );

    await new Promise((resolve, reject) => {

        activeChannel.sendToQueue(
            queueName,
            payload,
            {
                persistent: true,
                contentType: 'application/json',
                timestamp: Math.floor(Date.now() / 1000)
            },
            (error) => {
                if (error) {
                    return reject(error);
                }

                resolve();
            }
        );
    });
}

async function disconnect() {

    const activeChannel = channel;
    const activeConnection = connection;

    channel = null;
    connection = null;

    try {

        if (activeChannel) {
            await activeChannel.close();
        }

    } finally {

        if (activeConnection) {
            await activeConnection.close();
        }
    }

    console.info('[RabbitMQ] Disconnected successfully');
}

function isConnected() {
    return connection !== null && channel !== null;
}

module.exports = {
    connect,
    disconnect,
    isConnected,
    subscribeToQueue,
    publishToQueue
};