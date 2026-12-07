import { Router } from "express";
import {
  createService,
  getAllServices,
  getActiveServices,
  getServiceById,
  updateService,
  deleteService,
  updateServiceStatus,
} from "../../controllers/service/service.controller.js";
import { uploadServiceImage } from "../../middlewares/upload.middleware.js";
import { authMiddleware } from "../../middlewares/authentication.middleware.js";
import { authorizeMiddleware } from "../../middlewares/authorization.middleware.js";

const router = Router();

// Public: what the front end shows to visitors.
router.get("/active", getActiveServices);
router.get("/:serviceId", getServiceById);

// Everything below needs an admin token.
router.use(authMiddleware, authorizeMiddleware("admin"));

router.get("/", getAllServices);
router.post("/", uploadServiceImage, createService);
router.put("/:serviceId", uploadServiceImage, updateService);
router.patch("/:serviceId", uploadServiceImage, updateService);
router.patch("/:serviceId/status", updateServiceStatus);
router.delete("/:serviceId", deleteService);

export default router;
