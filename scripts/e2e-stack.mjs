/**
 * Runs a throwaway local Supabase for the full browser and database tests.
 *
 *   node scripts/e2e-stack.mjs start   build it from every migration and start it
 *   node scripts/e2e-stack.mjs stop    stop it and delete its data
 *
 * It has its own project name, ports and folder (.e2e/), so it never touches
 * another local Supabase project or the hosted database.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const PROJECT_ID = "wonder-wardrobe-e2e";
const WORKDIR = join(import.meta.dirname, "..", ".e2e");
const API_PORT = 56421;
const DB_PORT = 56422;
const SHADOW_PORT = 56420;
const UNUSED_SERVICES = [
  "realtime",
  "imgproxy",
  "mailpit",
  "postgres-meta",
  "studio",
  "edge-runtime",
  "logflare",
  "vector",
  "supavisor",
];

const CONFIG = `project_id = "${PROJECT_ID}"

[api]
port = ${API_PORT}

[db]
port = ${DB_PORT}
shadow_port = ${SHADOW_PORT}

[auth.email]
enable_confirmations = false

[auth.rate_limit]
sign_in_sign_ups = 1000
token_refresh = 1000
`;

// The migrations schedule jobs that call the hosted site, which a test database
// must never do. The photo bucket was made in the dashboard, so no migration has it.
const TEST_SETUP_SQL = `SELECT cron.unschedule(jobid) FROM cron.job;

INSERT INTO storage.buckets (id, name, public)
VALUES ('shop-images', 'shop-images', true)
ON CONFLICT (id) DO NOTHING;
`;

// A SUPABASE_PROJECT_ID in the shell or in .env overrides config.toml, which would
// point these commands, including the one that deletes data, at another project.
const cliEnv = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith("SUPABASE_")),
  ),
  SUPABASE_PROJECT_ID: PROJECT_ID,
};

function supabase(args, options = {}) {
  return execFileSync("supabase", [...args, "--workdir", WORKDIR], {
    encoding: "utf8",
    env: cliEnv,
    stdio: "inherit",
    ...options,
  });
}

/** Both migration folders in the order the hosted database got them, then the test setup. */
function writeProject() {
  const migrationsDir = join(WORKDIR, "supabase", "migrations");
  rmSync(migrationsDir, { recursive: true, force: true });
  mkdirSync(migrationsDir, { recursive: true });
  writeFileSync(join(WORKDIR, "supabase", "config.toml"), CONFIG);

  const root = join(import.meta.dirname, "..");
  const sqlFiles = (dir) =>
    readdirSync(join(root, dir))
      .filter((name) => name.endsWith(".sql"))
      .sort();

  for (const name of sqlFiles("supabase/migrations")) {
    copyFileSync(join(root, "supabase/migrations", name), join(migrationsDir, name));
  }
  for (const name of sqlFiles("drizzle/migrations")) {
    copyFileSync(join(root, "drizzle/migrations", name), join(migrationsDir, `2099010100${name}`));
  }
  writeFileSync(join(migrationsDir, "20990102000000_test_setup.sql"), TEST_SETUP_SQL);
}

/** Address and keys of the running stack. The keys only work on this machine. */
export function stackSettings() {
  const output = supabase(["status", "-o", "json"], { stdio: ["ignore", "pipe", "ignore"] });
  const status = JSON.parse(output.slice(output.indexOf("{")));
  return {
    apiUrl: status.API_URL,
    publishableKey: status.PUBLISHABLE_KEY ?? status.ANON_KEY,
    serviceRoleKey: status.SERVICE_ROLE_KEY,
  };
}

/** Throws unless the running database is the throwaway one. */
function assertOwnDatabase() {
  const names = execFileSync("docker", ["ps", "--format", "{{.Names}}"], { encoding: "utf8" });
  if (!names.split("\n").includes(`supabase_db_${PROJECT_ID}`)) {
    throw new Error(`supabase_db_${PROJECT_ID} is not running; another project may have started.`);
  }
}

function main(command) {
  if (command === "start") {
    writeProject();
    supabase(["start", "-x", UNUSED_SERVICES.join(",")], {
      stdio: ["ignore", "ignore", "inherit"],
    });
    assertOwnDatabase();
    console.log(`Test Supabase is running at ${stackSettings().apiUrl}`);
  } else if (command === "stop") {
    assertOwnDatabase();
    supabase(["stop", "--no-backup"]);
  } else {
    console.error("Usage: node scripts/e2e-stack.mjs start|stop");
    process.exit(1);
  }
}

if (process.argv[1] === import.meta.filename) main(process.argv[2]);
