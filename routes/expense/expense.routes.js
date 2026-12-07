import { Router } from "express";
import {
  createExpense,
  getMyExpenses,
  getExpenseById,
  getExpensesByVehicle,
  getExpenseStatistics,
  getExpenseCategoriesBreakdown,
} from "../../controllers/expense/expense.controller.js";
import { authMiddleware } from "../../middlewares/authentication.middleware.js";
import { authorizeMiddleware } from "../../middlewares/authorization.middleware.js";

const router = Router();

router.use(authMiddleware, authorizeMiddleware("owner"));

router.post("/", createExpense);
router.get("/", getMyExpenses);

// These fixed paths must come BEFORE "/:expenseId", or Express reads them as an id
router.get("/statistics", getExpenseStatistics);
router.get("/categories-breakdown", getExpenseCategoriesBreakdown);
router.get("/vehicle/:vehicleId", getExpensesByVehicle);

router.get("/:expenseId", getExpenseById);

// No PUT or DELETE on purpose: the expense ledger is read-only

export default router;
