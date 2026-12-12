import { validationResult } from "express-validator";
import User from "../models/users.js";
import bcrypt from "bcrypt";

// Halaman Login
export const loginPage = (req, res) => {
  try {
    res.render("login.ejs", {
      layout: "layouts/auth-layouts.ejs",
      title: "Login",
      cameras: [],
      user: req.session.user?.username,
      msg: req.flash("msg1"),
      error: req.flash("error"),
    });
  } catch (err) {
    console.error("ERROR LOGIN PAGE:", err);
    res.status(500).send("Internal server error");
  }
};

// POST LOGIN
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Cari user berdasarkan email
    const user = await User.findOne({ email });

    if (!user) {
      req.flash("error", "Email tidak terdaftar, Silakan Registrasi");
      console.log("Email tidak terdaftar");
      return res.redirect("/login");
    }

    // Verifikasi password
    const match = await bcrypt.compare(password, user.password);

    if (!match) {
      req.flash("error", "Password salah");
      console.log("Password salah");
      return res.redirect("/login");
    }

    // Simpan session
    req.session.user = {
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role,
    };

    req.flash("msg1", "Selamat datang");

    console.log("SESSION SET:", req.session);

    // Redirect ke dashboard
    res.redirect("/");
  } catch (err) {
    console.error("ERROR LOGIN:", err);

    req.flash("error", "Terjadi kesalahan saat login");
    res.redirect("/login");
  }
};

// GET REGISTER
// GET REGISTER
export const registerPage = (req, res) => {
  try {
    res.render("register.ejs", {
      layout: "layouts/auth-layouts.ejs",
      title: "Registrasi",

      user: req.session.user?.username || null,

      msg: req.flash("msg"),
      error: req.flash("error"),
      errors: [],
      old: {},
    });
  } catch (err) {
    console.error("ERROR REGISTER PAGE:", err);
    res.status(500).send("Internal server error");
  }
};

// POST REGISTER
export const register = async (req, res) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(422).render("register.ejs", {
      layout: "layouts/auth-layouts.ejs",
      title: "Registrasi",

      user: req.session.user?.username || null,

      errors: errors.array(),
      old: req.body,
      msg: [],
      error: [],
    });
  }

  try {
    const { username, email, password } = req.body;

    // Hash password
    const hash = await bcrypt.hash(password, 10);

    // Simpan user ke MongoDB
    const newUser = await User.create({
      username: username.trim(),
      email: email.trim().toLowerCase(),
      password: hash,
      role: "user",
    });

    console.log("USER BERHASIL DIBUAT:", newUser._id);

    req.flash("msg", "Registrasi sukses, silahkan login");

    return res.redirect("/login");
  } catch (err) {
    console.error("ERROR REGISTER:", err);

    req.flash("error", "Gagal menyimpan data");

    return res.redirect("/register");
  }
};

// LOGOUT
export const logout = (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error("ERROR LOGOUT:", err);
      return res.redirect("/");
    }

    res.clearCookie("connect.sid");
    return res.redirect("/login");
  });
};

// LOGIN KHUSUS REACT ADMIN
export const reactLogin = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: "Username/email dan password wajib diisi",
      });
    }

    // Login menggunakan username atau email
    const user = await User.findOne({
      $or: [{ username: username }, { email: username }],
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Akun tidak ditemukan",
      });
    }

    const match = await bcrypt.compare(password, user.password);

    if (!match) {
      return res.status(401).json({
        success: false,
        message: "Password salah",
      });
    }

    // Regenerate session untuk keamanan
    req.session.regenerate((err) => {
      if (err) {
        console.error("SESSION ERROR:", err);

        return res.status(500).json({
          success: false,
          message: "Gagal membuat session",
        });
      }

      req.session.user = {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
      };

      req.session.save((err) => {
        if (err) {
          return res.status(500).json({
            success: false,
            message: "Gagal menyimpan session",
          });
        }
        return res.json({
          success: true,
          message: "Login berhasil",
          user: {
            id: user._id,
            username: user.username,
            role: user.role,
          },
        });
      });
    });
  } catch (err) {
    console.error("REACT LOGIN ERROR:", err);

    res.status(500).json({
      success: false,
      message: "Terjadi kesalahan server",
    });
  }
};

// CEK SESSION REACT
export const reactMe = (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({
      success: false,
      message: "Belum login",
    });
  }

  return res.json({
    success: true,
    user: {
      id: req.session.user.id,
      username: req.session.user.username,
      email: req.session.user.email,
      role: req.session.user.role,
    },
  });
};

// LOGOUT REACT
export const reactLogout = (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({
        success: false,
        message: "Gagal logout",
      });
    }

    res.clearCookie("connect.sid");

    return res.json({
      success: true,
      message: "Berhasil logout",
    });
  });
};
