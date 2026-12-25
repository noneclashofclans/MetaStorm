import React, { useCallback, useEffect, useState } from "react";
import { Html } from "@react-three/drei";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:7000/api";
const RADIUS = 3;

async function call(path, method = "GET", body) {
  const res = await fetch(API + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("token")}`,
    },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Request failed");
  return data;
}

export function useProximityQuiz(spaceId, playerRef, walking) {
  const [zones, setZones] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [nearId, setNearId] = useState(null);
  const base = `/spaces/${spaceId}/quizzes`;

  const load = useCallback(async () => {
    if (!spaceId) return;
    try {
      const d = await call(base);
      setZones(d.zones);
      setIsAdmin(d.isAdmin);
    } catch (e) {
      console.error("Quiz load failed:", e.message);
    }
  }, [spaceId, base]);

  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => {
      const p = playerRef.current;
      const hit = walking && p && zones.find((q) => Math.hypot(q.x - p.x, q.z - p.z) <= RADIUS);
      setNearId(hit ? hit._id : null);
    }, 200);
    return () => clearInterval(t);
  }, [zones, walking, playerRef]);

  return {
    zones,
    isAdmin,
    near: zones.find((q) => q._id === nearId),
    playerRef,
    walking,
    add: async (quiz) => { await call(base, "POST", quiz); await load(); },
    remove: async (id) => { await call(`${base}/${id}`, "DELETE"); await load(); },
    answer: (id, choice) => call(`${base}/${id}/answer`, "POST", { choice }),
  };
}

const wasAnswered = (results, id) => Boolean(results?.history.some((h) => h.id === id));

export function QuizMarkers({ zones, results }) {
  // no circles once the quiz is ended or reset, or for answered questions
  if (results?.ended) return null;
  return zones.filter((q) => !wasAnswered(results, q._id)).map((q) => (
    <group key={q._id} position={[q.x, 0, q.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <ringGeometry args={[RADIUS - 0.15, RADIUS, 48]} />
        <meshBasicMaterial color="#ffbd4a" />
      </mesh>
      <Html position={[0, 2.2, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: "none", fontSize: 24 }}>
        ❓
      </Html>
    </group>
  ));
}

function saveResultImage(results, total, title = "Grand Event & Conference Hall - Quiz Result") {
  const W = 900, PAD = 40;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const rows = [];

  const add = (text, size = 20, color = "#10243e", bold = false) => {
    const font = `${bold ? "700 " : ""}${size}px Tahoma, Verdana, sans-serif`;
    ctx.font = font;
    const push = (t) => rows.push({ text: t, font, color, h: size * 1.5 });
    let line = "";
    for (const ch of String(text)) {
      if (line && ctx.measureText(line + ch).width > W - PAD * 2) {
        const cut = line.lastIndexOf(" ");
        push(cut > 0 ? line.slice(0, cut) : line);
        line = cut > 0 ? line.slice(cut + 1) : "";
      }
      line += ch;
    }
    push(line);
  };

  const pct = total > 0 ? Math.round((results.score / total) * 100) : 0;
  add(title, 30, "#0f4a8a", true);
  add(`Final Score: ${results.score} / ${total} (${pct}%)`, 26, "#10243e", true);
  add(new Date().toLocaleString(), 16, "#3d5e86");
  results.history.forEach((h, i) => {
    add(" ", 10);
    add(`${i + 1}. ${h.question}`, 20, "#10243e", true);
    add(`Your answer: ${h.selected} (${h.isCorrect ? "Correct" : "Wrong"})`, 18, h.isCorrect ? "#1d7a3e" : "#c42a14");
    if (!h.isCorrect) add(`Correct answer: ${h.correct}`, 18);
  });

  canvas.width = W;
  canvas.height = rows.reduce((sum, r) => sum + r.h, PAD * 2);
  ctx.fillStyle = "#f7fbff";
  ctx.fillRect(0, 0, W, canvas.height);
  ctx.textBaseline = "top";
  let y = PAD;
  rows.forEach((r) => {
    ctx.font = r.font;
    ctx.fillStyle = r.color;
    ctx.fillText(r.text, PAD, y);
    y += r.h;
  });

  const link = document.createElement("a");
  link.download = `quiz-result-${Date.now()}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export function ResultScreenshot({ results, total, title }) {
  const complete = results.ended || (total > 0 && results.total >= total);
  if (!complete || results.cleared) return null;
  return (
    <button onClick={() => saveResultImage(results, total, title)}>📸 Save result screenshot</button>
  );
}

const box = {
  position: "relative",
  width: 280,
  maxWidth: "100%",
  boxSizing: "border-box",
  padding: 12,
  borderRadius: 8,
  background: "linear-gradient(#f7fbff,#d6e6f7)",
  border: "1px solid #0f4a8a",
  color: "#10243e",
  font: "13px Tahoma, sans-serif",
  display: "grid",
  gap: 6,
};

const trap = (e) => e.stopPropagation();

function AdminPanel({ quiz }) {
  const empty = { question: "", options: ["", "", "", ""], correct: 0, correctText: "" };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [msg, setMsg] = useState("");

  const setOption = (i, v) => {
    const nextOptions = form.options.map((o, j) => (j === i ? v : o));
    setForm({
      ...form,
      options: nextOptions,
      correctText: form.correct === i ? v : form.correctText,
    });
  };

  const save = async () => {
    const p = quiz.playerRef.current;
    if (!quiz.walking || !p) return setMsg("Turn on Walk mode and move to the spot first.");
    const trimmedOptions = form.options.map((o) => o.trim());
    if (!form.question.trim() || trimmedOptions.some((o) => !o)) {
      return setMsg("Fill the question and all 4 options.");
    }

    let resolvedCorrect = form.correct;
    const rawCorrect = form.correctText.trim();
    if (rawCorrect) {
      const num = Number(rawCorrect);
      if (Number.isInteger(num) && num >= 1 && num <= 4) {
        resolvedCorrect = num - 1;
      } else {
        const matchIdx = trimmedOptions.findIndex(
          (o) => o.toLowerCase() === rawCorrect.toLowerCase()
        );
        if (matchIdx === -1) {
          return setMsg("Correct option must match one of the 4 options or be 1–4.");
        }
        resolvedCorrect = matchIdx;
      }
    }

    try {
      await quiz.add({
        question: form.question.trim(),
        options: trimmedOptions,
        correct: resolvedCorrect,
        correctAnswer: trimmedOptions[resolvedCorrect],
        x: p.x,
        z: p.z,
      });
      setForm(empty);
      setMsg("Quiz placed here ✔");
    } catch (e) {
      setMsg(e.message);
    }
  };

  return (
    <div style={{ ...box, maxHeight: "55vh", overflowY: "auto" }} onKeyDown={trap} onKeyUp={trap}>
      <button onClick={() => setOpen(!open)}>
        {open ? "Close" : "➕ Proximity quizzes (admin)"}
      </button>
      {open && (
        <>
          <input
            placeholder="Question"
            value={form.question}
            onChange={(e) => setForm({ ...form, question: e.target.value })}
          />
          {form.options.map((o, i) => (
            <label key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input
                type="radio"
                checked={form.correct === i}
                onChange={() => setForm({ ...form, correct: i, correctText: o })}
              />
              <input
                style={{ flex: 1 }}
                placeholder={`Option ${i + 1}`}
                value={o}
                onChange={(e) => setOption(i, e.target.value)}
              />
            </label>
          ))}
          <input
            placeholder="Correct option (exact text or 1-4)"
            value={form.correctText}
            onChange={(e) => setForm({ ...form, correctText: e.target.value })}
          />
          <button onClick={save}>Place where I'm standing</button>
          {msg && <span>{msg}</span>}
          {quiz.zones.map((q) => (
            <div key={q._id} style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
              <span>{q.question}</span>
              <button onClick={() => quiz.remove(q._id).catch((e) => setMsg(e.message))}>🗑</button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function QuestionCard({ q, answer, onAnswer, locked }) {
  const [result, setResult] = useState("");
  const [sent, setSent] = useState(false);

  // answered on an earlier visit: don't show it again
  if (locked && !sent) return null;

  const submit = async (i) => {
    if (sent) return;
    setSent(true);
    try {
      const { correct } = await answer(q._id, i);
      setResult(correct ? "✅ Correct!" : "❌ Wrong. No more attempts.");
      onAnswer?.(q, i, correct);
    } catch (e) {
      setSent(false); // request failed, so it doesn't count as an attempt
      setResult(e.message);
    }
  };

  return (
    <div style={box}>
      <b>{q.question}</b>
      {q.options.map((o, i) => (
        <button
          key={i}
          disabled={sent}
          onClick={(e) => {
            e.currentTarget.blur();
            submit(i);
          }}
        >
          {o}
        </button>
      ))}
      {result && <span>{result}</span>}
    </div>
  );
}

export function QuizHud({ quiz, onAnswer, results }) {
  return (
    <>
      {quiz.isAdmin && <AdminPanel quiz={quiz} />}
      {quiz.near && (
        <QuestionCard
          key={quiz.near._id}
          q={quiz.near}
          answer={quiz.answer}
          onAnswer={onAnswer}
          locked={wasAnswered(results, quiz.near._id)}
        />
      )}
    </>
  );
}