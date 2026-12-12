import mongoose from "mongoose";

const groupSchema = new mongoose.Schema(
  {
    groupname: { type: String, required: true },
    streamingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "streamings",
      required: true,
    },
  },
  { timestamps: true, collection: "groups" },
);

export default mongoose.model("groups", groupSchema);
