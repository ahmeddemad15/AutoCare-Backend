import Review from "../../models/review/review.model";

// POST /api/reviews
export const createReview = async (req, res) => {
  try {
    const { center, rating, comment } = req.body;

    // findOne: check if this user already reviewed this center
    const existing = await Review.findOne({ user: req.user._id, center });
    if (existing) {
      return res
        .status(400)
        .json({ message: "You already reviewed this center." });
    }

    const review = await Review.create({
      user: req.user._id,
      center,
      rating,
      comment,
    });

    return res.status(201).json(review);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};

// GET /api/reviews?center=<centerId>
export const getReviews = async (req, res) => {
  try {
    const filter = req.query.center ? { center: req.query.center } : {};

    // find
    const reviews = await Review.find(filter)
      .populate("user", "name")
      .sort({ createdAt: -1 });

    return res.status(200).json(reviews);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// GET /api/reviews/:id
export const getReviewById = async (req, res) => {
  try {
    // findById
    const review = await Review.findById(req.params.id).populate(
      "user",
      "name",
    );

    if (!review) {
      return res.status(404).json({ message: "Review not found." });
    }

    return res.status(200).json(review);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};

// PUT /api/reviews/:id
export const updateReview = async (req, res) => {
  try {
    const review = await Review.findById(req.params.id);

    if (!review) {
      return res.status(404).json({ message: "Review not found." });
    }
    if (review.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not allowed." });
    }

    const { rating, comment } = req.body;

    // findByIdAndUpdate
    const updated = await Review.findByIdAndUpdate(
      req.params.id,
      { rating, comment },
      { new: true, runValidators: true },
    );

    return res.status(200).json(updated);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
};

// DELETE /api/reviews/:id
export const deleteReview = async (req, res) => {
  try {
    const review = await Review.findById(req.params.id);

    if (!review) {
      return res.status(404).json({ message: "Review not found." });
    }
    if (review.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not allowed." });
    }

    // findByIdAndDelete
    await Review.findByIdAndDelete(req.params.id);

    return res.status(200).json({ message: "Review deleted." });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// DELETE /api/reviews/center/:centerId  (admin use)
export const deleteCenterReviews = async (req, res) => {
  try {
    // deleteMany
    const result = await Review.deleteMany({ center: req.params.centerId });

    return res
      .status(200)
      .json({ message: `${result.deletedCount} reviews deleted.` });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
