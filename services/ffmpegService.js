import { spawn } from "child_process";
import { WebSocketServer } from "ws";

import Camera from "../model/cameras.js";
import Group from "../model/groups.js";

// Penyimpanan FFmpeg dan WebSocket setiap kamera
const ffmpegMap = new Map();
const wssMap = new Map();

// Ambil ID kamera secara konsisten
function getCameraId(cam) {
  return String(cam._id ?? cam.id);
}

// ==================================================
// START PIPELINE 1 KAMERA
// ==================================================

export function startCameraPipeline(cam) {
  const camId = getCameraId(cam);

  // Jika pipeline sudah berjalan, jangan dibuat ulang
  if (ffmpegMap.has(camId)) {
    return;
  }

  if (!cam.rtsp1) {
    console.log(`⚠️ RTSP kamera ${camId} tidak tersedia`);
    return;
  }

  // WebSocket khusus kamera
  const wss = new WebSocketServer({
    noServer: true,
  });

  wssMap.set(camId, wss);

  wss.on("connection", (ws) => {
    console.log(`🔌 Client terhubung ke kamera ${camId}`);

    ws.on("close", () => {
      console.log(`🔌 Client terputus dari kamera ${camId}`);
    });
  });

  // Argument FFmpeg
  const args = [
    "-rtsp_transport",
    "tcp",
    "-fflags",
    "nobuffer",
    "-flags",
    "low_delay",
    "-i",
    cam.rtsp1,
    "-an",
    "-f",
    "mjpeg",
    "-q:v",
    "5",
    "-r",
    "15",
    "-",
  ];

  console.log(`🎞️ Start FFmpeg kamera ${camId}`);

  const ff = spawn("ffmpeg", args, {
    stdio: ["ignore", "pipe", "pipe"],
  });

  ffmpegMap.set(camId, ff);

  // Error FFmpeg
  ff.on("error", (err) => {
    console.error(`❌ FFmpeg ${camId}:`, err.message);

    if (ffmpegMap.get(camId) === ff) {
      ffmpegMap.delete(camId);
    }
  });

  // Output error FFmpeg
  ff.stderr.on("data", (data) => {
    const message = data.toString().trim();

    if (message && !message.includes("frame=")) {
      console.log(`[FFmpeg ${camId}] ${message}`);
    }
  });

  // FFmpeg berhenti
  ff.on("close", (code) => {
    console.log(`⛔ FFmpeg kamera ${camId} berhenti. Code: ${code}`);

    // Jangan menghapus proses baru jika proses lama baru saja berhenti
    if (ffmpegMap.get(camId) === ff) {
      ffmpegMap.delete(camId);
    }
  });

  // Kirim frame ke client kamera terkait
  ff.stdout.on("data", (chunk) => {
    wss.clients.forEach((client) => {
      if (client.readyState === 1) {
        try {
          client.send(chunk);
        } catch (err) {
          console.error("WebSocket send error:", err.message);
        }
      }
    });
  });
}

// ==================================================
// STOP PIPELINE 1 KAMERA
// ==================================================

export function stopCameraPipeline(camId) {
  camId = String(camId);

  const ff = ffmpegMap.get(camId);
  const wss = wssMap.get(camId);

  if (ff) {
    console.log(`⛔ Stop FFmpeg kamera ${camId}`);

    ff.kill("SIGTERM");
    ffmpegMap.delete(camId);
  }

  if (wss) {
    // Tutup semua client
    wss.clients.forEach((client) => {
      client.terminate();
    });

    wss.close();
    wssMap.delete(camId);
  }
}

// ==================================================
// START SEMUA KAMERA
// ==================================================

export async function startAllCameraPipelines() {
  const cameras = await Camera.find().sort({ id: 1 });

  for (const cam of cameras) {
    startCameraPipeline(cam);
  }

  console.log(`✅ ${cameras.length} kamera berhasil diproses`);

  return cameras.length;
}

// RELOAD SEMUA KAMERA
export async function reloadFFmpeg() {
  console.log("♻️ Reloading semua FFmpeg pipelines...");

  // Hentikan seluruh pipeline
  for (const camId of [...ffmpegMap.keys()]) {
    stopCameraPipeline(camId);
  }

  // Ambil kamera terbaru
  const cameras = await Camera.find().sort({ id: 1 });

  // Jalankan kembali
  for (const cam of cameras) {
    startCameraPipeline(cam);
  }

  console.log("✅ Semua kamera berhasil di-reload");

  return cameras.length;
}

// RELOAD KAMERA BERDASARKAN GROUP
export async function reloadFFmpegByGroup(groupId) {
  console.log(`♻️ Reload FFmpeg Group: ${groupId}`);

  const group = await Group.findById(groupId).populate("cameras");

  if (!group) {
    console.log("❌ Group tidak ditemukan");
    return false;
  }

  // Stop pipeline kamera dalam grup
  for (const cam of group.cameras) {
    const camId = getCameraId(cam);

    stopCameraPipeline(camId);
  }

  // Start kembali pipeline kamera dalam grup
  for (const cam of group.cameras) {
    startCameraPipeline(cam);

    console.log(`✅ Pipeline started: ${getCameraId(cam)}`);
  }

  return true;
}

// AMBIL WEBSOCKET KAMERA
export function getCameraWss(camId) {
  return wssMap.get(String(camId));
}

// STATUS PIPELINE
export function getFFmpegStatus() {
  return [...ffmpegMap.keys()];
}
