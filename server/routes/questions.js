const express = require("express");
const { GoogleGenAI } = require("@google/genai");

const router = express.Router();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

router.post('/generate', async (req, res) => {
    const { topic, count, difficulty } = req.body;

    if (!topic || !count || !difficulty) {
        return res.status(400).json({ message: "Topic, count, and difficulty are required." });
    }

    try {
        const prompt = `Generate ${count} multiple-choice questions on the topic ${topic}. 
        The question difficulty should of ${difficulty} accordingly.
        Return only a valid JSON array with no markdown or extra text. 
        Each item must have this exact shape: 
        {
            "question" : "Question text",
            "options" : ["Option A", "Option B", "Option C", "Option D"]
        }`

        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
            },
        })

        const questions = JSON.parse(response.text);
        return res.json({ questions });
    } catch (err) {
        console.error("Gemini error:", err);
        return res.status(500).json({
            message: err.message || "Failed to generate questions.",
        });
    }

})

module.exports = router;