
import { useState, useEffect, useRef } from "react";
import { NAV } from "./data";
import { getCsrfToken } from "./api";
import { API_URL } from "./config/api";
import { Login, Register, Reset } from "./pages/Auth";
import { Home, Lessons, Lesson, Quiz, Progress, Profile, StudentIcon } from "./pages/Student";
import { Panel, StudentDetail, Perf, EditLesson, CreateQuiz } from "./pages/Teacher";

const STUDENT_NAV_ITEMS = [
  ["home", "Dashboard", "home"],
  ["lessons", "Lessons", "book"],
  ["quiz", "Quizzes", "quiz"],
  ["progress", "Progress", "progress"]
];

const TEACHER_NAV_ITEMS = [
  ["panel", "Class", "home"],
  ["edit", "Lessons", "book"],
  ["create-quiz", "Create Quiz", "quiz"],
  ["perf", "Progress", "progress"]
];

function DashboardShell({ user, view, active, pages, go, logout, navItems }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0])
    .join("")
    .toUpperCase();

  const navigate = destination => {
    setMobileNavOpen(false);
    go(destination);
  };

  const handleLogout = () => {
    setMobileNavOpen(false);
    logout();
  };

  return (
    <div id="app" className={`student-app ${user.role}-app`}>
      <aside
        id="student-sidebar"
        className={`student-sidebar${mobileNavOpen ? " is-open" : ""}`}
      >
        <div className="student-sidebar-brand">
          <StudentIcon name="cap" />
          <span>LearnLink</span>
        </div>

        <nav className="student-side-nav" aria-label={`${user.role} navigation`}>
          {navItems.map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              className={`student-side-link${active === id ? " is-active" : ""}`}
              aria-current={active === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <StudentIcon name={icon} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="student-sidebar-bottom">
          <div className="student-sidebar-secondary">
            <button
              type="button"
              className={`student-side-link${active === "profile" ? " is-active" : ""}`}
              aria-current={active === "profile" ? "page" : undefined}
              onClick={() => navigate("profile")}
            >
              <StudentIcon name="settings" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              className="student-side-link"
              onClick={handleLogout}
            >
              <StudentIcon name="logout" />
              <span>Logout</span>
            </button>
          </div>

          <div className="student-sidebar-inspiration">
            <span className="student-sidebar-book" aria-hidden="true">
              <StudentIcon name="book" />
            </span>
            <p>Learn today,<br />lead tomorrow.</p>
          </div>
        </div>
      </aside>

      {mobileNavOpen && (
        <button
          type="button"
          className="student-sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <div className="student-main-shell">
        <header className="student-utility-bar">
          <button
            type="button"
            className="student-menu-toggle"
            aria-label={mobileNavOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-controls="student-sidebar"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen(open => !open)}
          >
            <StudentIcon name={mobileNavOpen ? "close" : "menu"} />
          </button>

          <div className="student-utility-actions">
            <span className="student-notification-icon" aria-hidden="true">
              <StudentIcon name="bell" />
            </span>

            <button
              type="button"
              className="student-profile-link"
              onClick={() => navigate("profile")}
              aria-label={`Open ${user.name}'s profile and accessibility settings`}
            >
              <span className="student-avatar">{initials || "?"}</span>
              <span className="student-profile-name">{user.name}</span>
              <StudentIcon name="chevron" />
            </button>
          </div>
        </header>

        <main className="student-main-content">
          {pages[view] || pages.home}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState("login");
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [stu, setStu] = useState(0);
  const [selectedTopic, setSelectedTopic] = useState(null);

  const logoutInProgress = useRef(false);

  useEffect(() => {
    let active = true;

    const restoreSession = async () => {
      try {
        const response = await fetch(`${API_URL}/auth/api/me`, {
          credentials: "include"
        });

        if (!response.ok) {
          throw new Error("No active session.");
        }

        const account = await response.json();
        const role =
          typeof account?.role === "string"
            ? account.role.toLowerCase()
            : "";

        if (
          account?.userId == null ||
          !account.name ||
          !account.email ||
          (role !== "teacher" && role !== "student")
        ) {
          throw new Error("The server returned an invalid account.");
        }

        if (active) {
          setUser({
            userId: account.userId,
            name: account.name,
            email: account.email,
            role
          });

          const savedView = sessionStorage.getItem("learnlink_view");
          const roleViews = NAV[role].map(([id]) => id);

          const canRestoreSavedView =
            roleViews.includes(savedView) &&
            !(role === "student" && savedView === "quiz" && !selectedTopic);

          setView(
            canRestoreSavedView
              ? savedView
              : role === "teacher"
                ? "panel"
                : "home"
          );
        }
      } catch {
        if (active) {
          setUser(null);
          setView("login");
        }
      } finally {
        if (active) {
          setCheckingSession(false);
        }
      }
    };

    restoreSession();

    return () => {
      active = false;
    };
  }, []);

  const go = v => {
  sessionStorage.setItem("learnlink_view", v);
  setView(v);
  window.scrollTo(0, 0);
};

  const signIn = u => {
    setSelectedTopic(null);
    setUser(u);
    go(u.role === "teacher" ? "panel" : "home");
  };

  const logout = async () => {
    if (logoutInProgress.current) return;

    logoutInProgress.current = true;

    try {
      const { token, headerName } = await getCsrfToken();

      const response = await fetch(`${API_URL}/auth/api/logout`, {
        method: "POST",
        credentials: "include",
        headers: {
          [headerName]: token
        }
      });

      if (!response.ok) {
        throw new Error(`Logout request failed (${response.status}).`);
      }
    } catch (error) {
      console.error(
        "Backend logout failed; clearing frontend state anyway.",
        error
      );
    } finally {
      setSelectedTopic(null);
      setUser(null);
      go("login");
      logoutInProgress.current = false;
    }
  };

  const selectTopic = topic => {
    setSelectedTopic(topic);
    go("lesson");
  };

  if (checkingSession) {
    return (
      <div id="app">
        <main>Checking session...</main>
      </div>
    );
  }

  if (!user) {
    const A = { login: Login, register: Register, reset: Reset }[view] || Login;
    return <A go={go} signIn={signIn} />;
  }

  const pages = {
    home: <Home user={user} go={go} />,
    lessons: <Lessons onSelectTopic={selectTopic} />,
    lesson: <Lesson go={go} topic={selectedTopic} />,
    quiz: <Quiz go={go} topic={selectedTopic} />,
    progress: <Progress />,
    profile: <Profile user={user} logout={logout} />,
    panel: <Panel go={go} pick={setStu} />,
    student: <StudentDetail i={stu} go={go} />,
    perf: <Perf />,
    edit: <EditLesson />,
    "create-quiz": <CreateQuiz />
  };

  const active = { lesson: "lessons", student: "panel" }[view] || view;

  if (user.role === "student" || user.role === "teacher") {
    const navItems =
      user.role === "teacher"
        ? TEACHER_NAV_ITEMS
        : STUDENT_NAV_ITEMS;

    return (
      <DashboardShell
        user={user}
        view={view}
        active={active}
        pages={pages}
        go={go}
        logout={logout}
        navItems={navItems}
      />
    );
  }

  return (
    <div id="app" style={{ flexDirection: "column" }}>
      <header className="topbar">
        <div className="logo topbar-brand">LearnLink</div>

        <nav className="topbar-nav" aria-label="Main navigation">
          {NAV[user.role].map(([id, label, icon]) => (
            <button
              key={id}
              className={active === id ? "on" : ""}
              onClick={() => go(id)}
            >
              <span aria-hidden="true">{icon}</span>
              {label}
            </button>
          ))}
        </nav>

        <div className="topbar-profile" aria-label="Signed-in user">
          <b className="topbar-profile-name" title={user.name}>
            {user.name}
          </b>
                    <div className="mut topbar-profile-meta">
            {user.role}
          </div>
        </div>
      </header>

      <main>{pages[view]}</main>
    </div>
  );
}
