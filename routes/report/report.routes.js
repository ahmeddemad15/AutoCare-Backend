import { Router } from "express";
import { createReport, getAllReports, resolveReport } from "../../controllers/report/report.controller.js";
import { authMiddleware } from "../../middlewares/authentication.middleware.js";
import { authorizeMiddleware } from "../../middlewares/authorization.middleware.js";

const router = Router();

router.use(authMiddleware);

// Any logged-in user can report a service.
router.post("/", createReport);

// Only admins can read the list and resolve reports.
router.get("/", authorizeMiddleware("admin"), getAllReports);
router.patch("/:reportId/resolve", authorizeMiddleware("admin"), resolveReport);

export default router;
