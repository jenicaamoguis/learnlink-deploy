
import { useRef, useState } from "react";
import { API_URL } from "../config/api";
import { getCsrfToken } from "../api";

async function postAuth(path, data) {
  const { token, headerName } = await getCsrfToken();

  let response;

  try {
    response = await fetch(`${API_URL}/auth/api/${path}`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        [headerName]: token
      },
      body: JSON.stringify(data)
    });
  } catch {
    throw new Error("Could not reach the LearnLink server. Check your connection and try again.");
  }

  let result = {};

  try {
    result = await response.json();
  } catch {
    // The server may return an empty or non-JSON error response.
  }

  if (!response.ok) {
    if (
      path === "login" &&
      (response.status === 401 || response.status === 403)
    ) {
      throw new Error("Incorrect email or password. Please try again.");
    }

    if (response.status === 409 && path === "register") {
      throw new Error("An account with this email already exists. Please log in or use a different email address.");
    }

    if (response.status === 401) {
      throw new Error("Your session has expired. Please try again.");
    }

    if (response.status === 403) {
      throw new Error("You don't have permission to perform this action. Please try again.");
    }

    if (response.status === 400) {
      throw new Error(
        result.detail ||
        result.message ||
        "Some information is invalid. Please check your entries and try again."
      );
    }

    if (response.status === 404) {
      throw new Error("The requested LearnLink service could not be found.");
    }

    if (response.status === 429) {
      throw new Error("Too many attempts. Please wait a moment and try again.");
    }

    if (response.status >= 500) {
      throw new Error("The LearnLink server is temporarily unavailable. Please try again later.");
    }

    throw new Error(
      result.detail ||
      result.message ||
      result.error ||
      "We couldn't complete your request. Please try again."
    );
  }
  if (result.userId == null || !result.name || !result.email || !result.role) {
    throw new Error("The server returned an incomplete account response.");
  }

  const role = result.role.toLowerCase();

  if (role !== "student" && role !== "teacher") {
    throw new Error("The server returned an unsupported account role.");
  }

  return {
    userId: result.userId,
    name: result.name,
    email: result.email,
    role
  };
}

function Shell({ title, sub, children }) {
  return (
    <div className="auth">
      <div className="logo" style={{ fontSize: "1.8em" }}>
        LearnLink
      </div>

      <p className="mut">Grade 6 English • Cause and Effect</p>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>{title}</h2>
        <p className="mut">{sub}</p>
        {children}
      </div>
    </div>
  );
}

const LOGIN_ICON_CONTENT = {
  book: (
    <>
      <path d="M12 7v14" />
      <path d="M3 18V5.6A1.6 1.6 0 0 1 4.6 4H8a4 4 0 0 1 4 4 4 4 0 0 1 4-4h3.4A1.6 1.6 0 0 1 21 5.6V18" />
      <path d="M3 18c1.2-1 2.8-1.5 5-1.5 1.6 0 3 .7 4 2" />
      <path d="M21 18c-1.2-1-2.8-1.5-5-1.5-1.6 0-3 .7-4 2" />
    </>
  ),
  cap: (
    <>
      <path d="m2 10 10-5 10 5-10 5-10-5Z" />
      <path d="M6 12v5c3.5 2.6 8.5 2.6 12 0v-5" />
      <path d="M22 10v6" />
    </>
  ),
  sparkle: (
    <>
      <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
      <path d="m19 16 .9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z" />
    </>
  ),
  quiz: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4.5V3h6v1.5" />
      <path d="m9 13 2 2 4-4" />
      <path d="M9 8h6" />
    </>
  ),
  progress: (
    <>
      <path d="M4 19V5" />
      <path d="M4 19h17" />
      <path d="M8 16v-4h3v4" />
      <path d="M14 16V8h3v8" />
    </>
  ),
  insights: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8M12 17v4M7 12l3-3 2 2 4-4" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  lock: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  eyeOff: (
    <>
      <path d="m3 3 18 18M10.6 6.2A10.7 10.7 0 0 1 12 6c6.5 0 10 6 10 6a16 16 0 0 1-3 3.7M6.2 6.3C3.5 8 2 12 2 12s3.5 6 10 6c1 0 1.9-.1 2.7-.4" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  )
};

function LoginIcon({ name, className = "" }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      focusable="false"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      {LOGIN_ICON_CONTENT[name]}
    </svg>
  );
}

const Roles = ({ role, setRole }) => (
  <div className="seg" style={{ margin: "10px 0" }}>
    {["student", "teacher"].map(r => (
      <button
        key={r}
        className={"opt" + (role === r ? " sel" : "")}
        onClick={() => setRole(r)}
      >
        {r[0].toUpperCase() + r.slice(1)}
      </button>
    ))}
  </div>
);

export function Login({ go, signIn }) {

  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);

  const submit = async () => {
    if (submitting.current) return;

    setErr("");

    if (!email.trim() || !pw) {
      setErr("Enter your email and password.");
      return;
    }

    submitting.current = true;
    setLoading(true);

    try {
      signIn(
        await postAuth("login", {
          email: email.trim(),
          password: pw
        })
      );
    } catch (error) {
      setErr(error.message);
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-watermarks" aria-hidden="true">
        <LoginIcon name="book" className="login-watermark watermark-book" />
        <LoginIcon name="cap" className="login-watermark watermark-cap" />
        <LoginIcon name="progress" className="login-watermark watermark-progress" />
        <LoginIcon name="sparkle" className="login-watermark watermark-sparkle" />
        <LoginIcon name="quiz" className="login-watermark watermark-quiz" />
      </div>

      <header className="login-brand">
        <div className="login-brand-icon">
          <LoginIcon name="book" />
        </div>
        <div>
          <div className="login-brand-title">LearnLink</div>
          <p>Interactive Classroom &amp; Assessment Platform</p>
        </div>
      </header>

      <main className="login-layout">
        <section className="login-hero" aria-labelledby="login-hero-title">
          <div className="login-pill">
            <LoginIcon name="sparkle" />
            Modern Classroom Learning
          </div>

          <h1 id="login-hero-title">
            Transform Your
            <span>Learning Journey</span>
          </h1>

          <p className="login-hero-copy">
            Structured lessons, interactive quizzes, and real-time progress tracking designed for students and teachers.
          </p>

          <div className="login-feature-grid">
            <article className="login-feature-card feature-blue">
              <div className="login-feature-icon">
                <LoginIcon name="book" />
              </div>
              <div>
                <h2>Structured Lessons</h2>
                <p>Clear, guided modules</p>
              </div>
            </article>

            <article className="login-feature-card feature-purple">
              <div className="login-feature-icon">
                <LoginIcon name="quiz" />
              </div>
              <div>
                <h2>Interactive Quizzes</h2>
                <p>Instant scoring &amp; feedback</p>
              </div>
            </article>

            <article className="login-feature-card feature-teal">
              <div className="login-feature-icon">
                <LoginIcon name="progress" />
              </div>
              <div>
                <h2>Student Progress</h2>
                <p>Track completion &amp; mastery</p>
              </div>
            </article>

            <article className="login-feature-card feature-pink">
              <div className="login-feature-icon">
                <LoginIcon name="insights" />
              </div>
              <div>
                <h2>Class Insights</h2>
                <p>Real-time teacher analytics</p>
              </div>
            </article>
          </div>
        </section>

        <section className="login-panel" aria-labelledby="login-card-title">
          <div className="login-card">
            <div className="login-card-heading">
              <div className="login-card-icon">
                <LoginIcon name="cap" />
              </div>
              <h2 id="login-card-title">Welcome Back!</h2>
              <p>Sign in to continue your learning</p>
            </div>

            <div className="login-field">
              <label htmlFor="em">Email</label>
              <div className="login-input-wrap">
                <LoginIcon name="mail" className="login-input-icon" />
                <input
                  id="em"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="pw">Password</label>
              <div className="login-input-wrap">
                <LoginIcon name="lock" className="login-input-icon" />
                <input
                  id="pw"
                  type={passwordVisible ? "text" : "password"}
                  value={pw}
                  onChange={e => setPw(e.target.value)}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="login-password-toggle"
                  onClick={() => setPasswordVisible(visible => !visible)}
                  aria-label={passwordVisible ? "Hide password" : "Show password"}
                  aria-pressed={passwordVisible}
                >
                  <LoginIcon name={passwordVisible ? "eye" : "eyeOff"} />
                </button>
              </div>
            </div>

            <p className="login-forgot-row">
              <button className="link" onClick={() => go("reset")}>
                Forgot password?
              </button>
            </p>

            {err && <p className="fb wrong" role="alert">{err}</p>}

            <button
              className="btn w login-submit"
              onClick={submit}
              disabled={loading}
            >
              {loading ? "Logging in..." : "Log in"}
            </button>

            <p className="login-signup">
              Don't have an account?{" "}
              <button
                className="login-inline-link"
                onClick={() => go("register")}
              >
                Create an account
              </button>
            </p>
          </div>
        </section>
      </main>

      <footer className="login-footer">
        © 2026 LearnLink. Empowering students and teachers.
      </footer>
    </div>
  );
}

export function Register({ go, signIn }) {
  const [role, setRole] = useState("student");
  const [f, setF] = useState({
    name: "",
    email: "",
    pw: "",
    pc: ""
  });
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);
  const submitting = useRef(false);

  const set = k => e => {
    setF(current => ({ ...current, [k]: e.target.value }));
    if (err) setErr("");
  };

  const submit = async () => {
    if (submitting.current) return;

    setErr("");

    const name = f.name.trim();
    const email = f.email.trim();

    if (!name) {
      setErr("Please enter your full name.");
      return;
    }

    if (!email) {
      setErr("Please enter your email address.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErr("Please enter a valid email address.");
      return;
    }

    if (!f.pw) {
      setErr("Please enter a password.");
      return;
    }

    if (f.pw.length < 8) {
      setErr("Your password must contain at least 8 characters.");
      return;
    }

    if (!f.pc) {
      setErr("Please confirm your password.");
      return;
    }

    if (f.pw !== f.pc) {
      setErr("Your passwords do not match. Please check both fields.");
      return;
    }

    submitting.current = true;
    setLoading(true);

    try {
      await postAuth("register", {
        fullName: name,
        email,
        password: f.pw,
        role: role === "student" ? "Student" : "Teacher"
      });

      const account = await postAuth("login", {
        email,
        password: f.pw
      });

      signIn(account);
    } catch (error) {
      setErr(error.message || "We couldn't create your account. Please try again.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <Shell
      title="Create your account"
      sub="Choose your role to get started."
    >
      <Roles role={role} setRole={setRole} />

      <div className="register-field">
        <label htmlFor="fn">Full name</label>
        <input
          id="fn"
          type="text"
          value={f.name}
          onChange={set("name")}
          placeholder="Enter your full name"
          autoComplete="name"
        />
      </div>

      <div className="register-field">
        <label htmlFor="em">Email</label>
        <input
          id="em"
          type="email"
          value={f.email}
          onChange={set("email")}
          placeholder="you@example.com"
          autoComplete="email"
        />
      </div>

      <div className="register-field">
        <label htmlFor="pw">Password</label>
        <div className="register-password-wrap">
          <input
            id="pw"
            type={passwordVisible ? "text" : "password"}
            value={f.pw}
            onChange={set("pw")}
            placeholder="At least 8 characters"
            autoComplete="new-password"
          />
          <button
            type="button"
            className="register-password-toggle"
            onClick={() => setPasswordVisible(visible => !visible)}
            aria-label={passwordVisible ? "Hide password" : "Show password"}
            aria-pressed={passwordVisible}
          >
            <LoginIcon name={passwordVisible ? "eye" : "eyeOff"} />
          </button>
        </div>
      </div>

      <div className="register-field">
        <label htmlFor="pc">Confirm password</label>
        <div className="register-password-wrap">
          <input
            id="pc"
            type={confirmPasswordVisible ? "text" : "password"}
            value={f.pc}
            onChange={set("pc")}
            placeholder="Re-enter your password"
            autoComplete="new-password"
          />
          <button
            type="button"
            className="register-password-toggle"
            onClick={() => setConfirmPasswordVisible(visible => !visible)}
            aria-label={confirmPasswordVisible ? "Hide confirmation password" : "Show confirmation password"}
            aria-pressed={confirmPasswordVisible}
          >
            <LoginIcon name={confirmPasswordVisible ? "eye" : "eyeOff"} />
          </button>
        </div>
      </div>

      {err && <p className="fb wrong" role="alert">{err}</p>}

      <button
        className="btn w"
        onClick={submit}
        disabled={loading}
      >
        {loading ? "Creating account..." : "Create account"}
      </button>

      <p>
        <button className="link" onClick={() => go("login")}>
          Already have an account? Log in
        </button>
      </p>
    </Shell>
  );
}

export function Reset({ go }) {
  const [message, setMessage] = useState(false);

  return (
    <Shell
      title="Password Reset Unavailable"
      sub="Password reset is not available yet. Please contact your teacher or school administrator for help accessing your account."
    >
      <label htmlFor="em">Email</label>
      <input id="em" type="email" placeholder="you@school.edu" />

      <br />

      {message && (
        <p className="fb wrong" role="status">
          Password reset is not available yet. Please contact your teacher or school administrator for help accessing your account.
        </p>
      )}

      <button className="btn w" onClick={() => setMessage(true)}>
        Send reset link
      </button>

      <p>
        <button className="link" onClick={() => go("login")}>
          Back to log in
        </button>
      </p>
    </Shell>
  );
}
