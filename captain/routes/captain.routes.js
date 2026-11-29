const express = require("express");
const router = express.Router();
const userController = require("../controllers/captain.controller");
const authMiddleware = require("../../user/middleware/authMiddleWare");

router.post("/register", userController.register);
router.post("/login", userController.login);
router.post("/logout", authMiddleware.authUser, userController.logout);
router.get("/profile", authMiddleware.authUser, userController.profile);

module.exports = router;
