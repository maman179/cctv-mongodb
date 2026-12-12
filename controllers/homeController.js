import Streaming from "../models/streamings.js";
import Group from "../models/groups.js";
import GroupDetail from "../models/groupdetails.js";
import UserCamera from "../models/usercameras.js";

// CONTROLLER HOME
export const home = async (req, res) => {
  try {
    const userId = req.session.user.id;

    // 1. Ambil seluruh streaming milik user
    const streams = await Streaming.find({
      userId,
    }).lean();

    // 2. Ambil seluruh group dari streaming tersebut
    const streamIds = streams.map((stream) => stream._id);

    const groups = await Group.find({
      streamingId: { $in: streamIds },
    }).lean();

    // 3. Ambil seluruh ID group
    const groupIds = groups.map((group) => group._id);

    // 4. Ambil detail kamera dalam group
    const groupDetails = await GroupDetail.find({
      groupId: { $in: groupIds },
    })
      .populate({
        path: "cameraId",
        select:
          "name ip port manufacturer model serialNumber firmwareVersion rtsp rtsp1 ip_esp",
      })
      .lean();

    // 5. Ambil daftar kamera yang benar-benar dimiliki user
    const userCameras = await UserCamera.find({
      userId,
    }).select("cameraId");

    const ownedCameraIds = new Set(
      userCameras.map((item) => item.cameraId.toString()),
    );

    // 6. Susun data streaming -> groups -> cameras
    const result = streams.map((stream) => {
      const streamGroups = groups
        .filter(
          (group) => group.streamingId.toString() === stream._id.toString(),
        )
        .map((group) => {
          const cameras = groupDetails
            .filter(
              (detail) => detail.groupId.toString() === group._id.toString(),
            )
            .map((detail) => detail.cameraId)
            .filter(
              (camera) => camera && ownedCameraIds.has(camera._id.toString()),
            );

          return {
            ...group,

            // Alias untuk kompatibilitas dengan EJS lama
            name: group.groupname,
            cameras,
          };
        });

      return {
        ...stream,
        groups: streamGroups,
      };
    });

    console.log("STREAMS:", result);
    console.log("SESSION USER:", req.session.user);

    // Jangan restart MediaMTX ketika halaman Home dibuka.
    // Pipeline streaming dikelola oleh service tersendiri.

    res.render("home.ejs", {
      layout: "layouts/admin-layouts.ejs",
      title: "Home",
      streams: result,
      user: req.session.user.username,
      msg1: req.flash("msg1"),
      msg2: req.flash("msg2"),
    });
  } catch (err) {
    console.error("ERROR HOME:", err);
    res.status(500).send("Internal server error");
  }
};
