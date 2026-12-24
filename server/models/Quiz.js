const mongoose = require('mongoose');

const quizSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true, index: true },
    topic: { type: String, required: true },
    difficulty: { type: String, default: "Easy" },
    questions: [
      {
        question: { type: String, required: true },
        options: [{ type: String, required: true }],
        answer: { type: String, required: false },
      },
    ],
    createdBy: { type: String, required: true },
    submissions: [
      {
        userKey: { type: String, required: true },
        score: { type: Number, required: true },
        total: { type: Number, required: true },
        submittedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
)

module.exports = mongoose.model("Quiz", quizSchema);