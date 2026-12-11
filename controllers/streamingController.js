import Camera from "../model/cameras.js";
import Streaming from "../model/streamings.js";
import Group from "../model/groups.js";
import { reloadFFmpeg } from "../services/ffmpegService.js";

// GET FORM ADD STREAMING
export const addStreamingPage = async (req, res) => {
  try {
    const cameras = await Camera.find({
      account: req.session.user.username,
    });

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

// POST SAVE STREAMING
export const saveStreaming = async (req, res) => {
  try {
    const { name, location, groups } = req.body;

    // Filter nilai null, undefined, dan kosong
    const groupsList = (Array.isArray(groups) ? groups : [groups]).filter(
      (id) => id && id.trim() !== "",
    );

    const streaming = new Streaming({
      name,
      location,
      groups: groupsList,
      userId: req.session.user.id,
    });

    await streaming.save();

    req.flash("msg", "Streaming berhasil ditambahkan");

    res.redirect("/");
  } catch (err) {
    console.error("ERROR SAVE STREAMING:", err);
    req.flash("msg", "Gagal menyimpan streaming");
    res.redirect("/add-streaming");
  }
};

// HAPUS STREAMING DAN SEMUA GROUP
export const deleteStreaming = async (req, res) => {
  try {
    const id = req.params.id;

    // Cari streaming milik user
    const stream = await Streaming.findOne({
      _id: id,
      userId: req.session.user.id,
    });

    if (!stream) {
      return res.status(404).json({
        success: false,
        message: "Streaming tidak ditemukan",
      });
    }

    // Hapus seluruh group yang terhubung
    await Group.deleteMany({
      _id: { $in: stream.groups },
      userId: req.session.user.id,
    });

    // Hapus streaming
    await Streaming.deleteOne({
      _id: id,
      userId: req.session.user.id,
    });

    await reloadFFmpeg();

    res.json({
      success: true,
      message: "Streaming dan seluruh group berhasil dihapus",
    });
  } catch (error) {
    console.error("Delete Streaming:", error);

    res.status(500).json({
      success: false,
      message: "Gagal menghapus streaming",
    });
  }
};

// TAMPIL FORM TAMBAH GROUP
export const addGroupForm = async (req, res) => {
  try {
    const stream = await Streaming.findById(req.params.id);

    if (!stream) {
      return res.status(404).send("Streaming tidak ditemukan");
    }

    const cameras = await Camera.find({
      account: req.session.user.username,
    });

    res.render("streaming-detail.ejs", {
      stream,
      cameras,
      layout: "layouts/admin-layouts.ejs",
      title: "Tambah Group",
      msg: req.flash("msg2"),
    });
  } catch (error) {
    console.error(error);
    res.status(500).send("Gagal membuka halaman tambah group");
  }
};

// PROSES TAMBAH GROUP
export const saveGroup = async (req, res) => {
  try {
    const streamId = req.params.id;
    const { name, description, cameraIds } = req.body;

    // Pastikan cameraIds berupa array
    const camArray = (
      Array.isArray(cameraIds) ? cameraIds : [cameraIds]
    ).filter((id) => id && String(id).trim() !== "");

    // Buat Group baru
    const newGroup = await Group.create({
      name,
      description,
      cameras: camArray,
      userId: req.session.user.id,
    });

    // Tambahkan Group ke Streaming
    const stream = await Streaming.findByIdAndUpdate(
      streamId,
      { $push: { groups: newGroup._id } },
      { new: true },
    );

    if (!stream) {
      await Group.findByIdAndDelete(newGroup._id);
      req.flash("msg", "Streaming tidak ditemukan");
      return res.redirect("/");
    }

    // Reload FFmpeg
    await reloadFFmpeg();
    req.flash("msg2", "Group berhasil dibuat dan kamera ditambahkan!");
    res.redirect("/");
  } catch (error) {
    console.error(error);
    req.flash("msg", "Terjadi kesalahan.");
    res.redirect("/");
  }
};

// VIEW DATA GROUP DALAM STREAMING
export const viewStreaming = async (req, res) => {
  try {
    const Stream = await Streaming.findOne({
      _id: req.params.id,
      userId: req.session.user.id,
    }).populate("groups");

    if (!Stream) {
      return res.status(404).send("Streaming tidak ditemukan");
    }

    res.render("view-streaming", {
      layout: "layouts/admin-layouts",
      title: "Detail Group",
      Stream,
      msg: req.flash("msg"),
    });
  } catch (error) {
    console.error("View Streaming:", error);
    res.status(500).send("Gagal menampilkan detail streaming");
  }
};

// HAPUS GROUP DALAM STREAMING
export const deleteGroupFromStreaming = async (req, res) => {
  try {
    const streamId = req.params.streamId;
    const groupId = req.body.groupId?.trim();

    if (!groupId) {
      req.flash("msg", "Group ID tidak ditemukan");
      return res.redirect(`/view/${streamId}`);
    }

    // Pastikan streaming milik user
    const stream = await Streaming.findOne({
      _id: streamId,
      userId: req.session.user.id,
    });

    if (!stream) {
      return res.status(404).send("Streaming tidak ditemukan");
    }

    // Pastikan group memang terhubung dengan streaming
    const groupExists = stream.groups.some((id) => id.toString() === groupId);

    if (!groupExists) {
      req.flash("msg", "Group tidak ditemukan dalam streaming");
      return res.redirect(`/view/${streamId}`);
    }

    // Lepaskan group dari streaming
    await Streaming.updateOne(
      {
        _id: streamId,
        userId: req.session.user.id,
      },
      {
        $pull: { groups: groupId },
      },
    );

    // Hapus dokumen group
    await Group.deleteOne({
      _id: groupId,
      userId: req.session.user.id,
    });

    await reloadFFmpeg();

    req.flash("msg", "Group berhasil dihapus");

    res.redirect(`/view/${streamId}`);
  } catch (error) {
    console.error("Delete Group:", error);
    req.flash("msg", "Gagal menghapus group");
    res.redirect(`/view/${req.params.streamId}`);
  }
};

// API CAMERA BERDASARKAN STREAMING
export const getCamerasByStream = async (req, res) => {
  try {
    const userId = req.session.user?.id;

    if (!userId) {
      return res.status(401).json({
        error: "Unauthorized",
      });
    }

    const stream = await Streaming.findOne({
      _id: req.params.streamId,
      userId,
    }).populate({
      path: "groups",
      populate: {
        path: "cameras",
      },
    });

    if (!stream) {
      return res.status(404).json({
        error: "Streaming not found",
      });
    }

    // Ambil seluruh kamera dari setiap group
    const cameras = stream.groups.flatMap((group) => group.cameras);

    return res.json(cameras);
  } catch (err) {
    console.error("GET CAMERAS BY STREAM ERROR:", err);

    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

// PREVIEW STREAMING
export const previewStream = async (req, res) => {
  try {
    if (!req.session.user) {
      return res.redirect("/login");
    }

    const streamId = req.params.streamId;
    const userId = req.session.user.id;

    const stream = await Streaming.findOne({
      _id: streamId,
      userId,
    }).populate({
      path: "groups",
      populate: {
        path: "cameras",
      },
    });

    if (!stream) {
      return res.render("preview-stream.ejs", {
        layout: "layouts/admin-layouts.ejs",
        title: "Live Stream",
        stream: null,
        error: "Stream tidak ditemukan",
      });
    }

    // Tidak reload FFmpeg di sini.
    // Biarkan satu pipeline berjalan untuk setiap kamera.
    return res.render("preview-stream.ejs", {
      layout: "layouts/admin-layouts.ejs",
      title: "Preview Stream",
      stream,
      error: null,
    });
  } catch (err) {
    console.error("PREVIEW STREAM ERROR:", err);

    return res.status(500).send("Internal Server Error");
  }
};
