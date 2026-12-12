import express from "express";
import { body } from "express-validator";

import {
  loginPage,
  login,
  registerPage,
  register,
  logout,
  reactLogin,
  reactMe,
  reactLogout,
} from "../controllers/authController.js";

import User from "../models/users.js";

const router = express.Router();

// ================= LOGIN =================
router.get("/login", loginPage);
router.post("/login", login);

// ================= LOGOUT =================
router.post("/logout", logout);

// ================= REGISTER =================

// GET REGISTER
router.get("/register", registerPage);

// POST REGISTER
router.post(
  "/register",
  [
    // Validasi username
    body("username")
      .trim()
      .notEmpty()
      .withMessage("Username wajib diisi")
      .custom(async (value) => {
        const duplicate = await User.findOne({
          username: value,
        });

        if (duplicate) {
          throw new Error("Username sudah ada");
        }

        return true;
      }),

    // Validasi email
    body("email")
      .trim()
      .notEmpty()
      .withMessage("Email wajib diisi")
      .isEmail()
      .withMessage("Format email tidak valid")
      .custom(async (value) => {
        const duplicate = await User.findOne({
          email: value,
        });

        if (duplicate) {
          throw new Error("Email sudah terdaftar");
        }

        return true;
      }),

    // Validasi password
    body("password")
      .notEmpty()
      .withMessage("Password wajib diisi")
      .isLength({ min: 6 })
      .withMessage("Password minimal 6 karakter"),
  ],
  register,
);

// ================= API AUTH REACT =================
router.post("/api/auth/login", reactLogin);
router.get("/api/auth/me", reactMe);
router.post("/api/auth/logout", reactLogout);

export default router;
