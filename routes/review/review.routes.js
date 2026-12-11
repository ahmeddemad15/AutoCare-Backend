import {
  getReviews,
  getReviewById,
  createReview,
  updateReview,
  deleteReview,
} from "../../controllers/review/review.controller.js";
import { Router } from "express";
import { authMiddleware } from "../../middlewares/authentication.middleware.js";
const router = Router();

router.get("/", getReviews);
router.get("/:id", getReviewById);
router.use(authMiddleware); //everything below needs login
router.post("/", createReview);
router.put("/:id", updateReview);
router.delete("/:id", deleteReview);

export default router;
