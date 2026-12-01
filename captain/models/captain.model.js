const mongoose = require('mongoose');

const captainSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Name is required'],
            trim: true,
            minlength: [2, 'Name must contain at least 2 characters'],
            maxlength: [100, 'Name cannot exceed 100 characters']
        },

        email: {
            type: String,
            required: [true, 'Email is required'],
            unique: true,
            trim: true,
            lowercase: true,
            maxlength: [254, 'Email is too long'],
            match: [
                /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                'Invalid email address'
            ]
        },

        password: {
            type: String,
            required: [true, 'Password is required'],
            select: false,
            validate: {
                validator: function (value) {
                    return /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(value);
                },
                message: 'Password must be a valid bcrypt hash'
            }
        },

        isAvailable: {
            type: Boolean,
            default: false,
            required: true
        }
    },
    {
        timestamps: true,

        collection: 'captains',

        toJSON: {
            transform: function (doc, ret) {
                ret.id = ret._id.toString();

                delete ret._id;
                delete ret.password;
                delete ret.__v;

                return ret;
            }
        }
    }
);


// ==================== EXPORT ====================

module.exports = mongoose.model('Captain', captainSchema);