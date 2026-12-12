import mongoose from "mongoose";

const cameraSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    ip: { type: String, required: true },
    port: { type: Number, default: 80 },
    username: { type: String, default: "" },
    password: { type: String, default: "" },
    rtsp: { type: String, default: "" },
    rtsp1: { type: String, default: "" },
    manufacturer: { type: String, default: "" },
    model: { type: String, default: "" },
    firmwareVersion: { type: String, default: "" },
    serialNumber: { type: String, default: "" },
    ip_esp: { type: String, default: "" },
  },
  { timestamps: true, collection: "cameras" },
);

export default mongoose.model("cameras", cameraSchema);
