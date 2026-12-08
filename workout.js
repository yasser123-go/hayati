"use strict";
/* ============================================================================
   MyFit · Workouts
   1. Questionnaire (goal, body, level, days, time, place, length, cardio,
      weak muscles, focus, injuries)
   2. AI program built only from exercises in the picture library
   3. Exercise cards with start/end pictures and how-to steps
   4. Set logger: last time · kg · reps · done
   5. Coach: when to add or drop weight, and a rest timer
   Loaded before the main script; it reads the main script's globals at call time.
   ============================================================================ */

/* ---------- exercise library (public-domain free-exercise-db) ---------- */
const EX_IMG = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/";
let EXDB = null, EXBYID = null, exLoading = null;
function loadExDb() {
  if (EXDB) return Promise.resolve(EXDB);
  if (!exLoading) exLoading = fetch("exercises.json")
    .then(r => { if (!r.ok) throw new Error("library"); return r.json(); })
    .then(a => { EXDB = a; EXBYID = new Map(a.map(e => [e.id, e])); return a; })
    .catch(e => { exLoading = null; throw e; });
  return exLoading;
}
const exById = id => (EXBYID && id ? EXBYID.get(id) : null);
const normName = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const exImg = (id, i) => EX_IMG + encodeURIComponent(id).replace(/%2F/g, "/") + "/" + i + ".jpg";
function matchEx(name, pool) {
  const n = normName(name); pool = pool || EXDB || []; if (!n || !pool.length) return null;
  const exact = pool.find(x => normName(x.n) === n); if (exact) return exact;
  const tk = new Set(n.split(" ")); let best = null, bs = 0;
  for (const x of pool) {
    const xt = normName(x.n).split(" "), inter = xt.filter(t => tk.has(t)).length;
    const sc = inter / new Set([...xt, ...tk]).size; if (sc > bs) { bs = sc; best = x; }
  }
  return bs >= 0.5 ? best : null;
}

/* ---------- questionnaire options ---------- */
const W_GOALS = [["fat_loss", "Lose fat", "🔥", "Burn fat while keeping muscle"], ["muscle", "Build muscle", "💪", "Gain size and shape"], ["recomp", "Lose fat + build muscle", "⚖️", "Body recomposition"], ["strength", "Get stronger", "🏋️", "Lift heavier on the big lifts"], ["fitness", "Health & fitness", "❤️", "Feel good, move well"], ["endurance", "Endurance", "🏃", "More stamina and conditioning"]];
const W_LEVELS = [["beginner", "Beginner", "🌱", "Less than 6 months of training"], ["intermediate", "Intermediate", "🌿", "6 months to 2 years"], ["advanced", "Advanced", "🌳", "More than 2 years, consistent"]];
const W_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const W_DAY_PRESETS = { 1: ["Mon"], 2: ["Mon", "Thu"], 3: ["Mon", "Wed", "Fri"], 4: ["Mon", "Tue", "Thu", "Fri"], 5: ["Mon", "Tue", "Wed", "Thu", "Fri"], 6: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], 7: W_DAYS };
const W_TIMES = [["fasted", "Early morning, before breakfast", "🌅", "Fasted training"], ["morning", "Morning, after breakfast", "☀️", ""], ["midday", "Midday / lunch break", "🕛", ""], ["afternoon", "Afternoon", "🌤️", ""], ["evening", "Evening", "🌇", ""], ["night", "Late night", "🌙", ""]];
const W_PLACES = [["gym", "Full gym", "🏢", "Machines, barbells, dumbbells, cables"], ["home_db", "Home with dumbbells", "🏠", ""], ["home_bw", "Home, bodyweight only", "🧘", "No equipment"], ["home_bands", "Home with resistance bands", "🎗️", ""], ["outdoor", "Outdoor / park", "🌳", "Bars, benches, running"]];
const W_EQUIP = [["dumbbell", "Dumbbells"], ["barbell", "Barbell + plates"], ["bench", "Bench"], ["pullup", "Pull-up bar"], ["kettlebells", "Kettlebell"], ["bands", "Resistance bands"]];
const W_LENGTHS = [[30, "30 min", "⚡", "Quick and intense"], [45, "45 min", "⏱️", ""], [60, "60 min", "🕐", "Most popular"], [75, "75 min", "🕐", ""], [90, "90 min", "🕜", "Long sessions"]];
const W_CARDIO = [["none", "No cardio", "🚫", ""], ["after", "10–20 min after weights", "🚴", "Burn extra calories"], ["before", "Short cardio warm-up", "🔥", "5–10 min before lifting"], ["separate", "Separate cardio days", "🏃", "On your rest days"], ["hiit", "HIIT finishers", "⚡", "Short and intense"], ["walk", "Daily walking / steps", "🚶", "Low intensity, every day"]];
const W_MUSCLES = [["chest", "Chest"], ["back", "Back"], ["shoulders", "Shoulders"], ["biceps", "Biceps"], ["triceps", "Triceps"], ["forearms", "Forearms"], ["abs", "Abs / core"], ["glutes", "Glutes"], ["quads", "Quads"], ["hamstrings", "Hamstrings"], ["calves", "Calves"], ["traps", "Traps / neck"]];
const W_LIMITS = [["lower_back", "Lower back"], ["knees", "Knees"], ["shoulder", "Shoulder"], ["wrists", "Wrists / elbows"], ["neck", "Neck"], ["hips", "Hips"]];
const W_MUSCLE_DB = { chest: ["chest"], back: ["lats", "middle back", "lower back"], shoulders: ["shoulders"], biceps: ["biceps"], triceps: ["triceps"], forearms: ["forearms"], abs: ["abdominals"], glutes: ["glutes"], quads: ["quadriceps"], hamstrings: ["hamstrings"], calves: ["calves"], traps: ["traps", "neck"] };
// odd or higher-risk movements kept out of suggestions
const RISKY = /neck press|guillotine|behind (the )?neck|around the worlds|bradford|chain|jefferson|good morning off pins|kipping|sled|tire|atlas|log lift|yoke|keg|car /i;
// muscles the client can pick for each training day, and which library muscles they map to
const W_DAYMUSCLES = [["chest", "Chest"], ["front_delts", "Front shoulders"], ["side_delts", "Side shoulders"], ["rear_delts", "Rear shoulders"], ["lats", "Back · lats (width)"], ["upper_back", "Upper back (thickness)"], ["traps", "Traps"], ["lower_back", "Lower back"], ["biceps", "Biceps"], ["triceps", "Triceps"], ["forearms", "Forearms"], ["abs", "Abs / core"], ["glutes", "Glutes"], ["quads", "Quads"], ["hamstrings", "Hamstrings"], ["calves", "Calves"], ["adductors", "Inner thighs"], ["cardio", "Cardio / conditioning"]];
const W_DAYMUSCLE_DB = { chest: ["chest"], front_delts: ["shoulders"], side_delts: ["shoulders"], rear_delts: ["shoulders", "middle back"], lats: ["lats"], upper_back: ["middle back", "traps"], traps: ["traps"], lower_back: ["lower back"], biceps: ["biceps"], triceps: ["triceps"], forearms: ["forearms"], abs: ["abdominals"], glutes: ["glutes"], quads: ["quadriceps"], hamstrings: ["hamstrings"], calves: ["calves"], adductors: ["adductors", "abductors"], cardio: [] };
const W_PRESETS = [
  ["push", "Push", ["chest", "front_delts", "side_delts", "triceps"]],
  ["pull", "Pull", ["lats", "upper_back", "rear_delts", "biceps"]],
  ["legs", "Legs", ["quads", "hamstrings", "glutes", "calves"]],
  ["upper", "Upper body", ["chest", "lats", "upper_back", "front_delts", "side_delts", "biceps", "triceps"]],
  ["lower", "Lower body", ["quads", "hamstrings", "glutes", "calves", "abs"]],
  ["full", "Full body", ["chest", "lats", "quads", "hamstrings", "side_delts", "abs"]],
  ["arms", "Arms & shoulders", ["biceps", "triceps", "side_delts", "rear_delts", "forearms"]],
  ["chest_back", "Chest & back", ["chest", "lats", "upper_back"]],
  ["cardio", "Cardio & core", ["cardio", "abs"]]];
const W_STEPS = ["goal", "body", "level", "days", "muscles", "time", "place", "length", "cardio", "weak", "focus", "limits", "review"];
const label = (list, v) => { const x = list.find(o => o[0] === v); return x ? x[1] : ""; };
const labels = (list, vs) => (vs || []).map(v => label(list, v)).filter(Boolean);

function defaultAnswers() {
  const p = S.profile || {}, t = p.training || {};
  return Object.assign({
    goal: p.goal === "cut" ? "fat_loss" : p.goal === "bulk" ? "muscle" : p.goal === "maintain" ? "recomp" : "",
    sex: p.sex || "male", age: p.age || "", height: p.height || "", weight: p.weight || "",
    level: "", days: [], splitMode: "", split: {}, time: "", place: "", equip: [], length: 0, cardio: "", weak: [], focus: [], limits: [], note: ""
  }, clone(t));
}

/* ---------- questionnaire sheet ---------- */
function optList(key, list, a, multi) {
  return `<div class="opts">${list.map(([v, l, em, sub]) => {
    const on = multi ? (a[key] || []).includes(v) : a[key] === v;
    return `<button class="opt ${on ? "on" : ""}" data-act="${multi ? "wToggle" : "wSet"}" data-k="${key}" data-v="${esc(v)}">${em ? `<span class="em">${em}</span>` : ""}<span class="grow">${esc(l)}${sub ? `<small>${esc(sub)}</small>` : ""}</span>${on ? `<span class="tick">${ICON.check}</span>` : ""}</button>`;
  }).join("")}</div>`;
}
function chipList(key, list, a) {
  return `<div class="chipset">${list.map(([v, l]) => `<button class="tchip ${(a[key] || []).includes(v) ? "on" : ""}" data-act="wToggle" data-k="${key}" data-v="${esc(v)}">${esc(l)}</button>`).join("")}</div>`;
}
function wizValid(step, a) {
  switch (step) {
    case "goal": return !!a.goal;
    case "body": return +a.age > 0 && +a.height > 0 && +a.weight > 0;
    case "level": return !!a.level;
    case "days": return a.days.length > 0;
    case "muscles": return a.splitMode === "coach" || (a.splitMode === "mine" && a.days.every(d => ((a.split || {})[d] || []).length));
    case "time": return !!a.time;
    case "place": return !!a.place;
    case "length": return +a.length > 0;
    case "cardio": return !!a.cardio;
    default: return true;
  }
}
function wizSheet(sh) {
  const a = sh.a, step = W_STEPS[sh.step], n = sh.step + 1, total = W_STEPS.length;
  let q = "", sub = "", body = "";
  if (step === "goal") { q = "What's your main goal?"; body = optList("goal", W_GOALS, a); }
  else if (step === "body") {
    q = "About you"; sub = "Taken from your profile. Fix anything that changed.";
    body = `<div class="group">
      <div class="cell"><span class="grow">Sex</span><select id="w-sex" class="ci"><option value="male" ${a.sex === "male" ? "selected" : ""}>Male</option><option value="female" ${a.sex === "female" ? "selected" : ""}>Female</option></select></div>
      <div class="cell"><span class="grow">Age</span><input id="w-age" class="ci" type="number" inputmode="numeric" value="${esc(a.age)}" placeholder="0"></div>
      <div class="cell"><span class="grow">Height</span><input id="w-height" class="ci" type="number" inputmode="decimal" value="${esc(a.height)}" placeholder="0"><span class="unit">cm</span></div>
      <div class="cell"><span class="grow">Weight</span><input id="w-weight" class="ci" type="number" inputmode="decimal" value="${esc(a.weight)}" placeholder="0"><span class="unit">kg</span></div></div>`;
  }
  else if (step === "level") { q = "How experienced are you?"; body = optList("level", W_LEVELS, a); }
  else if (step === "days") {
    q = "Which days will you train?"; sub = "Pick how many days, then adjust the exact days.";
    body = `<div class="sh" style="padding-left:4px">Days per week</div><div class="seg" style="margin-bottom:18px">${[1, 2, 3, 4, 5, 6, 7].map(c => `<button data-act="wDayCount" data-n="${c}" class="${a.days.length === c ? "on" : ""}">${c}</button>`).join("")}</div>
      <div class="sh" style="padding-left:4px">Exact days</div><div class="chipset">${W_DAYS.map(d => `<button class="tchip ${a.days.includes(d) ? "on" : ""}" data-act="wToggle" data-k="days" data-v="${d}">${d}</button>`).join("")}</div>
      <div class="sf" style="padding-left:4px">${a.days.length ? `${a.days.length} day${a.days.length > 1 ? "s" : ""} a week: ${a.days.join(", ")}` : "Choose at least one day."}${a.days.length === 7 ? " One day will be light recovery." : ""}</div>`;
  }
  else if (step === "muscles") {
    q = "What do you want to train each day?";
    sub = a.splitMode === "mine" ? "Tap a quick option or pick muscles one by one. Your program will train exactly these." : "Choose the muscles yourself, or let your coach build the best split.";
    body = `<div class="seg" style="margin-bottom:16px">${[["mine", "I'll choose"], ["coach", "Let my coach decide"]].map(([v, l]) => `<button data-act="wSplitMode" data-v="${v}" class="${a.splitMode === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
    if (a.splitMode === "mine") body += a.days.map(d => {
      const sel = (a.split || {})[d] || [];
      return `<div class="daybox"><div class="dayhead"><b>${d}</b><span>${sel.length ? esc(labels(W_DAYMUSCLES, sel).join(" · ")) : "Nothing chosen yet"}</span></div>
        <div class="chipset presets">${W_PRESETS.map(([k, l, ms]) => `<button class="tchip sm ${sel.length && ms.length === sel.length && ms.every(m => sel.includes(m)) ? "on" : ""}" data-act="wDayPreset" data-d="${d}" data-p="${k}">${esc(l)}</button>`).join("")}</div>
        <div class="chipset">${W_DAYMUSCLES.map(([v, l]) => `<button class="tchip sm mus ${sel.includes(v) ? "on" : ""}" data-act="wDayMuscle" data-d="${d}" data-v="${v}">${esc(l)}</button>`).join("")}</div></div>`;
    }).join("");
    else if (a.splitMode === "coach") body += `<div class="note" style="margin:0 4px">Your coach will pick the best split for ${a.days.length} day${a.days.length > 1 ? "s" : ""} and your goal.</div>`;
  }
  else if (step === "time") { q = "When do you usually train?"; body = optList("time", W_TIMES, a); }
  else if (step === "place") {
    q = "Where do you train?"; body = optList("place", W_PLACES, a);
    if (a.place && a.place !== "gym") body += `<div class="sh" style="padding:18px 4px 8px">What equipment do you have?</div>${chipList("equip", W_EQUIP, a)}`;
  }
  else if (step === "length") { q = "How long can a session be?"; sub = "Including warm-up."; body = optList("length", W_LENGTHS.map(x => [String(x[0]), x[1], x[2], x[3]]), Object.assign({}, a, { length: String(a.length) })); }
  else if (step === "cardio") { q = "Do you want cardio?"; body = optList("cardio", W_CARDIO, a); }
  else if (step === "weak") { q = "Which muscles feel weak?"; sub = "They'll be trained first and more often. Skip if none."; body = chipList("weak", W_MUSCLES, a); }
  else if (step === "focus") { q = "Anything you want to focus on?"; sub = "Extra volume for these areas. Skip for a balanced program."; body = chipList("focus", W_MUSCLES, a); }
  else if (step === "limits") {
    q = "Any pain or injuries?"; sub = "Exercises that stress these areas will be avoided.";
    body = chipList("limits", W_LIMITS, a) + `<div class="group" style="margin-top:16px"><div class="cell"><textarea id="w-note" rows="2" style="min-height:52px" placeholder="Anything else? e.g. I can't do overhead pressing, I prefer machines">${esc(a.note || "")}</textarea></div></div>`;
  }
  else if (step === "review") {
    q = "Ready to build your program"; sub = "Check your answers. Tap one to change it.";
    const rows = [
      ["goal", "Goal", label(W_GOALS, a.goal)], ["body", "You", `${a.sex === "female" ? "Female" : "Male"}, ${a.age} y, ${a.height} cm, ${a.weight} kg`],
      ["level", "Level", label(W_LEVELS, a.level)], ["days", "Days", `${a.days.length}/week · ${a.days.join(", ")}`],
      ["muscles", "Each day", a.splitMode === "mine" ? a.days.map(d => `${d}: ${labels(W_DAYMUSCLES, (a.split || {})[d]).join(", ")}`).join(" · ") : "Coach decides"],
      ["time", "Time", label(W_TIMES, a.time)], ["place", "Place", label(W_PLACES, a.place) + (a.place !== "gym" && a.equip.length ? " · " + labels(W_EQUIP, a.equip).join(", ") : "")],
      ["length", "Session", a.length + " min"], ["cardio", "Cardio", label(W_CARDIO, a.cardio)],
      ["weak", "Weak muscles", labels(W_MUSCLES, a.weak).join(", ") || "None"], ["focus", "Focus", labels(W_MUSCLES, a.focus).join(", ") || "Balanced"],
      ["limits", "Injuries", [...labels(W_LIMITS, a.limits), a.note].filter(Boolean).join(", ") || "None"]];
    body = `<div class="group">${rows.map(([k, l, v]) => `<button class="cell" data-act="wGoto" data-s="${W_STEPS.indexOf(k)}"><span style="width:110px;color:var(--label2);flex:none">${l}</span><span class="grow t">${esc(v)}</span><span class="chev">›</span></button>`).join("")}</div>
      ${sh.busy ? `<div class="cell" style="gap:12px;justify-content:center;padding:18px"><span class="spin"></span><span class="note">${esc(sh.busyText || "Building your program…")}</span></div>` : ""}
      ${sh.error ? `<div class="err" style="margin:12px 4px 0">${esc(sh.error)}</div>` : ""}`;
  }
  const valid = step === "body" || wizValid(step, a), last = step === "review"; // body inputs are checked on Next
  const nav = `<div class="wnav">${sh.step > 0 ? `<button class="btn gray" style="flex:1" data-act="wBack" ${sh.busy ? "disabled" : ""}>Back</button>` : ""}
    <button class="btn" style="flex:2" data-act="${last ? "wBuild" : "wNext"}" ${!valid || sh.busy ? "disabled" : ""}>${last ? (sh.busy ? "Building…" : "Create my program") : (["weak", "focus", "limits"].includes(step) && !(a[step] || []).length && !(step === "limits" && a.note) ? "Skip" : "Next")}</button></div>`;
  return sheetFrame("Your Program", `<div class="wprog"><i style="width:${n / total * 100}%"></i></div>
    <div class="note" style="margin:0 4px">Step ${n} of ${total}</div><h2 class="wq">${esc(q)}</h2>${sub ? `<p class="note" style="margin:0 4px 16px">${esc(sub)}</p>` : `<div style="height:10px"></div>`}
    ${body}${nav}`);
}
function wReadBody(sh) {
  if (W_STEPS[sh.step] === "body") { sh.a.sex = val("w-sex") || sh.a.sex; sh.a.age = num("w-age") || ""; sh.a.height = num("w-height") || ""; sh.a.weight = num("w-weight") || ""; }
  if (W_STEPS[sh.step] === "limits") sh.a.note = val("w-note").trim();
}

/* ---------- building the program ---------- */
function allowedEquip(a) {
  const set = new Set(["body only"]);
  if (a.place === "gym") { ["barbell", "dumbbell", "machine", "cable", "kettlebells", "e-z curl bar", "bands", "medicine ball", "exercise ball", "other", "none"].forEach(x => set.add(x)); return set; }
  if (a.place === "home_db") set.add("dumbbell");
  if (a.place === "home_bands") set.add("bands");
  (a.equip || []).forEach(x => { if (x === "dumbbell") set.add("dumbbell"); if (x === "barbell") { set.add("barbell"); set.add("e-z curl bar"); } if (x === "kettlebells") set.add("kettlebells"); if (x === "bands") set.add("bands"); });
  return set;
}
function candidatePool(a) {
  const eq = allowedEquip(a), home = a.place !== "gym";
  const hasBar = a.place === "outdoor" || (a.equip || []).includes("pullup"), hasBench = (a.equip || []).includes("bench") || a.place === "outdoor";
  return EXDB.filter(e => eq.has(e.eq)
    && (a.level === "advanced" || e.lvl !== "expert")
    && (a.level === "advanced" || e.cat !== "olympic weightlifting")
    && !(home && !hasBar && /pull-?up|chin-?up|hanging/i.test(e.n))
    && !(home && !hasBench && /bench|incline|decline/i.test(e.n)));
}
function libraryText(pool) {
  const by = {};
  pool.forEach(e => { const m = (e.m && e.m[0]) || "other"; (by[m] = by[m] || []).push(e.n); });
  return Object.keys(by).sort().map(m => `${m}: ${by[m].join("; ")}`).join("\n");
}
function programPrompt(a, pool) {
  const goal = label(W_GOALS, a.goal);
  return `You are an elite strength & conditioning coach and sports physiotherapist. Design a complete, safe and effective weekly training program for this client.

CLIENT
- ${a.sex}, ${a.age} years, ${a.height} cm, ${a.weight} kg
- Main goal: ${goal}
- Experience: ${label(W_LEVELS, a.level)}
- Trains ${a.days.length} day(s) per week, on: ${a.days.join(", ")}. Make EXACTLY one session for each of these weekdays, using these exact weekday codes.
${a.splitMode === "mine" ? `- The client chose EXACTLY which muscles to train on each day. Follow this strictly: every exercise in a session must have one of that day's muscles as its MAIN muscle, never add other muscle groups to a day, and name each session after its muscles.
${a.days.map(d => `  • ${d}: ${labels(W_DAYMUSCLES, (a.split || {})[d]).join(", ")}`).join("\n")}
  (Front/side/rear shoulders all count as "shoulders" in the library: pick presses for front, lateral raises for side, reverse flyes / face pulls for rear. "Cardio / conditioning" means a cardio block or conditioning exercises.)
` : ""}- Trains: ${label(W_TIMES, a.time)}
- Where: ${label(W_PLACES, a.place)}${a.place !== "gym" ? `; equipment: ${labels(W_EQUIP, a.equip).join(", ") || "none"}` : ""}
- Session length: ${a.length} minutes including warm-up${a.cardio === "after" || a.cardio === "before" || a.cardio === "hiit" ? " and cardio" : ""}
- Cardio preference: ${label(W_CARDIO, a.cardio)}
- Weak muscles to bring up: ${labels(W_MUSCLES, a.weak).join(", ") || "none"}
- Wants extra focus on: ${labels(W_MUSCLES, a.focus).join(", ") || "balanced development"}
- Pain / injuries to protect: ${labels(W_LIMITS, a.limits).join(", ") || "none"}${a.note ? `; notes: ${JSON.stringify(a.note)}` : ""}

RULES
- ${a.splitMode === "mine" ? "Keep the client's own split above. Distribute sets so weak and focus muscles get more volume within it." : "Choose the best split for the number of days and the goal"} (1 day: full body; 2: full body A/B; 3: full body or push/pull/legs; 4: upper/lower; 5: upper/lower + push/pull/legs or similar; 6: push/pull/legs twice; 7: six training days + one light recovery/mobility/cardio day).
- Number of exercises per session: about 4 for 30 min, 5 for 45, 6 for 60, 7 for 75, 8 for 90 (fewer if cardio takes time).
- Big compound lifts first, isolation after. Weak muscles go first in their session and get trained twice a week with an extra set. Focus areas get extra volume.
- Reps and rest by goal: strength 3–6 reps, rest 150–240 s; muscle 6–12 reps, rest 90–120 s for compounds, 60–90 s for isolation; fat loss / recomposition 8–15 reps, rest 45–90 s; endurance / health 12–20 reps, rest 30–60 s.
- Beginners: 2–3 sets, simpler machine/dumbbell movements, RIR 2–3. Intermediate: 3–4 sets, RIR 1–2. Advanced: 3–5 sets, RIR 0–2.
- Never pick exercises that load the client's injured areas; choose safer alternatives.
- Early-morning fasted training: moderate intensity, slightly shorter session, mention water + electrolytes.
- Cardio must follow the preference: give the type, minutes and intensity (e.g. "Incline walk 15 min, 5 km/h, 10% incline").
- Use ONLY exercise names copied EXACTLY, letter for letter, from the EXERCISE LIBRARY below. Never invent names.

EXERCISE LIBRARY (grouped by main muscle)
${libraryText(pool)}

Reply with only JSON:
{"name": short program name, "split": e.g. "Upper / Lower", "summary": two sentences on why this program fits the client,
 "days": [{"weekday": "Mon", "title": e.g. "Upper A · Chest & Back", "focus": ["chest", "back"], "minutes": 60, "warmup": one sentence warm-up,
   "exercises": [{"name": exact library name, "sets": 3, "repMin": 8, "repMax": 12, "rest": 90, "rir": 2, "tip": one short technique cue}],
   "cardio": null or {"type": string, "minutes": number, "intensity": string, "when": "before weights" | "after weights" | "separate session"}}],
 "tips": [3 to 5 short tips about progression, recovery, and eating around their training time]}`;
}
function cleanPlan(R, a, pool) {
  if (!R || !Array.isArray(R.days) || !R.days.length) throw new AIError("json");
  const byDay = {}, spare = [];
  R.days.forEach(d => { const w = String(d.weekday || "").slice(0, 3); if (a.days.includes(w) && !byDay[w]) byDay[w] = d; else spare.push(d); });
  const days = a.days.map((w, i) => byDay[w] || spare.shift() || R.days[i % R.days.length]).map((d, i) => {
    const exs = (Array.isArray(d.exercises) ? d.exercises : []).map(e => {
      const m = matchEx(e.name, pool) || matchEx(e.name);
      const repMin = Math.max(1, Math.round(+e.repMin || 8)), repMax = Math.max(repMin, Math.round(+e.repMax || repMin + 4));
      return { id: m ? m.id : "", name: m ? m.n : String(e.name || "Exercise"), sets: clamp(Math.round(+e.sets || 3), 1, 8), repMin, repMax, rest: clamp(Math.round(+e.rest || 90), 20, 300), rir: clamp(Math.round(+e.rir || 2), 0, 4), tip: String(e.tip || "") };
    });
    const c = d.cardio && d.cardio.type ? { type: String(d.cardio.type), minutes: +d.cardio.minutes || 0, intensity: String(d.cardio.intensity || ""), when: String(d.cardio.when || "") } : null;
    const mine = a.splitMode === "mine" ? ((a.split || {})[a.days[i]] || []) : null;
    let list = exs, focus = (Array.isArray(d.focus) ? d.focus : []).map(String).slice(0, 4);
    if (mine && mine.length) {
      // safety net: drop exercises whose main muscle isn't one the client chose for this day
      const allowed = new Set(mine.flatMap(m => W_DAYMUSCLE_DB[m] || [])), cardioOk = mine.includes("cardio");
      const kept = exs.filter(e => { const x = exById(e.id); return !x || allowed.has(x.m[0]) || (cardioOk && (x.cat === "cardio" || x.cat === "plyometrics")); });
      if (kept.length >= Math.min(2, exs.length)) list = kept;
      focus = labels(W_DAYMUSCLES, mine);
    }
    return { weekday: a.days[i], title: String(d.title || "Session " + (i + 1)), focus, minutes: +d.minutes || a.length, warmup: String(d.warmup || ""), exercises: list, cardio: c };
  });
  return { name: String(R.name || "My program"), split: String(R.split || ""), summary: String(R.summary || ""), tips: (Array.isArray(R.tips) ? R.tips : []).map(String).slice(0, 5), days, built: Date.now() };
}

/* ---------- logging helpers ---------- */
const exKey = ex => ex.id || normName(ex.name);
const sameEx = (w, ex) => (ex.id && w.exId === ex.id) || normName(w.name) === normName(ex.name);
function prevSets(ex) {
  const keys = Object.keys(S.days).filter(k => k < S.date).sort().reverse();
  for (const k of keys) {
    const w = (S.days[k].workouts || []).find(x => sameEx(x, ex));
    const sets = w && (w.sets || []).filter(s => s.r > 0 && s.done !== false);
    if (sets && sets.length) return { date: k, sets };
  }
  return null;
}
function logFor(d, ex) { return (d.workouts || []).find(x => sameEx(x, ex)); }
function ensureLog(d, ex) {
  d.workouts = d.workouts || [];
  let w = logFor(d, ex); if (!w) { w = { name: ex.name, exId: ex.id || "", sets: [] }; d.workouts.push(w); }
  return w;
}
function sessionIndex(plan) {
  if (S.ui.session != null && plan.days[S.ui.session]) return S.ui.session;
  const wd = WD[parseKey(S.date).getDay()];
  return plan.days.findIndex(d => d.weekday === wd);
}

/* ---------- coach ---------- */
function incFor(db) {
  if (!db) return 2.5;
  if (db.eq === "body only" || db.eq === "bands") return 0;
  if (db.eq === "dumbbell") return 2;
  if (db.eq === "kettlebells") return 4;
  const lower = (db.m || []).some(m => ["quadriceps", "hamstrings", "glutes"].includes(m));
  return lower && db.mech === "compound" ? 5 : 2.5;
}
const fmtKg = x => String(Math.round((+x || 0) * 4) / 4);
const fmtRest = s => s >= 60 ? `${Math.floor(s / 60)}:${pad(s % 60)} min` : `${s} s`;
function coach(ex, sets, prev) {
  const db = exById(ex.id), inc = incFor(db), lo = ex.repMin, hi = ex.repMax, lines = [];
  let nextW = null, rest = ex.rest;
  const done = sets.filter(s => s.done && s.r > 0), pd = prev ? prev.sets : [];
  const topW = arr => arr.reduce((m, s) => Math.max(m, +s.w || 0), 0);
  if (!done.length) {
    if (pd.length) {
      const w = topW(pd), allTop = pd.every(s => s.r >= hi), anyLow = pd.some(s => s.r < lo), reps = pd.map(s => s.r).join(", ");
      if (!inc) lines.push(allTop ? `Last time: ${reps} reps. Today aim for ${hi + 2} reps per set, or lower the weight slowly over 3 seconds to make it harder.` : `Last time: ${reps} reps. Try to beat each set by 1 rep today.`);
      else if (allTop) { nextW = w + inc; lines.push(`Last time you hit ${hi}+ reps on every set at ${fmtKg(w)} kg. Go up to ${fmtKg(nextW)} kg today (+${fmtKg(inc)} kg).`); }
      else if (anyLow) { nextW = w; lines.push(`Last time some sets fell under ${lo} reps at ${fmtKg(w)} kg. Stay at ${fmtKg(w)} kg (or ${fmtKg(Math.max(0, w - inc))} kg if it still feels too heavy) and make every rep clean.`); }
      else { nextW = w; lines.push(`Stay at ${fmtKg(w)} kg and add 1 rep to each set. Once every set reaches ${hi} reps, add ${fmtKg(inc)} kg.`); }
    } else lines.push(`First time on this one: pick a weight you can lift about ${hi} times while keeping ${ex.rir} rep${ex.rir === 1 ? "" : "s"} in reserve. Log it and I'll tell you when to go up.`);
    return { lines, nextW, rest };
  }
  const last = done[done.length - 1], before = done.length > 1 ? done[done.length - 2] : null, left = done.length < ex.sets, w = +last.w || 0;
  let nextSet = w; // weight suggested for the next set today
  if (inc && last.r > hi + 2) nextSet = w + inc;
  if (inc && last.r < lo) nextSet = Math.max(0, w - Math.max(inc, Math.round(w * 0.1 / inc) * inc));
  if (last.r > hi + 2) lines.push(inc ? `${last.r} reps is too easy for this goal. Add ${fmtKg(inc)} kg ${left ? "on the next set" : "next time"}.` : `${last.r} reps: too easy. Slow the lowering phase down or add a 2-second pause.`);
  else if (last.r >= hi) lines.push(inc ? (left ? `Top of the range. Next set: keep ${fmtKg(w)} kg, or add ${fmtKg(inc)} kg if your form was perfect.` : `Top of the range. Next session: ${fmtKg(w + inc)} kg.`) : `Top of the range. Next time aim for ${hi + 2} reps.`);
  else if (last.r < lo) {
    const drop = inc ? Math.max(inc, Math.round(w * 0.1 / inc) * inc) : 0; rest = ex.rest + 30;
    lines.push(inc ? `Only ${last.r} reps: too heavy for ${lo}–${hi}. ${left ? `Drop to ${fmtKg(Math.max(0, w - drop))} kg for the next set.` : `Start next session at ${fmtKg(Math.max(0, w - drop))} kg.`}` : `Only ${last.r} reps: rest a little longer or use an easier variation.`);
  }
  else lines.push(`Good set: ${last.r} reps is right in your ${lo}–${hi} range.${left && inc ? ` Keep ${fmtKg(w)} kg.` : ""}`);
  if (before && before.r - last.r >= 3) { rest = Math.max(rest, ex.rest + 45); lines.push(`Your reps dropped from ${before.r} to ${last.r}: rest ${fmtRest(rest)} before the next set.`); }
  if (left) lines.push(`Rest ${fmtRest(rest)}, then do set ${done.length + 1} of ${ex.sets}.`);
  else {
    const allTop = done.every(s => s.r >= hi), anyLow = done.some(s => s.r < lo), tw = topW(done);
    if (inc) { nextW = allTop ? tw + inc : anyLow ? Math.max(0, tw - inc) : tw; lines.push(`✅ Done. Next time: ${fmtKg(nextW)} kg${allTop ? ` (+${fmtKg(inc)} kg)` : anyLow ? ` (−${fmtKg(inc)} kg)` : ", and aim for +1 rep per set"}.`); }
    else lines.push(`✅ Done. Next time aim for ${allTop ? hi + 2 : "1 more"} reps per set.`);
  }
  return { lines, nextW, rest, nextSet: inc && w ? nextSet : null };
}

/* ---------- rest timer ---------- */
let restTick = null;
function startRest(sec, label) {
  S.ui.rest = { end: Date.now() + sec * 1000, total: sec, label: label || "" };
  drawRest(); clearInterval(restTick); restTick = setInterval(drawRest, 250);
}
function stopRest() { S.ui.rest = null; clearInterval(restTick); restTick = null; const el = document.getElementById("restbar"); if (el) el.remove(); }
function drawRest() {
  const r = S.ui.rest; if (!r) return stopRest();
  const left = Math.max(0, Math.round((r.end - Date.now()) / 1000));
  let el = document.getElementById("restbar");
  if (!el) {
    el = document.createElement("div"); el.id = "restbar";
    el.innerHTML = `<div class="in"><div><div class="t" id="rest-t"></div></div><div class="l"><div id="rest-l"></div><div class="bar2"><i id="rest-b"></i></div></div>
      <button data-act="wRestAdd" data-s="-15" aria-label="Remove 15 seconds">−15</button><button data-act="wRestAdd" data-s="15" aria-label="Add 15 seconds">+15</button><button data-act="wRestSkip">Skip</button></div>`;
    document.body.appendChild(el);
  }
  document.getElementById("rest-t").textContent = Math.floor(left / 60) + ":" + pad(left % 60);
  document.getElementById("rest-l").textContent = left ? "Rest · " + r.label : "Rest over · " + r.label;
  document.getElementById("rest-b").style.width = (r.total ? (1 - left / r.total) * 100 : 100) + "%";
  if (!left) {
    clearInterval(restTick); restTick = null;
    if (navigator.vibrate) try { navigator.vibrate([200, 100, 200]); } catch (e) {}
    hud("Rest over · next set!"); setTimeout(() => { if (S.ui.rest && S.ui.rest.end <= Date.now()) stopRest(); }, 2500);
  }
}

/* ---------- views ---------- */
function exPics(id, big) {
  if (!id) return `<div class="eximg noimg ${big ? "big" : ""}">${ICON.dumbbell ? `<svg viewBox="0 0 24 24">${ICON.dumbbell}</svg>` : ""}</div>`;
  return `<button class="eximg ${big ? "big" : ""}" data-act="wView" data-id="${esc(id)}" aria-label="See how to do it"><img src="${exImg(id, 0)}" alt="Start position" loading="lazy"><img class="b" src="${exImg(id, 1)}" alt="End position" loading="lazy"></button>`;
}
function introCard() {
  return `<div class="section"><div class="group"><div class="cell" style="flex-direction:column;align-items:stretch;gap:14px;padding:20px 16px">
    <div style="font-size:24px;font-weight:700;letter-spacing:-.02em">Your personal training program</div>
    <div class="note">Answer a few questions and your coach builds a program made for your body, your goal and your week.</div>
    <div class="wlist">${["Built from your goal, level, schedule and equipment", "A picture and how-to for every exercise", "Log weight, sets and reps while you train", "Your coach tells you when to add 2.5 or 5 kg, and how long to rest"].map(t => `<div><span>${ICON.check}</span>${t}</div>`).join("")}</div>
    <button class="btn" data-act="wStart">Build my program</button>
    <button class="btn gray" data-act="pNew">Build it myself (no AI)</button></div></div>
    <div class="sf">Takes about 1 minute. Uses your free AI key from Profile.</div></div>`;
}
function vGym() {
  const p = S.profile || {}, plan = p.plan;
  if (!EXDB) loadExDb().then(() => { if (S.tab === "gym") render(); }).catch(() => {});
  if (!plan) return weekStrip() + introCard();
  const idx = sessionIndex(plan), day = idx >= 0 ? plan.days[idx] : null, d = getDay(S.date), todayWd = WD[parseKey(S.date).getDay()];
  const chips = `<div class="dchips">${plan.days.map((x, i) => `<button class="dchip ${i === idx ? "on" : ""} ${x.weekday === todayWd ? "today" : ""}" data-act="wPickDay" data-i="${i}"><b>${esc(x.weekday)}</b><span>${esc(x.title)}</span></button>`).join("")}</div>`;
  let session = "";
  if (!day) {
    session = `<div class="section"><div class="group"><div class="cell"><div class="empty" style="width:100%"><svg viewBox="0 0 24 24">${ICON.moon}</svg><b style="color:var(--label)">Rest day</b>Muscles grow while you recover. Walk, stretch, drink water and sleep well.<br>Want to train anyway? Pick a session above.</div></div></div></div>`;
  } else {
    const totalSets = day.exercises.reduce((s, e) => s + e.sets, 0);
    const doneSets = day.exercises.reduce((s, e) => { const w = logFor(d, e); return s + (w ? w.sets.filter(x => x.done).length : 0); }, 0);
    session = `<div class="section"><div class="group">
      <div class="cell" style="flex-direction:column;align-items:stretch;gap:8px;padding:14px 16px">
        <div style="font-size:22px;font-weight:700;letter-spacing:-.02em">${esc(day.title)}</div>
        <div class="s" style="font-size:14px">${day.weekday} · about ${day.minutes} min · ${day.exercises.length} exercises · ${totalSets} sets</div>
        ${day.focus.length ? `<div class="chips">${day.focus.map(f => `<span class="chip" style="background:var(--fill)">${esc(f)}</span>`).join("")}</div>` : ""}
        <div class="bar" style="margin-top:4px"><i style="width:${totalSets ? doneSets / totalSets * 100 : 0}%;background:var(--green)"></i></div>
        <div class="s">${doneSets} of ${totalSets} sets done</div></div>
      ${day.warmup ? `<div class="cell"><span style="font-size:20px">🔥</span><div class="grow"><div class="t" style="font-weight:600">Warm-up</div><div class="s">${esc(day.warmup)}</div></div></div>` : ""}
      ${day.cardio && /before/i.test(day.cardio.when) ? cardioCell(day.cardio, d) : ""}
    </div></div>
    ${day.exercises.map((ex, ei) => exCard(ex, ei, d, idx)).join("")}
    ${day.cardio && !/before/i.test(day.cardio.when) ? `<div class="section"><div class="sh">Cardio</div><div class="group">${cardioCell(day.cardio, d)}</div></div>` : ""}
    <div class="section"><button class="btn" data-act="wFinish" ${doneSets ? "" : "disabled"}>${d.workoutDone ? "Workout saved ✓ · update" : "Finish workout"}</button></div>`;
  }
  return `${weekStrip()}
  <div class="section"><div class="sh"><span>${esc(plan.name)}</span><span>${esc(plan.split)}</span></div>${chips}</div>
  ${session}
  ${plan.summary || plan.tips.length ? `<div class="section"><div class="sh">Coach notes</div><div class="group">
    ${plan.summary ? `<div class="cell"><div class="s" style="font-size:15px;color:var(--label)">${esc(plan.summary)}</div></div>` : ""}
    ${plan.tips.map(t => `<div class="cell"><span style="color:var(--indigo)">💡</span><div class="s" style="font-size:15px;color:var(--label)">${esc(t)}</div></div>`).join("")}</div></div>` : ""}
  <div class="section"><div class="sh">Program</div><div class="group icons">
    <button class="cell" data-act="pEdit">${isq("var(--orange)", "pencil")}<div class="grow"><div class="t">Edit my program manually</div><div class="s">Days, exercises, sets, reps and rest</div></div><span class="chev">›</span></button>
    <button class="cell" data-act="wStart">${isq("var(--tint)", "sync")}<div class="grow"><div class="t">Change my answers and rebuild</div><div class="s">Your coach makes a new program</div></div><span class="chev">›</span></button>
  </div></div>
  <div class="section"><button class="btn gray" style="color:var(--red)" data-act="pDelAsk">Delete program</button></div>`;
}
function cardioCell(c, d) {
  return `<div class="cell"><span style="font-size:20px">🏃</span><div class="grow"><div class="t" style="font-weight:600">${esc(c.type)}</div><div class="s">${c.minutes ? c.minutes + " min · " : ""}${esc(c.intensity)}${c.when ? " · " + esc(c.when) : ""}</div></div>
    <button class="okbtn ${d.cardioDone ? "on" : ""}" data-act="wCardio" aria-label="Cardio done">${ICON.check}</button></div>`;
}
function exCard(ex, ei, d, di) {
  const db = exById(ex.id), log = logFor(d, ex), sets = log ? log.sets : [], prev = prevSets(ex), adv = coach(ex, sets, prev);
  const rows = Math.max(ex.sets, sets.length), inc = incFor(db);
  let table = `<div class="srow h"><span>Set</span><span>Last time</span><span>kg</span><span>Reps</span><span></span></div>`;
  // empty rows start from the coach's suggestion, else the weight used just before
  let carry = adv.nextW != null ? fmtKg(adv.nextW) : "";
  const lastDone = sets.reduce((m, s, i) => s.done ? i : m, -1);
  for (let i = 0; i < rows; i++) {
    const s = sets[i] || {}, p = prev && prev.sets[i];
    if (i === lastDone + 1 && adv.nextSet != null) carry = fmtKg(adv.nextSet);
    const w = s.w != null && s.w !== "" ? s.w : carry; // a weight the user typed always wins
    if (w !== "") carry = w;
    table += `<div class="srow ${s.done ? "done" : ""}"><span class="n">${i + 1}</span><span class="prev">${p ? `${fmtKg(p.w)} × ${p.r}` : "—"}</span>
      <input class="wkin" data-e="${ei}" data-i="${i}" data-f="w" type="number" inputmode="decimal" step="0.25" value="${esc(w)}" placeholder="${inc ? "kg" : "—"}" aria-label="Set ${i + 1} weight">
      <input class="wkin" data-e="${ei}" data-i="${i}" data-f="r" type="number" inputmode="numeric" value="${esc(s.r || "")}" placeholder="${ex.repMin}-${ex.repMax}" aria-label="Set ${i + 1} reps">
      <button class="okbtn ${s.done ? "on" : ""}" data-act="wDone" data-e="${ei}" data-i="${i}" aria-label="Set ${i + 1} done">${ICON.check}</button></div>`;
  }
  return `<div class="section"><div class="group excard">
    <div class="exhead">${exPics(ex.id)}<div class="grow" style="min-width:0">
      <div class="exn">${ei + 1}. ${esc(ex.name)}</div>
      <div class="s">${db ? esc([...(db.m || []), db.eq].filter(Boolean).join(" · ")) : ""}</div>
      <div class="target">${ex.sets} × ${ex.repMin === ex.repMax ? ex.repMin : ex.repMin + "–" + ex.repMax} reps · rest ${fmtRest(ex.rest)} · ${ex.rir} in reserve</div></div></div>
    ${ex.tip ? `<div class="extip">🎯 ${esc(ex.tip)}</div>` : ""}
    ${db && db.ins.length ? `<details class="how"><summary>How to do it</summary><ol>${db.ins.map(t => `<li>${esc(t)}</li>`).join("")}</ol></details>` : ""}
    <div class="settable">${table}</div>
    <div class="exactions"><button data-act="wAddSet" data-e="${ei}">+ Add set</button>${sets.length > ex.sets ? `<button data-act="wDelSet" data-e="${ei}">− Remove set</button>` : ""}<button data-act="wSwap" data-e="${ei}" data-d="${di}">Swap exercise</button></div>
    <div class="coach"><span>🧠</span><div>${adv.lines.map(l => esc(l)).join("<br>")}</div></div>
  </div></div>`;
}

/* ---------- other sheets ---------- */
function exViewSheet(sh) {
  const e = exById(sh.id); if (!e) return sheetFrame("Exercise", `<p class="note">This exercise has no pictures yet.</p>`);
  return sheetFrame(e.n, `<div class="bigpics"><img src="${exImg(e.id, 0)}" alt="Start position"><img src="${exImg(e.id, 1)}" alt="End position"></div>
    <div class="sf" style="padding:6px 4px 14px">Left: start position · Right: end position</div>
    <div class="section"><div class="group">
      <div class="cell"><span class="grow">Main muscles</span><span class="v">${esc(e.m.join(", "))}</span></div>
      ${e.s.length ? `<div class="cell"><span class="grow">Also works</span><span class="v" style="white-space:normal;text-align:right">${esc(e.s.join(", "))}</span></div>` : ""}
      <div class="cell"><span class="grow">Equipment</span><span class="v">${esc(e.eq)}</span></div>
      <div class="cell"><span class="grow">Level</span><span class="v">${esc(e.lvl)}</span></div></div></div>
    <div class="section"><div class="sh">How to do it</div><div class="group">${e.ins.map((t, i) => `<div class="cell" style="align-items:flex-start"><span class="pill" style="background:var(--tint);min-width:22px;justify-content:center">${i + 1}</span><div class="grow" style="font-size:15px;line-height:1.45">${esc(t)}</div></div>`).join("")}</div></div>`);
}
function swapSheet(sh) {
  const plan = S.profile.plan, ex = plan.days[sh.d].exercises[sh.e], cur = exById(ex.id), a = (S.profile && S.profile.training) || {};
  if (!EXDB) return sheetFrame("Swap Exercise", `<div class="cell" style="gap:12px;justify-content:center"><span class="spin"></span><span class="note">Loading exercises…</span></div>`);
  const used = new Set(plan.days[sh.d].exercises.map(x => x.id));
  const muscles = cur ? cur.m : [];
  const pool = a.place ? candidatePool(a) : EXDB;
  // rank: same main muscle, common movement names, same equipment and mechanics, not expert-only
  const COMMON = /\b(press|row|curl|squat|fly|flye|pulldown|pull-?up|chin-?up|raise|extension|deadlift|lunge|dip|push-?up|thrust|bridge|crunch|plank|shrug|kickback|pushdown|leg press|calf)\b/i;
  const score = x => (cur && x.m[0] === cur.m[0] ? 4 : 0) + (COMMON.test(x.n) ? 3 : 0) + (cur && x.eq === cur.eq ? 2 : 0) + (cur && x.mech === cur.mech ? 1 : 0) + (x.lvl === "expert" ? -3 : 0) + (/[()]/.test(x.n) ? -1 : 0) + (RISKY.test(x.n) ? -8 : 0);
  const alts = pool.filter(x => !used.has(x.id) && x.m.some(m => muscles.includes(m))).sort((x, y) => score(y) - score(x) || x.n.length - y.n.length).slice(0, 12);
  return sheetFrame("Swap Exercise", `<p class="note" style="margin:0 4px 14px">Replacing <b>${esc(ex.name)}</b>. Same sets, reps and rest.</p>
    <div class="group">${alts.length ? alts.map(x => `<button class="cell" data-act="wSwapTo" data-id="${esc(x.id)}">${exPics(x.id).replace("<button", "<span").replace("</button>", "</span>").replace(/data-act="wView"[^>]*/, "")}<div class="grow"><div class="t" style="font-weight:600">${esc(x.n)}</div><div class="s">${esc([...x.m, x.eq].join(" · "))}</div></div><span class="chev">›</span></button>`).join("") : `<div class="cell"><span class="note">No alternatives found for your equipment.</span></div>`}</div>`);
}
/* ---------- delete + manual editor ---------- */
function delSheet() {
  const plan = S.profile && S.profile.plan;
  return sheetFrame("Delete Program", `<div style="text-align:center;padding:8px 8px 18px"><div style="font-size:44px">🗑️</div>
    <h2 class="wq" style="margin:8px 0">Are you sure you want to delete your program?</h2>
    <p class="note" style="margin:0">“${esc(plan ? plan.name : "")}” will be removed. Your logged workouts and weights stay saved. This can't be undone.</p></div>
    <div class="btns"><button class="btn" style="background:var(--red)" data-act="pDelYes">Yes, delete it</button><button class="btn gray" data-act="closeSheet">No, keep it</button></div>`);
}
const newDay = wd => ({ weekday: wd, title: "New session", focus: [], minutes: 60, warmup: "", exercises: [], cardio: null });
function peditSheet() {
  const st = S.ui.pedit, plan = st.plan, di = Math.min(st.di, plan.days.length - 1), day = plan.days[di];
  const used = new Set(plan.days.map(d => d.weekday));
  const tabs = `<div class="dchips" style="margin-bottom:14px">${plan.days.map((d, i) => `<button class="dchip ${i === di ? "on" : ""}" data-act="pDay" data-i="${i}"><b>${esc(d.weekday)}</b><span>${esc(d.title || "Session")}</span></button>`).join("")}
    ${plan.days.length < 7 ? `<button class="dchip add" data-act="pAddDay"><b>New</b><span>+ Add day</span></button>` : ""}</div>`;
  if (!day) return sheetFrame("Edit Program", tabs + `<div class="note">No days yet. Add one above.</div>`, `<button class="navbtn" data-act="pSave" style="font-weight:600">Save</button>`);
  const exRows = day.exercises.map((e, x) => `<div class="cell pex">
      <div class="pexhead">${e.id ? `<img src="${exImg(e.id, 0)}" alt="" loading="lazy">` : `<span class="noimgs"><svg viewBox="0 0 24 24">${ICON.dumbbell}</svg></span>`}
        <div class="grow" style="min-width:0"><div class="t" style="font-weight:600">${x + 1}. ${esc(e.name)}</div>${exById(e.id) ? `<div class="s">${esc(exById(e.id).m.join(", "))}</div>` : `<div class="s">Custom exercise</div>`}</div>
        <button class="mini" data-act="pMove" data-x="${x}" data-d="-1" aria-label="Move up" ${x === 0 ? "disabled" : ""}>↑</button>
        <button class="mini" data-act="pMove" data-x="${x}" data-d="1" aria-label="Move down" ${x === day.exercises.length - 1 ? "disabled" : ""}>↓</button>
        <button class="del" data-act="pDelEx" data-x="${x}" aria-label="Remove ${esc(e.name)}">${ICON.minus}</button></div>
      <div class="pfields">
        <label>Sets<input class="pe" data-k="sets" data-x="${x}" type="number" inputmode="numeric" value="${e.sets}"></label>
        <label>Reps<span class="rr"><input class="pe" data-k="repMin" data-x="${x}" type="number" inputmode="numeric" value="${e.repMin}">–<input class="pe" data-k="repMax" data-x="${x}" type="number" inputmode="numeric" value="${e.repMax}"></span></label>
        <label>Rest (s)<input class="pe" data-k="rest" data-x="${x}" type="number" inputmode="numeric" step="15" value="${e.rest}"></label>
      </div>
      <input class="pe pnote" data-k="tip" data-x="${x}" placeholder="Note or cue (optional)" value="${esc(e.tip || "")}"></div>`).join("");
  const body = `<div class="section"><div class="group"><div class="cell"><span class="grow">Program name</span><input class="pe ci" data-k="pname" style="width:60%" value="${esc(plan.name)}"></div></div></div>
    ${tabs}
    <div class="section"><div class="sh">This day</div><div class="group">
      <div class="cell"><span class="grow">Day</span><select class="pe ci" data-k="weekday">${W_DAYS.map(w => `<option value="${w}" ${w === day.weekday ? "selected" : ""} ${w !== day.weekday && used.has(w) ? "disabled" : ""}>${w}${w !== day.weekday && used.has(w) ? " (taken)" : ""}</option>`).join("")}</select></div>
      <div class="cell"><span class="grow">Name</span><input class="pe ci" data-k="title" style="width:60%" value="${esc(day.title)}" placeholder="e.g. Push · Chest & Triceps"></div>
      <div class="cell"><input class="pe full" data-k="warmup" value="${esc(day.warmup || "")}" placeholder="Warm-up (optional)"></div>
      <div class="cell"><span class="grow">Cardio</span><input class="pe ci" data-k="ctype" style="width:45%" value="${esc(day.cardio ? day.cardio.type : "")}" placeholder="e.g. Incline walk"><input class="pe ci" data-k="cmin" style="width:46px" type="number" inputmode="numeric" value="${day.cardio && day.cardio.minutes ? day.cardio.minutes : ""}" placeholder="min"></div>
    </div></div>
    <div class="section"><div class="sh"><span>Exercises</span><span>${day.exercises.length}</span></div><div class="group">${exRows || `<div class="cell"><span class="note">No exercises yet.</span></div>`}
      <button class="cell tintc" data-act="pAddEx">+ Add exercise</button></div></div>
    <div class="btns"><button class="btn" data-act="pSave">Save program</button>
      ${plan.days.length > 1 ? `<button class="btn gray" style="color:var(--red)" data-act="pDelDay">Remove ${esc(day.weekday)} from the program</button>` : ""}</div>`;
  return sheetFrame("Edit Program", body, `<button class="navbtn" data-act="pSave" style="font-weight:600">Save</button>`);
}
const LIB_MUSCLES = ["chest", "shoulders", "lats", "middle back", "lower back", "traps", "biceps", "triceps", "forearms", "abdominals", "glutes", "quadriceps", "hamstrings", "calves", "adductors"];
function libResults(q, m) {
  if (!EXDB) return `<div class="cell" style="gap:12px;justify-content:center"><span class="spin"></span><span class="note">Loading exercises…</span></div>`;
  const words = normName(q).split(" ").filter(Boolean);
  const hits = EXDB.filter(e => (!m || e.m.includes(m)) && words.every(w => normName(e.n).includes(w))).sort((x, y) => (RISKY.test(x.n) - RISKY.test(y.n)) || x.n.length - y.n.length).slice(0, 40);
  const custom = q.trim() ? `<button class="cell tintc" data-act="pPickCustom">+ Add “${esc(q.trim())}” as my own exercise</button>` : "";
  return (hits.length ? hits.map(e => `<button class="cell" data-act="pPick" data-id="${esc(e.id)}"><img class="thumb" src="${exImg(e.id, 0)}" alt="" loading="lazy"><div class="grow" style="min-width:0"><div class="t" style="font-weight:600">${esc(e.n)}</div><div class="s">${esc([...e.m, e.eq].join(" · "))}</div></div><span class="chev">+</span></button>`).join("") : `<div class="cell"><span class="note">No exercise found.</span></div>`) + custom;
}
function paddSheet(sh) {
  return sheetFrame("Add Exercise", `<div class="group" style="margin-bottom:12px"><div class="cell"><input id="psearch" class="full" placeholder="Search, e.g. bench, curl, squat" value="${esc(sh.q || "")}" autocomplete="off"></div></div>
    <div class="dchips" style="margin-bottom:12px"><button class="tchip sm ${!sh.m ? "on" : ""}" data-act="pFilter" data-m="">All</button>${LIB_MUSCLES.map(m => `<button class="tchip sm ${sh.m === m ? "on" : ""}" data-act="pFilter" data-m="${m}">${esc(m)}</button>`).join("")}</div>
    <div class="group" id="presults">${libResults(sh.q || "", sh.m || "")}</div>`).replace('data-act="closeSheet">Cancel', 'data-act="pBack">Back');
}
function menuSheet() {
  const plan = S.profile && S.profile.plan;
  return sheetFrame("Program", `<p class="note" style="margin:0 4px 14px">${esc(plan ? plan.name : "")}</p>
    <div class="group icons">
      <button class="cell" data-act="pEdit">${isq("var(--orange)", "pencil")}<div class="grow"><div class="t">Edit manually</div><div class="s">Days, exercises, sets, reps and rest</div></div><span class="chev">›</span></button>
      <button class="cell" data-act="wStart">${isq("var(--tint)", "sync")}<div class="grow"><div class="t">Change my answers and rebuild</div><div class="s">Your coach makes a new program</div></div><span class="chev">›</span></button>
      <button class="cell" data-act="pDelAsk">${isq("var(--red)", "trash")}<div class="grow"><div class="t danger">Delete program</div><div class="s">You'll be asked to confirm</div></div></button>
    </div>`);
}
const WORKOUT_SHEETS = { pmenu: menuSheet, wiz: wizSheet, exview: exViewSheet, swap: swapSheet, pdel: delSheet, pedit: peditSheet, padd: paddSheet };
// live search while typing (only the results list redraws, so the keyboard stays open)
document.addEventListener("input", e => {
  if (e.target.id !== "psearch" || !S.sheet || S.sheet.type !== "padd") return;
  S.sheet.q = e.target.value; const box = document.getElementById("presults"); if (box) box.innerHTML = libResults(S.sheet.q, S.sheet.m || "");
});

/* ---------- inputs ---------- */
// typing kg/reps saves quietly (no re-render) so the keyboard can move to the next field
function workoutChange(t) {
  if (t.classList && t.classList.contains("pe") && S.ui.pedit) {
    const st = S.ui.pedit, day = st.plan.days[st.di], k = t.dataset.k, x = +t.dataset.x, v = t.value;
    if (k === "pname") st.plan.name = v.trim() || "My program";
    else if (k === "weekday") { day.weekday = v; renderSheet(); }
    else if (k === "title") day.title = v.trim();
    else if (k === "warmup") day.warmup = v.trim();
    else if (k === "ctype" || k === "cmin") {
      const type = k === "ctype" ? v.trim() : (day.cardio ? day.cardio.type : ""), min = k === "cmin" ? (+v || 0) : (day.cardio ? day.cardio.minutes : 0);
      day.cardio = type ? Object.assign({ intensity: "", when: "after weights" }, day.cardio || {}, { type, minutes: min }) : null;
    }
    else if (day.exercises[x]) {
      const e = day.exercises[x];
      if (k === "tip") e.tip = v.trim();
      else { const n = Math.round(parseFloat(v)); if (!isNaN(n)) e[k] = k === "sets" ? clamp(n, 1, 10) : k === "rest" ? clamp(n, 0, 600) : clamp(n, 1, 100); }
    }
    return true;
  }
  if (!t.classList || !t.classList.contains("wkin")) return false;
  const plan = S.profile && S.profile.plan, idx = plan ? sessionIndex(plan) : -1; if (idx < 0) return true;
  const ex = plan.days[idx].exercises[+t.dataset.e]; if (!ex) return true;
  const d = getDay(S.date), log = ensureLog(d, ex), i = +t.dataset.i;
  while (log.sets.length <= i) log.sets.push({ w: "", r: 0, done: false });
  const v = parseFloat(t.value);
  if (t.dataset.f === "w") log.sets[i].w = isNaN(v) ? "" : v; else log.sets[i].r = isNaN(v) ? 0 : Math.round(v);
  S.days[d.date] = d; persist();
  return true;
}
function readRow(ei, i) {
  const q = f => document.querySelector(`.wkin[data-e="${ei}"][data-i="${i}"][data-f="${f}"]`);
  const w = parseFloat(q("w") && q("w").value), r = parseInt(q("r") && q("r").value, 10);
  return { w: isNaN(w) ? "" : w, r: isNaN(r) ? 0 : r, rEl: q("r") };
}

/* ---------- actions ---------- */
const WORKOUT_ACT = {
  wStart() { openSheet({ type: "wiz", step: 0, a: defaultAnswers() }); if (!EXDB) loadExDb().catch(() => {}); },
  wSet(b) {
    const sh = S.sheet, k = b.dataset.k; sh.a[k] = k === "length" ? +b.dataset.v : b.dataset.v;
    if (k === "place" && b.dataset.v === "gym") sh.a.equip = [];
    renderSheet();
    if (k !== "place" || b.dataset.v === "gym") setTimeout(() => { if (S.sheet === sh && W_STEPS[sh.step] !== "review") { sh.step = sh.back != null ? sh.back : sh.step + 1; sh.back = null; renderSheet(); } }, 220);
  },
  wToggle(b) { const sh = S.sheet, k = b.dataset.k, v = b.dataset.v, arr = sh.a[k] = sh.a[k] || []; const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); if (k === "days") arr.sort((x, y) => W_DAYS.indexOf(x) - W_DAYS.indexOf(y)); renderSheet(); },
  wDayCount(b) { S.sheet.a.days = W_DAY_PRESETS[+b.dataset.n].slice(); renderSheet(); },
  wSplitMode(b) { const a = S.sheet.a; a.splitMode = b.dataset.v; a.split = a.split || {}; renderSheet(); },
  wDayMuscle(b) {
    const a = S.sheet.a, d = b.dataset.d, v = b.dataset.v; a.split = a.split || {};
    const arr = a.split[d] = (a.split[d] || []).slice(), i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v);
    a.split[d] = W_DAYMUSCLES.map(x => x[0]).filter(m => arr.includes(m)); renderSheet();
  },
  wDayPreset(b) { const a = S.sheet.a, p = W_PRESETS.find(x => x[0] === b.dataset.p); a.split = a.split || {}; a.split[b.dataset.d] = p[2].slice(); renderSheet(); },
  wNext() { const sh = S.sheet; wReadBody(sh); if (!wizValid(W_STEPS[sh.step], sh.a)) { if (W_STEPS[sh.step] === "body") hud("Fill in age, height and weight", false); return; } sh.step = sh.back != null ? sh.back : sh.step + 1; sh.back = null; renderSheet(); },
  wBack() { const sh = S.sheet; wReadBody(sh); sh.back = null; sh.step = Math.max(0, sh.step - 1); renderSheet(); },
  wGoto(b) { const sh = S.sheet; sh.back = W_STEPS.length - 1; sh.step = +b.dataset.s; renderSheet(); },
  async wBuild() {
    const sh = S.sheet, a = sh.a; sh.busy = true; sh.error = ""; sh.busyText = "Loading the exercise library…"; renderSheet();
    try {
      await loadExDb();
      const pool = candidatePool(a);
      sh.busyText = "Your coach is building the program… (20–60 s)"; renderSheet();
      const plan = cleanPlan(await gemini(programPrompt(a, pool)), a, pool);
      const prof = Object.assign({}, S.profile || {}, { training: clone(a), plan, sex: a.sex, age: +a.age, height: +a.height, weight: +a.weight });
      if (!prof.goal) prof.goal = a.goal === "fat_loss" ? "cut" : a.goal === "muscle" || a.goal === "strength" ? "bulk" : "maintain";
      S.ui.session = null; closeSheet(); saveProfile(prof); location.hash = "gym"; hud("Program ready");
    } catch (e) {
      if (S.sheet !== sh) return;
      sh.error = e && e.message === "library" ? "Couldn't load the exercise library. Check your internet and try again." : aiError(e);
      if (e && (e.code === "no_key" || e.code === "bad_key")) { sh.busy = false; return openSheet({ type: "key" }); }
    }
    if (S.sheet === sh) { sh.busy = false; renderSheet(); }
  },
  wPickDay(b) { S.ui.session = +b.dataset.i; render(); },
  wView(b) { openSheet({ type: "exview", id: b.dataset.id }); },
  wDone(b) {
    const plan = S.profile.plan, idx = sessionIndex(plan), day = plan.days[idx], ei = +b.dataset.e, i = +b.dataset.i, ex = day.exercises[ei];
    const row = readRow(ei, i), d = getDay(S.date), log = ensureLog(d, ex);
    while (log.sets.length <= i) log.sets.push({ w: "", r: 0, done: false });
    const s = log.sets[i];
    if (!s.done && !(row.r > 0)) { if (row.rEl) row.rEl.focus(); hud("Enter your reps first", false); return; }
    s.w = row.w; s.r = row.r || s.r; s.done = !s.done;
    saveDay(d);
    if (s.done) {
      if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) {}
      const adv = coach(ex, log.sets, prevSets(ex)), doneCount = log.sets.filter(x => x.done).length;
      const lastOfAll = ei === day.exercises.length - 1 && doneCount >= ex.sets;
      if (!lastOfAll) startRest(adv.rest, doneCount < ex.sets ? `${ex.name} · set ${doneCount + 1}` : `Next: ${(day.exercises[ei + 1] || ex).name}`);
    }
  },
  wAddSet(b) {
    const plan = S.profile.plan, ex = plan.days[sessionIndex(plan)].exercises[+b.dataset.e], d = getDay(S.date), log = ensureLog(d, ex);
    while (log.sets.length < ex.sets) log.sets.push({ w: "", r: 0, done: false });
    const last = log.sets[log.sets.length - 1]; log.sets.push({ w: last ? last.w : "", r: 0, done: false }); saveDay(d);
  },
  wDelSet(b) {
    const plan = S.profile.plan, ex = plan.days[sessionIndex(plan)].exercises[+b.dataset.e], d = getDay(S.date), log = logFor(d, ex);
    if (log && log.sets.length > ex.sets) { log.sets.pop(); saveDay(d); }
  },
  wSwap(b) { openSheet({ type: "swap", e: +b.dataset.e, d: +b.dataset.d }); if (!EXDB) loadExDb().then(() => { if (S.sheet && S.sheet.type === "swap") renderSheet(); }).catch(() => {}); },
  wSwapTo(b) {
    const sh = S.sheet, x = exById(b.dataset.id); if (!x) return;
    const prof = clone(S.profile), ex = prof.plan.days[sh.d].exercises[sh.e];
    Object.assign(ex, { id: x.id, name: x.n, tip: "" }); closeSheet(); saveProfile(prof); hud("Swapped");
  },
  wCardio() { const d = getDay(S.date); d.cardioDone = !d.cardioDone; saveDay(d); },
  wFinish() {
    const plan = S.profile.plan, day = plan.days[sessionIndex(plan)], d = getDay(S.date);
    let sets = 0, vol = 0; (d.workouts || []).forEach(w => w.sets.filter(s => s.done).forEach(s => { sets++; vol += (+s.w || 0) * s.r; }));
    d.workoutDone = { at: Date.now(), title: day ? day.title : "" }; stopRest(); saveDay(d);
    hud(`Workout saved · ${sets} sets · ${Math.round(vol).toLocaleString()} kg`);
  },
  wRestAdd(b) { if (S.ui.rest) { S.ui.rest.end += +b.dataset.s * 1000; S.ui.rest.total = Math.max(1, S.ui.rest.total + +b.dataset.s); if (!restTick) restTick = setInterval(drawRest, 250); drawRest(); } },
  wRestSkip() { stopRest(); },
  /* delete */
  pMenu() { openSheet({ type: "pmenu" }); },
  pDelAsk() { openSheet({ type: "pdel" }); },
  pDelYes() { const prof = clone(S.profile); delete prof.plan; S.ui.session = null; stopRest(); closeSheet(); saveProfile(prof); hud("Program deleted"); },
  /* manual editor */
  pEdit() { S.ui.pedit = { plan: clone(S.profile.plan), di: Math.max(0, sessionIndex(S.profile.plan)) }; openSheet({ type: "pedit" }); if (!EXDB) loadExDb().then(() => { if (S.sheet && S.sheet.type === "pedit") renderSheet(); }).catch(() => {}); },
  pNew() {
    const wd = WD[parseKey(S.date).getDay()];
    S.ui.pedit = { plan: { name: "My program", split: "Custom", summary: "", tips: [], days: [newDay(wd)], built: Date.now(), manual: true }, di: 0 };
    openSheet({ type: "pedit" }); if (!EXDB) loadExDb().catch(() => {});
  },
  pDay(b) { S.ui.pedit.di = +b.dataset.i; renderSheet(); },
  pAddDay() { const st = S.ui.pedit, used = new Set(st.plan.days.map(d => d.weekday)), wd = W_DAYS.find(w => !used.has(w)); if (!wd) return; st.plan.days.push(newDay(wd)); st.plan.days.sort((a, b) => W_DAYS.indexOf(a.weekday) - W_DAYS.indexOf(b.weekday)); st.di = st.plan.days.findIndex(d => d.weekday === wd); renderSheet(); },
  pDelDay() { const st = S.ui.pedit; if (st.plan.days.length < 2) return; st.plan.days.splice(st.di, 1); st.di = Math.max(0, st.di - 1); renderSheet(); },
  pMove(b) { const ex = S.ui.pedit.plan.days[S.ui.pedit.di].exercises, x = +b.dataset.x, y = x + +b.dataset.d; if (y < 0 || y >= ex.length) return; [ex[x], ex[y]] = [ex[y], ex[x]]; renderSheet(); },
  pDelEx(b) { S.ui.pedit.plan.days[S.ui.pedit.di].exercises.splice(+b.dataset.x, 1); renderSheet(); },
  pAddEx() { openSheet({ type: "padd", q: "", m: "" }); if (!EXDB) loadExDb().then(() => { if (S.sheet && S.sheet.type === "padd") renderSheet(); }).catch(() => {}); setTimeout(() => { const el = document.getElementById("psearch"); if (el) el.focus(); }, 400); },
  pFilter(b) { S.sheet.m = b.dataset.m; S.sheet.q = val("psearch"); renderSheet(); },
  pBack() { openSheet({ type: "pedit" }); },
  pPick(b) {
    const x = exById(b.dataset.id); if (!x) return;
    const g = ((S.profile && S.profile.training) || {}).goal, goalReps = g === "strength" ? [4, 6] : g === "fat_loss" ? [10, 15] : [8, 12];
    S.ui.pedit.plan.days[S.ui.pedit.di].exercises.push({ id: x.id, name: x.n, sets: 3, repMin: goalReps[0], repMax: goalReps[1], rest: x.mech === "compound" ? 120 : 75, rir: 2, tip: "" });
    openSheet({ type: "pedit" }); hud("Added " + x.n);
  },
  pPickCustom() {
    const name = (S.sheet.q || val("psearch")).trim(); if (!name) return;
    S.ui.pedit.plan.days[S.ui.pedit.di].exercises.push({ id: "", name, sets: 3, repMin: 8, repMax: 12, rest: 90, rir: 2, tip: "" });
    openSheet({ type: "pedit" }); hud("Added " + name);
  },
  pSave() {
    const st = S.ui.pedit, plan = st.plan;
    const days = plan.days.map(d => d.weekday); if (new Set(days).size !== days.length) { hud("Two sessions on the same day. Change one.", false); return; }
    plan.days.forEach(d => { d.title = d.title || "Session"; d.exercises.forEach(e => { e.repMax = Math.max(e.repMin, e.repMax); }); });
    plan.days.sort((a, b) => W_DAYS.indexOf(a.weekday) - W_DAYS.indexOf(b.weekday));
    plan.edited = Date.now();
    const prof = Object.assign({}, S.profile || {}, { plan: clone(plan) });
    S.ui.pedit = null; S.ui.session = null; closeSheet(); saveProfile(prof); hud("Program saved");
  }
};

/* ---------- styles ---------- */
(() => {
  const css = `
.opts{display:flex;flex-direction:column;gap:10px}
.opt{display:flex;align-items:center;gap:12px;width:100%;padding:14px 16px;border-radius:14px;border:2px solid transparent;background:var(--cell);text-align:left;cursor:pointer;font-size:17px;font-weight:500;color:var(--label)}
.opt.on{border-color:var(--tint)}
.opt .em{font-size:24px;line-height:1}
.opt small{display:block;color:var(--label2);font-size:13px;font-weight:400;margin-top:2px}
.opt .tick svg{width:22px;height:22px;stroke:var(--tint);fill:none;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
.chipset{display:flex;flex-wrap:wrap;gap:8px}
.tchip{border:0;padding:10px 16px;border-radius:20px;background:var(--cell);font-size:15px;font-weight:500;cursor:pointer;color:var(--label)}
.tchip.on{background:var(--tint);color:#fff}
.tchip.sm{padding:7px 12px;font-size:14px;border-radius:16px}
.daybox{background:var(--cell);border-radius:14px;padding:12px;margin-bottom:12px;display:flex;flex-direction:column;gap:10px}
.daybox .tchip{background:var(--cell2)}.daybox .tchip.on{background:var(--tint)}
.daybox .presets .tchip.on{background:var(--indigo)}
.dayhead{display:flex;align-items:baseline;gap:10px}.dayhead b{font-size:17px}.dayhead span{font-size:13px;color:var(--label2);min-width:0}
.presets{padding-bottom:10px;border-bottom:1px solid var(--sep)}
.dchip.add{background:transparent;border:1.5px dashed var(--fill2)}.dchip.add span{color:var(--tint)}
.pex{flex-direction:column;align-items:stretch;gap:10px;padding-block:12px}
.pexhead{display:flex;align-items:center;gap:10px}
.pexhead img,.pexhead .noimgs,.thumb{width:48px;height:48px;border-radius:10px;object-fit:cover;background:#fff;flex:none}
.pexhead .noimgs{display:flex;align-items:center;justify-content:center;background:var(--fill)}
.pexhead .noimgs svg{width:24px;height:24px;stroke:var(--label3);fill:none;stroke-width:1.8;stroke-linecap:round}
.mini{width:30px;height:30px;border-radius:8px;border:0;background:var(--fill);cursor:pointer;font-size:15px;color:var(--label);flex:none}
.mini:disabled{opacity:.3}
.pfields{display:grid;grid-template-columns:64px 1fr 84px;gap:8px}
.pfields label{display:flex;flex-direction:column;gap:4px;font-size:11px;font-weight:600;color:var(--label2);text-transform:uppercase;letter-spacing:.03em;min-width:0}
.pfields input,.pnote{background:var(--cell2);border:0;border-radius:8px;padding:8px;text-align:center;width:100%;min-width:0;font-weight:600;outline:none;font-size:16px}
.pfields .rr{display:flex;align-items:center;gap:4px;color:var(--label2)}
.pnote{text-align:left;font-weight:400;font-size:15px}
.wq{font-size:28px;font-weight:700;letter-spacing:-.025em;margin:4px 4px 6px;line-height:1.15;text-wrap:balance}
.wprog{height:4px;background:var(--fill);border-radius:2px;margin:2px 0 14px;overflow:hidden}.wprog i{display:block;height:100%;background:var(--tint);border-radius:2px;transition:width .3s}
.wnav{display:flex;gap:10px;margin-top:24px}
.wlist{display:flex;flex-direction:column;gap:10px;font-size:15px}
.wlist div{display:flex;gap:10px;align-items:flex-start}
.wlist span svg{width:20px;height:20px;stroke:var(--green);fill:none;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;margin-top:1px}
.dchips{display:flex;gap:8px;overflow-x:auto;padding:2px 0 4px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.dchips::-webkit-scrollbar{display:none}
.dchip{flex:none;border:0;background:var(--cell);border-radius:12px;padding:8px 12px;min-width:92px;max-width:150px;text-align:left;cursor:pointer;color:var(--label)}
.dchip b{display:block;font-size:12px;color:var(--label2);font-weight:600;text-transform:uppercase;letter-spacing:.03em}
.dchip span{display:block;font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dchip.today b::after{content:" · today"}
.dchip.on{background:var(--tint)}.dchip.on b,.dchip.on span{color:#fff}
.exhead{display:flex;gap:12px;padding:12px 14px;align-items:center}
.eximg{position:relative;width:92px;height:92px;border-radius:12px;overflow:hidden;flex:none;background:#fff;cursor:pointer;border:0;padding:0;display:block}
.eximg img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.eximg img.b{animation:exflip 2.4s linear infinite}
.eximg.noimg{display:flex;align-items:center;justify-content:center;background:var(--fill)}
.eximg.noimg svg{width:36px;height:36px;stroke:var(--label3);fill:none;stroke-width:1.8;stroke-linecap:round}
@keyframes exflip{0%,49.9%{opacity:0}50%,100%{opacity:1}}
@media (prefers-reduced-motion:reduce){.eximg img.b{animation:none;opacity:0}}
.exn{font-weight:700;font-size:17px;letter-spacing:-.01em;overflow-wrap:anywhere}
.target{font-size:13px;color:var(--tint);font-weight:600;margin-top:5px;line-height:1.3}
.extip{padding:0 16px 8px;font-size:14px;color:var(--label2)}
.how{padding:0 16px 8px}
.how summary{color:var(--tint);font-size:15px;cursor:pointer;padding:4px 0;font-weight:500}
.how ol{margin:6px 0 4px;padding-left:20px;color:var(--label2);font-size:14px;line-height:1.5;display:flex;flex-direction:column;gap:4px}
.settable{padding:2px 12px 6px}
.srow{display:grid;grid-template-columns:30px minmax(0,1fr) 70px 64px 40px;gap:6px;align-items:center;padding:4px 0}
.srow.h{font-size:11px;font-weight:600;color:var(--label2);text-transform:uppercase;letter-spacing:.03em;padding-bottom:0}
.srow .n{font-weight:700;text-align:center;color:var(--label2)}
.srow .prev{font-size:13px;color:var(--label2);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.srow input{background:var(--cell2);border:0;border-radius:8px;padding:8px 4px;text-align:center;width:100%;min-width:0;font-weight:600;outline:none;font-variant-numeric:tabular-nums}
.srow input:focus{box-shadow:inset 0 0 0 2px var(--tint)}
.srow.done input{background:color-mix(in srgb,var(--green) 18%,transparent)}
.okbtn{width:38px;height:34px;border-radius:9px;border:0;background:var(--fill);cursor:pointer;display:flex;align-items:center;justify-content:center;flex:none}
.okbtn svg{width:18px;height:18px;stroke:var(--label3);fill:none;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.okbtn.on{background:var(--green)}.okbtn.on svg{stroke:#fff}
.exactions{display:flex;gap:18px;padding:4px 16px 12px;flex-wrap:wrap}
.exactions button{border:0;background:none;color:var(--tint);font-size:15px;cursor:pointer;padding:0}
.coach{margin:0 12px 12px;padding:10px 12px;border-radius:10px;background:color-mix(in srgb,var(--indigo) 12%,transparent);font-size:14px;line-height:1.45;display:flex;gap:8px}
.bigpics{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.bigpics img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;background:#fff;display:block}
#restbar{position:fixed;left:0;right:0;bottom:calc(58px + env(safe-area-inset-bottom,0px));z-index:19;padding:0 max(10px,env(safe-area-inset-right,0px)) 0 max(10px,env(safe-area-inset-left,0px))}
#restbar .in{max-width:600px;margin:0 auto 8px;background:var(--bar);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border-radius:16px;box-shadow:0 8px 30px rgba(0,0,0,.2);padding:10px 12px;display:flex;align-items:center;gap:8px}
#restbar .t{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums;min-width:62px;letter-spacing:-.02em}
#restbar .l{flex:1;min-width:0;font-size:13px;color:var(--label2)}
#restbar .l div:first-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#restbar .bar2{height:4px;background:var(--fill);border-radius:2px;margin-top:5px;overflow:hidden}#restbar .bar2 i{display:block;height:100%;background:var(--tint)}
#restbar button{border:0;background:var(--fill);border-radius:8px;height:34px;padding:0 9px;font-weight:600;cursor:pointer;font-size:14px;color:var(--label)}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
})();
