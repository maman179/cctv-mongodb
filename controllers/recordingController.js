import { spawn } from "child_process";
import path from "path";

import Camera from "../models/cameras.js";
import getUserRecordFolder from "../helpers/getUserRecordFolder.js";

// ======================================
// KONFIGURASI MEDIAMTX
// ======================================

// Sesuaikan dengan alamat RTSP MediaMTX yang digunakan server.js
const RTSP = process.env.RTSP_URL || "rtsp://127.0.0.1:8554";

// Penyimpanan proses recording
const recordMap = new Map();

// Key unik berdasarkan username dan ID kamera
const getRecordKey = (username, cameraId) => {
  return `${username}:${cameraId}`;
};

// ======================================
// START RECORDING
// ======================================
export const startRecording = async (req, res) => {
  try {
    const user = req.session.user;

    if (!user) {
      return res.status(401).send("Unauthorized");
    }

    const id = req.params.id;
    const username = user.username;

    // Cari kamera milik user
    const cam = await Camera.findOne({
      id,
      account: username,
    });

    if (!cam) {
      return res.status(404).send("Camera not found");
    }

    const recordKey = getRecordKey(username, id);

    // Periksa apakah kamera sedang merekam
    if (recordMap.has(recordKey)) {
      return res.status(400).send("Recording already running");
    }

    // Folder khusus user
    const userFolder = getUserRecordFolder(username);

    // Nama file recording
    const filename = `record_${id}_${Date.now()}.ts`;
    const filepath = path.join(userFolder, filename);

    const args = [
      "-rtsp_transport",
      "tcp",
      "-i",
      `${RTSP}/cam${id}`,
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-y",
      filepath,
    ];

    console.log(`🎥 Start recording ${cam.name} --> ${username}/${filename}`);

    const rec = spawn("ffmpeg", args, {
      stdio: ["pipe", "pipe", "pipe"],
    });

    const recObj = {
      proc: rec,
      file: filename,
      filepath,
      user: username,
      cameraId: id,
      stopping: false,
    };

    recordMap.set(recordKey, recObj);

    rec.stderr.on("data", (data) => {
      console.log("[FFmpeg Recording]", data.toString().trim());
    });

    rec.on("error", (err) => {
      console.error("FFmpeg Recording Error:", err);
      recordMap.delete(recordKey);
    });

    rec.on("close", (code, signal) => {
      console.log(
        `Recording ${cam.name} stopped (code=${code}, signal=${signal})`,
      );

      recordMap.delete(recordKey);
    });

    return res.json({
      success: true,
      message: "Sedang merekam...",
      file: filename,
    });
  } catch (error) {
    console.error("START RECORDING ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Gagal memulai recording",
    });
  }
};

// ======================================
// STOP RECORDING
// ======================================
export const stopRecording = async (req, res) => {
  try {
    const user = req.session.user;

    if (!user) {
      return res.status(401).send("Unauthorized");
    }

    const id = req.params.id;
    const username = user.username;

    const recordKey = getRecordKey(username, id);

    // Cari proses recording milik user
    const recObj = recordMap.get(recordKey);

    if (!recObj) {
      return res.status(400).send("Tidak ada proses rekaman");
    }

    if (recObj.stopping) {
      return res.status(400).send("Recording sedang dihentikan");
    }

    recObj.stopping = true;

    console.log(`🛑 Stop recording ${id} oleh ${username}`);

    const inputFile = recObj.filepath;
    const outputFile = inputFile.replace(/\.ts$/i, ".mp4");

    // Tunggu proses FFmpeg selesai
    recObj.proc.once("close", (code) => {
      console.log(`🎞️ Konversi ${inputFile} → ${outputFile}`);

      // Periksa hasil recording
      if (code !== 0) {
        recordMap.delete(recordKey);

        return res.status(500).json({
          success: false,
          message: "Proses recording gagal dihentikan dengan normal",
        });
      }

      // Konversi TS ke MP4
      const conv = spawn(
        "ffmpeg",
        [
          "-i",
          inputFile,
          "-c:v",
          "copy",
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          "-movflags",
          "+faststart",
          "-y",
          outputFile,
        ],
        {
          stdio: ["ignore", "pipe", "pipe"],
        },
      );

      conv.stderr.on("data", (data) => {
        console.log(`[Convert] ${data.toString().trim()}`);
      });

      conv.on("error", (err) => {
        console.error("CONVERT ERROR:", err);

        return res.status(500).json({
          success: false,
          message: "Gagal menjalankan konversi MP4",
        });
      });

      conv.on("close", (convertCode) => {
        recordMap.delete(recordKey);

        if (convertCode !== 0) {
          return res.status(500).json({
            success: false,
            message: "Konversi MP4 gagal",
          });
        }

        console.log(`✅ Konversi selesai: ${outputFile}`);

        return res.json({
          success: true,
          message: "Rekaman selesai dan sudah dikonversi ke MP4",
          file: path.basename(outputFile),
        });
      });
    });

    // Perintah berhenti FFmpeg
    try {
      recObj.proc.stdin.write("q");
    } catch (err) {
      console.error("FFmpeg stdin error:", err);

      recObj.proc.kill("SIGINT");
    }
  } catch (error) {
    console.error("STOP RECORDING ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Gagal menghentikan recording",
    });
  }
};
