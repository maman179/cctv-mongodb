import onvif from "node-onvif";
import Camera from "../model/cameras.js";
import { body, validationResult } from "express-validator";
import getNextSequence from "../helpers/getNextSequence.js";
import { restartMediaMTX } from "../services/mediamtxService.js";
import { reloadFFmpeg } from "../services/ffmpegService.js";

// STATUS SCAN ONVIF
const scanStatus = new Map();

// Halaman daftar kamera
export const cameraList = async (req, res) => {
  try {
    const cameras = await Camera.find({
      account: req.session.user.username,
    });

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
    const duplicate = await Camera.findOne({
      name: value,
      account: req.session.user.username,
    });

    if (duplicate) {
      throw new Error("Camera sudah ada");
    }

    return true;
  }),

  body("ip").custom(async (value, { req }) => {
    const duplicate = await Camera.findOne({
      ip: value,
      account: req.session.user.username,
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

// PROSES TAMBAH KAMERA MANUAL
export const saveManualCamera = async (req, res) => {
  try {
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

    const id = await getNextSequence("cameraId");

    const rtsp1 = `rtsp://${username}:${password}@${ip}:${port}${path_stream}`;
    const rtsp = `rtsp://${username}:${password}@${ip}:${port}${path_rec}`;

    const newCamera = {
      id,
      name,
      ip,
      port,
      username,
      password,
      rtsp,
      rtsp1,
      account: req.session.user.username,
    };

    await Camera.create(newCamera);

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
    const camera = await Camera.findOne({
      name: req.params.id,
      account: req.session.user.username,
    });

    if (!camera) {
      return res.status(404).send("Camera not found");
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

// VALIDASI TAMBAH KAMERA HASIL SCAN
export const validateScannedCamera = [
  body("name").custom(async (value, { req }) => {
    const duplicate = await Camera.findOne({
      name: value,
      account: req.session.user.username,
    });

    if (duplicate) {
      throw new Error("Camera sudah ada");
    }

    return true;
  }),

  body("ip").custom(async (value, { req }) => {
    const duplicate = await Camera.findOne({
      ip: value,
      account: req.session.user.username,
    });

    if (duplicate) {
      throw new Error("IP camera sudah ada");
    }

    return true;
  }),
];

// PROSES SIMPAN KAMERA HASIL SCAN
export const saveScannedCamera = async (req, res) => {
  try {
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
    } = req.body;

    const id = await getNextSequence("cameraId");

    const rtsp = `${protocol}://${username}:${password}@${ip}:${port}${rec}`;
    const rtsp1 = `${protocol}://${username}:${password}@${ip}:${port}${preview}`;

    const newCamera = {
      id,
      name,
      ip,
      port,
      username,
      password,
      SerialNumber,
      FirmwareVersion,
      rtsp,
      rtsp1,
      account: req.session.user.username,
    };

    await Camera.create(newCamera);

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
  body("name").custom(async (value, { req }) => {
    const duplicate = await Camera.findOne({
      name: value,
      account: req.session.user.username,
      _id: { $ne: req.body._id },
    });

    if (duplicate) {
      throw new Error("Nama kamera sudah ada");
    }

    return true;
  }),

  body("ip").custom(async (value, { req }) => {
    const duplicate = await Camera.findOne({
      ip: value,
      account: req.session.user.username,
      _id: { $ne: req.body._id },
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
    const camera = await Camera.findOne({
      name: req.params.name,
      account: req.session.user.username,
    });

    if (!camera) {
      return res.status(404).send("Camera not found");
    }

    res.render("edit-camera.ejs", {
      layout: "layouts/admin-layouts.ejs",
      title: "Edit Data Camera",
      camera,
    });
  } catch (error) {
    console.error(error);
    res.status(500).send("Gagal membuka halaman edit kamera");
  }
};

// PROSES UPDATE KAMERA
export const updateCamera = async (req, res) => {
  try {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.render("edit-camera.ejs", {
        title: "Form Edit Data Camera",
        layout: "layouts/admin-layouts.ejs",
        errors: errors.array(),
        camera: req.body,
      });
    }

    const { name, ip, port, username, password, ip_esp } = req.body;

    const rtsp1 = `rtsp://${username}:${password}@${ip}:${port}/tcp/av0_1`;
    const rtsp = `rtsp://${username}:${password}@${ip}:${port}/tcp/av0_0`;

    const camera = await Camera.findOneAndUpdate(
      {
        _id: req.body._id,
        account: req.session.user.username,
      },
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

    if (!camera) {
      req.flash("error", "Kamera tidak ditemukan");
      return res.redirect("/list");
    }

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
    const id = req.params.id;

    const result = await Camera.deleteOne({
      id: id,
      account: req.session.user.username,
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Camera not found",
      });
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

export const cameraDetail = async (req, res) => {
  try {
    const camera = await Camera.findOne({
      id: req.params.id,
      account: req.session.user.username,
    });

    if (!camera) {
      req.flash("msg", "Data kamera tidak ditemukan.");
      return res.redirect("/camera");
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
  const username = req.session.user?.username;

  if (!username) {
    return res.status(401).send("Unauthorized");
  }

  const currentScan = scanStatus.get(username);

  // Cegah scan bersamaan pada akun yang sama
  if (currentScan?.scanning) {
    return res.json({
      status: "busy",
      progress: currentScan.progress,
    });
  }

  scanStatus.set(username, {
    scanning: true,
    progress: 0,
    message: "Memulai scan kamera ONVIF...",
  });

  console.log(`🔍 Memulai scan kamera ONVIF: ${username}`);

  // Kredensial default ONVIF
  const onvifUsername = "";
  const onvifPassword = "";

  let savedCount = 0;

  try {
    // AMBIL KAMERA YANG SUDAH TERDAFTAR
    const existingCameras = await Camera.find({
      account: username,
    });

    // Simpan IP kamera yang sudah ada
    const existingIPs = new Set(existingCameras.map((camera) => camera.ip));

    // SCAN DEVICE ONVIF
    const devices = await new Promise((resolve) => {
      let finished = false;
      const foundDevices = [];

      const finish = (devicesFound) => {
        if (finished) return;

        finished = true;
        clearTimeout(timer);

        resolve(devicesFound);
      };

      const timer = setTimeout(() => {
        console.log("⏱️ Timeout scan ONVIF 30 detik");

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
          console.warn("⚠️ ONVIF Probe Error:", err.message);

          finish(foundDevices);
        });
    });

    console.log(`📸 Ditemukan ${devices.length} perangkat`);

    // UPDATE PROGRESS
    const totalDevices = devices.length;

    scanStatus.set(username, {
      scanning: true,
      progress: 10,
      message: `Ditemukan ${totalDevices} perangkat. Memproses kamera...`,
    });

    // PROSES SETIAP KAMERA
    for (let i = 0; i < devices.length; i++) {
      const cam = devices[i];

      try {
        if (!cam.xaddrs || cam.xaddrs.length === 0) {
          continue;
        }

        // Ambil IP kamera
        let ipAddress = "unknown";

        try {
          const parsed = new URL(cam.xaddrs[0]);
          ipAddress = parsed.hostname;
        } catch {
          continue;
        }

        // CEK DUPLIKAT IP
        if (existingIPs.has(ipAddress)) {
          console.log(`⚠️ Kamera sudah terdaftar: ${ipAddress}`);
          continue;
        }

        // INIT ONVIF DEVICE
        const device = new onvif.OnvifDevice({
          xaddr: cam.xaddrs[0],
          user: onvifUsername,
          pass: onvifPassword,
        });

        await device.init();

        const info = device.getInformation();

        // AMBIL PROFILE CAMERA
        const profilesResponse = await device.services.media.getProfiles();

        const profiles = profilesResponse.data.GetProfilesResponse.Profiles;

        if (!profiles || profiles.length === 0) {
          console.warn(`⚠️ Profile tidak ditemukan: ${ipAddress}`);
          continue;
        }

        // Profile pertama untuk recording
        const profileToken1 = profiles[0].$?.token;

        // Profile kedua untuk preview, jika tersedia
        const profileToken2 = profiles[1]?.$?.token || profiles[0].$?.token;

        // AMBIL RTSP RECORD
        const uriResponse1 = await device.services.media.getStreamUri({
          ProfileToken: profileToken1,
          Protocol: "RTSP",
        });

        // AMBIL RTSP PREVIEW
        const uriResponse2 = await device.services.media.getStreamUri({
          ProfileToken: profileToken2,
          Protocol: "RTSP",
        });

        const uri = uriResponse1.data.GetStreamUriResponse.MediaUri.Uri;
        const uri1 = uriResponse2.data.GetStreamUriResponse.MediaUri.Uri;

        console.log("RTSP RECORD:", uri);
        console.log("RTSP PREVIEW:", uri1);

        // PARSE RTSP
        const parsed1 = new URL(uri);
        const parsed2 = new URL(uri1);

        const port = parsed1.port || "554";
        const rec = parsed1.pathname;
        const stream = parsed2.pathname;

        // BUAT RTSP URL
        const rtspRecord = `rtsp://${onvifUsername}:${onvifPassword}@${ipAddress}:${port}${rec}`;
        const rtspPreview = `rtsp://${onvifUsername}:${onvifPassword}@${ipAddress}:${port}${stream}`;

        // SIMPAN DATABASE
        const cameraId = await getNextSequence("cameraId");

        await Camera.create({
          id: cameraId,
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
          account: username,
        });

        // Tandai IP sudah terdaftar
        existingIPs.add(ipAddress);

        savedCount++;

        console.log(`✅ Kamera berhasil disimpan: ${ipAddress}`);
      } catch (error) {
        console.warn(
          `⚠️ Gagal memproses kamera ${cam.name || "Unknown"}:`,
          error.message,
        );
      }

      // UPDATE PROGRESS
      const progress =
        totalDevices > 0 ? 10 + Math.round(((i + 1) / totalDevices) * 80) : 90;

      scanStatus.set(username, {
        scanning: true,
        progress,
        message: `Memproses kamera ${i + 1} dari ${totalDevices}`,
      });
    }

    // RELOAD MEDIAMTX DAN FFMPEG
    if (savedCount > 0) {
      await restartMediaMTX();
      await reloadFFmpeg();
    }

    // SELESAI SCAN
    scanStatus.set(username, {
      scanning: false,
      progress: 100,
      message: `Scan selesai. ${savedCount} kamera baru berhasil ditemukan.`,
    });

    req.flash(
      "msg",
      `Scan Complete, ditemukan ${devices.length} perangkat, ${savedCount} kamera baru berhasil disimpan.`,
    );

    const cameras = await Camera.find({
      account: username,
    });

    return res.render("camera.ejs", {
      layout: "layouts/admin-layouts.ejs",
      title: "List Camera",
      msg: req.flash("msg"),
      error: req.flash("error"),
      cameras,
      user: username,
    });
  } catch (error) {
    console.error("❌ ERROR SCAN:", error);

    scanStatus.set(username, {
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
  const username = req.session.user?.username;

  if (!username) {
    return res.status(401).json({
      error: "Unauthorized",
    });
  }

  const status = scanStatus.get(username);

  if (!status) {
    return res.json({
      scanning: false,
      progress: 0,
      message: "Belum ada proses scan.",
    });
  }

  return res.json(status);
};
