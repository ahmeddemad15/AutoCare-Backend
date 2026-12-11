import mongoose from "mongoose";
import Review from "../../models/review/review.model.js";
import { Booking } from "../../models/booking/booking.model.js";
import { ServiceCenter } from "../../models/center/center.model.js";

// POST /api/reviews    body: { booking, rating, comment? }
export const createReview = async (req, res) => {
  try {
    const { booking: bookingId, rating, comment } = req.body;

    if (!mongoose.isValidObjectId(bookingId)) {
      return res
        .status(400)
        .json({ message: "A valid booking id is required." });
    }

    // findOne: the booking must belong to this user
    const booking = await Booking.findOne({
      _id: { $eq: String(bookingId) },
      user: req.user._id,
    });
    if (!booking) {
      return res.status(404).json({ message: "Booking not found." });
    }
    if (booking.status !== "completed") {
      return res
        .status(400)
        .json({ message: "You can only review a completed booking." });
    }
    if (booking.isRated) {
      return res
        .status(400)
        .json({ message: "You already reviewed this booking." });
    }

    const review = await Review.create({
      user: req.user._id,
      center: booking.center, // taken from the booking, can't be faked
      booking: booking._id,
      rating,
      comment,
    });

    booking.isRated = true;
    await booking.save();

    return res.status(201).json({
      _id: review._id,
      rating: review.rating,
      comment: review.comment,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(400)
        .json({ message: "You already reviewed this booking." });
    }
    return res.status(400).json({ message: error.message });
  }
};

// GET /api/reviews?center=<centerId>
export const getReviews = async (req, res) => {
  try {
    const filter = {};

    if (req.query.center) {
      if (!mongoose.isValidObjectId(req.query.center)) {
        return res.status(400).json({ message: "Invalid center id." });
      }
      const centerExists = await ServiceCenter.findById(
        req.query.center,
      ).select("_id");
      if (!centerExists) {
        return res.status(404).json({ message: "Center not found." });
      }
      filter.center = { $eq: String(req.query.center) };
    }

    const reviews = await Review.find(filter)
      .select("rating comment user")
      .populate("user", "name")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json(reviews);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// GET /api/reviews/:id
export const getReviewById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid review id." });
    }

    const review = await Review.findById(req.params.id)
      .select("rating comment user")
      .populate("user", "name")
      .lean();

    if (!review) {
      return res.status(404).json({ message: "Review not found." });
    }

    return res.status(200).json(review);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// PUT /api/reviews/:id
export const updateReview = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid review id." });
    }

    const review = await Review.findById(req.params.id);
    if (!review) {
      return res.status(404).json({ message: "Review not found." });
    }
    if (review.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not allowed." });
    }

    const { rating, comment } = req.body;

    const updated = await Review.findByIdAndUpdate(
      req.params.id,
      { rating, comment },
      { new: true, runValidators: true },
    ).select("rating comment");

    return res.status(200).json(updated);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};

// DELETE /api/reviews/:id
export const deleteReview = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid review id." });
    }

    const review = await Review.findById(req.params.id);
    if (!review) {
      return res.status(404).json({ message: "Review not found." });
    }
    if (review.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not allowed." });
    }

    await Review.findByIdAndDelete(req.params.id);

    // let the user review this booking again
    await Booking.findByIdAndUpdate(review.booking, { isRated: false });

    return res.status(200).json({ message: "Review deleted." });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
