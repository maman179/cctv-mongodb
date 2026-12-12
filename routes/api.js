import express from "express";
import Camera from "../models/cameras.js";
import Group from "../models/groups.js";

import { adminOnly } from "../middleware/adminOnly.js";
import { authRequired } from "../middleware/authRequired.js";

const router = express.Router();

// GET SEMUA KAMERA (KHUSUS ADMIN)
router.get("/cameras", adminOnly, async (req, res) => {
  try {
    const cameras = await Camera.find().select("id name ip account").lean();

    res.json({
      success: true,
      total: cameras.length,
      data: cameras,
    });
  } catch (error) {
    console.error("ERROR GET CAMERAS:", error);

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// GET SATU KAMERA (KHUSUS ADMIN)
router.get("/cameras/:id", adminOnly, async (req, res) => {
  try {
    const id = Number(req.params.id);

    const camera = await Camera.findOne({ id })
      .select("id name ip account")
      .lean();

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
    console.error("ERROR GET CAMERA:", error);

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// GET GROUP CAMERA BERDASARKAN ROLE USER
router.get("/groups", authRequired, async (req, res) => {
  try {
    const user = req.session.user;

    // Admin melihat semua Group
    // User biasa hanya melihat Group miliknya
    const filter = user.role === "admin" ? {} : { userId: String(user.id) };

    const groups = await Group.find(filter)
      .select("name description cameras userId")
      .populate({
        path: "cameras",
        select: "id name ip account",
      })
      .lean();

    const result = groups.map((group) => ({
      _id: group._id,
      name: group.name,
      userId: group.userId,

      cameras: (group.cameras || []).map((camera) => ({
        _id: camera._id,
        id: camera.id,
        name: camera.name,
        ip: camera.ip,
        account: camera.account || "Tidak diketahui",
        groupId: group._id,
        groupName: group.name,
      })),
    }));

    res.json({
      success: true,
      total: result.length,
      data: result,
    });
  } catch (error) {
    console.error("GET GROUP ERROR:", error);

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

export default router;
