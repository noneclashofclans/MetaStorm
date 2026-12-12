import mongoose from "mongoose";

const spaceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40 },
   
    template: {
      type: String,
      required: true,
      enum: ["classroom", "office", "event"],
    },

    
    code: { type: String, required: true, unique: true, uppercase: true },
    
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

export default mongoose.model("Space", spaceSchema);