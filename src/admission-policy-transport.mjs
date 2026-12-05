import {
  admissionPolicyUrl,
  parseAdmissionPolicy,
  effectiveOperatorPolicy,
  operatorAllows,
  sourceReadiness,
} from "./admission-policy.mjs";

let cachedToken;
const deadline = (options) =>
  AbortSignal.any([
    AbortSignal.timeout(20_000),
    ...(options.signal ? [options.signal] : []),
  ]);
async function jsonResponse(response, limit = 1_048_576) {
  if (
    !response.ok ||
    response.redirected ||
    Number(response.headers.get("content-length") ?? 0) > limit
  )
    throw Error("Admission service unavailable");
  const reader = response.body?.getReader();
  if (!reader) throw Error("Admission response is empty");
  const chunks = [];
  let bytes = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > limit) throw Error("Admission response exceeds its bound");
      chunks.push(next.value);
    }
  } finally {
    await reader.cancel();
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
export function policyConfigured(env = process.env) {
  if (!env.LAPIS_AUTOMATION_POLICY_URL) return false;
  if (env.LAPIS_AUTOMATION_POLICY_URL !== admissionPolicyUrl)
    throw Error("Unexpected admission policy endpoint");
  return true;
}
async function identity(options = {}) {
  const { env = process.env, fetcher = fetch, now = Date.now } = options;
  if (
    cachedToken?.request === env.ACTIONS_ID_TOKEN_REQUEST_URL &&
    cachedToken.expires > now() + 30_000
  )
    return cachedToken.value;
  const url = new URL(
    env.ACTIONS_ID_TOKEN_REQUEST_URL ?? "https://invalid.invalid",
  );
  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".actions.githubusercontent.com") ||
    url.username ||
    url.password ||
    !env.ACTIONS_ID_TOKEN_REQUEST_TOKEN ||
    env.GITHUB_REPOSITORY !== "lapismd/dependency-automation" ||
    env.GITHUB_REF !== "refs/heads/main"
  )
    throw Error("Trusted main GitHub Actions OIDC is required");
  url.searchParams.set("audience", admissionPolicyUrl);
  const response = await fetcher(url.href, {
    headers: { authorization: `Bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` },
    redirect: "error",
    signal: deadline(options),
  });
  const data = await jsonResponse(response, 32_768);
  if (
    typeof data.value !== "string" ||
    data.value.length > 16_384 ||
    !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(data.value)
  )
    throw Error("Invalid Actions identity response");
  const expires = Math.min(
    now() + 240_000,
    Number(
      JSON.parse(
        Buffer.from(data.value.split(".")[1], "base64url").toString("utf8"),
      ).exp,
    ) * 1000,
  );
  cachedToken = {
    request: env.ACTIONS_ID_TOKEN_REQUEST_URL,
    value: data.value,
    expires,
  };
  return data.value;
}
export async function loadAdmissionPolicy(options = {}) {
  const env = options.env ?? process.env;
  if (!policyConfigured(env)) return null;
  try {
    const token = await identity(options);
    const response = await (options.fetcher ?? fetch)(admissionPolicyUrl, {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: deadline(options),
    });
    return parseAdmissionPolicy(await jsonResponse(response), {
      now: (options.now ?? Date.now)(),
    });
  } catch {
    throw Error(
      "Database admission policy unavailable; hold new writes and retry inventory",
    );
  }
}
export async function validateCurrentAdmission(
  graph,
  repository,
  options = {},
) {
  const stored = graph.admissionPolicy;
  if (!policyConfigured(options.env ?? process.env) && !stored) return;
  if (!stored || stored.unavailable)
    throw Error("Database admission was not qualified in this plan");
  const previous = parseAdmissionPolicy(stored, { freshness: false });
  const current = await loadAdmissionPolicy(options);
  if (
    !current ||
    current.revision !== previous.revision ||
    current.digest !== previous.digest
  )
    throw Error(
      "Database admission policy changed; re-inventory before writing",
    );
  if (repository) {
    const policy = effectiveOperatorPolicy(
      { admissionPolicy: current },
      repository,
    );
    const node = graph.waveAdmission?.nodes.find(
      (n) => n.repository === repository,
    );
    if (
      (policy && !policy.enabled) ||
      node?.admittedUpdates.some((u) => !operatorAllows(policy, u.name))
    )
      throw Error("Operator policy no longer admits this target");
  }
}
export async function reportAdmission(graph, options = {}) {
  if (!graph.admissionPolicy || !policyConfigured(options.env ?? process.env))
    return;
  await validateCurrentAdmission(graph, null, options);
  const token = await identity(options);
  const value = {
    revision: graph.admissionPolicy.revision,
    digest: graph.admissionPolicy.digest,
    repositories: sourceReadiness(graph),
  };
  const response = await (options.fetcher ?? fetch)(
    admissionPolicyUrl.replace(/\/policy$/, "/applied"),
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(value),
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    },
  );
  if ((await jsonResponse(response)).recorded !== true)
    throw Error("Admission observation was not recorded");
}
