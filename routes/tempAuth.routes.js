// TODO: Temporary auth for local testing - remove before merging with Ahmed's auth
import { Router } from "express";
import { loginWithTempAuth } from "../controllers/tempAuth.controller.js";

const router = Router();

router.post("/login", loginWithTempAuth);

export default router;
