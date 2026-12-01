const mongoose = require('mongoose');

const connectionOptions = {
    dbName: process.env.MONGO_DB_NAME || 'uber_captain',
    maxPoolSize: 10,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    connectTimeoutMS: 10000,
    maxIdleTimeMS: 60000,
    autoIndex: process.env.NODE_ENV !== 'production'
};


// ==================== CONNECTION EVENTS ====================

mongoose.connection.on('connected', () => {
    console.info('[Captain Service] MongoDB connected');
});

mongoose.connection.on('disconnected', () => {
    console.warn('[Captain Service] MongoDB disconnected');
});

mongoose.connection.on('reconnected', () => {
    console.info('[Captain Service] MongoDB reconnected');
});

mongoose.connection.on('error', (error) => {
    console.error(
        '[Captain Service] MongoDB error:',
        error.name
    );
});


// ==================== CONNECT ====================

async function connect() {

    if (!process.env.MONGO_URI) {
        throw new Error('MONGO_URI is not configured');
    }

    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }

    await mongoose.connect(
        process.env.MONGO_URI,
        connectionOptions
    );

    return mongoose.connection;
}


// ==================== DISCONNECT ====================

async function disconnect() {
    await mongoose.disconnect();
}


// ==================== CONNECTION STATUS ====================

function isConnected() {
    return mongoose.connection.readyState === 1;
}


// ==================== EXPORTS ====================

module.exports = connect;
module.exports.disconnect = disconnect;
module.exports.isConnected = isConnected;