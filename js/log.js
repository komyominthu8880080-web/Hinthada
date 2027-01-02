export function reportError(message, extra = {}) {
  const payload = {
    message: String(message || "error").slice(0, 500),
    href: location.href,
    ts: Date.now(),
    ...extra
  };
  fetch("/api/log", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  }).catch(() => {});
}

export function installErrorLogging() {
  window.addEventListener("error", (event) => {
    reportError(event.message, { src: event.filename, line: event.lineno });
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason?.message || String(event.reason || "rejection");
    reportError(reason, { type: "promise" });
  });
}
