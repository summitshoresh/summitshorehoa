// Creates the first super admin. Run once: npm run create-admin
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local first.");
  process.exit(1);
}
if (!process.stdin.isTTY) {
  console.error("Run this in an interactive terminal, so the password is not recorded.");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

let muted = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});
const prompt = createInterface({ input: process.stdin, output, terminal: true });

async function askHidden(question: string) {
  process.stdout.write(question);
  muted = true;
  const answer = await prompt.question("");
  muted = false;
  process.stdout.write("\n");
  return answer;
}

async function main() {
  const existing = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "super_admin");
  if (existing.error) throw new Error(`Could not read the database. Have the migrations been applied? ${existing.error.message}`);
  if (existing.count) throw new Error("A super admin already exists. Manage roles inside the portal.");

  const fullName = (await prompt.question("Full name: ")).trim();
  const email = (await prompt.question("Email: ")).trim().toLowerCase();
  const password = await askHidden("Password (at least 12 characters, hidden): ");
  const confirm = await askHidden("Repeat password: ");
  if (!fullName || !email.includes("@")) throw new Error("A name and a valid email address are required.");
  if (password.length < 12 || Buffer.byteLength(password) > 72) throw new Error("The password must be 12 to 72 characters.");
  if (password !== confirm) throw new Error("The passwords do not match.");

  const created = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const result = await supabase.rpc("bootstrap_super_admin", { p_user_id: created.data.user.id, p_full_name: fullName });
  if (result.error) {
    await supabase.auth.admin.deleteUser(created.data.user.id);
    throw new Error(result.error.message);
  }
  console.log("Super admin created. You can now sign in.");
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prompt.close());
