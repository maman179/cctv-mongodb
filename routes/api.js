import express from "express";
import mongoose from "mongoose";
import fs from "fs/promises";
import path from "path";
import User from "../models/users.js";
import Camera from "../models/cameras.js";
import UserCamera from "../models/usercameras.js";
import Streaming from "../models/streamings.js";
import Group from "../models/groups.js";
import GroupDetail from "../models/groupdetails.js";

import { adminOnly } from "../middleware/adminOnly.js";
import { authRequired } from "../middleware/authRequired.js";

const router = express.Router();

// GET SEMUA KAMERA (ADMIN)
router.get("/cameras", adminOnly, async (req, res) => {
  try {
    const cameras = await Camera.find()
      .select("_id name ip port manufacturer model")
      .lean();

    res.json({
      success: true,
      total: cameras.length,
      data: cameras,
    });
  } catch (error) {
    console.error("GET CAMERAS:", error);

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// ======================================
// GET DETAIL KAMERA (ADMIN)
// ======================================
router.get("/cameras/:id", adminOnly, async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "ID kamera tidak valid",
      });
    }

    const camera = await Camera.findById(id).lean();

    if (!camera) {
      return res.status(404).json({
        success: false,
        message: "Kamera tidak ditemukan",
      });
    }

    res.json({
      success: true,
      data: camera,
    });
  } catch (error) {
    console.error("GET CAMERA DETAIL:", error);

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// ======================================
// GET KAMERA MILIK USER LOGIN
// ======================================
router.get("/my-cameras", authRequired, async (req, res) => {
  try {
    const userId = req.session.user.id;

    const userCameras = await UserCamera.find({ userId })
      .populate("cameraId")
      .lean();

    const cameras = userCameras
      .filter((item) => item.cameraId)
      .map((item) => item.cameraId);

    res.json({
      success: true,
      total: cameras.length,
      data: cameras,
    });
  } catch (error) {
    console.error("GET MY CAMERAS:", error);

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// ======================================
// GET GROUP DAN KAMERA
// ======================================
router.get("/groups", authRequired, async (req, res) => {
  try {
    const user = req.session.user;
    const isAdmin = user.role === "admin";

    // Admin mengambil semua streaming
    // User biasa hanya streaming miliknya
    const streamingFilter = isAdmin ? {} : { userId: user.id };

    const streamings = await Streaming.find(streamingFilter)
      .populate("userId", "username email")
      .lean();

    const result = [];

    for (const stream of streamings) {
      const owner = stream.userId;

      const groups = await Group.find({
        streamingId: stream._id,
      }).lean();

      const groupResults = [];

      for (const group of groups) {
        const details = await GroupDetail.find({
          groupId: group._id,
        })
          .populate("cameraId")
          .lean();

        let cameras = details
          .filter((detail) => detail.cameraId)
          .map((detail) => detail.cameraId);

        // Pastikan user hanya melihat kamera miliknya
        if (!isAdmin) {
          const ownedCameras = await UserCamera.find({
            userId: user.id,
            cameraId: {
              $in: cameras.map((camera) => camera._id),
            },
          }).distinct("cameraId");

          const ownedIds = new Set(ownedCameras.map((id) => String(id)));

          cameras = cameras.filter((camera) =>
            ownedIds.has(String(camera._id)),
          );
        }

        groupResults.push({
          _id: group._id,
          groupname: group.groupname,
          description: group.description || "",

          cameras: cameras.map((camera) => ({
            _id: camera._id,
            name: camera.name,
            ip: camera.ip,
            port: camera.port,
            username: camera.username,
            rtsp: camera.rtsp,
            rtsp1: camera.rtsp1,
            manufacturer: camera.manufacturer,
            model: camera.model,
            firmwareVersion: camera.firmwareVersion,
            serialNumber: camera.serialNumber,
          })),
        });
      }

      result.push({
        _id: owner?._id || stream.userId,
        userid: owner?._id || stream.userId,
        username: owner?.username || "User",

        streaming: {
          _id: stream._id,
          name: stream.name,
          location: stream.location,
        },

        groups: groupResults,
      });
    }

    res.json({
      success: true,
      total: result.length,
      data: result,
    });
  } catch (error) {
    console.error("GET GROUPS ERROR:", error);

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// ======================================
// GET DAFTAR REKAMAN
// ======================================
router.get("/recordings", authRequired, async (req, res) => {
  try {
    const currentUser = req.session.user;
    const isAdmin = currentUser.role === "admin";

    const RECORD_DIR = path.resolve(process.cwd(), "app", "records");

    // Pastikan folder records tersedia
    await fs.mkdir(RECORD_DIR, { recursive: true });

    let users = [];

    if (isAdmin) {
      // Admin dapat melihat semua pengguna
      users = await User.find().select("_id username").lean();
    } else {
      // User hanya melihat folder miliknya
      users = [
        {
          _id: currentUser.id,
          username: currentUser.username,
        },
      ];
    }

    const result = [];

    for (const user of users) {
      if (!user.username) continue;

      const userDir = path.resolve(RECORD_DIR, user.username);

      // Pastikan folder tetap berada di dalam records
      if (!userDir.startsWith(RECORD_DIR + path.sep)) {
        continue;
      }

      let entries;

      try {
        entries = await fs.readdir(userDir, {
          withFileTypes: true,
        });
      } catch (error) {
        if (error.code === "ENOENT") continue;
        throw error;
      }

      const recordings = [];

      for (const entry of entries) {
        if (!entry.isFile()) continue;

        if (path.extname(entry.name).toLowerCase() !== ".mp4") {
          continue;
        }

        const filePath = path.join(userDir, entry.name);
        const stats = await fs.stat(filePath);

        recordings.push({
          filename: entry.name,
          size: stats.size,
          date: stats.mtime,
          downloadUrl: `/api/recordings/download?username=${encodeURIComponent(user.username)}&filename=${encodeURIComponent(entry.name)}`,
        });
      }

      // Urutkan rekaman terbaru
      recordings.sort((a, b) => new Date(b.date) - new Date(a.date));

      result.push({
        userid: String(user._id),
        username: user.username,
        recordings,
      });
    }

    res.json({
      success: true,
      total: result.reduce((total, item) => total + item.recordings.length, 0),
      data: result,
    });
  } catch (error) {
    console.error("GET RECORDINGS ERROR:", error);

    res.status(500).json({
      success: false,
      message: "Gagal mengambil daftar rekaman",
    });
  }
});

// ======================================
// DOWNLOAD REKAMAN
// ======================================
router.get("/recordings/download", authRequired, async (req, res) => {
  try {
    const currentUser = req.session.user;
    const isAdmin = currentUser.role === "admin";

    const { username, filename } = req.query;

    if (!username || !filename) {
      return res.status(400).json({
        success: false,
        message: "Username dan filename wajib diisi",
      });
    }

    // Hanya izinkan nama file, bukan path
    if (
      path.basename(filename) !== filename ||
      path.extname(filename).toLowerCase() !== ".mp4"
    ) {
      return res.status(400).json({
        success: false,
        message: "Nama file tidak valid",
      });
    }

    // User biasa hanya boleh mengunduh rekamannya sendiri
    if (!isAdmin && username !== currentUser.username) {
      return res.status(403).json({
        success: false,
        message: "Anda tidak memiliki akses ke rekaman ini",
      });
    }

    // Pastikan username terdaftar
    const user = await User.findOne({ username }).select("_id username").lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Pengguna tidak ditemukan",
      });
    }

    const RECORD_DIR = path.resolve(process.cwd(), "app", "records");

    const filePath = path.resolve(RECORD_DIR, username, filename);

    // Pastikan lokasi file tetap di folder pengguna
    const userDir = path.resolve(RECORD_DIR, username);

    if (!filePath.startsWith(userDir + path.sep)) {
      return res.status(403).json({
        success: false,
        message: "Akses file ditolak",
      });
    }

    const stats = await fs.stat(filePath).catch(() => null);

    if (!stats || !stats.isFile()) {
      return res.status(404).json({
        success: false,
        message: "File rekaman tidak ditemukan",
      });
    }

    res.download(filePath, filename);
  } catch (error) {
    console.error("DOWNLOAD RECORDING ERROR:", error);

    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: "Gagal mengunduh rekaman",
      });
    }
  }
});

export default router;
