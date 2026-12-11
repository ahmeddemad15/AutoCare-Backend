import {
  MaintenanceReminder,
  REMINDER_TYPES,
} from "../../models/reminder/reminder.model.js";
import { Vehicle } from "../../models/vehicle/vehicle.model.js";
import { readPagination } from "../../utils/pagination.js";

function parseDate(value) {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function handleError(res, error, fallbackMessage) {
  if (error?.name === "ValidationError") {
    return res
      .status(400)
      .json({ message: Object.values(error.errors)[0].message });
  }
  if (error?.name === "CastError") {
    return res.status(400).json({ message: "Invalid data sent." });
  }
  return res.status(500).json({ message: fallbackMessage });
}

export async function createReminder(req, res) {
  try {
    const { vehicleId, title, type, dueDate, notes } = req.body;

    if (!vehicleId) {
      return res.status(400).json({ message: "vehicleId is required." });
    }
    const due = parseDate(dueDate);
    if (!due) {
      return res.status(400).json({ message: "A valid dueDate is required." });
    }
    if (type !== undefined && !REMINDER_TYPES.includes(type)) {
      return res.status(400).json({
        message: `Type must be one of: ${REMINDER_TYPES.join(", ")}.`,
      });
    }

    // The car must belong to this user and not be removed
    const vehicle = await Vehicle.findOne({
      _id: { $eq: String(vehicleId) },
      owner: req.user._id,
      isActive: true,
    });
    if (!vehicle) {
      return res.status(404).json({ message: "Vehicle not found." });
    }

    const reminder = await MaintenanceReminder.create({
      owner: req.user._id,
      vehicle: vehicle._id,
      title,
      type,
      dueDate: due,
      notes,
    });
    return res.status(201).json({ reminder });
  } catch (error) {
    return handleError(res, error, "Could not create the reminder.");
  }
}

// Query: status (pending | completed), vehicleId, page, limit
export async function getMyReminders(req, res) {
  try {
    const filter = { owner: req.user._id };

    const { status, vehicleId } = req.query;
    if (status !== undefined) {
      if (status !== "pending" && status !== "completed") {
        return res
          .status(400)
          .json({ message: "Status must be pending or completed." });
      }
      filter.status = { $eq: String(status) };
    }
    if (vehicleId !== undefined) filter.vehicle = { $eq: String(vehicleId) };

    const { page, limit, skip } = readPagination(req.query);
    const [reminders, total] = await Promise.all([
      MaintenanceReminder.find(filter)
        .sort({ dueDate: 1 })
        .skip(skip)
        .limit(limit),
      MaintenanceReminder.countDocuments(filter),
    ]);

    return res.json({
      reminders,
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  } catch (error) {
    return handleError(res, error, "Could not load reminders.");
  }
}

// You can change: title, type, dueDate, notes. The car cannot be changed.
export async function updateReminder(req, res) {
  try {
    const reminder = await MaintenanceReminder.findOne({
      _id: req.params.reminderId,
      owner: req.user._id,
    });
    if (!reminder) {
      return res.status(404).json({ message: "Reminder not found." });
    }
    if (reminder.status === "completed") {
      return res
        .status(400)
        .json({ message: "A completed reminder cannot be edited." });
    }

    const { title, type, dueDate, notes } = req.body;

    if (title !== undefined) reminder.title = title;
    if (notes !== undefined) reminder.notes = notes;
    if (type !== undefined) {
      if (!REMINDER_TYPES.includes(type)) {
        return res.status(400).json({
          message: `Type must be one of: ${REMINDER_TYPES.join(", ")}.`,
        });
      }
      reminder.type = type;
    }
    if (dueDate !== undefined) {
      const due = parseDate(dueDate);
      if (!due) return res.status(400).json({ message: "Invalid dueDate." });
      reminder.dueDate = due;
    }

    await reminder.save();
    return res.json({ reminder });
  } catch (error) {
    return handleError(res, error, "Could not update the reminder.");
  }
}

export async function deleteReminder(req, res) {
  try {
    const reminder = await MaintenanceReminder.findOneAndDelete({
      _id: req.params.reminderId,
      owner: req.user._id,
    });
    if (!reminder) {
      return res.status(404).json({ message: "Reminder not found." });
    }
    return res.json({ message: "Reminder deleted." });
  } catch (error) {
    return handleError(res, error, "Could not delete the reminder.");
  }
}

export async function completeReminder(req, res) {
  try {
    const reminder = await MaintenanceReminder.findOne({
      _id: req.params.reminderId,
      owner: req.user._id,
    });
    if (!reminder) {
      return res.status(404).json({ message: "Reminder not found." });
    }
    if (reminder.status === "completed") {
      return res
        .status(400)
        .json({ message: "Reminder is already completed." });
    }

    reminder.status = "completed";
    reminder.completedAt = new Date();
    await reminder.save();
    return res.json({ reminder });
  } catch (error) {
    return handleError(res, error, "Could not complete the reminder.");
  }
}
export async function getReminderById(req, res) {
  try {
    const reminder = await MaintenanceReminder.findOne({
      _id: req.params.reminderId,
      owner: req.user._id,
    });
    if (!reminder) {
      return res.status(404).json({ message: "Reminder not found." });
    }
    return res.json({ reminder });
  } catch (error) {
    return handleError(res, error, "Could not load the reminder.");
  }
}
