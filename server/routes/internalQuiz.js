const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const ProximityQuiz = require("../models/ProximityQuiz");
const Space = require("../models/Space");

const router = express.Router();
const JWT_KEY = process.env.JWT_SECRET_KEY;

const requireAuth = (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Sign in first" });
  try {
    req.user = jwt.verify(token, JWT_KEY);
    next();
  } catch {
    res.status(401).json({ message: "Invalid or expired token. Sign in and try again." });
  }
};

const userIds = (user) =>
  [user?.id, user?._id, user?.email, user?.guest_id]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());

const loadSpace = async (req, res, next) => {
  try {
    const key = req.params.spaceId;
    const space = await Space.findOne(
      mongoose.isValidObjectId(key) ? { _id: key } : { code: String(key).toUpperCase() }
    ).lean();
    if (!space) return res.status(404).json({ message: "Space not found" });

    const owner = String(space.ownerEmail || "").trim().toLowerCase();
    req.space = space;
    req.isAdmin = Boolean(owner) && userIds(req.user).includes(owner);
    next();
  } catch (err) {
    console.error("Space load err:", err.message);
    res.status(500).json({ message: "Failed to load space" });
  }
};


const adminOnly = (req, res, next) =>
  req.isAdmin ? next() : res.status(403).json({ message: "Only the space admin can do this" });

const base = "/spaces/:spaceId/quizzes";
const guard = [requireAuth, loadSpace];

router.get(base, guard, async (req, res) => {
  try {
    const zones = await ProximityQuiz.find({ space: req.space._id }).select("-answer").lean();
    res.json({ isAdmin: req.isAdmin, zones });
  } catch (err) {
    console.error("Proximity quiz fetch err:", err.message);
    res.status(500).json({ message: "Failed to load quizzes" });
  }
});

router.post(base, guard, adminOnly, async (req, res) => {
  const { question, options, correct, x, z } = req.body;
  if (!question || !Array.isArray(options) || !options[correct]) {
    return res.status(400).json({ message: "Invalid question data." });
  }
  try {
    await ProximityQuiz.create({
      space: req.space._id,
      question: String(question).trim(),
      options: options.map((o) => String(o).trim()),
      answer: String(options[correct]).trim(),
      x,
      z,
      createdBy: userIds(req.user)[0],
    });
    res.status(201).json({ ok: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.delete(`${base}/:id`, guard, adminOnly, async (req, res) => {
  try {
    await ProximityQuiz.deleteOne({ _id: req.params.id, space: req.space._id });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ message: "Failed to delete quiz" });
  }
});

router.post(`${base}/:id/answer`, guard, async (req, res) => {
  try {
    const quiz = await ProximityQuiz.findOne({ _id: req.params.id, space: req.space._id });
    if (!quiz) return res.status(404).json({ message: "Quiz not found" });
    const normalize = (v) => String(v || "").trim().toLowerCase();
    const chosen = quiz.options[req.body.choice];
    res.json({ correct: Boolean(chosen) && normalize(chosen) === normalize(quiz.answer) });
  } catch (err) {
    res.status(400).json({ message: "Failed to check answer" });
  }
});

module.exports = router;
