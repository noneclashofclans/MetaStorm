const express = require("express");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const Space = require("../models/Space");

const { TEMPLATES } = Space;
const router = express.Router();

// No 0/O or 1/I so codes are easy to read out and type
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;
const CODE_REGEX = /^[A-Z0-9]{6}$/;

const maximum_members = 10;


const generateCode = () =>
  Array.from(
    { length: CODE_LENGTH },
    () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]
  ).join("");
  
const getEmailId = (req) => {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return null;

  const token = auth.slice(7).trim();
  if (!token || token === "null" || token === "undefined") return null;

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);
    const key = decoded?.email || decoded?.guest_id;
    return key ? String(key).trim().toLowerCase() : null;
  } catch (err) {
    console.log("JWT error:", err.message);
    return null;
  }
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

// GET /api/spaces — spaces the user owns or has joined
router.get("/", async (req, res) => {
  try {
    const emailId = getEmailId(req);
    if (!emailId) return res.status(401).json({ message: "Unauthorized: please sign in again." });

    const docs = await Space.find({
      $or: [{ ownerEmail: emailId }, { "members.emailId": emailId }],
    }).sort({ updatedAt: -1 });

    res.json({ spaces: docs.map((d) => formatSpace(d, emailId)) });
  } catch (err) {
    console.log(err.message);
    res.status(500).json({ message: "Failed to load spaces." });
  }
});

router.post("/", async (req, res) => {
  try {
    const emailId = getEmailId(req);
    if (!emailId) return res.status(401).json({ message: "Unauthorized: please sign in again." });

    const { name, template } = req.body;
    if (!name?.trim() || !TEMPLATES.includes(template)) {
      return res.status(400).json({ message: "Valid space name and map template are required." });
    }

    let space = null;
    for (let attempt = 0; attempt < 5 && !space; attempt++) {
      try {
        space = await Space.create({
          name: name.trim(),
          template,
          code: generateCode(),
          ownerEmail: emailId,
          members: [{ emailId, visitedAt: new Date() }],
        });
      } catch (err) {
        if (err.code === 11000) continue; // duplicate code, try a new one
        throw err;
      }
    }

    if (!space) {
      return res.status(500).json({ message: "Could not generate a unique space code. Try again." });
    }

    res.status(201).json({ space: formatSpace(space, emailId) });
  } catch (err) {
    console.log(err.message);
    res.status(500).json({ message: "Could not create space." });
  }
});

// POST /api/spaces/join — another user enters with the code
router.post("/join", async (req, res) => {
  try {
    const emailId = getEmailId(req);
    if (!emailId) return res.status(401).json({ message: "Unauthorized: please sign in again." });

    const code = String(req.body?.code || "").trim().toUpperCase();
    if (!CODE_REGEX.test(code)) {
      return res.status(400).json({ message: "Enter the 6-character space code." });
    }

    const space = await Space.findOne({ code });
    if (!space) return res.status(404).json({ message: "No space found with that code." });

    const existing = space.members.find((m) => m.emailId === emailId);
    if (existing) {
      existing.visitedAt = new Date();
    } else {
      if (space.length >= maximum_members){
        return res.status(409).json({message: "10 members per space are allowed at max"});
      }

      space.members.push({ emailId, visitedAt: new Date() });
    }
    await space.save();

    res.json({ space: formatSpace(space, emailId) });
  } catch (err) {
    console.log(err.message);
    res.status(500).json({ message: "Could not join space." });
  }
});

// POST /api/spaces/:id/enter
router.post("/:id/enter", async (req, res) => {
  try {
    const emailId = getEmailId(req);
    if (!emailId) return res.status(401).json({ message: "Unauthorized: please sign in again." });

    const space = await Space.findById(req.params.id);
    if (!space) return res.status(404).json({ message: "Space not found." });

    const existing = space.members.find((m) => m.emailId === emailId);
    if (existing) {
      existing.visitedAt = new Date();
    } else {
      if (space.length >= maximum_members){
        return res.status(409).json({message: "10 members per space are allowed at max"});
      }
      
      space.members.push({ emailId, visitedAt: new Date() });
    }

    await space.save();
    res.json({ space: formatSpace(space, emailId) });
  } catch (err) {
    console.log(err.message);
    res.status(500).json({ message: "Could not enter space." });
  }
});

// DELETE /api/spaces/:id — creator only
router.delete("/:id", async (req, res) => {
  try {
    const emailId = getEmailId(req);
    if (!emailId) return res.status(401).json({ message: "Unauthorized: please sign in again." });

    const space = await Space.findById(req.params.id);
    if (!space) return res.status(404).json({ message: "Space not found." });
    if (space.ownerEmail !== emailId) {
      return res.status(403).json({ message: "Only the creator can delete this space." });
    }

    await space.deleteOne();
    res.json({ ok: true });
  } catch (err) {
    console.log(err.message);
    res.status(500).json({ message: "Could not delete space." });
  }
});

module.exports = router;