const mongoose = require('mongoose');

const blacklistTokenSchema = new mongoose.Schema(
    {
        token: {
            type: String,
            required: true,
            unique: true,
            immutable: true,
            match: /^[a-f0-9]{64}$/
        },

        expiresAt: {
            type: Date,
            required: true,
            immutable: true
        },

        createdAt: {
            type: Date,
            default: Date.now,
            immutable: true
        }
    },
    {
        versionKey: false,
        collection: 'blacklisted_tokens'
    }
);


// ==================== TTL INDEX ====================

blacklistTokenSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
);


// ==================== EXPORT ====================

module.exports = mongoose.model(
    'BlacklistToken',
    blacklistTokenSchema
);