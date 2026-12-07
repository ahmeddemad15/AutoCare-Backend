import { Router } from "express";
import { getSingleUser, updateProfile } from "../../controllers/user/user.controller.js";
import { authMiddleware } from "../../middlewares/authentication.middleware.js";

const router = Router();

router.use(authMiddleware);

router.patch("/me", updateProfile);
router.get("/:userId", getSingleUser);

export default router;
