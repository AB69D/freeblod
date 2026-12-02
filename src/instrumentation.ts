/** Server start-e ekbar: notun table/column auto-migrate (shudhu Node runtime-e). */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { migrate } = await import("./instrumentation-node");
    await migrate();
  }
}

/** Server error hook: structured log + optional webhook alert (Slack/Discord/etc). */
export async function onRequestError(
  err: unknown,
  request: { path: string; method: string },
  context: { routePath?: string }
) {
  const e = err as Error & { digest?: string };
  console.error(
    JSON.stringify({
      level: "error",
      message: e?.message,
      stack: e?.stack,
      digest: e?.digest,
      path: request.path,
      method: request.method,
      route: context?.routePath,
      at: new Date().toISOString(),
    })
  );
  const url = process.env.ERROR_WEBHOOK_URL;
  if (url) {
    try {
      await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: `🚨 Free Blood Bank error: ${request.method} ${request.path} — ${e?.message}` }),
      });
    } catch {
      /* ignore alert failures */
    }
  }
}
