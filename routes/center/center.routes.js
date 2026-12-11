import { Router } from "express";
import {
  getCurrentCenter,
  registerCenter,
  getCenterDashboard,
  getCenterProfile,
  getCenterSettings,
  updateCenterProfile,
  updateCenterSettings,
  createBranch,
  getCenterBranches,
  getBranchById,
  updateBranch,
  deleteBranch,
  updateBranchStatus,
  getAllCenters,
  getCenterById,
  getCenterServices,
} from "../../controllers/center/center.controller.js";
import { requireOwnedCenter } from "../../middlewares/centerAccess.middleware.js";

const router = Router();

// Customer / public browsing routes (must stay ABOVE requireOwnedCenter)
router.get("/", getAllCenters);
router.get("/current", getCurrentCenter);
router.post("/register", registerCenter);
router.get("/:centerId", getCenterById);
router.get("/:centerId/services", getCenterServices);

// Center-owner protected routes
router.use("/:centerId", requireOwnedCenter);

router.get("/:centerId/dashboard", getCenterDashboard);
router.get("/:centerId/profile", getCenterProfile);
router.get("/:centerId/settings", getCenterSettings);
router.put("/:centerId/profile", updateCenterProfile);
router.patch("/:centerId/profile", updateCenterProfile);
router.put("/:centerId/settings", updateCenterSettings);
router.patch("/:centerId/settings", updateCenterSettings);

router.post("/:centerId/branches", createBranch);
router.get("/:centerId/branches", getCenterBranches);
router.get("/:centerId/branches/:branchId", getBranchById);
router.put("/:centerId/branches/:branchId", updateBranch);
router.patch("/:centerId/branches/:branchId", updateBranch);
router.patch("/:centerId/branches/:branchId/status", updateBranchStatus);
router.delete("/:centerId/branches/:branchId", deleteBranch);

export default router;
