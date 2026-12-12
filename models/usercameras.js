import mongoose from "mongoose";

const userCameraSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "users",
      required: true,
    },
    cameraId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "cameras",
      required: true,
    },
  },
  { timestamps: true, collection: "usercameras" },
);

userCameraSchema.index({ userId: 1, cameraId: 1 }, { unique: true });

export default mongoose.model("usercameras", userCameraSchema);
