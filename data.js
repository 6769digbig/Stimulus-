// Local-first storage with background sync to Supabase.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const supa = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const STORE = "v2_workouts"; // separate from the old app's records
const table = () => supa.from("app_records");
let userId;
export const setUser = (id) => { userId = id; };
const key = () => `stimulus2.${userId}`;
export const all = () => { try { return JSON.parse(localStorage.getItem(key())) || {}; } catch { return {}; } };
const write = (map) => localStorage.setItem(key(), JSON.stringify(map));

export function save(workout) {
  workout.updatedAt = new Date().toISOString();
  write({ ...all(), [workout.id]: { ...workout, dirty: true } });
  sync();
}

async function run() {
  const dirty = Object.values(all()).filter((w) => w.dirty);
  if (dirty.length) {
    const rows = dirty.map(({ dirty: _, ...w }) => ({ user_id: userId, store: STORE, record_id: w.id, data: w }));
    const { error } = await table().upsert(rows, { onConflict: "user_id,store,record_id" });
    if (error) throw error;
    const map = all();
    for (const w of dirty) if (map[w.id].updatedAt === w.updatedAt) delete map[w.id].dirty;
    write(map);
  }
  const { data, error } = await table().select("data").eq("user_id", userId).eq("store", STORE);
  if (error) throw error;
  const map = all();
  for (const { data: w } of data) if (!map[w.id] || w.updatedAt > map[w.id].updatedAt) map[w.id] = w;
  write(map);
}

let queue = Promise.resolve("");
// Resolves to "" on success, or a message to show the user.
export const sync = () => (queue = queue.then(run).then(() => "", (e) => `Saved on this phone, not synced: ${e.message}`));
addEventListener("online", sync);

// Steps from the old app's manual log and from phone sync.
export async function steps() {
  const { data, error } = await table().select("data").eq("user_id", userId).eq("store", "kv").in("record_id", ["stepLog", "stepSync"]);
  if (error) throw error;
  const days = { ...data.find((r) => r.data.days)?.data.days };
  for (const e of data.find((r) => r.data.list)?.data.list || []) days[e.date] = e.steps;
  return days;
}

export async function stepSyncDetails() {
  const tokens = () => supa.from("step_sync_tokens");
  let { data, error } = await tokens().select("token").maybeSingle();
  if (!error && !data) ({ data, error } = await tokens().insert({ user_id: userId }).select("token").single());
  if (error) throw error;
  return `URL: ${SUPABASE_URL}/rest/v1/rpc/sync_steps\n\napikey: ${SUPABASE_ANON_KEY}\n\np_token: ${data.token}`;
}
