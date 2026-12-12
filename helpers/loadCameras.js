import Camera from "../models/cameras.js";
import UserCamera from "../models/usercameras.js";

async function loadCameras() {
  try {
    const cameras = await UserCamera.find().populate("cameraId").lean();

    const result = cameras
      .filter((item) => item.cameraId)
      .map((item) => ({
        ...item.cameraId,
        userId: item.userId,
      }));

    console.log(`Berhasil memuat ${result.length} kamera`);

    return result;
  } catch (error) {
    console.error("Gagal load kamera:", error);
    throw error;
  }
}

export default loadCameras;
