import mongoose from "mongoose";
import { User } from "../../models/user/user.model.js";
import { ServiceCenter } from "../../models/center/center.model.js";
import { CenterApplication } from "../../models/centerApplication/centerApplication.model.js";
import { Booking } from "../../models/booking/booking.model.js";

const USER_ROLES = new Set(["owner", "center", "admin"]);
const USER_STATUSES = new Set(["active", "suspended"]);
const CENTER_STATUSES = new Set(["pending", "approved", "rejected", "suspended"]);

// Returns our own constant, never the raw query value, so filters can't carry operators.
function allowedValue(allowed, value) {
  return [...allowed].find((item) => item === value);
}

function invalidId(res, what) {
  return res.status(400).json({ message: `Invalid ${what} id.` });
}

export async function getAllUsers(req, res) {
  const filter = {};
  const role = allowedValue(USER_ROLES, req.query.role);
  const status = allowedValue(USER_STATUSES, req.query.status);
  if (role) filter.role = role;
  if (status) filter.status = status;

  try {
    const users = await User.find(filter).sort({ createdAt: -1 });
    return res.json({ users });
  } catch {
    return res.status(500).json({ message: "Could not load users." });
  }
}

export async function updateUserStatus(req, res) {
  const { userId } = req.params;
  const { status } = req.body || {};
  if (!mongoose.Types.ObjectId.isValid(userId)) return invalidId(res, "user");
  if (!USER_STATUSES.has(status)) {
    return res.status(400).json({ message: "Status must be active or suspended." });
  }
  if (userId === req.user._id) {
    return res.status(400).json({ message: "You cannot change your own status." });
  }

  try {
    const user = await User.findByIdAndUpdate(userId, { status }, { returnDocument: "after" });
    if (!user) return res.status(404).json({ message: "User not found." });
    return res.json({ user });
  } catch {
    return res.status(500).json({ message: "Could not update the user status." });
  }
}

export async function getAllCenters(req, res) {
  const status = allowedValue(CENTER_STATUSES, req.query.status);
  const filter = status ? { status } : {};

  try {
    const centers = await ServiceCenter.find(filter)
      .populate("owner", "name email phone status")
      .sort({ createdAt: -1 });
    return res.json({ centers });
  } catch {
    return res.status(500).json({ message: "Could not load service centers." });
  }
}

export async function getPendingCenterApplications(_req, res) {
  try {
    const applications = await CenterApplication.find({ status: "pending" })
      .populate("applicant", "name email phone")
      .sort({ createdAt: 1 });
    return res.json({ applications });
  } catch {
    return res.status(500).json({ message: "Could not load center applications." });
  }
}

async function findPendingApplication(req, res) {
  const { applicationId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(applicationId)) {
    invalidId(res, "application");
    return null;
  }
  const application = await CenterApplication.findById(applicationId).populate("applicant");
  if (!application) {
    res.status(404).json({ message: "Center application not found." });
    return null;
  }
  if (application.status !== "pending") {
    res.status(409).json({ message: `This application is already ${application.status}.` });
    return null;
  }
  if (!application.applicant) {
    res.status(409).json({ message: "The applicant account no longer exists." });
    return null;
  }
  return application;
}

export async function approveCenterApplication(req, res) {
  try {
    const application = await findPendingApplication(req, res);
    if (!application) return;
    const applicant = application.applicant;

    let center = await ServiceCenter.findOne({ owner: applicant._id });
    if (center) {
      center.status = "approved";
      await center.save();
    } else {
      center = await ServiceCenter.create({
        owner: applicant._id,
        name: application.centerName,
        email: applicant.email,
        phone: application.phone,
        address: application.address,
        status: "approved",
      });
    }

    applicant.role = "center";
    await applicant.save();

    application.status = "approved";
    application.center = center._id;
    application.reviewedBy = req.user._id;
    application.reviewedAt = new Date();
    await application.save();

    return res.json({ application, center });
  } catch (error) {
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Could not approve the application." });
  }
}

// Declining an application removes it from the database, so it disappears from
// the pending list and the "waiting for review" count drops by one.
export async function declineCenterApplication(req, res) {
  try {
    const application = await findPendingApplication(req, res);
    if (!application) return;

    const applicant = application.applicant;

    // If the applicant already had a center row waiting on this request, drop it
    // too: it never became a real center.
    const center = await ServiceCenter.findOne({ owner: applicant._id });
    if (center?.status === "pending") {
      await ServiceCenter.deleteOne({ _id: center._id });
    }

    await CenterApplication.deleteOne({ _id: application._id });

    return res.json({
      deleted: true,
      applicationId: application._id,
      message: "Application declined and removed.",
    });
  } catch {
    return res.status(500).json({ message: "Could not decline the application." });
  }
}

// --- platform statistics (admin dashboard cards + monthly volume chart) ---

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const VOLUME_MONTHS = 6;

// First instant of the oldest month inside the chart window, in UTC. Bookings
// completed before it are outside the chart, so the query stays small.
function volumeWindowStart(now) {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (VOLUME_MONTHS - 1), 1),
  );
}

function monthKey(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
}

// The six months ending with the current one, oldest first. Every month is
// present (zero when nothing was completed) so the chart always has six points
// and never shows invented numbers.
function buildVolumeBuckets(now, countsByMonth) {
  const buckets = [];
  for (let offset = VOLUME_MONTHS - 1; offset >= 0; offset -= 1) {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1),
    );
    const key = monthKey(date.getUTCFullYear(), date.getUTCMonth());
    buckets.push({
      key,
      month: MONTH_LABELS[date.getUTCMonth()],
      volume: countsByMonth.get(key) || 0,
    });
  }
  return buckets;
}

// GET /api/admin/stats - counts behind the four KPI cards plus the number of
// completed bookings per month for the last six months.
export async function getPlatformStats(_req, res) {
  const now = new Date();

  try {
    const [registeredUsers, activeCenters, fulfilledBookings, openInquiries, monthlyRows] =
      await Promise.all([
        User.countDocuments({}),
        ServiceCenter.countDocuments({ status: "approved" }),
        Booking.countDocuments({ status: "completed" }),
        CenterApplication.countDocuments({ status: "pending" }),
        Booking.aggregate([
          { $match: { status: "completed", completedAt: { $gte: volumeWindowStart(now) } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m",
                  date: "$completedAt",
                  timezone: "UTC",
                },
              },
              volume: { $sum: 1 },
            },
          },
        ]),
      ]);

    const countsByMonth = new Map(monthlyRows.map((row) => [row._id, row.volume]));

    return res.json({
      stats: { registeredUsers, activeCenters, fulfilledBookings, openInquiries },
      monthlyVolume: buildVolumeBuckets(now, countsByMonth),
    });
  } catch {
    return res.status(500).json({ message: "Could not load the platform statistics." });
  }
}
