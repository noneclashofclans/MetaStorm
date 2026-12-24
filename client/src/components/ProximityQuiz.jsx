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

export function QuizMarkers({ zones }) {
  return zones.map((q) => (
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

function QuestionCard({ q, answer, onAnswer }) {
  const [result, setResult] = useState("");
  const submit = async (i) => {
    try {
      const { correct } = await answer(q._id, i);
      setResult(correct ? "✅ Correct!" : "❌ Wrong, try again.");
      onAnswer?.(q, i, correct);
    } catch (e) {
      setResult(e.message);
    }
  };
  return (
    <div style={box}>
      <b>{q.question}</b>
      {q.options.map((o, i) => (
        <button
          key={i}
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

export function QuizHud({ quiz, onAnswer }) {
  return (
    <>
      {quiz.isAdmin && <AdminPanel quiz={quiz} />}
      {quiz.near && (
        <QuestionCard
          key={quiz.near._id}
          q={quiz.near}
          answer={quiz.answer}
          onAnswer={onAnswer}
        />
      )}
    </>
  );
}
