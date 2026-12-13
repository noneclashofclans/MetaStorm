const mongoose = require("mongoose");

const TEMPLATES = ["classroom", "office", "event", "forest"];

const spaceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40 },

    template: {
      type: String,
      required: true,
      enum: TEMPLATES,
    },

    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      minlength: 6,
      maxlength: 6,
    },

    ownerEmail: { type: String, required: true, lowercase: true, trim: true, index: true },

    members: [
      {
        emailId: { type: String, required: true, lowercase: true, trim: true },
        visitedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

spaceSchema.index({ "members.emailId": 1 });

const Space = mongoose.model("Space", spaceSchema);

module.exports = Space;
module.exports.TEMPLATES = TEMPLATES;