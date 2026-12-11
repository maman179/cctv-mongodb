import Streaming from "../model/streamings.js";
import { restartMediaMTX } from "../services/mediamtxService.js";

// Controller Home
export const home = async (req, res) => {
  try {
    const streams = await Streaming.find({
      userId: req.session.user.id,
    }).populate({
      path: "groups",
      populate: {
        path: "cameras",
        select: "id name ip port account manufacturer model serialNumber",
      },
    });

    console.log("STREAMS:", streams);
    console.log("SESSION USER:", req.session.user);

    await restartMediaMTX();

    res.render("home.ejs", {
      layout: "layouts/admin-layouts.ejs",
      title: "Home",
      streams,
      user: req.session.user.username,
      msg1: req.flash("msg1"),
      msg2: req.flash("msg2"),
    });
  } catch (err) {
    console.error("ERROR HOME:", err);
    res.status(500).send("Internal server error");
  }
};
