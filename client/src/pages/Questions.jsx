import { useEffect, useRef, useState } from "react";
import { jsPDF } from "jspdf";
import axios from "axios";
import Navbar from "../components/Navbar";
import "./Questions.css";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:7000/api";

function TopicDropdown({ value, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const dropDownRef = useRef(null);

  const options = [
    "Plants and animals",
    "Science and Technology",
    "Transportation",
    "General Knowledge",
  ];

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (dropDownRef.current && !dropDownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  return (
    <div className="q-dropdown" ref={dropDownRef}>
      <button
        type="button"
        className={`q-dropdown-btn${isOpen ? " open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((o) => !o)}
      >
        <span className={value ? "q-selected" : "q-placeholder"}>
          {value || "Select"}
        </span>
        <span className="q-arrow" aria-hidden="true">
          {isOpen ? "▲" : "▼"}
        </span>
      </button>

      {isOpen && (
        <ul className="q-dropdown-menu" role="listbox">
          {options.map((option) => (
            <li
              key={option}
              role="option"
              aria-selected={value === option}
              className={`q-dropdown-item${value === option ? " on" : ""}`}
              onClick={() => {
                onChange(option);
                setIsOpen(false);
              }}
            >
              {option}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Questions() {
  const [questionsMaker, setQuestionsMaker] = useState("");
  const [topic, setTopic] = useState("");
  const [questionCount, setQuestionCount] = useState(1);
  const [difficulty, setDifficulty] = useState("Easy");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [questions, setQuestions] = useState([]);
  const [sharing, setSharing] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [shareCode, setShareCode] = useState("");

  useEffect(() => {
    try {
      const user = JSON.parse(localStorage.getItem("user"));
      if (user?.username) setQuestionsMaker(user.username);
    } catch {}
  }, []);

  const handleTopic = (selectedTopic) => {
    setTopic(selectedTopic);
    setQuestions([]);
    setError("");
  };

  const handle_difficulty = (d) => {
    setDifficulty(d);
  };

  const generate_paper = async () => {
    if (loading || !topic) return;

    setLoading(true);
    setError("");
    setQuestions([]);

    try {
      const token = localStorage.getItem("token");
      const { data } = await axios.post(
        `${API}/questions/generate`,
        {
          topic,
          count: questionCount,
          difficulty,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      setQuestions(Array.isArray(data.questions) ? data.questions : []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to generate questions.",
      );
    } finally {
      setLoading(false);
    }
  };

  const exportPDF = () => {
    if (!questions.length) return;
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 15;
    const maxLineWidth = pageWidth - margin * 2;
    let y = 20;

    const checkPageBreak = (needed = 12) => {
      if (y + needed > 280) {
        doc.addPage();
        y = 20;
      }
    };

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text(`${topic} — Question Paper`, margin, y);
    y += 8;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text(
      `Prepared by: ${questionsMaker || "Guest"}   |   Difficulty: ${difficulty}   |   Total Questions: ${questions.length}`,
      margin,
      y,
    );
    y += 10;

    doc.setDrawColor(180);
    doc.line(margin, y, pageWidth - margin, y);
    y += 10;

    questions.forEach((item, index) => {
      checkPageBreak(24);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      const qLines = doc.splitTextToSize(
        `${index + 1}. ${item.question}`,
        maxLineWidth,
      );
      doc.text(qLines, margin, y);
      y += qLines.length * 6 + 2;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      item.options?.forEach((opt, i) => {
        checkPageBreak(8);
        const label = String.fromCharCode(65 + i);
        const optLines = doc.splitTextToSize(
          `${label}) ${opt}`,
          maxLineWidth - 6,
        );
        doc.text(optLines, margin + 6, y);
        y += optLines.length * 6;
      });
      y += 5;
    });

    doc.addPage();
    y = 20;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    y += 10;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);

    const fileName = `${topic.toLowerCase().replace(/\s+/g, "-")}-paper.pdf`;
    doc.save(fileName);
  };

  const share_in_space = async () => {
    if (sharing || questions.length === 0) return;

    setSharing(true);
    setError("");
    setIsCopied(false);

    try {
      const token = localStorage.getItem("token");
      const { data } = await axios.post(
        `${API}/questions/share`,
        { topic, difficulty, questions },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );
      setShareCode(data.code);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to generate share code.",
      );
    } finally {
      setSharing(false);
    }
  };

  const copy_code = async () => {
    if (!shareCode) return;
    await navigator.clipboard.writeText(shareCode);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };



  return (
    <div className="ms">
      <Navbar />

      <main className="question-main">
        <div className="question-card">
          <h1>AI Question Maker</h1>
          <p>Maker name: {questionsMaker}</p>
          <label className="question-label">
            Choose a topic: {topic ? "" : "None selected"}
          </label>
          <TopicDropdown value={topic} onChange={handleTopic} />

          <div className="q-range-wrap">
            <label className="question-label" htmlFor="q-count">
              Number of questions:{" "}
              <strong className="q-range-val">{questionCount}</strong>
            </label>
            <input
              id="q-count"
              type="range"
              className="q-range"
              min={1}
              max={20}
              step={1}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
            />
            <div className="q-range-limits">
              <span>1</span>
              <span>20</span>
            </div>
          </div>

          <div className="q-difficulty-wrap">
            <label className="question-label">
              Difficulty: <strong className="q-range-val">{difficulty}</strong>
            </label>
            <div
              className="q-difficulty-group"
              role="group"
              aria-label="Difficulty"
            >
              {["Easy", "Medium", "Hard"].map((level) => (
                <button
                  key={level}
                  type="button"
                  className={`q-diff-btn ${level.toLowerCase()}${difficulty === level ? " on" : ""}`}
                  aria-pressed={difficulty === level}
                  onClick={() => handle_difficulty(level)}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <button
            className="generate"
            disabled={!topic || loading}
            onClick={generate_paper}
          >
            {loading ? (
              "Generating…"
            ) : (
              <>
                Generate{" "}
                <span className="topic">{topic ? `'${topic}'` : ""}</span> paper
              </>
            )}
          </button>

          {error && <p className="dash-error">{error}</p>}

          {questions.length > 0 && (
            <div className="q-results">
              <div className="q-results-head">
                <h2>Generated Questions ({questions.length})</h2>
                <div className="q-actions">
                  <button
                    type="button"
                    className="q-share-btn"
                    onClick={share_in_space}
                    disabled={sharing}
                  >
                    {sharing ? "Sharing…" : "Share in a Space"}
                  </button>
                  <button
                    type="button"
                    className="q-export-btn"
                    onClick={exportPDF}
                  >
                    Download Paper
                  </button>
                </div>
              </div>

              {shareCode && (
                <div className="q-share-code">
                  <span>
                    Quiz Code: <strong>{shareCode}</strong>
                  </span>
                  <button type="button" onClick={copy_code}>
                    {isCopied ? "Copied!" : "Copy"}
                  </button>
                </div>
              )}

              <ol className="q-list">
                {questions.map((item, idx) => (
                  <li key={idx} className="q-item">
                    <p className="q-text">{item.question}</p>
                    <ul className="q-options">
                      {item.options?.map((opt, i) => (
                        <li key={i}>
                          {String.fromCharCode(65 + i)} {opt}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
