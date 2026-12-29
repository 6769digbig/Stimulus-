import { supa, setUser, all, save, sync, steps, stepSyncDetails } from "./data.js";
import { historyOf, isStalled } from "./logic.js";

const root = document.getElementById("app");
// Builds elements with text nodes only, so typed text is never run as HTML.
function h(tag, props = {}, ...kids) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids.flat().filter((k) => k || k === 0));
  return el;
}
let screen;
const show = (name, ...kids) => { screen = name; root.replaceChildren(...kids.flat().filter(Boolean)); };
const workouts = () => Object.values(all()).filter((w) => !w.deleted);
const summary = (e) => e.sets.filter((s) => s.done).map((s) => `${s.weight ?? 0}×${s.reps ?? 0}`).join(", ");

function login() {
  const email = h("input", { type: "email", placeholder: "Email", autocomplete: "email" });
  const pass = h("input", { type: "password", placeholder: "Password", autocomplete: "current-password" });
  const msg = h("p", { className: "warn" });
  const signIn = async () => {
    const { error } = await supa.auth.signInWithPassword({ email: email.value, password: pass.value });
    if (error) msg.textContent = error.message; else boot();
  };
  const signUp = async () => {
    const { data, error } = await supa.auth.signUp({ email: email.value, password: pass.value });
    if (error) msg.textContent = error.message;
    else if (data.session) boot();
    else msg.textContent = "Check your email to confirm, then come back and sign in.";
  };
  show("login", h("h1", {}, "Stimulus"), email, pass, h("button", { className: "wide", onclick: signIn }, "Sign in"), h("button", { className: "wide", onclick: signUp }, "Create account"), msg);
}

function home(status = "") {
  const list = workouts();
  const open = list.find((w) => !w.finishedAt);
  const done = list.filter((w) => w.finishedAt).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  const stepsLine = h("p", { className: "card dim" }, "Steps: no data yet");
  const start = () => workout(open || { id: crypto.randomUUID(), startedAt: new Date().toISOString(), notes: "", exercises: [] });
  const setup = h("textarea", { className: "wide", rows: 8, readOnly: true, hidden: true });
  const connect = async () => {
    setup.value = await stepSyncDetails().catch((e) => `Couldn't connect: ${e.message}`);
    setup.hidden = false;
  };
  show("home",
    h("h1", {}, "Stimulus"),
    status && h("p", { className: "warn" }, status),
    h("button", { className: "wide", onclick: start }, open ? "Resume workout" : "Start workout"),
    stepsLine,
    h("button", { className: "wide", onclick: connect }, "Sync steps from my phone"),
    setup,
    h("h2", {}, "History"),
    done.map((w) => h("div", { className: "card" },
      h("strong", {}, new Date(w.finishedAt).toLocaleDateString()),
      w.exercises.filter((e) => summary(e)).map((e) => h("div", {}, `${e.name}: ${summary(e)}`, e.note && h("div", { className: "dim" }, e.note))),
      w.notes && h("p", { className: "dim" }, w.notes),
      h("button", { onclick: () => { if (confirm("Delete this workout?")) { save({ ...w, deleted: true }); home(); } } }, "Delete"))));
  steps().then((days) => {
    const recent = Object.keys(days).sort().slice(-7);
    if (!recent.length) return;
    const avg = Math.round(recent.reduce((sum, d) => sum + Number(days[d]), 0) / recent.length);
    stepsLine.textContent = `Steps: ${avg.toLocaleString()} a day (last ${recent.length} logged)`;
  }).catch(() => {});
}

function workout(w) {
  const keep = () => save(w);
  const redraw = () => { keep(); workout(w); };
  const past = workouts();
  const num = (set, field, label) => h("input", {
    type: "number", inputMode: "decimal", min: 0, placeholder: label, value: set[field] ?? "",
    onchange: (e) => { set[field] = e.target.value === "" ? null : Number(e.target.value); keep(); },
  });
  const note = (obj, field, label) => h("input", { className: "wide", placeholder: label, value: obj[field] || "", onchange: (e) => { obj[field] = e.target.value; keep(); } });

  const card = (ex) => {
    const history = historyOf(past, ex.name);
    const add = () => {
      const from = ex.sets.at(-1) || history[0]?.sets.find((s) => s.done);
      ex.sets.push({ weight: from?.weight ?? null, reps: from?.reps ?? null, rir: null, done: false });
      redraw();
    };
    return h("div", { className: "card" },
      h("strong", {}, ex.name),
      history[0] && h("div", { className: "dim" }, `Last time: ${summary(history[0])}`),
      isStalled(history) && h("div", { className: "warn" }, "No progress in 2 sessions. Consider a lighter week."),
      ex.sets.map((s) => h("div", { className: "set" }, num(s, "weight", "Weight"), num(s, "reps", "Reps"), num(s, "rir", "RIR"),
        h("input", { type: "checkbox", ariaLabel: "Set done", checked: s.done, onchange: (e) => { s.done = e.target.checked; keep(); } }))),
      h("button", { onclick: add }, "+ Set"),
      note(ex, "note", "Note for this exercise"));
  };

  const name = h("input", { className: "wide", placeholder: "Exercise name" });
  name.setAttribute("list", "names");
  const names = [...new Set(past.flatMap((x) => x.exercises.map((e) => e.name)))];
  const addExercise = () => {
    if (!name.value.trim()) return;
    w.exercises.push({ name: name.value.trim(), note: "", sets: [] });
    redraw();
  };
  show("workout",
    h("button", { onclick: () => home() }, "‹ Home"),
    w.exercises.map(card),
    name, h("datalist", { id: "names" }, names.map((n) => h("option", { value: n }))),
    h("button", { className: "wide", onclick: addExercise }, "Add exercise"),
    note(w, "notes", "Workout note"),
    h("button", { className: "wide", onclick: () => { w.finishedAt = new Date().toISOString(); keep(); home(); } }, "Finish workout"));
}

async function boot() {
  const { data: { session } } = await supa.auth.getSession();
  if (!session) return login();
  setUser(session.user.id);
  home();
  const status = await sync();
  if (screen === "home") home(status);
}
navigator.serviceWorker?.register("./service-worker.js");
boot();
