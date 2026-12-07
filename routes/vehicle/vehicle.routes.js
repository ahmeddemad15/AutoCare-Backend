import { Router } from "express";
import {
  createVehicle,
  getMyVehicles,
  getVehicleById,
  updateVehicle,
  deleteVehicle,
  uploadVehicleImage,
} from "../../controllers/vehicle/vehicle.controller.js";
import { authMiddleware } from "../../middlewares/authentication.middleware.js";
import { authorizeMiddleware } from "../../middlewares/authorization.middleware.js";
import { uploadVehicleImageFile } from "../../middlewares/vehicleUpload.middleware.js";

const router = Router();

// Every vehicle route needs a logged-in car owner
router.use(authMiddleware, authorizeMiddleware("owner"));

router.post("/", createVehicle);
router.get("/", getMyVehicles);
router.get("/:vehicleId", getVehicleById);
router.put("/:vehicleId", updateVehicle);
router.patch("/:vehicleId", updateVehicle);
router.delete("/:vehicleId", deleteVehicle);
router.post("/:vehicleId/image", uploadVehicleImageFile, uploadVehicleImage);

export default router;
