
const userModel = require('../models/user.model');
const blacklisttokenModel = require('../../captain/models/blacklisttoken.model');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 60 * 60 * 1000
};

// Basic input validation
const validateUser = (name, email, password) => {
    if (!name || !email || !password) {
        return 'Name, email and password are required';
    }

    if (typeof name !== 'string' ||
        typeof email !== 'string' ||
        typeof password !== 'string') {
        return 'Invalid input types';
    }

    if (!name.trim()) {
        return 'Name cannot be empty';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email.trim())) {
        return 'Invalid email address';
    }

    if (password.length < 8) {
        return 'Password must be at least 8 characters';
    }

    return null;
};


// REGISTER
module.exports.register = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        const validationError = validateUser(name, email, password);

        if (validationError) {
            return res.status(400).json({
                message: validationError
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const user = await userModel.findOne({
            email: normalizedEmail
        });

        if (user) {
            return res.status(409).json({
                message: 'User already exists'
            });
        }

        const hash = await bcrypt.hash(password, 10);

        const newUser = new userModel({
            name: name.trim(),
            email: normalizedEmail,
            password: hash
        });

        await newUser.save();

        const token = jwt.sign(
            { id: newUser._id },
            process.env.JWT_SECRET,
            { expiresIn: '1h' }
        );

        res.cookie('token', token, cookieOptions);

        return res.status(201).json({
            message: 'User registered successfully',
            user: {
                id: newUser._id,
                name: newUser.name,
                email: newUser.email
            }
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: 'User already exists'
            });
        }

        console.error(error);

        return res.status(500).json({
            message: 'Internal server error'
        });
    }
};


// LOGIN
module.exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: 'Email and password are required'
            });
        }

        const user = await userModel
            .findOne({ email: email.trim().toLowerCase() })
            .select('+password');

        if (!user) {
            return res.status(400).json({
                message: 'Invalid email or password'
            });
        }

        const isMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!isMatch) {
            return res.status(400).json({
                message: 'Invalid email or password'
            });
        }

        const token = jwt.sign(
            { id: user._id },
            process.env.JWT_SECRET,
            { expiresIn: '1h' }
        );

        res.cookie('token', token, cookieOptions);

        return res.status(200).json({
            message: 'Login successful',
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            }
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Internal server error'
        });
    }
};


// LOGOUT
module.exports.logout = async (req, res) => {
    try {
        const token = req.cookies.token;

        if (token) {
            const decoded = jwt.decode(token);

            if (decoded && decoded.exp) {
                const expiresAt = new Date(decoded.exp * 1000);

                try {
                    await blacklisttokenModel.create({
                        token,
                        expiresAt
                    });
                } catch (error) {
                    // Ignore duplicate blacklist entries
                    if (error.code !== 11000) {
                        throw error;
                    }
                }
            }
        }

        res.clearCookie('token', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict'
        });

        return res.status(200).json({
            message: 'User logged out successfully'
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Internal server error'
        });
    }
};


// PROFILE
module.exports.profile = async (req, res) => {
    try {
        return res.status(200).json({
            id: req.user._id,
            name: req.user.name,
            email: req.user.email
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: 'Internal server error'
        });
    }
};
