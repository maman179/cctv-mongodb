import mongoose from "mongoose";

import Streaming from "../models/streamings.js";
import Group from "../models/groups.js";
import GroupDetail from "../models/groupdetails.js";
import UserCamera from "../models/usercameras.js";

import { reloadFFmpeg } from "../services/ffmpegService.js";

// FORM TAMBAH GROUP
export const addGroupForm = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const streamId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(streamId)) {
      return res.status(400).send("ID streaming tidak valid");
    }

    const stream = await Streaming.findOne({
      _id: streamId,
      userId,
    });

    if (!stream) {
      return res.status(404).send("Streaming tidak ditemukan");
    }

    const userCameras = await UserCamera.find({ userId })
      .populate("cameraId")
      .lean();

    const cameras = userCameras.map((item) => item.cameraId).filter(Boolean);

    res.render("streaming-detail.ejs", {
      stream,
      cameras,
      layout: "layouts/admin-layouts.ejs",
      title: "Tambah Group",
      msg: req.flash("msg2"),
    });
  } catch (error) {
    console.error("ADD GROUP FORM:", error);
    res.status(500).send("Gagal membuka halaman tambah group");
  }
};

// SIMPAN GROUP
export const saveGroup = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const streamId = req.params.id;

    const { name, description, cameraIds } = req.body;

    if (!mongoose.Types.ObjectId.isValid(streamId)) {
      return res.status(400).send("ID streaming tidak valid");
    }

    const stream = await Streaming.findOne({
      _id: streamId,
      userId,
    });

    if (!stream) {
      return res.status(404).send("Streaming tidak ditemukan");
    }

    const camArray = [
      ...new Set(
        (Array.isArray(cameraIds) ? cameraIds : [cameraIds])
          .filter(Boolean)
          .map((id) => String(id).trim()),
      ),
    ];

    if (!name || !name.trim()) {
      req.flash("msg2", "Nama group harus diisi");
      return res.redirect(`/stream/${streamId}/add-group`);
    }

    if (camArray.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      req.flash("msg2", "ID kamera tidak valid");
      return res.redirect(`/stream/${streamId}/add-group`);
    }

    const ownedCameras = await UserCamera.find({
      userId,
      cameraId: { $in: camArray },
    }).select("cameraId");

    if (ownedCameras.length !== camArray.length) {
      req.flash("msg2", "Ada kamera yang bukan milik akun Anda");
      return res.redirect(`/stream/${streamId}/add-group`);
    }

    const newGroup = await Group.create({
      groupname: name.trim(),
      description: description || "",
      streamingId: stream._id,
    });

    if (camArray.length > 0) {
      await GroupDetail.insertMany(
        camArray.map((cameraId) => ({
          groupId: newGroup._id,
          cameraId,
        })),
      );
    }

    await reloadFFmpeg();

    req.flash("msg2", "Group berhasil dibuat dan kamera ditambahkan!");

    res.redirect(`/view/${streamId}`);
  } catch (error) {
    console.error("SAVE GROUP:", error);

    req.flash("msg2", "Terjadi kesalahan saat menyimpan group");
    res.redirect(`/stream/${req.params.id}/add-group`);
  }
};

// HAPUS GROUP
export const deleteGroupFromStreaming = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const streamId = req.params.streamId;
    const groupId = req.body.groupId?.trim();

    if (
      !mongoose.Types.ObjectId.isValid(streamId) ||
      !mongoose.Types.ObjectId.isValid(groupId)
    ) {
      req.flash("msg", "ID tidak valid");
      return res.redirect(`/view/${streamId}`);
    }

    const stream = await Streaming.findOne({
      _id: streamId,
      userId,
    });

    if (!stream) {
      return res.status(404).send("Streaming tidak ditemukan");
    }

    const group = await Group.findOne({
      _id: groupId,
      streamingId: stream._id,
    });

    if (!group) {
      req.flash("msg", "Group tidak ditemukan");
      return res.redirect(`/view/${streamId}`);
    }

    await GroupDetail.deleteMany({
      groupId: group._id,
    });

    await Group.deleteOne({
      _id: group._id,
      streamingId: stream._id,
    });

    await reloadFFmpeg();

    req.flash("msg", "Group berhasil dihapus");

    res.redirect(`/view/${streamId}`);
  } catch (error) {
    console.error("DELETE GROUP:", error);

    req.flash("msg", "Gagal menghapus group");
    res.redirect(`/view/${req.params.streamId}`);
  }
};

// DETAIL GROUP
export const viewGroup = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const groupId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(groupId)) {
      return res.status(400).send("ID Group tidak valid");
    }

    const group = await Group.findById(groupId).lean();

    if (!group) {
      return res.status(404).send("Group tidak ditemukan");
    }

    const stream = await Streaming.findOne({
      _id: group.streamingId,
      userId,
    }).lean();

    if (!stream) {
      return res.status(403).send("Anda tidak memiliki akses ke group ini");
    }

    const details = await GroupDetail.find({
      groupId: group._id,
    })
      .populate({
        path: "cameraId",
        select:
          "name ip port manufacturer model firmwareVersion serialNumber ip_esp",
      })
      .lean();

    const userCameras = await UserCamera.find({
      userId,
    }).select("cameraId");

    const ownedCameraIds = new Set(
      userCameras.map((item) => item.cameraId.toString()),
    );

    const cameras = details
      .filter(
        (detail) =>
          detail.cameraId && ownedCameraIds.has(detail.cameraId._id.toString()),
      )
      .map((detail) => detail.cameraId);

    res.render("group-detail.ejs", {
      layout: "layouts/admin-layouts.ejs",
      title: "Detail Group",
      group,
      stream,
      cameras,
      msg: req.flash("msg"),
    });
  } catch (error) {
    console.error("VIEW GROUP:", error);
    res.status(500).send("Gagal menampilkan detail group");
  }
};

// HAPUS KAMERA DARI GROUP
export const removeCameraFromGroup = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const groupId = req.params.groupId;
    const cameraId = req.body.cameraId;

    if (
      !mongoose.Types.ObjectId.isValid(groupId) ||
      !mongoose.Types.ObjectId.isValid(cameraId)
    ) {
      req.flash("msg", "ID Group atau kamera tidak valid");
      return res.redirect("/list");
    }

    const group = await Group.findById(groupId);

    if (!group) {
      return res.status(404).send("Group tidak ditemukan");
    }

    const stream = await Streaming.findOne({
      _id: group.streamingId,
      userId,
    });

    if (!stream) {
      return res.status(403).send("Tidak memiliki akses");
    }

    const ownership = await UserCamera.findOne({
      userId,
      cameraId,
    });

    if (!ownership) {
      return res.status(403).send("Kamera bukan milik Anda");
    }

    const result = await GroupDetail.deleteOne({
      groupId: group._id,
      cameraId,
    });

    if (result.deletedCount === 0) {
      req.flash("msg", "Kamera tidak ditemukan dalam group");
    } else {
      req.flash("msg", "Kamera berhasil dikeluarkan dari group");
    }

    await reloadFFmpeg();

    res.redirect(`/group/${group._id}`);
  } catch (error) {
    console.error("REMOVE CAMERA FROM GROUP:", error);

    req.flash("msg", "Gagal mengeluarkan kamera dari group");
    res.redirect("/list");
  }
};

// ======================================
// TAMBAH KAMERA KE GROUP
// ======================================
export const addCameraToGroup = async (req, res) => {
  try {
    const userId = req.session.user.id;
    const groupId = req.params.groupId;

    if (!mongoose.Types.ObjectId.isValid(groupId)) {
      req.flash("msg", "ID group tidak valid");
      return res.redirect("back");
    }

    const cameraIds = Array.isArray(req.body.cameraIds)
      ? req.body.cameraIds
      : req.body.cameraIds
        ? [req.body.cameraIds]
        : [];

    if (cameraIds.length === 0) {
      req.flash("msg", "Pilih minimal satu kamera");
      return res.redirect("back");
    }

    // Cek group dan kepemilikan streaming
    const group = await Group.findById(groupId).populate("streamingId");

    if (!group || !group.streamingId) {
      return res.status(404).send("Group tidak ditemukan");
    }

    if (String(group.streamingId.userId) !== String(userId)) {
      return res.status(403).send("Akses ditolak");
    }

    // Validasi ID kamera
    const validCameraIds = cameraIds.filter((id) =>
      mongoose.Types.ObjectId.isValid(id),
    );

    if (validCameraIds.length === 0) {
      req.flash("msg", "ID kamera tidak valid");
      return res.redirect("back");
    }

    // Pastikan kamera dimiliki user
    const ownedCameras = await UserCamera.find({
      userId,
      cameraId: { $in: validCameraIds },
    }).select("cameraId");

    const ownedCameraIds = ownedCameras.map((item) => String(item.cameraId));

    if (ownedCameraIds.length === 0) {
      req.flash("msg", "Kamera tidak ditemukan atau bukan milik Anda");
      return res.redirect("back");
    }

    // Cegah kamera yang sama ditambahkan dua kali
    const existingDetails = await GroupDetail.find({
      groupId: group._id,
      cameraId: { $in: ownedCameraIds },
    }).select("cameraId");

    const existingIds = existingDetails.map((item) => String(item.cameraId));

    const newCameraIds = ownedCameraIds.filter(
      (id) => !existingIds.includes(id),
    );

    if (newCameraIds.length > 0) {
      await GroupDetail.insertMany(
        newCameraIds.map((cameraId) => ({
          groupId: group._id,
          cameraId,
        })),
      );
    }

    req.flash(
      "msg",
      newCameraIds.length > 0
        ? `${newCameraIds.length} kamera berhasil ditambahkan`
        : "Kamera sudah ada di group",
    );

    return res.redirect(`/view/${group.streamingId._id}`);
  } catch (error) {
    console.error("ADD CAMERA TO GROUP:", error);
    req.flash("msg", "Gagal menambahkan kamera ke group");
    return res.redirect("back");
  }
};
