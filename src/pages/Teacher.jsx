
import { useEffect, useRef, useState } from "react";
import { STUDENTS } from "../data";
import { Bar, Stat } from "../ui";
import { StudentIcon } from "./Student";
import { API_URL } from "../config/api";
import { getCsrfToken } from "../api";

async function getApiData(path) {
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      credentials: "include"
    });
  } catch {
    throw new Error("Could not reach the LearnLink server. Check that the backend is running.");
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.detail || data?.message || `Request failed (${response.status}).`);
  }

  return data;
}

async function getTopics() {
  const data = await getApiData("/topic/api/getAllTopics");

  if (!Array.isArray(data)) {
    throw new Error("The topic endpoint returned an unexpected response.");
  }

  return data;
}

const TEACHER_CLASS_STORAGE_KEY = "learnlink_teacher_class_id";

function useTeacherClassData() {
  const classRequestId = useRef(0);
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [students, setStudents] = useState([]);
  const [performance, setPerformance] = useState(null);
  const [classesLoading, setClassesLoading] = useState(true);
  const [classesVersion, setClassesVersion] = useState(0);
  const [rosterVersion, setRosterVersion] = useState(0);
  const [loadingClassId, setLoadingClassId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    getApiData("/class/api/my-classes")
      .then(data => {
        if (
          !Array.isArray(data) ||
          data.some(
            item =>
              item?.classId == null ||
              typeof item.sectionName !== "string"
          )
        ) {
          throw new Error("The classes endpoint returned an unexpected response.");
        }

        if (!active) return;

        setClasses(data);

        const savedClassId = sessionStorage.getItem(TEACHER_CLASS_STORAGE_KEY);
        const selectedClass =
          data.find(item => String(item.classId) === savedClassId) ||
          data[0];

        const nextClassId = selectedClass
          ? String(selectedClass.classId)
          : "";

        classRequestId.current += 1;

        setSelectedClassId(nextClassId);        setLoadingClassId(nextClassId);
        setRosterVersion(current => current + 1);

        if (!nextClassId) {
          sessionStorage.removeItem(TEACHER_CLASS_STORAGE_KEY);
        }
      })
      .catch(err => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setClassesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [classesVersion]);

  useEffect(() => {
    if (!selectedClassId) {
      setStudents([]);
      setPerformance(null);
      setLoadingClassId("");
      return;
    }

    let active = true;

    const requestId = classRequestId.current;

    const isCurrentRequest = () =>
      active && classRequestId.current === requestId;

    const classId = encodeURIComponent(selectedClassId);

    Promise.all([
      getApiData(`/class/api/${classId}/students`),
      getApiData(`/class/api/${classId}/performance`)
    ])
      .then(([roster, classPerformance]) => {
        if (
          !Array.isArray(roster) ||
          roster.some(
            student =>
              student?.studentId == null ||
              typeof student.studentName !== "string"
          )
        ) {
          throw new Error("The class roster endpoint returned an unexpected response.");
        }

        if (
          !classPerformance ||
          typeof classPerformance !== "object" ||
          Array.isArray(classPerformance) ||
          !Array.isArray(classPerformance.quizPerformance)
        ) {
          throw new Error("The class performance endpoint returned an unexpected response.");
        }

        if (
          classPerformance.classId != null &&
          String(classPerformance.classId) !== selectedClassId
        ) {
          throw new Error("The class performance response did not match the selected class.");
        }

        if (!isCurrentRequest()) return;

        setStudents(roster);
        setPerformance(classPerformance);
        setLoadingClassId("");
      })
      .catch(err => {
        if (isCurrentRequest()) {
          setError(err.message);
          setLoadingClassId("");
        }
      });

    return () => {
      active = false;
    };
 }, [selectedClassId, rosterVersion]);

  const selectClass = classId => {
    classRequestId.current += 1;

    setSelectedClassId(classId);
    setStudents([]);
    setPerformance(null);
    setLoadingClassId(classId);
    setError("");

    if (classId) {
      sessionStorage.setItem(TEACHER_CLASS_STORAGE_KEY, classId);
    } else {
      sessionStorage.removeItem(TEACHER_CLASS_STORAGE_KEY);
    }
  };

  const refreshClasses = () => {    classRequestId.current += 1;
    setClassesLoading(true);
    setError("");
    setStudents([]);
    setPerformance(null);
    setClassesVersion(current => current + 1);
  };

  return {
    classes,
    selectedClassId,
    selectedClass:
      classes.find(item => String(item.classId) === selectedClassId) ||
      null,
    selectClass,
    refreshClasses,
    students,
    performance,
    loading:
      classesLoading ||
      (Boolean(selectedClassId) && loadingClassId === selectedClassId),
    error
  };
}

function ClassSelector({
  classes,
  selectedClassId,
  onChange,
  id,
  compact = false
}) {
  if (classes.length === 0) return null;

  return (
    <div className={`card class-selector${compact ? " class-selector-compact" : ""}`}>
      <label htmlFor={id} style={{ marginTop: 0 }}>
        Class
      </label>

      <select
        id={id}
        value={selectedClassId}
        onChange={event => onChange(event.target.value)}
      >
        {classes.map(item => (
          <option key={item.classId} value={item.classId}>
            {classLabel(item) || `Class ${item.classId}`}
          </option>
        ))}
      </select>
    </div>
  );
}

function percentageLabel(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? `${value}%`
    : "Not available";
}

function classLabel(classData) {
  if (!classData) return "";
  const parts = [];
  if (classData.gradeLevel != null) {
    parts.push(`Grade ${classData.gradeLevel}`);
  }
  if (classData.sectionName) {
    parts.push(sectionLabel(classData));
  }
  return parts.join(" • ");
}
function studentInitials(name) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part[0])
      .join("")
      .toUpperCase() || "?"
  );
}

function sectionLabel(classData) {
  const sectionName = classData?.sectionName?.trim();

  if (!sectionName) return "Section unavailable";

  return /^section\b/i.test(sectionName)
    ? sectionName
    : `Section ${sectionName}`;
}

function activeClassLabel(classData) {
  if (!classData) return "";

  const parts = [];

  if (classData.gradeLevel != null) {
    parts.push(`Grade ${classData.gradeLevel}`);
  }

  if (classData.sectionName) {
    parts.push(sectionLabel(classData));
  }

  return parts.join(" • ");
}


export function Panel() {
  const [q, setQ] = useState("");
  const [sectionName, setSectionName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createMessage, setCreateMessage] = useState("");

  const [availableStudents, setAvailableStudents] = useState([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsError, setStudentsError] = useState("");
  const [enrolling, setEnrolling] = useState(false);
  const [enrollError, setEnrollError] = useState("");
  const [enrollMessage, setEnrollMessage] = useState("");

  const creatingRef = useRef(false);
  const enrollingRef = useRef(false);

  const classData = useTeacherClassData();
  useEffect(() => {
    let cancelled = false;

    const loadAvailableStudents = async () => {
      setStudentsLoading(true);
      setStudentsError("");

      try {
        const students = await getApiData("/class/api/available-students");

        if (!cancelled) {
          setAvailableStudents(Array.isArray(students) ? students : []);
        }
      } catch (err) {
        if (!cancelled) {
          setStudentsError(err.message);
        }
      } finally {
        if (!cancelled) {
          setStudentsLoading(false);
        }
      }
    };

    loadAvailableStudents();

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredAvailableStudents = availableStudents.filter(student =>
    `${student.studentName} ${student.email}`
      .toLowerCase()
      .includes(studentSearch.toLowerCase().trim())
  );


  const list = classData.students.filter(student =>
    student.studentName.toLowerCase().includes(q.toLowerCase())
  );

  const lessonCompletion =
    classData.performance?.lessonCompletionPercentage;

  const hasLessonCompletion =
    typeof lessonCompletion === "number" &&
    Number.isFinite(lessonCompletion) &&
    lessonCompletion >= 0 &&
    lessonCompletion <= 100;

  const studentCount = classData.performance?.studentCount;

  const hasStudentCount =
    typeof studentCount === "number" &&
    Number.isFinite(studentCount);

  const averageQuizScore =
    classData.performance?.averageQuizPercentage;

  const hasAverageQuizScore =
    typeof averageQuizScore === "number" &&
    Number.isFinite(averageQuizScore) &&
    averageQuizScore >= 0 &&
    averageQuizScore <= 100;

  const createClass = async event => {
    event.preventDefault();

    if (creatingRef.current) return;

    setCreateError("");
    setCreateMessage("");

    const trimmedSectionName = sectionName.trim();

    if (!trimmedSectionName) {
      setCreateError("Enter a section name.");
      return;
    }

    if (trimmedSectionName.length > 64) {
      setCreateError("The section name must not exceed 64 characters.");
      return;
    }

    creatingRef.current = true;
    setCreating(true);

    try {
      const { token, headerName } = await getCsrfToken();

      let response;

      try {
        response = await fetch(`${API_URL}/class/api/create`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            [headerName]: token
          },
          body: JSON.stringify({
            gradeLevel: 6,
            sectionName: trimmedSectionName
          })
        });
      } catch {
        throw new Error(
          "Could not reach the LearnLink server. Check your connection and try again."
        );
      }

      const savedClass = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          savedClass?.detail ||
          savedClass?.message ||
          `Class creation failed (${response.status}).`
        );
      }

      if (
        !savedClass ||
        savedClass.classId == null ||
        Number(savedClass.gradeLevel) !== 6 ||
        typeof savedClass.sectionName !== "string"
      ) {
        throw new Error(
          "The server did not return a valid confirmation of the created Grade 6 class."
        );
      }

      sessionStorage.setItem(
        TEACHER_CLASS_STORAGE_KEY,
        String(savedClass.classId)
      );

      setSectionName("");
      setCreateMessage(
        `Grade 6 - ${savedClass.sectionName} created successfully.`
      );

      classData.refreshClasses();
    } catch (err) {
      setCreateError(err.message);
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  const enrollStudent = async event => {
    event.preventDefault();
    if (enrollingRef.current) return;

    setEnrollError("");
    setEnrollMessage("");

    const parsedStudentId = Number(selectedStudentId);
    const selectedClassId = classData.selectedClass?.classId;

    if (!Number.isSafeInteger(parsedStudentId) || parsedStudentId <= 0) {
      setEnrollError("Please select a valid student.");
      return;
    }

    if (selectedClassId == null) {
      setEnrollError("Select a class before enrolling a student.");
      return;
    }

    enrollingRef.current = true;
    setEnrolling(true);

    try {
      const { token, headerName } = await getCsrfToken();

      const response = await fetch(
        `${API_URL}/class/api/${encodeURIComponent(selectedClassId)}/enrollments`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            [headerName]: token
          },
          body: JSON.stringify({
            studentId: parsedStudentId
          })
        }
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.detail ||
          result?.message ||
          (response.status === 409
            ? "This student may already be enrolled in a class. Refresh the list and choose another student."
            : `Student enrollment failed (${response.status}).`)
        );
      }

      setEnrollMessage("Student enrolled successfully.");
      setSelectedStudentId("");
      setStudentSearch("");
      setAvailableStudents(previous =>
        previous.filter(student => student.studentId !== parsedStudentId)
      );
      classData.refreshClasses();
    } catch (err) {
      setEnrollError(err.message);
    } finally {
      enrollingRef.current = false;
      setEnrolling(false);
    }
  };

  return (
    <div className="teacher-class-panel">
      <header className="teacher-panel-header">
        <div className="teacher-panel-title">
          <p className="teacher-panel-eyebrow">Teacher Workspace</p>
          <h1>Class Panel</h1>

          <p>
            {classData.selectedClass
              ? activeClassLabel(classData.selectedClass)
              : "Manage your Grade 6 class roster, lessons, and student performance."}
          </p>
        </div>

        <ClassSelector
          id="panelClass"
          classes={classData.classes}
          selectedClassId={classData.selectedClassId}
          onChange={classData.selectClass}
          compact
        />
      </header>

      <section className="card" aria-labelledby="create-class-title">
        <h2 id="create-class-title">Create Class</h2>

        <p className="mut">
          Create a class section for your students.
        </p>

        <form onSubmit={createClass}>
          <label htmlFor="newSectionName">
            Section name
          </label>

          <input
            id="newSectionName"
            type="text"
            placeholder="Example: A"
            value={sectionName}
            onChange={event => setSectionName(event.target.value)}
            maxLength={64}
            required
            disabled={creating}
          />

          <p className="mut">
            Grade level: 6 (fixed)
          </p>

          {createError && (
            <p className="fb wrong" role="alert">
              {createError}
            </p>
          )}

          {createMessage && (
            <p className="fb good" role="status">
              {createMessage}
            </p>
          )}

          <button
            className="btn s"
            type="submit"
            disabled={creating || !sectionName.trim()}
          >
            {creating ? "Creating class..." : "Create Class"}
          </button>
        </form>
      </section>

      {classData.selectedClass && (
        <section className="card" aria-labelledby="enroll-student-title">
          <h2 id="enroll-student-title">Enroll Student</h2>

          <p className="mut">
            Add an existing student to {classLabel(classData.selectedClass)}.
          </p>

          <form onSubmit={enrollStudent}>
            <label htmlFor="studentSearch">Search student</label>
            <input
              id="studentSearch"
              type="search"
              placeholder="Enter student name or email"
              value={studentSearch}
              onChange={event => {
                setStudentSearch(event.target.value);
                setSelectedStudentId("");
              }}
              disabled={enrolling || studentsLoading}
            />

            <label htmlFor="availableStudent">Select student</label>
            <select
              id="availableStudent"
              value={selectedStudentId}
              onChange={event => setSelectedStudentId(event.target.value)}
              required
              disabled={enrolling || studentsLoading || !!studentsError}
            >
              <option value="">Select a student</option>
              {filteredAvailableStudents.map(student => (
                <option
                  key={student.studentId}
                  value={student.studentId}
                >
                  {student.studentName} — {student.email}
                </option>
              ))}
            </select>

            {studentsLoading && (
              <p className="mut" role="status">
                Loading available students...
              </p>
            )}

            {studentsError && (
              <p className="fb wrong" role="alert">
                Could not load students: {studentsError}
              </p>
            )}

            {!studentsLoading && !studentsError &&
              availableStudents.length === 0 && (
                <p className="mut">
                  No students are currently available for enrollment.
                </p>
              )}

            {!studentsLoading && !studentsError &&
              availableStudents.length > 0 &&
              filteredAvailableStudents.length === 0 && (
                <p className="mut">
                  No students match your search.
                </p>
              )}

            {enrollError && (
              <p className="fb wrong" role="alert">
                {enrollError}
              </p>
            )}

            {enrollMessage && (
              <p className="fb good" role="status">
                {enrollMessage}
              </p>
            )}

            <button
              className="btn s"
              type="submit"
              disabled={
                enrolling ||
                studentsLoading ||
                !!studentsError ||
                !selectedStudentId ||
                !classData.selectedClass
              }
            >
              {enrolling ? "Enrolling student..." : "Enroll Student"}
            </button>
          </form>
        </section>
      )}

      {classData.loading && (
        <p className="mut" role="status">
          Loading class data...
        </p>
      )}

      {classData.error && (
        <p className="fb wrong" role="alert">
          {classData.error}
        </p>
      )}

      {!classData.loading &&
        !classData.error &&
        classData.classes.length === 0 && (
          <p className="mut teacher-panel-empty">
            No classes are available for this teacher yet. Create your first Grade 6 class above.
          </p>
        )}

      {!classData.loading &&
        !classData.error &&
        classData.performance && (
          <>
            <section
              className="teacher-metrics-grid"
              aria-label="Class performance summary"
            >
              <article className="teacher-completion-card">
                <p>Class Lesson Completion</p>

                <strong>
                  {hasLessonCompletion
                    ? `${lessonCompletion}%`
                    : "Not available"}
                </strong>

                <span>Across active section lessons</span>

                {hasLessonCompletion && (
                  <Bar p={lessonCompletion} />
                )}
              </article>

              <article className="card teacher-metric-card">
                <span className="teacher-metric-icon">
                  <StudentIcon name="users" />
                </span>

                <strong>
                  {hasStudentCount ? studentCount : "Not available"}
                </strong>

                <p>Enrolled Students</p>
              </article>

              <article className="card teacher-metric-card">
                <span className="teacher-metric-icon teacher-metric-icon-gold">
                  <StudentIcon name="progress" />
                </span>

                <strong>
                  {hasAverageQuizScore
                    ? percentageLabel(averageQuizScore)
                    : "Not available"}
                </strong>

                <p>Average Quiz Score</p>
              </article>
            </section>

            <section
              className="card teacher-roster-card"
              aria-labelledby="teacher-roster-title"
            >
              <header className="teacher-roster-header">
                <h2 id="teacher-roster-title">
                  <StudentIcon name="users" />
                  Class Roster
                </h2>

                <div className="teacher-roster-search">
                  <StudentIcon name="search" />

                  <input
                    id="sq"
                    aria-label="Search student by name"
                    placeholder="Search student by name..."
                    value={q}
                    onChange={event => setQ(event.target.value)}
                  />
                </div>
              </header>

              {list.length > 0 ? (
                <div className="teacher-roster-list" role="list">
                  {list.map(student => (
                    <article
                      className="teacher-roster-row"
                      key={student.studentId}
                      role="listitem"
                    >
                      <span
                        className="teacher-roster-avatar"
                        aria-hidden="true"
                      >
                        {studentInitials(student.studentName)}
                      </span>

                      <div className="teacher-roster-identity">
                        <strong>{student.studentName}</strong>
                        <span>
                          {sectionLabel(classData.selectedClass)}
                        </span>
                      </div>

                      <span className="teacher-roster-status">
                        Active
                      </span>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="teacher-roster-empty" role="status">
                  {q
                    ? `No students match "${q}".`
                    : "No students are enrolled in this class."}
                </p>
              )}
            </section>
          </>
        )}
    </div>
  );
}

export function StudentDetail({ i, go }) {
  const s = STUDENTS[i];

  return (
    <>
      <h1>{s[0]}</h1>
      <p className="mut">Student detail • Section 6-A</p>

      <div className="grid">
        <Stat label="Lessons completed" value={`${s[1]} / 6`} />
        <Stat label="Average score" value={s[2] + "%"} />
      </div>

      <div className="card">
        <h2>Quiz history</h2>

        <table>
          <thead>
            <tr>
              <th>Quiz</th>
              <th>Score</th>
            </tr>
          </thead>

          <tbody>
            <tr>
              <td>Cause and Effect</td>
              <td>{s[2] / 10} / 10</td>
            </tr>

            <tr>
              <td>Signal words</td>
              <td>9 / 10</td>
            </tr>
          </tbody>
        </table>
      </div>

      <button
        className="btn s"
        onClick={() => go("panel")}
      >
        Back to class panel
      </button>
    </>
  );
}

export function Perf() {
  const classData = useTeacherClassData();

  const recommendations = Array.isArray(
    classData.performance?.recommendations
  )
    ? classData.performance.recommendations.filter(
        item => typeof item === "string" && item.trim()
      )
    : [];

  const studentCount = classData.performance?.studentCount;

  return (
    <div className="teacher-performance-page">
      <header className="performance-page-header">
        <div className="performance-page-title">
          <p className="teacher-panel-eyebrow">Class Analytics</p>
          <h1>Class Performance</h1>

          <p>
            {classData.selectedClass
              ? `${classLabel(classData.selectedClass)}${
                  classData.performance
                    ? ` • ${studentCount} ${
                        studentCount === 1 ? "student" : "students"
                      }`
                    : ""
                }`
              : "Select a class to view performance."}
          </p>
        </div>

        <ClassSelector
          id="performanceClass"
          classes={classData.classes}
          selectedClassId={classData.selectedClassId}
          onChange={classData.selectClass}
          compact
        />
      </header>

      {classData.loading && (
        <p className="mut" role="status">
          Loading class performance...
        </p>
      )}

      {classData.error && (
        <p className="fb wrong" role="alert">
          {classData.error}
        </p>
      )}

      {!classData.loading &&
        !classData.error &&
        classData.classes.length === 0 && (
          <p className="mut teacher-panel-empty">
            No classes are available for this teacher.
          </p>
        )}

      {!classData.loading &&
        !classData.error &&
        classData.performance && (
          <div className="performance-analytics-grid">
            <section
              className="card performance-card"
              aria-labelledby="performance-quizzes-title"
            >
              <header className="performance-card-heading">
                <span className="performance-card-icon">
                  <StudentIcon name="progress" />
                </span>

                <div>
                  <h2 id="performance-quizzes-title">
                    Average Score by Quiz
                  </h2>

                  <p>
                    Mean student score across published assessments
                  </p>
                </div>
              </header>

              {classData.performance.quizPerformance.length ? (
                <div className="performance-quiz-list">
                  {classData.performance.quizPerformance.map(quiz => {
                    const hasPercentage =
                      typeof quiz.averagePercentage === "number" &&
                      Number.isFinite(quiz.averagePercentage) &&
                      quiz.averagePercentage >= 0 &&
                      quiz.averagePercentage <= 100;

                    return (
                      <article
                        className="performance-quiz-row"
                        key={quiz.quizId}
                      >
                        <div className="performance-quiz-row-heading">
                          <strong>{quiz.quizTitle}</strong>

                          <span className="performance-score-pill">
                            {hasPercentage
                              ? percentageLabel(quiz.averagePercentage)
                              : "Not available"}
                          </span>
                        </div>

                        {hasPercentage && (
                          <Bar p={quiz.averagePercentage} />
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="mut performance-empty">
                  No quiz performance data is available for this class.
                </p>
              )}
            </section>

            <section
              className="card performance-card"
              aria-labelledby="performance-insights-title"
            >
              <header className="performance-insights-heading">
                <div>
                  <h2 id="performance-insights-title">
                    Teaching Insights
                  </h2>

                  <p>Where to Focus</p>
                </div>
              </header>

              {recommendations.length ? (
                <ul className="performance-recommendations">
                  {recommendations.map((recommendation, index) => (
                    <li key={`${index}-${recommendation}`}>
                      {recommendation}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="performance-insights-empty">
                  <span className="performance-insights-icon">
                    <StudentIcon name="target" />
                  </span>

                  <h3>Insights Pending More Attempts</h3>

                  <p>
                    Automated focus recommendations will appear here
                    once more students complete assessments in this section.
                  </p>
                </div>
              )}
            </section>
          </div>
        )}
    </div>
  );
}

export function EditLesson() {
  const [selectedTopicId, setSelectedTopicId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [content, setContent] = useState("");
  const [subjectLoading, setSubjectLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const submitting = useRef(false);

  useEffect(() => {
    let active = true;

    async function loadOrCreateSubject() {
      try {
        const subjects = await getApiData("/subject/api/getAllSubjects");

        if (!Array.isArray(subjects)) {
          throw new Error("The subject endpoint returned an unexpected response.");
        }

        let subject = subjects.find(
          item =>
            String(item.name || "").trim().toLowerCase() === "english" &&
            Number(item.gradeLevel) === 6
        );

        if (!subject) {
          const { token, headerName } = await getCsrfToken();

          const response = await fetch(
            `${API_URL}/subject/api/postNewSubject`,
            {
              method: "POST",
              credentials: "include",
              headers: {
                "Content-Type": "application/json",
                [headerName]: token
              },
              body: JSON.stringify({
                name: "English",
                gradeLevel: 6
              })
            }
          );

          const createdSubject = await response.json().catch(() => null);

          if (!response.ok) {
            throw new Error(
              createdSubject?.detail ||
              createdSubject?.message ||
              `Could not create Grade 6 English (${response.status}).`
            );
          }

          subject = createdSubject;
        }

        if (!subject || subject.subjectId == null) {
          throw new Error("The server did not return a valid subject ID.");
        }

        if (active) {
          setSubjectId(String(subject.subjectId));
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setSubjectLoading(false);
      }
    }

    loadOrCreateSubject();

    return () => {
      active = false;
    };
  }, []);

  const submit = async action => {
    if (submitting.current) return;

    setError("");
    setMessage("");

    if (!subjectId) {
      setError("Grade 6 English is not ready. Please try again.");
      return;
    }

    if (!content.trim()) {
      setError("Enter the lesson content before saving.");
      return;
    }

    submitting.current = true;
    setSaving(true);

    try {
      const updatingTopic = Boolean(selectedTopicId);
      const url = updatingTopic
        ? `${API_URL}/topic/api/putTopic?id=${encodeURIComponent(selectedTopicId)}`
        : `${API_URL}/topic/api/postNewTopic`;

      const { token, headerName } = await getCsrfToken();

      let response;

      try {
        response = await fetch(url, {
          method: updatingTopic ? "PUT" : "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            [headerName]: token
          },
          body: JSON.stringify({
            subjectId: Number(subjectId),
            title: "Cause and Effect",
            lessonContent: content.trim()
          })
        });
      } catch {
        throw new Error(
          "Could not reach the LearnLink server. Check your connection and try again."
        );
      }

      const savedTopic = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          savedTopic?.detail ||
          savedTopic?.message ||
          `Saving failed (${response.status}).`
        );
      }

      if (
        !savedTopic ||
        savedTopic.topicId == null ||
        (updatingTopic &&
          String(savedTopic.topicId) !== selectedTopicId)
      ) {
        throw new Error("The server did not confirm the topic was saved.");
      }

      if (!updatingTopic) {
        setSelectedTopicId(String(savedTopic.topicId));
      }

      setMessage(
        updatingTopic
          ? `Lesson updated successfully (ID ${savedTopic.topicId}).`
          : action === "publish"
            ? `Lesson created successfully (ID ${savedTopic.topicId}). The backend does not store publish status.`
            : `Lesson saved successfully (ID ${savedTopic.topicId}). The backend does not store draft status.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <>
      <h1>Edit lesson</h1>
      <p className="mut"></p>

      <div className="card">
        <label>Lesson title</label>
        <p>Cause and Effect</p>

        <label htmlFor="lc">Content</label>
        <textarea
          id="lc"
          rows="6"
          value={content}
          onChange={event => setContent(event.target.value)}
          disabled={subjectLoading || saving}
          placeholder="Enter the lesson content..."
        />
      </div>

      {subjectLoading && (
        <p className="mut">Preparing Grade 6 English...</p>
      )}

      {error && (
        <p className="fb wrong" role="alert">
          {error}
        </p>
      )}

      {message && (
        <p className="fb good" role="status">
          {message}
        </p>
      )}

      <button
        className="btn s"
        onClick={() => submit("save")}
        disabled={saving || subjectLoading || !subjectId}
      >
        {saving ? "Saving..." : "Save"}
      </button>{" "}

      <button
        className="btn"
        onClick={() => submit("publish")}
        disabled={saving || subjectLoading || !subjectId}
      >
        {saving ? "Saving..." : "Publish"}
      </button>
    </>
  );
}

export function CreateQuiz() {
  const [topic, setTopic] = useState(null);
  const [quiz, setQuiz] = useState(null);
  const [quizzes, setQuizzes] = useState([]);
  const [classes, setClasses] = useState([]);
  const [selectedQuizId, setSelectedQuizId] = useState("");
  const [questions, setQuestions] = useState([]);
  const [removedQuestionIds, setRemovedQuestionIds] = useState([]);
  const [title, setTitle] = useState("");
  const [passingScore, setPassingScore] = useState("70");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const submitting = useRef(false);

useEffect(() => {
  let active = true;

  async function loadQuiz() {
    try {
      const [topicData, quizData] = await Promise.all([
        getTopics(),
        getApiData("/quiz/api/getAllQuizzes")
      ]);

      if (!Array.isArray(quizData)) {
        throw new Error("The quiz endpoint returned an unexpected response.");
      }

      const causeEffectTopic = topicData.find(item =>
        item.title?.trim().toLowerCase().includes("cause and effect")
      );

      if (!causeEffectTopic) {
        throw new Error("The Grade 6 Cause and Effect lesson was not found.");
      }

      const topicQuizzes = quizData.filter(
        item => Number(item.topicId) === Number(causeEffectTopic.topicId)
      );

      const firstQuiz = topicQuizzes[0] || null;

      let questionData = [];

      if (firstQuiz) {
        questionData = await getApiData(
          `/question/api/quiz/${firstQuiz.quizId}/manage`
        );

        if (!Array.isArray(questionData)) {
          throw new Error("The quiz questions returned an unexpected response.");
        }
      }

      if (!active) return;

      setTopic(causeEffectTopic);
      setQuizzes(topicQuizzes);
      setQuiz(firstQuiz);
      setSelectedQuizId(firstQuiz ? String(firstQuiz.quizId) : "");
      setTitle(firstQuiz?.title || "");
      setPassingScore(String(firstQuiz?.passingScore ?? 70));

      setQuestions(questionData.map(question => ({
        questionId: question.questionId,
        questionText: question.questionText || "",
        options: Array.isArray(question.options)
          ? question.options
          : ["", "", "", ""],
        correctAnswer: question.correctAnswer || ""
      })));
    } catch (err) {
      if (active) setError(err.message);
    } finally {
      if (active) setLoading(false);
    }
  }

  loadQuiz();

  return () => {
    active = false;
  };
}, []);

  const requestWithCsrf = async (path, method, body) => {
    const { token, headerName } = await getCsrfToken();

    let response;

    try {
      response = await fetch(`${API_URL}${path}`, {
        method,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          [headerName]: token
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
      });
    } catch {
      throw new Error("Could not reach the LearnLink server. Please try again.");
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      if (response.status === 404) {
        throw Object.assign(new Error("The requested record was not found."), {
          status: 404
        });
      }

      throw new Error(
        data?.detail ||
        data?.message ||
        `Request failed (${response.status}).`
      );
    }

    return data;
  };

  const updateQuestion = (questionIndex, field, value) => {
    setQuestions(current =>
      current.map((question, index) =>
        index === questionIndex
          ? { ...question, [field]: value }
          : question
      )
    );
  };

  const updateOption = (questionIndex, optionIndex, value) => {
    setQuestions(current =>
      current.map((question, index) => {
        if (index !== questionIndex) return question;

        const previousValue = question.options[optionIndex];
        const options = question.options.map((option, i) =>
          i === optionIndex ? value : option
        );

        return {
          ...question,
          options,
          correctAnswer:
            question.correctAnswer === previousValue
              ? value
              : question.correctAnswer
        };
      })
    );
  };

  const addQuestion = () => {
    setQuestions(current => [
      ...current,
      {
        questionId: null,
        questionText: "",
        options: ["", "", "", ""],
        correctAnswer: ""
      }
    ]);
  };

  const removeQuestion = questionIndex => {
    const question = questions[questionIndex];

    if (question.questionId != null) {
      setRemovedQuestionIds(current =>
        current.includes(question.questionId)
          ? current
          : [...current, question.questionId]
      );
    }

    setQuestions(current =>
      current.filter((_, index) => index !== questionIndex)
    );
  };

  const addOption = questionIndex => {
    setQuestions(current =>
      current.map((question, index) =>
        index === questionIndex
          ? { ...question, options: [...question.options, ""] }
          : question
      )
    );
  };

  const removeOption = (questionIndex, optionIndex) => {
    setQuestions(current =>
      current.map((question, index) => {
        if (index !== questionIndex) return question;

        const removedValue = question.options[optionIndex];

        return {
          ...question,
          options: question.options.filter((_, i) => i !== optionIndex),
          correctAnswer:
            question.correctAnswer === removedValue
              ? ""
              : question.correctAnswer
        };
      })
    );
  };

  const validateForm = () => {
    if (!topic) {
      throw new Error("The Cause and Effect lesson is not available.");
    }

    if (!title.trim() || title.trim().length > 255) {
      throw new Error("Enter a quiz title (maximum 255 characters).");
    }

    const score = Number(passingScore);

    if (!Number.isInteger(score) || score < 0 || score > 100) {
      throw new Error("Passing score must be a whole number from 0 to 100.");
    }

    if (questions.length === 0) {
      throw new Error("Add at least one question.");
    }

    questions.forEach((question, index) => {
      if (
        !question.questionText.trim() ||
        question.questionText.trim().length > 255
      ) {
        throw new Error(
          `Question ${index + 1} needs text (maximum 255 characters).`
        );
      }

      const options = question.options.map(option => option.trim());

      if (
        options.length < 2 ||
        options.some(option => !option || option.length > 500)
      ) {
        throw new Error(
          `Question ${index + 1} needs at least two nonempty choices.`
        );
      }

      if (
        new Set(options.map(option => option.toLowerCase())).size !== options.length
      ) {
        throw new Error(`Question ${index + 1} has duplicate answer choices.`);
      }

      if (!options.includes(question.correctAnswer.trim())) {
        throw new Error(
          `Choose a correct answer for question ${index + 1}.`
        );
      }
    });
  };

  const saveQuiz = async () => {
    if (submitting.current) return;

    setError("");
    setMessage("");

    try {
      validateForm();
      submitting.current = true;
      setSaving(true);

      let activeQuiz = quiz;

      if (!activeQuiz) {
        const created = await requestWithCsrf(
  "/quiz/api/postNewQuiz",
  "POST",
  {
    topicId: Number(topic.topicId),
    title: title.trim(),
    passingScore: Number(passingScore),
  }
);

        if (!created || !Number.isInteger(created.quizId)) {
          throw new Error("The server did not return a valid quiz ID.");
        }

        activeQuiz = created;
setQuiz(created);
setSelectedQuizId(String(created.quizId));
setQuizzes(current => [...current, created]);
      } else {
        const updated = await requestWithCsrf(
  `/quiz/api/putQuiz?id=${activeQuiz.quizId}`,
  "PUT",
  {
    topicId: Number(topic.topicId),
    title: title.trim(),
    passingScore: Number(passingScore),
  }
);

        activeQuiz = updated;
setQuiz(updated);
setQuizzes(current =>
  current.map(item =>
    item.quizId === updated.quizId ? updated : item
  )
);
      }

      let workingQuestions = questions.map(question => ({ ...question }));

      for (let index = 0; index < workingQuestions.length; index++) {
        const question = workingQuestions[index];

        const payload = {
          quizId: activeQuiz.quizId,
          questionText: question.questionText.trim(),
          type: "multiple-choice",
          options: question.options.map(option => option.trim()),
          correctAnswer: question.correctAnswer.trim()
        };

        const saved = question.questionId != null
          ? await requestWithCsrf(
              `/question/api/putQuestion?id=${question.questionId}`,
              "PUT",
              payload
            )
          : await requestWithCsrf(
              "/question/api/postNewQuestion",
              "POST",
              payload
            );

        if (saved?.questionId != null) {
          workingQuestions[index] = {
            ...question,
            questionId: saved.questionId
          };
          setQuestions([...workingQuestions]);
        }
      }

      for (const questionId of removedQuestionIds) {
        try {
          await requestWithCsrf(
            `/question/api/deleteQuestion/${questionId}`,
            "DELETE"
          );
        } catch (err) {
          if (err.status !== 404) throw err;
        }

        setRemovedQuestionIds(current =>
          current.filter(id => id !== questionId)
        );
      }

      setQuestions(workingQuestions);
      setMessage(`"${title.trim()}" was saved successfully.`);
    } catch (err) {
      setError(err.message);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <>
        <h1>Cause and Effect Quiz</h1>
        <section className="card">
          <p className="mut">Loading the Grade 6 quiz...</p>
        </section>
      </>
    );
  }

  return (
    <>
      <h1>{quiz ? "Edit quiz" : "Create quiz"}</h1>
      <p className="mut">

      </p>

      {error && <p className="fb wrong" role="alert">{error}</p>}
      {message && <p className="fb good" role="status">{message}</p>}

      <section className="card">
        <h2>Lesson</h2>
        <p><strong>Grade 6 English – Cause and Effect</strong></p>
        {quiz && (
          <p className="mut">
            Editing existing quiz: {quiz.title}
          </p>
        )}


<h2>Quiz selection</h2>

<label htmlFor="quiz-select">Choose an existing quiz</label>


<select
  id="quiz-select"
  value={selectedQuizId}
  disabled={saving || loading}
  onChange={async event => {
    const selectedId = event.target.value;

    setError("");
    setMessage("");
    setRemovedQuestionIds([]);

    if (!selectedId) {
      setSelectedQuizId("");
      setQuiz(null);
      setTitle("");
      setPassingScore("70");
      setQuestions([
        {
          questionId: null,
          questionText: "",
          options: ["", "", "", ""],
          correctAnswer: ""
        }
      ]);
      return;
    }

    const selected = quizzes.find(
      item => String(item.quizId) === selectedId
    );

    if (!selected) {
      setError("The selected quiz could not be found.");
      return;
    }

    setLoading(true);

    try {
      const questionData = await getApiData(
        `/question/api/quiz/${selected.quizId}/manage`
      );

      if (!Array.isArray(questionData)) {
        throw new Error("The quiz questions returned an unexpected response.");
      }

      setSelectedQuizId(selectedId);
      setQuiz(selected);
      setTitle(selected.title || "");
      setPassingScore(String(selected.passingScore ?? 70));

      setQuestions(questionData.map(question => ({
        questionId: question.questionId,
        questionText: question.questionText || "",
        options: Array.isArray(question.options)
          ? question.options
          : ["", "", "", ""],
        correctAnswer: question.correctAnswer || ""
      })));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }}
>
  <option value="">Create a new quiz</option>

  {quizzes.map(item => (
    <option key={item.quizId} value={String(item.quizId)}>
      {item.title}
    </option>
  ))}
</select>


<h2>Quiz details</h2>

<label htmlFor="quiz-title">Quiz title</label>
<input
  id="quiz-title"
  value={title}
  maxLength={255}
  disabled={saving}
  onChange={event => setTitle(event.target.value)}
  placeholder="Enter quiz title"
/>

<label htmlFor="quiz-passing-score">Passing score (%)</label>
<input
  id="quiz-passing-score"
  type="number"
  min="0"
  max="100"
  step="1"
  value={passingScore}
  disabled={saving}
    onChange={event => setPassingScore(event.target.value)}
/>
</section>

{questions.map((question, questionIndex) => (
        <section className="card" key={question.questionId ?? `new-${questionIndex}`}>
          <h3>Question {questionIndex + 1}</h3>

          <label htmlFor={`quiz-question-${questionIndex}`}>
            Question text
          </label>
          <textarea
            id={`quiz-question-${questionIndex}`}
            rows="3"
            maxLength={255}
            value={question.questionText}
            disabled={saving}
            onChange={event =>
              updateQuestion(questionIndex, "questionText", event.target.value)
            }
            placeholder="Enter your question"
          />

          <h4>Answer choices</h4>

          {question.options.map((option, optionIndex) => (
            <div key={optionIndex}>
              <label htmlFor={`quiz-option-${questionIndex}-${optionIndex}`}>
                Choice {optionIndex + 1}
              </label>
              <input
                id={`quiz-option-${questionIndex}-${optionIndex}`}
                value={option}
                maxLength={500}
                disabled={saving}
                onChange={event =>
                  updateOption(questionIndex, optionIndex, event.target.value)
                }
                placeholder={`Enter choice ${optionIndex + 1}`}
              />

              {question.options.length > 2 && (
                <button
                  type="button"
                  className="btn s"
                  onClick={() => removeOption(questionIndex, optionIndex)}
                  disabled={saving}
                >
                  Remove choice
                </button>
              )}
            </div>
          ))}

          <button
            type="button"
            className="btn s"
            onClick={() => addOption(questionIndex)}
            disabled={saving}
          >
            Add choice
          </button>

          <label htmlFor={`quiz-answer-${questionIndex}`}>
            Correct answer
          </label>
          <select
            id={`quiz-answer-${questionIndex}`}
            value={question.correctAnswer}
            disabled={saving}
            onChange={event =>
              updateQuestion(questionIndex, "correctAnswer", event.target.value)
            }
          >
            <option value="">Select the correct answer</option>
            {question.options.map((option, optionIndex) => (
              <option
                key={optionIndex}
                value={option}
                disabled={!option.trim()}
              >
                {option.trim() || `Choice ${optionIndex + 1} (empty)`}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn s"
            onClick={() => removeQuestion(questionIndex)}
            disabled={saving || questions.length === 1}
          >
            Remove question
          </button>
        </section>
      ))}

      <button
        type="button"
        className="btn s"
        onClick={addQuestion}
        disabled={saving}
      >
        Add another question
      </button>

      <div style={{ marginTop: "18px" }}>
        <button
          type="button"
          className="btn"
          onClick={saveQuiz}
          disabled={saving || loading}
        >
          {saving ? "Saving..." : quiz ? "Save changes" : "Create quiz"}
        </button>
      </div>
    </>
  );
}
