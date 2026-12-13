#!/usr/bin/env node
/**
 * One-shot Firebase backend setup for online play.
 *
 *   npx firebase-tools login          # once, opens a browser
 *   node scripts/setup-online.mjs [project-id]
 *
 * Idempotent: re-running skips anything that already exists. It:
 *   1. creates the Firebase project (free Spark plan) if missing,
 *   2. registers a web app and writes its config to .env,
 *   3. deploys Firestore (enabling the API and creating the database in the
 *      location set in firebase.json on first run), firestore.rules, the
 *      index config and anonymous auth,
 *   4. sets the four VITE_FIREBASE_* GitHub Actions secrets if `gh` is
 *      logged in (otherwise prints them for you to paste).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const projectId = process.argv[2] ?? "versus-1be4c";
const APP_NAME = "Versus Web";

function firebase(args, { json = true, allowFail = false } = {}) {
  const res = spawnSync(
    "npx",
    ["-y", "firebase-tools@latest", ...args, ...(json ? ["--json"] : []), "--non-interactive"],
    { cwd: root, encoding: "utf8", stdio: json ? ["ignore", "pipe", "pipe"] : "inherit" },
  );
  if (!json) {
    if (res.status !== 0 && !allowFail) throw new Error(`firebase ${args.join(" ")} failed`);
    return null;
  }
  let out;
  try {
    out = JSON.parse(res.stdout);
  } catch {
    out = { status: "error", error: res.stdout || res.stderr };
  }
  if (out.status !== "success" && !allowFail) {
    throw new Error(`firebase ${args.join(" ")} failed:\n${out.error ?? res.stderr}`);
  }
  return out;
}

const step = (msg) => console.log(`\n▸ ${msg}`);

// 1. Project
step(`Project ${projectId}`);
const projects = firebase(["projects:list"]).result ?? [];
if (projects.some((p) => p.projectId === projectId)) {
  console.log("  exists");
} else {
  // Either a brand-new project, or a Cloud project from an earlier run that
  // never got Firebase added (addFirebase 403s until the account has
  // accepted the Firebase terms in the console).
  const created = firebase(["projects:create", projectId, "--display-name", "Versus"], {
    allowFail: true,
  });
  const added =
    created.status === "success" ||
    firebase(["projects:addfirebase", projectId], { allowFail: true }).status === "success";
  if (!added) {
    console.error(
      `\n✖ Couldn't add Firebase to "${projectId}". If this Google account has never used\n` +
        "  Firebase, open https://console.firebase.google.com, choose Create a project →\n" +
        `  "Add Firebase to Google Cloud project", pick ${projectId}, accept the terms,\n` +
        "  then re-run this script.",
    );
    process.exit(1);
  }
  console.log("  created");
}
writeFileSync(
  resolve(root, ".firebaserc"),
  JSON.stringify({ projects: { default: projectId } }, null, 2) + "\n",
);

// 2. Web app + config
step("Web app");
const apps = firebase(["apps:list", "WEB", "--project", projectId]).result ?? [];
let app = apps.find((a) => a.displayName === APP_NAME) ?? apps[0];
if (app) {
  console.log(`  exists (${app.appId})`);
} else {
  app = firebase(["apps:create", "WEB", APP_NAME, "--project", projectId]).result;
  console.log(`  created (${app.appId})`);
}
const sdk = firebase(["apps:sdkconfig", "WEB", app.appId, "--project", projectId]).result;
const cfg = sdk.sdkConfig ?? sdk;
const env = {
  VITE_FIREBASE_API_KEY: cfg.apiKey,
  VITE_FIREBASE_AUTH_DOMAIN: cfg.authDomain,
  VITE_FIREBASE_PROJECT_ID: cfg.projectId,
  VITE_FIREBASE_APP_ID: cfg.appId,
};
writeFileSync(
  resolve(root, ".env"),
  "# Written by scripts/setup-online.mjs — Firebase web config (public identifiers).\n" +
    Object.entries(env)
      .map(([k, v]) => `${k}=${v}`)
      .join("\n") +
    "\n",
);
console.log("  wrote .env");

// 3. Database (created on first deploy), rules, indexes, anonymous auth
step("Deploying Firestore, rules and anonymous sign-in");
firebase(["deploy", "--only", "firestore,auth", "--project", projectId], { json: false });

// 4. GitHub Actions secrets
step("GitHub Actions secrets");
const ghOk = spawnSync("gh", ["auth", "status"], { stdio: "ignore" }).status === 0;
if (ghOk) {
  for (const [k, v] of Object.entries(env)) {
    execFileSync("gh", ["secret", "set", k, "--body", v], { cwd: root, stdio: "inherit" });
  }
  console.log("  set all four");
} else {
  console.log(
    "  gh isn't logged in. Add these at GitHub → repo → Settings → Secrets and variables → Actions:",
  );
  for (const [k, v] of Object.entries(env)) console.log(`    ${k} = ${v}`);
}

console.log("\n✓ Online play is configured. `npm run dev` now shows the Online tab.");
