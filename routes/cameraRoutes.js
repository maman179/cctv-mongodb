import express from "express";

import {
  cameraList,
  cameraDetail,
  addManualCameraForm,
  saveManualCamera,
  validateManualCamera,
  addScannedCameraForm,
  saveScannedCamera,
  validateScannedCamera,
  editCameraForm,
  updateCamera,
  validateUpdateCamera,
  deleteCamera,
  scanCamera,
  getScanProgress,
} from "../controllers/cameraController.js";

import { authRequired } from "../middleware/authMiddleware.js";

const router = express.Router();

// DAFTAR KAMERA
router.get("/", authRequired, cameraList);

// SCAN ONVIF
router.get("/scan", authRequired, scanCamera);
router.get("/scan/progress", authRequired, getScanProgress);

// TAMBAH KAMERA MANUAL
router.get("/camera/add-manual", authRequired, addManualCameraForm);

router.post(
  "/camera/add",
  authRequired,
  validateManualCamera,
  saveManualCamera,
);

// TAMBAH KAMERA VIA SCAN
router.get("/camera/add/:id", authRequired, addScannedCameraForm);

router.post("/camera", authRequired, validateScannedCamera, saveScannedCamera);

// EDIT KAMERA
router.get("/camera/edit/:id", authRequired, editCameraForm);

router.put("/camera/update", authRequired, validateUpdateCamera, updateCamera);

// DETAIL KAMERA
router.get("/camera/:id", authRequired, cameraDetail);

// HAPUS KAMERA
router.delete("/camera/:id", authRequired, deleteCamera);

export default router;
