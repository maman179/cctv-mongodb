import { spawn } from "child_process";
import path from "path";
import Camera from "../model/cameras.js";
import { getUserRecordFolder } from "../helpers/recordStorage.js";
const recordMap = new Map();

const userFolder = getUserRecordFolder(user.username);

const filename = `record_${id}_${Date.now()}.ts`;

const filepath = path.join(userFolder, filename);

export async function startRecording(id, user) {
  // Cari kamera milik user yang sedang login
  const cam = await Camera.findOne({
    id: id,
    account: user.username,
  });

  if (!cam) {
    throw new Error("Camera not found");
  }

  if (recordMap.has(id)) {
    throw new Error("Recording already running");
  }

  // Folder khusus user
  const userFolder = getUserRecordFolder(user.username);

  // Nama file recording
  const filename = `record_${id}_${Date.now()}.ts`;
  const filepath = path.join(userFolder, filename);

  const args = [
    "-rtsp_transport",
    "tcp",
    "-i",
    `${process.env.RTSP}/cam${id}`,
    "-c:v",
    "copy",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-y",
    filepath,
  ];

  console.log(
    `🎥 Start recording ${cam.name} --> ${user.username}/${filename}`,
  );

  const rec = spawn("ffmpeg", args, {
    stdio: ["pipe", "pipe", "pipe"],
  });

  recordMap.set(String(id), {
    proc: rec,
    file: filename,
    filepath,
    user: user.username,
  });

  rec.stderr.on("data", (d) => {
    console.log("[ffmpeg]", d.toString());
  });

  rec.on("error", (err) => {
    console.error("FFmpeg recording error:", err);
    recordMap.delete(String(id));
  });

  rec.on("close", (code, sig) => {
    console.log(`Recording ${cam.name} stopped (code=${code}, sig=${sig})`);

    recordMap.delete(String(id));
  });

  return {
    message: "Sedang merekam...",
    file: filename,
  };
}
