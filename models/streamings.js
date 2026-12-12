import mongoose from "mongoose";

const streamingSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    location: { type: String, default: "" },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "users",
      required: true,
    },
  },
  { timestamps: true, collection: "streamings" },
);

export default mongoose.model("streamings", streamingSchema);
