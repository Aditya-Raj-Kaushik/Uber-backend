const mongoose = require('mongoose');
const crypto = require('node:crypto');

const rideModel = require('../models/ride.model');
const { publishToQueue } = require('../service/rabbit');


const isValidLocation = (location) => {
    return (
        typeof location === 'string' &&
        location.trim().length >= 3 &&
        location.trim().length <= 500
    );
};

const sanitizeRide = (ride) => {
    return {
        id: ride._id.toString(),
        user: ride.user,
        captain: ride.captain || null,
        pickup: ride.pickup,
        destination: ride.destination,
        status: ride.status,
        createdAt: ride.createdAt,
        updatedAt: ride.updatedAt
    };
};


module.exports.createRide = async (req, res, next) => {
    try {

        if (!req.user?._id) {
            return res.status(401).json({
                success: false,
                message: 'User authentication required'
            });
        }

        const { pickup, destination } = req.body || {};

        if (
            !isValidLocation(pickup) ||
            !isValidLocation(destination)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid pickup or destination'
            });
        }

        const normalizedPickup = pickup.trim();
        const normalizedDestination = destination.trim();

        if (
            normalizedPickup.toLowerCase() ===
            normalizedDestination.toLowerCase()
        ) {
            return res.status(400).json({
                success: false,
                message: 'Pickup and destination cannot be the same'
            });
        }

        const ride = await rideModel.create({
            user: req.user._id,
            pickup: normalizedPickup,
            destination: normalizedDestination,
            status: 'pending'
        });

        const event = {
            eventId: crypto.randomUUID(),
            eventType: 'ride.created',
            version: 1,
            rideId: ride._id.toString(),
            pickup: ride.pickup,
            destination: ride.destination,
            status: ride.status,
            timestamp: new Date().toISOString()
        };

        await publishToQueue(
            'new-ride',
            JSON.stringify(event)
        );

        return res.status(201).json({
            success: true,
            message: 'Ride created successfully',
            ride: sanitizeRide(ride)
        });

    } catch (error) {
        return next(error);
    }
};



module.exports.acceptRide = async (req, res, next) => {
    try {

        if (!req.captain?._id) {
            return res.status(401).json({
                success: false,
                message: 'Captain authentication required'
            });
        }

        const { rideId } = req.query;

        if (
            typeof rideId !== 'string' ||
            !mongoose.isObjectIdOrHexString(rideId)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid ride ID'
            });
        }

        if (req.captain.isAvailable !== true) {
            return res.status(409).json({
                success: false,
                message: 'Captain must be available to accept rides'
            });
        }

        const ride = await rideModel.findOneAndUpdate(
            {
                _id: rideId,
                status: 'pending',
                captain: null
            },
            {
                $set: {
                    captain: req.captain._id,
                    status: 'accepted',
                    acceptedAt: new Date()
                }
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!ride) {

            const existingRide = await rideModel.exists({
                _id: rideId
            });

            if (!existingRide) {
                return res.status(404).json({
                    success: false,
                    message: 'Ride not found'
                });
            }

            return res.status(409).json({
                success: false,
                message: 'Ride is no longer available'
            });
        }

        const event = {
            eventId: crypto.randomUUID(),
            eventType: 'ride.accepted',
            version: 1,
            rideId: ride._id.toString(),
            userId: ride.user.toString(),
            captainId: ride.captain.toString(),
            status: ride.status,
            timestamp: new Date().toISOString()
        };

        await publishToQueue(
            'ride-accepted',
            JSON.stringify(event)
        );

        return res.status(200).json({
            success: true,
            message: 'Ride accepted successfully',
            ride: sanitizeRide(ride)
        });

    } catch (error) {
        return next(error);
    }
};