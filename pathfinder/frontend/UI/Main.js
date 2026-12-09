(function () {
  const SUPABASE_URL = "https://gnpurfdfxfhzhisiqqez.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_38ZHMsAA0_iPSa6ex9YKuQ_CCTmNjMW";
  const SUPABASE_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/hal`;
  const ACCESS_TOKEN_KEY = "pathfinder-supabase-access-token";
  const REFRESH_TOKEN_KEY = "pathfinder-supabase-refresh-token";
  const TOKEN_EXPIRY_KEY = "pathfinder-supabase-token-expiry";

  // Student details for the planner.
  const student = { name: "", student_id: "", class_year: "", graduation_term: "" };
  let authenticatedUserId = "";
  function userStorageKey(key) {
    if (!authenticatedUserId) throw new Error("Sign-in required");
    return key + ":" + authenticatedUserId;
  }
  function clearSession() {
    for (const key of ["pathfinder-authenticated", "pathfinder-auth-version", ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, TOKEN_EXPIRY_KEY]) {
      sessionStorage.removeItem(key);
    }
  }
  let refreshInFlight;
  async function refreshUserToken() {
    if (refreshInFlight) return refreshInFlight;
    refreshInFlight = (async () => {
      const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_KEY);
      if (!refreshToken) return null;
      const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.access_token) return null;
      sessionStorage.setItem(ACCESS_TOKEN_KEY, data.access_token);
      if (data.refresh_token) sessionStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
      sessionStorage.setItem(TOKEN_EXPIRY_KEY, String(data.expires_at || Math.floor(Date.now()/1000) + (data.expires_in || 0)));
      return data.access_token;
    })();
    try { return await refreshInFlight; } finally { refreshInFlight = null; }
  }
  async function currentAccessToken() {
    const token = sessionStorage.getItem(ACCESS_TOKEN_KEY);
    const expiry = Number(sessionStorage.getItem(TOKEN_EXPIRY_KEY));
    return token && expiry > Math.floor(Date.now()/1000) + 30 ? token : refreshUserToken();
  }
  async function loadAuthenticatedProfile() {
    if (sessionStorage.getItem("pathfinder-auth-version") !== "2") return false;
    const token = await currentAccessToken();
    if (!token) return false;
    const headers = { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` };
    const userResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers });
    if (!userResponse.ok) return false;
    const user = await userResponse.json();
    if (!user.id) return false;
    const response = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=id,full_name,role,student_number,class_year,graduation_term`, { headers });
    if (!response.ok) return false;
    const profiles = await response.json();
    const profile = profiles[0];
    if (!profile || profile.id !== user.id || profile.role !== "student") return false;
    authenticatedUserId = user.id;
    student.name = profile.full_name;
    student.student_id = profile.student_number || "Not set";
    student.class_year = profile.class_year || "Not set";
    student.graduation_term = profile.graduation_term || "Not set";
    identityFields.splice(0, identityFields.length, ["STUDENT", student.name], ["ID NUMBER", student.student_id], ["CLASS YEAR", student.class_year], ["PROJECTED GRADUATION", student.graduation_term]);
    return true;
  }

  // Top summary fields.
  const identityFields = [
    ["STUDENT", student.name],
    ["ID NUMBER", student.student_id],
    ["CLASS YEAR", student.class_year],
    ["PROJECTED GRADUATION", student.graduation_term],
  ];

  const pageContent = {
    major: {
      title: "Major Progress",
      subtitle: "DECLARED MAJOR · DEGREE REQUIREMENTS",
      label: "Major",
    },
    minor: {
      title: "Minor Progress",
      subtitle: "DECLARED MINORS · DEGREE REQUIREMENTS",
      label: "Minor",
    },
  };
  const currentPage = (window.location.pathname.split("/").pop().replace(/\.html$/, "") || "index").replace(/^dashboard$/, "index");
  const isCoursesPage = currentPage === "courses";
  const isHistoryPage = currentPage === "history";
  const isOpportunitiesPage = currentPage === "opportunities";
  const COURSE_HISTORY_KEY = "pathfinder-course-history";
  const COURSE_CATALOG_URL = "./course-catalog.csv";
  const LETTER_GRADE_POINTS = {
    "A+": 4, A: 4, "A-": 3.7, "B+": 3.3, B: 3, "B-": 2.7,
    "C+": 2.3, C: 2, "C-": 1.7, "D+": 1.3, D: 1, "D-": 0.7, F: 0,
  };
  let programDefinitions = [
    {
      name: "Computer Science",
      type: "major",
      requirements: [
        { label: "Computer Science I", matches: (course) => course.subject === "CSI" && /^Computer Science I(?::|$)/.test(course.name), slots: 1 },
        { label: "CSI 111 — Computer Science II", codes: ["CSI 111"], slots: 1 },
        { label: "CSI 210 — Software Engineering", codes: ["CSI 210"], slots: 1 },
        { label: "CSI 220 — Data Structures & Algorithms", codes: ["CSI 220"], slots: 1 },
        { label: "CSI 240 — Computer Organization", codes: ["CSI 240"], slots: 1 },
        { label: "CSI 370 — CUE: Computer Science Seminar", codes: ["CSI 370"], slots: 1 },
        { label: "STA 119 or MTH 226", codes: ["STA 119", "MTH 226"], slots: 1 },
        { label: "Three additional CSI electives numbered 300 or higher", matches: (course) => course.subject === "CSI" && Number.parseInt(course.number, 10) >= 300 && course.number !== "370", slots: 3 },
      ],
    },
    {
      name: "Computer Science",
      type: "minor",
      requirements: [
        { label: "Two CSI electives numbered 300 or higher", matches: (course) => course.subject === "CSI" && Number.parseInt(course.number, 10) >= 300, slots: 2 },
      ],
    },
    {
      name: "Mathematics",
      type: "major",
      requirements: [
        { label: "STA 119 — Statistical Analysis", codes: ["STA 119"], slots: 1 },
        { label: "MTH 121 — Calculus I", codes: ["MTH 121"], slots: 1 },
        { label: "MTH 122 — Calculus II", codes: ["MTH 122"], slots: 1 },
        { label: "MTH 223 — Calculus III", codes: ["MTH 223"], slots: 1 },
        { label: "MTH 226 — Linear Algebra", codes: ["MTH 226"], slots: 1 },
        { label: "MTH 240 — Transition to Abstract Mathematics", codes: ["MTH 240"], slots: 1 },
        { label: "Any 100-level Computer Science course", matches: (course) => course.subject === "CSI" && Number.parseInt(course.number, 10) >= 100 && Number.parseInt(course.number, 10) < 200, slots: 1 },
        { label: "Mathematics CUE: MTH 975 or MTH 353", codes: ["MTH 975", "MTH 353"], slots: 1 },
        {
          label: "Four MTH courses numbered 300 or higher, including MTH 326 or MTH 337",
          matches: (course) => course.subject === "MTH" && Number.parseInt(course.number, 10) >= 300,
          slots: 4,
          requiresOneOf: ["MTH 326", "MTH 337"],
        },
        {
          label: "One additional MTH or STA course numbered 200 or higher",
          matches: (course) => ["MTH", "STA"].includes(course.subject) && Number.parseInt(course.number, 10) >= 200,
          slots: 1,
        },
      ],
    },
    {
      name: "Mathematics",
      type: "minor",
      requirements: [
        {
          label: "Three courses: MTH 120, any MTH 200+, or any 100-level CSI (at most one 100-level course)",
          matches: (course) =>
            course.code === "MTH 120" ||
            (course.subject === "MTH" && Number.parseInt(course.number, 10) >= 200) ||
            (course.subject === "CSI" && Number.parseInt(course.number, 10) >= 100 && Number.parseInt(course.number, 10) < 200),
          slots: 3,
          maxOneHundredLevel: true,
        },
      ],
    },
  ];

  const PROGRAM_SELECTION_KEY = "pathfinder-program-selection";
  const initialProgramSelection = { major: "Computer Science", minors: [] };
  let majorOptions = [...new Set(programDefinitions.filter((program) => program.type === "major").map((program) => program.name))];
  let minorOptions = [...new Set(programDefinitions.filter((program) => program.type === "minor").map((program) => program.name))];
  const isProgramsPage = currentPage === "programs";
  let unsupportedMinorsRemoved = false;

  let academicHistory = [];
  let academicSelection = null;
  let academicReady = false;
  let academicWritePending = false;
  async function plannerRequest(path = "", method = "GET", body) {
    const base = location.hostname.endsWith(".github.io")
      ? "https://muhlenberg-pathfinder.onrender.com/api/planner"
      : "/api/planner";
    let token = await currentAccessToken();
    if (!token) throw new Error("Please sign in again.");
    const send = () => fetch(base + path, {
      method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: "no-store"
    });
    let response = await send();
    if (response.status === 401) {
      token = await refreshUserToken();
      if (!token) throw new Error("Please sign in again.");
      response = await send();
    }
    if (!response.ok) throw new Error("Academic data request failed (" + response.status + "). Please retry.");
    return response.json();
  }
  async function loadAcademicData() {
    const data = await plannerRequest();
    if (!Array.isArray(data.history)) throw new Error("Invalid academic data response");
    academicHistory = data.history;
    academicSelection = data.selection;
    academicReady = true;
  }
  let programCatalogWarning = "";
  async function loadProgramCatalog() {
    const data = await plannerRequest("/program-catalog");
    if (!Array.isArray(data.programs) || !data.programs.length) throw new Error("No programs returned");
    const original = programDefinitions;
    const definitions = data.programs.filter(p => ["major", "minor"].includes(String(p.type).toLowerCase())).map(p => {
      const type = String(p.type).toLowerCase();
      const existing = original.find(d => d.name === p.name && d.type === type);
      // Retain the reviewed CS/math logic, including special alternative and level rules.
      if (existing) return existing;
      const requirements = Array.isArray(p.requirements) ? p.requirements : [];
      // Path alternatives and free-form notes need manual review; do not claim completion.
      const usable = requirements.length > 0 && requirements.every(r =>
        !String(r.path ?? "").trim() && !String(r.notes ?? "").trim() &&
        Number.isInteger(Number(r.courses_required)) && Number(r.courses_required) > 0 &&
        Array.isArray(r.items) && r.items.length > 0 && r.items.every(item =>
          String(item.prefix ?? "").trim() &&
          (String(item.number ?? "").trim() || item.min_number != null || item.max_number != null)
        ));
      return { name: p.name, type, requirements: usable ? requirements.map(r => ({
        label: r.name, slots: Number(r.courses_required),
        matches: course => r.items.some(item => {
          if (String(item.prefix).trim().toUpperCase() !== String(course.subject).trim().toUpperCase()) return false;
          if (String(item.number ?? "").trim()) return String(item.number).trim().toUpperCase() === String(course.number).trim().toUpperCase();
          const n = Number.parseInt(course.number, 10);
          return Number.isFinite(n) && (item.min_number == null || n >= Number(item.min_number)) && (item.max_number == null || n <= Number(item.max_number));
        })
      })) : [] };
    });
    if (!definitions.some(p => p.type === "major")) throw new Error("No major programs returned");
    programDefinitions = definitions;
    majorOptions = [...new Set(definitions.filter(p => p.type === "major").map(p => p.name))];
    minorOptions = [...new Set(definitions.filter(p => p.type === "minor").map(p => p.name))];
  }
  function getProgramSelection() {
    const selection = academicSelection;
    const major = majorOptions.includes(selection?.major) ? selection.major : (majorOptions.includes(initialProgramSelection.major) ? initialProgramSelection.major : majorOptions[0]);
    const minors = Array.isArray(selection?.minors)
      ? [...new Set(selection.minors)].filter(m => minorOptions.includes(m) && m !== major).slice(0, 2) : [];
    return { major, minors };
  }
  async function saveProgramSelection(selection) {
    if (!academicReady || academicWritePending) throw new Error("Academic data is not ready. Please retry.");
    academicWritePending = true;
    try {
      await plannerRequest("/programs", "PUT", selection);
      academicSelection = { major: selection.major, minors: [...selection.minors] };
    } finally { academicWritePending = false; }
  }
  function getCourseHistory() {
    return academicHistory.map(course => ({ ...course }));
  }
  async function saveCourseRecord(record) {
    if (!academicReady || academicWritePending) throw new Error("Academic data is not ready. Please retry.");
    academicWritePending = true;
    try {
      await plannerRequest("/course", "PUT", { code: record.code, grade: record.grade, units: record.units });
      await loadAcademicData();
    } finally { academicWritePending = false; }
  }
  async function removeCourseRecord(code) {
    if (!academicReady || academicWritePending) throw new Error("Academic data is not ready. Please retry.");
    academicWritePending = true;
    try {
      await plannerRequest("/course?code=" + encodeURIComponent(code), "DELETE");
      await loadAcademicData();
    } finally { academicWritePending = false; }
  }

  function isBlockedAsFirstComputerScienceCourse(course, history, editingCode = null) {
    const selection = getProgramSelection();
    if (selection.major !== "Computer Science") return false;
    if (!["CSI 111", "CSI 970"].includes(course.code)) return false;
    const remainingHistory = editingCode
      ? history.filter((saved) => saved.code !== editingCode)
      : history;
    return !remainingHistory.some((saved) =>
      saved.subject === "CSI" && !["CSI 111", "CSI 970"].includes(saved.code)
    );
  }

  function calculateGpa(history) {
    const eligible = history.filter((course) => Object.hasOwn(LETTER_GRADE_POINTS, course.grade) && Number.isFinite(course.units) && course.units > 0);
    const units = eligible.reduce((total, course) => total + course.units, 0);
    if (!units) return null;
    const qualityPoints = eligible.reduce((total, course) => total + LETTER_GRADE_POINTS[course.grade] * course.units, 0);
    return (qualityPoints / units).toFixed(2);
  }
function matchesRequirement(course, requirement) {
  if (requirement.codes) {
    return requirement.codes.includes(course.code);
  }

  return requirement.matches(course);
}
  function evaluateProgram(program, history, catalog = []) {
    const courseByCode = new Map(history.map((course) => [course.code, course]));
    const usedCodes = new Set();
    const requirements = program.requirements.map((requirement) => {
      let candidates = history.filter((course) => {
        const matchesCode = matchesRequirement(course, requirement);
        return matchesCode && !usedCodes.has(course.code);
      });
      const hasOneHundredLevelCourse = candidates.some((course) => Number.parseInt(course.number, 10) < 200);
      if (requirement.requiresOneOf) {
        candidates.sort((left, right) =>
          Number(requirement.requiresOneOf.includes(right.code)) - Number(requirement.requiresOneOf.includes(left.code))
        );
      }
      if (requirement.maxOneHundredLevel) {
        const oneHundredLevel = candidates.filter((course) => Number.parseInt(course.number, 10) < 200);
        const higherLevel = candidates.filter((course) => Number.parseInt(course.number, 10) >= 200);
        candidates = [...higherLevel, ...oneHundredLevel.slice(0, 1)];
      }

      const requiredAlternativeComplete = !requirement.requiresOneOf ||
        requirement.requiresOneOf.some((code) => courseByCode.has(code));
      const complete = candidates.slice(0, requirement.slots);
      let completedSlots = complete.length;
      if (requirement.requiresOneOf && !requiredAlternativeComplete) {
        completedSlots = Math.min(completedSlots, requirement.slots - 1);
      }
      complete.slice(0, completedSlots).forEach((course) => usedCodes.add(course.code));
      let availableCourses = catalog.filter((course) => {
        const matchesCode = matchesRequirement(course, requirement);
        const isOneHundredLevel = Number.parseInt(course.number, 10) < 200;
        return matchesCode && !courseByCode.has(course.code) && !usedCodes.has(course.code) &&
          (!requirement.maxOneHundredLevel || !hasOneHundredLevelCourse || !isOneHundredLevel);
      });
      return {
        label: requirement.label,
        slots: requirement.slots,
        completed: completedSlots,
        remaining: requirement.slots - completedSlots,
        satisfiedCourses: complete.slice(0, completedSlots),
        availableCourses,
      };
    });

    return {
      name: program.name,
      type: program.type,
      requirements,
      completed: requirements.reduce((total, requirement) => total + requirement.completed, 0),
      total: requirements.reduce((total, requirement) => total + requirement.slots, 0),
      percent: requirements.length
        ? Math.round(1000 * requirements.reduce((total, requirement) => total + requirement.completed, 0) /
          requirements.reduce((total, requirement) => total + requirement.slots, 0)) / 10
        : null,
    };
  }

  // Shared color palette.
  const COLORS = {
    BG: "#f7f7f7",
    PANEL: "#ffffff",
    INK: "#242424",
    MUTED: "#6d6d6d",
    LINE: "#dedede",
    RED: "#a6192e",
    DARK_RED: "#7f1526",
    GREEN: "#297a55",
  };

  // Page styling.
  const style = document.createElement("style");
  style.textContent = `
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      min-height: 100%;
      background: ${COLORS.BG};
      font-family: "Segoe UI", sans-serif;
      color: ${COLORS.INK};
    }
    body {
      display: flex;
      justify-content: stretch;
      align-items: stretch;
      padding: 0;
      min-height: 100vh;
    }
    .pathfinder-shell {
      width: 100vw;
      height: 100vh;
      display: grid;
      grid-template-columns: 235px 1fr;
      background: ${COLORS.BG};
    }
    .sidebar {
      display: flex;
      height: 100vh;
      flex-direction: column;
      background: ${COLORS.RED};
      padding: 0;
      color: white;
      min-height: 100vh;
      position: relative;
    }
    .sidebar-brand {
      padding: 24px 24px 4px;
    }
    .sidebar-logo {
      display: block;
      width: 100%;
      max-width: 185px;
      height: auto;
    }
    @media (max-width: 620px) {
      .sidebar-brand { padding: 4px 0; }
      .sidebar-logo { max-width: 145px; }
    }
    .sidebar-title {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.02em;
      padding: 28px 28px 0;
      line-height: 1.3;
    }
    .sidebar-subtitle {
      font-size: 9px;
      color: #f6dfe3;
      padding: 6px 28px 0;
      line-height: 1.4;
    }
    .sidebar-divider {
      height: 1px;
      background: #c75d6d;
      margin: 26px 22px;
    }
    .sidebar-nav {
      display: flex;
      flex-direction: column;
      gap: 0;
      padding: 0;
    }
    .sidebar-button {
      width: 100%;
      border: none;
      background: ${COLORS.RED};
      color: white;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-align: left;
      padding: 11px 18px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: flex-start;
      line-height: 1.25;
      border-top: 1px solid rgba(255,255,255,0.08);
    }
    .sidebar-button:first-child {
      border-top: none;
    }
    .sidebar-button:hover {
      background: ${COLORS.DARK_RED};
    }
    .sidebar-button--active {
      background: ${COLORS.DARK_RED};
    }
    .sidebar-button--active:hover {
      background: ${COLORS.DARK_RED};
    }
    .sidebar-signout {
      width: calc(100% - 32px);
      margin: auto 16px 18px;
      border: 1px solid rgba(255, 255, 255, 0.45);
      border-radius: 6px;
    }
    /* Progress parent item. */
    .sidebar-button--parent {
      border-top: none;
    }
    /* Nested items under Progress. */
    .sidebar-button--child {
      padding-left: 30px;
      margin-left: 12px;
      width: calc(100% - 12px);
      border-top: none;
      background: ${COLORS.RED};
    }
    /* Submenu for Progress. */
    .sidebar-submenu {
      display: none;
      flex-direction: column;
      gap: 0;
      padding-bottom: 4px;
    }
    .sidebar-submenu.is-open {
      display: flex;
    }
    .sidebar-section-label {
      color: #f2c4cb;
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.08em;
      padding: 0 28px;
      margin-top: 6px;
    }
    .student-name {
      font-size: 10px;
      font-weight: 700;
      color: white;
      padding: 9px 28px 0;
      line-height: 1.35;
    }
    .student-id {
      font-size: 9px;
      color: #f6dfe3;
      padding: 0 28px;
      line-height: 1.4;
    }
    /* Main content area. */
    .main-panel {
      background: ${COLORS.BG};
      padding: 30px 38px 0 38px;
      min-height: 100vh;
      overflow: auto;
    }
    /* Page header. */
    .header {
      margin-bottom: 18px;
    }
    .header-title {
      font-size: 24px;
      font-weight: 700;
      margin: 0;
      line-height: 1.2;
      color: ${COLORS.INK};
    }
    .header-subtitle {
      margin-top: 4px;
      font-size: 10px;
      color: ${COLORS.MUTED};
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }
    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-top: 10px;
      padding: 6px 10px;
      border-radius: 999px;
      background: rgba(166, 25, 46, 0.08);
      border: 1px solid rgba(166, 25, 46, 0.2);
      color: ${COLORS.DARK_RED};
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: ${COLORS.GREEN};
      box-shadow: 0 0 0 2px rgba(41, 122, 85, 0.14);
    }
    /* Student info bar. */
    .identity-bar {
      background: ${COLORS.PANEL};
      border: 1px solid ${COLORS.LINE};
      padding: 14px 18px;
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    .identity-cell {
      min-width: 0;
    }
    .identity-label {
      font-size: 7px;
      color: ${COLORS.MUTED};
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 5px;
      display: block;
    }
    .identity-value {
      font-size: 10px;
      font-weight: 700;
      color: ${COLORS.INK};
      line-height: 1.4;
      white-space: normal;
      word-break: break-word;
      max-width: 135px;
    }
    /* Main progress card. */
    .content-card {
      background: ${COLORS.PANEL};
      border: 1px solid ${COLORS.LINE};
      padding: 15px 18px;
      margin-bottom: 10px;
      min-height: 200px;
    }
    .panel-title {
      font-size: 13px;
      font-weight: 700;
      margin: 0 0 10px;
      letter-spacing: 0.01em;
      color: ${COLORS.INK};
      text-transform: uppercase;
    }
    /* Progress rings row. */
    .progress-charts {
      display: flex;
      gap: 5px;
      margin-bottom: 18px;
    }
    /* One progress ring. */
    .progress-chart {
      flex: 1 1 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      min-width: 0;
    }
    /* Circular completion ring. */
    .progress-ring {
      width: 92px;
      height: 92px;
      border-radius: 50%;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #eeeeee;
      overflow: hidden;
    }
    .progress-ring::before {
      content: "";
      position: absolute;
      inset: 10px;
      background: ${COLORS.PANEL};
      border-radius: 50%;
      z-index: 0;
    }
    .progress-ring-value {
      position: relative;
      z-index: 1;
      font-size: 11px;
      font-weight: 700;
      color: ${COLORS.INK};
    }
    .progress-chart-label {
      margin-top: 4px;
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: ${COLORS.INK};
      text-transform: uppercase;
    }
    /* Upcoming courses. */
    .next-courses {
      margin-top: 6px;
    }
    .next-courses-label {
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.08em;
      color: ${COLORS.MUTED};
      margin-bottom: 7px;
      text-transform: uppercase;
      display: block;
    }
    .course-item {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 10px;
      font-weight: 700;
      color: ${COLORS.INK};
      margin: 5px 0;
      line-height: 1.45;
      letter-spacing: 0.08em;
    }
    .course-arrow {
      font-size: 12px;
      color: ${COLORS.INK};
      line-height: 1;
      display: inline-block;
      transform: translateY(-1px);
    }
    .detail-intro {
      max-width: 720px;
      margin: 0 0 22px;
      color: ${COLORS.MUTED};
      font-size: 14px;
      line-height: 1.6;
    }
    .detail-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.6fr) minmax(230px, 0.9fr);
      gap: 16px;
      align-items: stretch;
    }
    .detail-card {
      background: ${COLORS.PANEL};
      border: 1px solid ${COLORS.LINE};
      border-radius: 10px;
      padding: 24px;
      box-shadow: 0 4px 16px rgba(36, 36, 36, 0.035);
    }
    .detail-card--primary {
      border-top: 4px solid ${COLORS.RED};
    }
    .detail-eyebrow {
      margin: 0 0 8px;
      color: ${COLORS.MUTED};
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    .detail-program {
      margin: 0;
      font-size: 22px;
      line-height: 1.25;
    }
    .detail-copy {
      margin: 8px 0 22px;
      color: ${COLORS.MUTED};
      font-size: 13px;
      line-height: 1.55;
    }
    .course-list {
      overflow: hidden;
      border: 1px solid ${COLORS.LINE};
      border-radius: 10px;
      background: ${COLORS.PANEL};
    }
    .course-list-summary {
      margin: 0;
      padding: 16px 20px;
      color: ${COLORS.MUTED};
      font-size: 13px;
    }
    .planner-card {
      margin-bottom: 18px;
      padding: 18px;
      border: 1px solid ${COLORS.LINE};
      border-radius: 10px;
      background: ${COLORS.PANEL};
    }
    .planner-card-title {
      margin: 0 0 12px;
      font-size: 16px;
    }
    .course-entry-form {
      display: grid;
      grid-template-columns: minmax(200px, 2fr) minmax(110px, .7fr) minmax(100px, .6fr) auto;
      align-items: end;
      gap: 12px;
    }
    .program-selection-form {
      display: grid;
      gap: 18px;
      max-width: 620px;
    }
    .minor-selection-list {
      display: grid;
      gap: 10px;
    }
    .minor-selection-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: end;
      gap: 10px;
    }
    .planner-field label {
      display: block;
      margin-bottom: 5px;
      color: ${COLORS.MUTED};
      font-size: 12px;
      font-weight: 600;
    }
    .planner-field input,
    .planner-field select {
      width: 100%;
      min-height: 40px;
      padding: 8px 10px;
      border: 1px solid ${COLORS.LINE};
      border-radius: 6px;
      background: #fff;
      color: ${COLORS.INK};
    }
    .planner-action {
      min-height: 40px;
      padding: 8px 14px;
      border: 0;
      border-radius: 6px;
      background: ${COLORS.RED};
      color: #fff;
      font-weight: 700;
      cursor: pointer;
    }
    .planner-action:hover { background: ${COLORS.DARK_RED}; }
    .planner-action--secondary {
      border: 1px solid ${COLORS.LINE};
      background: #fff;
      color: ${COLORS.INK};
    }
    .planner-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .planner-error,
    .planner-note {
      margin: 10px 0 0;
      color: ${COLORS.MUTED};
      font-size: 12px;
      line-height: 1.5;
    }
    .planner-error { color: #a4001d; }
    .requirement-list,
    .suggestion-list {
      display: grid;
      gap: 12px;
    }
    .requirement-item,
    .suggestion-item {
      padding: 15px;
      border: 1px solid ${COLORS.LINE};
      border-radius: 8px;
      background: ${COLORS.PANEL};
    }
    .requirement-item h3,
    .suggestion-item h3 {
      margin: 0;
      font-size: 14px;
    }
    .requirement-item p,
    .suggestion-item p {
      margin: 6px 0 0;
      color: ${COLORS.MUTED};
      font-size: 12px;
      line-height: 1.5;
    }
    .course-options {
      max-height: 180px;
      margin: 8px 0 0;
      padding: 8px 10px 8px 28px;
      overflow: auto;
      border-radius: 6px;
      background: #f7f7f7;
      color: ${COLORS.MUTED};
      font-size: 12px;
      line-height: 1.6;
    }
    .suggestion-item {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 14px;
    }
    .suggestion-percent {
      color: ${COLORS.RED};
      font-size: 20px;
      font-weight: 700;
      white-space: nowrap;
    }
    .table-actions {
      display: flex;
      gap: 8px;
    }
    .table-action {
      border: 0;
      padding: 4px 0;
      background: transparent;
      color: ${COLORS.DARK_RED};
      font-size: 12px;
      text-decoration: underline;
      cursor: pointer;
    }
    .course-table-wrap {
      max-height: calc(100vh - 190px);
      overflow: auto;
    }
    .course-table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
    }
    .course-table th,
    .course-table td {
      padding: 12px 20px;
      border-top: 1px solid ${COLORS.LINE};
      font-size: 13px;
      line-height: 1.4;
    }
    .course-table th {
      position: sticky;
      top: 0;
      z-index: 1;
      background: #f4f4f5;
      color: ${COLORS.MUTED};
      font-size: 10px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .course-table td:first-child,
    .course-table td:nth-child(2) {
      white-space: nowrap;
      font-weight: 600;
    }
    .detail-progress-heading {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      align-items: baseline;
      font-size: 12px;
      font-weight: 700;
    }
    .detail-progress-heading span:last-child {
      color: ${COLORS.DARK_RED};
    }
    .detail-track {
      width: 100%;
      height: 9px;
      margin-top: 10px;
      overflow: hidden;
      border-radius: 999px;
      background: #f0e8e9;
    }
    .detail-track-fill {
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, ${COLORS.RED}, ${COLORS.DARK_RED});
    }
    .detail-metrics {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-top: 24px;
    }
    .detail-metric {
      padding: 14px;
      border-radius: 8px;
      background: #faf7f7;
    }
    .detail-metric-value {
      display: block;
      font-size: 18px;
      font-weight: 700;
      line-height: 1.2;
    }
    .detail-metric-label {
      display: block;
      margin-top: 5px;
      color: ${COLORS.MUTED};
      font-size: 10px;
      font-weight: 600;
      line-height: 1.4;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .detail-side-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: ${COLORS.DARK_RED};
      border: 0;
      color: white;
    }
    .detail-side-card .detail-eyebrow,
    .detail-side-card .detail-copy {
      color: #f5dfe2;
    }
    .detail-side-number {
      margin: 12px 0 0;
      font-size: 42px;
      font-weight: 700;
      letter-spacing: -0.04em;
      line-height: 1;
    }
    .detail-side-caption {
      margin: 8px 0 0;
      color: #f5dfe2;
      font-size: 12px;
    }
    .dashboard-page .header-title {
      font-size: 32px;
    }
    .dashboard-page .header-subtitle {
      font-size: 12px;
    }
    .dashboard-page .identity-bar {
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 16px;
      padding: 20px;
      margin-bottom: 16px;
    }
    .dashboard-page .identity-label {
      font-size: 10px;
    }
    .dashboard-page .identity-value {
      max-width: none;
      font-size: 14px;
    }
    .dashboard-page .content-card {
      min-height: 0;
      padding: 20px 22px;
    }
    .dashboard-page .panel-title {
      font-size: 18px;
      margin-bottom: 14px;
    }
    .dashboard-page .progress-charts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      align-items: center;
      gap: 16px;
      margin-bottom: 16px;
    }
    .dashboard-page .progress-ring {
      width: 108px;
      height: 108px;
    }
    .dashboard-page .progress-ring-value {
      font-size: 16px;
    }
    .dashboard-page .progress-chart-label {
      font-size: 11px;
      line-height: 1.35;
      text-align: center;
    }
    .dashboard-page .detail-metric-value {
      font-size: 20px;
    }
    .dashboard-page .detail-metric-label {
      font-size: 12px;
    }
    .dashboard-page .next-courses-label {
      font-size: 11px;
    }
    .dashboard-page .empty-courses {
      font-size: 14px;
      padding: 12px 14px;
    }
    .empty-courses {
      padding: 14px 16px;
      border: 1px dashed ${COLORS.LINE};
      border-radius: 7px;
      background: #fcfbfb;
      color: ${COLORS.MUTED};
      font-size: 12px;
      line-height: 1.5;
    }
    .hal-widget {
      position: fixed;
      right: 22px;
      bottom: 20px;
      z-index: 20;
      font-family: inherit;
    }
    .hal-toggle {
      display: block;
      margin-left: auto;
      padding: 12px 18px;
      border: 0;
      border-radius: 999px;
      background: ${COLORS.RED};
      box-shadow: 0 5px 18px rgba(36, 36, 36, 0.2);
      color: #fff;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .hal-toggle:hover,
    .hal-toggle:focus-visible {
      background: ${COLORS.DARK_RED};
    }
    .hal-panel {
      display: flex;
      width: min(360px, calc(100vw - 32px));
      height: min(500px, calc(100vh - 100px));
      min-height: 320px;
      margin-bottom: 12px;
      flex-direction: column;
      overflow: hidden;
      border: 1px solid ${COLORS.LINE};
      border-radius: 12px;
      background: ${COLORS.PANEL};
      box-shadow: 0 8px 30px rgba(36, 36, 36, 0.2);
    }
    .hal-panel[hidden] { display: none; }
    .hal-header {
      padding: 15px 17px;
      background: ${COLORS.RED};
      color: #fff;
    }
    .hal-title {
      margin: 0;
      font-size: 15px;
    }
    .hal-status {
      margin: 4px 0 0;
      color: #f6dfe3;
      font-size: 11px;
    }
    .hal-messages {
      display: flex;
      min-height: 0;
      padding: 14px;
      flex: 1;
      flex-direction: column;
      gap: 10px;
      overflow: auto;
    }
    .hal-message {
      max-width: 94%;
      margin: 0;
      padding: 10px 12px;
      border-radius: 10px;
      background: #f3f3f3;
      font-size: 12px;
      line-height: 1.5;
      white-space: pre-line;
    }
    .hal-message--user {
      align-self: flex-end;
      background: #f8e9ec;
    }
    .hal-action {
      align-self: flex-start;
      padding: 8px 11px;
      border: 1px solid ${COLORS.RED};
      border-radius: 6px;
      background: #fff;
      color: ${COLORS.DARK_RED};
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .hal-action:hover,
    .hal-action:focus-visible {
      background: #f8e9ec;
    }
    .hal-options {
      display: flex;
      padding: 10px 12px 12px;
      flex-wrap: wrap;
      justify-content: center;
      gap: 7px;
      border-top: 1px solid ${COLORS.LINE};
    }
    .hal-option {
      min-height: 32px;
      padding: 7px 10px;
      border: 1px solid ${COLORS.LINE};
      border-radius: 999px;
      background: #fff;
      color: ${COLORS.INK};
      font-size: 11px;
      font-weight: 600;
      line-height: 1.25;
      cursor: pointer;
    }
    .hal-option:hover,
    .hal-option:focus-visible {
      border-color: ${COLORS.RED};
      color: ${COLORS.DARK_RED};
    }
    .hal-composer {
      display: grid;
      padding: 10px 12px 12px;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 7px;
      border-top: 1px solid ${COLORS.LINE};
    }
    .hal-input {
      min-width: 0;
      height: 38px;
      box-sizing: border-box;
      padding: 8px 10px;
      border: 1px solid ${COLORS.LINE};
      border-radius: 6px;
      color: ${COLORS.INK};
      font: inherit;
      font-size: 12px;
    }
    .hal-input:focus {
      border-color: ${COLORS.RED};
      outline: 2px solid rgba(164, 0, 29, 0.12);
    }
    .hal-send {
      min-width: 58px;
      border: 0;
      border-radius: 6px;
      background: ${COLORS.RED};
      color: #fff;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .hal-send:hover,
    .hal-send:focus-visible {
      background: ${COLORS.DARK_RED};
    }
    .hal-send:disabled,
    .hal-input:disabled {
      cursor: wait;
      opacity: 0.65;
    }
    @media (max-width: 900px) {
      .pathfinder-shell {
        grid-template-columns: 200px minmax(0, 1fr);
      }
      .main-panel {
        padding: 26px 24px;
      }
      .identity-bar {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      .detail-grid {
        grid-template-columns: 1fr;
      }
      .detail-side-card {
        min-height: 190px;
      }
    }
    @media (max-width: 620px) {
      body {
        display: block;
      }
      .pathfinder-shell {
        width: 100%;
        height: auto;
        min-height: 100vh;
        display: block;
      }
      .sidebar {
        height: auto;
        min-height: 0;
        padding: 14px 16px;
      }
      .sidebar-title {
        padding: 0;
        font-size: 17px;
      }
      .sidebar-subtitle,
      .sidebar-divider,
      .sidebar-section-label,
      .student-name,
      .student-id {
        display: none;
      }
      .sidebar-nav {
        margin-top: 12px;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 5px;
      }
      .sidebar-button,
      .sidebar-button--child {
        width: auto;
        margin: 0;
        justify-content: center;
        padding: 9px 4px;
        border: 0;
        border-radius: 6px;
        font-size: 9px;
      }
      .course-table th,
      .course-table td {
        padding: 10px 12px;
      }
      .course-table-wrap {
        max-height: calc(100vh - 230px);
      }
      .course-entry-form {
        grid-template-columns: 1fr 1fr;
      }
      .program-selection-form {
        max-width: none;
      }
      .course-entry-form .planner-field:first-child {
        grid-column: 1 / -1;
      }
      .course-entry-form .planner-actions {
        grid-column: 1 / -1;
      }
      .suggestion-item {
        flex-direction: column;
      }
      .sidebar-signout {
        width: 100%;
        margin: 10px 0 0;
      }
      .sidebar-submenu {
        display: contents;
      }
      .main-panel {
        min-height: calc(100vh - 98px);
        padding: 24px 16px;
      }
      .header-title {
        font-size: 26px;
      }
      .dashboard-page .header-title {
        font-size: 28px;
      }
      .identity-bar {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .progress-charts {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 18px 8px;
      }
      .detail-card {
        padding: 19px;
      }
      .detail-metrics {
        grid-template-columns: 1fr;
      }
      .hal-widget {
        right: 12px;
        bottom: 12px;
      }
      .hal-panel {
        height: min(500px, calc(100vh - 82px));
      }
    }
  `;
  document.head.appendChild(style);

  // Create an element quickly.
  function createElement(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  // Create a text element.
  const textNode = (tag, className, text) => {
    const el = createElement(tag, className);
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  };

  function goToPage(pageName) {
    if (academicWritePending) return;
    window.location.href = location.hostname.endsWith(".github.io") && pageName === "index" ? "dashboard.html" : `${pageName}.html`;
  }

  function buildSidebarButton({ label, page, active = false, child = false, onClick }) {
    const button = textNode(
      "button",
      `sidebar-button${child ? " sidebar-button--child" : " sidebar-button--parent"}${active ? " sidebar-button--active" : ""}`,
      label
    );
    button.type = "button";
    if (onClick) button.addEventListener("click", onClick);
    return button;
  }

  function buildPageHeader(title, subtitle) {
    const header = createElement("div", "header");
    header.append(
      textNode("h1", "header-title", title),
      textNode("div", "header-subtitle", subtitle)
    );
    return header;
  }

  // Circular progress ring.
  function createProgressRing(label, value, color) {
    const chart = createElement("div", "progress-chart");
    const ring = createElement("div", "progress-ring");
    ring.style.background = `conic-gradient(from -90deg, ${color} 0 ${value}%, #eeeeee ${value}% 100%)`;

    ring.appendChild(textNode("div", "progress-ring-value", `${value}%`));
    chart.append(ring, textNode("div", "progress-chart-label", label));
    return chart;
  }

  // Build the identity bar.
  function buildIdentityBar(history) {
    const identityBar = createElement("div", "identity-bar");
    const selection = getProgramSelection();
    const fields = [
      ...identityFields.slice(0, 3),
      ["DECLARED MAJOR", selection.major],
      ["MINORS", selection.minors.join(", ") || "None"],
      ...identityFields.slice(3),
      ["CUMULATIVE GPA", calculateGpa(history) || "Unavailable"],
    ];
    fields.forEach(([label, value]) => {
      const cell = createElement("div", "identity-cell");
      cell.append(textNode("span", "identity-label", label), textNode("div", "identity-value", value));
      identityBar.appendChild(cell);
    });
    return identityBar;
  }

  // Build the course-planning empty state.
  function buildNextCourses() {
    const nextCourses = createElement("div", "next-courses");
    nextCourses.appendChild(textNode("span", "next-courses-label", "Next Courses"));
    nextCourses.appendChild(textNode("div", "empty-courses", "Add completed courses to view requirement progress and program suggestions."));
    const button = textNode("button", "table-action", "Open Courses");
    button.type = "button";
    button.addEventListener("click", () => goToPage("courses"));
    nextCourses.appendChild(button);
    return nextCourses;
  }

  function buildMetric(value, label) {
    const metric = createElement("div", "detail-metric");
    metric.append(textNode("span", "detail-metric-value", value), textNode("span", "detail-metric-label", label));
    return metric;
  }

  function buildProgramProgressCard(label, programName, history, catalog, catalogError) {
    const program = programDefinitions.find((definition) => definition.name === programName && definition.type === label.toLowerCase());
    const content = createElement("section", "planner-card");
    content.appendChild(textNode("h2", "planner-card-title", `${label}: ${programName}`));

    if (!program) {
      content.appendChild(textNode("p", "planner-note", "Progress is unavailable because this program's requirement data is not included in the current catalog files."));
      return content;
    }

    const result = evaluateProgram(program, history, catalog);
    const progress = result.percent;
    const progressHeading = createElement("div", "detail-progress-heading");
    progressHeading.append(
      textNode("span", null, `${result.completed} of ${result.total} requirements completed`),
      textNode("span", null, `${progress}%`)
    );
    const track = createElement("div", "detail-track");
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-label", `${label} requirements completed`);
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "100");
    track.setAttribute("aria-valuenow", String(progress));
    const fill = createElement("div", "detail-track-fill");
    fill.style.width = `${progress}%`;
    track.appendChild(fill);
    const metrics = createElement("div", "detail-metrics");
    metrics.append(
      buildMetric(`${progress}%`, "Completed"),
      buildMetric(String(result.total - result.completed), "Requirement slots remaining"),
      buildMetric(calculateGpa(history) || "Unavailable", "Cumulative GPA")
    );
    content.append(progressHeading, track, metrics);
    if (catalogError) content.appendChild(textNode("p", "planner-error", catalogError));

    const list = createElement("div", "requirement-list");
    result.requirements.forEach((requirement) => {
      const item = createElement("article", "requirement-item");
      item.appendChild(textNode("h3", null, requirement.label));
      item.appendChild(textNode("p", null, `${requirement.completed} of ${requirement.slots} complete${requirement.remaining ? ` · ${requirement.remaining} remaining` : ""}`));
      if (requirement.satisfiedCourses.length) {
        item.appendChild(textNode("p", null, `Counted: ${requirement.satisfiedCourses.map((course) => `${course.code} — ${course.name}`).join("; ")}`));
      }
      if (requirement.remaining && requirement.availableCourses.length) {
        item.appendChild(textNode("p", null, `Available courses (${requirement.availableCourses.length}):`));
        const options = createElement("ul", "course-options");
        requirement.availableCourses.forEach((course) => {
          options.appendChild(textNode("li", null, `${course.code} — ${course.name}`));
        });
        item.appendChild(options);
      }
      list.appendChild(item);
    });
    content.appendChild(list);
    return content;
  }

  async function buildProgramPage(page) {
    const selection = getProgramSelection();
    const selectedPrograms = page.label === "Major" ? [selection.major] : selection.minors;
    const intro = textNode("p", "detail-intro", `Track your ${page.label.toLowerCase()} requirements using courses saved in your course history.`);
    const cards = [];

    if (!selectedPrograms.length) {
      const emptyState = createElement("section", "planner-card");
      emptyState.appendChild(textNode("h2", "planner-card-title", "No minors selected"));
      emptyState.appendChild(textNode("p", "planner-note", "Add one or two minors in My Programs to track their progress here."));
      cards.push(emptyState);
    } else {
      let catalog = [];
      let catalogError = "";
      try {
        catalog = await loadCourseCatalog();
      } catch (error) {
        catalogError = "Course options could not be loaded.";
        console.error("Could not load catalog for requirement view:", error);
      }
      const history = getCourseHistory();
      selectedPrograms.forEach((programName) => {
        cards.push(buildProgramProgressCard(page.label, programName, history, catalog, catalogError));
      });
    }

    return [intro, ...cards];
  }

  function buildProgramSelectionPage() {
    const selection = getProgramSelection();
    const card = createElement("section", "planner-card");
    card.appendChild(textNode("h2", "planner-card-title", "Choose your academic programs"));
    card.appendChild(textNode("p", "planner-note", "Select one major and up to two minors. Your choices are saved to your account and used for your dashboard and requirement progress."));
    card.appendChild(textNode("p", "planner-note", "Select any program available in Supabase. Programs with incomplete or complex requirements will show progress as unavailable."));
    if (unsupportedMinorsRemoved) {
      card.appendChild(textNode("p", "planner-error", "A saved minor was removed because its requirement data is not available."));
    }

    const form = createElement("form", "program-selection-form");
    const majorField = createElement("div", "planner-field");
    const majorLabel = textNode("label", null, "Major");
    const majorSelect = createElement("select");
    majorSelect.required = true;
    majorSelect.setAttribute("aria-label", "Major");
    majorOptions.forEach((name) => majorSelect.appendChild(new Option(name, name)));
    majorSelect.value = selection.major;
    majorField.append(majorLabel, majorSelect);

    const minorGroup = createElement("div", "planner-field");
    minorGroup.appendChild(textNode("div", "identity-label", "MINORS (OPTIONAL · UP TO 2)"));
    const minorRows = createElement("div", "minor-selection-list");
    const minorValues = [...selection.minors];
    const addMinorButton = textNode("button", "planner-action planner-action--secondary", "Add a minor");
    addMinorButton.type = "button";

    const renderMinorRows = () => {
      minorRows.replaceChildren();
      minorValues.forEach((minor, index) => {
        const row = createElement("div", "minor-selection-row");
        const field = createElement("div", "planner-field");
        const label = textNode("label", null, `Minor ${index + 1}`);
        const select = createElement("select");
        select.setAttribute("aria-label", `Minor ${index + 1}`);
        select.appendChild(new Option("Select a minor", ""));
        minorOptions.forEach((name) => select.appendChild(new Option(name, name)));
        select.value = minor;
        select.addEventListener("change", () => {
          minorValues[index] = select.value;
          renderMinorRows();
        });
        field.append(label, select);

        const removeButton = textNode("button", "planner-action planner-action--secondary", "Remove");
        removeButton.type = "button";
        removeButton.setAttribute("aria-label", `Remove minor ${index + 1}`);
        removeButton.addEventListener("click", () => {
          minorValues.splice(index, 1);
          renderMinorRows();
        });

        row.append(field, removeButton);
        minorRows.appendChild(row);
      });
      addMinorButton.hidden = minorValues.length >= 2;
    };

    addMinorButton.addEventListener("click", () => {
      if (minorValues.length < 2) {
        minorValues.push("");
        renderMinorRows();
      }
    });

    renderMinorRows();
    minorGroup.append(minorRows, addMinorButton);

    const error = textNode("p", "planner-error");
    error.hidden = true;
    error.setAttribute("role", "alert");
    const actions = createElement("div", "planner-actions");
    const saveButton = textNode("button", "planner-action", "Save programs");
    saveButton.type = "submit";
    actions.appendChild(saveButton);
    form.append(majorField, minorGroup, error, actions);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const minors = minorValues.filter(Boolean);
      if (minors.length !== minorValues.length) {
        error.textContent = "Choose a minor or remove its empty selection.";
        error.hidden = false;
        return;
      }
      if (minors.includes(majorSelect.value)) {
        error.textContent = "Your major cannot also be selected as a minor.";
        error.hidden = false;
        return;
      }
      if (new Set(minors).size !== minors.length) {
        error.textContent = "Choose each minor only once.";
        error.hidden = false;
        return;
      }
      saveButton.disabled = true;
      try {
        await saveProgramSelection({ major: majorSelect.value, minors });
        goToPage("index");
      } catch (e) {
        error.textContent = e.message;
        error.hidden = false;
      } finally { saveButton.disabled = false; }
    });
    card.appendChild(form);
    return card;
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;

    for (let index = 0; index < text.length; index += 1) {
      const character = text[index];
      if (quoted) {
        if (character === '"' && text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else if (character === '"') {
          quoted = false;
        } else {
          field += character;
        }
      } else if (character === '"') {
        quoted = true;
      } else if (character === ",") {
        row.push(field);
        field = "";
      } else if (character === "\n" || character === "\r") {
        if (character === "\r" && text[index + 1] === "\n") index += 1;
        row.push(field);
        if (row.some((value) => value.trim())) rows.push(row);
        row = [];
        field = "";
      } else {
        field += character;
      }
    }
    if (field || row.length) {
      row.push(field);
      if (row.some((value) => value.trim())) rows.push(row);
    }
    return rows;
  }

  let catalogPromise;
  async function loadCourseCatalog() {
    if (!catalogPromise) catalogPromise = (async () => {
      const data = await plannerRequest("/catalog");
      if (!Array.isArray(data.courses) || !data.courses.length) throw new Error("No courses returned");
      return data.courses.map(row => {
        const subject = String(row.prefix ?? "").trim();
        const number = String(row.number ?? "").trim();
        const name = String(row.name ?? "").trim();
        const units = row.units == null ? null : Number(row.units);
        return { id: row.id, subject, number, name, code: subject + " " + number, units: Number.isFinite(units) && units > 0 ? units : null };
      }).filter(c => c.subject && c.number && c.name);
    })().catch(error => { catalogPromise = null; throw error; });
    return catalogPromise;
  }

  function buildHistoryEditor(catalog) {
    const card = createElement("section", "planner-card");
    card.appendChild(textNode("h2", "planner-card-title", "Completed course history"));
    card.appendChild(textNode("p", "planner-note", "Choose courses from the catalog and save their grade and course units. Records are saved to your account and available across devices."));
    card.appendChild(textNode("p", "planner-note", "Computer Science majors must complete another CSI course before CSI 111 or CSI 970."));

    const form = createElement("form", "course-entry-form");
    const courseField = createElement("div", "planner-field");
    const courseLabel = textNode("label", null, "Catalog course");
    const courseInput = createElement("input");
    courseLabel.htmlFor = "completed-course";
    courseInput.id = "completed-course";
    courseInput.type = "text";
    courseInput.required = true;
    courseInput.placeholder = "Search by subject and number, e.g. CSI 111";
    courseInput.setAttribute("list", "catalog-course-options");
    const options = createElement("datalist");
    options.id = "catalog-course-options";
    catalog.forEach((course) => {
      const option = document.createElement("option");
      option.value = course.code;
      option.label = course.name;
      options.appendChild(option);
    });
    courseField.append(courseLabel, courseInput, options);

    const gradeField = createElement("div", "planner-field");
    const gradeLabel = textNode("label", null, "Grade");
    const gradeSelect = createElement("select");
    gradeLabel.htmlFor = "completed-course-grade";
    gradeSelect.id = "completed-course-grade";
    gradeSelect.appendChild(new Option("Not entered", ""));
    Object.keys(LETTER_GRADE_POINTS).forEach((grade) => gradeSelect.appendChild(new Option(grade, grade)));
    gradeField.append(gradeLabel, gradeSelect);

    const unitsField = createElement("div", "planner-field");
    const unitsLabel = textNode("label", null, "Course units");
    const unitsInput = createElement("input");
    unitsLabel.htmlFor = "completed-course-units";
    unitsInput.id = "completed-course-units";
    unitsInput.type = "number";
    unitsInput.min = "0.5";
    unitsInput.max = "10";
    unitsInput.step = "0.5";
    unitsInput.required = true;
    unitsInput.setAttribute("aria-label", "Course units");
    unitsField.append(unitsLabel, unitsInput);

    const actions = createElement("div", "planner-actions");
    const saveButton = textNode("button", "planner-action", "Add course");
    saveButton.type = "submit";
    const cancelButton = textNode("button", "planner-action planner-action--secondary", "Cancel edit");
    cancelButton.type = "button";
    cancelButton.hidden = true;
    actions.append(saveButton, cancelButton);
    form.append(courseField, gradeField, unitsField, actions);
    const error = textNode("p", "planner-error");
    error.hidden = true;
    error.setAttribute("role", "alert");
    error.setAttribute("aria-live", "polite");
    card.append(form, error);

    const historyPanel = createElement("div", "course-list");
    const historySummary = textNode("p", "course-list-summary");
    const historyTableWrap = createElement("div", "course-table-wrap");
    historyPanel.append(historySummary, historyTableWrap);
    card.appendChild(historyPanel);

    let editingCode = null;
    function showError(text) {
      error.textContent = text;
      error.hidden = !text;
    }
    function resetForm() {
      editingCode = null;
      form.reset();
      courseInput.disabled = false;
      saveButton.textContent = "Add course";
      cancelButton.hidden = true;
      showError("");
    }
    function renderHistory() {
      const history = getCourseHistory();
      const totalUnits = history.reduce((total, course) => total + course.units, 0);
      const gpa = calculateGpa(history);
      historySummary.textContent = `${history.length} saved courses · ${totalUnits.toFixed(1)} course units · GPA ${gpa || "unavailable"}`;
      historyTableWrap.replaceChildren();
      if (!history.length) {
        historyTableWrap.appendChild(textNode("p", "course-list-summary", "No completed courses have been entered yet."));
        return;
      }

      const table = document.createElement("table");
      table.className = "course-table";
      const head = document.createElement("thead");
      const headRow = document.createElement("tr");
      ["Course", "Grade", "Units", "Actions"].forEach((label) => {
        const cell = textNode("th", null, label);
        cell.scope = "col";
        headRow.appendChild(cell);
      });
      head.appendChild(headRow);
      const body = document.createElement("tbody");
      history.forEach((course) => {
        const row = document.createElement("tr");
        [course.code, course.grade || "Not entered", course.units.toFixed(1)].forEach((value) => row.appendChild(textNode("td", null, value)));
        const actionsCell = document.createElement("td");
        const actionGroup = createElement("div", "table-actions");
        const editButton = textNode("button", "table-action", "Edit");
        editButton.type = "button";
        editButton.addEventListener("click", () => {
          editingCode = course.code;
          courseInput.value = course.code;
          courseInput.disabled = true;
          gradeSelect.value = course.grade;
          unitsInput.value = String(course.units);
          saveButton.textContent = "Save changes";
          cancelButton.hidden = false;
          showError("");
          courseInput.focus();
        });
        const removeButton = textNode("button", "table-action", "Remove");
        removeButton.type = "button";
        removeButton.addEventListener("click", async () => {
          removeButton.disabled = true;
          try {
            await removeCourseRecord(course.code);
            if (editingCode === course.code) resetForm();
            renderHistory();
          } catch (e) { showError(e.message); }
          finally { removeButton.disabled = false; }
        });
        actionGroup.append(editButton, removeButton);
        actionsCell.appendChild(actionGroup);
        row.appendChild(actionsCell);
        body.appendChild(row);
      });
      table.append(head, body);
      historyTableWrap.appendChild(table);
    }

    courseInput.addEventListener("input", () => {
      const selected = catalog.find((course) => course.code.toLowerCase() === courseInput.value.trim().toLowerCase());
      if (selected && selected.units) unitsInput.value = String(selected.units);
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      showError("");
      const selected = catalog.find((course) => course.code.toLowerCase() === courseInput.value.trim().toLowerCase());
      if (!selected) {
        showError("Choose a course code from the catalog suggestions.");
        return;
      }
      const history = getCourseHistory();
      if (isBlockedAsFirstComputerScienceCourse(selected, history, editingCode)) {
        showError("CSI 111 and CSI 970 cannot be your first Computer Science major course.");
        return;
      }
      const units = Number.parseFloat(unitsInput.value);
      if (!Number.isFinite(units) || units < 0.5 || units > 10) {
        showError("Enter course units between 0.5 and 10.");
        return;
      }
      const record = {
        code: selected.code,
        subject: selected.subject,
        number: selected.number,
        name: selected.name,
        grade: gradeSelect.value,
        units,
      };
      if (editingCode) {
        const index = history.findIndex((course) => course.code === editingCode);
        if (index < 0) {
          showError("This course is no longer in your saved history. Refresh the list and try again.");
          return;
        }
        history[index] = record;
      } else {
        if (history.some((course) => course.code === selected.code)) {
          showError("That course is already in your history. Use Edit to change its grade or units.");
          return;
        }
        history.push(record);
      }
      saveButton.disabled = true;
      try {
        await saveCourseRecord(record);
        resetForm();
        renderHistory();
      } catch (e) { showError(e.message); }
      finally { saveButton.disabled = false; }
    });
    cancelButton.addEventListener("click", resetForm);
    renderHistory();
    return card;
  }

  async function buildCourseList() {
    const page = createElement("div");
    const section = createElement("section", "course-list");
    const summary = textNode("p", "course-list-summary", "Loading course catalog...");
    section.appendChild(summary);

    try {
      const courses = await loadCourseCatalog();
      const listedCourses = courses;
      page.appendChild(buildHistoryEditor(listedCourses));

      summary.textContent = `${listedCourses.length.toLocaleString()} courses across all departments`;
      const filterInput = createElement("input");
      filterInput.type = "search";
      filterInput.placeholder = "Filter catalog by subject, number, or name";
      filterInput.setAttribute("aria-label", "Filter catalog");
      filterInput.style.cssText = "width:calc(100% - 32px); margin:0 16px 12px; padding:9px 10px; border:1px solid #dedede; border-radius:6px;";
      section.appendChild(filterInput);
      const tableWrap = createElement("div", "course-table-wrap");
      const table = createElement("table", "course-table");
      const head = document.createElement("thead");
      const headerRow = document.createElement("tr");
      ["Subject", "Number", "Name"].forEach((label) => {
        const cell = textNode("th", null, label);
        cell.scope = "col";
        headerRow.appendChild(cell);
      });
      head.appendChild(headerRow);

      const body = document.createElement("tbody");
      const fragment = document.createDocumentFragment();
      listedCourses.forEach((course) => {
        const courseRow = document.createElement("tr");
        [course.subject, course.number, course.name].forEach((value) => {
          courseRow.appendChild(textNode("td", null, value));
        });
        courseRow.dataset.search = `${course.subject} ${course.number} ${course.name}`.toLowerCase();
        fragment.appendChild(courseRow);
      });
      body.appendChild(fragment);
      table.append(head, body);
      tableWrap.appendChild(table);
      section.appendChild(tableWrap);
      filterInput.addEventListener("input", () => {
        const query = filterInput.value.trim().toLowerCase();
        Array.from(body.rows).forEach((row) => {
          row.hidden = !row.dataset.search.includes(query);
        });
      });
    } catch (error) {
      summary.textContent = "Could not load the course catalog.";
      summary.setAttribute("role", "alert");
      console.error("Could not load the course catalog:", error);
    }
    page.appendChild(section);
    return page;
  }

  async function buildOpportunityPage() {
    const history = getCourseHistory();
    const content = createElement("section", "planner-card");
    content.appendChild(textNode("h2", "planner-card-title", "Programs closest to your completed coursework"));
    content.appendChild(textNode("p", "planner-note", "Suggestions use available academic requirements; programs with incomplete or unreviewed complex rules are excluded."));
    if (!history.length) {
      content.appendChild(textNode("p", "planner-note", "Add completed courses in Courses to see ranked program suggestions."));
      return content;
    }

    const selection = getProgramSelection();
    const declaredMajors = new Set([selection.major]);
    const declaredMinors = new Set(selection.minors);
    const majorAreas = new Set([...declaredMajors].map((name) => name.toLowerCase()));
    const candidates = programDefinitions
      .filter((program) =>
        program.requirements.length > 0 &&
        !(program.type === "major" && declaredMajors.has(program.name)) &&
        !(program.type === "minor" && declaredMinors.has(program.name)) &&
        !(program.type === "minor" && majorAreas.has(program.name.toLowerCase()))
      )
      .map((program) => evaluateProgram(program, history))
      .sort((left, right) =>
        right.completed - left.completed ||
        left.name.localeCompare(right.name) ||
        (left.type === right.type ? 0 : left.type === "major" ? -1 : 1)
      )
      .slice(0, 5);

    if (!candidates.length) {
      content.appendChild(textNode("p", "planner-note", "No eligible programs with usable requirement data are available."));
      return content;
    }

    const list = createElement("div", "suggestion-list");
    candidates.forEach((candidate) => {
      const item = createElement("article", "suggestion-item");
      const details = createElement("div");
      details.append(
        textNode("h3", null, `${candidate.name} ${candidate.type}`),
        textNode("p", null, `${candidate.completed} of ${candidate.total} requirements met · ${candidate.total - candidate.completed} remaining`),
        textNode("p", null, `Counted courses: ${candidate.requirements.flatMap((requirement) => requirement.satisfiedCourses).map((course) => `${course.code} — ${course.name}`).join("; ") || "None yet"}`)
      );
      item.append(details, textNode("div", "suggestion-percent", `${candidate.percent}%`));
      list.appendChild(item);
    });
    content.appendChild(list);
    return content;
  }

  function buildHalChatWidget() {
    const widget = createElement("section", "hal-widget");
    const panel = createElement("div", "hal-panel");
    panel.hidden = true;
    panel.setAttribute("aria-label", "HAL help menu");
    const conversation = [];

    const header = createElement("div", "hal-header");
    const status = textNode("p", "hal-status", "Choose an option or ask a question");
    header.append(
      textNode("h2", "hal-title", "HAL · PathFinder Assistant"),
      status
    );
    const messages = createElement("div", "hal-messages");
    messages.setAttribute("role", "log");
    messages.setAttribute("aria-live", "polite");
    messages.setAttribute("aria-relevant", "additions");
    messages.appendChild(textNode("p", "hal-message", "Hi! I can help you use your academic planner. Select a topic below."));

    const options = createElement("div", "hal-options");
    const menuItems = [
      { label: "Check my progress", action: "progress" },
      { label: "Find or add courses", action: "courses" },
      { label: "Explore opportunities", action: "opportunities" },
      { label: "Manage my programs", action: "programs" },
      { label: "How PathFinder works", action: "help" },
    ];

    const addMessage = (text, isUser = false) => {
      const message = textNode("p", `hal-message${isUser ? " hal-message--user" : ""}`, text);
      messages.appendChild(message);
      messages.scrollTop = messages.scrollHeight;
    };

    const addAction = (label, pageName) => {
      const button = textNode("button", "hal-action", label);
      button.type = "button";
      button.addEventListener("click", () => goToPage(pageName));
      messages.appendChild(button);
      messages.scrollTop = messages.scrollHeight;
    };

    const extractReply = (payload) => {
      if (typeof payload === "string") return payload;
      if (payload?.reply) return typeof payload.reply === "string" ? payload.reply : extractReply(payload.reply);
      if (payload?.answer) return typeof payload.answer === "string" ? payload.answer : extractReply(payload.answer);
      if (payload?.message) return typeof payload.message === "string" ? payload.message : extractReply(payload.message);
      if (payload?.content) return typeof payload.content === "string" ? payload.content : extractReply(payload.content);
      if (payload?.choices?.[0]?.message?.content) return payload.choices[0].message.content;
      if (payload?.data) return extractReply(payload.data);
      return null;
    };

    const refreshAccessToken = refreshUserToken;
    const getAccessToken = currentAccessToken;

    const sendToHal = async (question) => {
      const trimmedQuestion = question.trim();
      if (!trimmedQuestion) return;

      addMessage(trimmedQuestion, true);
      conversation.push({ role: "user", content: trimmedQuestion });
      const loadingMessage = textNode("p", "hal-message", "HAL is thinking...");
      messages.appendChild(loadingMessage);
      messages.scrollTop = messages.scrollHeight;

      const input = composer.querySelector(".hal-input");
      const sendButton = composer.querySelector(".hal-send");
      input.disabled = true;
      sendButton.disabled = true;
      status.textContent = "Asking HAL...";

      try {
        let accessToken = await getAccessToken();
        if (!accessToken) throw new Error("Sign-in expired");

        let response = await fetch(SUPABASE_FUNCTION_URL, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            apikey: SUPABASE_PUBLISHABLE_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ messages: conversation }),
        });

        if (response.status === 401) {
          accessToken = await refreshAccessToken();
          if (!accessToken) throw new Error("Sign-in expired");
          response = await fetch(SUPABASE_FUNCTION_URL, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              apikey: SUPABASE_PUBLISHABLE_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ messages: conversation }),
          });
        }

        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          const detail = payload?.error?.message || payload?.error || payload?.message;
          throw new Error(detail ? String(detail) : `HAL request failed (${response.status})`);
        }

        const reply = extractReply(payload);
        if (!reply) throw new Error("HAL returned an empty response");
        loadingMessage.remove();
        addMessage(reply);
        conversation.push({ role: "assistant", content: reply });
        status.textContent = "HAL is ready";
      } catch (error) {
        loadingMessage.remove();
        const expired = error.message === "Sign-in expired";
        addMessage(expired
          ? "Your sign-in has expired. Please log out and sign in again."
          : "HAL could not answer right now. Please try again.");
        status.textContent = "HAL is unavailable";
      } finally {
        input.disabled = false;
        sendButton.disabled = false;
        input.value = "";
        input.focus();
      }
    };

    const respond = (action) => {
      const item = menuItems.find((option) => option.action === action);
      addMessage(item.label, true);

      if (action === "progress") {
        const history = getCourseHistory();
        const selection = getProgramSelection();
        const units = history.reduce((total, course) => total + course.units, 0);
        const major = programDefinitions.find((program) => program.type === "major" && program.name === selection.major);
        const majorProgress = major ? evaluateProgram(major, history).percent : null;
        const minors = selection.minors.map((name) => {
          const program = programDefinitions.find((item) => item.type === "minor" && item.name === name);
          return program ? `${name}: ${evaluateProgram(program, history).percent}%` : `${name}: requirements unavailable`;
        });
        const progressSummary = [
          `Major: ${selection.major}${majorProgress === null ? "" : ` (${majorProgress}% complete)`}`,
          `Minors: ${minors.join(", ") || "None selected"}`,
          `Courses recorded: ${history.length} · Units earned: ${units.toFixed(1)} / 32`,
          `Cumulative GPA: ${calculateGpa(history) || "Unavailable"}`,
        ].join("\n");
        addMessage(progressSummary);
        addAction("Open progress dashboard", "index");
        return;
      }

      if (action === "courses") {
        addMessage("The Courses page includes the catalog and your saved course history. You can add courses, record grades and units, and edit or remove entries.");
        addAction("Go to Courses", "courses");
        return;
      }

      if (action === "opportunities") {
        addMessage("Opportunity Finder compares your completed courses with the available program requirements and ranks possible matches.");
        addAction("Explore opportunities", "opportunities");
        return;
      }

      if (action === "programs") {
        addMessage("My Programs lets you choose one major and up to two minors. Your choices are saved in this browser and used for progress calculations.");
        addAction("Manage my programs", "programs");
        return;
      }

      addMessage("Use Courses to record completed classes, My Programs to set your major and minors, and the dashboard to see progress. Opportunity Finder suggests other programs based on your saved courses.");
      addAction("Start with Courses", "courses");
    };

    menuItems.forEach(({ label, action }) => {
      const button = textNode("button", "hal-option", label);
      button.type = "button";
      button.addEventListener("click", () => respond(action));
      options.appendChild(button);
    });

    const composer = createElement("form", "hal-composer");
    const input = document.createElement("input");
    input.className = "hal-input";
    input.type = "text";
    input.placeholder = "Ask HAL about academics...";
    input.setAttribute("aria-label", "Message HAL");
    input.autocomplete = "off";
    const sendButton = textNode("button", "hal-send", "Send");
    sendButton.type = "submit";
    composer.append(input, sendButton);
    composer.addEventListener("submit", (event) => {
      event.preventDefault();
      sendToHal(input.value);
    });

    const toggle = textNode("button", "hal-toggle", "Ask HAL");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", "hal-panel");
    panel.id = "hal-panel";
    toggle.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      toggle.setAttribute("aria-expanded", String(!panel.hidden));
      toggle.textContent = panel.hidden ? "Ask HAL" : "Close HAL";
      if (!panel.hidden) options.querySelector("button").focus();
    });

    panel.append(header, messages, options, composer);
    widget.append(panel, toggle);
    return widget;
  }

  // Set up the page layout.
  async function init() {
    if (!await loadAuthenticatedProfile().catch(() => false)) {
      clearSession();
      window.location.replace("login.html");
      return;
    }

    try {
      await loadAcademicData();
      await loadProgramCatalog().catch(() => { programCatalogWarning = "Full program catalog unavailable; showing reviewed Computer Science and Mathematics options."; });
    } catch (error) {
      document.body.textContent = "";
      const message = document.createElement("p");
      message.setAttribute("role", "alert");
      message.textContent = "PathFinder could not load your saved academic records. Please refresh or sign in again. Your records have not been changed.";
      const retry = document.createElement("button");
      retry.textContent = "Retry";
      retry.onclick = () => location.reload();
      const login = document.createElement("a");
      login.href = "login.html";
      login.textContent = "Sign in again";
      document.body.append(message, retry, login);
      return;
    }
    const page = pageContent[currentPage];
    document.title = isCoursesPage ? "Courses | PathFinder" :
      isOpportunitiesPage ? "Opportunity Finder | PathFinder" :
      isProgramsPage ? "My Programs | PathFinder" :
      page ? `${page.title} | PathFinder` : "PathFinder | Muhlenberg Academic Planner";
    document.body.innerHTML = "";

    const shell = createElement("div", "pathfinder-shell");
    const sidebar = createElement("aside", "sidebar");
    const sidebarNav = createElement("div", "sidebar-nav");

    const progressButton = buildSidebarButton({
      label: "PROGRESS",
      page: "index",
      active: currentPage === "index",
      onClick: () => goToPage("index")
    });
    const submenu = createElement("div", "sidebar-submenu is-open");

    ["MAJOR", "MINOR"].forEach((label) => {
      const pageName = label.toLowerCase();
      submenu.appendChild(buildSidebarButton({
        label,
        page: pageName,
        active: currentPage === pageName,
        child: true,
        onClick: () => goToPage(pageName)
      }));
    });

    const coursesButton = buildSidebarButton({
      label: "COURSES",
      page: "courses",
      active: isCoursesPage,
      onClick: () => goToPage("courses")
    });
    const opportunitiesButton = buildSidebarButton({
      label: "OPPORTUNITIES",
      page: "opportunities",
      active: isOpportunitiesPage,
      onClick: () => goToPage("opportunities")
    });
    const programsButton = buildSidebarButton({
      label: "MY PROGRAMS",
      page: "programs",
      active: isProgramsPage,
      onClick: () => goToPage("programs")
    });

    const signOutButton = textNode("button", "sidebar-button sidebar-signout", "LOG OUT");
    signOutButton.addEventListener("click", async () => {
      if (!window.confirm("Are you sure you want to log out of PathFinder?")) return;
      signOutButton.disabled = true;
      try {
        const token = await currentAccessToken();
        if (token) await fetch(`${SUPABASE_URL}/auth/v1/logout?scope=local`, {
          method: "POST",
          headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` }
        });
      } catch (error) {
        console.warn("Remote logout could not be confirmed");
      } finally {
        clearSession();
        window.location.replace("login.html");
      }
    });

    sidebarNav.append(progressButton, submenu, coursesButton, opportunitiesButton, programsButton);

    sidebar.append(
      (() => {
        const brand = createElement("div", "sidebar-brand");
        const logo = createElement("img", "sidebar-logo");
        logo.src = "data:image/png;base64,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";
        logo.alt = "PathFinder";
        brand.appendChild(logo);
        return brand;
      })(),
      textNode("div", "sidebar-subtitle", "Academic planning, in focus."),
      createElement("div", "sidebar-divider"),
      sidebarNav,
      createElement("div", "sidebar-divider"),
      textNode("div", "sidebar-section-label", "CURRENT STUDENT"),
      textNode("div", "student-name", student.name),
      textNode("div", "student-id", student.student_id),
      signOutButton
    );

    const main = createElement("main", `main-panel${currentPage === "index" ? " dashboard-page" : ""}`);
    if (programCatalogWarning) main.appendChild(textNode("p", "planner-error", programCatalogWarning));
    let header = null;

    if (isCoursesPage) {
      header = buildPageHeader("Courses", "2026–27 COURSE CATALOG");
      main.appendChild(header);
      shell.append(sidebar, main);
      document.body.append(shell, buildHalChatWidget());
      main.appendChild(await buildCourseList());
      return;
    }
    if (isOpportunitiesPage) {
      header = buildPageHeader("Opportunity Finder", "PROGRAM SUGGESTIONS BASED ON COMPLETED COURSES");
      main.append(header, await buildOpportunityPage());
      shell.append(sidebar, main);
      document.body.append(shell, buildHalChatWidget());
      return;
    }
    if (isProgramsPage) {
      header = buildPageHeader("My Programs", "CHOOSE YOUR MAJOR AND UP TO TWO MINORS");
      main.append(header, buildProgramSelectionPage());
      shell.append(sidebar, main);
      document.body.append(shell, buildHalChatWidget());
      return;
    }
    if (page) {
      header = buildPageHeader(page.title, page.subtitle);
      main.append(header, ...await buildProgramPage(page));
      shell.append(sidebar, main);
      document.body.append(shell, buildHalChatWidget());
      return;
    }

    header = buildPageHeader("PathFinder", "A CLEAR VIEW OF WHAT YOU HAVE COMPLETED AND WHAT COMES NEXT.");

    const contentCard = createElement("section", "content-card");
    contentCard.appendChild(textNode("h2", "panel-title", "Progress"));

    const history = getCourseHistory();
    const selection = getProgramSelection();
    const majorProgram = programDefinitions.find((definition) => definition.name === selection.major && definition.type === "major");
    const majorProgress = majorProgram?.requirements.length ? evaluateProgram(majorProgram, history).percent : null;
    const completedUnits = history.reduce((total, course) => total + course.units, 0);


    const charts = createElement("div", "progress-charts");
    if (majorProgress !== null) charts.appendChild(createProgressRing(`MAJOR · ${selection.major}`, majorProgress, COLORS.RED));
    selection.minors.forEach((minor) => {
      const minorProgram = programDefinitions.find((definition) => definition.name === minor && definition.type === "minor");
      if (minorProgram?.requirements.length) {
        const progress = evaluateProgram(minorProgram, history).percent;
        charts.appendChild(createProgressRing(`MINOR · ${minor}`, progress, COLORS.DARK_RED));
      } else {
        charts.appendChild(textNode("div", "planner-note", `${minor} minor progress is unavailable because its requirements are not loaded.`));
      }
    });
    if (!selection.minors.length) {
      charts.appendChild(textNode("div", "planner-note", "No minors selected. Add one or two in My Programs whenever you like."));
    }
    charts.appendChild(createProgressRing("GRADUATION UNITS", Math.min(100, Math.round(completedUnits / 32 * 100)), COLORS.GREEN));
    charts.appendChild(buildMetric(`${completedUnits.toFixed(1)} / 32`, "Course units earned"));
    const remainingUnits = Math.max(32 - completedUnits, 0);

    charts.appendChild(
      buildMetric(
        remainingUnits.toFixed(1),
        "Course units remaining"
      )
    );

    contentCard.append(charts, buildNextCourses());
    main.append(header, buildIdentityBar(history), contentCard);
    shell.append(sidebar, main);
    document.body.append(shell, buildHalChatWidget());
  }

  function startApp() {
    init().catch(error => {
      console.error("PathFinder startup failed", error);
      document.body.textContent = "PathFinder could not load. Refresh the page or sign in again.";
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startApp);
  } else {
    startApp();
  }
})()
