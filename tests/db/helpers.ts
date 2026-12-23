import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";

/**
 * Minimal stand-in for what Supabase provides. It reproduces Supabase's
 * permissive default grants, so the tests prove the migrations remove them.
 */
const SUPABASE_SHIM = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
`;

async function migrate() {
  const db = new PGlite();
  await db.exec(SUPABASE_SHIM);
  const dir = path.resolve(import.meta.dirname, "../../supabase/migrations");
  for (const file of readdirSync(dir).sort()) {
    await db.exec(readFileSync(path.join(dir, file), "utf8"));
  }
  return db;
}

let template: Promise<PGlite> | undefined;

/** A fresh, isolated copy of a database with the real migrations applied. */
export async function createDatabase() {
  template ??= migrate();
  return (await (await template).clone()) as PGlite;
}

type Role = "anon" | "authenticated" | "service_role";

async function run<T>(db: PGlite, role: Role, uid: string, fn: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
    await tx.exec(`set local role ${role}`);
    return fn(tx);
  });
}

export const asUser = <T>(db: PGlite, uid: string, fn: (tx: Transaction) => Promise<T>) =>
  run(db, "authenticated", uid, fn);
export const asAnon = <T>(db: PGlite, fn: (tx: Transaction) => Promise<T>) => run(db, "anon", "", fn);
export const asService = <T>(db: PGlite, fn: (tx: Transaction) => Promise<T>) => run(db, "service_role", "", fn);

export async function createUser(
  db: PGlite,
  name: string,
  role: "homeowner" | "board_member" | "super_admin" | null,
  options: { status?: "active" | "deactivated"; propertyId?: string } = {},
) {
  const email = `${name.toLowerCase()}@example.test`;
  const { rows } = await db.query<{ id: string }>("insert into auth.users (email) values ($1) returning id", [email]);
  const id = rows[0].id;
  if (role) {
    const status = options.status ?? "active";
    await db.query(
      `insert into public.profiles (id, full_name, email, role, status, deactivated_at, property_id)
       values ($1, $2, $3, $4, $5::public.account_status, case when $5 = 'deactivated' then now() end, $6)`,
      [id, name, email, role, status, options.propertyId ?? null],
    );
  }
  return id;
}

export const hash = (char: string) => char.repeat(64);
