import Camera from "../model/cameras.js";

async function loadCameras() {
  try {
    const cameras = await Camera.find();

    console.log(`📸 Berhasil memuat ${cameras.length} kamera`);

    return cameras;
  } catch (error) {
    console.error("❌ Gagal load kamera:", error);

    throw error;
  }
}

export default loadCameras;
