const mongoose = require("mongoose");

const proximityQuizSchema = new mongoose.Schema(
  {
    space: { type: mongoose.Schema.Types.ObjectId, ref: "Space", required: true, index: true },
    question: { type: String, required: true, trim: true },
    options: {
      type: [{ type: String, required: true }],
      validate: (v) => v.length === 4,
    },
    answer: { type: String, required: true },
    x: { type: Number, required: true },
    z: { type: Number, required: true },
    createdBy: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ProximityQuiz", proximityQuizSchema);