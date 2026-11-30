
const userModel = require('../models/user.model');
const blacklistTokenModel = require('../models/blacklisttoken.model');

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');



const SALT_ROUNDS = 12;
const TOKEN_EXPIRY = '1h';
const TOKEN_ISSUER = 'uber-user-service';
const TOKEN_AUDIENCE = 'uber-user';

const COOKIE_NAME = 'token';

const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/'
};


const normalizeEmail = (email) => {
    return email.trim().toLowerCase();
};


const sanitizeUser = (user) => {
    return {
        id: user._id,
        name: user.name,
        email: user.email
    };
};


const generateToken = (userId) => {
    return jwt.sign(
        {
            id: userId.toString(),
            role: 'user'
        },
        process.env.JWT_SECRET,
        {
            algorithm: 'HS256',
            expiresIn: TOKEN_EXPIRY,
            issuer: TOKEN_ISSUER,
            audience: TOKEN_AUDIENCE,
            jwtid: crypto.randomUUID()
        }
    );
};


const hashToken = (token) => {
    return crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');
};


const setAuthCookie = (res, token) => {
    res.cookie(COOKIE_NAME, token, {
        ...cookieOptions,
        maxAge: 60 * 60 * 1000
    });
};


const validateUser = (name, email, password) => {

    if (
        typeof name !== 'string' ||
        typeof email !== 'string' ||
        typeof password !== 'string'
    ) {
        return 'Name, email and password must be strings';
    }

    if (!name.trim() || !email.trim() || !password) {
        return 'Name, email and password are required';
    }

    if (name.trim().length < 2 || name.trim().length > 100) {
        return 'Name must contain 2 to 100 characters';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (
        email.trim().length > 254 ||
        !emailRegex.test(email.trim())
    ) {
        return 'Invalid email address';
    }

    if (password.length < 8) {
        return 'Password must be at least 8 characters';
    }

    if (Buffer.byteLength(password, 'utf8') > 72) {
        return 'Password exceeds the maximum supported length';
    }

    return null;
};



module.exports.register = async (req, res, next) => {
    try {
        const { name, email, password } = req.body || {};

        const validationError = validateUser(
            name,
            email,
            password
        );

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError
            });
        }

        const normalizedEmail = normalizeEmail(email);

        const existingUser = await userModel.exists({
            email: normalizedEmail
        });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: 'User already exists'
            });
        }

        const hashedPassword = await bcrypt.hash(
            password,
            SALT_ROUNDS
        );

        const newUser = await userModel.create({
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword
        });

        const token = generateToken(newUser._id);

        setAuthCookie(res, token);

        return res.status(201).json({
            success: true,
            message: 'User registered successfully',
            user: sanitizeUser(newUser)
        });

    } catch (error) {

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'User already exists'
            });
        }

        next(error);
    }
};



module.exports.login = async (req, res, next) => {
    try {
        const { email, password } = req.body || {};

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password ||
            email.trim().length > 254 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid login input'
            });
        }

        const user = await userModel
            .findOne({
                email: normalizeEmail(email)
            })
            .select('+password');

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const isMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const token = generateToken(user._id);

        setAuthCookie(res, token);

        return res.status(200).json({
            success: true,
            message: 'Login successful',
            user: sanitizeUser(user)
        });

    } catch (error) {
        next(error);
    }
};



module.exports.logout = async (req, res, next) => {
    try {
        const token = req.cookies?.[COOKIE_NAME];

        if (token) {

            let decoded;

            try {
                decoded = jwt.verify(
                    token,
                    process.env.JWT_SECRET,
                    {
                        algorithms: ['HS256'],
                        issuer: TOKEN_ISSUER,
                        audience: TOKEN_AUDIENCE
                    }
                );

            } catch (error) {

                if (
                    error.name !== 'TokenExpiredError' &&
                    error.name !== 'JsonWebTokenError' &&
                    error.name !== 'NotBeforeError'
                ) {
                    throw error;
                }
            }

            if (decoded?.exp) {

                const tokenHash = hashToken(token);

                await blacklistTokenModel.updateOne(
                    { token: tokenHash },
                    {
                        $setOnInsert: {
                            token: tokenHash,
                            expiresAt: new Date(decoded.exp * 1000)
                        }
                    },
                    { upsert: true }
                ).catch((error) => {
                    if (error.code !== 11000) {
                        throw error;
                    }
                });
            }
        }

        res.clearCookie(COOKIE_NAME, cookieOptions);

        return res.status(200).json({
            success: true,
            message: 'User logged out successfully'
        });

    } catch (error) {
        next(error);
    }
};



module.exports.profile = (req, res) => {

    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: 'Authentication required'
        });
    }

    return res.status(200).json({
        success: true,
        user: sanitizeUser(req.user)
    });
};
