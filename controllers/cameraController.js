import onvif from "node-onvif";
import mongoose from "mongoose";

import Camera from "../models/cameras.js";
import UserCamera from "../models/usercameras.js";
import Group from "../models/groups.js";
import GroupDetail from "../models/groupdetails.js";
import Streaming from "../models/streamings.js";

import { body, validationResult } from "express-validator";

import { restartMediaMTX } from "../services/mediamtxService.js";
import { reloadFFmpeg } from "../services/ffmpegService.js";

// STATUS SCAN ONVIF
const scanStatus = new Map();

// AMBIL USER ID
function getUserId(req) {
  return req.session.user?.id || req.session.user?._id;
}

// AMBIL KAMERA MILIK USER
async function getUserCamera(cameraId, userId) {
  if (!mongoose.Types.ObjectId.isValid(cameraId)) {
    return null;
  }

  const ownership = await UserCamera.findOne({
    userId,
    cameraId,
  });

  if (!ownership) {
    return null;
  }

  return Camera.findById(cameraId);
}

// DAFTAR KAMERA
export const cameraList = async (req, res) => {
  try {
    const userId = getUserId(req);

    const userCameras = await UserCamera.find({ userId })
      .populate("cameraId")
      .lean();

    const cameras = userCameras
      .filter((item) => item.cameraId)
      .map((item) => item.cameraId);

    res.render("camera.ejs", {
      layout: "layouts/admin-layouts.ejs",
      title: "Devices List",
      cameras,
      user: req.session.user.username,
      msg: req.flash("msg"),
      error: req.flash("error"),
    });
  } catch (err) {
    console.error("ERROR CAMERA LIST:", err);
    res.status(500).send("Internal server error");
  }
};

// VALIDASI TAMBAH KAMERA MANUAL
export const validateManualCamera = [
  body("name").custom(async (value, { req }) => {
    const userId = getUserId(req);

    const ownedCameras = await UserCamera.find({ userId })
      .select("cameraId")
      .lean();

    const cameraIds = ownedCameras.map((item) => item.cameraId);

    const duplicate = await Camera.findOne({
      _id: { $in: cameraIds },
      name: value,
    });

    if (duplicate) {
      throw new Error("Camera sudah ada");
    }

    return true;
  }),

  body("ip").custom(async (value, { req }) => {
    const userId = getUserId(req);

    const ownedCameras = await UserCamera.find({ userId })
      .select("cameraId")
      .lean();

    const cameraIds = ownedCameras.map((item) => item.cameraId);

    const duplicate = await Camera.findOne({
      _id: { $in: cameraIds },
      ip: value,
    });

    if (duplicate) {
      throw new Error("IP address sudah ada");
    }

    return true;
  }),
];

// FORM TAMBAH KAMERA MANUAL
export const addManualCameraForm = (req, res) => {
  res.render("add-camera-manual.ejs", {
    layout: "layouts/admin-layouts.ejs",
    title: "Add Camera",
    msg: req.flash("msg"),
    error: req.flash("error"),
  });
};

// SIMPAN KAMERA MANUAL
export const saveManualCamera = async (req, res) => {
  try {
    const userId = getUserId(req);

    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      req.flash(
        "error",
        errors
          .array()
          .map((err) => err.msg)
          .join(", "),
      );

      return res.redirect("/camera/add-manual");
    }

    const { name, ip, port, username, password, path_stream, path_rec } =
      req.body;

    const rtsp1 = `rtsp://${username}:${password}@${ip}:${port}${path_stream}`;
    const rtsp = `rtsp://${username}:${password}@${ip}:${port}${path_rec}`;

    const camera = await Camera.create({
      name,
      ip,
      port,
      username,
      password,
      rtsp,
      rtsp1,
    });

    // Hubungkan kamera dengan pemilik
    await UserCamera.create({
      userId,
      cameraId: camera._id,
    });

    await restartMediaMTX();
    await reloadFFmpeg();

    req.flash("msg", "Data berhasil disimpan");

    res.redirect("/list");
  } catch (error) {
    console.error("Save Manual Camera:", error);

    req.flash("error", "Data gagal disimpan");

    res.redirect("/camera/add-manual");
  }
};

// FORM TAMBAH KAMERA HASIL SCAN
export const addScannedCameraForm = async (req, res) => {
  try {
    const userId = getUserId(req);

    const camera = await Camera.findOne({
      name: req.params.id,
    });

    if (!camera) {
      return res.status(404).send("Camera not found");
    }

    // Pastikan kamera belum dimiliki user
    const ownership = await UserCamera.findOne({
      userId,
      cameraId: camera._id,
    });

    if (ownership) {
      return res.status(400).send("Camera sudah terdaftar");
    }

    res.render("add-camera.ejs", {
      layout: "layouts/main-layouts.ejs",
      title: "Add Camera",
      camera,
    });
  } catch (error) {
    console.error(error);
    res.status(500).send("Gagal membuka kamera");
  }
};

// VALIDASI KAMERA HASIL SCAN
export const validateScannedCamera = [
  body("name").custom(async (value, { req }) => {
    const userId = getUserId(req);

    const owned = await UserCamera.find({ userId }).select("cameraId").lean();

    const ids = owned.map((item) => item.cameraId);

    const duplicate = await Camera.findOne({
      _id: { $in: ids },
      name: value,
    });

    if (duplicate) {
      throw new Error("Camera sudah ada");
    }

    return true;
  }),

  body("ip").custom(async (value, { req }) => {
    const userId = getUserId(req);

    const owned = await UserCamera.find({ userId }).select("cameraId").lean();

    const ids = owned.map((item) => item.cameraId);

    const duplicate = await Camera.findOne({
      _id: { $in: ids },
      ip: value,
    });

    if (duplicate) {
      throw new Error("IP camera sudah ada");
    }

    return true;
  }),
];

// SIMPAN KAMERA HASIL SCAN
export const saveScannedCamera = async (req, res) => {
  try {
    const userId = getUserId(req);

    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      req.flash(
        "error",
        errors
          .array()
          .map((err) => err.msg)
          .join(", "),
      );

      return res.redirect("/list");
    }

    const {
      protocol,
      rec,
      preview,
      name,
      ip,
      port,
      username,
      password,
      SerialNumber,
      FirmwareVersion,
      manufacturer,
      model,
    } = req.body;

    const rtsp = `${protocol}://${username}:${password}@${ip}:${port}${rec}`;
    const rtsp1 = `${protocol}://${username}:${password}@${ip}:${port}${preview}`;

    const camera = await Camera.create({
      name,
      ip,
      port,
      username,
      password,
      serialNumber: SerialNumber,
      firmwareVersion: FirmwareVersion,
      manufacturer,
      model,
      rtsp,
      rtsp1,
      ip_esp: "",
    });

    await UserCamera.create({
      userId,
      cameraId: camera._id,
    });

    await restartMediaMTX();
    await reloadFFmpeg();

    req.flash("msg", "Data kamera berhasil disimpan!");

    res.redirect("/list");
  } catch (error) {
    console.error("Save Scanned Camera:", error);

    req.flash("error", "Gagal menyimpan kamera");

    res.redirect("/list");
  }
};

// VALIDASI EDIT KAMERA
export const validateUpdateCamera = [
  body("_id").custom((value) => {
    if (!mongoose.Types.ObjectId.isValid(value)) {
      throw new Error("ID kamera tidak valid");
    }

    return true;
  }),

  body("name").custom(async (value, { req }) => {
    const userId = getUserId(req);
    const owned = await UserCamera.find({ userId }).select("cameraId").lean();
    const ids = owned.map((item) => item.cameraId);
    const duplicate = await Camera.findOne({
      _id: { $in: ids, $ne: req.body._id },
      name: value,
    });

    if (duplicate) {
      throw new Error("Nama kamera sudah ada");
    }

    return true;
  }),

  body("ip").custom(async (value, { req }) => {
    const userId = getUserId(req);
    const owned = await UserCamera.find({ userId }).select("cameraId").lean();
    const ids = owned.map((item) => item.cameraId);
    const duplicate = await Camera.findOne({
      _id: { $in: ids, $ne: req.body._id },
      ip: value,
    });

    if (duplicate) {
      throw new Error("IP kamera sudah ada");
    }

    return true;
  }),
];

// FORM EDIT KAMERA
export const editCameraForm = async (req, res) => {
  try {
    const userId = getUserId(req);
    const camera = await getUserCamera(req.params.id, userId);

    if (!camera) {
      return res.status(404).send("Camera not found");
    }

    res.render("edit-camera.ejs", {
      layout: "layouts/admin-layouts.ejs",
      title: "Edit Data Camera",
      camera,
    });
  } catch (error) {
    console.error("ERROR EDIT CAMERA:", error);
    res.status(500).send("Gagal membuka halaman edit kamera");
  }
};

// UPDATE KAMERA
export const updateCamera = async (req, res) => {
  try {
    const userId = getUserId(req);
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.render("edit-camera.ejs", {
        title: "Form Edit Data Camera",
        layout: "layouts/admin-layouts.ejs",
        errors: errors.array(),
        camera: req.body,
      });
    }

    const cameraId = req.body._id;
    const ownership = await UserCamera.findOne({
      userId,
      cameraId,
    });

    if (!ownership) {
      req.flash("error", "Kamera tidak ditemukan");
      return res.redirect("/list");
    }

    const { name, ip, port, username, password, ip_esp } = req.body;

    const rtsp1 = `rtsp://${username}:${password}@${ip}:${port}/tcp/av0_1`;
    const rtsp = `rtsp://${username}:${password}@${ip}:${port}/tcp/av0_0`;

    await Camera.findByIdAndUpdate(
      cameraId,
      {
        name,
        ip,
        port,
        username,
        password,
        rtsp,
        rtsp1,
        ip_esp,
      },
      {
        new: true,
        runValidators: true,
      },
    );

    await restartMediaMTX();
    await reloadFFmpeg();

    req.flash("msg", "Data kamera berhasil diperbarui!");

    res.redirect("/list");
  } catch (error) {
    console.error("Update Camera:", error);

    req.flash("error", "Gagal update kamera: " + error.message);

    res.redirect("/live");
  }
};

// HAPUS KAMERA
export const deleteCamera = async (req, res) => {
  try {
    const userId = getUserId(req);
    const cameraId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(cameraId)) {
      return res.status(400).json({
        success: false,
        message: "ID kamera tidak valid",
      });
    }

    const ownership = await UserCamera.findOne({
      userId,
      cameraId,
    });

    if (!ownership) {
      return res.status(404).json({
        success: false,
        message: "Camera not found",
      });
    }

    // Cari streaming milik user
    const streamings = await Streaming.find({ userId }).select("_id").lean();

    const streamingIds = streamings.map((item) => item._id);

    // Cari group milik user
    const groups = await Group.find({
      streamingId: { $in: streamingIds },
    })
      .select("_id")
      .lean();

    const groupIds = groups.map((item) => item._id);

    // Hapus relasi kamera dari group milik user
    await GroupDetail.deleteMany({
      cameraId,
      groupId: { $in: groupIds },
    });

    // Hapus kepemilikan kamera
    await UserCamera.deleteOne({
      userId,
      cameraId,
    });

    // Hapus dokumen kamera jika tidak ada pemilik lain
    const remainingOwners = await UserCamera.countDocuments({
      cameraId,
    });

    if (remainingOwners === 0) {
      await Camera.findByIdAndDelete(cameraId);
    }

    await restartMediaMTX();
    await reloadFFmpeg();

    req.flash("msg", "Kamera berhasil dihapus!");

    res.json({
      success: true,
      message: "Camera deleted",
    });
  } catch (error) {
    console.error("Delete Camera:", error);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// DETAIL KAMERA
export const cameraDetail = async (req, res) => {
  try {
    const userId = getUserId(req);

    const camera = await getUserCamera(req.params.id, userId);

    if (!camera) {
      req.flash("msg", "Data kamera tidak ditemukan.");
      return res.redirect("/list");
    }

    res.render("detail.ejs", {
      layout: "layouts/admin-layouts.ejs",
      title: "Detail Camera",
      camera,
      msg: req.flash("msg"),
    });
  } catch (error) {
    console.error("Error detail camera:", error);
    res.status(500).send("Gagal mengambil detail kamera.");
  }
};

// SCAN KAMERA ONVIF
export const scanCamera = async (req, res) => {
  const userId = getUserId(req);
  const username = req.session.user?.username;

  if (!userId || !username) {
    return res.status(401).send("Unauthorized");
  }

  const currentScan = scanStatus.get(String(userId));

  if (currentScan?.scanning) {
    return res.json({
      status: "busy",
      progress: currentScan.progress,
    });
  }

  scanStatus.set(String(userId), {
    scanning: true,
    progress: 0,
    message: "Memulai scan kamera ONVIF...",
  });

  console.log(`Memulai scan kamera ONVIF: ${username}`);

  const onvifUsername = "";
  const onvifPassword = "";

  let savedCount = 0;

  try {
    // Ambil kamera milik user
    const owned = await UserCamera.find({ userId }).populate("cameraId").lean();

    const existingIPs = new Set(
      owned.filter((item) => item.cameraId).map((item) => item.cameraId.ip),
    );

    // Scan perangkat ONVIF
    const devices = await new Promise((resolve) => {
      let finished = false;
      const foundDevices = [];

      const finish = (result) => {
        if (finished) return;

        finished = true;
        clearTimeout(timer);

        resolve(result);
      };

      const timer = setTimeout(() => {
        console.log("Timeout scan ONVIF 30 detik");
        finish(foundDevices);
      }, 30000);

      onvif
        .startProbe()
        .then((devs) => {
          if (Array.isArray(devs)) {
            foundDevices.push(...devs);
          }

          finish(foundDevices);
        })
        .catch((err) => {
          console.warn("ONVIF Probe Error:", err.message);
          finish(foundDevices);
        });
    });

    console.log(`Ditemukan ${devices.length} perangkat`);

    scanStatus.set(String(userId), {
      scanning: true,
      progress: 10,
      message: `Ditemukan ${devices.length} perangkat. Memproses kamera...`,
    });

    const totalDevices = devices.length;

    for (let i = 0; i < devices.length; i++) {
      const cam = devices[i];

      try {
        if (!cam.xaddrs?.length) continue;

        let ipAddress;

        try {
          ipAddress = new URL(cam.xaddrs[0]).hostname;
        } catch {
          continue;
        }

        // Cek kamera milik user sendiri
        if (existingIPs.has(ipAddress)) {
          console.log(`Kamera sudah terdaftar: ${ipAddress}`);
          continue;
        }

        // Init ONVIF
        const device = new onvif.OnvifDevice({
          xaddr: cam.xaddrs[0],
          user: onvifUsername,
          pass: onvifPassword,
        });

        await device.init();

        const info = device.getInformation();

        // Ambil profile
        const profilesResponse = await device.services.media.getProfiles();

        const profiles = profilesResponse.data.GetProfilesResponse.Profiles;

        if (!profiles?.length) {
          console.warn(`Profile tidak ditemukan: ${ipAddress}`);
          continue;
        }

        const profileToken1 = profiles[0].$?.token;
        const profileToken2 = profiles[1]?.$?.token || profileToken1;

        // RTSP recording
        const uriResponse1 = await device.services.media.getStreamUri({
          ProfileToken: profileToken1,
          Protocol: "RTSP",
        });

        // RTSP preview
        const uriResponse2 = await device.services.media.getStreamUri({
          ProfileToken: profileToken2,
          Protocol: "RTSP",
        });

        const uri = uriResponse1.data.GetStreamUriResponse.MediaUri.Uri;

        const uri1 = uriResponse2.data.GetStreamUriResponse.MediaUri.Uri;

        const parsed1 = new URL(uri);
        const parsed2 = new URL(uri1);

        const port = parsed1.port || 554;

        const rtspRecord = `rtsp://${onvifUsername}:${onvifPassword}@${ipAddress}:${port}${parsed1.pathname}`;

        const rtspPreview = `rtsp://${onvifUsername}:${onvifPassword}@${ipAddress}:${port}${parsed2.pathname}`;

        // Simpan kamera baru
        const camera = await Camera.create({
          name: cam.name || info.Model || "ONVIF Camera",
          ip: ipAddress,
          port,
          username: onvifUsername,
          password: onvifPassword,
          manufacturer: info.Manufacturer,
          model: info.Model,
          firmwareVersion: info.FirmwareVersion,
          serialNumber: info.SerialNumber,
          rtsp: rtspRecord,
          rtsp1: rtspPreview,
          ip_esp: "",
        });

        // Hubungkan dengan pemilik
        await UserCamera.create({
          userId,
          cameraId: camera._id,
        });

        existingIPs.add(ipAddress);
        savedCount++;

        console.log(`Kamera berhasil disimpan: ${ipAddress}`);
      } catch (error) {
        console.warn(
          `Gagal memproses kamera ${cam.name || "Unknown"}:`,
          error.message,
        );
      }

      const progress =
        totalDevices > 0 ? 10 + Math.round(((i + 1) / totalDevices) * 80) : 90;

      scanStatus.set(String(userId), {
        scanning: true,
        progress,
        message: `Memproses kamera ${i + 1} dari ${totalDevices}`,
      });
    }

    if (savedCount > 0) {
      await restartMediaMTX();
      await reloadFFmpeg();
    }

    scanStatus.set(String(userId), {
      scanning: false,
      progress: 100,
      message: `Scan selesai. ${savedCount} kamera berhasil disimpan.`,
    });

    req.flash(
      "msg",
      `Scan Complete, ditemukan ${devices.length} perangkat, ${savedCount} kamera baru berhasil disimpan.`,
    );

    const userCameras = await UserCamera.find({ userId })
      .populate("cameraId")
      .lean();

    const cameras = userCameras
      .filter((item) => item.cameraId)
      .map((item) => item.cameraId);

    return res.render("camera.ejs", {
      layout: "layouts/admin-layouts.ejs",
      title: "List Camera",
      msg: req.flash("msg"),
      error: req.flash("error"),
      cameras,
      user: username,
    });
  } catch (error) {
    console.error("ERROR SCAN:", error);

    scanStatus.set(String(userId), {
      scanning: false,
      progress: 0,
      message: "Terjadi kesalahan saat scan kamera.",
    });

    req.flash("error", "Scan gagal: " + error.message);

    return res.redirect("/list");
  }
};

// API PROGRESS SCAN
export const getScanProgress = (req, res) => {
  const userId = getUserId(req);

  if (!userId) {
    return res.status(401).json({
      error: "Unauthorized",
    });
  }

  const status = scanStatus.get(String(userId));

  if (!status) {
    return res.json({
      scanning: false,
      progress: 0,
      message: "Belum ada proses scan.",
    });
  }

  return res.json(status);
};
