import express from "express";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import Space from "../models/Space.js";

const router = express.Router();

const generateCode = () => crypto.randomBytes(3).toString("hex").toUpperCase();

const getEmailId = (req) => {
  const auth = req.headers.authorization || "";
  if (auth.startsWith("Bearer ")) {
    const token = auth.slice(7).trim();
    if (token && token !== "null" && token !== "undefined") {
      try {
        const decoded = process.env.JWT_SECRET
          ? jwt.verify(token, process.env.JWT_SECRET)
          : jwt.decode(token);
        const tokenEmail = decoded?.email || decoded?.emailId;
        if (tokenEmail) return String(tokenEmail).trim().toLowerCase();
      } catch(err) {
        console.log(err.message);
      }
    }
  }
  const fallback = req.body?.emailId || req.query?.emailId;
  return fallback ? String(fallback).trim().toLowerCase() : null;
};

const formatSpace = (space, emailId) => {
  const member = space.members.find((m) => m.emailId === emailId);
  return {
    id: space._id.toString(),
    name: space.name,
    template: space.template,
    code: space.code,
    owner: space.ownerEmail === emailId,
    ownerEmail: space.ownerEmail,
    members: space.members.length,
    online: 1,
    visited: member
      ? new Date(member.visitedAt).getTime()
      : new Date(space.updatedAt).getTime(),
  };
};

router.get("/", async (req, res) => {
  try {
    const emailId = getEmailId(req);
    if (!emailId) return res.status(401).json({ message: "Unauthorized: emailId missing." });

    const docs = await Space.find({
      $or: [{ ownerEmail: emailId }, { "members.emailId": emailId }],
    }).sort({ updatedAt: -1 });

    res.json({ spaces: docs.map((d) => formatSpace(d, emailId)) });
  } catch (err) {
    res.status(500).json({ message: "Failed to load spaces." });
  }
});

// POST /api/spaces — create a new space mapped to emailId
router.post("/", async (req, res) => {
  try {
    const emailId = getEmailId(req);
    if (!emailId) return res.status(401).json({ message: "Unauthorized: emailId missing." });

    const { name, template } = req.body;
    if (!name?.trim() || !["classroom", "office", "event"].includes(template)) {
      return res.status(400).json({ message: "Valid space name and map template are required." });
    }

    let code = generateCode();
    while (await Space.exists({ code })) code = generateCode();

    const space = await Space.create({
      name: name.trim(),
      template,
      code,
      ownerEmail: emailId,
      members: [{ emailId, visitedAt: new Date() }],
    });

    res.status(201).json({ space: formatSpace(space, emailId) });
  } catch (err) {
    res.status(500).json({ message: "Could not create space." });
  }
});

router.post("/join", async (req, res) => {
  try {
    const emailId = getEmailId(req);
    if (!emailId) return res.status(401).json({ message: "Unauthorized: emailId missing." });

    const code = req.body.code?.trim().toUpperCase();
    const space = await Space.findOne({ code });
    if (!space) return res.status(404).json({ message: "No space found with that code." });

    const existing = space.members.find((m) => m.emailId === emailId);
    if (existing) {
      existing.visitedAt = new Date();
    } else {
      space.members.push({ emailId, visitedAt: new Date() });
    }
    await space.save();

    res.json({ space: formatSpace(space, emailId) });
  } catch (err) {
    res.status(500).json({ message: "Could not join space." });
  }
});

router.post("/:id/enter", async (req, res) => {
  try {
    const emailId = getEmailId(req);
    if (!emailId) return res.status(401).json({ message: "Unauthorized: emailId missing." });

    const space = await Space.findById(req.params.id);
    if (!space) return res.status(404).json({ message: "Space not found." });

    const existing = space.members.find((m) => m.emailId === emailId);
    if (existing) existing.visitedAt = new Date();
    else space.members.push({ emailId, visitedAt: new Date() });

    await space.save();
    res.json({ space: formatSpace(space, emailId) });
  } catch (err) {
    res.status(500).json({ message: "Could not enter space." });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const emailId = getEmailId(req);
    if (!emailId) return res.status(401).json({ message: "Unauthorized: emailId missing." });

    const space = await Space.findById(req.params.id);
    if (!space) return res.status(404).json({ message: "Space not found." });
    if (space.ownerEmail !== emailId) {
      return res.status(403).json({ message: "Only the creator can delete this space." });
    }

    await space.deleteOne();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: "Could not delete space." });
  }
});

export default router;