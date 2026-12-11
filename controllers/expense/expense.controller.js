import mongoose from "mongoose";
import {
  Expense,
  EXPENSE_CATEGORIES,
} from "../../models/expense/expense.model.js";
import { Vehicle } from "../../models/vehicle/vehicle.model.js";

// Accepts only a plain 24-character hex string and returns an ObjectId (or null).
// Objects like { "$ne": "" } sent by a client are rejected here (NoSQL injection).
function toObjectId(value) {
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value)) return null;
  return new mongoose.Types.ObjectId(value);
}

function getOwnerObjectId(req) {
  return toObjectId(String(req.user?._id || req.user?.id || ""));
}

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

// Builds the MongoDB filter from the query string: ?vehicleId=&category=&from=&to=
// "owner" is always added, so a user can only ever see their own expenses.
// Every value is wrapped in $eq, so it can never be read as a query operator.
function buildFilter(req, ownerId) {
  const filter = { owner: { $eq: ownerId } };
  const { vehicleId, category, from, to } = req.query;

  if (vehicleId !== undefined) {
    const vehicleObjectId = toObjectId(vehicleId);
    if (!vehicleObjectId) return { error: "Invalid vehicle id." };
    filter.vehicle = { $eq: vehicleObjectId };
  }

  if (category !== undefined) {
    // The value comes from our own allowed list, never from the request itself
    const safeCategory = EXPENSE_CATEGORIES.find((item) => item === category);
    if (!safeCategory) {
      return {
        error: `Category must be one of: ${EXPENSE_CATEGORIES.join(", ")}.`,
      };
    }
    filter.category = { $eq: safeCategory };
  }

  if (from !== undefined || to !== undefined) {
    filter.date = {};
    if (from !== undefined) {
      const fromDate = parseDate(from);
      if (!fromDate) return { error: "Invalid 'from' date." };
      filter.date.$gte = fromDate;
    }
    if (to !== undefined) {
      const toDate = parseDate(to);
      if (!toDate) return { error: "Invalid 'to' date." };
      filter.date.$lte = toDate;
    }
  }

  return { filter };
}

function sumOf(totals) {
  const { totalAmount = 0, count = 0 } = totals[0] || {};
  return { count, totalAmount };
}

const TOTALS_STAGE = {
  $group: { _id: null, totalAmount: { $sum: "$amount" }, count: { $sum: 1 } },
};

export async function createExpense(req, res) {
  try {
    const ownerId = getOwnerObjectId(req);
    if (!ownerId) {
      return res.status(401).json({ message: "Authentication required." });
    }

    const { vehicleId, category, amount, date, description } = req.body;

    const vehicleObjectId = toObjectId(vehicleId);
    if (!vehicleObjectId) {
      return res
        .status(400)
        .json({ message: "A valid vehicleId is required." });
    }
    const expenseDate = parseDate(date);
    if (!expenseDate) {
      return res.status(400).json({ message: "A valid date is required." });
    }

    const vehicle = await Vehicle.findOne({
      _id: { $eq: vehicleObjectId },
      owner: { $eq: ownerId },
      isActive: true,
    });
    if (!vehicle) {
      return res.status(404).json({ message: "Vehicle not found." });
    }

    const expense = await Expense.create({
      owner: ownerId,
      vehicle: vehicle._id,
      vehicleLabel: vehicle.name,
      category,
      description,
      amount,
      date: expenseDate,
    });
    return res.status(201).json({ expense });
  } catch (error) {
    return handleError(res, error, "Could not record the expense.");
  }
}

// Query: vehicleId, category, from, to, page, limit
export async function getMyExpenses(req, res) {
  try {
    const ownerId = getOwnerObjectId(req);
    if (!ownerId) {
      return res.status(401).json({ message: "Authentication required." });
    }

    const { filter, error } = buildFilter(req, ownerId);
    if (error) return res.status(400).json({ message: error });

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 50),
    );

    const [expenses, totals] = await Promise.all([
      Expense.find(filter)
        .sort({ date: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Expense.aggregate([{ $match: filter }, TOTALS_STAGE]),
    ]);

    const summary = sumOf(totals);
    return res.json({
      expenses,
      summary,
      page,
      pages: Math.ceil(summary.count / limit),
    });
  } catch (error) {
    return handleError(res, error, "Could not load expenses.");
  }
}

export async function getExpenseById(req, res) {
  try {
    const ownerId = getOwnerObjectId(req);
    if (!ownerId) {
      return res.status(401).json({ message: "Authentication required." });
    }

    const expenseObjectId = toObjectId(req.params.expenseId);
    if (!expenseObjectId) {
      return res.status(400).json({ message: "Invalid expense id." });
    }

    const expense = await Expense.findOne({
      _id: { $eq: expenseObjectId },
      owner: { $eq: ownerId },
    });
    if (!expense) {
      return res.status(404).json({ message: "Expense not found." });
    }
    return res.json({ expense });
  } catch (error) {
    return handleError(res, error, "Could not load the expense.");
  }
}

// Works for removed cars too, because their expenses are never deleted
export async function getExpensesByVehicle(req, res) {
  try {
    const ownerId = getOwnerObjectId(req);
    if (!ownerId) {
      return res.status(401).json({ message: "Authentication required." });
    }

    const vehicleObjectId = toObjectId(req.params.vehicleId);
    if (!vehicleObjectId) {
      return res.status(400).json({ message: "Invalid vehicle id." });
    }

    const vehicle = await Vehicle.findOne({
      _id: { $eq: vehicleObjectId },
      owner: { $eq: ownerId },
    });
    if (!vehicle) {
      return res.status(404).json({ message: "Vehicle not found." });
    }

    const filter = {
      owner: { $eq: ownerId },
      vehicle: { $eq: vehicle._id },
    };
    const [expenses, totals] = await Promise.all([
      Expense.find(filter).sort({ date: -1, createdAt: -1 }),
      Expense.aggregate([{ $match: filter }, TOTALS_STAGE]),
    ]);

    return res.json({
      vehicle: {
        id: vehicle._id,
        name: vehicle.name,
        plate: vehicle.plate,
        isActive: vehicle.isActive,
      },
      expenses,
      summary: sumOf(totals),
    });
  } catch (error) {
    return handleError(res, error, "Could not load the vehicle expenses.");
  }
}

// Query (all optional): vehicleId, category, from, to
export async function getExpenseStatistics(req, res) {
  try {
    const ownerId = getOwnerObjectId(req);
    if (!ownerId) {
      return res.status(401).json({ message: "Authentication required." });
    }

    const { filter, error } = buildFilter(req, ownerId);
    if (error) return res.status(400).json({ message: error });

    const [result] = await Expense.aggregate([
      { $match: filter },
      {
        $facet: {
          overall: [
            {
              $group: {
                _id: null,
                totalAmount: { $sum: "$amount" },
                count: { $sum: 1 },
                averageAmount: { $avg: "$amount" },
                highestAmount: { $max: "$amount" },
              },
            },
          ],
          monthly: [
            {
              $group: {
                _id: { $dateToString: { format: "%Y-%m", date: "$date" } },
                total: { $sum: "$amount" },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
          perVehicle: [
            {
              $group: {
                _id: "$vehicle",
                vehicleLabel: { $first: "$vehicleLabel" },
                total: { $sum: "$amount" },
                count: { $sum: 1 },
              },
            },
            { $sort: { total: -1 } },
          ],
        },
      },
    ]);

    const overall = result.overall[0] || {};
    return res.json({
      totalAmount: overall.totalAmount || 0,
      count: overall.count || 0,
      averageAmount: Math.round((overall.averageAmount || 0) * 100) / 100,
      highestAmount: overall.highestAmount || 0,
      monthly: result.monthly.map(({ _id, total, count }) => ({
        month: _id,
        total,
        count,
      })),
      perVehicle: result.perVehicle.map(
        ({ _id, vehicleLabel, total, count }) => ({
          vehicleId: _id,
          vehicleLabel,
          total,
          count,
        }),
      ),
    });
  } catch (error) {
    return handleError(res, error, "Could not calculate expense statistics.");
  }
}

// Query (all optional): vehicleId, from, to
export async function getExpenseCategoriesBreakdown(req, res) {
  try {
    const ownerId = getOwnerObjectId(req);
    if (!ownerId) {
      return res.status(401).json({ message: "Authentication required." });
    }

    const { filter, error } = buildFilter(req, ownerId);
    if (error) return res.status(400).json({ message: error });

    const rows = await Expense.aggregate([
      { $match: filter },
      {
        $group: {
          _id: "$category",
          total: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
      { $sort: { total: -1 } },
    ]);

    const totalAmount = rows.reduce((sum, row) => sum + row.total, 0);
    const categories = rows.map((row) => ({
      category: row._id,
      total: row.total,
      count: row.count,
      percentage:
        totalAmount > 0 ? Math.round((row.total / totalAmount) * 100) : 0,
    }));

    return res.json({ totalAmount, categories });
  } catch (error) {
    return handleError(res, error, "Could not load the categories breakdown.");
  }
}
