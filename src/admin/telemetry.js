/**
 * Re-Sync Admin In-Process Telemetry & Counters
 * Passive, bounded in-memory monitoring for runner, AI, and error logs.
 */

const runnerCounters = {
  totalRuns: 0,
  timeouts: 0,
  truncations: 0,
  compileFailures: 0,
  spawnFailures: 0,
  startedAt: Date.now(),
};

const aiCounters = {
  requests: 0,
  successes: 0,
  failures: 0,
  timeouts: 0,
  rateLimits: 0,
  latencies: [],
  startedAt: Date.now(),
};

const MAX_ERRORS = 100;
const errorRingBuffer = [];

function recordRunnerEvent(type) {
  runnerCounters.totalRuns++;
  if (type && type !== "totalRuns" && runnerCounters[type] !== undefined) {
    runnerCounters[type]++;
  }
}

function recordAiEvent(type, latencyMs = null) {
  if (aiCounters[type] !== undefined) {
    aiCounters[type]++;
  }
  aiCounters.requests++;
  if (typeof latencyMs === "number" && latencyMs >= 0) {
    aiCounters.latencies.push(latencyMs);
    if (aiCounters.latencies.length > 500) {
      aiCounters.latencies.shift();
    }
  }
}

function recordOperationalError({ code, route, message, requestId }) {
  const entry = {
    timestamp: new Date().toISOString(),
    code: String(code || "UNKNOWN_ERROR"),
    route: String(route || "unknown"),
    message: String(message || "").slice(0, 300),
    requestId: String(requestId || ""),
  };
  errorRingBuffer.push(entry);
  if (errorRingBuffer.length > MAX_ERRORS) {
    errorRingBuffer.shift();
  }
}

function getPercentile(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(Math.floor((p / 100) * sorted.length), sorted.length - 1);
  return sorted[idx];
}

function getTelemetrySummary() {
  const p50 = getPercentile(aiCounters.latencies, 50);
  const p95 = getPercentile(aiCounters.latencies, 95);

  return {
    runner: {
      ...runnerCounters,
      uptimeSeconds: Math.floor((Date.now() - runnerCounters.startedAt) / 1000),
      lastResetAt: new Date(runnerCounters.startedAt).toISOString(),
      scope: "this node only",
    },
    ai: {
      requests: aiCounters.requests,
      successes: aiCounters.successes,
      failures: aiCounters.failures,
      timeouts: aiCounters.timeouts,
      rateLimits: aiCounters.rateLimits,
      p50LatencyMs: p50,
      p95LatencyMs: p95,
      uptimeSeconds: Math.floor((Date.now() - aiCounters.startedAt) / 1000),
      lastResetAt: new Date(aiCounters.startedAt).toISOString(),
      scope: "this node only",
    },
    recentErrors: [...errorRingBuffer].reverse(),
  };
}

module.exports = {
  recordRunnerEvent,
  recordAiEvent,
  recordOperationalError,
  getTelemetrySummary,
  runnerCounters,
  aiCounters,
  errorRingBuffer,
};
