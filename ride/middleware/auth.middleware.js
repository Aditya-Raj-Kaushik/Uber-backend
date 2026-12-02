const axios = require('axios');
const mongoose = require('mongoose');


const USER_SERVICE_URL =
    process.env.USER_SERVICE_URL || 'http://localhost:3001';

const CAPTAIN_SERVICE_URL =
    process.env.CAPTAIN_SERVICE_URL || 'http://localhost:3002';

const REQUEST_TIMEOUT = 5000;


const httpClient = axios.create({
    timeout: REQUEST_TIMEOUT,
    maxRedirects: 0,
    headers: {
        Accept: 'application/json'
    }
});


const unauthorized = (res, message = 'Unauthorized') => {
    return res.status(401).json({
        success: false,
        message
    });
};

const serviceUnavailable = (res, service) => {
    return res.status(503).json({
        success: false,
        message: `${service} temporarily unavailable`
    });
};



const authenticate = ({
    serviceUrl,
    serviceName,
    cookieName,
    role
}) => {

    return async (req, res, next) => {
        try {

            // Extract authentication cookie
            const token = req.cookies?.[cookieName];

            if (
                typeof token !== 'string' ||
                !token.length
            ) {
                return unauthorized(
                    res,
                    'Authentication required'
                );
            }

            const response = await httpClient.get(
                `${serviceUrl}/profile`,
                {
                    headers: {
                        Cookie: `${cookieName}=${encodeURIComponent(token)}`
                    }
                }
            );

            const account = response.data?.[role];

            if (
                response.data?.success !== true ||
                !account ||
                typeof account.id !== 'string' ||
                !mongoose.isObjectIdOrHexString(account.id)
            ) {
                return res.status(502).json({
                    success: false,
                    message: 'Invalid authentication service response'
                });
            }

            if (
                role === 'captain' &&
                typeof account.isAvailable !== 'boolean'
            ) {
                return res.status(502).json({
                    success: false,
                    message: 'Invalid captain availability data'
                });
            }

            req[role] = {
                _id: account.id,
                name: account.name,
                email: account.email,
                ...(role === 'captain' && {
                    isAvailable: account.isAvailable
                })
            };
a
            req.auth = {
                id: account.id,
                role
            };

            return next();

        } catch (error) {

            if (axios.isAxiosError(error)) {

                const status = error.response?.status;

                if (status === 401) {
                    return unauthorized(
                        res,
                        'Invalid or expired session'
                    );
                }

                if (status === 403) {
                    return res.status(403).json({
                        success: false,
                        message: 'Access forbidden'
                    });
                }

                if (status === 429) {
                    return res.status(429).json({
                        success: false,
                        message: 'Too many authentication requests'
                    });
                }

                if (!error.response || status >= 500) {
                    return serviceUnavailable(
                        res,
                        serviceName
                    );
                }

                return res.status(502).json({
                    success: false,
                    message: 'Authentication service request failed'
                });
            }

            return next(error);
        }
    };
};


module.exports.userAuth = authenticate({
    serviceUrl: USER_SERVICE_URL,
    serviceName: 'User Service',
    cookieName: 'token',
    role: 'user'
});

module.exports.captainAuth = authenticate({
    serviceUrl: CAPTAIN_SERVICE_URL,
    serviceName: 'Captain Service',
    cookieName: 'captain_token',
    role: 'captain'
});