import { useEffect, useRef, useState } from "react";
import axios from "axios";
import html2canvas from "html2canvas";
import Navbar from "../components/Navbar";
import "./Questions.css";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:7000/api";

export default function AttemptQuiz() {
  const [code, setCode] = useState("");
  const [playerName, setPlayerName] = useState("Guest");
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingShot, setSavingShot] = useState(false);
  const [error, setError] = useState("");
  const resultRef = useRef(null);

  useEffect(() => {
    try {
      const user = JSON.parse(localStorage.getItem("user"));
      if (user?.username) setPlayerName(user.username);
    } catch {}
  }, []);

  const loadQuiz = async (e) => {
    e?.preventDefault();
    const trimmed = code.trim();
    if (!/^\d{7}$/.test(trimmed)) {
      setError("Please enter a valid 7-digit quiz code.");
      return;
    }

    setLoading(true);
    setError("");
    setQuiz(null);
    setResult(null);
    setAnswers([]);

    try {
      const token = localStorage.getItem("token");
      const { data } = await axios.get(`${API}/questions/code/${trimmed}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setQuiz(data);
      setAnswers(new Array(data.questions.length).fill(null));
    } catch (err) {
      setError(
        err.response?.data?.message || err.message || "Failed to load quiz."
      );
    } finally {
      setLoading(false);
    }
  };

  const selectOption = (qIndex, option) => {
    setAnswers((prev) => {
      const next = [...prev];
      next[qIndex] = option;
      return next;
    });
  };

  const submitQuiz = async () => {
    if (!quiz || submitting) return;

    setSubmitting(true);
    setError("");

    try {
      const token = localStorage.getItem("token");
      const { data } = await axios.post(
        `${API}/questions/code/${quiz.code}/submit`,
        { answers },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      setResult(data);
    } catch (err) {
      setError(
        err.response?.data?.message || err.message || "Failed to submit quiz."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const downloadScreenshot = async () => {
    if (!resultRef.current || savingShot) return;

    setSavingShot(true);
    try {
      const canvas = await html2canvas(resultRef.current, {
        scale: 2,
        backgroundColor: "#eef6ff",
        useCORS: true,
      });
      const link = document.createElement("a");
      link.download = `quiz-result-${quiz?.code || "score"}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch {
      setError("Could not capture screenshot.");
    } finally {
      setSavingShot(false);
    }
  };

  const resetQuiz = () => {
    setQuiz(null);
    setResult(null);
    setAnswers([]);
    setCode("");
    setError("");
  };

  const answeredCount = answers.filter(Boolean).length;

  return (
    <div className="ms">
      <Navbar />

      <main className="question-main">
        <div className="question-card">
          <h1>Attempt Quiz</h1>
          <p>Participant: {playerName}</p>

          {!quiz && !result && (
            <form onSubmit={loadQuiz}>
              <label className="question-label" htmlFor="quiz-code-input">
                Enter 7-digit quiz code
              </label>
              <input
                id="quiz-code-input"
                type="text"
                inputMode="numeric"
                maxLength={7}
                className="q-code-input"
                placeholder="e.g. 4829103"
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 7))
                }
              />
              <button
                type="submit"
                className="generate"
                disabled={loading || code.trim().length !== 7}
              >
                {loading ? "Loading…" : "Join Quiz"}
              </button>
            </form>
          )}

          {error && <p className="dash-error">{error}</p>}

          {quiz && !result && (
            <div className="q-results">
              <div className="q-results-head">
                <div>
                  <h2>{quiz.topic}</h2>
                  <p className="q-meta">
                    Code: <strong>{quiz.code}</strong> | Difficulty:{" "}
                    {quiz.difficulty} | Answered: {answeredCount}/
                    {quiz.questions.length}
                  </p>
                </div>
                <button
                  type="button"
                  className="q-diff-btn"
                  onClick={resetQuiz}
                >
                  Change Code
                </button>
              </div>

              <ol className="q-list">
                {quiz.questions.map((item, qIdx) => (
                  <li key={item._id || qIdx} className="q-item">
                    <p className="q-text">{item.question}</p>
                    <ul className="q-options">
                      {item.options?.map((opt, oIdx) => {
                        const selected = answers[qIdx] === opt;
                        return (
                          <li key={oIdx}>
                            <button
                              type="button"
                              className={`q-option-btn${selected ? " on" : ""}`}
                              onClick={() => selectOption(qIdx, opt)}
                            >
                              {String.fromCharCode(65 + oIdx)}) {opt}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
              </ol>

              <button
                type="button"
                className="generate"
                disabled={submitting || answeredCount === 0}
                onClick={submitQuiz}
              >
                {submitting ? "Submitting…" : "Submit Quiz"}
              </button>
            </div>
          )}

          {result && (
            <div>
              <div className="q-results" ref={resultRef}>
                <div className="q-results-head">
                  <h2>Quiz Result</h2>
                  <span className="q-score-badge">
                    {result.score} / {result.total}
                  </span>
                </div>

                <p className="q-meta">
                  <strong>{playerName}</strong> | Topic: {quiz?.topic} | Code:{" "}
                  {quiz?.code} | Difficulty: {quiz?.difficulty}
                </p>

                <div className="q-score-summary">
                  <p>
                    Score:{" "}
                    <strong>
                      {Math.round((result.score / result.total) * 100)}%
                    </strong>
                  </p>
                  <p>
                    Correct: <strong>{result.score}</strong> | Incorrect:{" "}
                    <strong>{result.total - result.score}</strong>
                  </p>
                </div>

                <ol className="q-list">
                  {result.results?.map((item, idx) => (
                    <li
                      key={idx}
                      className={`q-item ${item.isCorrect ? "q-correct" : "q-wrong"}`}
                    >
                      <p className="q-text">{item.question}</p>
                      <p className="q-meta">
                        Your answer:{" "}
                        <strong>{item.selected || "Not answered"}</strong> —{" "}
                        {item.isCorrect ? "Correct" : "Incorrect"}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="q-actions" style={{ marginTop: "14px" }}>
                <button
                  type="button"
                  className="q-export-btn"
                  onClick={downloadScreenshot}
                  disabled={savingShot}
                >
                  {savingShot ? "Capturing…" : "Save Screenshot"}
                </button>
                <button
                  type="button"
                  className="q-share-btn"
                  onClick={resetQuiz}
                >
                  Attempt Another Quiz
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
