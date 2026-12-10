import { Router } from "express";
import {
  createInvoice,
  getInvoiceByBooking,
  getCenterInvoices,
} from "../../controllers/invoice/invoice.controller.js";

const router = Router();

router.post("/", createInvoice);
router.get("/booking/:bookingId", getInvoiceByBooking);
router.get("/center/:centerId", getCenterInvoices);

export default router;
