
const mongoose = require('mongoose');


const connectionOptions = {
    dbName: process.env.MONGO_DB_NAME || 'uber_user',

    maxPoolSize: 10,
    minPoolSize: 0,

    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    connectTimeoutMS: 10000,
    maxIdleTimeMS: 60000,

    autoIndex: process.env.NODE_ENV !== 'production'
};



mongoose.connection.on('connected', () => {
    console.info('[User Service] MongoDB connected');
});

mongoose.connection.on('disconnected', () => {
    console.warn('[User Service] MongoDB disconnected');
});

mongoose.connection.on('reconnected', () => {
    console.info('[User Service] MongoDB reconnected');
});

mongoose.connection.on('error', (error) => {
    console.error(
        '[User Service] MongoDB connection error:',
        error.name
    );
});



async function connect() {

    const mongoUri = process.env.MONGO_URI;

    if (!mongoUri) {
        throw new Error('MONGO_URI is not configured');
    }

    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }

    await mongoose.connect(mongoUri, connectionOptions);

    return mongoose.connection;
}



async function disconnect() {
    await mongoose.disconnect();
}



function isConnected() {
    return mongoose.connection.readyState === 1;
}



module.exports = connect;
module.exports.disconnect = disconnect;
module.exports.isConnected = isConnected;
