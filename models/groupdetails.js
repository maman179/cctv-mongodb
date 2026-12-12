import mongoose from "mongoose";

const groupDetailSchema = new mongoose.Schema(
  {
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "groups",
      required: true,
    },
    cameraId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "cameras",
      required: true,
    },
  },
  { timestamps: true, collection: "groupdetails" },
);

groupDetailSchema.index({ groupId: 1, cameraId: 1 }, { unique: true });

export default mongoose.model("groupdetails", groupDetailSchema);
