
import { useState, useEffect } from "react";
import { Bar } from "../ui";
import { API_URL } from "../config/api";
import { getCsrfToken } from "../api";

const QUIZ_TITLES_BY_ID = { 1: "Cause and Effect Quiz" };

async function getApiData(path, name) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      credentials: "include"
    });
  } catch {
    throw new Error(`Could not reach the backend while loading ${name}. Check that the server is running.`);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.detail || data?.message || `Could not load ${name} (${response.status}).`);
  }
  return data;
}

async function getApiCollection(path, name) {
  const data = await getApiData(path, name);
  if (!Array.isArray(data)) {
    throw new Error(`The backend returned an unexpected ${name} response.`);
  }
  return data;
}

async function getStudentDashboard() {
  const data = await getApiData("/student/api/dashboard", "lesson progress");
  if (!data
      || typeof data !== "object"
      || Array.isArray(data)
      || !Number.isInteger(data.totalLessons)
      || data.totalLessons < 0
      || !Number.isInteger(data.completedLessons)
      || data.completedLessons < 0
      || data.completedLessons > data.totalLessons
      || !(data.lessonCompletionPercentage === null
        || (Number.isFinite(data.lessonCompletionPercentage)
          && data.lessonCompletionPercentage >= 0
          && data.lessonCompletionPercentage <= 100))
      || !Object.prototype.hasOwnProperty.call(data, "enrollment")) {
    throw new Error("The backend returned an unexpected lesson progress response.");
  }
  return data;
}

function useStudentDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getStudentDashboard()
      .then(data => {
        if (active) setDashboard(data);
      })
      .catch(fetchError => {
        if (active) setError(fetchError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  return { dashboard, loading, error };
}

function LessonProgressSummary({ dashboard, loading, error, compact = false }) {
  if (loading) return <p className="mut" role="status">Loading lesson progress...</p>;
  if (error) return <p className="fb wrong" role="alert">{error}</p>;
  if (!dashboard) return <p className="mut">Lesson progress is unavailable.</p>;
  if (!dashboard.enrollment) {
    return <p className="mut">You are not enrolled in a class yet, so lesson progress is unavailable.</p>;
  }
  if (dashboard.totalLessons === 0) {
    return <p className="mut">No lessons are currently assigned to your class.</p>;
  }

  const percentage = dashboard.lessonCompletionPercentage === null
    ? Math.round(dashboard.completedLessons / dashboard.totalLessons * 100)
    : dashboard.lessonCompletionPercentage;

  return (<>
    {!compact && <div className="dashboard-progress-value">{percentage}%</div>}
    <Bar p={percentage} />
    <p className={compact ? "mut" : "dashboard-progress-note"}>
      {compact && `${percentage}% • `}
      {dashboard.completedLessons} of {dashboard.totalLessons} lessons completed{compact ? "" : "."}
    </p>
  </>);
}

async function postApiData(path, body) {
  const { token, headerName } = await getCsrfToken();
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        [headerName]: token
      },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error("Could not reach the backend while submitting the quiz. Check that the server is running.");
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.detail || data?.message || `Quiz submission failed (${response.status}).`);
  }
  return data;
}

async function putApiData(path, topicId) {
  const { token, headerName } = await getCsrfToken();
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: "PUT",
      credentials: "include",
      headers: { [headerName]: token }
    });
  } catch {
    throw new Error("Could not reach the backend while syncing lesson progress. Check that the server is running.");
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.detail || data?.message || `Lesson progress sync failed (${response.status}).`);
  }
  if (!data || data.completed !== true || String(data.topicId) !== String(topicId)) {
    throw new Error("The backend did not confirm completion for this lesson.");
  }
  return data;
}

const STUDENT_ICON_CONTENT = {
  home: <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10Z" />,
  book: (
    <>
      <path d="M12 7v14" />
      <path d="M3 18V5.6A1.6 1.6 0 0 1 4.6 4H8a4 4 0 0 1 4 4 4 4 0 0 1 4-4h3.4A1.6 1.6 0 0 1 21 5.6V18" />
      <path d="M3 18c1.2-1 2.8-1.5 5-1.5 1.6 0 3 .7 4 2" />
      <path d="M21 18c-1.2-1-2.8-1.5-5-1.5-1.6 0-3 .7-4 2" />
    </>
  ),
  quiz: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4.5V3h6v1.5m-6 7 2 2 4-4M9 8h6" />
    </>
  ),
  progress: (
    <>
      <path d="M4 19V5m0 14h17" />
      <path d="M8 16v-4h3v4m3 0V8h3v8" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  star: <path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3-4.6-4.5 6.3-.9L12 2.8Z" />,
  play: <path d="m8 5 11 7-11 7V5Z" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  cap: (
    <>
      <path d="m2 10 10-5 10 5-10 5-10-5Z" />
      <path d="M6 12v5c3.5 2.6 8.5 2.6 12 0v-5m4-2v6" />
    </>
  ),
  plane: <path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13" />,
  trophy: (
    <>
      <path d="M8 21h8m-4-4v4M7 4h10v6a5 5 0 0 1-10 0V4Z" />
      <path d="M7 6H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="m19.4 15 .1.1 1.1 1.9-1.7 2.9-2.2-.5a8 8 0 0 1-1.7 1l-.5 2.2h-3.4l-.5-2.2a8 8 0 0 1-1.7-1l-2.2.5-1.7-2.9 1.1-1.9a8 8 0 0 1 0-2l-1.1-1.9 1.7-2.9 2.2.5a8 8 0 0 1 1.7-1l.5-2.2h3.4l.5 2.2a8 8 0 0 1 1.7 1l2.2-.5 1.7 2.9-1.1 1.9a8 8 0 0 1 0 2Z" />
    </>
  ),
  logout: (
    <>
      <path d="M10 17v3H4V4h6v3m5 10 5-5-5-5m5 5H9" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
  chevron: <path d="m7 10 5 5 5-5" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />
};

export function StudentIcon({ name, className = "" }) {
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
      {STUDENT_ICON_CONTENT[name]}
    </svg>
  );
}

function formatQuizScore(attempt) {
  if (!Number.isFinite(attempt?.score)) return "—";
  return Number.isInteger(attempt.totalQuestions) && attempt.totalQuestions > 0
    ? `${attempt.score}/${attempt.totalQuestions}`
    : String(attempt.score);
}

function formatAttemptDate(value) {
  if (typeof value !== "string" || !value) return "Date unavailable";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

export function Home({ user, go }) {
  const [attempts, setAttempts] = useState([]);
  const [attemptsLoading, setAttemptsLoading] = useState(true);
  const [attemptsError, setAttemptsError] = useState("");
  const dashboardProgress = useStudentDashboard();

  useEffect(() => {
    let active = true;
    getApiCollection("/quiz/api/my-attempts", "quiz history")
      .then(data => {
        if (active) setAttempts(data);
      })
      .catch(error => {
        if (active) setAttemptsError(error.message);
      })
      .finally(() => {
        if (active) setAttemptsLoading(false);
      });
    return () => { active = false; };
  }, []);

  const recentAttempts = [...attempts]
    .sort((a, b) => String(b.dateTaken ?? "").localeCompare(String(a.dateTaken ?? ""))
      || b.attemptId - a.attemptId)
    .slice(0, 3);
  const latestAttempt = recentAttempts[0];
  const dashboard = dashboardProgress.dashboard;
  const enrollment = dashboard?.enrollment;
  const lessons = Array.isArray(dashboard?.lessons) ? dashboard.lessons : [];
  const nextLesson = lessons.find(lesson => lesson.completed === false);
  const subjects = [...new Set(lessons
    .map(lesson => lesson.subjectName)
    .filter(subjectName => typeof subjectName === "string" && subjectName.trim()))];
  const classInfo = dashboardProgress.loading
    ? "Loading class details..."
    : dashboardProgress.error
      ? "Class details unavailable"
      : !enrollment
        ? "No class enrolled"
        : [
          enrollment.gradeLevel == null ? null : `Grade ${enrollment.gradeLevel}`,
          ...subjects
        ].filter(Boolean).join(" • ") || "Class details unavailable";
  const completedLessons = dashboardProgress.loading
    ? "…"
    : dashboardProgress.error || !enrollment
      ? "—"
      : dashboard.completedLessons;
  const quizAttemptCount = attemptsLoading ? "…" : attemptsError ? "—" : attempts.length;
  const latestQuizScore = attemptsLoading
    ? "…"
    : attemptsError || !latestAttempt
      ? "—"
      : formatQuizScore(latestAttempt);
  const firstName = user.name.trim().split(/\s+/)[0] || user.name;
  const continueTitle = dashboardProgress.loading
    ? "Loading your lessons..."
    : dashboardProgress.error
      ? "Lessons unavailable"
      : !enrollment
        ? "Join a class to get started"
        : nextLesson?.title
          || (dashboard.totalLessons === 0 ? "No lessons assigned yet" : "All lessons completed");
  const continueDescription = nextLesson?.subjectName
    ? `Continue with your ${nextLesson.subjectName} lesson.`
    : nextLesson
      ? "Pick up where you left off and keep learning."
      : dashboardProgress.error
        ? "Your assigned lessons could not be loaded."
        : !enrollment
          ? "Your assigned lessons will appear here after you enroll in a class."
          : dashboard.totalLessons === 0
            ? "There are no lessons assigned to your class yet."
            : "You have completed all currently assigned lessons.";

  return (
    <div className="student-dashboard student-dashboard-modern">
      <header className="student-dashboard-heading">
        <div className="student-dashboard-welcome">
          <h1>Welcome back, {firstName}! <span aria-hidden="true">👋</span></h1>
          <p>Keep going with your lessons and track your progress.</p>
        </div>
        <span className="student-class-badge"><StudentIcon name="book" />{classInfo}</span>
      </header>

      <section className="dashboard-metrics-grid" aria-label="Learning overview">
        <article className="dashboard-progress-card">
          <div className="dashboard-progress-copy">
            <p className="dashboard-progress-label">Your Learning Progress</p>
            <LessonProgressSummary {...dashboardProgress} />
          </div>
          <span className="dashboard-trophy-icon"><StudentIcon name="trophy" /></span>
        </article>

        <article className="card dashboard-metric-card">
          <span className="dashboard-metric-icon"><StudentIcon name="book" /></span>
          <strong>{completedLessons}</strong>
          <p>Lessons Completed</p>
        </article>
        <article className="card dashboard-metric-card">
          <span className="dashboard-metric-icon"><StudentIcon name="quiz" /></span>
          <strong>{quizAttemptCount}</strong>
          <p>Quiz Attempts</p>
        </article>
        <article className="card dashboard-metric-card">
          <span className="dashboard-metric-icon dashboard-metric-icon-gold"><StudentIcon name="star" /></span>
          <strong>{latestQuizScore}</strong>
          <p>Latest Quiz Score</p>
        </article>
      </section>

      <section className="dashboard-feature-grid" aria-label="Learning activity">
        <article className="card dashboard-continue-card">
          <header className="dashboard-section-heading">
            <h2><StudentIcon name="play" />Continue Learning</h2>
            <button type="button" className="dashboard-view-all" onClick={() => go("lessons")}>View All <span aria-hidden="true">→</span></button>
          </header>
          <div className="dashboard-continue-content">
            <div className="dashboard-lesson-illustration" aria-hidden="true">
              <span className="dashboard-lesson-glow" />
              <StudentIcon name="book" />
            </div>
            <div className="dashboard-lesson-copy">
              <h3>{continueTitle}</h3>
              <p>{continueDescription}</p>
              <button type="button" className="btn dashboard-continue-button" onClick={() => go("lessons")}>
                <StudentIcon name="play" />{nextLesson ? "Continue Lesson" : "View Lessons"}
              </button>
            </div>
          </div>
        </article>

        <article className="card dashboard-recent-card">
          <header className="dashboard-section-heading">
            <h2><StudentIcon name="clock" />Recent Quiz Activity</h2>
            <button type="button" className="dashboard-view-all" onClick={() => go("progress")}>View All <span aria-hidden="true">→</span></button>
          </header>
          {attemptsLoading
            ? <p className="mut" role="status">Loading quiz activity...</p>
            : attemptsError
              ? <p className="fb wrong" role="alert">{attemptsError}</p>
              : recentAttempts.length === 0
                ? <p className="mut dashboard-activity-empty">No quiz attempts yet. Complete a quiz to see your activity here.</p>
                : <div className="dashboard-activity-list" role="list">
                  {recentAttempts.map(attempt => (
                    <article className="dashboard-activity-row" key={attempt.attemptId} role="listitem">
                      <span className="dashboard-activity-icon"><StudentIcon name="quiz" /></span>
                      <strong>{QUIZ_TITLES_BY_ID[attempt.quizId] || `Quiz #${attempt.quizId}`}</strong>
                      <time dateTime={attempt.dateTaken}>{formatAttemptDate(attempt.dateTaken)}</time>
                      <span className="dashboard-activity-score">{formatQuizScore(attempt)}</span>
                    </article>
                  ))}
                </div>}
        </article>
      </section>

      <section className="dashboard-encouragement" aria-label="Encouragement">
        <span className="dashboard-encouragement-cap"><StudentIcon name="cap" /></span>
        <div>
          <h2>You're doing great!</h2>
          <p>Keep up the good work on your LearnLink journey.</p>
        </div>
        <StudentIcon name="plane" className="dashboard-encouragement-plane" />
      </section>
    </div>
  );
}

export function Lessons({ onSelectTopic }) {
  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [topicsLoadFailed, setTopicsLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;

    Promise.allSettled([
      getApiCollection("/subject/api/getAllSubjects", "subjects"),
      getApiCollection("/topic/api/getAllTopics", "topics")
    ]).then(([subjectsResult, topicsResult]) => {
      if (!active) return;

      const errors = [];
      const subjects = subjectsResult.status === "fulfilled" ? subjectsResult.value : [];
      if (subjectsResult.status === "rejected") {
        errors.push(`Subjects: ${subjectsResult.reason.message}`);
      }

      if (topicsResult.status === "fulfilled") {
        setTopics(topicsResult.value.map(topic => ({
          ...topic,
          subject: subjects.find(subject => String(subject.subjectId) === String(topic.subjectId))
        })));
      } else {
        setTopicsLoadFailed(true);
        errors.push(`Topics: ${topicsResult.reason.message}`);
      }

      setError(errors.join(" "));
      setLoading(false);
    });

    return () => { active = false; };
  }, []);

  return (
    <div className="lessons-page">
      <header className="lessons-page-header">
        <p className="lessons-eyebrow">Learning library</p>
        <h1>Your Lessons</h1>
        <p className="mut">Explore your subjects and choose a lesson to start learning.</p>
      </header>

      {error && <p className="fb wrong" role="alert">{error}</p>}

      {loading
        ? <div className="card lessons-state" role="status"><p className="mut">Loading lessons...</p></div>
        : topics.length === 0
          ? <div className="card lessons-state">
            <p className="mut">{topicsLoadFailed ? "Lessons could not be loaded." : "No lessons are available yet."}</p>
          </div>
          : <section className="lessons-grid" aria-label="Available lessons">
            {topics.map((topic, index) => (
              <button
                type="button"
                className="lessons-card"
                key={topic.topicId ?? `${topic.subjectId}-${index}`}
                onClick={() => onSelectTopic(topic)}
              >
                <span className="tag lessons-subject">{topic.subject?.name || "Subject unavailable"}</span>
                <span className="lessons-card-title">{topic.title || "Untitled topic"}</span>
                <span className="lessons-card-footer">
                  <span className="lessons-card-open">Open lesson</span>
                  <span className="lessons-card-arrow" aria-hidden="true">→</span>
                </span>
              </button>
            ))}
          </section>}

      <button
        className="btn w lessons-continue"
        onClick={() => topics[0] && onSelectTopic(topics[0])}
        disabled={loading || topics.length === 0}
      >
        Continue lesson
      </button>
    </div>
  );
}

export function Lesson({ go, topic }) {
  if (!topic) {
    return (
      <div className="lesson-page">
        <header className="lesson-header">
          <p className="lesson-eyebrow">Lesson</p>
          <h1>No lesson selected</h1>
          <p className="mut">Choose a lesson from the lessons list to view its content.</p>
        </header>
        <button className="btn s lesson-secondary-action" onClick={() => go("lessons")}>
          Browse lessons
        </button>
      </div>
    );
  }

  return (
    <div className="lesson-page">
      <header className="lesson-header">
        <span className="tag lesson-subject-label">{topic.subject?.name || "Subject unavailable"}</span>
        <h1>{topic.title || "Untitled topic"}</h1>
        <p className="mut">Review the lesson below, then take the quiz when you’re ready.</p>
      </header>

      <article className="card lesson-reading-card" aria-labelledby="lesson-reading-title">
        <h2 id="lesson-reading-title">Lesson content</h2>
        <div className="lesson-reading-content">
          {topic.lessonContent
            ? <p className="lesson-reading-text">{topic.lessonContent}</p>
            : <p className="mut lesson-empty-content">No lesson content is available.</p>}
        </div>
      </article>

      <div className="lesson-actions">
        <button className="btn lesson-primary-action" onClick={() => go("quiz")}>Take Quiz</button>
        <button className="btn s lesson-secondary-action" onClick={() => go("lessons")}>Back to lessons</button>
      </div>
    </div>
  );
}

const QUIZ_BY_TOPIC_ID = { 1: 1 };

export function Quiz({ go, topic }) {
  const quizId = topic ? QUIZ_BY_TOPIC_ID[topic.topicId] : null;
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [grade, setGrade] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [progressSyncing, setProgressSyncing] = useState(false);
  const [progressSyncWarning, setProgressSyncWarning] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    setQuestions([]);

    if (quizId == null) {
      setLoadError("A quiz is not connected to this lesson yet.");
      setLoading(false);
      return () => { active = false; };
    }

    getApiCollection(`/question/api/quiz/${quizId}`, "quiz questions")
      .then(data => {
        const safeQuestions = data.map(question => ({
          questionId: question.questionId,
          questionText: question.questionText,
          options: question.options
        }));
        if (safeQuestions.some(question =>
          question.questionId == null || !question.questionText
          || !Array.isArray(question.options) || question.options.length === 0)) {
          throw new Error("The backend returned a question without its text or answer options.");
        }
        if (active) setQuestions(safeQuestions);
      })
      .catch(error => {
        if (active) setLoadError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [quizId, loadAttempt]);

  const restart = () => {
    setIndex(0);
    setAnswers({});
    setGrade(null);
    setSubmitError("");
    setProgressSyncing(false);
    setProgressSyncWarning("");
  };

  const navigateToQuestion = questionIndex => {
    if (submitting || questionIndex < 0 || questionIndex >= questions.length) return;
    setIndex(questionIndex);
    setSubmitError("");
  };

  const submitQuiz = async () => {
    if (submitting) return;

    const unansweredCount = questions.filter(question => !answers[question.questionId]).length;
    if (unansweredCount > 0) {
      setSubmitError(
        `Please answer all questions before submitting. ${unansweredCount} question${unansweredCount === 1 ? " is" : "s are"} unanswered.`
      );
      return;
    }

    setSubmitError("");
    setProgressSyncWarning("");
    setSubmitting(true);
    try {
      const result = await postApiData(`/quiz/api/${quizId}/grade`, {
        answers: questions.map(item => ({
          questionId: item.questionId,
          answer: answers[item.questionId]
        }))
      });
      if (!result || !Array.isArray(result.feedback)
          || !Number.isFinite(result.score) || !Number.isFinite(result.totalQuestions)
          || !Number.isFinite(result.percentage) || typeof result.passed !== "boolean") {
        throw new Error("The backend returned an unexpected grading response.");
      }
      setGrade(result);
      if (result.passed) {
        if (!Number.isInteger(topic?.topicId) || topic.topicId <= 0) {
          setProgressSyncWarning("Quiz passed, but lesson progress could not be synced because the lesson ID is unavailable.");
        } else {
          setProgressSyncing(true);
          try {
            const topicId = topic.topicId;
            await putApiData(
              `/lesson/api/topics/${encodeURIComponent(topicId)}/completion`,
              topicId
            );
          } catch (syncError) {
            setProgressSyncWarning(`Quiz passed, but lesson progress could not be synced: ${syncError.message}`);
          } finally {
            setProgressSyncing(false);
          }
        }
      }
    } catch (error) {
      setSubmitError(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <><h1>{topic?.title || "Quiz"}</h1><div className="card"><p className="mut">Loading quiz questions...</p></div></>;
  }

  if (loadError) {
    return (<>
      <h1>{topic?.title || "Quiz"}</h1>
      <div className="fb wrong" role="alert">{loadError}</div>
      {quizId != null && <button className="btn s" onClick={() => setLoadAttempt(attempt => attempt + 1)}>Try again</button>}
      <button className="btn" onClick={() => go("lesson")}>Back to lesson</button>
    </>);
  }

  if (questions.length === 0) {
    return (<>
      <h1>{topic?.title || "Quiz"}</h1>
      <div className="card"><p className="mut">There are no questions for this quiz yet.</p></div>
      <button className="btn s" onClick={() => go("lesson")}>Back to lesson</button>
    </>);
  }

  if (grade) {
    return (<>
      <h1>Quiz result</h1>
      <div className="card">
        <div className="big">{grade.score} / {grade.totalQuestions}</div>
        <p>{grade.passed ? "Great work! You passed this quiz." : "Good try. Review the lesson and try again."}</p>
        <Bar p={grade.percentage} /><br />
        {progressSyncing && <p className="mut" role="status">Syncing lesson progress...</p>}
        {progressSyncWarning && <p className="fb wrong" role="alert">{progressSyncWarning}</p>}
        {grade.feedback.map((item, index) => (
          <p key={item.questionId} className={"fb " + (item.correct ? "good" : "wrong")}>
            Question {index + 1}: {item.message}
          </p>
        ))}
        <button className="btn" onClick={restart} disabled={progressSyncing}>Retake quiz</button>{" "}
        <button className="btn s" onClick={() => go("home")} disabled={progressSyncing}>Back to home</button>
      </div>
    </>);
  }

  const question = questions[index];
  const selectedAnswer = answers[question.questionId] || "";
  const answeredCount = questions.length - questions.filter(item => !answers[item.questionId]).length;
  const unansweredCount = questions.length - answeredCount;
  const answeredPercentage = Math.round(answeredCount / questions.length * 100);
  return (<>
    <div className="quiz-active">
      <div className="quiz-layout">
        <section className="quiz-question-area" aria-label="Current question">
          <header className="quiz-heading">
            <p className="quiz-eyebrow">Assessment</p>
            <h1>{topic?.title || "Quiz"}</h1>
            <p className="mut">Choose one answer for each question. You can revisit and change your answers before submitting.</p>
          </header>

          <div className="quiz-question-progress">
            <div className="quiz-progress-copy">
              <span>Question {index + 1} of {questions.length}</span>
              <span className="mut">{answeredCount} answered</span>
            </div>
            <Bar p={answeredPercentage} />
          </div>

          <div className="card quiz-question-card">
            <p className="quiz-question-kicker">Question {index + 1}</p>
            <h2>{question.questionText}</h2>
            <p className="mut quiz-answer-hint">Select the best answer.</p>
            <div className="quiz-options" role="group" aria-label="Answer choices">
              {question.options.map((option, optionIndex) => {
                const isSelected = selectedAnswer === option;
                return (
                  <button
                    key={optionIndex}
                    type="button"
                    className={`quiz-option${isSelected ? " is-selected" : ""}`}
                    aria-pressed={isSelected}
                    disabled={submitting}
                    onClick={() => {
                      setAnswers(current => ({ ...current, [question.questionId]: option }));
                      setSubmitError("");
                    }}
                  >
                    <span className="quiz-option-letter">{String.fromCharCode(65 + optionIndex)}</span>
                    <span className="quiz-option-text">{option}</span>
                  </button>
                );
              })}
            </div>
            <div className="quiz-direction-controls" role="group" aria-label="Question navigation controls">
              <button
                type="button"
                className="quiz-step-button quiz-previous-button"
                disabled={index === 0 || submitting}
                onClick={() => navigateToQuestion(index - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="quiz-step-button quiz-next-button"
                disabled={index === questions.length - 1 || submitting}
                onClick={() => navigateToQuestion(index + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </section>

        <aside className="card quiz-navigation-panel" aria-label="Quiz navigation">
          <div className="quiz-navigation-heading">
            <p className="quiz-eyebrow">Quiz progress</p>
            <h2>Question navigator</h2>
          </div>
          <p className="quiz-navigation-summary">{answeredCount} of {questions.length} answered</p>
          <Bar p={answeredPercentage} />

          <div className="quiz-answer-counts">
            <div><span className="quiz-count-dot is-answered" aria-hidden="true" /><span>Answered</span><b>{answeredCount}</b></div>
            <div><span className="quiz-count-dot" aria-hidden="true" /><span>Unanswered</span><b>{unansweredCount}</b></div>
          </div>

          <div className="quiz-question-grid" role="group" aria-label="Jump to question">
            {questions.map((item, questionIndex) => {
              const isCurrent = questionIndex === index;
              const isAnswered = Boolean(answers[item.questionId]);
              return (
                <button
                  key={item.questionId}
                  type="button"
                  className={`quiz-question-number${isAnswered ? " is-answered" : ""}${isCurrent ? " is-current" : ""}`}
                  aria-current={isCurrent ? "step" : undefined}
                  aria-label={`Question ${questionIndex + 1}, ${isAnswered ? "answered" : "unanswered"}${isCurrent ? ", current question" : ""}`}
                  disabled={submitting}
                  onClick={() => navigateToQuestion(questionIndex)}
                >
                  {questionIndex + 1}
                </button>
              );
            })}
          </div>

          <div className="quiz-question-legend" role="group" aria-label="Question status legend">
            <span><i className="is-current" aria-hidden="true" />Current</span>
            <span><i className="is-answered" aria-hidden="true" />Answered</span>
            <span><i aria-hidden="true" />Unanswered</span>
          </div>

          {submitError && <p className="fb wrong quiz-submit-error" role="alert">{submitError}</p>}
          <button type="button" className="btn w quiz-submit-button" disabled={submitting} onClick={submitQuiz}>
            {submitting ? "Submitting..." : "Submit Quiz"}
          </button>
        </aside>
      </div>
    </div>
  </>);
}

export function Progress() {
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const dashboardProgress = useStudentDashboard();

  useEffect(() => {
    let active = true;
    getApiCollection("/quiz/api/my-attempts", "quiz history")
      .then(data => {
        if (active) setAttempts(data);
      })
      .catch(fetchError => {
        if (active) setError(fetchError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  return (<>
    <h1>Your progress</h1>
    <div className="card">
      <h2>Lesson completion</h2>
      <LessonProgressSummary {...dashboardProgress} compact />
    </div>
    <div className="card"><h2>Quiz history</h2>
      {loading ? <p className="mut">Loading quiz history...</p>
        : error ? <p className="fb wrong" role="alert">{error}</p>
          : attempts.length === 0 ? <p className="mut">No quiz attempts yet. Complete a quiz to see your history here.</p>
            : <table><thead><tr><th>Quiz</th><th>Date taken</th><th>Score</th></tr></thead>
              <tbody>{attempts.map(attempt => (
                <tr key={attempt.attemptId}>
                  <td>{QUIZ_TITLES_BY_ID[attempt.quizId] || "Quiz title unavailable"}</td>
                  <td>{attempt.dateTaken}</td>
                  <td>{attempt.score}</td>
                </tr>
              ))}</tbody></table>}
    </div>
  </>);
}

export function Profile({ user, logout }) {
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  const roleLabel = user.role.charAt(0).toUpperCase() + user.role.slice(1);

  return (
    <div className="profile-page">
      <header className="profile-page-header">
        <p className="profile-eyebrow">Account &amp; Preferences</p>
        <h1>Profile</h1>
        <p>Manage your account details and display preferences.</p>
      </header>

      <section className="card profile-identity-card" aria-label="Account identity">
        <span className="profile-avatar">{initials || "?"}</span>
        <div className="profile-identity-content">
          <div className="profile-identity-title">
            <h2>{user.name}</h2>
            <span className="profile-role-badge">{roleLabel}</span>
          </div>

        </div>
      </section>

      <section className="card profile-accessibility-card" aria-labelledby="profile-accessibility-title">
        <header className="profile-accessibility-header">
          <div>
            <h2 id="profile-accessibility-title">Accessibility</h2>
            <p>Personalize your display and reading experience.</p>
          </div>
          <StudentIcon name="settings" />
        </header>
        <div className="profile-settings-grid">
          <div className="profile-setting">
            <label htmlFor="th">Theme</label>
            <p id="theme-description">Choose your interface color mode.</p>
            <select
              id="th"
              aria-describedby="theme-description"
              defaultValue={document.documentElement.dataset.theme || "light"}
              onChange={e => (document.documentElement.dataset.theme = e.target.value)}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
          <div className="profile-setting">
            <label htmlFor="ts">Text size</label>
            <p id="text-size-description">Adjust reading comfort across lessons and quizzes.</p>
            <select
              id="ts"
              aria-describedby="text-size-description"
              onChange={e => document.documentElement.style.setProperty("--fs", e.target.value)}
            >
              <option value="16px">Medium</option>
              <option value="14px">Small</option>
              <option value="19px">Large</option>
            </select>
          </div>
        </div>
      </section>

    </div>
  );
}
