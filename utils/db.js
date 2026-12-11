import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";

// // Lokasi file .env
dotenv.config({
  path: path.join(process.cwd(), ".env"),
});

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log("✅ MongoDB connected successfully!");
  } catch (err) {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1); // hentikan server jika gagal
  }
};

export default connectDB;
