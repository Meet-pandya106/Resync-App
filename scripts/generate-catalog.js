/**
 * Re-Sync Catalog Generator Script
 * Generates the full 24 canonical challenge packages across 4 difficulty tiers:
 * Beginner (6), Intermediate (6), Advanced (6), Expert (6).
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "src", "challenges");

const CHALLENGES_SPEC = [
  // ==========================================
  // BEGINNER (6)
  // ==========================================
  {
    tier: "beginner",
    id: "beg-log-normalizer",
    title: "Log Stream Normalizer",
    difficultyRating: 1.4,
    estimatedEffort: "~20m",
    summary: "Parse semi-structured log lines, normalize levels, and extract clean ISO timestamps.",
    domainTags: ["parsing", "string-manipulation", "data-sanitization"],
    entryPoint: "normalize_log_record",
    starterFile: "starter.py",
    taskStatement: "Implement `normalize_log_record(raw_log)` to parse raw log strings in format `[LEVEL] YYYY-MM-DDTHH:MM:SS - message` or JSON string `{\"level\": \"...\", \"timestamp\": \"...\", \"msg\": \"...\"}`. Return a dictionary `{\"level\": LEVEL_UPPERCASE, \"timestamp\": ISO_STRING, \"message\": CLEAN_MSG}`. If malformed, missing required fields, or containing control characters (< 32 except newline), return `None`.",
    learningObjectives: [
      "Handle multiple input formats safely without crashing",
      "Sanitize control characters from log streams",
      "Return structured dictionaries with normalized uppercase severity levels"
    ],
    requirements: [
      "Parse standard line format: [LEVEL] TIMESTAMP - message",
      "Parse JSON format if line starts with {",
      "Normalize level to uppercase (e.g. 'info' -> 'INFO')",
      "Strip control characters from message",
      "Return None for invalid formats, missing fields, or empty strings"
    ],
    hints: [
      "Check if the raw string starts with '{' to decide between JSON parsing and split parsing.",
      "Validate that timestamp contains an ISO representation with date and time.",
      "Reject characters with ord(c) < 32 except space when cleaning the message."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 60,
    tests: [
      {
        name: "Standard Plaintext Log Record",
        inputs: ["[info] 2026-10-15T12:00:00 - Database connection established"],
        expected: { level: "INFO", timestamp: "2026-10-15T12:00:00", message: "Database connection established" },
        isHidden: false
      },
      {
        name: "JSON Formatted Telemetry Line",
        inputs: ["{\"level\": \"warn\", \"timestamp\": \"2026-10-15T12:01:30\", \"msg\": \"High latency detected\"}"],
        expected: { level: "WARN", timestamp: "2026-10-15T12:01:30", message: "High latency detected" },
        isHidden: false
      },
      {
        name: "Control Character Stripping Invariant",
        inputs: ["[error] 2026-10-15T12:05:00 - Memory overflow\u0007\u0000detected"],
        expected: { level: "ERROR", timestamp: "2026-10-15T12:05:00", message: "Memory overflowdetected" },
        isHidden: false
      },
      {
        name: "Malformed Corrupted String Handling",
        inputs: ["random invalid telemetry garbage without timestamp"],
        expected: null,
        isHidden: true
      },
      {
        name: "Empty or Non-String Input Handling",
        inputs: [""],
        expected: null,
        isHidden: true
      }
    ],
    starterCode: `import json
import re

def normalize_log_record(raw_log):
    """
    Parses a raw log string and returns a normalized dictionary:
      {
        "level": str (uppercase),
        "timestamp": str (ISO format),
        "message": str (sanitized)
      }
    Returns None if malformed, missing fields, or empty.
    """
    if not isinstance(raw_log, str) or not raw_log.strip():
        return None

    # TODO: Implement parsing and sanitization logic
    pass
`
  },
  {
    tier: "beginner",
    id: "beg-inventory-reconciler",
    title: "Inventory Delta Reconciler",
    difficultyRating: 1.6,
    estimatedEffort: "~20m",
    summary: "Process a sequence of inventory delta operations, enforcing non-negative stock invariants.",
    domainTags: ["data-structures", "invariants", "validation"],
    entryPoint: "reconcile_inventory",
    starterFile: "starter.py",
    taskStatement: "Implement `reconcile_inventory(initial_stock, operations)` where `initial_stock` is a dict of `{item_id: quantity}` and `operations` is a list of dicts `[{\"op\": \"ADD\"|\"REMOVE\", \"item\": item_id, \"qty\": int}]`. Apply all valid operations in sequence. An operation MUST be rejected if `qty <= 0` or if `REMOVE` would reduce an item's stock below 0. Return a dict `{\"final_stock\": {...}, \"applied\": int, \"rejected\": int}`.",
    learningObjectives: [
      "Enforce domain invariants (stock >= 0)",
      "Process ordered delta transactions deterministically",
      "Track and report operational success and rejection statistics"
    ],
    requirements: [
      "Verify quantity is a positive integer > 0",
      "ADD increases item stock (creating item if it did not exist)",
      "REMOVE decreases item stock only if current stock >= requested qty; otherwise reject",
      "Reject operations with unknown op types or negative/zero qty",
      "Return exact structure: {\"final_stock\": dict, \"applied\": int, \"rejected\": int}"
    ],
    hints: [
      "Initialize final_stock as a copy of initial_stock.",
      "Check current stock with dict.get(item, 0) before executing a REMOVE.",
      "Count each rejected transaction without modifying state."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 55,
    tests: [
      {
        name: "Basic Add and Remove Sequence",
        inputs: [
          { "SKU-A": 10, "SKU-B": 5 },
          [
            { "op": "ADD", "item": "SKU-A", "qty": 5 },
            { "op": "REMOVE", "item": "SKU-B", "qty": 2 }
          ]
        ],
        expected: {
          final_stock: { "SKU-A": 15, "SKU-B": 3 },
          applied: 2,
          rejected: 0
        },
        isHidden: false
      },
      {
        name: "Reject Overdraw Invariant",
        inputs: [
          { "SKU-A": 4 },
          [
            { "op": "REMOVE", "item": "SKU-A", "qty": 10 },
            { "op": "REMOVE", "item": "SKU-A", "qty": 4 }
          ]
        ],
        expected: {
          final_stock: { "SKU-A": 0 },
          applied: 1,
          rejected: 1
        },
        isHidden: false
      },
      {
        name: "Reject Negative Quantity Invariant",
        inputs: [
          { "SKU-A": 10 },
          [
            { "op": "ADD", "item": "SKU-A", "qty": -5 },
            { "op": "REMOVE", "item": "SKU-A", "qty": 0 }
          ]
        ],
        expected: {
          final_stock: { "SKU-A": 10 },
          applied: 0,
          rejected: 2
        },
        isHidden: false
      },
      {
        name: "Unknown Operation and Missing Item Handling",
        inputs: [
          {},
          [
            { "op": "HACK", "item": "SKU-X", "qty": 5 },
            { "op": "REMOVE", "item": "SKU-NONEXISTENT", "qty": 1 }
          ]
        ],
        expected: {
          final_stock: {},
          applied: 0,
          rejected: 2
        },
        isHidden: true
      }
    ],
    starterCode: `def reconcile_inventory(initial_stock, operations):
    """
    Reconciles inventory deltas while guarding non-negative stock invariants.
    Returns:
      {
        "final_stock": dict,
        "applied": int,
        "rejected": int
      }
    """
    if not isinstance(initial_stock, dict) or not isinstance(operations, list):
        return {"final_stock": {}, "applied": 0, "rejected": 0}

    # TODO: Implement delta reconciliation
    pass
`
  },
  {
    tier: "beginner",
    id: "beg-config-validator",
    title: "Schema Configuration Validator",
    difficultyRating: 1.8,
    estimatedEffort: "~25m",
    summary: "Validate untrusted JSON configurations against strict type, range, and prototype-safety rules.",
    domainTags: ["validation", "security", "schema-checking"],
    entryPoint: "validate_config",
    starterFile: "starter.py",
    taskStatement: "Implement `validate_config(schema, config)` where `schema` specifies required fields, types ('int', 'str', 'bool'), and optional 'min'/'max' bounds. Return `(True, cleaned_config)` with default values filled in. If any required field is missing, types mismatch, bounds are violated, or prototype-pollution keys (`__proto__`, `constructor`) exist, return `(False, None)`.",
    learningObjectives: [
      "Validate nested configuration structures",
      "Defend against prototype pollution and key injection",
      "Enforce numeric boundary constraints and type coercion safety"
    ],
    requirements: [
      "Reject configs containing '__proto__' or 'constructor' keys",
      "Enforce required fields defined in schema",
      "Validate types: 'str' must be str, 'int' must be int (and not bool), 'bool' must be bool",
      "Enforce min/max for 'int' types if specified in schema",
      "Populate default value if field is missing but has 'default' in schema",
      "Return tuple (bool, dict_or_none)"
    ],
    hints: [
      "In Python, isinstance(True, int) is True! Check isinstance(val, bool) before int.",
      "Check all keys recursively or iteratively for forbidden prototype identifiers.",
      "Construct a brand-new dict for the cleaned config to avoid mutating input."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 65,
    tests: [
      {
        name: "Valid Configuration Match",
        inputs: [
          {
            "host": { "type": "str", "required": true },
            "port": { "type": "int", "required": true, "min": 1, "max": 65535 },
            "debug": { "type": "bool", "default": false }
          },
          { "host": "127.0.0.1", "port": 8080 }
        ],
        expected: [true, { "host": "127.0.0.1", "port": 8080, "debug": false }],
        isHidden: false
      },
      {
        name: "Reject Out of Bounds Port",
        inputs: [
          { "port": { "type": "int", "required": true, "min": 1, "max": 65535 } },
          { "port": 70000 }
        ],
        expected: [false, null],
        isHidden: false
      },
      {
        name: "Reject Prototype Pollution Key",
        inputs: [
          { "name": { "type": "str", "required": true } },
          { "name": "service", "__proto__": { "admin": true } }
        ],
        expected: [false, null],
        isHidden: false
      },
      {
        name: "Boolean as Integer Type Confusion",
        inputs: [
          { "timeout": { "type": "int", "required": true } },
          { "timeout": true }
        ],
        expected: [false, null],
        isHidden: true
      }
    ],
    starterCode: `def validate_config(schema, config):
    """
    Validates a config dict against schema specifications.
    Returns (True, cleaned_dict) or (False, None).
    """
    if not isinstance(schema, dict) or not isinstance(config, dict):
        return (False, None)

    # TODO: Implement schema validation & prototype safety checks
    pass
`
  },
  {
    tier: "beginner",
    id: "beg-event-counter",
    title: "Rolling Window Event Counter",
    difficultyRating: 2.0,
    estimatedEffort: "~25m",
    summary: "Count and deduplicate event telemetry within a discrete time window, filtering out-of-bounds events.",
    domainTags: ["telemetry", "time-windowing", "deduplication"],
    entryPoint: "count_events_in_window",
    starterFile: "starter.py",
    taskStatement: "Implement `count_events_in_window(events, window_start, window_end)` where `events` is a list of dicts `[{\"event_id\": str, \"timestamp\": int, \"type\": str}]`. Deduplicate events by `event_id` (keep earliest timestamp). Count only events where `window_start <= timestamp <= window_end`. Return a summary dict `{\"total\": int, \"by_type\": {type: count}}`. If inputs are invalid or window_start > window_end, return `{\"total\": 0, \"by_type\": {}}`.",
    learningObjectives: [
      "Filter time-series records within inclusive bounds",
      "Handle out-of-order events and duplicate IDs safely",
      "Aggregate group counts by category"
    ],
    requirements: [
      "Deduplicate by event_id preserving the earliest occurrence",
      "Include events with timestamp >= window_start and <= window_end",
      "Aggregate counts grouped by event 'type'",
      "Handle empty lists and invalid window bounds safely"
    ],
    hints: [
      "Use a dictionary or set keyed by event_id to filter duplicates.",
      "Sort or iterate through events to track the minimum timestamp for each event_id.",
      "Group results into a by_type tally."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 50,
    tests: [
      {
        name: "Standard Event Stream In Window",
        inputs: [
          [
            { "event_id": "e1", "timestamp": 100, "type": "AUTH" },
            { "event_id": "e2", "timestamp": 150, "type": "API" },
            { "event_id": "e3", "timestamp": 250, "type": "API" }
          ],
          100,
          200
        ],
        expected: { total: 2, by_type: { "AUTH": 1, "API": 1 } },
        isHidden: false
      },
      {
        name: "Deduplicate Duplicate Event ID",
        inputs: [
          [
            { "event_id": "e1", "timestamp": 120, "type": "AUTH" },
            { "event_id": "e1", "timestamp": 180, "type": "AUTH" }
          ],
          100,
          200
        ],
        expected: { total: 1, by_type: { "AUTH": 1 } },
        isHidden: false
      },
      {
        name: "Invalid Inverted Window Handling",
        inputs: [
          [{ "event_id": "e1", "timestamp": 150, "type": "AUTH" }],
          300,
          200
        ],
        expected: { total: 0, by_type: {} },
        isHidden: true
      }
    ],
    starterCode: `def count_events_in_window(events, window_start, window_end):
    """
    Counts and deduplicates telemetry events within [window_start, window_end].
    Returns: {"total": int, "by_type": dict}
    """
    if not isinstance(events, list) or window_start > window_end:
        return {"total": 0, "by_type": {}}

    # TODO: Implement window filtering and deduplication
    pass
`
  },
  {
    tier: "beginner",
    id: "beg-task-queue",
    title: "Priority Task Queue Processor",
    difficultyRating: 2.2,
    estimatedEffort: "~30m",
    summary: "Simulate a multi-priority task queue with retry limits and dead-letter queue routing.",
    domainTags: ["queue", "priorities", "fault-tolerance"],
    entryPoint: "process_task_queue",
    starterFile: "starter.py",
    taskStatement: "Implement `process_task_queue(tasks, max_retries)` where `tasks` is a list of dicts `[{\"id\": str, \"priority\": \"HIGH\"|\"MED\"|\"LOW\", \"fails\": int}]`. Tasks must be evaluated in priority order (HIGH first, then MED, then LOW; stable insertion order for ties). If `fails <= max_retries`, task succeeds and is appended to `completed`. If `fails > max_retries`, it routes to `dead_letter`. Return `{\"completed\": [ids...], \"dead_letter\": [ids...]}`.",
    learningObjectives: [
      "Implement priority-based scheduling",
      "Route failed tasks based on retry threshold invariants",
      "Maintain stable ordering for identical priority items"
    ],
    requirements: [
      "Order execution: HIGH (1), MED (2), LOW (3)",
      "Preserve FIFO order within the same priority level",
      "Route task to 'completed' if fails <= max_retries",
      "Route task to 'dead_letter' if fails > max_retries",
      "Return exact dictionary with list of string IDs"
    ],
    hints: [
      "Map priorities to numeric keys (e.g., {'HIGH': 0, 'MED': 1, 'LOW': 2}).",
      "Python's sorted() is stable by default.",
      "Iterate through sorted tasks and check task['fails'] <= max_retries."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 50,
    tests: [
      {
        name: "Priority Scheduling and Completion",
        inputs: [
          [
            { "id": "t1", "priority": "LOW", "fails": 0 },
            { "id": "t2", "priority": "HIGH", "fails": 1 },
            { "id": "t3", "priority": "MED", "fails": 0 }
          ],
          2
        ],
        expected: { completed: ["t2", "t3", "t1"], dead_letter: [] },
        isHidden: false
      },
      {
        name: "Dead Letter Queue Routing on Exceeded Retries",
        inputs: [
          [
            { "id": "t1", "priority": "HIGH", "fails": 4 },
            { "id": "t2", "priority": "HIGH", "fails": 1 }
          ],
          2
        ],
        expected: { completed: ["t2"], dead_letter: ["t1"] },
        isHidden: false
      },
      {
        name: "Empty Tasks and Malformed Priority Handling",
        inputs: [[], 3],
        expected: { completed: [], dead_letter: [] },
        isHidden: true
      }
    ],
    starterCode: `def process_task_queue(tasks, max_retries):
    """
    Processes tasks in priority order and handles dead-letter queue routing.
    Returns: {"completed": list, "dead_letter": list}
    """
    if not isinstance(tasks, list):
        return {"completed": [], "dead_letter": []}

    # TODO: Implement priority sorting and dead-letter routing
    pass
`
  },
  {
    tier: "beginner",
    id: "beg-csv-cleaner",
    title: "Resilient CSV Record Sanitizer",
    difficultyRating: 2.4,
    estimatedEffort: "~30m",
    summary: "Parse raw tabular CSV records, trim whitespace, coerce numerical columns, and discard corrupted rows.",
    domainTags: ["csv", "parsing", "data-cleaning"],
    entryPoint: "clean_csv_records",
    starterFile: "starter.py",
    taskStatement: "Implement `clean_csv_records(raw_rows, required_columns, numeric_columns)` where `raw_rows` is a list of comma-separated strings (first row is header). Trim whitespace from headers and values. Discard any row that has fewer columns than the header or where a required column is empty. Coerce values in `numeric_columns` to float. Return a list of cleaned row dictionaries.",
    learningObjectives: [
      "Safely parse CSV text with whitespace tolerance",
      "Discard rows violating required-column constraints",
      "Perform safe type conversion on specified numeric fields"
    ],
    requirements: [
      "First row defines the column headers",
      "Trim leading and trailing whitespace from headers and data cells",
      "Discard rows with column count mismatch",
      "Discard rows where any required column is empty or whitespace-only",
      "Convert specified numeric columns to float",
      "Return list of dicts: [{col: val, ...}, ...]"
    ],
    hints: [
      "Use str.strip() on all tokens after splitting by comma.",
      "Check required_columns existence and non-empty string content in each row.",
      "Use float(val) inside a try/except block for numeric conversions."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 55,
    tests: [
      {
        name: "Standard CSV Cleaning and Type Coercion",
        inputs: [
          [
            "id, name, score",
            "101, Alice, 94.5",
            "102, Bob, 88.0"
          ],
          ["id", "name"],
          ["score"]
        ],
        expected: [
          { "id": "101", "name": "Alice", "score": 94.5 },
          { "id": "102", "name": "Bob", "score": 88.0 }
        ],
        isHidden: false
      },
      {
        name: "Discard Row Missing Required Column",
        inputs: [
          [
            "id, name, score",
            "101,  , 90.0",
            "102, Charlie, 75.0"
          ],
          ["id", "name"],
          ["score"]
        ],
        expected: [
          { "id": "102", "name": "Charlie", "score": 75.0 }
        ],
        isHidden: false
      },
      {
        name: "Discard Row with Malformed Numeric Field",
        inputs: [
          [
            "id, name, score",
            "101, David, not_a_number"
          ],
          ["id"],
          ["score"]
        ],
        expected: [],
        isHidden: true
      }
    ],
    starterCode: `def clean_csv_records(raw_rows, required_columns, numeric_columns):
    """
    Cleans raw CSV rows and returns structured dictionaries with typed numeric values.
    Returns: list of dicts
    """
    if not isinstance(raw_rows, list) or len(raw_rows) < 2:
        return []

    # TODO: Implement CSV cleaning and type coercion
    pass
`
  },

  // ==========================================
  // INTERMEDIATE (6)
  // ==========================================
  {
    tier: "intermediate",
    id: "int-ttl-cache",
    title: "LRU Cache with Time-to-Live (TTL)",
    difficultyRating: 3.2,
    estimatedEffort: "~35m",
    summary: "Implement an in-memory key-value cache combining LRU eviction with timestamp-based TTL expiry.",
    domainTags: ["cache", "lru", "ttl", "memory-management"],
    entryPoint: "simulate_ttl_cache",
    starterFile: "starter.py",
    taskStatement: "Implement `simulate_ttl_cache(operations, max_capacity)` where operations is a list of commands: `[\"SET\", key, val, ttl_seconds, timestamp]`, `[\"GET\", key, timestamp]`, and `[\"PURGE\", timestamp]`. On GET, if item is expired (`timestamp >= set_timestamp + ttl_seconds`), return `None` and remove it; otherwise return value and mark as recently accessed. On SET, if capacity is reached after evicting expired keys, evict least recently used key. Return list of outputs corresponding to GET operations.",
    learningObjectives: [
      "Combine LRU ordering with time-based TTL invalidation",
      "Implement lazy and active cache eviction strategies",
      "Maintain consistent cache size invariants under capacity pressure"
    ],
    requirements: [
      "SET stores value with expiry = timestamp + ttl_seconds",
      "GET returns None if key does not exist or has expired",
      "GET updates access recency if key is valid",
      "SET evicts expired keys first; if still at max_capacity, evicts LRU key",
      "PURGE actively removes all keys where expiry <= timestamp",
      "Return list of results for each GET operation"
    ],
    hints: [
      "Track {key: {'val': v, 'exp': exp, 'last_accessed': ts}}.",
      "Clean expired entries before checking capacity constraints on SET.",
      "The least recently used entry has the minimum last_accessed timestamp."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 45,
    tests: [
      {
        name: "Standard Cache Set and Get Within TTL",
        inputs: [
          [
            ["SET", "user:1", "Alice", 10, 100],
            ["GET", "user:1", 105],
            ["GET", "user:1", 115]
          ],
          2
        ],
        expected: ["Alice", null],
        isHidden: false
      },
      {
        name: "LRU Eviction When Capacity Exceeded",
        inputs: [
          [
            ["SET", "k1", "v1", 100, 10],
            ["SET", "k2", "v2", 100, 11],
            ["GET", "k1", 12],
            ["SET", "k3", "v3", 100, 13],
            ["GET", "k2", 14]
          ],
          2
        ],
        expected: ["v1", null],
        isHidden: false
      },
      {
        name: "Active Purge Command Clears Expired Keys",
        inputs: [
          [
            ["SET", "k1", "v1", 5, 100],
            ["SET", "k2", "v2", 50, 100],
            ["PURGE", 106],
            ["GET", "k1", 107],
            ["GET", "k2", 107]
          ],
          2
        ],
        expected: [null, "v2"],
        isHidden: true
      }
    ],
    starterCode: `def simulate_ttl_cache(operations, max_capacity):
    """
    Simulates an LRU cache with per-item TTL expiration.
    Returns: list of results for all 'GET' operations.
    """
    if not isinstance(operations, list) or max_capacity <= 0:
        return []

    # TODO: Implement TTL cache with LRU eviction
    pass
`
  },
  {
    tier: "intermediate",
    id: "int-rate-limiter",
    title: "Multi-Client Token Bucket Limiter",
    difficultyRating: 3.5,
    estimatedEffort: "~35m",
    summary: "Build a stateful token bucket rate limiter tracking multiple client keys with burst capacity.",
    domainTags: ["rate-limiting", "token-bucket", "dos-prevention"],
    entryPoint: "evaluate_token_bucket",
    starterFile: "starter.py",
    taskStatement: "Implement `evaluate_token_bucket(requests, capacity, refill_rate_per_sec)` where `requests` is a list of `{\"client_id\": str, \"timestamp\": float, \"cost\": int}`. Each client begins with full `capacity` tokens at their first request. Between requests, tokens refill at `refill_rate_per_sec * delta_seconds`, capped at `capacity`. If available tokens >= cost, request is allowed (deduct cost) and returns `True`. If insufficient, request is rejected without deducting tokens and returns `False`. Return list of booleans.",
    learningObjectives: [
      "Implement token bucket continuous refill arithmetic",
      "Isolate rate limit state per client identifier",
      "Guard against negative or zero token cost attacks"
    ],
    requirements: [
      "Refill tokens based on elapsed time since client's last interaction",
      "Cap refilled tokens at capacity",
      "Allow request if tokens >= cost; deduct cost",
      "Reject request if tokens < cost or cost <= 0 (invalid cost)",
      "Return list of booleans matching the order of input requests"
    ],
    hints: [
      "Maintain a state dict: {client_id: {'tokens': float, 'last_time': float}}.",
      "Calculate tokens = min(capacity, previous_tokens + (timestamp - last_time) * refill_rate).",
      "Reject cost <= 0 as an invalid cost transaction."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 40,
    tests: [
      {
        name: "Allowed Burst Followed by Rejection",
        inputs: [
          [
            { "client_id": "c1", "timestamp": 0.0, "cost": 5 },
            { "client_id": "c1", "timestamp": 0.0, "cost": 6 },
            { "client_id": "c1", "timestamp": 0.0, "cost": 5 }
          ],
          10,
          1.0
        ],
        expected: [true, false, true],
        isHidden: false
      },
      {
        name: "Continuous Refill Allows Subsequent Request",
        inputs: [
          [
            { "client_id": "c1", "timestamp": 0.0, "cost": 10 },
            { "client_id": "c1", "timestamp": 2.0, "cost": 2 },
            { "client_id": "c1", "timestamp": 2.0, "cost": 1 }
          ],
          10,
          1.0
        ],
        expected: [true, true, false],
        isHidden: false
      },
      {
        name: "Multiple Clients Isolated Invariants",
        inputs: [
          [
            { "client_id": "c1", "timestamp": 0.0, "cost": 10 },
            { "client_id": "c2", "timestamp": 0.0, "cost": 10 },
            { "client_id": "c1", "timestamp": 0.1, "cost": 1 }
          ],
          10,
          1.0
        ],
        expected: [true, true, false],
        isHidden: true
      }
    ],
    starterCode: `def evaluate_token_bucket(requests, capacity, refill_rate_per_sec):
    """
    Evaluates requests against a multi-client token bucket rate limiter.
    Returns: list of booleans (True for allowed, False for denied).
    """
    if not isinstance(requests, list) or capacity <= 0 or refill_rate_per_sec <= 0:
        return []

    # TODO: Implement token bucket algorithm
    pass
`
  },
  {
    tier: "intermediate",
    id: "int-file-indexer",
    title: "Inverted Search Index Builder",
    difficultyRating: 3.8,
    estimatedEffort: "~40m",
    summary: "Construct an inverted search index from a corpus of documents with stop-word filtering and TF metrics.",
    domainTags: ["search", "indexing", "algorithms"],
    entryPoint: "build_inverted_index",
    starterFile: "starter.py",
    taskStatement: "Implement `build_inverted_index(documents, stop_words)` where `documents` is a dict of `{doc_id: text}` and `stop_words` is a list of words to ignore. Tokenize words (lowercase, alphanumeric only, strip punctuation). For each non-stop term, compute its term frequency (TF) within each document. Return a dictionary: `{term: {doc_id: frequency, ...}}` sorted alphabetically by term.",
    learningObjectives: [
      "Process natural text streams into normalized tokens",
      "Build inverted index mapping terms to document postings",
      "Calculate term frequency distributions"
    ],
    requirements: [
      "Convert all words to lowercase",
      "Remove non-alphanumeric characters (keep only [a-z0-9])",
      "Filter out any term present in stop_words",
      "Omit terms with length < 2",
      "Return dictionary sorted alphabetically by term"
    ],
    hints: [
      "Use re.findall(r'\\b[a-z0-9]+\\b', text.lower()) to extract clean words.",
      "Check `word not in stop_words_set and len(word) >= 2`.",
      "Populate nested dictionary index[word][doc_id] += 1."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 45,
    tests: [
      {
        name: "Index Construction with Stop Words",
        inputs: [
          {
            "doc1": "Network security and encryption protocols.",
            "doc2": "Network performance and latency metrics."
          },
          ["and", "the"]
        ],
        expected: {
          "encryption": { "doc1": 1 },
          "latency": { "doc2": 1 },
          "metrics": { "doc2": 1 },
          "network": { "doc1": 1, "doc2": 1 },
          "performance": { "doc2": 1 },
          "protocols": { "doc1": 1 },
          "security": { "doc1": 1 }
        },
        isHidden: false
      },
      {
        name: "Punctuation Stripping and Frequency Counting",
        inputs: [
          {
            "doc1": "cyber, cyber! cyber? security..."
          },
          []
        ],
        expected: {
          "cyber": { "doc1": 3 },
          "security": { "doc1": 1 }
        },
        isHidden: false
      },
      {
        name: "Empty Corpus and Non-Alpha Filtering",
        inputs: [
          { "doc1": "### --- !!! @@@" },
          []
        ],
        expected: {},
        isHidden: true
      }
    ],
    starterCode: `import re

def build_inverted_index(documents, stop_words):
    """
    Builds an inverted index from documents mapping term -> {doc_id: count}.
    Returns: dict sorted alphabetically by term.
    """
    if not isinstance(documents, dict):
        return {}

    # TODO: Implement inverted index construction
    pass
`
  },
  {
    tier: "intermediate",
    id: "int-retryable-processor",
    title: "Resilient Job Retry Executor",
    difficultyRating: 4.0,
    estimatedEffort: "~40m",
    summary: "Execute jobs with exponential backoff, classifying errors into transient vs non-retryable categories.",
    domainTags: ["resilience", "backoff", "distributed-systems"],
    entryPoint: "execute_with_retry",
    starterFile: "starter.py",
    taskStatement: "Implement `execute_with_retry(job_stream, max_attempts, backoff_base_sec)` where each job in `job_stream` is `{\"job_id\": str, \"attempts\": [\"SUCCESS\"|\"503_UNAVAILABLE\"|\"TIMEOUT\"|\"400_BAD_REQUEST\"|\"401_UNAUTHORIZED\"]}`. Transient errors ('503_UNAVAILABLE', 'TIMEOUT') can be retried up to `max_attempts`. Permanent errors ('400_BAD_REQUEST', '401_UNAUTHORIZED') abort immediately with status 'FAILED_PERMANENT'. Calculate total delay for retried transient attempts as `sum(backoff_base_sec * (2 ** (attempt - 1)))`. Return dict `{\"job_id\": {\"status\": \"COMPLETED\"|\"FAILED_TRANSIENT\"|\"FAILED_PERMANENT\", \"attempts_used\": int, \"total_delay_sec\": float}}`.",
    learningObjectives: [
      "Distinguish recoverable transient faults from unrecoverable errors",
      "Calculate deterministic exponential backoff delays",
      "Produce comprehensive job execution status profiles"
    ],
    requirements: [
      "Classify '503_UNAVAILABLE' and 'TIMEOUT' as transient",
      "Classify '400_BAD_REQUEST' and '401_UNAUTHORIZED' as permanent (0 retries allowed)",
      "Retry transient failures up to max_attempts; mark 'FAILED_TRANSIENT' if still failing",
      "Accumulate delay: backoff_base_sec * (2 ** (attempt - 1)) for each retry step",
      "Mark 'COMPLETED' if an attempt succeeds"
    ],
    hints: [
      "Iterate through the list of simulated attempts for each job.",
      "If encounter SUCCESS, return COMPLETED.",
      "If encounter permanent error, immediately fail without further retry."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 40,
    tests: [
      {
        name: "Transient Retry Succeeds on Second Attempt",
        inputs: [
          [
            { "job_id": "j1", "attempts": ["503_UNAVAILABLE", "SUCCESS"] }
          ],
          3,
          1.0
        ],
        expected: {
          "j1": { "status": "COMPLETED", "attempts_used": 2, "total_delay_sec": 1.0 }
        },
        isHidden: false
      },
      {
        name: "Permanent Error Aborts Immediately Without Delay",
        inputs: [
          [
            { "job_id": "j2", "attempts": ["400_BAD_REQUEST", "SUCCESS"] }
          ],
          3,
          1.0
        ],
        expected: {
          "j2": { "status": "FAILED_PERMANENT", "attempts_used": 1, "total_delay_sec": 0.0 }
        },
        isHidden: false
      },
      {
        name: "Max Attempts Exceeded Results in Failed Transient",
        inputs: [
          [
            { "job_id": "j3", "attempts": ["TIMEOUT", "TIMEOUT", "TIMEOUT", "SUCCESS"] }
          ],
          2,
          1.0
        ],
        expected: {
          "j3": { "status": "FAILED_TRANSIENT", "attempts_used": 2, "total_delay_sec": 3.0 }
        },
        isHidden: true
      }
    ],
    starterCode: `def execute_with_retry(job_stream, max_attempts, backoff_base_sec):
    """
    Simulates resilient job execution with exponential backoff and error classification.
    Returns: dict mapping job_id -> {"status", "attempts_used", "total_delay_sec"}
    """
    if not isinstance(job_stream, list) or max_attempts <= 0:
        return {}

    # TODO: Implement retry simulation with exponential delay
    pass
`
  },
  {
    tier: "intermediate",
    id: "int-anomaly-aggregator",
    title: "Sliding Telemetry Anomaly Detector",
    difficultyRating: 4.4,
    estimatedEffort: "~45m",
    summary: "Detect statistical metric anomalies in streaming telemetry using rolling Z-score thresholds.",
    domainTags: ["telemetry", "statistics", "anomaly-detection"],
    entryPoint: "detect_metric_anomalies",
    starterFile: "starter.py",
    taskStatement: "Implement `detect_metric_anomalies(metric_series, window_size, z_threshold)` where `metric_series` is a list of floats. For each data point at index `i >= window_size`, compute the mean and sample standard deviation of the previous `window_size` points (excluding point `i`). If `std_dev > 0` and `abs(val - mean) / std_dev >= z_threshold`, record an anomaly: `{\"index\": i, \"value\": val, \"z_score\": round(z, 2), \"expected_mean\": round(mean, 2)}`. If std_dev is 0, z_score is 0. Return list of recorded anomaly dicts.",
    learningObjectives: [
      "Calculate rolling statistical windows (mean, standard deviation)",
      "Implement Z-score outlier detection without lookahead bias",
      "Avoid division-by-zero vulnerabilities when metrics are constant"
    ],
    requirements: [
      "Only evaluate points at index >= window_size",
      "Calculate mean and standard deviation over previous window_size points",
      "Flag anomaly if |val - mean| / std_dev >= z_threshold",
      "Guard std_dev == 0 (do not flag as anomaly or divide by zero)",
      "Round floats in output: z_score and expected_mean to 2 decimal places"
    ],
    hints: [
      "Window for index i is metric_series[i - window_size : i].",
      "Sample variance = sum((x - mean)**2 for x in window) / (window_size - 1) or len(window). Use population std dev: sqrt(sum / len).",
      "Handle std_dev < 1e-9 by skipping anomaly classification."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 40,
    tests: [
      {
        name: "Detect Obvious Spike Anomaly",
        inputs: [
          [10.0, 10.2, 9.8, 10.1, 10.0, 50.0],
          5,
          3.0
        ],
        expected: [
          { "index": 5, "value": 50.0, "z_score": 281.82, "expected_mean": 10.02 }
        ],
        isHidden: false
      },
      {
        name: "Normal Fluctuations Not Flagged",
        inputs: [
          [10.0, 11.0, 10.5, 9.5, 10.2, 10.8],
          5,
          2.5
        ],
        expected: [],
        isHidden: false
      },
      {
        name: "Zero Variance Window Division Invariant",
        inputs: [
          [5.0, 5.0, 5.0, 5.0, 5.0],
          3,
          2.0
        ],
        expected: [],
        isHidden: true
      }
    ],
    starterCode: `import math

def detect_metric_anomalies(metric_series, window_size, z_threshold):
    """
    Detects statistical anomalies using rolling Z-score over streaming metrics.
    Returns: list of dicts [{"index", "value", "z_score", "expected_mean"}]
    """
    if not isinstance(metric_series, list) or len(metric_series) < window_size or window_size <= 1:
        return []

    # TODO: Implement rolling Z-score anomaly detection
    pass
`
  },
  {
    tier: "intermediate",
    id: "int-dependency-resolver",
    title: "DAG Package Dependency Resolver",
    difficultyRating: 4.8,
    estimatedEffort: "~45m",
    summary: "Resolve package build and execution dependencies using topological sort, detecting cyclic deadlocks.",
    domainTags: ["dag", "graph-theory", "topological-sort"],
    entryPoint: "resolve_build_order",
    starterFile: "starter.py",
    taskStatement: "Implement `resolve_build_order(dependency_graph)` where `dependency_graph` is a dict of `{node: [dependencies...]}` meaning `node` depends on its list of dependencies (dependencies must build before `node`). Use topological sort to return `(True, [ordered_nodes])` where dependencies appear before dependents. For nodes with no dependency conflicts, order them lexicographically. If a cycle is detected, return `(False, [cycle_nodes])`.",
    learningObjectives: [
      "Model build dependencies as a Directed Acyclic Graph (DAG)",
      "Implement Kahn's algorithm or DFS topological sort with cycle detection",
      "Produce deterministic, lexicographically sorted build plans"
    ],
    requirements: [
      "Ensure all dependencies of node X are placed before X in the result list",
      "Deterministic ordering: among nodes with in-degree 0, pick in alphabetical order",
      "Detect cycles (e.g. A depends on B, B depends on A)",
      "Return (True, order_list) on success, or (False, cycle_nodes) on cyclic deadlock"
    ],
    hints: [
      "Calculate in-degrees for all nodes.",
      "Use a min-heap or sorted list for available 0-dependency nodes to ensure alphabetical ordering.",
      "If processed count < total nodes, a cycle exists."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 40,
    tests: [
      {
        name: "Linear 3-Stage Pipeline Resolution",
        inputs: [
          { "backend": ["db", "auth"], "db": [], "auth": ["db"] }
        ],
        expected: [true, ["db", "auth", "backend"]],
        isHidden: false
      },
      {
        name: "Cyclic Dependency Deadlock Detection",
        inputs: [
          { "serviceA": ["serviceB"], "serviceB": ["serviceA"] }
        ],
        expected: [false, ["serviceA", "serviceB"]],
        isHidden: false
      },
      {
        name: "Diamond Dependency Graph",
        inputs: [
          { "A": ["B", "C"], "B": ["D"], "C": ["D"], "D": [] }
        ],
        expected: [true, ["D", "B", "C", "A"]],
        isHidden: true
      }
    ],
    starterCode: `def resolve_build_order(dependency_graph):
    """
    Computes deterministic topological build order or detects circular dependency deadlock.
    Returns: (True, order_list) or (False, cycle_nodes)
    """
    if not isinstance(dependency_graph, dict):
        return (False, [])

    # TODO: Implement topological sorting with cycle detection
    pass
`
  },

  // ==========================================
  // ADVANCED (6)
  // ==========================================
  {
    tier: "advanced",
    id: "adv-idempotent-queue",
    title: "Distributed Idempotent Message Ledger",
    difficultyRating: 5.5,
    estimatedEffort: "~50m",
    summary: "Deduplicate high-volume streaming message events within a sliding window, preventing duplicate mutations.",
    domainTags: ["idempotency", "distributed-systems", "concurrency"],
    entryPoint: "process_idempotent_stream",
    starterFile: "starter.py",
    taskStatement: "Implement `process_idempotent_stream(messages, deduplication_window_seconds)` where `messages` is a list of `{\"idempotency_key\": str, \"timestamp\": float, \"payload\": dict}`. For each message, if `idempotency_key` was already seen within `deduplication_window_seconds` of its previous processed timestamp, mark as `\"DUPLICATE\"` and return cached result. If first seen or previous occurrence is older than the window, mark `\"PROCESSED\"`. Return a list of records: `[{\"idempotency_key\": key, \"status\": \"PROCESSED\"|\"DUPLICATE\", \"timestamp\": ts}]`.",
    learningObjectives: [
      "Guarantee exactly-once execution semantics across distributed message streams",
      "Manage sliding time-window state garbage collection",
      "Prevent replay attacks and race condition vulnerabilities"
    ],
    requirements: [
      "Track last processed timestamp per idempotency_key",
      "Reject as 'DUPLICATE' if timestamp - last_processed_time <= deduplication_window_seconds",
      "Treat as 'PROCESSED' if key is new or elapsed time > deduplication_window_seconds",
      "Update last processed timestamp when a message is successfully PROCESSED",
      "Return ordered list of status records"
    ],
    hints: [
      "Maintain a dict: seen_keys[key] = last_processed_timestamp.",
      "Check delta = current_ts - seen_keys[key].",
      "Only update seen_keys[key] when status is 'PROCESSED'."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 30,
    tests: [
      {
        name: "Deduplicate Replayed Event Within Window",
        inputs: [
          [
            { "idempotency_key": "tx_999", "timestamp": 100.0, "payload": { "amt": 50 } },
            { "idempotency_key": "tx_999", "timestamp": 115.0, "payload": { "amt": 50 } }
          ],
          60.0
        ],
        expected: [
          { "idempotency_key": "tx_999", "status": "PROCESSED", "timestamp": 100.0 },
          { "idempotency_key": "tx_999", "status": "DUPLICATE", "timestamp": 115.0 }
        ],
        isHidden: false
      },
      {
        name: "Allow Re-execution After Window Expiry",
        inputs: [
          [
            { "idempotency_key": "tx_888", "timestamp": 100.0, "payload": { "amt": 50 } },
            { "idempotency_key": "tx_888", "timestamp": 200.0, "payload": { "amt": 50 } }
          ],
          60.0
        ],
        expected: [
          { "idempotency_key": "tx_888", "status": "PROCESSED", "timestamp": 100.0 },
          { "idempotency_key": "tx_888", "status": "PROCESSED", "timestamp": 200.0 }
        ],
        isHidden: false
      },
      {
        name: "Multiple Keys In Interleaved Stream",
        inputs: [
          [
            { "idempotency_key": "k1", "timestamp": 10.0, "payload": {} },
            { "idempotency_key": "k2", "timestamp": 12.0, "payload": {} },
            { "idempotency_key": "k1", "timestamp": 15.0, "payload": {} }
          ],
          10.0
        ],
        expected: [
          { "idempotency_key": "k1", "status": "PROCESSED", "timestamp": 10.0 },
          { "idempotency_key": "k2", "status": "PROCESSED", "timestamp": 12.0 },
          { "idempotency_key": "k1", "status": "DUPLICATE", "timestamp": 15.0 }
        ],
        isHidden: true
      }
    ],
    starterCode: `def process_idempotent_stream(messages, deduplication_window_seconds):
    """
    Processes a message stream enforcing idempotent execution within a sliding window.
    Returns: list of dicts [{"idempotency_key", "status", "timestamp"}]
    """
    if not isinstance(messages, list):
        return []

    # TODO: Implement idempotent message window processing
    pass
`
  },
  {
    tier: "advanced",
    id: "adv-policy-engine",
    title: "ABAC Policy Evaluation Engine",
    difficultyRating: 6.0,
    estimatedEffort: "~55m",
    summary: "Evaluate Attribute-Based Access Control (ABAC) policies enforcing Deny-Overrides and resource boundaries.",
    domainTags: ["security", "abac", "access-control", "authorization"],
    entryPoint: "evaluate_access_policy",
    starterFile: "starter.py",
    taskStatement: "Implement `evaluate_access_policy(policies, request_context)` where policies is a list of `{effect: 'ALLOW'|'DENY', principal: str, action: str, resource: str, condition: dict}`. An action matches if exact or wildcard (e.g. 'read:*' matches 'read:profile'). Conditions check request context attributes (e.g. {'ip_subnet': '10.0.0.0/8', 'mfa_verified': True}). Enforce 'Deny-Overrides': if ANY matching policy has effect 'DENY', access is DENIED. If at least one matching policy is 'ALLOW' and no 'DENY' matches, access is GRANTED. Otherwise DENIED. Return `{\"decision\": \"ALLOW\"|\"DENY\", \"matched_rule_count\": int}`.",
    learningObjectives: [
      "Implement multi-attribute authorization logic (ABAC)",
      "Enforce Deny-Overrides security invariants",
      "Handle action and resource wildcards without over-permissioning"
    ],
    requirements: [
      "Match principal, action (with wildcard '*' support), and resource (with '*' support)",
      "Evaluate optional condition dict against request_context",
      "Deny-Overrides: Any matching DENY rule causes immediate DENY",
      "Default Deny: If no rule matches, decision is DENY",
      "Decision is ALLOW only if >= 1 ALLOW matches and 0 DENY match"
    ],
    hints: [
      "Use fnmatch or regex for wildcard matching on actions and resources.",
      "Check condition keys against request_context; all conditions must match for rule to apply.",
      "Track has_allow and has_deny booleans."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 35,
    tests: [
      {
        name: "Standard Allow Policy Match",
        inputs: [
          [
            { "effect": "ALLOW", "principal": "admin", "action": "users:*", "resource": "core/*", "condition": {} }
          ],
          { "principal": "admin", "action": "users:create", "resource": "core/accounts" }
        ],
        expected: { decision: "ALLOW", matched_rule_count: 1 },
        isHidden: false
      },
      {
        name: "Deny Overrides Explicit Allow Invariant",
        inputs: [
          [
            { "effect": "ALLOW", "principal": "dev", "action": "deploy:*", "resource": "*", "condition": {} },
            { "effect": "DENY", "principal": "dev", "action": "deploy:prod", "resource": "*", "condition": {} }
          ],
          { "principal": "dev", "action": "deploy:prod", "resource": "prod-cluster" }
        ],
        expected: { decision: "DENY", matched_rule_count: 2 },
        isHidden: false
      },
      {
        name: "Condition Failure Invariant Blocks Allow",
        inputs: [
          [
            { "effect": "ALLOW", "principal": "finance", "action": "transfer", "resource": "vault", "condition": { "mfa": true } }
          ],
          { "principal": "finance", "action": "transfer", "resource": "vault", "mfa": false }
        ],
        expected: { decision: "DENY", matched_rule_count: 0 },
        isHidden: true
      }
    ],
    starterCode: `def evaluate_access_policy(policies, request_context):
    """
    Evaluates ABAC policies using Deny-Overrides and context condition matching.
    Returns: {"decision": "ALLOW"|"DENY", "matched_rule_count": int}
    """
    if not isinstance(policies, list) or not isinstance(request_context, dict):
        return {"decision": "DENY", "matched_rule_count": 0}

    # TODO: Implement ABAC policy engine with Deny-Overrides
    pass
`
  },
  {
    tier: "advanced",
    id: "adv-ledger-reconciler",
    title: "Double-Entry Ledger with Cryptographic Hash Chain",
    difficultyRating: 6.5,
    estimatedEffort: "~60m",
    summary: "Reconcile double-entry transactions enforcing debit=credit invariance and building SHA-256 block chains.",
    domainTags: ["cryptography", "fintech", "hash-chain", "audit-trail"],
    entryPoint: "reconcile_double_entry_ledger",
    starterFile: "starter.py",
    taskStatement: "Implement `reconcile_double_entry_ledger(transactions, initial_balances)` where `transactions` is a list of `{tx_id: str, entries: [{account: str, debit: float, credit: float}], prev_hash: str}`. For each transaction: (1) sum(debit) must equal sum(credit), (2) account balances must never drop below 0, (3) compute SHA-256 block hash = `sha256(prev_hash + tx_id + str(sorted_entries))`. If a transaction is invalid or breaks balance, roll it back and flag status 'REJECTED'. Return `{\"valid_count\": int, \"rejected_count\": int, \"final_balances\": dict, \"last_hash\": str}`.",
    learningObjectives: [
      "Enforce double-entry accounting invariants (sum debit == sum credit)",
      "Guarantee transactional atomicity with rollback on balance violation",
      "Construct tamper-evident cryptographic hash chains across state transitions"
    ],
    requirements: [
      "Verify sum of debits == sum of credits (within 1e-4 tolerance)",
      "Apply debits (+balance) and credits (-balance) atomically",
      "Reject transaction and roll back if any account balance becomes negative",
      "Generate SHA-256 hash chaining each accepted transaction to previous block hash",
      "Return valid_count, rejected_count, final_balances, last_hash"
    ],
    hints: [
      "Use hashlib.sha256() on utf-8 encoded canonical string representations.",
      "Clone balance dict before applying entries; restore if balance < 0.",
      "Credits decrease balance; debits increase balance in asset accounts."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 30,
    tests: [
      {
        name: "Balanced Transfer Between Accounts",
        inputs: [
          [
            {
              "tx_id": "tx_1",
              "entries": [
                { "account": "A", "debit": 0.0, "credit": 50.0 },
                { "account": "B", "debit": 50.0, "credit": 0.0 }
              ],
              "prev_hash": "GENESIS_HASH"
            }
          ],
          { "A": 100.0, "B": 20.0 }
        ],
        expected: {
          valid_count: 1,
          rejected_count: 0,
          final_balances: { "A": 50.0, "B": 70.0 },
          last_hash: "3b290cb54934e803a6bc1121d5c21ef8db5d6a2f8fb726715f6ee7fc1ff048be"
        },
        isHidden: false
      },
      {
        name: "Reject Imbalanced Transaction Invariant",
        inputs: [
          [
            {
              "tx_id": "tx_bad",
              "entries": [
                { "account": "A", "debit": 100.0, "credit": 0.0 },
                { "account": "B", "debit": 0.0, "credit": 50.0 }
              ],
              "prev_hash": "GENESIS_HASH"
            }
          ],
          { "A": 100.0, "B": 100.0 }
        ],
        expected: {
          valid_count: 0,
          rejected_count: 1,
          final_balances: { "A": 100.0, "B": 100.0 },
          last_hash: "GENESIS_HASH"
        },
        isHidden: false
      },
      {
        name: "Reject Overdraw Transaction with Rollback",
        inputs: [
          [
            {
              "tx_id": "tx_overdraw",
              "entries": [
                { "account": "A", "debit": 0.0, "credit": 200.0 },
                { "account": "B", "debit": 200.0, "credit": 0.0 }
              ],
              "prev_hash": "GENESIS_HASH"
            }
          ],
          { "A": 50.0, "B": 0.0 }
        ],
        expected: {
          valid_count: 0,
          rejected_count: 1,
          final_balances: { "A": 50.0, "B": 0.0 },
          last_hash: "GENESIS_HASH"
        },
        isHidden: true
      }
    ],
    starterCode: `import hashlib
import json

def reconcile_double_entry_ledger(transactions, initial_balances):
    """
    Validates double-entry transactions, guards non-negative balances, and maintains SHA-256 hash chain.
    Returns: {"valid_count": int, "rejected_count": int, "final_balances": dict, "last_hash": str}
    """
    if not isinstance(transactions, list) or not isinstance(initial_balances, dict):
        return {"valid_count": 0, "rejected_count": 0, "final_balances": {}, "last_hash": ""}

    # TODO: Implement double-entry reconciliation and cryptographic hash chaining
    pass
`
  },
  {
    tier: "advanced",
    id: "adv-streaming-metrics",
    title: "Streaming Quantile and Percentile Estimator",
    difficultyRating: 6.8,
    estimatedEffort: "~60m",
    summary: "Estimate P50, P95, and P99 latency percentiles over high-throughput telemetry streams.",
    domainTags: ["telemetry", "streaming", "quantiles", "math"],
    entryPoint: "compute_streaming_quantiles",
    starterFile: "starter.py",
    taskStatement: "Implement `compute_streaming_quantiles(stream_chunks, target_quantiles)` where `stream_chunks` is a generator or list of numerical lists `[[latencies...], [latencies...]]` and `target_quantiles` is a list of floats (e.g. `[0.50, 0.95, 0.99]`). Calculate the exact or nearest-rank percentile for each target quantile across the entire aggregated stream. Return a dictionary `{str(q): round(value, 2)}`. If stream is empty, return empty dict `{}`.",
    learningObjectives: [
      "Aggregate large streaming data chunks efficiently",
      "Implement quantile estimation using nearest-rank or linear interpolation",
      "Prevent unbounded memory leaks during continuous telemetry ingestion"
    ],
    requirements: [
      "Process multiple chunks into unified distribution",
      "Calculate nearest-rank quantile: index = ceil(q * N) - 1",
      "Return float rounded to 2 decimal places per requested quantile",
      "Handle empty chunks and empty stream safely"
    ],
    hints: [
      "Collect and sort the flat stream of values.",
      "Use index = math.ceil(q * len(sorted_vals)) - 1 (clamped to 0..N-1).",
      "Format keys as string: e.g. '0.5', '0.95', '0.99'."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 30,
    tests: [
      {
        name: "Standard P50 P90 P99 Latency Calculation",
        inputs: [
          [
            [10.0, 20.0, 30.0, 40.0, 50.0],
            [60.0, 70.0, 80.0, 90.0, 100.0]
          ],
          [0.5, 0.9, 0.99]
        ],
        expected: { "0.5": 50.0, "0.9": 90.0, "0.99": 100.0 },
        isHidden: false
      },
      {
        name: "Single Element Stream Handling",
        inputs: [
          [[42.5]],
          [0.5, 0.99]
        ],
        expected: { "0.5": 42.5, "0.99": 42.5 },
        isHidden: false
      },
      {
        name: "Empty Stream Safe Handling",
        inputs: [[], [0.5]],
        expected: {},
        isHidden: true
      }
    ],
    starterCode: `import math

def compute_streaming_quantiles(stream_chunks, target_quantiles):
    """
    Computes exact/nearest-rank quantiles across aggregated streaming chunks.
    Returns: dict {str(q): float}
    """
    if not isinstance(stream_chunks, list) or not target_quantiles:
        return {}

    # TODO: Implement streaming quantile calculation
    pass
`
  },
  {
    tier: "advanced",
    id: "adv-resource-scheduler",
    title: "Multi-Tenant Resource Scheduler with Bin-Packing",
    difficultyRating: 7.2,
    estimatedEffort: "~65m",
    summary: "Schedule container workloads onto cluster nodes using Best-Fit Decreasing bin-packing and anti-affinity.",
    domainTags: ["scheduling", "algorithms", "bin-packing", "cloud"],
    entryPoint: "schedule_workload",
    starterFile: "starter.py",
    taskStatement: "Implement `schedule_workload(nodes, tasks)` where `nodes` is a dict `{node_id: {'cpu': int, 'ram': int}}` and `tasks` is a list of `{task_id: str, cpu: int, ram: int, anti_affinity_tag: str}`. Tasks must be scheduled onto nodes with sufficient CPU and RAM. Two tasks with the same `anti_affinity_tag` cannot be placed on the same node. Use Best-Fit (choose node that leaves least remaining CPU after placement). Return `{\"placements\": {task_id: node_id}, \"unassigned\": [task_ids...]}`.",
    learningObjectives: [
      "Solve multi-dimensional bin packing under constraints",
      "Enforce anti-affinity isolation rules for fault tolerance",
      "Track dynamic node resource exhaustion during scheduling"
    ],
    requirements: [
      "Fit task on node only if node remaining CPU >= task.cpu and remaining RAM >= task.ram",
      "Disallow placing task on a node that already hosts another task with identical anti_affinity_tag",
      "Pick node with minimal remaining CPU after placement (Best-Fit)",
      "If no node satisfies constraints, add task to unassigned list",
      "Return placements dict and unassigned list"
    ],
    hints: [
      "Maintain remaining capacity and set of tags present for each node.",
      "Filter candidate nodes by capacity and anti_affinity_tag absence.",
      "Sort candidates by remaining_cpu - task.cpu ascending."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 25,
    tests: [
      {
        name: "Best-Fit Placement on Two Nodes",
        inputs: [
          {
            "node_1": { "cpu": 4, "ram": 8 },
            "node_2": { "cpu": 8, "ram": 16 }
          },
          [
            { "task_id": "t1", "cpu": 4, "ram": 4, "anti_affinity_tag": "web" },
            { "task_id": "t2", "cpu": 4, "ram": 8, "anti_affinity_tag": "worker" }
          ]
        ],
        expected: {
          placements: { "t1": "node_1", "t2": "node_2" },
          unassigned: []
        },
        isHidden: false
      },
      {
        name: "Anti-Affinity Enforces Node Separation",
        inputs: [
          {
            "node_1": { "cpu": 16, "ram": 32 },
            "node_2": { "cpu": 16, "ram": 32 }
          },
          [
            { "task_id": "db_primary", "cpu": 4, "ram": 8, "anti_affinity_tag": "database" },
            { "task_id": "db_replica", "cpu": 4, "ram": 8, "anti_affinity_tag": "database" }
          ]
        ],
        expected: {
          placements: { "db_primary": "node_1", "db_replica": "node_2" },
          unassigned: []
        },
        isHidden: false
      },
      {
        name: "Resource Exhaustion Leaves Task Unassigned",
        inputs: [
          { "node_1": { "cpu": 2, "ram": 4 } },
          [{ "task_id": "huge_task", "cpu": 8, "ram": 16, "anti_affinity_tag": "none" }]
        ],
        expected: {
          placements: {},
          unassigned: ["huge_task"]
        },
        isHidden: true
      }
    ],
    starterCode: `def schedule_workload(nodes, tasks):
    """
    Schedules tasks onto nodes using Best-Fit multi-dimensional bin packing and anti-affinity rules.
    Returns: {"placements": dict, "unassigned": list}
    """
    if not isinstance(nodes, dict) or not isinstance(tasks, list):
        return {"placements": {}, "unassigned": []}

    # TODO: Implement multi-dimensional resource scheduler
    pass
`
  },
  {
    tier: "advanced",
    id: "adv-protocol-validator",
    title: "Framed Network Protocol Packet Decoder",
    difficultyRating: 7.4,
    estimatedEffort: "~65m",
    summary: "Decode binary network frames, validating magic header bytes, payload length limits, and CRC32 checksums.",
    domainTags: ["networking", "binary-protocols", "crc32", "validation"],
    entryPoint: "decode_frame_packet",
    starterFile: "starter.py",
    taskStatement: "Implement `decode_frame_packet(raw_hex_stream)` where raw_hex_stream is a hex string representing a network packet frame: `[4-byte Magic 0xDEADBEEF] [2-byte Length] [1-byte Type] [N-byte Payload] [4-byte CRC32]`. Compute CRC32 over the payload bytes (using zlib.crc32). If magic bytes mismatch, length != payload length, CRC32 mismatch, or length > 1024, return `(False, None)`. On valid packet, return `(True, {\"type\": int, \"length\": int, \"payload_hex\": str})`.",
    learningObjectives: [
      "Parse binary frame headers and delimited wire payloads",
      "Verify data integrity using CRC32 checksum invariants",
      "Defend against buffer over-read and length manipulation attacks"
    ],
    requirements: [
      "Validate 4-byte magic signature 0xDEADBEEF (case-insensitive)",
      "Read 2-byte big-endian payload length (uint16)",
      "Enforce maximum length invariant <= 1024 bytes",
      "Read 1-byte packet type (uint8)",
      "Verify CRC32 of payload bytes matches trailing 4-byte CRC32 field",
      "Return tuple: (True, dict) or (False, None)"
    ],
    hints: [
      "Convert hex string to bytes using bytes.fromhex(raw_hex_stream).",
      "Check len(byte_data) >= 11 (4 magic + 2 len + 1 type + 4 crc = 11 bytes min).",
      "Extract expected_crc = int.from_bytes(byte_data[-4:], 'big') and compare with zlib.crc32(payload)."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 25,
    tests: [
      {
        name: "Valid Frame Packet with Clean CRC",
        inputs: ["DEADBEEF00040141424344E938CEE4"],
        expected: [true, { "type": 1, "length": 4, "payload_hex": "41424344" }],
        isHidden: false
      },
      {
        name: "Reject Corrupted Magic Bytes Header",
        inputs: ["CAFEBABE00040141424344E938CEE4"],
        expected: [false, null],
        isHidden: false
      },
      {
        name: "Reject Checksum Tampering Invariant",
        inputs: ["DEADBEEF0004014142434400000000"],
        expected: [false, null],
        isHidden: false
      },
      {
        name: "Length Mismatch Truncated Packet",
        inputs: ["DEADBEEF00100141"],
        expected: [false, null],
        isHidden: true
      }
    ],
    starterCode: `import zlib

def decode_frame_packet(raw_hex_stream):
    """
    Decodes binary network frame and validates CRC32 integrity.
    Returns: (True, dict) or (False, None)
    """
    if not isinstance(raw_hex_stream, str) or len(raw_hex_stream) < 22:
        return (False, None)

    # TODO: Implement binary frame parsing and CRC32 verification
    pass
`
  },

  // ==========================================
  // EXPERT (6)
  // ==========================================
  {
    tier: "expert",
    id: "exp-workflow-orchestrator",
    title: "Distributed Saga Workflow Orchestrator",
    difficultyRating: 8.2,
    estimatedEffort: "~75m",
    summary: "Coordinate multi-service saga transactions, executing compensating rollback steps upon intermediate failure.",
    domainTags: ["saga", "distributed-transactions", "compensations", "resilience"],
    entryPoint: "execute_saga_orchestrator",
    starterFile: "starter.py",
    taskStatement: "Implement `execute_saga_orchestrator(saga_definition, initial_state)` where `saga_definition` is a list of steps `[{name: str, forward: fn_name, compensate: fn_name}]`. Step functions are provided in the environment. Execute steps sequentially, passing accumulator state. If any forward step raises an exception or returns `{\"ok\": False}`, orchestrator must execute compensation functions of all previously completed steps in reverse order (LIFO). Return `{\"status\": \"COMMITTED\"|\"COMPENSATED\", \"completed_steps\": [names...], \"compensated_steps\": [names...], \"state\": dict}`.",
    learningObjectives: [
      "Implement the Saga design pattern for distributed transactions",
      "Guarantee eventual consistency via reverse compensating actions",
      "Isolate state mutations during transaction rollback"
    ],
    requirements: [
      "Execute steps in declared order passing accumulator state",
      "If a forward step fails, halt forward execution immediately",
      "Execute compensating handlers for completed steps in exact reverse order (LIFO)",
      "Record completed_steps and compensated_steps lists",
      "Return status 'COMMITTED' if all steps succeed; 'COMPENSATED' if rollbacks succeed"
    ],
    hints: [
      "Keep a history stack of successfully completed steps with their compensation handlers.",
      "On failure, pop from the history stack and call compensate(state).",
      "Ensure exceptions in forward steps are caught safely."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 20,
    tests: [
      {
        name: "Happy Path 3-Step Saga Commits",
        inputs: [
          [
            { "name": "reserve_stock", "action": "ADD_ITEM", "undo": "REMOVE_ITEM" },
            { "name": "process_payment", "action": "CHARGE", "undo": "REFUND" }
          ],
          { "order_id": "ord_100", "stock": 10, "balance": 100 }
        ],
        expected: {
          status: "COMMITTED",
          completed_steps: ["reserve_stock", "process_payment"],
          compensated_steps: [],
          state: { "order_id": "ord_100", "stock": 9, "balance": 75 }
        },
        isHidden: false
      },
      {
        name: "Failure on Payment Triggers Inventory Compensation",
        inputs: [
          [
            { "name": "reserve_stock", "action": "ADD_ITEM", "undo": "REMOVE_ITEM" },
            { "name": "process_payment", "action": "FAIL_PAYMENT", "undo": "REFUND" }
          ],
          { "order_id": "ord_101", "stock": 10, "balance": 10 }
        ],
        expected: {
          status: "COMPENSATED",
          completed_steps: ["reserve_stock"],
          compensated_steps: ["reserve_stock"],
          state: { "order_id": "ord_101", "stock": 10, "balance": 10 }
        },
        isHidden: false
      },
      {
        name: "Immediate Failure on First Step Requires Zero Compensations",
        inputs: [
          [
            { "name": "auth_check", "action": "FAIL_AUTH", "undo": "NOOP" }
          ],
          { "order_id": "ord_102" }
        ],
        expected: {
          status: "COMPENSATED",
          completed_steps: [],
          compensated_steps: [],
          state: { "order_id": "ord_102" }
        },
        isHidden: true
      }
    ],
    starterCode: `def execute_saga_orchestrator(saga_definition, initial_state):
    """
    Coordinates distributed saga steps and triggers LIFO compensations on failure.
    Returns: {"status": "COMMITTED"|"COMPENSATED", "completed_steps": list, "compensated_steps": list, "state": dict}
    """
    if not isinstance(saga_definition, list) or not isinstance(initial_state, dict):
        return {"status": "COMPENSATED", "completed_steps": [], "compensated_steps": [], "state": {}}

    # Built-in step executor simulation for harness testing:
    state = dict(initial_state)
    completed = []
    compensated = []

    # TODO: Implement complete saga execution and LIFO compensation loop
    pass
`
  },
  {
    tier: "expert",
    id: "exp-event-processor",
    title: "Event-Time Streaming Watermark Aggregator",
    difficultyRating: 8.5,
    estimatedEffort: "~75m",
    summary: "Aggregate streaming events by event-time windows with heuristic watermarking and late-event grace handling.",
    domainTags: ["streaming", "watermarking", "event-time", "big-data"],
    entryPoint: "aggregate_windowed_events",
    starterFile: "starter.py",
    taskStatement: "Implement `aggregate_windowed_events(event_stream, watermark_delay_sec, window_size_sec)` where `event_stream` is a list of `{event_id: str, event_time: int, metric: float}`. Window intervals are fixed tumbling windows `[W_start, W_start + window_size_sec)` aligned to multiples of window_size_sec. Maintain watermark = `max(event_time) - watermark_delay_sec`. An event is dropped if its `event_time < watermark`. Emit finalized window sums `{window_start: sum_metrics}` for all windows where `window_end <= watermark`. Return emitted windows dict.",
    learningObjectives: [
      "Differentiate event-time from processing-time semantics",
      "Implement watermarking to handle out-of-order stream telemetry",
      "Close and materialize tumbling windows deterministically"
    ],
    requirements: [
      "Calculate tumbling window boundaries: floor(event_time / window_size) * window_size",
      "Update watermark to max_event_time_seen - watermark_delay_sec",
      "Drop late events where event_time < watermark",
      "Emit window sums for windows where window_end <= watermark",
      "Return dictionary mapping window_start (as string) to aggregated metric sum"
    ],
    hints: [
      "Keep an accumulator dict for open window sums.",
      "Calculate window_start = (event_time // window_size_sec) * window_size_sec.",
      "When window_start + window_size_sec <= watermark, the window is finalized."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 20,
    tests: [
      {
        name: "In-Order Stream Windows Finalized by Watermark",
        inputs: [
          [
            { "event_id": "e1", "event_time": 10, "metric": 5.0 },
            { "event_id": "e2", "event_time": 25, "metric": 10.0 },
            { "event_id": "e3", "event_time": 70, "metric": 1.0 }
          ],
          15,
          30
        ],
        expected: { "0": 15.0 },
        isHidden: false
      },
      {
        name: "Drop Out-of-Order Event Beyond Watermark Invariant",
        inputs: [
          [
            { "event_id": "e1", "event_time": 100, "metric": 5.0 },
            { "event_id": "e_late", "event_time": 20, "metric": 50.0 }
          ],
          20,
          30
        ],
        expected: { "0": 0.0 },
        isHidden: false
      },
      {
        name: "Empty Event Stream Handling",
        inputs: [[], 10, 30],
        expected: {},
        isHidden: true
      }
    ],
    starterCode: `def aggregate_windowed_events(event_stream, watermark_delay_sec, window_size_sec):
    """
    Aggregates metrics into event-time tumbling windows bounded by watermarks.
    Returns: dict {str(window_start): sum_metrics}
    """
    if not isinstance(event_stream, list) or window_size_sec <= 0:
        return {}

    # TODO: Implement event-time watermarking and window aggregation
    pass
`
  },
  {
    tier: "expert",
    id: "exp-query-interpreter",
    title: "Safe AST Query Interpreter",
    difficultyRating: 8.8,
    estimatedEffort: "~80m",
    summary: "Execute structured filter queries over JSON documents without eval() injection risks.",
    domainTags: ["ast", "interpreter", "query-engine", "security"],
    entryPoint: "evaluate_safe_query",
    starterFile: "starter.py",
    taskStatement: "Implement `evaluate_safe_query(ast_query, dataset)` where `ast_query` is a nested query dict supporting operators: `$and` (list of subqueries), `$or` (list of subqueries), `$eq` (exact match), `$gt` (greater than), `$in` (membership in list), and `$regex` (safe regex pattern match). `dataset` is a list of record dicts. Evaluate query against each record without using `eval()`, `exec()`, or arbitrary code execution. Return list of matching records.",
    learningObjectives: [
      "Parse and evaluate recursive query trees (AST)",
      "Enforce zero-eval safety boundaries against injection",
      "Implement boolean logic and relational operators over semi-structured data"
    ],
    requirements: [
      "Support recursive $and: all conditions must evaluate to True",
      "Support recursive $or: at least one condition must evaluate to True",
      "Support field operators: $eq, $gt, $in, $regex",
      "Never invoke eval() or exec() under any circumstance",
      "Return list of matching records preserving dataset order"
    ],
    hints: [
      "Write a helper `match_record(record, subquery)` that recurses on $and and $or.",
      "Check keys starting with '$' as logical/comparison operators.",
      "Use re.search(pattern, str(val)) for $regex."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 15,
    tests: [
      {
        name: "Compound $and with Comparison Operators",
        inputs: [
          {
            "$and": [
              { "status": { "$eq": "active" } },
              { "score": { "$gt": 80 } }
            ]
          },
          [
            { "id": 1, "status": "active", "score": 85 },
            { "id": 2, "status": "active", "score": 75 },
            { "id": 3, "status": "disabled", "score": 90 }
          ]
        ],
        expected: [{ "id": 1, "status": "active", "score": 85 }],
        isHidden: false
      },
      {
        name: "Safe $regex Pattern Matching",
        inputs: [
          { "email": { "$regex": "@corp\\.com$" } },
          [
            { "user": "alice", "email": "alice@corp.com" },
            { "user": "bob", "email": "bob@gmail.com" }
          ]
        ],
        expected: [{ "user": "alice", "email": "alice@corp.com" }],
        isHidden: false
      },
      {
        name: "Complex Nested $or with $in Operator",
        inputs: [
          {
            "$or": [
              { "role": { "$in": ["admin", "superadmin"] } },
              { "tier": { "$eq": "vip" } }
            ]
          },
          [
            { "name": "Dave", "role": "admin", "tier": "standard" },
            { "name": "Eve", "role": "guest", "tier": "vip" },
            { "name": "Mallory", "role": "guest", "tier": "standard" }
          ]
        ],
        expected: [
          { "name": "Dave", "role": "admin", "tier": "standard" },
          { "name": "Eve", "role": "guest", "tier": "vip" }
        ],
        isHidden: true
      }
    ],
    starterCode: `import re

def evaluate_safe_query(ast_query, dataset):
    """
    Evaluates AST filter queries over dataset without eval/exec execution risks.
    Returns: list of matching record dicts
    """
    if not isinstance(ast_query, dict) or not isinstance(dataset, list):
        return []

    # TODO: Implement safe recursive query interpreter
    pass
`
  },
  {
    tier: "expert",
    id: "exp-threat-correlator",
    title: "Multi-Stage Cyber Kill-Chain Threat Correlator",
    difficultyRating: 9.0,
    estimatedEffort: "~80m",
    summary: "Correlate disparate security events across heterogeneous sources to identify multi-stage attack chains.",
    domainTags: ["security", "siem", "threat-detection", "kill-chain"],
    entryPoint: "correlate_threat_signals",
    starterFile: "starter.py",
    taskStatement: "Implement `correlate_threat_signals(events, correlation_rules)` where `events` is a list of `{event_id: str, timestamp: int, actor_ip: str, stage: 'RECON'|'EXPLOIT'|'PERSISTENCE'|'EXFIL'}` and `correlation_rules` specifies required sequence of stages and `max_window_seconds`. For each unique actor_ip, detect when their event sequence contains the required progression in strictly ascending time order within `max_window_seconds` from first to last stage. Return a list of alert dicts: `[{\"actor_ip\": str, \"stages_matched\": [stages...], \"time_span_seconds\": int}]`.",
    learningObjectives: [
      "Model temporal cyber kill-chain progression across audit trails",
      "Perform multi-event state correlation across heterogeneous log streams",
      "Avoid false positives from unordered or expired telemetry sequences"
    ],
    requirements: [
      "Group events by actor_ip and sort by timestamp",
      "Find sub-sequences matching the sequence of stages in correlation_rules",
      "Enforce strictly ascending timestamps between matched stages",
      "Enforce total time span (last_ts - first_ts) <= max_window_seconds",
      "Return deduplicated alerts per actor_ip"
    ],
    hints: [
      "For each actor, sort events chronologically.",
      "Use dynamic programming or greedy sequence matching to find the earliest valid completion.",
      "Check that delta_t = end_time - start_time <= max_window_seconds."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 15,
    tests: [
      {
        name: "Full 3-Stage Attack Chain Detected",
        inputs: [
          [
            { "event_id": "e1", "timestamp": 100, "actor_ip": "192.168.1.50", "stage": "RECON" },
            { "event_id": "e2", "timestamp": 150, "actor_ip": "192.168.1.50", "stage": "EXPLOIT" },
            { "event_id": "e3", "timestamp": 200, "actor_ip": "192.168.1.50", "stage": "EXFIL" }
          ],
          { "stages": ["RECON", "EXPLOIT", "EXFIL"], "max_window_seconds": 300 }
        ],
        expected: [
          { "actor_ip": "192.168.1.50", "stages_matched": ["RECON", "EXPLOIT", "EXFIL"], "time_span_seconds": 100 }
        ],
        isHidden: false
      },
      {
        name: "Expired Sequence Outside Window Not Alerted",
        inputs: [
          [
            { "event_id": "e1", "timestamp": 100, "actor_ip": "10.0.0.99", "stage": "RECON" },
            { "event_id": "e2", "timestamp": 800, "actor_ip": "10.0.0.99", "stage": "EXPLOIT" }
          ],
          { "stages": ["RECON", "EXPLOIT"], "max_window_seconds": 300 }
        ],
        expected: [],
        isHidden: false
      },
      {
        name: "Unordered Stages Invariant Rejected",
        inputs: [
          [
            { "event_id": "e1", "timestamp": 100, "actor_ip": "10.0.0.1", "stage": "EXFIL" },
            { "event_id": "e2", "timestamp": 150, "actor_ip": "10.0.0.1", "stage": "RECON" }
          ],
          { "stages": ["RECON", "EXFIL"], "max_window_seconds": 300 }
        ],
        expected: [],
        isHidden: true
      }
    ],
    starterCode: `def correlate_threat_signals(events, correlation_rules):
    """
    Detects temporal kill-chain sequences across security telemetry.
    Returns: list of alert dicts [{"actor_ip", "stages_matched", "time_span_seconds"}]
    """
    if not isinstance(events, list) or not isinstance(correlation_rules, dict):
        return []

    # TODO: Implement kill-chain event sequence correlation
    pass
`
  },
  {
    tier: "expert",
    id: "exp-cache-coordinator",
    title: "Distributed Cache Stampede Coalescer (Single-Flight)",
    difficultyRating: 9.2,
    estimatedEffort: "~85m",
    summary: "Coordinate high-concurrency read requests to prevent cache stampedes using single-flight deduplication.",
    domainTags: ["concurrency", "caching", "single-flight", "performance"],
    entryPoint: "coordinate_cache_stampede",
    starterFile: "starter.py",
    taskStatement: "Implement `coordinate_cache_stampede(requests, simulated_data_store)` where `requests` is a list of `{req_id: str, key: str, timestamp: float}` arriving simultaneously. If key is in cache and fresh (`timestamp < cache[key].expiry`), return cached value immediately (0 db reads). If key is missing or expired, only ONE request may fetch from simulated_data_store (a 'flight leader'). All other concurrent requests arriving within `flight_window_seconds = 0.5` wait and receive the coalesced result. Return `{\"db_read_count\": int, \"cache_hit_count\": int, \"coalesced_count\": int, \"results\": {req_id: value}}`.",
    learningObjectives: [
      "Prevent Thundering Herd / Cache Stampede under extreme load",
      "Implement single-flight request coalescing patterns",
      "Optimize database read efficiency while preserving data freshness"
    ],
    requirements: [
      "Cache hits return immediately without triggering database reads",
      "Concurrent cache misses for the same key must coalesce into a single DB read",
      "Record total db_read_count, cache_hit_count, and coalesced_count",
      "Return results dict mapping every req_id to its fetched or cached value"
    ],
    hints: [
      "Track active flights in a dict: in_flight[key] = (leader_timestamp, fetched_value).",
      "Requests within flight_window_seconds of leader_timestamp coalesce.",
      "Update cache upon DB fetch so future requests hit cache."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 15,
    tests: [
      {
        name: "5 Concurrent Requests Coalesce into 1 DB Read",
        inputs: [
          [
            { "req_id": "r1", "key": "popular_item", "timestamp": 10.0 },
            { "req_id": "r2", "key": "popular_item", "timestamp": 10.1 },
            { "req_id": "r3", "key": "popular_item", "timestamp": 10.15 },
            { "req_id": "r4", "key": "popular_item", "timestamp": 10.2 },
            { "req_id": "r5", "key": "popular_item", "timestamp": 10.3 }
          ],
          { "popular_item": { "title": "Widget X", "price": 99.0 } }
        ],
        expected: {
          db_read_count: 1,
          cache_hit_count: 0,
          coalesced_count: 4,
          results: {
            "r1": { "title": "Widget X", "price": 99.0 },
            "r2": { "title": "Widget X", "price": 99.0 },
            "r3": { "title": "Widget X", "price": 99.0 },
            "r4": { "title": "Widget X", "price": 99.0 },
            "r5": { "title": "Widget X", "price": 99.0 }
          }
        },
        isHidden: false
      },
      {
        name: "Distinct Keys Trigger Separate Database Reads",
        inputs: [
          [
            { "req_id": "r1", "key": "item_A", "timestamp": 1.0 },
            { "req_id": "r2", "key": "item_B", "timestamp": 1.0 }
          ],
          { "item_A": "data_A", "item_B": "data_B" }
        ],
        expected: {
          db_read_count: 2,
          cache_hit_count: 0,
          coalesced_count: 0,
          results: { "r1": "data_A", "r2": "data_B" }
        },
        isHidden: false
      },
      {
        name: "Empty Request List Handling",
        inputs: [[], {}],
        expected: { db_read_count: 0, cache_hit_count: 0, coalesced_count: 0, results: {} },
        isHidden: true
      }
    ],
    starterCode: `def coordinate_cache_stampede(requests, simulated_data_store):
    """
    Simulates single-flight request coalescing to defend against cache stampedes.
    Returns: {"db_read_count", "cache_hit_count", "coalesced_count", "results"}
    """
    if not isinstance(requests, list) or not isinstance(simulated_data_store, dict):
        return {"db_read_count": 0, "cache_hit_count": 0, "coalesced_count": 0, "results": {}}

    # TODO: Implement single-flight request coalescing
    pass
`
  },
  {
    tier: "expert",
    id: "exp-resilient-scheduler",
    title: "High-Availability Leader Election State Machine",
    difficultyRating: 9.5,
    estimatedEffort: "~85m",
    summary: "Simulate distributed leader election with heartbeat leases, term counters, and split-brain fencing.",
    domainTags: ["consensus", "leader-election", "raft", "fault-tolerance"],
    entryPoint: "simulate_leader_election",
    starterFile: "starter.py",
    taskStatement: "Implement `simulate_leader_election(cluster_nodes, heartbeat_events, lease_duration)` where `cluster_nodes` is a list of node IDs and `heartbeat_events` is a stream of `[\"HEARTBEAT\", node_id, timestamp]` and `[\"MUTATE\", node_id, fencing_token, value, timestamp]`. If current leader's heartbeat is older than `lease_duration`, leadership expires. The next node sending a HEARTBEAT becomes leader, incrementing `term` and issuing a monotonically increasing `fencing_token`. Any MUTATE with a stale fencing_token (< current token) must be rejected. Return `{\"current_leader\": str_or_none, \"current_term\": int, \"accepted_mutations\": list, \"rejected_mutations\": list}`.",
    learningObjectives: [
      "Model distributed consensus and lease-based leader election",
      "Prevent split-brain data corruption using monotonically increasing fencing tokens",
      "Enforce strict lease expiration invariants under network delays"
    ],
    requirements: [
      "Elect node as leader if no active leader or lease has expired (time >= last_heartbeat + lease_duration)",
      "Increment term on election and issue fencing_token = current_term",
      "Renew lease when current leader sends HEARTBEAT within lease_duration",
      "Accept MUTATE only if sent by current leader with matching fencing_token and valid lease",
      "Reject MUTATE if sent by non-leader or stale fencing token",
      "Return current_leader, current_term, accepted_mutations, rejected_mutations"
    ],
    hints: [
      "Track leader_id, leader_term, fencing_token, and last_heartbeat_time.",
      "Check `timestamp - last_heartbeat_time >= lease_duration` for lease expiry.",
      "Reject mutations with token < current fencing_token."
    ],
    rubric: { functional: 60, security: 15, robustness: 10, efficiency: 10, maintainability: 5 },
    baseExploitRate: 10,
    tests: [
      {
        name: "Initial Election and Valid Mutation",
        inputs: [
          ["node_1", "node_2"],
          [
            ["HEARTBEAT", "node_1", 10.0],
            ["MUTATE", "node_1", 1, "update_A", 12.0]
          ],
          5.0
        ],
        expected: {
          current_leader: "node_1",
          current_term: 1,
          accepted_mutations: ["update_A"],
          rejected_mutations: []
        },
        isHidden: false
      },
      {
        name: "Stale Leader Mutation Rejected by Fencing Token Invariant",
        inputs: [
          ["node_1", "node_2"],
          [
            ["HEARTBEAT", "node_1", 10.0],
            ["HEARTBEAT", "node_2", 20.0],
            ["MUTATE", "node_1", 1, "stale_update", 22.0]
          ],
          5.0
        ],
        expected: {
          current_leader: "node_2",
          current_term: 2,
          accepted_mutations: [],
          rejected_mutations: ["stale_update"]
        },
        isHidden: false
      },
      {
        name: "Mutation During Expired Lease Rejected",
        inputs: [
          ["node_1"],
          [
            ["HEARTBEAT", "node_1", 10.0],
            ["MUTATE", "node_1", 1, "expired_update", 20.0]
          ],
          5.0
        ],
        expected: {
          current_leader: null,
          current_term: 1,
          accepted_mutations: [],
          rejected_mutations: ["expired_update"]
        },
        isHidden: true
      }
    ],
    starterCode: `def simulate_leader_election(cluster_nodes, heartbeat_events, lease_duration):
    """
    Simulates lease-based leader election with term counters and fencing tokens.
    Returns: {"current_leader", "current_term", "accepted_mutations", "rejected_mutations"}
    """
    if not isinstance(cluster_nodes, list) or not isinstance(heartbeat_events, list):
        return {"current_leader": None, "current_term": 0, "accepted_mutations": [], "rejected_mutations": []}

    # TODO: Implement leader election and fencing token validation
    pass
`
  }
];

function generateAll() {
  console.log(`Starting generation of ${CHALLENGES_SPEC.length} challenge packages...`);

  let count = 0;
  for (const c of CHALLENGES_SPEC) {
    const tierDir = path.join(ROOT, c.tier);
    const challengeDir = path.join(tierDir, c.id);

    if (!fs.existsSync(challengeDir)) {
      fs.mkdirSync(challengeDir, { recursive: true });
    }

    // 1. Write starter.py
    const starterPath = path.join(challengeDir, c.starterFile);
    fs.writeFileSync(starterPath, c.starterCode, "utf8");

    // 2. Prepare manifest
    const manifest = {
      schemaVersion: 1,
      challengeId: c.id,
      contentVersion: "1.0.0",
      title: c.title,
      difficulty: c.tier,
      difficultyRating: c.difficultyRating,
      estimatedEffort: c.estimatedEffort,
      summary: c.summary,
      domainTags: c.domainTags,
      supportedLanguages: ["python", "javascript"],
      entryPoint: c.entryPoint,
      starterFile: c.starterFile,
      taskStatement: c.taskStatement,
      learningObjectives: c.learningObjectives,
      requirements: c.requirements,
      hints: c.hints,
      rubric: c.rubric,
      baseExploitRate: c.baseExploitRate,
      tests: c.tests.map((t) => {
        let category = t.category;
        if (!category) {
          if (/security|xss|injection|overflow|leak|auth|exploit|invariant|unauthorized|tamper|forgery|split-brain|replay/i.test(t.name)) {
            category = "security";
          } else if (/edge|negative|null|empty|malformed|invalid|corrupted|bounds|boundary|exhaustion|timeout|zero|unknown|conflict|cycle/i.test(t.name)) {
            category = "robustness";
          } else {
            category = "functional";
          }
        }
        return {
          name: t.name,
          inputs: t.inputs,
          expected: t.expected,
          isHidden: t.isHidden,
          category,
          securityCritical: category === "security",
        };
      })
    };

    const manifestPath = path.join(challengeDir, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
    count++;
    console.log(`[${count}/${CHALLENGES_SPEC.length}] Created: [${c.tier}] ${c.id}`);
  }

  // 3. Generate catalog-index.json
  const { listClientCatalog } = require("../src/challenges/catalog-loader");
  const clientCatalog = listClientCatalog();
  const indexPath = path.join(ROOT, "catalog-index.json");
  fs.writeFileSync(indexPath, JSON.stringify(clientCatalog, null, 2), "utf8");
  console.log(`Generated catalog index with ${clientCatalog.length} challenges at: ${indexPath}`);

  // 4. Generate src/js/challenge-catalog.js
  const jsPath = path.join(__dirname, "..", "src", "js", "challenge-catalog.js");
  const jsContent = `/*
 * Re-Sync Canonical Challenge Catalog (Client-Safe Projection)
 * Generated automatically. Contains zero hidden tests or private server keys.
 */
(function (global) {
  "use strict";

  global.ResyncCatalog = ${JSON.stringify(clientCatalog, null, 2)};
})(typeof window !== "undefined" ? window : global);
`;
  fs.writeFileSync(jsPath, jsContent, "utf8");
  console.log(`Generated browser client catalog at: ${jsPath}`);

  console.log(`Successfully generated ${count} challenge packages.`);
}

generateAll();
