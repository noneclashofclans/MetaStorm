const express = require("express");
const { GoogleGenAI } = require("@google/genai");
const jwt = require("jsonwebtoken");
const Quiz = require("../models/Quiz");

const router = express.Router();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const JWT_KEY = process.env.JWT_SECRET_KEY;

const requireAuth = (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) return res.status(401).json({ message: "Sign in first" });

  try {
    const decoded_user = jwt.verify(token, JWT_KEY);
    req.user = decoded_user;
    next();
  } catch {
    return res
      .status(401)
      .json({ message: "Invalid or expired token. Sign in and try again." });
  }
};

const generate_paper_sharing_code = () => {
  return String(Math.floor(1000000 + Math.random() * 9000000));
};

const getUserKey = (user) =>
  String(user?.email || user?.guest_id || user?.id || user?._id || "")
    .trim()
    .toLowerCase();


router.post("/generate", requireAuth, async (req, res) => {
  const { topic, count, difficulty } = req.body;

  if (!topic || !count || !difficulty) {
    return res
      .status(400)
      .json({ message: "Topic, count, and difficulty are required." });
  }

  try {
    const prompt = `Generate ${count} multiple-choice questions on the topic "${topic}".
        The question difficulty should be ${difficulty}.
        Return only a valid JSON array with no markdown or extra text.
        Each item must have this exact shape:
        {
            "question": "Question text",
            "options": ["Option A", "Option B", "Option C", "Option D"],
            "answer": "Exact text copied verbatim from one of the options above"
        }`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const questions = JSON.parse(response.text);
    return res.json({ questions });
  } catch (err) {
    console.error("Gemini error:", err);
    return res.status(500).json({
      message: err.message || "Failed to generate questions.",
    });
  }
});

router.post("/share", requireAuth, async (req, res) => {
  const { topic, difficulty, questions } = req.body;

  if (
    !topic ||
    !difficulty ||
    !Array.isArray(questions) ||
    questions.length === 0
  ) {
    return res.status(400).json({
      message: "Invalid question data.",
    });
  }

  try {
    let code;
    let exists = true;

    while (exists) {
      code = generate_paper_sharing_code();
      exists = await Quiz.exists({ code });
    }

    const quiz = await Quiz.create({
      code,
      topic,
      difficulty: difficulty || "Easy",
      questions,
      createdBy: req.user.id || req.user._id,
    });

    return res.status(201).json({ code: quiz.code });
  } catch (err) {
    console.log("Quiz share error", err.message);
    return res.status(500).json({ message: "Failed to share code" });
  }
});

router.get("/code/:code", requireAuth, async (req, res) => {
  try {
    const userKey = getUserKey(req.user);
    const quiz = await Quiz.findOne({ code: req.params.code }).lean();

    if (!quiz) return res.status(404).json({ message: "Invalid quiz code" });

    const alreadyAttempted = quiz.submissions?.some(
      (s) => String(s.userKey || "").trim().toLowerCase() === userKey
    );
    if (alreadyAttempted) {
      return res
        .status(403)
        .json({ message: "You have already attempted this quiz." });
    }

    const sanitizedQuestions = quiz.questions.map(
      ({ _id, question, options }) => ({
        _id,
        question,
        options,
      })
    );

    return res.json({
      code: quiz.code,
      topic: quiz.topic,
      difficulty: quiz.difficulty,
      questions: sanitizedQuestions,
    });
  } catch (err) {
    console.error("Quiz fetch err:", err.message);
    return res.status(500).json({ message: "Failed to load quiz" });
  }
});

router.post("/code/:code/submit", requireAuth, async (req, res) => {
  const { answers } = req.body;
  const userKey = getUserKey(req.user);

  if (!Array.isArray(answers)) {
    return res.status(400).json({ message: "Answers array is required." });
  }

  try {
    const quiz = await Quiz.findOne({ code: req.params.code });
    if (!quiz) return res.status(404).json({ message: "Invalid quiz code" });

    const alreadyAttempted = quiz.submissions?.some(
      (s) => String(s.userKey || "").trim().toLowerCase() === userKey
    );
    if (alreadyAttempted) {
      return res
        .status(403)
        .json({ message: "You have already attempted this quiz." });
    }

    const normalize = (val) => String(val || "").trim().toLowerCase();
    let score = 0;

    const results = quiz.questions.map((q, index) => {
      const selected = answers[index] || null;
      const isCorrect =
        selected !== null &&
        Boolean(q.answer) &&
        normalize(selected) === normalize(q.answer);
      if (isCorrect) score += 1;
      return {
        question: q.question,
        selected,
        isCorrect,
      };
    });

    quiz.submissions.push({
      userKey,
      score,
      total: quiz.questions.length,
    });
    await quiz.save();

    return res.json({
      score,
      total: quiz.questions.length,
      results,
    });
  } catch (err) {
    console.error("Quiz submit err:", err.message);
    return res.status(500).json({ message: "Failed to submit quiz" });
  }
});

module.exports = router;
