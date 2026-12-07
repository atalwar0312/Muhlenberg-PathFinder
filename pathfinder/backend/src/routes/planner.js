import { Router } from "express";

// All private queries use the identity verified by Supabase, never a client-supplied user ID.
export function createPlannerRoutes(supabase) {
  const router = Router();
  const grades = new Set(["", "A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "D-", "F"]);
  router.use((req, res, next) => {
    const origin = req.get("Origin");
    if (origin === "https://atalwar0312.github.io") {
      res.set("Access-Control-Allow-Origin", origin);
      res.vary("Origin");
      res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.set("Access-Control-Allow-Methods", "GET, PUT, DELETE, OPTIONS");
    }
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
  router.use(async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const match = /^Bearer (\S+)$/i.exec(req.get("Authorization") || "");
    if (!match) return res.status(401).json({ error: "Sign-in required" });
    if (!supabase?.auth) return res.status(503).json({ error: "Authentication unavailable" });
    const { data, error } = await supabase.auth.getUser(match[1]);
    if (error || !data?.user?.id) return res.status(401).json({ error: "Invalid or expired session" });
    const id = data.user.id;
    const profile = await supabase.from("profiles").select("role").eq("id", id).maybeSingle();
    if (profile.error) throw profile.error;
    if (profile.data?.role !== "student") return res.status(403).json({ error: "Student access required" });
    req.studentId = id;
    next();
  });
  function checked(result) {
    if (result.error) throw result.error;
    return result.data;
  }
  // Use the same database catalog for browsing and saving; paginate below PostgREST's row cap.
  router.get("/catalog", async (_req, res) => {
    const courses = [];
    for (let offset = 0; ; offset += 250) {
      const page = checked(await supabase.from("courses")
        .select("id,prefix,number,name,units").order("id", { ascending: true })
        .range(offset, offset + 249)) || [];
      courses.push(...page);
      if (page.length < 250) break;
    }
    res.json({ courses });
  });
  router.get("/program-catalog", async (_req, res) => {
    const programs = checked(await supabase.from("programs")
      .select("id,name,type").order("id").limit(500)) || [];
    const ids = programs.map(p => p.id);
    const requirements = ids.length ? checked(await supabase.from("requirements")
      .select("id,program_id,name,courses_required,sort_order,path,notes")
      .in("program_id", ids).order("sort_order").order("id").limit(1000)) || [] : [];
    const items = requirements.length ? checked(await supabase.from("requirements_items")
      .select("id,requirement_id,prefix,number,min_number,max_number")
      .in("requirement_id", requirements.map(r => r.id)).order("id").limit(1000)) || [] : [];
    res.json({ programs: programs.map(p => ({ ...p, requirements: requirements.filter(r => r.program_id === p.id).map(r => ({ ...r, items: items.filter(i => i.requirement_id === r.id) })) })) });
  });
  router.get("/", async (req, res) => {
    const id = req.studentId;
    const [courses, programs] = await Promise.all([
      supabase.from("student_courses").select("id,course_id,letter_grade,planner_units,courses(prefix,number,name,units)").eq("user_id", id).eq("status", "completed").order("id").limit(500),
      supabase.from("student_programs").select("major,minors").eq("student_id", id).maybeSingle()
    ]);
    const rows = checked(courses) || [];
    const history = rows.map(row => {
      const c = row.courses;
      if (!c) throw new Error("Saved course is missing its catalog reference");
      const units = Number(row.planner_units ?? c.units);
      if (!Number.isFinite(units) || units <= 0) throw new Error("Saved course has invalid units");
      return { code: String(c.prefix).trim() + " " + String(c.number).trim(), subject: String(c.prefix).trim(), number: String(c.number).trim(), name: c.name, grade: row.letter_grade || "", units };
    });
    res.json({ history, selection: checked(programs) || null });
  });
  async function findCourse(code) {
    const match = /^([^\s]+)\s+(.+)$/.exec(String(code || "").trim());
    if (!match || code.length > 80) return null;
    const rows = checked(await supabase.from("courses").select("id").eq("prefix", match[1]).eq("number", match[2]).limit(2));
    return rows?.length === 1 ? rows[0] : null;
  }
  router.put("/course", async (req, res) => {
    const { code, grade, units } = req.body || {};
    if (typeof code !== "string" || !grades.has(grade) || typeof units !== "number" || !Number.isFinite(units) || units < 0.5 || units > 10) return res.status(400).json({ error: "Invalid course, grade or units" });
    const course = await findCourse(code);
    if (!course) return res.status(400).json({ error: "Course not uniquely found in the database catalog" });
    checked(await supabase.from("student_courses").upsert({ user_id: req.studentId, course_id: course.id, status: "completed", letter_grade: grade || null, planner_units: units }, { onConflict: "user_id,course_id" }));
    res.json({ ok: true });
  });
  router.delete("/course", async (req, res) => {
    const code = req.query.code;
    if (typeof code !== "string") return res.status(400).json({ error: "Course code required" });
    const course = await findCourse(code);
    if (!course) return res.status(400).json({ error: "Course not uniquely found in the database catalog" });
    checked(await supabase.from("student_courses").delete().eq("user_id", req.studentId).eq("course_id", course.id));
    res.json({ ok: true });
  });
  router.put("/programs", async (req, res) => {
    const { major, minors } = req.body || {};
    if (typeof major !== "string" || !major.trim() || major.length > 150 || !Array.isArray(minors) || minors.length > 2 || minors.some(m => typeof m !== "string" || !m.trim() || m.length > 150 || m === major) || new Set(minors).size !== minors.length) return res.status(400).json({ error: "Invalid program selection" });
    const programs = checked(await supabase.from("programs").select("name,type").in("name", [major, ...minors]));
    if (!programs.some(p => p.name === major && p.type === "major") || minors.some(m => !programs.some(p => p.name === m && p.type === "minor"))) return res.status(400).json({ error: "Unknown major or minor" });
    checked(await supabase.from("student_programs").upsert({ student_id: req.studentId, major, minors, updated_at: new Date().toISOString() }, { onConflict: "student_id" }));
    res.json({ ok: true });
  });
  return router;
}
