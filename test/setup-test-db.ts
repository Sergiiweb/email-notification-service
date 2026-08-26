import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

loadDotEnvFile();

const databaseUrlTest = process.env.DATABASE_URL_TEST;

if (!databaseUrlTest) {
  console.warn(
    "DATABASE_URL_TEST is not set. E2E tests will use DATABASE_URL.",
  );
  process.exit(0);
}

const prismaCommand = resolve(
  process.cwd(),
  "node_modules",
  ".bin",
  process.platform === "win32" ? "prisma.cmd" : "prisma",
);

execSync(`"${prismaCommand}" migrate deploy`, {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: databaseUrlTest,
  },
});

function loadDotEnvFile(): void {
  const envPath = resolve(process.cwd(), ".env");

  if (!existsSync(envPath)) {
    return;
  }

  const content = readFileSync(envPath, "utf8");

  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);

    if (!match) {
      continue;
    }

    const [, key, rawValue] = match;

    if (process.env[key] !== undefined) {
      continue;
    }

    process.env[key] = rawValue.replace(/^"|"$/g, "");
  }
}
