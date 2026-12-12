import { spawn } from "child_process";
import fs from "fs";
import path from "path";

import Camera from "../models/cameras.js";

let mediamtxProcess = null;

// LOKASI PROJECT
const BASE_DIR = process.cwd();
const CONFIG_PATH = path.join(BASE_DIR, "app", "mediamtx.yml");
const MEDIAMTX_PATH = path.join(BASE_DIR, "mediamtx.exe");

// GENERATE KONFIGURASI MEDIAMTX
export async function generateMediaMTX() {
  try {
    const cams = await Camera.find().lean();

    let config = `webrtc: yes
webrtcAddress: :8889

paths:
`;

    cams.forEach((cam) => {
      const id = `cam${cam._id}`;

      if (!cam.rtsp) {
        console.log(`RTSP kamera ${cam._id} tidak tersedia`);
        return;
      }

      config += `
  ${id}:
    source: "${cam.rtsp}"
    sourceProtocol: tcp
    sourceOnDemand: no
    sourceOnDemandCloseAfter: 5s
    sourceOnDemandStartTimeout: 10s
`;
    });

    // Pastikan folder app tersedia
    fs.mkdirSync(path.dirname(CONFIG_PATH), {
      recursive: true,
    });

    fs.writeFileSync(CONFIG_PATH, config, "utf8");

    console.log(`Berhasil generate MediaMTX: ${cams.length} kamera`);
    console.log("Config:", CONFIG_PATH);

    return cams.length;
  } catch (error) {
    console.error("Gagal generate MediaMTX:", error);
    throw error;
  }
}

// START MEDIAMTX
export function startMediaMTX() {
  if (mediamtxProcess && mediamtxProcess.exitCode === null) {
    console.log("MediaMTX already running");
    return;
  }

  if (!fs.existsSync(MEDIAMTX_PATH)) {
    console.error("MediaMTX executable tidak ditemukan:", MEDIAMTX_PATH);
    return;
  }

  if (!fs.existsSync(CONFIG_PATH)) {
    console.error("MediaMTX config tidak ditemukan:", CONFIG_PATH);
    return;
  }

  mediamtxProcess = spawn(MEDIAMTX_PATH, [CONFIG_PATH], {
    cwd: BASE_DIR,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });

  mediamtxProcess.stdout.on("data", (data) => {
    console.log("[MediaMTX]", data.toString());
  });

  mediamtxProcess.stderr.on("data", (data) => {
    console.log("[MediaMTX ERROR]", data.toString());
  });

  mediamtxProcess.on("error", (error) => {
    console.error("MediaMTX spawn error:", error);
    mediamtxProcess = null;
  });

  mediamtxProcess.on("exit", (code) => {
    console.log("MediaMTX stopped:", code);
    mediamtxProcess = null;
  });
}

// STOP MEDIAMTX
export async function stopMediaMTX() {
  if (!mediamtxProcess) return;

  const processToStop = mediamtxProcess;

  await new Promise((resolve) => {
    processToStop.once("exit", resolve);
    processToStop.kill();
  });

  mediamtxProcess = null;
}

// RESTART MEDIAMTX
export async function restartMediaMTX() {
  await stopMediaMTX();

  await generateMediaMTX();

  startMediaMTX();
}
