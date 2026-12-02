const mongoose = require('mongoose');

const rideSchema = new mongoose.Schema(
    {
        captain: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        user: {
            type: mongoose.Schema.Types.ObjectId,
            required: [true, 'User ID is required'],
            immutable: true
        },

        pickup: {
            type: String,
            required: [true, 'Pickup location is required'],
            trim: true,
            minlength: 3,
            maxlength: 500
        },

        destination: {
            type: String,
            required: [true, 'Destination is required'],
            trim: true,
            minlength: 3,
            maxlength: 500
        },

        status: {
            type: String,
            enum: [
                'pending',
                'accepted',
                'started',
                'completed',
                'cancelled'
            ],
            default: 'pending',
            required: true
        },

        acceptedAt: {
            type: Date,
            default: null
        },

        startedAt: {
            type: Date,
            default: null
        },

        completedAt: {
            type: Date,
            default: null
        },

        cancelledAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,

        collection: 'rides',

        toJSON: {
            transform: function (doc, ret) {
                ret.id = ret._id.toString();

                delete ret._id;
                delete ret.__v;

                return ret;
            }
        }
    }
);


rideSchema.index({
    user: 1,
    createdAt: -1
});

rideSchema.index({
    captain: 1,
    createdAt: -1
});

rideSchema.index({
    status: 1,
    createdAt: -1
});

rideSchema.index(
    { captain: 1 },
    {
        unique: true,
        partialFilterExpression: {
            captain: { $type: 'objectId' },
            status: {
                $in: ['accepted', 'started']
            }
        }
    }
);


module.exports = mongoose.model('Ride', rideSchema);