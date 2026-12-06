// Starts `next dev` with the local demo backend (sample data, no account, nothing sent to Supabase).
// Development only: production builds never include demo mode.
import { spawn } from "node:child_process";

const child = spawn("npx", ["next", "dev", "--port", process.env.PORT ?? "3100"], {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, NEXT_PUBLIC_DEMO: "1" },
});
child.on("exit", (code) => process.exit(code ?? 0));
