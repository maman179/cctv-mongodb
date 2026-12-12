import express from "express";

import {
  addStreamingPage,
  saveStreaming,
  deleteStreaming,
  viewStreaming,
  getCamerasByStream,
  previewStream,
} from "../controllers/streamingController.js";

import {
  addGroupForm,
  saveGroup,
  deleteGroupFromStreaming,
  viewGroup,
  removeCameraFromGroup,
  addCameraToGroup,
} from "../controllers/groupController.js";

import { authRequired } from "../middleware/authMiddleware.js";

const router = express.Router();

// STREAMING
router.get("/add-streaming", authRequired, addStreamingPage);

router.post("/save-streaming", authRequired, saveStreaming);

router.delete("/stream/:id", authRequired, deleteStreaming);

router.get("/view/:id", authRequired, viewStreaming);

// GROUP

router.get("/stream/:id/add-group", authRequired, addGroupForm);

router.post("/stream/:id/add-group", authRequired, saveGroup);

router.post("/group/:groupId/camera/add", authRequired, addCameraToGroup);

router.post(
  "/view/group/delete/:streamId",
  authRequired,
  deleteGroupFromStreaming,
);

router.get("/group/:id", authRequired, viewGroup);

router.post(
  "/group/:groupId/camera/delete",
  authRequired,
  removeCameraFromGroup,
);

// PREVIEW
router.get("/stream/:streamId/preview", authRequired, previewStream);

// API CAMERA
router.get("/api/stream/:streamId/cameras", authRequired, getCamerasByStream);

export default router;
