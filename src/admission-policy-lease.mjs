import {
  validateCurrentAdmission,
  policyConfigured,
} from "./admission-policy-transport.mjs";

/** Revocation stops an active runner; accepted remote effects are never replayed. */
export async function admissionLease(graph, repository, revoked, options = {}) {
  const abort = new AbortController();
  const context = { ...options, signal: abort.signal };
  await validateCurrentAdmission(graph, repository, context);
  if (!graph.admissionPolicy && !policyConfigured(options.env ?? process.env))
    return () => {};
  let closed = false,
    running = false;
  const timer = setInterval(async () => {
    if (closed || running) return;
    running = true;
    try {
      await validateCurrentAdmission(graph, repository, context);
    } catch (error) {
      if (!closed) {
        closed = true;
        clearInterval(timer);
        abort.abort();
        revoked(error);
      }
    } finally {
      running = false;
    }
  }, options.interval ?? 15_000);
  return () => {
    closed = true;
    clearInterval(timer);
    abort.abort();
  };
}
