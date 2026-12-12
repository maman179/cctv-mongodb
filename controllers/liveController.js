import Camera from "../models/cameras.js";

// Halaman Live Streaming
export const live = async (req, res) => {
  try {
    const cameras = await Camera.find({
      account: req.session.user.username,
    });

    res.render("index.ejs", {
      layout: "layouts/main-layouts.ejs",
      title: "Live Streaming",
      cameras,
      user: req.session.user.username,
    });
  } catch (err) {
    console.error("ERROR LIVE:", err);
    res.status(500).send("Internal server error");
  }
};
