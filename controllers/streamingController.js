import mongoose from "mongoose";

import Camera from "../models/cameras.js";
import Streaming from "../models/streamings.js";
import Group from "../models/groups.js";
import GroupDetail from "../models/groupdetails.js";
import UserCamera from "../models/usercameras.js";

import { reloadFFmpeg } from "../services/ffmpegService.js";

// GET FORM ADD STREAMING
export const addStreamingPage = async (req, res) => {
  try {
    const userId = req.session.user.id;

    const userCameras = await UserCamera.find({ userId })
      .populate("cameraId")
      .lean();

    const cameras = userCameras.map((item) => item.cameraId).filter(Boolean);

    res.render("add-streaming.ejs", {
      layout: "layouts/admin-layouts.ejs",
      title: "Add-Streaming",
      cameras,
      user: req.session.user.username,
      msg: req.flash("msg"),
    });
  } catch (err) {
    console.error("ERROR ADD STREAMING:", err);
    res.status(500).send("Internal server error");
  }
};

// ======================================
// SAVE STREAMING
// ======================================
export const saveStreaming = async (req, res) => {
  try {
    const { name, location } = req.body;

    await Streaming.create({
      name,
      location,
      userId: req.session.user.id,
    });

    req.flash("msg", "Streaming berhasil ditambahkan");

    res.redirect("/");
  } catch (err) {
    console.error("ERROR SAVE STREAMING:", err);

    req.flash("msg", "Gagal menyimpan streaming");
    res.redirect("/add-streaming");
  }
};

// ======================================
// DELETE STREAMING
// ======================================
export const deleteStreaming = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const streamId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(streamId)) {
      return res.status(400).json({
        success: false,
        message: "ID streaming tidak valid",
      });
    }

    const stream = await Streaming.findOne({
      _id: streamId,
      userId,
    });

    if (!stream) {
      return res.status(404).json({
        success: false,
        message: "Streaming tidak ditemukan",
      });
    }

    // Ambil semua group milik streaming ini
    const groups = await Group.find({
      streamingId: stream._id,
    }).select("_id");

    const groupIds = groups.map((group) => group._id);

    // Hapus detail group
    await GroupDetail.deleteMany({
      groupId: { $in: groupIds },
    });

    // Hapus group
    await Group.deleteMany({
      streamingId: stream._id,
    });

    // Hapus streaming
    await Streaming.deleteOne({
      _id: stream._id,
      userId,
    });

    await reloadFFmpeg();

    res.json({
      success: true,
      message: "Streaming dan seluruh group berhasil dihapus",
    });
  } catch (error) {
    console.error("DELETE STREAMING:", error);

    res.status(500).json({
      success: false,
      message: "Gagal menghapus streaming",
    });
  }
};

// ======================================
// VIEW STREAMING
// ======================================
export const viewStreaming = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const streamId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(streamId)) {
      return res.status(400).send("ID streaming tidak valid");
    }

    const stream = await Streaming.findOne({
      _id: streamId,
      userId,
    }).lean();

    if (!stream) {
      return res.status(404).send("Streaming tidak ditemukan");
    }

    // Ambil semua group milik streaming
    const groups = await Group.find({
      streamingId: stream._id,
    }).lean();

    // Ambil kamera yang dimiliki user
    const userCameras = await UserCamera.find({
      userId,
    })
      .populate("cameraId")
      .lean();

    // Hanya ambil kamera yang masih tersedia
    const cameras = userCameras
      .filter((item) => item.cameraId)
      .map((item) => item.cameraId);

    const Stream = {
      ...stream,
      groups,
    };

    res.render("view-streaming", {
      layout: "layouts/admin-layouts",
      title: "Detail Group",
      Stream,
      cameras,
      msg: req.flash("msg"),
    });
  } catch (error) {
    console.error("VIEW STREAMING:", error);
    res.status(500).send("Gagal menampilkan detail streaming");
  }
};

// ======================================
// API CAMERA BERDASARKAN STREAMING
// ======================================
export const getCamerasByStream = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const streamId = req.params.streamId;

    if (!mongoose.Types.ObjectId.isValid(streamId)) {
      return res.status(400).json({
        error: "ID streaming tidak valid",
      });
    }

    const stream = await Streaming.findOne({
      _id: streamId,
      userId,
    });

    if (!stream) {
      return res.status(404).json({
        error: "Streaming tidak ditemukan",
      });
    }

    // Ambil group berdasarkan streaming
    const groups = await Group.find({
      streamingId: stream._id,
    }).select("_id");

    const groupIds = groups.map((group) => group._id);

    // Ambil kamera dari groupdetails
    const details = await GroupDetail.find({
      groupId: { $in: groupIds },
    }).populate("cameraId");

    // Pastikan kamera masih menjadi milik user
    const ownedCameras = await UserCamera.find({
      userId,
    }).select("cameraId");

    const ownedCameraIds = new Set(
      ownedCameras.map((item) => item.cameraId.toString()),
    );

    const cameras = details
      .map((item) => item.cameraId)
      .filter((camera) => camera && ownedCameraIds.has(camera._id.toString()));

    return res.json(cameras);
  } catch (err) {
    console.error("GET CAMERAS BY STREAM ERROR:", err);

    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

// ======================================
// PREVIEW STREAMING
// ======================================
export const previewStream = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const streamId = req.params.streamId;

    if (!mongoose.Types.ObjectId.isValid(streamId)) {
      return res.status(400).send("ID streaming tidak valid");
    }

    const stream = await Streaming.findOne({
      _id: streamId,
      userId,
    }).lean();

    if (!stream) {
      return res.render("preview-stream.ejs", {
        layout: "layouts/admin-layouts.ejs",
        title: "Live Stream",
        stream: null,
        error: "Stream tidak ditemukan",
      });
    }

    const groups = await Group.find({
      streamingId: stream._id,
    }).lean();

    const groupIds = groups.map((group) => group._id);

    const details = await GroupDetail.find({
      groupId: { $in: groupIds },
    }).populate("cameraId");

    const ownedCameras = await UserCamera.find({
      userId,
    }).select("cameraId");

    const ownedCameraIds = new Set(
      ownedCameras.map((item) => item.cameraId.toString()),
    );

    const cameras = details
      .map((item) => item.cameraId)
      .filter((camera) => camera && ownedCameraIds.has(camera._id.toString()));

    return res.render("preview-stream.ejs", {
      layout: "layouts/admin-layouts.ejs",
      title: "Preview Stream",
      stream: {
        ...stream,
        groups,
        cameras,
      },
      error: null,
    });
  } catch (err) {
    console.error("PREVIEW STREAM ERROR:", err);

    return res.status(500).send("Internal Server Error");
  }
};
