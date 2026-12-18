import Navbar from "../components/Navbar";
import { Link } from "react-router-dom";
import "../index.css";

const isLoggedIn = () => {
  const token = localStorage.getItem("token");
  if (!token || token === "null" || token === "undefined") return false;

  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      localStorage.removeItem("token");
      return false;
    }
    return true;
  } catch {
    localStorage.removeItem("token");
    return false;
  }
};

const features = [
  {
    title: "Walk around, talk nearby",
    text: "Move with arrow keys or click. Video and voice fade in as you approach someone.",
  },
  {
    title: "Build your own map *",
    text: "Place walls, furniture and portals in a drag-and-drop editor. No code needed.",
  },
  {
    title: "Share one link",
    text: "Guests join from the browser. No download, no account for visitors. Password encrypted.",
  },
];

const steps = [
  { title: "Pick a space", text: "Start from a template or an empty map." },
  {
    title: "Make it yours",
    text: "Choose an avatar, name your room, set who can enter.",
  },
  { title: "Send the link", text: "Friends walk in and you are live." },
];

function CtaButton({ loggedIn }) {
  return loggedIn ? (
    <Link className="ms-btn" to="/dashboard">
      Go to dashboard
    </Link>
  ) : (
    <Link className="ms-btn" to="/signup">
      Create a free account
    </Link>
  );
}

export default function Landing() {
  const loggedIn = isLoggedIn();

  return (
    <div className="ms">
      <Navbar />

      <main id="top" className="ms-main">
        <section className="ms-hero glass">
          <div className="ms-hero-copy">
            <h1>
              Your friends, your team, your class. All in one world you can walk
              around.
            </h1>
            <p>
              MetaStorm is a virtual space where you move your avatar, bump into
              people and talk face to face. Open it in your browser and start in
              seconds.
            </p>
            <div className="ms-cta-row">
              <CtaButton loggedIn={loggedIn} />
            </div>
          </div>
        </section>

        <section id="features" className="ms-section ms-features">
          <h2>Everything a room needs</h2>
          <dl>
            {features.map((f) => (
              <div key={f.title} className="glass">
                <dt>{f.title}</dt>
                <dd>{f.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="how" className="ms-section">
          <h2>Live in three steps</h2>
          <ol className="ms-steps">
            {steps.map((s, i) => (
              <li key={s.title} className="glass">
                <b>{i + 1}</b>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="join" className="ms-final glass">
          <h2>Ready to walk in?</h2>
          <p>Make your first space for free. Invite anyone with a link.</p>
          <CtaButton loggedIn={loggedIn} />
        </section>
      </main>

      <footer className="ms-footer glass">
        <span>© {new Date().getFullYear()} MetaStorm</span>
        <span>
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
        </span>
      </footer>
    </div>
  );
}
