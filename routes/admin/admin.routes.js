import { Router } from "express";
import {
  approveCenterApplication,
  getAllCenters,
  getAllUsers,
  getPendingCenterApplications,
  getPlatformStats,
  declineCenterApplication,
  updateUserStatus,
} from "../../controllers/admin/admin.controller.js";
import { authMiddleware } from "../../middlewares/authentication.middleware.js";
import { authorizeMiddleware } from "../../middlewares/authorization.middleware.js";

const router = Router();

router.use(authMiddleware, authorizeMiddleware("admin"));

router.get("/stats", getPlatformStats);
router.get("/users", getAllUsers);
router.patch("/users/:userId/status", updateUserStatus);
router.get("/centers", getAllCenters);
router.get("/center-applications", getPendingCenterApplications);
router.patch("/center-applications/:applicationId/approve", approveCenterApplication);
router.patch("/center-applications/:applicationId/reject", declineCenterApplication);

export default router;
