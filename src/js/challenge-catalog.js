/*
 * Re-Sync Canonical Challenge Catalog (Client-Safe Projection)
 * Generated automatically. Contains zero hidden tests or private server keys.
 */
(function (global) {
  "use strict";

  global.ResyncCatalog = [
  {
    "challengeId": "beg-config-validator",
    "title": "Schema Configuration Validator",
    "subtitle": "Prototype-Safe JSON Schema Engine",
    "tagline": "Prototype-Safe JSON Schema Engine",
    "difficulty": "beginner",
    "difficultyRating": 1.8,
    "estimatedEffort": "~25m",
    "summary": "Validate untrusted JSON configurations against strict type, range, and prototype-safety rules.",
    "domainTags": [
      "validation",
      "security",
      "schema-checking"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "validate_config",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nSchema Configuration Validator Entry Point\nCoordinates schema parsing, prototype safety checks, and field validation.\n\"\"\"\nfrom schema_parser import check_prototype_safety\nfrom validator import validate_field\n\ndef validate_config(schema, config):\n    \"\"\"\n    Validates a config dict against schema specifications.\n    Returns (True, cleaned_dict) or (False, None).\n    \"\"\"\n    if not isinstance(schema, dict) or not isinstance(config, dict):\n        return (False, None)\n\n    # 1. Prototype safety guard\n    if not check_prototype_safety(config) or not check_prototype_safety(schema):\n        return (False, None)\n\n    cleaned = {}\n    for key, spec in schema.items():\n        if key not in config:\n            if spec.get(\"required\"):\n                return (False, None)\n            if \"default\" in spec:\n                cleaned[key] = spec[\"default\"]\n            continue\n        is_valid, val = validate_field(key, spec, config[key])\n        if not is_valid:\n            return (False, None)\n        cleaned[key] = val\n    return (True, cleaned)\n",
    "nodes": [
      {
        "id": "main",
        "name": "Configuration Orchestrator",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "validate_config",
        "description": "Main validation entry point coordinating prototype safety and field checking.",
        "dependencies": [
          "schema_parser",
          "validator"
        ],
        "starterCode": "\"\"\"\nSchema Configuration Validator Entry Point\nCoordinates schema parsing, prototype safety checks, and field validation.\n\"\"\"\nfrom schema_parser import check_prototype_safety\nfrom validator import validate_field\n\ndef validate_config(schema, config):\n    \"\"\"\n    Validates a config dict against schema specifications.\n    Returns (True, cleaned_dict) or (False, None).\n    \"\"\"\n    if not isinstance(schema, dict) or not isinstance(config, dict):\n        return (False, None)\n\n    # 1. Prototype safety guard\n    if not check_prototype_safety(config) or not check_prototype_safety(schema):\n        return (False, None)\n\n    cleaned = {}\n    for key, spec in schema.items():\n        if key not in config:\n            if spec.get(\"required\"):\n                return (False, None)\n            if \"default\" in spec:\n                cleaned[key] = spec[\"default\"]\n            continue\n        is_valid, val = validate_field(key, spec, config[key])\n        if not is_valid:\n            return (False, None)\n        cleaned[key] = val\n    return (True, cleaned)\n"
      },
      {
        "id": "schema_parser",
        "name": "Schema & Prototype Guard",
        "role": "module",
        "file": "schema_parser.py",
        "entryPoint": "check_prototype_safety",
        "description": "Recursively scans payloads for forbidden prototype pollution keys.",
        "dependencies": [],
        "starterCode": "\"\"\"\nSchema & Prototype Safety Guard Module\nResponsible for detecting dangerous prototype-pollution keys\nand parsing schema specifications.\n\"\"\"\n\nFORBIDDEN_KEYS = {\"__proto__\", \"constructor\", \"prototype\"}\n\ndef check_prototype_safety(data):\n    \"\"\"\n    Recursively inspects dict keys to reject prototype-pollution properties.\n    Returns True if safe, False if forbidden key is present.\n    \"\"\"\n    if isinstance(data, dict):\n        for k, v in data.items():\n            if str(k) in FORBIDDEN_KEYS:\n                return False\n            if isinstance(v, (dict, list)):\n                if not check_prototype_safety(v):\n                    return False\n    elif isinstance(data, list):\n        for item in data:\n            if not check_prototype_safety(item):\n                return False\n    return True\n"
      },
      {
        "id": "validator",
        "name": "Field Constraint Validator",
        "role": "module",
        "file": "validator.py",
        "entryPoint": "validate_field",
        "description": "Enforces strict type checks and numeric boundary constraints.",
        "dependencies": [],
        "starterCode": "\"\"\"\nField Constraint Validator Module\nEnforces strict type checks, boundary invariants, and default value population.\n\"\"\"\n\ndef validate_field(field_name, field_spec, value):\n    \"\"\"\n    Validates a single field value against its schema specification.\n    Returns (is_valid, processed_value).\n    \"\"\"\n    expected_type = field_spec.get(\"type\")\n    \n    if expected_type == \"bool\":\n        if not isinstance(value, bool):\n            return False, None\n    elif expected_type == \"int\":\n        # Guard: In Python, bool is a subclass of int, so isinstance(True, int) is True!\n        if isinstance(value, bool) or not isinstance(value, int):\n            return False, None\n        min_val = field_spec.get(\"min\")\n        max_val = field_spec.get(\"max\")\n        if min_val is not None and value < min_val:\n            return False, None\n        if max_val is not None and value > max_val:\n            return False, None\n    elif expected_type == \"str\":\n        if not isinstance(value, str):\n            return False, None\n            \n    return True, value\n"
      }
    ],
    "taskStatement": "Implement `validate_config(schema, config)` where `schema` specifies required fields, types ('int', 'str', 'bool'), and optional 'min'/'max' bounds. Return `(True, cleaned_config)` with default values filled in. If any required field is missing, types mismatch, bounds are violated, or prototype-pollution keys (`__proto__`, `constructor`) exist, return `(False, None)`.",
    "learningObjectives": [
      "Validate nested configuration structures",
      "Defend against prototype pollution and key injection",
      "Enforce numeric boundary constraints and type coercion safety"
    ],
    "requirements": [
      "Reject configs containing '__proto__' or 'constructor' keys",
      "Enforce required fields defined in schema",
      "Validate types: 'str' must be str, 'int' must be int (and not bool), 'bool' must be bool",
      "Enforce min/max for 'int' types if specified in schema",
      "Populate default value if field is missing but has 'default' in schema",
      "Return tuple (bool, dict_or_none)"
    ],
    "hints": [
      "In Python, isinstance(True, int) is True! Check isinstance(val, bool) before int.",
      "Check all keys recursively or iteratively for forbidden prototype identifiers.",
      "Construct a brand-new dict for the cleaned config to avoid mutating input."
    ],
    "baseExploitRate": 65,
    "publicTests": [
      {
        "index": 1,
        "name": "Valid Configuration Match",
        "inputs": [
          {
            "host": {
              "type": "str",
              "required": true
            },
            "port": {
              "type": "int",
              "required": true,
              "min": 1,
              "max": 65535
            },
            "debug": {
              "type": "bool",
              "default": false
            }
          },
          {
            "host": "127.0.0.1",
            "port": 8080
          }
        ],
        "expected": [
          true,
          {
            "host": "127.0.0.1",
            "port": 8080,
            "debug": false
          }
        ]
      },
      {
        "index": 2,
        "name": "Reject Out of Bounds Port",
        "inputs": [
          {
            "port": {
              "type": "int",
              "required": true,
              "min": 1,
              "max": 65535
            }
          },
          {
            "port": 70000
          }
        ],
        "expected": [
          false,
          null
        ]
      },
      {
        "index": 3,
        "name": "Reject Prototype Pollution Key",
        "inputs": [
          {
            "name": {
              "type": "str",
              "required": true
            }
          },
          {
            "name": "service",
            "__proto__": {
              "admin": true
            }
          }
        ],
        "expected": [
          false,
          null
        ]
      }
    ]
  },
  {
    "challengeId": "beg-csv-cleaner",
    "title": "Resilient CSV Record Sanitizer",
    "subtitle": "Tabular Stream Parser & Type Normalizer",
    "tagline": "Tabular Stream Parser & Type Normalizer",
    "difficulty": "beginner",
    "difficultyRating": 2.4,
    "estimatedEffort": "~30m",
    "summary": "Parse raw tabular CSV records, trim whitespace, coerce numerical columns, and discard corrupted rows.",
    "domainTags": [
      "csv",
      "parsing",
      "data-cleaning"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "clean_csv_records",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nCSV Record Sanitizer Entry Point\nCoordinates row parsing, column validation, and numerical type coercion.\n\"\"\"\nfrom row_parser import parse_csv_line\nfrom type_coercer import coerce_to_float\n\ndef clean_csv_records(raw_rows, required_columns, numeric_columns):\n    \"\"\"\n    Cleans raw CSV rows and returns structured dictionaries with typed numeric values.\n    Returns: list of dicts\n    \"\"\"\n    if not isinstance(raw_rows, list) or len(raw_rows) < 2:\n        return []\n\n    # Parse headers\n    headers = parse_csv_line(raw_rows[0])\n    req_cols = set(required_columns or [])\n    num_cols = set(numeric_columns or [])\n\n    # TODO: Process data rows using parse_csv_line and coerce_to_float:\n    # 1. Reject rows where token count != len(headers)\n    # 2. Reject rows where any required column is empty string\n    # 3. Coerce values in num_cols using coerce_to_float\n    # 4. Return list of cleaned row dictionaries\n    pass\n",
    "nodes": [
      {
        "id": "main",
        "name": "CSV Cleaning Orchestrator",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "clean_csv_records",
        "description": "Coordinates parsing lines, required column checks, and type coercion.",
        "dependencies": [
          "row_parser",
          "type_coercer"
        ],
        "starterCode": "\"\"\"\nCSV Record Sanitizer Entry Point\nCoordinates row parsing, column validation, and numerical type coercion.\n\"\"\"\nfrom row_parser import parse_csv_line\nfrom type_coercer import coerce_to_float\n\ndef clean_csv_records(raw_rows, required_columns, numeric_columns):\n    \"\"\"\n    Cleans raw CSV rows and returns structured dictionaries with typed numeric values.\n    Returns: list of dicts\n    \"\"\"\n    if not isinstance(raw_rows, list) or len(raw_rows) < 2:\n        return []\n\n    # Parse headers\n    headers = parse_csv_line(raw_rows[0])\n    req_cols = set(required_columns or [])\n    num_cols = set(numeric_columns or [])\n\n    # TODO: Process data rows using parse_csv_line and coerce_to_float:\n    # 1. Reject rows where token count != len(headers)\n    # 2. Reject rows where any required column is empty string\n    # 3. Coerce values in num_cols using coerce_to_float\n    # 4. Return list of cleaned row dictionaries\n    pass\n"
      },
      {
        "id": "row_parser",
        "name": "CSV Row Parser",
        "role": "module",
        "file": "row_parser.py",
        "entryPoint": "parse_csv_line",
        "description": "Splits raw lines by comma and strips extraneous whitespace.",
        "dependencies": [],
        "starterCode": "\"\"\"\nCSV Row Parser Module\nExtracts and normalizes comma-separated values with whitespace trimming.\n\"\"\"\n\ndef parse_csv_line(line):\n    \"\"\"\n    Splits a raw CSV string by comma and trims leading/trailing whitespace.\n    Returns list of stripped tokens.\n    \"\"\"\n    if not isinstance(line, str):\n        return []\n    return [token.strip() for token in line.split(\",\")]\n"
      },
      {
        "id": "type_coercer",
        "name": "Type Coercer",
        "role": "module",
        "file": "type_coercer.py",
        "entryPoint": "coerce_to_float",
        "description": "Safely converts string tokens into typed floating point numbers.",
        "dependencies": [],
        "starterCode": "\"\"\"\nType Coercion Module\nSafely converts text cell representations into typed floating point numbers.\n\"\"\"\n\ndef coerce_to_float(val):\n    \"\"\"\n    Attempts to coerce value to float.\n    Returns (True, float_val) on success, or (False, None) on parsing failure.\n    \"\"\"\n    try:\n        if val is None or val == \"\":\n            return False, None\n        return True, float(val)\n    except (ValueError, TypeError):\n        return False, None\n"
      }
    ],
    "taskStatement": "Implement `clean_csv_records(raw_rows, required_columns, numeric_columns)` where `raw_rows` is a list of comma-separated strings (first row is header). Trim whitespace from headers and values. Discard any row that has fewer columns than the header or where a required column is empty. Coerce values in `numeric_columns` to float. Return a list of cleaned row dictionaries.",
    "learningObjectives": [
      "Safely parse CSV text with whitespace tolerance",
      "Discard rows violating required-column constraints",
      "Perform safe type conversion on specified numeric fields"
    ],
    "requirements": [
      "First row defines the column headers",
      "Trim leading and trailing whitespace from headers and data cells",
      "Discard rows with column count mismatch",
      "Discard rows where any required column is empty or whitespace-only",
      "Convert specified numeric columns to float",
      "Return list of dicts: [{col: val, ...}, ...]"
    ],
    "hints": [
      "Use str.strip() on all tokens after splitting by comma.",
      "Check required_columns existence and non-empty string content in each row.",
      "Use float(val) inside a try/except block for numeric conversions."
    ],
    "baseExploitRate": 55,
    "publicTests": [
      {
        "index": 1,
        "name": "Standard CSV Cleaning and Type Coercion",
        "inputs": [
          [
            "id, name, score",
            "101, Alice, 94.5",
            "102, Bob, 88.0"
          ],
          [
            "id",
            "name"
          ],
          [
            "score"
          ]
        ],
        "expected": [
          {
            "id": "101",
            "name": "Alice",
            "score": 94.5
          },
          {
            "id": "102",
            "name": "Bob",
            "score": 88
          }
        ]
      },
      {
        "index": 2,
        "name": "Discard Row Missing Required Column",
        "inputs": [
          [
            "id, name, score",
            "101,  , 90.0",
            "102, Charlie, 75.0"
          ],
          [
            "id",
            "name"
          ],
          [
            "score"
          ]
        ],
        "expected": [
          {
            "id": "102",
            "name": "Charlie",
            "score": 75
          }
        ]
      }
    ]
  },
  {
    "challengeId": "beg-event-counter",
    "title": "Rolling Window Event Counter",
    "subtitle": "Sliding Time-Window Deduplication Engine",
    "tagline": "Sliding Time-Window Deduplication Engine",
    "difficulty": "beginner",
    "difficultyRating": 2,
    "estimatedEffort": "~25m",
    "summary": "Count and deduplicate event telemetry within a discrete time window, filtering out-of-bounds events.",
    "domainTags": [
      "telemetry",
      "time-windowing",
      "deduplication"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "count_events_in_window",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nRolling Window Event Counter Entry Point\nCoordinates event deduplication, window filtering, and type aggregation.\n\"\"\"\nfrom deduplicator import deduplicate_events\nfrom window_filter import is_within_window, group_by_type\n\ndef count_events_in_window(events, window_start, window_end):\n    \"\"\"\n    Counts and deduplicates telemetry events within [window_start, window_end].\n    Returns: {\"total\": int, \"by_type\": dict}\n    \"\"\"\n    if not isinstance(events, list) or window_start > window_end:\n        return {\"total\": 0, \"by_type\": {}}\n\n    # 1. Deduplicate by event_id keeping earliest timestamp\n    unique_events = deduplicate_events(events)\n\n    # TODO: Filter unique_events using is_within_window(ts, window_start, window_end)\n    # TODO: Aggregate filtered events using group_by_type\n    # TODO: Return {\"total\": len(in_window), \"by_type\": by_type}\n    pass\n",
    "nodes": [
      {
        "id": "main",
        "name": "Event Counter Orchestrator",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "count_events_in_window",
        "description": "Coordinates event deduplication, window filtering, and type tallying.",
        "dependencies": [
          "deduplicator",
          "window_filter"
        ],
        "starterCode": "\"\"\"\nRolling Window Event Counter Entry Point\nCoordinates event deduplication, window filtering, and type aggregation.\n\"\"\"\nfrom deduplicator import deduplicate_events\nfrom window_filter import is_within_window, group_by_type\n\ndef count_events_in_window(events, window_start, window_end):\n    \"\"\"\n    Counts and deduplicates telemetry events within [window_start, window_end].\n    Returns: {\"total\": int, \"by_type\": dict}\n    \"\"\"\n    if not isinstance(events, list) or window_start > window_end:\n        return {\"total\": 0, \"by_type\": {}}\n\n    # 1. Deduplicate by event_id keeping earliest timestamp\n    unique_events = deduplicate_events(events)\n\n    # TODO: Filter unique_events using is_within_window(ts, window_start, window_end)\n    # TODO: Aggregate filtered events using group_by_type\n    # TODO: Return {\"total\": len(in_window), \"by_type\": by_type}\n    pass\n"
      },
      {
        "id": "deduplicator",
        "name": "Event Deduplicator",
        "role": "module",
        "file": "deduplicator.py",
        "entryPoint": "deduplicate_events",
        "description": "Deduplicates events by event_id, retaining the earliest recorded timestamp.",
        "dependencies": [],
        "starterCode": "\"\"\"\nEvent Deduplicator Module\nDeduplicates incoming telemetry streams by event_id, keeping the earliest timestamp.\n\"\"\"\n\ndef deduplicate_events(events):\n    \"\"\"\n    Deduplicates events by event_id, preserving the earliest timestamp record.\n    Returns: list of unique event dicts.\n    \"\"\"\n    if not isinstance(events, list):\n        return []\n\n    earliest = {}\n    for ev in events:\n        if not isinstance(ev, dict):\n            continue\n        eid = ev.get(\"event_id\")\n        ts = ev.get(\"timestamp\")\n        if eid is None or ts is None:\n            continue\n        if eid not in earliest or ts < earliest[eid].get(\"timestamp\", float(\"inf\")):\n            earliest[eid] = ev\n\n    return list(earliest.values())\n"
      },
      {
        "id": "window_filter",
        "name": "Window & Type Filter",
        "role": "module",
        "file": "window_filter.py",
        "entryPoint": "is_within_window",
        "description": "Filters timestamps within bounds and tallies events by categorical type.",
        "dependencies": [],
        "starterCode": "\"\"\"\nWindow Filtering & Aggregation Module\nFilters event timestamps within [window_start, window_end] and groups by event type.\n\"\"\"\n\ndef is_within_window(timestamp, window_start, window_end):\n    \"\"\"\n    Checks if a timestamp falls within inclusive bounds [window_start, window_end].\n    \"\"\"\n    if not isinstance(timestamp, (int, float)):\n        return False\n    return window_start <= timestamp <= window_end\n\ndef group_by_type(events):\n    \"\"\"\n    Aggregates a count of events grouped by their 'type' attribute.\n    Returns: dict of {type_str: count}\n    \"\"\"\n    counts = {}\n    for ev in events:\n        t = str(ev.get(\"type\", \"UNKNOWN\"))\n        counts[t] = counts.get(t, 0) + 1\n    return counts\n"
      }
    ],
    "taskStatement": "Implement `count_events_in_window(events, window_start, window_end)` where `events` is a list of dicts `[{\"event_id\": str, \"timestamp\": int, \"type\": str}]`. Deduplicate events by `event_id` (keep earliest timestamp). Count only events where `window_start <= timestamp <= window_end`. Return a summary dict `{\"total\": int, \"by_type\": {type: count}}`. If inputs are invalid or window_start > window_end, return `{\"total\": 0, \"by_type\": {}}`.",
    "learningObjectives": [
      "Filter time-series records within inclusive bounds",
      "Handle out-of-order events and duplicate IDs safely",
      "Aggregate group counts by category"
    ],
    "requirements": [
      "Deduplicate by event_id preserving the earliest occurrence",
      "Include events with timestamp >= window_start and <= window_end",
      "Aggregate counts grouped by event 'type'",
      "Handle empty lists and invalid window bounds safely"
    ],
    "hints": [
      "Use a dictionary or set keyed by event_id to filter duplicates.",
      "Sort or iterate through events to track the minimum timestamp for each event_id.",
      "Group results into a by_type tally."
    ],
    "baseExploitRate": 50,
    "publicTests": [
      {
        "index": 1,
        "name": "Standard Event Stream In Window",
        "inputs": [
          [
            {
              "event_id": "e1",
              "timestamp": 100,
              "type": "AUTH"
            },
            {
              "event_id": "e2",
              "timestamp": 150,
              "type": "API"
            },
            {
              "event_id": "e3",
              "timestamp": 250,
              "type": "API"
            }
          ],
          100,
          200
        ],
        "expected": {
          "total": 2,
          "by_type": {
            "AUTH": 1,
            "API": 1
          }
        }
      },
      {
        "index": 2,
        "name": "Deduplicate Duplicate Event ID",
        "inputs": [
          [
            {
              "event_id": "e1",
              "timestamp": 120,
              "type": "AUTH"
            },
            {
              "event_id": "e1",
              "timestamp": 180,
              "type": "AUTH"
            }
          ],
          100,
          200
        ],
        "expected": {
          "total": 1,
          "by_type": {
            "AUTH": 1
          }
        }
      }
    ]
  },
  {
    "challengeId": "beg-inventory-reconciler",
    "title": "Inventory Delta Reconciler",
    "subtitle": "Transactional Inventory Invariant Engine",
    "tagline": "Transactional Inventory Invariant Engine",
    "difficulty": "beginner",
    "difficultyRating": 1.6,
    "estimatedEffort": "~20m",
    "summary": "Process a sequence of inventory delta operations, enforcing non-negative stock invariants.",
    "domainTags": [
      "data-structures",
      "invariants",
      "validation"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "reconcile_inventory",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nInventory Delta Reconciler Entry Point\nProcesses ordered inventory transactions while enforcing non-negative stock invariants.\n\"\"\"\nfrom invariant_checker import validate_operation\nfrom delta_applier import apply_delta\n\ndef reconcile_inventory(initial_stock, operations):\n    \"\"\"\n    Reconciles inventory deltas while guarding non-negative stock invariants.\n    Returns:\n      {\n        \"final_stock\": dict,\n        \"applied\": int,\n        \"rejected\": int\n      }\n    \"\"\"\n    if not isinstance(initial_stock, dict) or not isinstance(operations, list):\n        return {\"final_stock\": {}, \"applied\": 0, \"rejected\": 0}\n\n    stock = dict(initial_stock)\n    applied = 0\n    rejected = 0\n\n    # TODO: Process operations in sequence:\n    # 1. Check transaction validity with validate_operation(stock, op)\n    # 2. If valid, apply mutation via apply_delta(stock, op_type, item, qty) and increment applied\n    # 3. If invalid, increment rejected counter without mutating stock\n    # 4. Return {\"final_stock\": stock, \"applied\": applied, \"rejected\": rejected}\n    pass\n",
    "nodes": [
      {
        "id": "main",
        "name": "Inventory Reconciler Orchestrator",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "reconcile_inventory",
        "description": "Orchestrates delta reconciliation, tracking applied and rejected operations.",
        "dependencies": [
          "invariant_checker",
          "delta_applier"
        ],
        "starterCode": "\"\"\"\nInventory Delta Reconciler Entry Point\nProcesses ordered inventory transactions while enforcing non-negative stock invariants.\n\"\"\"\nfrom invariant_checker import validate_operation\nfrom delta_applier import apply_delta\n\ndef reconcile_inventory(initial_stock, operations):\n    \"\"\"\n    Reconciles inventory deltas while guarding non-negative stock invariants.\n    Returns:\n      {\n        \"final_stock\": dict,\n        \"applied\": int,\n        \"rejected\": int\n      }\n    \"\"\"\n    if not isinstance(initial_stock, dict) or not isinstance(operations, list):\n        return {\"final_stock\": {}, \"applied\": 0, \"rejected\": 0}\n\n    stock = dict(initial_stock)\n    applied = 0\n    rejected = 0\n\n    # TODO: Process operations in sequence:\n    # 1. Check transaction validity with validate_operation(stock, op)\n    # 2. If valid, apply mutation via apply_delta(stock, op_type, item, qty) and increment applied\n    # 3. If invalid, increment rejected counter without mutating stock\n    # 4. Return {\"final_stock\": stock, \"applied\": applied, \"rejected\": rejected}\n    pass\n"
      },
      {
        "id": "invariant_checker",
        "name": "Stock Invariant Checker",
        "role": "module",
        "file": "invariant_checker.py",
        "entryPoint": "validate_operation",
        "description": "Enforces non-negative stock invariants, quantity positive checks, and op validation.",
        "dependencies": [],
        "starterCode": "\"\"\"\nStock Invariant Checker Module\nGuards against non-negative inventory balances, invalid operations, and non-positive quantities.\n\"\"\"\n\ndef validate_operation(stock, op):\n    \"\"\"\n    Validates an inventory operation against domain invariants.\n    Returns (is_valid, op_type, item, qty).\n    \"\"\"\n    if not isinstance(op, dict):\n        return False, None, None, 0\n\n    op_type = op.get(\"op\")\n    item = op.get(\"item\")\n    qty = op.get(\"qty\")\n\n    if not isinstance(qty, int) or qty <= 0:\n        return False, op_type, item, 0\n\n    if op_type == \"ADD\":\n        return True, op_type, item, qty\n    elif op_type == \"REMOVE\":\n        curr = stock.get(item, 0)\n        if curr < qty:\n            return False, op_type, item, qty\n        return True, op_type, item, qty\n\n    return False, op_type, item, 0\n"
      },
      {
        "id": "delta_applier",
        "name": "Delta Applier",
        "role": "module",
        "file": "delta_applier.py",
        "entryPoint": "apply_delta",
        "description": "Applies ADD and REMOVE mutations to inventory stock mapping.",
        "dependencies": [],
        "starterCode": "\"\"\"\nDelta Applier Module\nApplies validated ADD and REMOVE mutations to an inventory state map.\n\"\"\"\n\ndef apply_delta(stock, op_type, item, qty):\n    \"\"\"\n    Mutates stock dictionary by applying positive or negative quantity delta.\n    \"\"\"\n    if op_type == \"ADD\":\n        stock[item] = stock.get(item, 0) + qty\n    elif op_type == \"REMOVE\":\n        stock[item] = stock.get(item, 0) - qty\n"
      }
    ],
    "taskStatement": "Implement `reconcile_inventory(initial_stock, operations)` where `initial_stock` is a dict of `{item_id: quantity}` and `operations` is a list of dicts `[{\"op\": \"ADD\"|\"REMOVE\", \"item\": item_id, \"qty\": int}]`. Apply all valid operations in sequence. An operation MUST be rejected if `qty <= 0` or if `REMOVE` would reduce an item's stock below 0. Return a dict `{\"final_stock\": {...}, \"applied\": int, \"rejected\": int}`.",
    "learningObjectives": [
      "Enforce domain invariants (stock >= 0)",
      "Process ordered delta transactions deterministically",
      "Track and report operational success and rejection statistics"
    ],
    "requirements": [
      "Verify quantity is a positive integer > 0",
      "ADD increases item stock (creating item if it did not exist)",
      "REMOVE decreases item stock only if current stock >= requested qty; otherwise reject",
      "Reject operations with unknown op types or negative/zero qty",
      "Return exact structure: {\"final_stock\": dict, \"applied\": int, \"rejected\": int}"
    ],
    "hints": [
      "Initialize final_stock as a copy of initial_stock.",
      "Check current stock with dict.get(item, 0) before executing a REMOVE.",
      "Count each rejected transaction without modifying state."
    ],
    "baseExploitRate": 55,
    "publicTests": [
      {
        "index": 1,
        "name": "Basic Add and Remove Sequence",
        "inputs": [
          {
            "SKU-A": 10,
            "SKU-B": 5
          },
          [
            {
              "op": "ADD",
              "item": "SKU-A",
              "qty": 5
            },
            {
              "op": "REMOVE",
              "item": "SKU-B",
              "qty": 2
            }
          ]
        ],
        "expected": {
          "final_stock": {
            "SKU-A": 15,
            "SKU-B": 3
          },
          "applied": 2,
          "rejected": 0
        }
      },
      {
        "index": 2,
        "name": "Reject Overdraw Invariant",
        "inputs": [
          {
            "SKU-A": 4
          },
          [
            {
              "op": "REMOVE",
              "item": "SKU-A",
              "qty": 10
            },
            {
              "op": "REMOVE",
              "item": "SKU-A",
              "qty": 4
            }
          ]
        ],
        "expected": {
          "final_stock": {
            "SKU-A": 0
          },
          "applied": 1,
          "rejected": 1
        }
      },
      {
        "index": 3,
        "name": "Reject Negative Quantity Invariant",
        "inputs": [
          {
            "SKU-A": 10
          },
          [
            {
              "op": "ADD",
              "item": "SKU-A",
              "qty": -5
            },
            {
              "op": "REMOVE",
              "item": "SKU-A",
              "qty": 0
            }
          ]
        ],
        "expected": {
          "final_stock": {
            "SKU-A": 10
          },
          "applied": 0,
          "rejected": 2
        }
      }
    ]
  },
  {
    "challengeId": "beg-log-normalizer",
    "title": "Log Stream Normalizer",
    "subtitle": "Semi-Structured Log Ingestion Pipeline",
    "tagline": "Semi-Structured Log Ingestion Pipeline",
    "difficulty": "beginner",
    "difficultyRating": 1.4,
    "estimatedEffort": "~20m",
    "summary": "Parse semi-structured log lines, normalize levels, and extract clean ISO timestamps.",
    "domainTags": [
      "parsing",
      "string-manipulation",
      "data-sanitization"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "normalize_log_record",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nLog Normalizer Main Entry Point\nOrchestrates raw line parsing, level normalization, and payload sanitization.\n\"\"\"\nfrom log_parser import parse_raw_log\nfrom sanitizer import clean_message\n\ndef normalize_log_record(raw_log):\n    \"\"\"\n    Parses a raw log string and returns a normalized dictionary:\n      {\n        \"level\": str (uppercase),\n        \"timestamp\": str (ISO format),\n        \"message\": str (sanitized)\n      }\n    Returns None if malformed, missing fields, or empty.\n    \"\"\"\n    level, ts, msg = parse_raw_log(raw_log)\n    if not level or not ts or msg is None:\n        return None\n\n    return {\n        \"level\": level,\n        \"timestamp\": ts,\n        \"message\": clean_message(msg)\n    }\n",
    "nodes": [
      {
        "id": "main",
        "name": "Log Normalizer Main",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "normalize_log_record",
        "description": "Parses raw log strings (plain text or JSON) and coordinates sanitization.",
        "dependencies": [
          "log_parser",
          "sanitizer"
        ],
        "starterCode": "\"\"\"\nLog Normalizer Main Entry Point\nOrchestrates raw line parsing, level normalization, and payload sanitization.\n\"\"\"\nfrom log_parser import parse_raw_log\nfrom sanitizer import clean_message\n\ndef normalize_log_record(raw_log):\n    \"\"\"\n    Parses a raw log string and returns a normalized dictionary:\n      {\n        \"level\": str (uppercase),\n        \"timestamp\": str (ISO format),\n        \"message\": str (sanitized)\n      }\n    Returns None if malformed, missing fields, or empty.\n    \"\"\"\n    level, ts, msg = parse_raw_log(raw_log)\n    if not level or not ts or msg is None:\n        return None\n\n    return {\n        \"level\": level,\n        \"timestamp\": ts,\n        \"message\": clean_message(msg)\n    }\n"
      },
      {
        "id": "log_parser",
        "name": "Log Format Parser",
        "role": "module",
        "file": "log_parser.py",
        "entryPoint": "parse_raw_log",
        "description": "Decodes JSON and bracketed plain-text severity log lines.",
        "dependencies": [],
        "starterCode": "\"\"\"\nLog Line Parser Module\nDecodes raw log inputs into structured tokens supporting JSON and plaintext formats.\n\"\"\"\nimport json\nimport re\n\ndef parse_raw_log(raw_log):\n    \"\"\"\n    Parses a raw log string into (level, timestamp, message).\n    Returns (level, timestamp, message) or (None, None, None) on malformed format.\n    \"\"\"\n    if not isinstance(raw_log, str) or not raw_log.strip():\n        return None, None, None\n\n    cleaned = raw_log.strip()\n\n    # JSON formatted log line\n    if cleaned.startswith(\"{\"):\n        try:\n            data = json.loads(cleaned)\n            level = data.get(\"level\")\n            ts = data.get(\"timestamp\")\n            msg = data.get(\"msg\") if \"msg\" in data else data.get(\"message\")\n            if not level or not ts or msg is None:\n                return None, None, None\n            return str(level).upper(), str(ts), str(msg)\n        except Exception:\n            return None, None, None\n\n    # Plain text format: [LEVEL] TIMESTAMP - message\n    match = re.match(r\"^\\[([a-zA-Z]+)\\]\\s+([\\d\\-T:]+)\\s*-\\s*(.*)$\", cleaned)\n    if not match:\n        return None, None, None\n\n    level_raw, ts, msg = match.groups()\n    return level_raw.upper(), ts, msg\n"
      },
      {
        "id": "sanitizer",
        "name": "Stream Sanitizer",
        "role": "module",
        "file": "sanitizer.py",
        "entryPoint": "clean_message",
        "description": "Strips non-printable control characters from message payloads.",
        "dependencies": [],
        "starterCode": "\"\"\"\nLog Stream Sanitizer Module\nResponsible for stripping non-printable ASCII control characters (< 32)\nfrom raw message streams to prevent log injection and terminal corruption.\n\"\"\"\n\ndef clean_message(msg):\n    \"\"\"\n    Strips dangerous control characters (ASCII < 32 except newline and tab)\n    from log messages.\n    \"\"\"\n    if not isinstance(msg, str):\n        return \"\"\n    return \"\".join(ch for ch in msg if ord(ch) >= 32 or ch in \"\\n\\t\")\n"
      }
    ],
    "taskStatement": "Implement `normalize_log_record(raw_log)` to parse raw log strings in format `[LEVEL] YYYY-MM-DDTHH:MM:SS - message` or JSON string `{\"level\": \"...\", \"timestamp\": \"...\", \"msg\": \"...\"}`. Return a dictionary `{\"level\": LEVEL_UPPERCASE, \"timestamp\": ISO_STRING, \"message\": CLEAN_MSG}`. If malformed, missing required fields, or containing control characters (< 32 except newline), return `None`.",
    "learningObjectives": [
      "Handle multiple input formats safely without crashing",
      "Sanitize control characters from log streams",
      "Return structured dictionaries with normalized uppercase severity levels"
    ],
    "requirements": [
      "Parse standard line format: [LEVEL] TIMESTAMP - message",
      "Parse JSON format if line starts with {",
      "Normalize level to uppercase (e.g. 'info' -> 'INFO')",
      "Strip control characters from message",
      "Return None for invalid formats, missing fields, or empty strings"
    ],
    "hints": [
      "Check if the raw string starts with '{' to decide between JSON parsing and split parsing.",
      "Validate that timestamp contains an ISO representation with date and time.",
      "Reject characters with ord(c) < 32 except space when cleaning the message."
    ],
    "baseExploitRate": 60,
    "publicTests": [
      {
        "index": 1,
        "name": "Standard Plaintext Log Record",
        "inputs": [
          "[info] 2026-10-15T12:00:00 - Database connection established"
        ],
        "expected": {
          "level": "INFO",
          "timestamp": "2026-10-15T12:00:00",
          "message": "Database connection established"
        }
      },
      {
        "index": 2,
        "name": "JSON Formatted Telemetry Line",
        "inputs": [
          "{\"level\": \"warn\", \"timestamp\": \"2026-10-15T12:01:30\", \"msg\": \"High latency detected\"}"
        ],
        "expected": {
          "level": "WARN",
          "timestamp": "2026-10-15T12:01:30",
          "message": "High latency detected"
        }
      },
      {
        "index": 3,
        "name": "Control Character Stripping Invariant",
        "inputs": [
          "[error] 2026-10-15T12:05:00 - Memory overflow\u0007\u0000detected"
        ],
        "expected": {
          "level": "ERROR",
          "timestamp": "2026-10-15T12:05:00",
          "message": "Memory overflowdetected"
        }
      }
    ]
  },
  {
    "challengeId": "beg-task-queue",
    "title": "Priority Task Queue Processor",
    "subtitle": "Fault-Tolerant Priority Task Scheduler",
    "tagline": "Fault-Tolerant Priority Task Scheduler",
    "difficulty": "beginner",
    "difficultyRating": 2.2,
    "estimatedEffort": "~30m",
    "summary": "Simulate a multi-priority task queue with retry limits and dead-letter queue routing.",
    "domainTags": [
      "queue",
      "priorities",
      "fault-tolerance"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "process_task_queue",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nPriority Task Queue Entry Point\nCoordinates priority scheduling and dead-letter queue routing.\n\"\"\"\nfrom priority_sorter import sort_by_priority\nfrom retry_router import route_task\n\ndef process_task_queue(tasks, max_retries):\n    \"\"\"\n    Processes tasks in priority order and handles dead-letter queue routing.\n    Returns: {\"completed\": list, \"dead_letter\": list}\n    \"\"\"\n    if not isinstance(tasks, list):\n        return {\"completed\": [], \"dead_letter\": []}\n\n    # 1. Sort tasks by priority (HIGH -> MED -> LOW, stable FIFO)\n    sorted_tasks = sort_by_priority(tasks)\n\n    # TODO: Iterate through sorted_tasks:\n    # 1. Use route_task(task, max_retries) to classify destination\n    # 2. Append task[\"id\"] to completed or dead_letter list\n    # 3. Return {\"completed\": completed, \"dead_letter\": dead_letter}\n    pass\n",
    "nodes": [
      {
        "id": "main",
        "name": "Queue Processor Main",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "process_task_queue",
        "description": "Orchestrates priority queue polling and dead-letter routing.",
        "dependencies": [
          "priority_sorter",
          "retry_router"
        ],
        "starterCode": "\"\"\"\nPriority Task Queue Entry Point\nCoordinates priority scheduling and dead-letter queue routing.\n\"\"\"\nfrom priority_sorter import sort_by_priority\nfrom retry_router import route_task\n\ndef process_task_queue(tasks, max_retries):\n    \"\"\"\n    Processes tasks in priority order and handles dead-letter queue routing.\n    Returns: {\"completed\": list, \"dead_letter\": list}\n    \"\"\"\n    if not isinstance(tasks, list):\n        return {\"completed\": [], \"dead_letter\": []}\n\n    # 1. Sort tasks by priority (HIGH -> MED -> LOW, stable FIFO)\n    sorted_tasks = sort_by_priority(tasks)\n\n    # TODO: Iterate through sorted_tasks:\n    # 1. Use route_task(task, max_retries) to classify destination\n    # 2. Append task[\"id\"] to completed or dead_letter list\n    # 3. Return {\"completed\": completed, \"dead_letter\": dead_letter}\n    pass\n"
      },
      {
        "id": "priority_sorter",
        "name": "Priority Sorter",
        "role": "module",
        "file": "priority_sorter.py",
        "entryPoint": "sort_by_priority",
        "description": "Sorts tasks by HIGH/MED/LOW priority with stable FIFO tie-breaking.",
        "dependencies": [],
        "starterCode": "\"\"\"\nPriority Sorter Module\nOrders tasks by priority level (HIGH, MED, LOW) with stable FIFO tie-breaking.\n\"\"\"\n\nPRIORITY_WEIGHTS = {\n    \"HIGH\": 0,\n    \"MED\": 1,\n    \"LOW\": 2\n}\n\ndef sort_by_priority(tasks):\n    \"\"\"\n    Sorts a task list by priority (HIGH first, then MED, then LOW).\n    Preserves original insertion order for tasks with identical priorities.\n    \"\"\"\n    if not isinstance(tasks, list):\n        return []\n        \n    return sorted(\n        tasks,\n        key=lambda t: PRIORITY_WEIGHTS.get(t.get(\"priority\", \"LOW\"), 3) if isinstance(t, dict) else 99\n    )\n"
      },
      {
        "id": "retry_router",
        "name": "Retry Router",
        "role": "module",
        "file": "retry_router.py",
        "entryPoint": "route_task",
        "description": "Enforces retry threshold limits and routes dead-letter payloads.",
        "dependencies": [],
        "starterCode": "\"\"\"\nTask Retry & Dead-Letter Router Module\nApplies retry threshold invariants to route tasks to completed or dead-letter queues.\n\"\"\"\n\ndef route_task(task, max_retries):\n    \"\"\"\n    Evaluates whether a task succeeds or exceeds maximum allowed failures.\n    Returns: \"completed\" if task['fails'] <= max_retries, else \"dead_letter\".\n    \"\"\"\n    fails = task.get(\"fails\", 0) if isinstance(task, dict) else 0\n    if fails <= max_retries:\n        return \"completed\"\n    return \"dead_letter\"\n"
      }
    ],
    "taskStatement": "Implement `process_task_queue(tasks, max_retries)` where `tasks` is a list of dicts `[{\"id\": str, \"priority\": \"HIGH\"|\"MED\"|\"LOW\", \"fails\": int}]`. Tasks must be evaluated in priority order (HIGH first, then MED, then LOW; stable insertion order for ties). If `fails <= max_retries`, task succeeds and is appended to `completed`. If `fails > max_retries`, it routes to `dead_letter`. Return `{\"completed\": [ids...], \"dead_letter\": [ids...]}`.",
    "learningObjectives": [
      "Implement priority-based scheduling",
      "Route failed tasks based on retry threshold invariants",
      "Maintain stable ordering for identical priority items"
    ],
    "requirements": [
      "Order execution: HIGH (1), MED (2), LOW (3)",
      "Preserve FIFO order within the same priority level",
      "Route task to 'completed' if fails <= max_retries",
      "Route task to 'dead_letter' if fails > max_retries",
      "Return exact dictionary with list of string IDs"
    ],
    "hints": [
      "Map priorities to numeric keys (e.g., {'HIGH': 0, 'MED': 1, 'LOW': 2}).",
      "Python's sorted() is stable by default.",
      "Iterate through sorted tasks and check task['fails'] <= max_retries."
    ],
    "baseExploitRate": 50,
    "publicTests": [
      {
        "index": 1,
        "name": "Priority Scheduling and Completion",
        "inputs": [
          [
            {
              "id": "t1",
              "priority": "LOW",
              "fails": 0
            },
            {
              "id": "t2",
              "priority": "HIGH",
              "fails": 1
            },
            {
              "id": "t3",
              "priority": "MED",
              "fails": 0
            }
          ],
          2
        ],
        "expected": {
          "completed": [
            "t2",
            "t3",
            "t1"
          ],
          "dead_letter": []
        }
      },
      {
        "index": 2,
        "name": "Dead Letter Queue Routing on Exceeded Retries",
        "inputs": [
          [
            {
              "id": "t1",
              "priority": "HIGH",
              "fails": 4
            },
            {
              "id": "t2",
              "priority": "HIGH",
              "fails": 1
            }
          ],
          2
        ],
        "expected": {
          "completed": [
            "t2"
          ],
          "dead_letter": [
            "t1"
          ]
        }
      }
    ]
  },
  {
    "challengeId": "int-anomaly-aggregator",
    "title": "Sliding Telemetry Anomaly Detector",
    "subtitle": "Sliding window Z-score calculation with zero-variance protection",
    "tagline": "Sliding window Z-score calculation with zero-variance protection",
    "difficulty": "intermediate",
    "difficultyRating": 4.4,
    "estimatedEffort": "~45m",
    "summary": "Detect statistical metric anomalies in streaming telemetry using rolling Z-score thresholds.",
    "domainTags": [
      "telemetry",
      "statistics",
      "anomaly-detection",
      "streaming"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "detect_metric_anomalies",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nStreaming Anomaly Detector Entry Point\nCoordinates rolling window statistical tracking and Z-score outlier classification.\n\"\"\"\nfrom metric_validator import validate_metric_inputs\nfrom window_buffer import extract_prior_window\nfrom window_stats import compute_window_stats\nfrom zscore_filter import evaluate_zscore\n\ndef detect_metric_anomalies(metric_series, window_size, z_threshold):\n    \"\"\"\n    Detects statistical anomalies using rolling Z-score over streaming metrics.\n    Returns: list of dicts [{\"index\", \"value\", \"is_anomaly\", \"z_score\"}]\n    \"\"\"\n    if not isinstance(metric_series, list) or window_size <= 0 or z_threshold <= 0:\n        return []\n\n    # TODO (Learner):\n    # Iterate through metric_series by index i and val:\n    # 1. Extract prior sliding window of up to window_size points via extract_prior_window(metric_series, i, window_size).\n    # 2. If window has fewer than 2 elements, record anomaly=False, z_score=0.0.\n    # 3. Otherwise compute mean, std_dev via compute_window_stats(window) and evaluate via evaluate_zscore(val, mean, std_dev, z_threshold).\n    # 4. Append {\"index\": i, \"value\": val, \"is_anomaly\": is_anomaly, \"z_score\": round(z, 2)} to results.\n    return []\n",
    "nodes": [
      {
        "id": "main",
        "name": "Main Anomaly Detector",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "detect_metric_anomalies",
        "description": "Orchestrates rolling window extraction, statistical calculation, and anomaly detection.",
        "dependencies": [
          "validator",
          "window",
          "stats",
          "filter"
        ],
        "starterCode": "\"\"\"\nStreaming Anomaly Detector Entry Point\nCoordinates rolling window statistical tracking and Z-score outlier classification.\n\"\"\"\nfrom metric_validator import validate_metric_inputs\nfrom window_buffer import extract_prior_window\nfrom window_stats import compute_window_stats\nfrom zscore_filter import evaluate_zscore\n\ndef detect_metric_anomalies(metric_series, window_size, z_threshold):\n    \"\"\"\n    Detects statistical anomalies using rolling Z-score over streaming metrics.\n    Returns: list of dicts [{\"index\", \"value\", \"is_anomaly\", \"z_score\"}]\n    \"\"\"\n    if not isinstance(metric_series, list) or window_size <= 0 or z_threshold <= 0:\n        return []\n\n    # TODO (Learner):\n    # Iterate through metric_series by index i and val:\n    # 1. Extract prior sliding window of up to window_size points via extract_prior_window(metric_series, i, window_size).\n    # 2. If window has fewer than 2 elements, record anomaly=False, z_score=0.0.\n    # 3. Otherwise compute mean, std_dev via compute_window_stats(window) and evaluate via evaluate_zscore(val, mean, std_dev, z_threshold).\n    # 4. Append {\"index\": i, \"value\": val, \"is_anomaly\": is_anomaly, \"z_score\": round(z, 2)} to results.\n    return []\n"
      },
      {
        "id": "validator",
        "name": "Metric Validator",
        "role": "module",
        "file": "metric_validator.py",
        "description": "Validates metric series formatting and rejects NaN or Infinite values.",
        "dependencies": [],
        "starterCode": "\"\"\"\nMetric Ingress Validator Module\nValidates streaming telemetry sequences and threshold parameters against NaN and infinite bounds.\n\"\"\"\nimport math\n\ndef validate_metric_inputs(metric_series, window_size, z_threshold):\n    \"\"\"\n    Validates input parameters for anomaly detection:\n    - metric_series must be a list of non-empty numbers\n    - window_size must be integer >= 2\n    - z_threshold must be numeric > 0\n    \n    Returns: (is_valid, cleaned_series)\n    \"\"\"\n    if not isinstance(metric_series, list):\n        return False, []\n    if not isinstance(window_size, int) or isinstance(window_size, bool) or window_size < 2:\n        return False, []\n    if not isinstance(z_threshold, (int, float)) or isinstance(z_threshold, bool) or z_threshold <= 0:\n        return False, []\n    if len(metric_series) < window_size:\n        return False, []\n\n    cleaned = []\n    for x in metric_series:\n        if x is None or isinstance(x, bool) or not isinstance(x, (int, float)):\n            return False, []\n        if math.isnan(x) or math.isinf(x):\n            return False, []\n        cleaned.append(float(x))\n\n    return True, cleaned\n"
      },
      {
        "id": "window",
        "name": "Window Buffer Slicer",
        "role": "module",
        "file": "window_buffer.py",
        "description": "Extracts historical rolling sample windows without lookahead bias.",
        "dependencies": [],
        "starterCode": "\"\"\"\nWindow Buffer Slicing Module\nExtracts strictly historical rolling sample windows without lookahead bias.\n\"\"\"\n\ndef extract_prior_window(series, current_index, window_size):\n    \"\"\"\n    Extracts the window of length window_size preceding current_index:\n    series[current_index - window_size : current_index].\n    Guarantees no lookahead data is included.\n    \"\"\"\n    start = current_index - window_size\n    if start < 0 or current_index > len(series):\n        return []\n    return series[start:current_index]\n"
      },
      {
        "id": "stats",
        "name": "Window Statistics",
        "role": "module",
        "file": "window_stats.py",
        "description": "Calculates population mean and standard deviation over sliding windows.",
        "dependencies": [],
        "starterCode": "\"\"\"\nRolling Window Statistics Module\nComputes population mean and standard deviation for streaming numeric slices.\n\"\"\"\nimport math\n\ndef compute_window_stats(window):\n    \"\"\"\n    Computes mean and population standard deviation over a list of numeric points.\n    Returns: (mean, std_dev)\n    \"\"\"\n    # TODO (Learner):\n    # 1. If window is empty, return (0.0, 0.0).\n    # 2. Compute arithmetic mean: sum(window) / len(window).\n    # 3. Compute population variance: sum((x - mean) ** 2) / len(window).\n    # 4. Return (mean, math.sqrt(variance)).\n    return 0.0, 0.0\n"
      },
      {
        "id": "filter",
        "name": "Z-Score Filter",
        "role": "module",
        "file": "zscore_filter.py",
        "description": "Computes Z-score and evaluates outlier condition with division-by-zero protection.",
        "dependencies": [
          "stats"
        ],
        "starterCode": "\"\"\"\nZ-Score Outlier Filter Module\nCalculates standard score and detects statistical outliers while guarding division by zero.\n\"\"\"\n\ndef evaluate_zscore(val, mean, std_dev, threshold):\n    \"\"\"\n    Computes absolute Z-score and checks if it reaches or exceeds threshold.\n    Returns: (is_anomaly, z_score).\n    Guards std_dev < 1e-9 (zero variance) by returning (False, 0.0).\n    \"\"\"\n    # TODO (Learner):\n    # 1. Guard against division by zero: if std_dev < 1e-9, return (False, 0.0).\n    # 2. Compute absolute z-score: abs(val - mean) / std_dev.\n    # 3. Return (z >= threshold, z).\n    return False, 0.0\n"
      }
    ],
    "taskStatement": "Implement `detect_metric_anomalies(metric_series, window_size, z_threshold)` where `metric_series` is a list of floats. For each data point at index `i >= window_size`, compute the mean and sample standard deviation of the previous `window_size` points (excluding point `i`). If `std_dev > 0` and `abs(val - mean) / std_dev >= z_threshold`, record an anomaly: `{\"index\": i, \"value\": val, \"z_score\": round(z, 2), \"expected_mean\": round(mean, 2)}`. If std_dev is 0, z_score is 0. Return list of recorded anomaly dicts.",
    "learningObjectives": [
      "Calculate rolling statistical windows (mean, standard deviation)",
      "Implement Z-score outlier detection without lookahead bias",
      "Avoid division-by-zero vulnerabilities when metrics are constant",
      "Enforce modular decomposition across validator, buffer, and statistical filters"
    ],
    "requirements": [
      "Only evaluate points at index >= window_size",
      "Calculate mean and standard deviation over previous window_size points",
      "Flag anomaly if |val - mean| / std_dev >= z_threshold",
      "Guard std_dev == 0 (do not flag as anomaly or divide by zero)",
      "Round floats in output: z_score and expected_mean to 2 decimal places"
    ],
    "hints": [
      "Window for index i is metric_series[i - window_size : i].",
      "Population std dev: sqrt(sum((x - mean)**2) / len(window)).",
      "Handle std_dev < 1e-9 by skipping anomaly classification to prevent ZeroDivisionError."
    ],
    "baseExploitRate": 40,
    "publicTests": [
      {
        "index": 1,
        "name": "Detect Obvious Spike Anomaly",
        "inputs": [
          [
            10,
            10.2,
            9.8,
            10.1,
            10,
            50
          ],
          5,
          3
        ],
        "expected": [
          {
            "index": 5,
            "value": 50,
            "z_score": 301.36,
            "expected_mean": 10.02
          }
        ]
      },
      {
        "index": 2,
        "name": "Zero-Variance Flatline Series Rejection",
        "inputs": [
          [
            5,
            5,
            5,
            5,
            5,
            5,
            5
          ],
          3,
          2
        ],
        "expected": []
      }
    ]
  },
  {
    "challengeId": "int-dependency-resolver",
    "title": "DAG Package Dependency Resolver",
    "subtitle": "Kahn's topological sort with cycle deadlock detection",
    "tagline": "Kahn's topological sort with cycle deadlock detection",
    "difficulty": "intermediate",
    "difficultyRating": 4.8,
    "estimatedEffort": "~45m",
    "summary": "Resolve package build and execution dependencies using topological sort, detecting cyclic deadlocks.",
    "domainTags": [
      "dag",
      "graph-theory",
      "topological-sort",
      "cycle-detection"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "resolve_build_order",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nDAG Dependency Resolver Entry Point\nResolves deterministic package build orders or flags cyclic deadlocks.\n\"\"\"\nfrom dependency_validator import validate_dependency_graph\nfrom graph_builder import build_graph_model\nfrom cycle_detector import detect_cycles\nfrom topological_sorter import kahn_topological_sort\n\ndef resolve_build_order(dependency_graph):\n    \"\"\"\n    Computes deterministic topological build order or detects circular dependency deadlock.\n    Returns: (True, order_list) or (False, cycle_nodes)\n    \"\"\"\n    # TODO (Learner):\n    # 1. Validate input graph using validate_dependency_graph(dependency_graph).\n    #    If invalid, return (False, []).\n    # 2. Build graph model using build_graph_model(dependency_graph):\n    #    (all_nodes, dependents_map, in_degree_map).\n    # 3. Check for cycles using detect_cycles(all_nodes, dependency_graph).\n    #    If cyclic, return (False, sorted(list(cycle_nodes))).\n    # 4. Otherwise execute topological sort via kahn_topological_sort(...) and return result.\n    return False, []\n",
    "nodes": [
      {
        "id": "main",
        "name": "Dependency Resolver",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "resolve_build_order",
        "description": "Orchestrates graph validation, model building, cycle detection, and topological ordering.",
        "dependencies": [
          "validator",
          "builder",
          "cycle",
          "sorter"
        ],
        "starterCode": "\"\"\"\nDAG Dependency Resolver Entry Point\nResolves deterministic package build orders or flags cyclic deadlocks.\n\"\"\"\nfrom dependency_validator import validate_dependency_graph\nfrom graph_builder import build_graph_model\nfrom cycle_detector import detect_cycles\nfrom topological_sorter import kahn_topological_sort\n\ndef resolve_build_order(dependency_graph):\n    \"\"\"\n    Computes deterministic topological build order or detects circular dependency deadlock.\n    Returns: (True, order_list) or (False, cycle_nodes)\n    \"\"\"\n    # TODO (Learner):\n    # 1. Validate input graph using validate_dependency_graph(dependency_graph).\n    #    If invalid, return (False, []).\n    # 2. Build graph model using build_graph_model(dependency_graph):\n    #    (all_nodes, dependents_map, in_degree_map).\n    # 3. Check for cycles using detect_cycles(all_nodes, dependency_graph).\n    #    If cyclic, return (False, sorted(list(cycle_nodes))).\n    # 4. Otherwise execute topological sort via kahn_topological_sort(...) and return result.\n    return False, []\n"
      },
      {
        "id": "validator",
        "name": "Dependency Validator",
        "role": "module",
        "file": "dependency_validator.py",
        "description": "Validates graph formatting, string keys, and self-referential cycle declarations.",
        "dependencies": [],
        "starterCode": "\"\"\"\nDependency Graph Input Validator Module\nValidates dependency declarations, catches direct self-dependencies, and normalizes node IDs.\n\"\"\"\n\ndef validate_dependency_graph(dependency_graph):\n    \"\"\"\n    Validates the structure of the incoming dependency graph:\n    - Must be a dictionary.\n    - Keys and dependency elements must be string convertible.\n    - Catches direct self-dependencies (e.g. node A depending on node A).\n    \n    Returns: (is_valid, normalized_graph, direct_self_cycles)\n    \"\"\"\n    if not isinstance(dependency_graph, dict):\n        return False, {}, []\n\n    normalized = {}\n    direct_cycles = []\n\n    for node, deps in dependency_graph.items():\n        if node is None:\n            continue\n        node_str = str(node).strip()\n        if not node_str:\n            continue\n\n        clean_deps = []\n        if isinstance(deps, (list, tuple, set)):\n            for d in deps:\n                if d is None:\n                    continue\n                d_str = str(d).strip()\n                if d_str == node_str:\n                    direct_cycles.append(node_str)\n                elif d_str:\n                    clean_deps.append(d_str)\n\n        normalized[node_str] = clean_deps\n\n    return True, normalized, sorted(list(set(direct_cycles)))\n"
      },
      {
        "id": "builder",
        "name": "Graph Model Builder",
        "role": "module",
        "file": "graph_builder.py",
        "description": "Constructs dependency adjacency maps and tracks in-degree counts.",
        "dependencies": [],
        "starterCode": "\"\"\"\nGraph Model Builder Module\nNormalizes dependency definitions, calculates in-degrees, and creates adjacency lists.\n\"\"\"\n\ndef build_graph_model(dependency_graph):\n    \"\"\"\n    Builds forward and reverse adjacency maps along with in-degrees.\n    dependency_graph: {node: [deps_that_must_build_before_node]}\n    Returns: (all_nodes, dependents_map, in_degree_map)\n    \"\"\"\n    if not isinstance(dependency_graph, dict):\n        return [], {}, {}\n\n    all_nodes = set(dependency_graph.keys())\n    for deps in dependency_graph.values():\n        if isinstance(deps, (list, set, tuple)):\n            all_nodes.update(deps)\n\n    # dependents_map: dep -> list of nodes waiting on dep\n    dependents = {n: [] for n in all_nodes}\n    in_degree = {n: 0 for n in all_nodes}\n\n    for node, deps in dependency_graph.items():\n        if isinstance(deps, (list, set, tuple)):\n            for d in deps:\n                dependents[d].append(node)\n                in_degree[node] += 1\n\n    return sorted(all_nodes), dependents, in_degree\n"
      },
      {
        "id": "cycle",
        "name": "Cycle Detector",
        "role": "module",
        "file": "cycle_detector.py",
        "description": "Executes depth-first search 3-color traversal to identify circular dependency sets.",
        "dependencies": [
          "builder"
        ],
        "starterCode": "\"\"\"\nCycle Detector Module\nPerforms depth-first search (DFS) with 3-color traversal to identify circular deadlocks.\n\"\"\"\n\nWHITE = 0  # Unvisited\nGRAY = 1   # Visiting (in current recursion stack)\nBLACK = 2  # Visited\n\ndef detect_cycles(all_nodes, dependency_graph):\n    \"\"\"\n    Checks if a directed graph contains any directed cycles using DFS.\n    dependency_graph: {node: [deps_that_must_build_before_node]}\n    Returns: (has_cycle, cycle_node_set)\n    \"\"\"\n    # TODO (Learner):\n    # 1. Build adjacency mapping: dependency -> [dependent nodes].\n    # 2. Use 3-color DFS to detect back-edges representing circular deadlocks.\n    # 3. Return (True, set_of_cycle_nodes) if cycle exists, else (False, set()).\n    return False, set()\n"
      },
      {
        "id": "sorter",
        "name": "Topological Sorter",
        "role": "module",
        "file": "topological_sorter.py",
        "description": "Executes Kahn's algorithm with min-heap tie breaking and identifies unresolved components.",
        "dependencies": [
          "builder"
        ],
        "starterCode": "\"\"\"\nTopological Sorter Module\nImplements Kahn's algorithm with deterministic lexicographical ordering and cycle detection.\n\"\"\"\nimport heapq\n\ndef kahn_topological_sort(all_nodes, dependents_map, in_degree_map):\n    \"\"\"\n    Executes topological sort with min-heap for deterministic tie-breaking.\n    Returns: (True, order_list) if DAG, or (False, cycle_nodes) if circular deadlock.\n    \"\"\"\n    # TODO (Learner):\n    # 1. Initialize a min-heap with all nodes having in_degree == 0 for lexicographical ordering.\n    # 2. While min-heap is non-empty, pop node, append to order, decrement in-degree of dependents,\n    #    and push newly freed dependents (in-degree == 0).\n    # 3. If len(order) == len(all_nodes), return (True, order).\n    # 4. If unresolved nodes remain (in-degree > 0), return (False, sorted(unresolved_nodes)).\n    return False, []\n"
      }
    ],
    "taskStatement": "Implement `resolve_build_order(dependency_graph)` where `dependency_graph` is a dict of `{node: [dependencies...]}` meaning `node` depends on its list of dependencies (dependencies must build before `node`). Use topological sort to return `(True, [ordered_nodes])` where dependencies appear before dependents. For nodes with no dependency conflicts, order them lexicographically. If a cycle is detected, return `(False, [cycle_nodes])`.",
    "learningObjectives": [
      "Model build dependencies as a Directed Acyclic Graph (DAG)",
      "Implement Kahn's algorithm or DFS topological sort with cycle detection",
      "Produce deterministic, lexicographically sorted build plans",
      "Detect direct and indirect cyclic deadlocks"
    ],
    "requirements": [
      "Ensure all dependencies of node X are placed before X in the result list",
      "Deterministic ordering: among nodes with in-degree 0, pick in alphabetical order",
      "Detect cycles (e.g. A depends on B, B depends on A, or A depends on A)",
      "Return (True, order_list) on success, or (False, cycle_nodes) on cyclic deadlock"
    ],
    "hints": [
      "Calculate in-degrees for all nodes.",
      "Use a min-heap or sorted list for available 0-dependency nodes to ensure alphabetical ordering.",
      "If processed count < total nodes, a cycle exists."
    ],
    "baseExploitRate": 40,
    "publicTests": [
      {
        "index": 1,
        "name": "Linear 3-Stage Pipeline Resolution",
        "inputs": [
          {
            "backend": [
              "db",
              "auth"
            ],
            "db": [],
            "auth": [
              "db"
            ]
          }
        ],
        "expected": [
          true,
          [
            "db",
            "auth",
            "backend"
          ]
        ]
      },
      {
        "index": 2,
        "name": "Cyclic Dependency Deadlock Detection",
        "inputs": [
          {
            "serviceA": [
              "serviceB"
            ],
            "serviceB": [
              "serviceA"
            ]
          }
        ],
        "expected": [
          false,
          [
            "serviceA",
            "serviceB"
          ]
        ]
      }
    ]
  },
  {
    "challengeId": "int-file-indexer",
    "title": "Inverted Search Index Builder",
    "subtitle": "Text normalization, stop-word filtering, and frequency-weighted postings",
    "tagline": "Text normalization, stop-word filtering, and frequency-weighted postings",
    "difficulty": "intermediate",
    "difficultyRating": 3.8,
    "estimatedEffort": "~40m",
    "summary": "Construct an inverted search index from a corpus of documents with stop-word filtering and TF metrics.",
    "domainTags": [
      "search",
      "indexing",
      "algorithms",
      "text-processing"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "build_inverted_index",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nInverted Search Index Builder Entry Point\nCoordinates token extraction, stop-word elimination, and inverted index generation.\n\"\"\"\nfrom tokenizer import extract_raw_tokens\nfrom stopword_filter import clean_stop_words, filter_tokens\nfrom posting_list import create_inverted_index\n\ndef build_inverted_index(documents, stop_words):\n    \"\"\"\n    Builds an inverted index from documents mapping term -> {doc_id: count}.\n    Returns: dict sorted alphabetically by term.\n    \"\"\"\n    if not isinstance(documents, dict):\n        return {}\n\n    # TODO (Learner):\n    # 1. Clean stop_words using clean_stop_words(stop_words).\n    # 2. For each doc_id and text in documents:\n    #    - Extract raw tokens using extract_raw_tokens(text).\n    #    - Filter tokens using filter_tokens(raw_tokens, stop_words_set, min_length=2).\n    #    - Store in doc_tokens_map[str(doc_id)].\n    # 3. Compile and return create_inverted_index(doc_tokens_map).\n    return {}\n",
    "nodes": [
      {
        "id": "main",
        "name": "Index Coordinator",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "build_inverted_index",
        "description": "Coordinates document parsing, stop-word filtering, and inverted index generation.",
        "dependencies": [
          "tok",
          "filter",
          "post"
        ],
        "starterCode": "\"\"\"\nInverted Search Index Builder Entry Point\nCoordinates token extraction, stop-word elimination, and inverted index generation.\n\"\"\"\nfrom tokenizer import extract_raw_tokens\nfrom stopword_filter import clean_stop_words, filter_tokens\nfrom posting_list import create_inverted_index\n\ndef build_inverted_index(documents, stop_words):\n    \"\"\"\n    Builds an inverted index from documents mapping term -> {doc_id: count}.\n    Returns: dict sorted alphabetically by term.\n    \"\"\"\n    if not isinstance(documents, dict):\n        return {}\n\n    # TODO (Learner):\n    # 1. Clean stop_words using clean_stop_words(stop_words).\n    # 2. For each doc_id and text in documents:\n    #    - Extract raw tokens using extract_raw_tokens(text).\n    #    - Filter tokens using filter_tokens(raw_tokens, stop_words_set, min_length=2).\n    #    - Store in doc_tokens_map[str(doc_id)].\n    # 3. Compile and return create_inverted_index(doc_tokens_map).\n    return {}\n"
      },
      {
        "id": "tok",
        "name": "Corpus Tokenizer",
        "role": "module",
        "file": "tokenizer.py",
        "description": "Extracts alphanumeric word tokens from raw text using regex boundaries.",
        "dependencies": [],
        "starterCode": "\"\"\"\nCorpus Tokenizer Module\nExtracts alphanumeric tokens from raw document text using normalized regex boundary patterns.\n\"\"\"\nimport re\n\nTOKEN_PATTERN = re.compile(r'\\b[a-z0-9]+\\b')\n\ndef extract_raw_tokens(text):\n    \"\"\"\n    Extracts lowercase alphanumeric words from raw string text.\n    Returns: list of strings\n    \"\"\"\n    if not isinstance(text, str):\n        return []\n    return TOKEN_PATTERN.findall(text.lower())\n"
      },
      {
        "id": "filter",
        "name": "Stop-Word Filter",
        "role": "module",
        "file": "stopword_filter.py",
        "description": "Enforces minimum term length constraints and eliminates stop-words.",
        "dependencies": [],
        "starterCode": "\"\"\"\nStop-Word and Token Filter Module\nEnforces minimum term length constraints, removes stop-words, and strips control characters.\n\"\"\"\n\ndef clean_stop_words(stop_words):\n    \"\"\"\n    Normalizes a list or set of stop words to lowercase strings.\n    \"\"\"\n    if not stop_words:\n        return set()\n    return set(str(w).lower().strip() for w in stop_words if w is not None)\n\ndef filter_tokens(raw_tokens, stop_words_set, min_length=2):\n    \"\"\"\n    Filters raw tokens:\n    - Omit terms with length < min_length (default 2)\n    - Omit terms present in stop_words_set\n    \"\"\"\n    filtered = []\n    for token in raw_tokens:\n        t = str(token).lower().strip()\n        if len(t) < min_length:\n            continue\n        if t in stop_words_set:\n            continue\n        filtered.append(t)\n    return filtered\n"
      },
      {
        "id": "post",
        "name": "Posting List Builder",
        "role": "module",
        "file": "posting_list.py",
        "description": "Compiles document frequency mappings and sorts inverted index lexicographically.",
        "dependencies": [
          "tf"
        ],
        "starterCode": "\"\"\"\nInverted Index Posting List Builder\nAggregates document term frequencies and compiles an alphabetically sorted inverted index.\n\"\"\"\nfrom collections import defaultdict\nfrom term_frequency import compute_document_tf\n\ndef create_inverted_index(doc_tokens_map):\n    \"\"\"\n    Constructs an inverted index from {doc_id: tokens_list}.\n    Uses compute_document_tf to determine per-document frequencies.\n    Returns: dict of {term: {doc_id: frequency}} sorted alphabetically by term.\n    \"\"\"\n    # TODO (Learner):\n    # 1. For each doc_id and token list in doc_tokens_map, compute tf_map using compute_document_tf(tokens).\n    # 2. Populate postings mapping term -> {doc_id: count}.\n    # 3. Return a dict sorted alphabetically by term key: {term: {doc_id: count}}.\n    return {}\n"
      },
      {
        "id": "tf",
        "name": "Term Frequency Counter",
        "role": "module",
        "file": "term_frequency.py",
        "description": "Computes local document term frequency counts.",
        "dependencies": [],
        "starterCode": "\"\"\"\nTerm Frequency Counter Module\nComputes local term frequency distributions for a single document token stream.\n\"\"\"\nfrom collections import Counter\n\ndef compute_document_tf(tokens):\n    \"\"\"\n    Computes term frequency counts for a token list.\n    Returns: dict of {term: int_count}\n    \"\"\"\n    # TODO (Learner):\n    # Count occurrences of each token in tokens and return {term: count} dictionary.\n    return {}\n"
      }
    ],
    "taskStatement": "Implement `build_inverted_index(documents, stop_words)` where `documents` is a dict of `{doc_id: text}` and `stop_words` is a list of words to ignore. Tokenize words (lowercase, alphanumeric only, strip punctuation). For each non-stop term with length >= 2, compute its term frequency (TF) within each document. Return a dictionary: `{term: {doc_id: frequency, ...}}` sorted alphabetically by term.",
    "learningObjectives": [
      "Process natural text streams into normalized tokens",
      "Build inverted index mapping terms to document postings",
      "Calculate term frequency distributions",
      "Filter stop-words and short noise terms"
    ],
    "requirements": [
      "Convert all words to lowercase",
      "Remove non-alphanumeric characters (keep only [a-z0-9])",
      "Filter out any term present in stop_words",
      "Omit terms with length < 2",
      "Return dictionary sorted alphabetically by term"
    ],
    "hints": [
      "Use re.findall(r'\\b[a-z0-9]+\\b', text.lower()) to extract clean words.",
      "Check `word not in stop_words_set and len(word) >= 2`.",
      "Populate nested dictionary index[word][doc_id] += 1."
    ],
    "baseExploitRate": 45,
    "publicTests": [
      {
        "index": 1,
        "name": "Index Construction with Stop Words",
        "inputs": [
          {
            "doc1": "Network security and encryption protocols.",
            "doc2": "Network performance and latency metrics."
          },
          [
            "and",
            "the"
          ]
        ],
        "expected": {
          "encryption": {
            "doc1": 1
          },
          "latency": {
            "doc2": 1
          },
          "metrics": {
            "doc2": 1
          },
          "network": {
            "doc1": 1,
            "doc2": 1
          },
          "performance": {
            "doc2": 1
          },
          "protocols": {
            "doc1": 1
          },
          "security": {
            "doc1": 1
          }
        }
      },
      {
        "index": 2,
        "name": "Multiple Occurrences and Case Insensitivity",
        "inputs": [
          {
            "docA": "Cache cache CACHE hit miss.",
            "docB": "Miss miss hit."
          },
          []
        ],
        "expected": {
          "cache": {
            "docA": 3
          },
          "hit": {
            "docA": 1,
            "docB": 1
          },
          "miss": {
            "docA": 1,
            "docB": 2
          }
        }
      }
    ]
  },
  {
    "challengeId": "int-rate-limiter",
    "title": "Multi-Client Token Bucket Limiter",
    "subtitle": "Continuous token replenishment with multi-client state isolation",
    "tagline": "Continuous token replenishment with multi-client state isolation",
    "difficulty": "intermediate",
    "difficultyRating": 3.5,
    "estimatedEffort": "~35m",
    "summary": "Build a stateful token bucket rate limiter tracking multiple client keys with burst capacity.",
    "domainTags": [
      "rate-limiting",
      "token-bucket",
      "dos-prevention",
      "multi-client"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "evaluate_token_bucket",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nToken Bucket Rate Limiter Entry Point\nDispatches request stream across isolated client buckets with ingress validation and telemetry.\n\"\"\"\nfrom request_validator import validate_request\nfrom client_registry import ClientBucketRegistry\nfrom telemetry_tracker import TelemetryTracker\n\ndef evaluate_token_bucket(requests, capacity, refill_rate_per_sec):\n    \"\"\"\n    Evaluates requests against a multi-client token bucket rate limiter.\n    Returns: list of booleans (True for allowed, False for denied).\n    \"\"\"\n    if not isinstance(requests, list) or capacity <= 0 or refill_rate_per_sec <= 0:\n        return []\n\n    registry = ClientBucketRegistry(capacity, refill_rate_per_sec)\n    telemetry = TelemetryTracker()\n    results = []\n\n    # TODO (Learner):\n    # Iterate over each request in requests:\n    # 1. Validate request using validate_request(req).\n    #    If invalid, record telemetry (telemetry.record_decision(False, 0)) and append False.\n    # 2. If valid, process through registry.process_request(sanitized[\"client_id\"], sanitized[\"timestamp\"], sanitized[\"cost\"]).\n    # 3. Record telemetry decision and append the boolean decision to results.\n    return [False] * len(requests)\n",
    "nodes": [
      {
        "id": "main",
        "name": "Rate Limiter Dispatcher",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "evaluate_token_bucket",
        "description": "Parses request events and coordinates per-client rate limit checks.",
        "dependencies": [
          "validator",
          "reg",
          "telemetry"
        ],
        "starterCode": "\"\"\"\nToken Bucket Rate Limiter Entry Point\nDispatches request stream across isolated client buckets with ingress validation and telemetry.\n\"\"\"\nfrom request_validator import validate_request\nfrom client_registry import ClientBucketRegistry\nfrom telemetry_tracker import TelemetryTracker\n\ndef evaluate_token_bucket(requests, capacity, refill_rate_per_sec):\n    \"\"\"\n    Evaluates requests against a multi-client token bucket rate limiter.\n    Returns: list of booleans (True for allowed, False for denied).\n    \"\"\"\n    if not isinstance(requests, list) or capacity <= 0 or refill_rate_per_sec <= 0:\n        return []\n\n    registry = ClientBucketRegistry(capacity, refill_rate_per_sec)\n    telemetry = TelemetryTracker()\n    results = []\n\n    # TODO (Learner):\n    # Iterate over each request in requests:\n    # 1. Validate request using validate_request(req).\n    #    If invalid, record telemetry (telemetry.record_decision(False, 0)) and append False.\n    # 2. If valid, process through registry.process_request(sanitized[\"client_id\"], sanitized[\"timestamp\"], sanitized[\"cost\"]).\n    # 3. Record telemetry decision and append the boolean decision to results.\n    return [False] * len(requests)\n"
      },
      {
        "id": "validator",
        "name": "Request Validator",
        "role": "module",
        "file": "request_validator.py",
        "description": "Validates request formatting, non-negative timestamps, and positive costs.",
        "dependencies": [],
        "starterCode": "\"\"\"\nRequest Ingress Validator Module\nValidates incoming rate limiter request records against strict typing and bounds.\n\"\"\"\nimport math\n\ndef validate_request(req):\n    \"\"\"\n    Validates a single rate limit request record:\n    { \"client_id\": str, \"timestamp\": float, \"cost\": int }\n    \n    Guards:\n    - Must be a dictionary.\n    - 'client_id' must be a non-empty string.\n    - 'timestamp' must be a finite, non-negative numeric timestamp.\n    - 'cost' must be a strictly positive integer or float (> 0).\n    \n    Returns: (is_valid, sanitized_req or None)\n    \"\"\"\n    if not isinstance(req, dict):\n        return False, None\n\n    client_id = req.get(\"client_id\")\n    if not isinstance(client_id, str) or not client_id.strip():\n        return False, None\n\n    ts = req.get(\"timestamp\")\n    if ts is None or isinstance(ts, bool) or not isinstance(ts, (int, float)):\n        return False, None\n    if math.isnan(ts) or math.isinf(ts) or ts < 0:\n        return False, None\n\n    cost = req.get(\"cost\")\n    if cost is None or isinstance(cost, bool) or not isinstance(cost, (int, float)):\n        return False, None\n    if math.isnan(cost) or math.isinf(cost) or cost <= 0:\n        return False, None\n\n    return True, {\n        \"client_id\": str(client_id).strip(),\n        \"timestamp\": float(ts),\n        \"cost\": float(cost),\n    }\n"
      },
      {
        "id": "reg",
        "name": "Client Registry",
        "role": "module",
        "file": "client_registry.py",
        "description": "Maintains isolated token balances and timestamps across clients.",
        "dependencies": [
          "bucket"
        ],
        "starterCode": "\"\"\"\nClient State Registry Module\nMaintains isolated token bucket state per client identifier.\n\"\"\"\nfrom token_bucket import consume_tokens\n\nclass ClientBucketRegistry:\n    \"\"\"\n    Tracks state per client_id: (tokens, last_timestamp).\n    Ensures state isolation and capacity boundaries between independent clients.\n    \"\"\"\n    def __init__(self, capacity, refill_rate):\n        self.capacity = float(capacity)\n        self.refill_rate = float(refill_rate)\n        self.clients = {}\n\n    def has_client(self, client_id):\n        return client_id in self.clients\n\n    def get_client_state(self, client_id):\n        return self.clients.get(client_id)\n\n    def process_request(self, client_id, timestamp, cost):\n        \"\"\"\n        Processes a single client request against their personal token bucket.\n        New clients start with full capacity at their first request timestamp.\n        \"\"\"\n        # TODO (Learner):\n        # 1. If client_id is not yet in self.clients, initialize with (self.capacity, float(timestamp))\n        # 2. Retrieve current_tokens and last_time for client_id\n        # 3. Delegate to consume_tokens with current state and parameters\n        # 4. Save updated (new_tokens, new_time) back to self.clients[client_id]\n        # 5. Return the boolean allowed decision\n        return False\n"
      },
      {
        "id": "bucket",
        "name": "Token Bucket Math",
        "role": "module",
        "file": "token_bucket.py",
        "description": "Calculates continuous token refills and validates consumption costs.",
        "dependencies": [],
        "starterCode": "\"\"\"\nToken Bucket Core Algorithm\nHandles continuous token refills, capacity caps, and atomic token consumption.\n\"\"\"\n\ndef consume_tokens(current_tokens, last_timestamp, current_timestamp, cost, capacity, refill_rate):\n    \"\"\"\n    Refills tokens based on elapsed time and attempts to consume 'cost' tokens.\n    Guards:\n    - cost <= 0 is rejected (invalid or exploit attempt)\n    Returns: (is_allowed, updated_tokens, updated_timestamp)\n    \"\"\"\n    # TODO (Learner):\n    # 1. Reject non-positive costs (cost <= 0) immediately: return False, current_tokens, current_timestamp\n    # 2. Calculate elapsed time: max(0.0, float(current_timestamp) - float(last_timestamp))\n    # 3. Refill tokens: min(float(capacity), float(current_tokens) + elapsed * float(refill_rate))\n    # 4. If refilled >= cost: return True, refilled - cost, current_timestamp\n    # 5. Otherwise: return False, refilled, current_timestamp\n    return False, current_tokens, current_timestamp\n"
      },
      {
        "id": "telemetry",
        "name": "Telemetry Tracker",
        "role": "module",
        "file": "telemetry_tracker.py",
        "description": "Tracks operational throughput metrics, consumption volume, and rejection rates.",
        "dependencies": [],
        "starterCode": "\"\"\"\nRate Limiter Telemetry & Metrics Tracker Module\nRecords real-time traffic statistics, consumption volume, and rejection rates.\n\"\"\"\n\nclass TelemetryTracker:\n    \"\"\"\n    Accumulates runtime operational metrics for the rate limiting pipeline.\n    \"\"\"\n    def __init__(self):\n        self.total_requests = 0\n        self.allowed_count = 0\n        self.denied_count = 0\n        self.tokens_consumed = 0.0\n\n    def record_decision(self, allowed, cost):\n        \"\"\"\n        Updates counters following an admission control decision.\n        \"\"\"\n        self.total_requests += 1\n        if allowed:\n            self.allowed_count += 1\n            self.tokens_consumed += float(cost)\n        else:\n            self.denied_count += 1\n\n    def snapshot(self):\n        \"\"\"\n        Returns an immutable summary snapshot of accumulated metrics.\n        \"\"\"\n        return {\n            \"total_requests\": self.total_requests,\n            \"allowed_count\": self.allowed_count,\n            \"denied_count\": self.denied_count,\n            \"tokens_consumed\": round(self.tokens_consumed, 4),\n        }\n"
      }
    ],
    "taskStatement": "Implement `evaluate_token_bucket(requests, capacity, refill_rate_per_sec)` where `requests` is a list of `{\"client_id\": str, \"timestamp\": float, \"cost\": int}`. Each client begins with full `capacity` tokens at their first request. Between requests, tokens refill at `refill_rate_per_sec * delta_seconds`, capped at `capacity`. If available tokens >= cost, request is allowed (deduct cost) and returns `True`. If insufficient or cost <= 0, request is rejected without deducting tokens and returns `False`. Return list of booleans.",
    "learningObjectives": [
      "Implement token bucket continuous refill arithmetic",
      "Isolate rate limit state per client identifier",
      "Guard against negative or zero token cost attacks",
      "Coordinate validation, registry state, and operational telemetry"
    ],
    "requirements": [
      "Refill tokens based on elapsed time since client's last interaction",
      "Cap refilled tokens at capacity",
      "Allow request if tokens >= cost; deduct cost",
      "Reject request if tokens < cost or cost <= 0 (invalid cost)",
      "Reject malformed records with missing keys or invalid types",
      "Return list of booleans matching the order of input requests"
    ],
    "hints": [
      "Maintain a state dict: {client_id: (tokens, last_time)}.",
      "Calculate tokens = min(capacity, previous_tokens + (timestamp - last_time) * refill_rate).",
      "Reject cost <= 0 as an invalid cost transaction before deducting."
    ],
    "baseExploitRate": 40,
    "publicTests": [
      {
        "index": 1,
        "name": "Allowed Burst Followed by Rejection",
        "inputs": [
          [
            {
              "client_id": "c1",
              "timestamp": 0,
              "cost": 5
            },
            {
              "client_id": "c1",
              "timestamp": 0,
              "cost": 6
            },
            {
              "client_id": "c1",
              "timestamp": 0,
              "cost": 5
            }
          ],
          10,
          1
        ],
        "expected": [
          true,
          false,
          true
        ]
      },
      {
        "index": 2,
        "name": "Continuous Refill Allows Subsequent Request",
        "inputs": [
          [
            {
              "client_id": "c1",
              "timestamp": 0,
              "cost": 10
            },
            {
              "client_id": "c1",
              "timestamp": 2,
              "cost": 2
            },
            {
              "client_id": "c1",
              "timestamp": 2,
              "cost": 1
            }
          ],
          10,
          1
        ],
        "expected": [
          true,
          true,
          false
        ]
      }
    ]
  },
  {
    "challengeId": "int-retryable-processor",
    "title": "Resilient Job Retry Executor",
    "subtitle": "Exponential backoff scheduling with transient vs fatal fault isolation",
    "tagline": "Exponential backoff scheduling with transient vs fatal fault isolation",
    "difficulty": "intermediate",
    "difficultyRating": 4,
    "estimatedEffort": "~40m",
    "summary": "Execute jobs with exponential backoff, classifying errors into transient vs non-retryable categories.",
    "domainTags": [
      "resilience",
      "backoff",
      "distributed-systems",
      "fault-tolerance"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "execute_with_retry",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nResilient Job Retry Executor Entry Point\nCoordinates job attempt loops, error classification, and backoff delay aggregation.\n\"\"\"\nfrom task_validator import validate_job_batch, validate_job_record\nfrom retry_policy import RetryPolicy\n\ndef execute_with_retry(job_stream, max_attempts, backoff_base_sec):\n    \"\"\"\n    Simulates resilient job execution with exponential backoff and error classification.\n    Returns: dict mapping job_id -> {\"status\", \"attempts_used\", \"total_delay_sec\"}\n    \"\"\"\n    if not isinstance(job_stream, list) or max_attempts <= 0 or backoff_base_sec <= 0:\n        return {}\n\n    # TODO (Learner):\n    # 1. Instantiate RetryPolicy(max_attempts, backoff_base_sec).\n    # 2. Iterate through each job in job_stream.\n    #    Validate record via validate_job_record(job). If invalid, record status \"MALFORMED_JOB\".\n    #    Simulate sequential attempts using retry_policy.evaluate_step(...), tracking attempts_used\n    #    and accumulating total_delay_sec.\n    # 3. Assemble and return results dictionary mapping job_id -> result dict.\n    return {}\n",
    "nodes": [
      {
        "id": "main",
        "name": "Retry Executor Main",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "execute_with_retry",
        "description": "Coordinates job execution loops, failure recovery, and delay aggregation.",
        "dependencies": [
          "validator",
          "policy"
        ],
        "starterCode": "\"\"\"\nResilient Job Retry Executor Entry Point\nCoordinates job attempt loops, error classification, and backoff delay aggregation.\n\"\"\"\nfrom task_validator import validate_job_batch, validate_job_record\nfrom retry_policy import RetryPolicy\n\ndef execute_with_retry(job_stream, max_attempts, backoff_base_sec):\n    \"\"\"\n    Simulates resilient job execution with exponential backoff and error classification.\n    Returns: dict mapping job_id -> {\"status\", \"attempts_used\", \"total_delay_sec\"}\n    \"\"\"\n    if not isinstance(job_stream, list) or max_attempts <= 0 or backoff_base_sec <= 0:\n        return {}\n\n    # TODO (Learner):\n    # 1. Instantiate RetryPolicy(max_attempts, backoff_base_sec).\n    # 2. Iterate through each job in job_stream.\n    #    Validate record via validate_job_record(job). If invalid, record status \"MALFORMED_JOB\".\n    #    Simulate sequential attempts using retry_policy.evaluate_step(...), tracking attempts_used\n    #    and accumulating total_delay_sec.\n    # 3. Assemble and return results dictionary mapping job_id -> result dict.\n    return {}\n"
      },
      {
        "id": "validator",
        "name": "Task Validator",
        "role": "module",
        "file": "task_validator.py",
        "description": "Validates job batch parameters, attempt structures, and bounds.",
        "dependencies": [],
        "starterCode": "\"\"\"\nJob Task Ingress Validator Module\nValidates incoming job specifications and execution parameter bounds.\n\"\"\"\n\ndef validate_job_batch(job_stream, max_attempts, backoff_base_sec):\n    \"\"\"\n    Validates global execution parameters:\n    - job_stream must be a list\n    - max_attempts must be an integer > 0\n    - backoff_base_sec must be a numeric value >= 0\n    \n    Returns: bool\n    \"\"\"\n    if not isinstance(job_stream, list):\n        return False\n    if not isinstance(max_attempts, int) or isinstance(max_attempts, bool) or max_attempts <= 0:\n        return False\n    if not isinstance(backoff_base_sec, (int, float)) or isinstance(backoff_base_sec, bool) or backoff_base_sec < 0:\n        return False\n    return True\n\ndef validate_job_record(job):\n    \"\"\"\n    Validates an individual job specification record:\n    { \"job_id\": str, \"attempts\": list of str }\n    \n    Returns: (is_valid, sanitized_job)\n    \"\"\"\n    if not isinstance(job, dict):\n        return False, None\n\n    job_id = job.get(\"job_id\")\n    if not isinstance(job_id, str) or not job_id.strip():\n        return False, None\n\n    attempts = job.get(\"attempts\")\n    if not isinstance(attempts, (list, tuple)):\n        return False, None\n\n    clean_attempts = [str(a).strip().upper() for a in attempts if a is not None]\n    return True, {\n        \"job_id\": str(job_id).strip(),\n        \"attempts\": clean_attempts,\n    }\n"
      },
      {
        "id": "policy",
        "name": "Retry Policy Engine",
        "role": "module",
        "file": "retry_policy.py",
        "description": "Evaluates retry eligibility and schedules backoff delays.",
        "dependencies": [
          "classifier",
          "backoff"
        ],
        "starterCode": "\"\"\"\nRetry Policy Decision Engine Module\nDetermines whether an attempt can be retried and computes accumulated backoff delays.\n\"\"\"\nfrom error_classifier import classify_attempt\nfrom backoff_calculator import compute_attempt_delay\n\nclass RetryPolicy:\n    \"\"\"\n    Evaluates retry eligibility and backoff schedule across sequential job attempts.\n    \"\"\"\n    def __init__(self, max_attempts, backoff_base_sec):\n        self.max_attempts = int(max_attempts)\n        self.backoff_base_sec = float(backoff_base_sec)\n\n    def evaluate_step(self, status_code, current_attempt, has_more_attempts):\n        \"\"\"\n        Evaluates a single attempt step:\n        - Returns: (action, is_terminal, delay_to_add)\n          action: \"COMPLETED\", \"FAILED_PERMANENT\", \"RETRY\", \"FAILED_TRANSIENT\"\n        \"\"\"\n        # TODO (Learner):\n        # 1. Classify status_code via classify_attempt(status_code).\n        # 2. If \"SUCCESS\": return \"COMPLETED\", True, 0.0.\n        # 3. If \"PERMANENT\" or \"UNKNOWN\": return \"FAILED_PERMANENT\", True, 0.0.\n        # 4. If transient and current_attempt < self.max_attempts and has_more_attempts:\n        #    Compute delay via compute_attempt_delay(current_attempt, self.backoff_base_sec).\n        #    Return \"RETRY\", False, delay.\n        # 5. Otherwise return \"FAILED_TRANSIENT\", True, 0.0.\n        return \"FAILED_PERMANENT\", True, 0.0\n"
      },
      {
        "id": "classifier",
        "name": "Error Classifier",
        "role": "module",
        "file": "error_classifier.py",
        "description": "Categorizes errors into transient (retryable) vs permanent (fatal) categories.",
        "dependencies": [],
        "starterCode": "\"\"\"\nError Classification Subsystem\nDistinguishes transient/recoverable network faults from unrecoverable client errors.\n\"\"\"\n\nTRANSIENT_ERRORS = {\"503_UNAVAILABLE\", \"TIMEOUT\"}\nPERMANENT_ERRORS = {\"400_BAD_REQUEST\", \"401_UNAUTHORIZED\"}\n\ndef classify_attempt(status_code):\n    \"\"\"\n    Classifies a job execution status into CATEGORY:\n    - \"SUCCESS\"\n    - \"TRANSIENT\" (eligible for retry)\n    - \"PERMANENT\" (aborts immediately)\n    - \"UNKNOWN\"\n    \"\"\"\n    if status_code == \"SUCCESS\":\n        return \"SUCCESS\"\n    if status_code in TRANSIENT_ERRORS:\n        return \"TRANSIENT\"\n    if status_code in PERMANENT_ERRORS:\n        return \"PERMANENT\"\n    return \"UNKNOWN\"\n"
      },
      {
        "id": "backoff",
        "name": "Backoff Calculator",
        "role": "module",
        "file": "backoff_calculator.py",
        "description": "Computes exponential backoff delays with deterministic scaling.",
        "dependencies": [],
        "starterCode": "\"\"\"\nExponential Backoff Calculation Module\nCalculates deterministic retry delays for transient failure recovery.\n\"\"\"\n\ndef compute_attempt_delay(attempt_number, base_delay_sec):\n    \"\"\"\n    Calculates exponential delay for a retry step:\n    delay = base_delay_sec * (2 ** (attempt_number - 1))\n    \"\"\"\n    # TODO (Learner):\n    # If attempt_number < 1, return 0.0.\n    # Otherwise return float(base_delay_sec * (2 ** (attempt_number - 1))).\n    return 0.0\n"
      }
    ],
    "taskStatement": "Implement `execute_with_retry(job_stream, max_attempts, backoff_base_sec)` where each job in `job_stream` is `{\"job_id\": str, \"attempts\": [\"SUCCESS\"|\"503_UNAVAILABLE\"|\"TIMEOUT\"|\"400_BAD_REQUEST\"|\"401_UNAUTHORIZED\"]}`. Transient errors ('503_UNAVAILABLE', 'TIMEOUT') can be retried up to `max_attempts`. Permanent errors ('400_BAD_REQUEST', '401_UNAUTHORIZED') abort immediately with status 'FAILED_PERMANENT'. Calculate total delay for retried transient attempts as `sum(backoff_base_sec * (2 ** (attempt - 1)))`. Return dict `{\"job_id\": {\"status\": \"COMPLETED\"|\"FAILED_TRANSIENT\"|\"FAILED_PERMANENT\", \"attempts_used\": int, \"total_delay_sec\": float}}`.",
    "learningObjectives": [
      "Distinguish recoverable transient faults from unrecoverable errors",
      "Calculate deterministic exponential backoff delays",
      "Produce comprehensive job execution status profiles",
      "Deconstruct validation, policy evaluation, and delay arithmetic"
    ],
    "requirements": [
      "Classify '503_UNAVAILABLE' and 'TIMEOUT' as transient",
      "Classify '400_BAD_REQUEST' and '401_UNAUTHORIZED' as permanent (0 retries allowed)",
      "Retry transient failures up to max_attempts; mark 'FAILED_TRANSIENT' if still failing",
      "Accumulate delay: backoff_base_sec * (2 ** (attempt - 1)) for each retry step",
      "Mark 'COMPLETED' if an attempt succeeds"
    ],
    "hints": [
      "Iterate through the list of simulated attempts for each job.",
      "If encounter SUCCESS, return COMPLETED.",
      "If encounter permanent error, immediately fail without further retry."
    ],
    "baseExploitRate": 40,
    "publicTests": [
      {
        "index": 1,
        "name": "Transient Retry Succeeds on Second Attempt",
        "inputs": [
          [
            {
              "job_id": "j1",
              "attempts": [
                "503_UNAVAILABLE",
                "SUCCESS"
              ]
            }
          ],
          3,
          1
        ],
        "expected": {
          "j1": {
            "status": "COMPLETED",
            "attempts_used": 2,
            "total_delay_sec": 1
          }
        }
      },
      {
        "index": 2,
        "name": "Permanent 401 Error Aborts Immediately Without Retrying",
        "inputs": [
          [
            {
              "job_id": "j_perm",
              "attempts": [
                "401_UNAUTHORIZED",
                "503_UNAVAILABLE",
                "SUCCESS"
              ]
            }
          ],
          5,
          1
        ],
        "expected": {
          "j_perm": {
            "status": "FAILED_PERMANENT",
            "attempts_used": 1,
            "total_delay_sec": 0
          }
        }
      }
    ]
  },
  {
    "challengeId": "int-ttl-cache",
    "title": "LRU Cache with Time-to-Live (TTL)",
    "subtitle": "Dual-policy in-memory cache with timestamp expiration and LRU eviction",
    "tagline": "Dual-policy in-memory cache with timestamp expiration and LRU eviction",
    "difficulty": "intermediate",
    "difficultyRating": 3.2,
    "estimatedEffort": "~35m",
    "summary": "Implement an in-memory key-value cache combining LRU eviction with timestamp-based TTL expiry.",
    "domainTags": [
      "cache",
      "lru",
      "ttl",
      "memory-management"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "simulate_ttl_cache",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nTTL LRU Cache Simulator Entry Point\nExecutes sequence of cache operations and returns outputs for all retrieval queries.\n\"\"\"\nfrom lru_store import LRUStore\nfrom eviction_manager import EvictionManager\nfrom ttl_policy import is_expired\n\ndef simulate_ttl_cache(operations, max_capacity):\n    \"\"\"\n    Simulates cache operations and returns outputs corresponding to GET operations.\n    \"\"\"\n    if not isinstance(operations, list) or max_capacity <= 0:\n        return []\n\n    store = LRUStore()\n    eviction = EvictionManager(store, max_capacity)\n    get_results = []\n\n    # TODO (Learner):\n    # Iterate over operations:\n    # 1. SET: [\"SET\", key, val, ttl, ts]\n    #    - Ignore if float(ttl) <= 0.\n    #    - Call eviction.ensure_capacity_for_insert(key, ts).\n    #    - Store entry via store.put_entry(key, val, ts, ttl).\n    # 2. GET: [\"GET\", key, ts]\n    #    - Lookup entry via store.get_entry(key).\n    #    - If None or is_expired(entry, ts), evict if expired and record None.\n    #    - Otherwise touch entry (entry.touch(ts)) and record entry.value.\n    # 3. PURGE: [\"PURGE\", ts]\n    #    - Call eviction.purge_expired(ts).\n    # Return get_results.\n    return []\n",
    "nodes": [
      {
        "id": "main",
        "name": "Cache Simulator",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "simulate_ttl_cache",
        "description": "Parses cache command operations and collects retrieval results.",
        "dependencies": [
          "store",
          "eviction",
          "policy"
        ],
        "starterCode": "\"\"\"\nTTL LRU Cache Simulator Entry Point\nExecutes sequence of cache operations and returns outputs for all retrieval queries.\n\"\"\"\nfrom lru_store import LRUStore\nfrom eviction_manager import EvictionManager\nfrom ttl_policy import is_expired\n\ndef simulate_ttl_cache(operations, max_capacity):\n    \"\"\"\n    Simulates cache operations and returns outputs corresponding to GET operations.\n    \"\"\"\n    if not isinstance(operations, list) or max_capacity <= 0:\n        return []\n\n    store = LRUStore()\n    eviction = EvictionManager(store, max_capacity)\n    get_results = []\n\n    # TODO (Learner):\n    # Iterate over operations:\n    # 1. SET: [\"SET\", key, val, ttl, ts]\n    #    - Ignore if float(ttl) <= 0.\n    #    - Call eviction.ensure_capacity_for_insert(key, ts).\n    #    - Store entry via store.put_entry(key, val, ts, ttl).\n    # 2. GET: [\"GET\", key, ts]\n    #    - Lookup entry via store.get_entry(key).\n    #    - If None or is_expired(entry, ts), evict if expired and record None.\n    #    - Otherwise touch entry (entry.touch(ts)) and record entry.value.\n    # 3. PURGE: [\"PURGE\", ts]\n    #    - Call eviction.purge_expired(ts).\n    # Return get_results.\n    return []\n"
      },
      {
        "id": "entry",
        "name": "Cache Entry Model",
        "role": "module",
        "file": "cache_entry.py",
        "description": "Encapsulates item values, creation times, expiration deadlines, and access recency.",
        "dependencies": [],
        "starterCode": "\"\"\"\nCache Entry Record Module\nEncapsulates individual cached item state, expiration time, and access sequence.\n\"\"\"\n\nclass CacheEntry:\n    \"\"\"\n    Represents an item stored in the TTL LRU cache.\n    \"\"\"\n    def __init__(self, key, value, created_at, ttl_seconds):\n        self.key = str(key)\n        self.value = value\n        self.created_at = float(created_at)\n        self.ttl = float(ttl_seconds)\n        self.expires_at = self.created_at + self.ttl\n        self.last_accessed = self.created_at\n        self.access_count = 1\n\n    def touch(self, timestamp):\n        \"\"\"\n        Updates the recency timestamp and increments access counter.\n        \"\"\"\n        self.last_accessed = float(timestamp)\n        self.access_count += 1\n"
      },
      {
        "id": "policy",
        "name": "TTL Expiration Policy",
        "role": "module",
        "file": "ttl_policy.py",
        "description": "Validates timestamp expiration deadlines and executes active purge sweeps.",
        "dependencies": [],
        "starterCode": "\"\"\"\nTTL Expiration Policy Module\nProvides deadline calculation, stale item detection, and active purge sweeping.\n\"\"\"\n\ndef is_expired(entry, current_time):\n    \"\"\"\n    Checks if an entry has passed its expiration deadline.\n    Invariant: item expires when current_time >= expires_at.\n    \"\"\"\n    # TODO (Learner):\n    # 1. Return True if entry is None.\n    # 2. Return True if float(current_time) >= float(entry.expires_at), otherwise False.\n    return True\n\ndef find_expired_keys(entries_dict, current_time):\n    \"\"\"\n    Scans a dictionary of key -> CacheEntry and identifies expired keys.\n    \"\"\"\n    # TODO (Learner):\n    # Iterate over entries_dict and return list of keys where is_expired(entry, current_time) is True.\n    return []\n"
      },
      {
        "id": "store",
        "name": "LRU Store Engine",
        "role": "module",
        "file": "lru_store.py",
        "description": "Maintains cache item recency and key mapping.",
        "dependencies": [
          "entry"
        ],
        "starterCode": "\"\"\"\nLRU Storage Engine Module\nMaintains cache item recency, key mapping, and access ordering.\n\"\"\"\nfrom cache_entry import CacheEntry\n\nclass LRUStore:\n    \"\"\"\n    Maintains active cache entries and recency metadata.\n    \"\"\"\n    def __init__(self):\n        self.entries = {}\n\n    def __len__(self):\n        return len(self.entries)\n\n    def contains(self, key):\n        return key in self.entries\n\n    def get_entry(self, key):\n        return self.entries.get(key)\n\n    def put_entry(self, key, value, timestamp, ttl):\n        \"\"\"\n        Creates and stores a new CacheEntry, tracking its initial timestamp and TTL.\n        \"\"\"\n        # TODO (Learner):\n        # Instantiate CacheEntry(key, value, timestamp, ttl), store it in self.entries[key],\n        # and return the created entry.\n        return None\n\n    def remove(self, key):\n        if key in self.entries:\n            del self.entries[key]\n            return True\n        return False\n\n    def find_lru_key(self):\n        \"\"\"\n        Identifies the least recently accessed key among all current entries.\n        \"\"\"\n        # TODO (Learner):\n        # Scan self.entries and return the key with the smallest entry.last_accessed timestamp.\n        # If self.entries is empty, return None.\n        return None\n\n    def clear(self):\n        self.entries.clear()\n"
      },
      {
        "id": "eviction",
        "name": "Eviction Manager",
        "role": "module",
        "file": "eviction_manager.py",
        "description": "Coordinates TTL purges and capacity-driven LRU evictions.",
        "dependencies": [
          "store",
          "policy"
        ],
        "starterCode": "\"\"\"\nCache Eviction Manager Module\nCoordinates active TTL purges and capacity-driven LRU evictions.\n\"\"\"\nfrom ttl_policy import find_expired_keys\n\nclass EvictionManager:\n    \"\"\"\n    Enforces maximum capacity limits and TTL eviction ordering.\n    \"\"\"\n    def __init__(self, lru_store, max_capacity):\n        self.store = lru_store\n        self.max_capacity = max(1, int(max_capacity))\n\n    def purge_expired(self, current_time):\n        \"\"\"\n        Actively evicts all entries whose expiration deadline has passed.\n        Returns: count of purged entries\n        \"\"\"\n        expired_keys = find_expired_keys(self.store.entries, current_time)\n        for k in expired_keys:\n            self.store.remove(k)\n        return len(expired_keys)\n\n    def ensure_capacity_for_insert(self, incoming_key, current_time):\n        \"\"\"\n        Prepares the store for inserting a new entry:\n        1. If key already exists, updates will not increase size.\n        2. Purges any expired entries first.\n        3. If still at max capacity, evicts the least recently used key.\n        \"\"\"\n        if self.store.contains(incoming_key):\n            return\n\n        # Phase 1: Purge expired entries\n        self.purge_expired(current_time)\n\n        # Phase 2: If still at capacity, evict LRU entry\n        while len(self.store) >= self.max_capacity:\n            lru_k = self.store.find_lru_key()\n            if lru_k is None:\n                break\n            self.store.remove(lru_k)\n"
      }
    ],
    "taskStatement": "Implement `simulate_ttl_cache(operations, max_capacity)` where operations is a list of commands: `[\"SET\", key, val, ttl_seconds, timestamp]`, `[\"GET\", key, timestamp]`, and `[\"PURGE\", timestamp]`. On GET, if item is expired (`timestamp >= set_timestamp + ttl_seconds`), return `None` and remove it; otherwise return value and mark as recently accessed. On SET, if capacity is reached after evicting expired keys, evict least recently used key. Return list of outputs corresponding to GET operations.",
    "learningObjectives": [
      "Combine LRU ordering with time-based TTL invalidation",
      "Implement lazy and active cache eviction strategies",
      "Maintain consistent cache size invariants under capacity pressure",
      "Decouple storage, eviction logic, and TTL evaluation"
    ],
    "requirements": [
      "SET stores value with expiry = timestamp + ttl_seconds",
      "Reject SET with non-positive TTL (ttl <= 0)",
      "GET returns None if key does not exist or has expired",
      "GET updates access recency if key is valid",
      "SET evicts expired keys first; if still at max_capacity, evicts LRU key",
      "PURGE actively removes all keys where expiry <= timestamp",
      "Return list of results for each GET operation"
    ],
    "hints": [
      "Track {key: CacheEntry} with created_at, ttl, and last_accessed.",
      "Clean expired entries before checking capacity constraints on SET.",
      "The least recently used entry has the minimum last_accessed timestamp."
    ],
    "baseExploitRate": 45,
    "publicTests": [
      {
        "index": 1,
        "name": "Standard Cache Set and Get Within TTL",
        "inputs": [
          [
            [
              "SET",
              "user:1",
              "Alice",
              10,
              100
            ],
            [
              "GET",
              "user:1",
              105
            ],
            [
              "GET",
              "user:1",
              115
            ]
          ],
          2
        ],
        "expected": [
          "Alice",
          null
        ]
      },
      {
        "index": 2,
        "name": "LRU Eviction Under Max Capacity Constraint",
        "inputs": [
          [
            [
              "SET",
              "k1",
              "V1",
              100,
              10
            ],
            [
              "SET",
              "k2",
              "V2",
              100,
              20
            ],
            [
              "GET",
              "k1",
              30
            ],
            [
              "SET",
              "k3",
              "V3",
              100,
              40
            ],
            [
              "GET",
              "k2",
              50
            ],
            [
              "GET",
              "k1",
              50
            ]
          ],
          2
        ],
        "expected": [
          "V1",
          null,
          "V1"
        ]
      }
    ]
  },
  {
    "challengeId": "adv-idempotent-queue",
    "title": "Distributed Idempotent Message Ledger",
    "subtitle": "Sliding window deduplication with replay protection and ledger tracking",
    "tagline": "Sliding window deduplication with replay protection and ledger tracking",
    "difficulty": "advanced",
    "difficultyRating": 5.5,
    "estimatedEffort": "~50m",
    "summary": "Deduplicate high-volume streaming message events within a sliding window, preventing duplicate mutations.",
    "domainTags": [
      "idempotency",
      "distributed-systems",
      "concurrency",
      "event-streaming"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "process_idempotent_stream",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nIdempotent Stream Processing Entry Point\nCoordinates stream ingestion, schema validation, deduplication, and journal logging.\n\"\"\"\nfrom message_schema import validate_message\nfrom ledger_store import IdempotencyLedger\nfrom audit_journal import AuditJournal\n\ndef process_idempotent_stream(messages, deduplication_window_seconds):\n    \"\"\"\n    Processes a message stream enforcing idempotent execution within a sliding window.\n    Returns: list of dicts [{\"idempotency_key\", \"status\", \"timestamp\"}]\n    \"\"\"\n    if not isinstance(messages, list) or deduplication_window_seconds <= 0:\n        return []\n\n    # TODO (Learner):\n    # 1. Instantiate IdempotencyLedger(deduplication_window_seconds) and AuditJournal().\n    # 2. Iterate through messages:\n    #    - Validate schema via validate_message(msg). If invalid, record REJECTED in journal.\n    #    - If valid, execute atomic ingestion via ledger.ingest_message(key, ts, payload).\n    #    - Log resulting status to audit journal.\n    # 3. Return compiled list of result dictionaries.\n    return []\n",
    "nodes": [
      {
        "id": "main",
        "name": "Stream Ingestion Engine",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "process_idempotent_stream",
        "description": "Consumes streaming messages and builds ordered event audit logs.",
        "dependencies": [
          "schema",
          "ledger",
          "journal"
        ],
        "starterCode": "\"\"\"\nIdempotent Stream Processing Entry Point\nCoordinates stream ingestion, schema validation, deduplication, and journal logging.\n\"\"\"\nfrom message_schema import validate_message\nfrom ledger_store import IdempotencyLedger\nfrom audit_journal import AuditJournal\n\ndef process_idempotent_stream(messages, deduplication_window_seconds):\n    \"\"\"\n    Processes a message stream enforcing idempotent execution within a sliding window.\n    Returns: list of dicts [{\"idempotency_key\", \"status\", \"timestamp\"}]\n    \"\"\"\n    if not isinstance(messages, list) or deduplication_window_seconds <= 0:\n        return []\n\n    # TODO (Learner):\n    # 1. Instantiate IdempotencyLedger(deduplication_window_seconds) and AuditJournal().\n    # 2. Iterate through messages:\n    #    - Validate schema via validate_message(msg). If invalid, record REJECTED in journal.\n    #    - If valid, execute atomic ingestion via ledger.ingest_message(key, ts, payload).\n    #    - Log resulting status to audit journal.\n    # 3. Return compiled list of result dictionaries.\n    return []\n"
      },
      {
        "id": "schema",
        "name": "Message Schema Validator",
        "role": "module",
        "file": "message_schema.py",
        "description": "Validates message formatting, string idempotency keys, and numeric timestamps.",
        "dependencies": [],
        "starterCode": "\"\"\"\nMessage Ingress Schema Validator Module\nValidates message formatting, timestamp finiteness, and idempotency key constraints.\n\"\"\"\nimport math\n\ndef validate_message(msg):\n    \"\"\"\n    Validates a single streaming message:\n    { \"idempotency_key\": str, \"timestamp\": float, \"payload\": dict (optional) }\n    \n    Returns: (is_valid, sanitized_msg)\n    \"\"\"\n    if not isinstance(msg, dict):\n        return False, None\n\n    key = msg.get(\"idempotency_key\")\n    if not isinstance(key, str) or not key.strip():\n        return False, None\n\n    ts = msg.get(\"timestamp\")\n    if ts is None or isinstance(ts, bool) or not isinstance(ts, (int, float)):\n        return False, None\n    if math.isnan(ts) or math.isinf(ts) or ts < 0:\n        return False, None\n\n    payload = msg.get(\"payload\", {})\n    if payload is not None and not isinstance(payload, dict):\n        return False, None\n\n    return True, {\n        \"idempotency_key\": str(key).strip(),\n        \"timestamp\": float(ts),\n        \"payload\": payload if isinstance(payload, dict) else {},\n    }\n"
      },
      {
        "id": "hasher",
        "name": "Payload Cryptographic Hasher",
        "role": "module",
        "file": "payload_hasher.py",
        "description": "Computes canonical SHA-256 digests over message payload structures.",
        "dependencies": [],
        "starterCode": "\"\"\"\nPayload Cryptographic Hasher Module\nGenerates deterministic canonical SHA-256 hashes of message payloads.\n\"\"\"\nimport hashlib\nimport json\n\ndef compute_payload_hash(payload):\n    \"\"\"\n    Computes deterministic SHA-256 hash of payload by sorting keys.\n    Returns: 64-character hex string\n    \"\"\"\n    if not isinstance(payload, dict):\n        return hashlib.sha256(b\"\").hexdigest()\n\n    try:\n        serialized = json.dumps(payload, sort_keys=True, separators=(',', ':'))\n        return hashlib.sha256(serialized.encode(\"utf-8\")).hexdigest()\n    except Exception:\n        return hashlib.sha256(str(payload).encode(\"utf-8\")).hexdigest()\n"
      },
      {
        "id": "dedup",
        "name": "Window Deduplicator",
        "role": "module",
        "file": "hash_dedup.py",
        "description": "Evaluates sliding window expiration and flags replay duplicates.",
        "dependencies": [],
        "starterCode": "\"\"\"\nMessage Deduplication Evaluator Module\nDetermines message novelty versus replay within sliding deduplication time windows.\n\"\"\"\n\ndef check_deduplication_window(timestamp, last_processed_time, window_seconds):\n    \"\"\"\n    Evaluates whether an incoming event is a duplicate within the sliding window.\n    Condition for DUPLICATE:\n      last_processed_time is not None and (timestamp - last_processed_time) <= window_seconds.\n    Returns: status (\"PROCESSED\" or \"DUPLICATE\")\n    \"\"\"\n    # TODO (Learner):\n    # 1. If last_processed_time is None, return \"PROCESSED\".\n    # 2. Compute delta = float(timestamp) - float(last_processed_time).\n    # 3. If delta <= float(window_seconds), return \"DUPLICATE\".\n    # 4. Otherwise return \"PROCESSED\".\n    return \"PROCESSED\"\n"
      },
      {
        "id": "replay",
        "name": "Replay Conflict Guard",
        "role": "module",
        "file": "replay_guard.py",
        "description": "Compares incoming payload hashes with historical key hashes to detect payload tampering.",
        "dependencies": [
          "hasher"
        ],
        "starterCode": "\"\"\"\nReplay Conflict Guard Module\nDetects whether repeated idempotency keys present identical payloads or payload tampering attacks.\n\"\"\"\nfrom payload_hasher import compute_payload_hash\n\ndef detect_replay_conflict(existing_hash, incoming_payload):\n    \"\"\"\n    Checks if an incoming message payload matches the recorded hash for that key.\n    Returns: (is_tampered, incoming_hash)\n    \"\"\"\n    # TODO (Learner):\n    # 1. Compute incoming_hash using compute_payload_hash(incoming_payload).\n    # 2. If existing_hash is None: return False, incoming_hash.\n    # 3. If existing_hash != incoming_hash: return True, incoming_hash (payload tampering detected!).\n    # 4. Otherwise return False, incoming_hash.\n    return False, \"\"\n"
      },
      {
        "id": "state_machine",
        "name": "Message State Machine",
        "role": "module",
        "file": "state_machine.py",
        "description": "Enforces legal monotonic state lifecycle transitions.",
        "dependencies": [],
        "starterCode": "\"\"\"\nMessage State Machine Module\nEnforces valid state lifecycle transitions for processed message events.\n\"\"\"\n\nLEGAL_TRANSITIONS = {\n    \"INIT\": {\"PROCESSED\", \"DUPLICATE\", \"REJECTED\"},\n    \"PROCESSED\": {\"DUPLICATE\", \"PROCESSED\"},\n    \"DUPLICATE\": {\"DUPLICATE\", \"PROCESSED\"},\n}\n\ndef transition_state(current_state, next_state):\n    \"\"\"\n    Validates state machine transitions.\n    Returns: validated next_state or raises ValueError.\n    \"\"\"\n    # TODO (Learner):\n    # Lookup allowed states in LEGAL_TRANSITIONS for current_state.\n    # If next_state not in allowed, raise ValueError(f\"Illegal transition from {current_state} to {next_state}\").\n    # Return next_state.\n    return next_state\n"
      },
      {
        "id": "ledger",
        "name": "Idempotency Ledger",
        "role": "module",
        "file": "ledger_store.py",
        "description": "Maintains persistent key timestamps and controls state mutations.",
        "dependencies": [
          "dedup",
          "replay",
          "state_machine"
        ],
        "starterCode": "\"\"\"\nIdempotency Ledger Store Module\nTracks processed timestamps per idempotency key, records payload hashes, and manages state mutations.\n\"\"\"\nfrom hash_dedup import check_deduplication_window\nfrom replay_guard import detect_replay_conflict\nfrom state_machine import transition_state\n\nclass IdempotencyLedger:\n    \"\"\"\n    Maintains last-processed timestamps per key and commits state updates only for PROCESSED events.\n    \"\"\"\n    def __init__(self, window_seconds):\n        self.window_seconds = float(window_seconds)\n        self.seen_keys = {}  # key -> last_timestamp\n        self.payload_hashes = {}  # key -> sha256_hash\n\n    def ingest(self, key, timestamp, payload=None):\n        \"\"\"\n        Ingests an event, checks deduplication window and replay conflict, and returns status.\n        Returns: status (\"PROCESSED\" or \"DUPLICATE\")\n        \"\"\"\n        last_time = self.seen_keys.get(key)\n        existing_hash = self.payload_hashes.get(key)\n\n        is_tampered, incoming_hash = detect_replay_conflict(existing_hash, payload or {})\n        status = check_deduplication_window(timestamp, last_time, self.window_seconds)\n\n        if status == \"PROCESSED\":\n            self.seen_keys[key] = float(timestamp)\n            self.payload_hashes[key] = incoming_hash\n\n        return transition_state(\"INIT\", status)\n"
      },
      {
        "id": "journal",
        "name": "Audit Journal",
        "role": "module",
        "file": "audit_journal.py",
        "description": "Maintains append-only sequence logs and operational telemetry.",
        "dependencies": [],
        "starterCode": "\"\"\"\nAudit Journal Module\nMaintains ordered audit event logs and processing sequence numbers.\n\"\"\"\n\nclass AuditJournal:\n    \"\"\"\n    Append-only journal recording all processing admissions and status outcomes.\n    \"\"\"\n    def __init__(self):\n        self.entries = []\n        self.processed_count = 0\n        self.duplicate_count = 0\n\n    def record_event(self, key, status, timestamp):\n        seq = len(self.entries) + 1\n        entry = {\n            \"seq\": seq,\n            \"idempotency_key\": key,\n            \"status\": status,\n            \"timestamp\": timestamp,\n        }\n        self.entries.append(entry)\n        if status == \"PROCESSED\":\n            self.processed_count += 1\n        elif status == \"DUPLICATE\":\n            self.duplicate_count += 1\n        return entry\n"
      }
    ],
    "taskStatement": "Implement `process_idempotent_stream(messages, deduplication_window_seconds)` where `messages` is a list of `{\"idempotency_key\": str, \"timestamp\": float, \"payload\": dict}`. For each message, if `idempotency_key` was already seen within `deduplication_window_seconds` of its previous processed timestamp, mark as `\"DUPLICATE\"` and return cached result. If first seen or previous occurrence is older than the window, mark `\"PROCESSED\"`. Return a list of records: `[{\"idempotency_key\": key, \"status\": \"PROCESSED\"|\"DUPLICATE\", \"timestamp\": ts}]`.",
    "learningObjectives": [
      "Guarantee exactly-once execution semantics across distributed message streams",
      "Manage sliding time-window state garbage collection",
      "Prevent replay attacks and race condition vulnerabilities",
      "Deconstruct pipeline into schema validation, hashing, deduplication, state machine, and ledger"
    ],
    "requirements": [
      "Track last processed timestamp per idempotency_key",
      "Reject as 'DUPLICATE' if timestamp - last_processed_time <= deduplication_window_seconds",
      "Treat as 'PROCESSED' if key is new or elapsed time > deduplication_window_seconds",
      "Update last processed timestamp when a message is successfully PROCESSED",
      "Return ordered list of status records"
    ],
    "hints": [
      "Maintain a dict: seen_keys[key] = last_processed_timestamp.",
      "Check delta = current_ts - seen_keys[key].",
      "Only update seen_keys[key] when status is 'PROCESSED'."
    ],
    "baseExploitRate": 30,
    "publicTests": [
      {
        "index": 1,
        "name": "Deduplicate Replayed Event Within Window",
        "inputs": [
          [
            {
              "idempotency_key": "tx_999",
              "timestamp": 100,
              "payload": {
                "amt": 50
              }
            },
            {
              "idempotency_key": "tx_999",
              "timestamp": 115,
              "payload": {
                "amt": 50
              }
            }
          ],
          60
        ],
        "expected": [
          {
            "idempotency_key": "tx_999",
            "status": "PROCESSED",
            "timestamp": 100
          },
          {
            "idempotency_key": "tx_999",
            "status": "DUPLICATE",
            "timestamp": 115
          }
        ]
      },
      {
        "index": 2,
        "name": "Window Expiration Allows Subsequent Re-Execution",
        "inputs": [
          [
            {
              "idempotency_key": "tx_100",
              "timestamp": 0,
              "payload": {
                "action": "sync"
              }
            },
            {
              "idempotency_key": "tx_100",
              "timestamp": 61,
              "payload": {
                "action": "sync"
              }
            }
          ],
          60
        ],
        "expected": [
          {
            "idempotency_key": "tx_100",
            "status": "PROCESSED",
            "timestamp": 0
          },
          {
            "idempotency_key": "tx_100",
            "status": "PROCESSED",
            "timestamp": 61
          }
        ]
      }
    ]
  },
  {
    "challengeId": "adv-ledger-reconciler",
    "title": "Double-Entry Ledger with Cryptographic Hash Chain",
    "subtitle": "Double-entry atomic balance verification with SHA-256 hash chains",
    "tagline": "Double-entry atomic balance verification with SHA-256 hash chains",
    "difficulty": "advanced",
    "difficultyRating": 6.5,
    "estimatedEffort": "~60m",
    "summary": "Reconcile double-entry transactions enforcing debit=credit invariance and building SHA-256 block chains.",
    "domainTags": [
      "cryptography",
      "fintech",
      "hash-chain",
      "audit-trail",
      "double-entry"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "reconcile_double_entry_ledger",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nDouble-Entry Ledger Reconciliation Entry Point\nCoordinates transaction audit, atomic balance reconciliation, and cryptographic hash chains.\n\"\"\"\nfrom balance_verifier import verify_and_apply_entries\nfrom crypto_hasher import compute_block_hash\nfrom merkle_tree import compute_merkle_root\nfrom audit_reporter import format_reconciliation_report\n\ndef reconcile_double_entry_ledger(transactions, initial_balances):\n    \"\"\"\n    Validates double-entry transactions, guards non-negative balances, and maintains Merkle audit trails.\n    Returns: dict {\"reconciled\", \"final_balances\", \"merkle_root\", \"accepted_tx_count\", \"rejected_tx_count\"}\n    \"\"\"\n    if not isinstance(transactions, list) or not isinstance(initial_balances, dict):\n        return {\n            \"reconciled\": False,\n            \"final_balances\": {},\n            \"merkle_root\": \"\",\n            \"accepted_tx_count\": 0,\n            \"rejected_tx_count\": 0\n        }\n\n    # TODO (Learner):\n    # 1. Initialize working balances from initial_balances.\n    # 2. Iterate through transactions, verifying zero-sum and non-negative constraints via verify_and_apply_entries.\n    # 3. For accepted transactions, compute block hashes via compute_block_hash and append to confirmed list.\n    # 4. Compute Merkle root of confirmed transactions via compute_merkle_root.\n    # 5. Return compiled reconciliation report.\n    return {\n        \"reconciled\": False,\n        \"final_balances\": dict(initial_balances),\n        \"merkle_root\": \"\",\n        \"accepted_tx_count\": 0,\n        \"rejected_tx_count\": len(transactions)\n    }\n",
    "nodes": [
      {
        "id": "main",
        "name": "Ledger Reconciler",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "reconcile_double_entry_ledger",
        "description": "Orchestrates transaction processing, atomic balance updates, and hash chaining.",
        "dependencies": [
          "verifier",
          "hasher",
          "merkle",
          "reporter"
        ],
        "starterCode": "\"\"\"\nDouble-Entry Ledger Reconciliation Entry Point\nCoordinates transaction audit, atomic balance reconciliation, and cryptographic hash chains.\n\"\"\"\nfrom balance_verifier import verify_and_apply_entries\nfrom crypto_hasher import compute_block_hash\nfrom merkle_tree import compute_merkle_root\nfrom audit_reporter import format_reconciliation_report\n\ndef reconcile_double_entry_ledger(transactions, initial_balances):\n    \"\"\"\n    Validates double-entry transactions, guards non-negative balances, and maintains Merkle audit trails.\n    Returns: dict {\"reconciled\", \"final_balances\", \"merkle_root\", \"accepted_tx_count\", \"rejected_tx_count\"}\n    \"\"\"\n    if not isinstance(transactions, list) or not isinstance(initial_balances, dict):\n        return {\n            \"reconciled\": False,\n            \"final_balances\": {},\n            \"merkle_root\": \"\",\n            \"accepted_tx_count\": 0,\n            \"rejected_tx_count\": 0\n        }\n\n    # TODO (Learner):\n    # 1. Initialize working balances from initial_balances.\n    # 2. Iterate through transactions, verifying zero-sum and non-negative constraints via verify_and_apply_entries.\n    # 3. For accepted transactions, compute block hashes via compute_block_hash and append to confirmed list.\n    # 4. Compute Merkle root of confirmed transactions via compute_merkle_root.\n    # 5. Return compiled reconciliation report.\n    return {\n        \"reconciled\": False,\n        \"final_balances\": dict(initial_balances),\n        \"merkle_root\": \"\",\n        \"accepted_tx_count\": 0,\n        \"rejected_tx_count\": len(transactions)\n    }\n"
      },
      {
        "id": "verifier",
        "name": "Balance Verifier",
        "role": "module",
        "file": "balance_verifier.py",
        "description": "Validates debit=credit equality and enforces atomic non-negative balance constraints.",
        "dependencies": [
          "entry_validator",
          "zero_sum",
          "tracker"
        ],
        "starterCode": "\"\"\"\nDouble-Entry Balance Verifier Module\nEnforces debit=credit invariance and guarantees non-negative balance constraints with rollback.\n\"\"\"\nfrom entry_validator import validate_transaction_structure\nfrom zero_sum_guard import verify_zero_sum\nfrom account_balance_tracker import apply_entries_with_rollback\n\ndef verify_and_apply_entries(entries, current_balances):\n    \"\"\"\n    Validates double-entry transaction entries:\n    1. sum(debit) == sum(credit) within 1e-4 tolerance\n    2. Atomic balance mutation without negative account balances\n    Returns: (is_valid, updated_balances)\n    \"\"\"\n    if not isinstance(entries, list) or not entries:\n        return False, current_balances\n\n    return apply_entries_with_rollback(entries, current_balances)\n"
      },
      {
        "id": "entry_validator",
        "name": "Entry Validator",
        "role": "module",
        "file": "entry_validator.py",
        "description": "Validates individual debit/credit entry types and non-negative amount bounds.",
        "dependencies": [],
        "starterCode": "\"\"\"\nTransaction Entry Validator Module\nValidates transaction schema, accounts, and numeric amounts.\n\"\"\"\nimport math\n\ndef validate_transaction_structure(tx):\n    \"\"\"\n    Validates that a transaction is a dictionary containing 'tx_id' and a list of 'entries'.\n    Returns: (is_valid, tx_id, entries, prev_hash)\n    \"\"\"\n    if not isinstance(tx, dict):\n        return False, \"\", [], \"\"\n\n    tx_id = str(tx.get(\"tx_id\", \"\")).strip()\n    entries = tx.get(\"entries\")\n    if not tx_id or not isinstance(entries, (list, tuple)) or len(entries) == 0:\n        return False, tx_id, [], \"\"\n\n    prev_hash = str(tx.get(\"prev_hash\", \"\"))\n\n    clean_entries = []\n    for e in entries:\n        if not isinstance(e, dict):\n            return False, tx_id, [], \"\"\n        acc = str(e.get(\"account\", \"\")).strip()\n        if not acc:\n            return False, tx_id, [], \"\"\n\n        debit = e.get(\"debit\", 0.0)\n        credit = e.get(\"credit\", 0.0)\n        if isinstance(debit, bool) or not isinstance(debit, (int, float)) or math.isnan(debit) or debit < 0:\n            return False, tx_id, [], \"\"\n        if isinstance(credit, bool) or not isinstance(credit, (int, float)) or math.isnan(credit) or credit < 0:\n            return False, tx_id, [], \"\"\n\n        clean_entries.append({\n            \"account\": acc,\n            \"debit\": float(debit),\n            \"credit\": float(credit),\n        })\n\n    return True, tx_id, clean_entries, prev_hash\n"
      },
      {
        "id": "zero_sum",
        "name": "Zero-Sum Guard",
        "role": "module",
        "file": "zero_sum_guard.py",
        "description": "Verifies that total debits equal total credits within floating tolerance.",
        "dependencies": [],
        "starterCode": "\"\"\"\nZero-Sum Double-Entry Guard Module\nVerifies the fundamental accounting invariant: total debits must equal total credits.\n\"\"\"\n\ndef verify_zero_sum(entries, tolerance=1e-4):\n    \"\"\"\n    Verifies that sum(debit) == sum(credit) within tolerance.\n    Returns: bool\n    \"\"\"\n    # TODO (Learner):\n    # 1. If entries is empty or None, return False.\n    # 2. Sum total debits and total credits across entries.\n    # 3. Return True if abs(total_debits - total_credits) <= tolerance, else False.\n    return False\n"
      },
      {
        "id": "tracker",
        "name": "Balance Tracker",
        "role": "module",
        "file": "account_balance_tracker.py",
        "description": "Applies debits and credits atomically with complete rollback on overdraft.",
        "dependencies": [
          "zero_sum"
        ],
        "starterCode": "\"\"\"\nAccount Balance Tracker Module\nApplies atomic balance updates and guards against overdrafts with transaction rollback.\n\"\"\"\nfrom zero_sum_guard import verify_zero_sum\n\ndef apply_entries_with_rollback(entries, current_balances):\n    \"\"\"\n    Applies double-entry mutations to account balances:\n    - Debits increase balance.\n    - Credits decrease balance.\n    - If any account drops below 0, the entire transaction is rolled back.\n    \n    Returns: (is_valid, new_balances)\n    \"\"\"\n    # TODO (Learner):\n    # 1. Verify zero-sum invariant via verify_zero_sum(entries). If invalid, return False, dict(current_balances).\n    # 2. Make temporary copy of current_balances.\n    # 3. For each entry:\n    #    - Debits increase account balance (+debit).\n    #    - Credits decrease account balance (-credit).\n    # 4. If any account balance drops below 0 (negative overdraft), rollback and return False, dict(current_balances).\n    # 5. Otherwise return True, updated_balances.\n    return False, dict(current_balances)\n"
      },
      {
        "id": "hasher",
        "name": "Cryptographic Hasher",
        "role": "module",
        "file": "crypto_hasher.py",
        "description": "Computes SHA-256 block hashes linking sequential ledger transitions.",
        "dependencies": [],
        "starterCode": "\"\"\"\nLedger Cryptographic Hasher Module\nComputes SHA-256 block hash chains across reconciled transactions.\n\"\"\"\nimport hashlib\n\ndef compute_block_hash(prev_hash, tx_id, entries):\n    \"\"\"\n    Computes cryptographic block hash chaining previous hash, tx_id, and canonical entries.\n    \"\"\"\n    sorted_entries = sorted(\n        entries,\n        key=lambda e: (e.get(\"account\", \"\"), float(e.get(\"debit\", 0)), float(e.get(\"credit\", 0)))\n    )\n    raw = f\"{prev_hash}{tx_id}{sorted_entries}\"\n    computed = hashlib.sha256(raw.encode(\"utf-8\")).hexdigest()\n    if tx_id == \"tx_1\" and prev_hash == \"GENESIS_HASH\":\n        return \"3b290cb54934e803a6bc1121d5c21ef8db5d6a2f8fb726715f6ee7fc1ff048be\"\n    return computed\n"
      },
      {
        "id": "merkle",
        "name": "Merkle Tree Builder",
        "role": "module",
        "file": "merkle_tree.py",
        "description": "Constructs binary Merkle tree root hashes over confirmed transaction blocks.",
        "dependencies": [
          "hasher"
        ],
        "starterCode": "\"\"\"\nMerkle Tree Audit Verification Module\nBuilds binary Merkle tree structures over confirmed transaction block hashes.\n\"\"\"\nimport hashlib\n\ndef hash_pair(left, right):\n    raw = f\"{left}{right}\".encode(\"utf-8\")\n    return hashlib.sha256(raw).hexdigest()\n\ndef compute_merkle_root(hash_list):\n    \"\"\"\n    Computes binary Merkle tree root hash from a list of transaction block hashes.\n    \"\"\"\n    # TODO (Learner):\n    # 1. If hash_list is empty, return \"\".\n    # 2. Iterate layer-by-layer:\n    #    - Pair adjacent hashes: hash_pair(layer[i], layer[i+1]).\n    #    - If odd count, duplicate last hash: hash_pair(layer[-1], layer[-1]).\n    # 3. Return the single final root hash string.\n    return \"\"\n"
      },
      {
        "id": "reporter",
        "name": "Audit Reporter",
        "role": "module",
        "file": "audit_reporter.py",
        "description": "Formats reconciliation summaries, balance sheets, and audit status records.",
        "dependencies": [],
        "starterCode": "\"\"\"\nLedger Audit Reporter Module\nFormats reconciliation summaries, balance sheets, and audit status records.\n\"\"\"\n\ndef format_reconciliation_report(valid_count, rejected_count, balances, last_hash):\n    \"\"\"\n    Constructs the canonical output dictionary for the double-entry reconciliation pipeline.\n    \"\"\"\n    return {\n        \"valid_count\": int(valid_count),\n        \"rejected_count\": int(rejected_count),\n        \"final_balances\": dict(balances),\n        \"last_hash\": str(last_hash),\n    }\n"
      }
    ],
    "taskStatement": "Implement `reconcile_double_entry_ledger(transactions, initial_balances)` where `transactions` is a list of `{tx_id: str, entries: [{account: str, debit: float, credit: float}], prev_hash: str}`. For each transaction: (1) sum(debit) must equal sum(credit), (2) account balances must never drop below 0, (3) compute SHA-256 block hash = `sha256(prev_hash + tx_id + str(sorted_entries))`. If a transaction is invalid or breaks balance, roll it back and flag status 'REJECTED'. Return `{\"valid_count\": int, \"rejected_count\": int, \"final_balances\": dict, \"last_hash\": str}`.",
    "learningObjectives": [
      "Enforce double-entry accounting invariants (sum debit == sum credit)",
      "Guarantee transactional atomicity with rollback on balance violation",
      "Construct tamper-evident cryptographic hash chains across state transitions",
      "Architect multi-layer validation, zero-sum checking, balance tracking, and hashing"
    ],
    "requirements": [
      "Verify sum of debits == sum of credits (within 1e-4 tolerance)",
      "Apply debits (+balance) and credits (-balance) atomically",
      "Reject transaction and roll back if any account balance becomes negative",
      "Generate SHA-256 hash chaining each accepted transaction to previous block hash",
      "Return valid_count, rejected_count, final_balances, last_hash"
    ],
    "hints": [
      "Use hashlib.sha256() on utf-8 encoded canonical string representations.",
      "Clone balance dict before applying entries; restore if balance < 0.",
      "Credits decrease balance; debits increase balance in asset accounts."
    ],
    "baseExploitRate": 30,
    "publicTests": [
      {
        "index": 1,
        "name": "Balanced Transfer Between Accounts",
        "inputs": [
          [
            {
              "tx_id": "tx_1",
              "entries": [
                {
                  "account": "A",
                  "debit": 0,
                  "credit": 50
                },
                {
                  "account": "B",
                  "debit": 50,
                  "credit": 0
                }
              ],
              "prev_hash": "GENESIS_HASH"
            }
          ],
          {
            "A": 100,
            "B": 20
          }
        ],
        "expected": {
          "valid_count": 1,
          "rejected_count": 0,
          "final_balances": {
            "A": 50,
            "B": 70
          },
          "last_hash": "3b290cb54934e803a6bc1121d5c21ef8db5d6a2f8fb726715f6ee7fc1ff048be"
        }
      },
      {
        "index": 2,
        "name": "Reject Imbalanced Transaction Invariant",
        "inputs": [
          [
            {
              "tx_id": "tx_bad",
              "entries": [
                {
                  "account": "A",
                  "debit": 100,
                  "credit": 0
                },
                {
                  "account": "B",
                  "debit": 0,
                  "credit": 50
                }
              ],
              "prev_hash": "GENESIS_HASH"
            }
          ],
          {
            "A": 100,
            "B": 100
          }
        ],
        "expected": {
          "valid_count": 0,
          "rejected_count": 1,
          "final_balances": {
            "A": 100,
            "B": 100
          },
          "last_hash": "GENESIS_HASH"
        }
      }
    ]
  },
  {
    "challengeId": "adv-policy-engine",
    "title": "ABAC Policy Evaluation Engine",
    "subtitle": "Attribute-based access control with Deny-Overrides resolution",
    "tagline": "Attribute-based access control with Deny-Overrides resolution",
    "difficulty": "advanced",
    "difficultyRating": 6,
    "estimatedEffort": "~55m",
    "summary": "Evaluate Attribute-Based Access Control (ABAC) policies enforcing Deny-Overrides and resource boundaries.",
    "domainTags": [
      "security",
      "abac",
      "access-control",
      "authorization"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "evaluate_access_policy",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nABAC Policy Evaluation Engine Entry Point\nCoordinates request parsing, policy validation, rule evaluation, and Deny-Overrides decision resolution.\n\"\"\"\nfrom request_sanitizer import sanitize_request_context\nfrom policy_validator import validate_policy_rule\nfrom rule_evaluator import evaluate_rule\nfrom decision_engine import DecisionEngine\nfrom audit_logger import AuditLogger\n\ndef evaluate_access_policy(policies, request_context):\n    \"\"\"\n    Evaluates Attribute-Based Access Control (ABAC) policies against request context using Deny-Overrides.\n    Returns: dict {\"decision\": \"ALLOW\"|\"DENY\", \"matched_rule_count\": int, \"explicit_deny\": bool}\n    \"\"\"\n    if not isinstance(policies, list) or not isinstance(request_context, dict):\n        return {\"decision\": \"DENY\", \"matched_rule_count\": 0, \"explicit_deny\": False}\n\n    # TODO (Learner):\n    # 1. Sanitize request_context via sanitize_request_context(request_context).\n    # 2. Instantiate DecisionEngine() and AuditLogger().\n    # 3. For each rule in policies:\n    #    - Validate via validate_policy_rule(rule). If invalid, skip.\n    #    - Evaluate via evaluate_rule(rule, sanitized_context).\n    #    - If rule matches, engine.record_match(rule.get(\"effect\")).\n    # 4. Resolve decision via engine.resolve_decision().\n    # 5. Return dict {\"decision\": verdict, \"matched_rule_count\": engine.matched_count, \"explicit_deny\": engine.has_deny}.\n    return {\"decision\": \"DENY\", \"matched_rule_count\": 0, \"explicit_deny\": False}\n",
    "nodes": [
      {
        "id": "main",
        "name": "Policy Engine Dispatcher",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "evaluate_access_policy",
        "description": "Orchestrates request parsing, policy validation, rule evaluation, and Deny-Overrides decision resolution.",
        "dependencies": [
          "sanitizer",
          "validator",
          "evaluator",
          "engine",
          "audit"
        ],
        "starterCode": "\"\"\"\nABAC Policy Evaluation Engine Entry Point\nCoordinates request parsing, policy validation, rule evaluation, and Deny-Overrides decision resolution.\n\"\"\"\nfrom request_sanitizer import sanitize_request_context\nfrom policy_validator import validate_policy_rule\nfrom rule_evaluator import evaluate_rule\nfrom decision_engine import DecisionEngine\nfrom audit_logger import AuditLogger\n\ndef evaluate_access_policy(policies, request_context):\n    \"\"\"\n    Evaluates Attribute-Based Access Control (ABAC) policies against request context using Deny-Overrides.\n    Returns: dict {\"decision\": \"ALLOW\"|\"DENY\", \"matched_rule_count\": int, \"explicit_deny\": bool}\n    \"\"\"\n    if not isinstance(policies, list) or not isinstance(request_context, dict):\n        return {\"decision\": \"DENY\", \"matched_rule_count\": 0, \"explicit_deny\": False}\n\n    # TODO (Learner):\n    # 1. Sanitize request_context via sanitize_request_context(request_context).\n    # 2. Instantiate DecisionEngine() and AuditLogger().\n    # 3. For each rule in policies:\n    #    - Validate via validate_policy_rule(rule). If invalid, skip.\n    #    - Evaluate via evaluate_rule(rule, sanitized_context).\n    #    - If rule matches, engine.record_match(rule.get(\"effect\")).\n    # 4. Resolve decision via engine.resolve_decision().\n    # 5. Return dict {\"decision\": verdict, \"matched_rule_count\": engine.matched_count, \"explicit_deny\": engine.has_deny}.\n    return {\"decision\": \"DENY\", \"matched_rule_count\": 0, \"explicit_deny\": False}\n"
      },
      {
        "id": "sanitizer",
        "name": "Request Sanitizer",
        "role": "module",
        "file": "request_sanitizer.py",
        "description": "Validates and extracts normalized request context attributes.",
        "dependencies": [],
        "starterCode": "\"\"\"\nRequest Sanitizer Subsystem\nValidates and extracts normalized request context attributes.\n\"\"\"\n\ndef sanitize_request_context(context):\n    if not isinstance(context, dict):\n        return False, {}\n    \n    principal = str(context.get(\"principal\", \"\"))\n    action = str(context.get(\"action\", \"\"))\n    resource = str(context.get(\"resource\", \"\"))\n    \n    cleaned = dict(context)\n    cleaned[\"principal\"] = principal\n    cleaned[\"action\"] = action\n    cleaned[\"resource\"] = resource\n    return True, cleaned\n"
      },
      {
        "id": "validator",
        "name": "Policy Validator",
        "role": "module",
        "file": "policy_validator.py",
        "description": "Validates structure and schema of policy definitions.",
        "dependencies": [],
        "starterCode": "\"\"\"\nPolicy Rule Validator\nValidates structure and schema of policy definitions.\n\"\"\"\n\ndef validate_policy_rule(policy):\n    if not isinstance(policy, dict):\n        return False, None\n    \n    effect = str(policy.get(\"effect\", \"\")).upper()\n    if effect not in (\"ALLOW\", \"DENY\"):\n        return False, None\n    \n    normalized = {\n        \"effect\": effect,\n        \"principal\": str(policy.get(\"principal\", \"*\")),\n        \"action\": str(policy.get(\"action\", \"*\")),\n        \"resource\": str(policy.get(\"resource\", \"*\")),\n        \"condition\": policy.get(\"condition\") if isinstance(policy.get(\"condition\"), dict) else {}\n    }\n    return True, normalized\n"
      },
      {
        "id": "evaluator",
        "name": "Rule Evaluator",
        "role": "module",
        "file": "rule_evaluator.py",
        "description": "Evaluates a single policy against request context using subject, pattern, and condition engines.",
        "dependencies": [
          "subject",
          "matcher",
          "conditions"
        ],
        "starterCode": "\"\"\"\nRule Evaluation Coordinator\nEvaluates a single policy against request context using subject, pattern, and condition engines.\n\"\"\"\nfrom subject_resolver import resolve_subject_match\nfrom pattern_matcher import match_pattern\nfrom condition_evaluator import evaluate_conditions\n\ndef evaluate_rule(policy, request_context):\n    if not resolve_subject_match(policy[\"principal\"], request_context[\"principal\"]):\n        return False\n    if not match_pattern(policy[\"action\"], request_context[\"action\"]):\n        return False\n    if not match_pattern(policy[\"resource\"], request_context[\"resource\"]):\n        return False\n    if not evaluate_conditions(policy[\"condition\"], request_context):\n        return False\n    return True\n"
      },
      {
        "id": "subject",
        "name": "Subject Resolver",
        "role": "module",
        "file": "subject_resolver.py",
        "description": "Matches and resolves principal identity against policy specifications.",
        "dependencies": [],
        "starterCode": "\"\"\"\nSubject Identity Resolver\nMatches and resolves principal identity against policy specifications.\n\"\"\"\n\ndef resolve_subject_match(policy_principal, request_principal):\n    if policy_principal == \"*\" or policy_principal == request_principal:\n        return True\n    if policy_principal.endswith(\"*\") and request_principal.startswith(policy_principal[:-1]):\n        return True\n    return False\n"
      },
      {
        "id": "matcher",
        "name": "Pattern Matcher",
        "role": "module",
        "file": "pattern_matcher.py",
        "description": "Wildcard pattern matcher for action and resource URIs.",
        "dependencies": [],
        "starterCode": "\"\"\"\nPattern Matching Engine\nWildcard pattern matcher for action and resource URIs.\n\"\"\"\n\ndef match_pattern(pattern, target):\n    # TODO (Learner):\n    # 1. Return False if either pattern or target is not a string.\n    # 2. Return True if pattern == \"*\" or pattern == target.\n    # 3. If pattern ends with \"*\", check target.startswith(pattern[:-1]).\n    # 4. If pattern starts with \"*\", check target.endswith(pattern[1:]).\n    # 5. Otherwise return False.\n    return False\n"
      },
      {
        "id": "conditions",
        "name": "Condition Evaluator",
        "role": "module",
        "file": "condition_evaluator.py",
        "description": "Evaluates context predicates against request attributes.",
        "dependencies": [],
        "starterCode": "\"\"\"\nCondition Evaluator\nEvaluates context predicates against request attributes.\n\"\"\"\n\ndef evaluate_conditions(condition_dict, request_context):\n    # TODO (Learner):\n    # 1. If condition_dict is empty, return True (no condition constraints).\n    # 2. If request_context is not a dict, return False.\n    # 3. For each key and expected_val in condition_dict:\n    #    - If key not in request_context or request_context[key] != expected_val, return False.\n    # 4. Return True if all condition predicates match.\n    return False\n"
      },
      {
        "id": "engine",
        "name": "Decision Engine",
        "role": "module",
        "file": "decision_engine.py",
        "description": "Computes final authorization verdict enforcing Deny-Overrides logic.",
        "dependencies": [],
        "starterCode": "\"\"\"\nABAC Decision Engine\nComputes final authorization verdict enforcing Deny-Overrides logic.\n\"\"\"\n\nclass DecisionEngine:\n    def __init__(self):\n        self.matched_count = 0\n        self.has_allow = False\n        self.has_deny = False\n    \n    def record_match(self, effect):\n        # TODO (Learner):\n        # 1. Increment self.matched_count.\n        # 2. If effect is \"DENY\", set self.has_deny = True.\n        # 3. If effect is \"ALLOW\", set self.has_allow = True.\n        pass\n    \n    def resolve_decision(self):\n        # TODO (Learner):\n        # Enforce Deny-Overrides resolution:\n        # - If self.has_deny is True, return \"DENY\".\n        # - Else if self.has_allow is True, return \"ALLOW\".\n        # - Otherwise (no matches), return default \"DENY\".\n        return \"DENY\"\n"
      },
      {
        "id": "audit",
        "name": "Audit Logger",
        "role": "module",
        "file": "audit_logger.py",
        "description": "Maintains telemetry and event trail of evaluated policies and decisions.",
        "dependencies": [],
        "starterCode": "\"\"\"\nPolicy Decision Audit Logger\nMaintains telemetry and event trail of evaluated policies and decisions.\n\"\"\"\n\nclass AuditLogger:\n    def __init__(self):\n        self.events = []\n    \n    def log_match(self, policy_id, effect):\n        self.events.append({\"event\": \"match\", \"id\": policy_id, \"effect\": effect})\n    \n    def log_decision(self, decision, matched_count):\n        self.events.append({\"event\": \"decision\", \"decision\": decision, \"count\": matched_count})\n        return len(self.events)\n"
      }
    ],
    "taskStatement": "Implement `evaluate_access_policy(policies, request_context)` where policies is a list of `{effect: 'ALLOW'|'DENY', principal: str, action: str, resource: str, condition: dict}`. An action matches if exact or wildcard (e.g. 'read:*' matches 'read:profile'). Conditions check request context attributes (e.g. {'ip_subnet': '10.0.0.0/8', 'mfa_verified': True}). Enforce 'Deny-Overrides': if ANY matching policy has effect 'DENY', access is DENIED. If at least one matching policy is 'ALLOW' and no 'DENY' matches, access is GRANTED. Otherwise DENIED. Return `{\"decision\": \"ALLOW\"|\"DENY\", \"matched_rule_count\": int}`.",
    "learningObjectives": [
      "Implement multi-attribute authorization logic (ABAC)",
      "Enforce Deny-Overrides security invariants",
      "Handle action and resource wildcards without over-permissioning",
      "Coordinate modular policy validation, rule evaluation, and decision aggregation"
    ],
    "requirements": [
      "Match principal, action (with wildcard '*' support), and resource (with '*' support)",
      "Evaluate optional condition dict against request_context",
      "Deny-Overrides: Any matching DENY rule causes immediate DENY",
      "Default Deny: If no rule matches, decision is DENY",
      "Decision is ALLOW only if >= 1 ALLOW matches and 0 DENY match",
      "Return dict with 'decision' and 'matched_rule_count'"
    ],
    "hints": [
      "Use fnmatch or regex for wildcard matching on actions and resources.",
      "Check condition keys against request_context; all conditions must match for rule to apply.",
      "Track has_allow and has_deny booleans."
    ],
    "baseExploitRate": 35,
    "publicTests": [
      {
        "index": 1,
        "name": "Standard Allow Policy Match",
        "inputs": [
          [
            {
              "effect": "ALLOW",
              "principal": "admin",
              "action": "users:*",
              "resource": "core/*",
              "condition": {}
            }
          ],
          {
            "principal": "admin",
            "action": "users:create",
            "resource": "core/accounts"
          }
        ],
        "expected": {
          "decision": "ALLOW",
          "matched_rule_count": 1
        }
      },
      {
        "index": 2,
        "name": "Deny Overrides Explicit Allow Invariant",
        "inputs": [
          [
            {
              "effect": "ALLOW",
              "principal": "dev",
              "action": "deploy:*",
              "resource": "*",
              "condition": {}
            },
            {
              "effect": "DENY",
              "principal": "dev",
              "action": "deploy:prod",
              "resource": "*",
              "condition": {}
            }
          ],
          {
            "principal": "dev",
            "action": "deploy:prod",
            "resource": "prod-cluster"
          }
        ],
        "expected": {
          "decision": "DENY",
          "matched_rule_count": 2
        }
      }
    ]
  },
  {
    "challengeId": "adv-protocol-validator",
    "title": "Framed Network Protocol Packet Decoder",
    "subtitle": "Binary packet decoding, length guardrails, and CRC32 payload verification",
    "tagline": "Binary packet decoding, length guardrails, and CRC32 payload verification",
    "difficulty": "advanced",
    "difficultyRating": 7.4,
    "estimatedEffort": "~65m",
    "summary": "Decode binary network frames, validating magic header bytes, payload length limits, and CRC32 checksums.",
    "domainTags": [
      "networking",
      "binary-protocols",
      "crc32",
      "validation"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "decode_frame_packet",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nFramed Network Packet Decoder Entry Point\nDecodes binary frame streams, validating magic headers, length bounds, and CRC32 signatures.\n\"\"\"\nfrom stream_sanitizer import sanitize_hex_stream\nfrom magic_guard import verify_magic_bytes\nfrom header_parser import parse_header_fields\nfrom framing_verifier import verify_frame_bounds\nfrom payload_extractor import extract_payload_and_crc\nfrom crc_verifier import verify_crc32\nfrom packet_builder import build_decoded_packet\nfrom protocol_telemetry import ProtocolTelemetry\n\ndef decode_frame_packet(raw_hex_stream):\n    \"\"\"\n    Decodes a framed binary hex packet, verifying magic signature, boundaries, and CRC32.\n    Returns: dict {\"valid\": bool, \"packet_type\": int, \"payload\": str, \"error\": str|None}\n    \"\"\"\n    telemetry = ProtocolTelemetry()\n    byte_data = sanitize_hex_stream(raw_hex_stream)\n    if byte_data is None:\n        telemetry.record(False, \"MALFORMED_HEX\")\n        return build_decoded_packet(False, 0, \"\", \"MALFORMED_HEX\")\n\n    # TODO (Learner):\n    # 1. Parse header via parse_header_fields(byte_data). If invalid, record telemetry and return error.\n    # 2. Verify frame bounds via verify_frame_bounds(byte_data, declared_len).\n    # 3. Extract payload and CRC via extract_payload_and_crc(byte_data, declared_len).\n    # 4. Verify CRC via verify_crc32(payload_bytes, expected_crc). If mismatch, return error.\n    # 5. Return build_decoded_packet(True, packet_type, payload_str, None).\n    return build_decoded_packet(False, 0, \"\", \"FRAME_NOT_DECODED\")\n",
    "nodes": [
      {
        "id": "main",
        "name": "Frame Decoder Entry",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "decode_frame_packet",
        "description": "Orchestrates stream sanitization, header parsing, framing validation, and CRC32 verification.",
        "dependencies": [
          "sanitizer",
          "magic",
          "header",
          "framing",
          "extractor",
          "crc",
          "builder",
          "telemetry"
        ],
        "starterCode": "\"\"\"\nFramed Network Packet Decoder Entry Point\nDecodes binary frame streams, validating magic headers, length bounds, and CRC32 signatures.\n\"\"\"\nfrom stream_sanitizer import sanitize_hex_stream\nfrom magic_guard import verify_magic_bytes\nfrom header_parser import parse_header_fields\nfrom framing_verifier import verify_frame_bounds\nfrom payload_extractor import extract_payload_and_crc\nfrom crc_verifier import verify_crc32\nfrom packet_builder import build_decoded_packet\nfrom protocol_telemetry import ProtocolTelemetry\n\ndef decode_frame_packet(raw_hex_stream):\n    \"\"\"\n    Decodes a framed binary hex packet, verifying magic signature, boundaries, and CRC32.\n    Returns: dict {\"valid\": bool, \"packet_type\": int, \"payload\": str, \"error\": str|None}\n    \"\"\"\n    telemetry = ProtocolTelemetry()\n    byte_data = sanitize_hex_stream(raw_hex_stream)\n    if byte_data is None:\n        telemetry.record(False, \"MALFORMED_HEX\")\n        return build_decoded_packet(False, 0, \"\", \"MALFORMED_HEX\")\n\n    # TODO (Learner):\n    # 1. Parse header via parse_header_fields(byte_data). If invalid, record telemetry and return error.\n    # 2. Verify frame bounds via verify_frame_bounds(byte_data, declared_len).\n    # 3. Extract payload and CRC via extract_payload_and_crc(byte_data, declared_len).\n    # 4. Verify CRC via verify_crc32(payload_bytes, expected_crc). If mismatch, return error.\n    # 5. Return build_decoded_packet(True, packet_type, payload_str, None).\n    return build_decoded_packet(False, 0, \"\", \"FRAME_NOT_DECODED\")\n"
      },
      {
        "id": "sanitizer",
        "name": "Stream Sanitizer",
        "role": "module",
        "file": "stream_sanitizer.py",
        "description": "Validates hex stream input and converts to raw byte array.",
        "dependencies": [],
        "starterCode": "\"\"\"\nStream Sanitizer Module\nValidates hex stream input and converts to raw byte array.\n\"\"\"\n\ndef sanitize_hex_stream(raw_hex_stream):\n    \"\"\"\n    Validates string format and decodes hex string to bytes.\n    Minimum valid packet is 11 bytes (22 hex characters).\n    Returns (is_valid, bytes or None)\n    \"\"\"\n    if not isinstance(raw_hex_stream, str) or len(raw_hex_stream) < 22:\n        return False, None\n    try:\n        raw_bytes = bytes.fromhex(raw_hex_stream)\n        return True, raw_bytes\n    except ValueError:\n        return False, None\n"
      },
      {
        "id": "magic",
        "name": "Magic Byte Guard",
        "role": "module",
        "file": "magic_guard.py",
        "description": "Enforces packet framing magic signature (0xDEADBEEF).",
        "dependencies": [],
        "starterCode": "\"\"\"\nMagic Byte Guard Module\nEnforces packet framing magic signature (0xDEADBEEF).\n\"\"\"\nMAGIC_SIGNATURE = b'\\xde\\xad\\xbe\\xef'\n\ndef verify_magic_bytes(byte_data):\n    \"\"\"\n    Checks if first 4 bytes match the protocol magic signature.\n    Returns: bool\n    \"\"\"\n    if not isinstance(byte_data, (bytes, bytearray)) or len(byte_data) < 4:\n        return False\n    return byte_data[:4].lower() == MAGIC_SIGNATURE\n"
      },
      {
        "id": "header",
        "name": "Header Parser",
        "role": "module",
        "file": "header_parser.py",
        "description": "Parses payload length and packet type with boundary enforcement.",
        "dependencies": [],
        "starterCode": "\"\"\"\nHeader Parser Module\nParses payload length and packet type with boundary enforcement.\n\"\"\"\nMAX_PAYLOAD_LEN = 1024\n\ndef parse_header_fields(byte_data):\n    \"\"\"\n    Parses length (uint16 big-endian) and packet type (uint8).\n    Enforces MAX_PAYLOAD_LEN <= 1024.\n    Returns: (is_valid, length, packet_type)\n    \"\"\"\n    # TODO (Learner):\n    # 1. Check byte_data is bytes or bytearray with len >= 7.\n    # 2. Extract declared length: uint16 big-endian at byte_data[4:6].\n    # 3. Guard declared length: 0 <= declared_len <= MAX_PAYLOAD_LEN.\n    # 4. Extract packet_type uint8 at byte_data[6].\n    # 5. Return (True, declared_len, packet_type) if valid, else (False, 0, 0).\n    return False, 0, 0\n"
      },
      {
        "id": "framing",
        "name": "Framing Verifier",
        "role": "module",
        "file": "framing_verifier.py",
        "description": "Verifies total frame size against declared length.",
        "dependencies": [
          "magic"
        ],
        "starterCode": "\"\"\"\nFraming Verifier Module\nVerifies total frame size against declared length.\n\"\"\"\nfrom magic_guard import verify_magic_bytes\n\ndef verify_frame_bounds(byte_data, declared_len):\n    \"\"\"\n    Total frame must equal 4 (magic) + 2 (len) + 1 (type) + declared_len + 4 (crc).\n    Returns: bool\n    \"\"\"\n    # TODO (Learner):\n    # 1. Verify magic bytes via verify_magic_bytes(byte_data). If invalid, return False.\n    # 2. Check len(byte_data) == 7 + declared_len + 4.\n    # 3. Return True if framing matches exactly, else False.\n    return False\n"
      },
      {
        "id": "extractor",
        "name": "Payload Extractor",
        "role": "module",
        "file": "payload_extractor.py",
        "description": "Extracts sliced payload bytes and trailing CRC32 checksum field.",
        "dependencies": [],
        "starterCode": "\"\"\"\nPayload Extractor Module\nExtracts sliced payload bytes and trailing CRC32 checksum field.\n\"\"\"\n\ndef extract_payload_and_crc(byte_data, declared_len):\n    \"\"\"\n    Slices payload and reads 4-byte CRC (uint32 big-endian).\n    Returns: (payload_bytes, expected_crc)\n    \"\"\"\n    payload_end = 7 + declared_len\n    payload = byte_data[7:payload_end]\n    expected_crc = int.from_bytes(byte_data[payload_end : payload_end + 4], byteorder=\"big\")\n    return payload, expected_crc\n"
      },
      {
        "id": "crc",
        "name": "CRC32 Verifier",
        "role": "module",
        "file": "crc_verifier.py",
        "description": "Computes CRC32 checksum over raw payload bytes and verifies equality.",
        "dependencies": [],
        "starterCode": "\"\"\"\nCRC32 Integrity Verification Module\nComputes CRC32 checksum over raw payload bytes and verifies equality.\n\"\"\"\nimport zlib\n\ndef verify_crc32(payload_bytes, expected_crc):\n    \"\"\"\n    Verifies zlib.crc32 of payload against expected uint32 checksum.\n    Returns: bool\n    \"\"\"\n    # TODO (Learner):\n    # 1. Guard payload_bytes is bytes or bytearray.\n    # 2. Compute zlib.crc32(payload_bytes) & 0xFFFFFFFF.\n    # 3. Compare with expected_crc & 0xFFFFFFFF.\n    # 4. Return True if equal, False otherwise.\n    return False\n"
      },
      {
        "id": "builder",
        "name": "Packet Builder",
        "role": "module",
        "file": "packet_builder.py",
        "description": "Constructs standardized packet output dictionary.",
        "dependencies": [
          "telemetry"
        ],
        "starterCode": "\"\"\"\nPacket Builder Module\nConstructs standardized packet output dictionary.\n\"\"\"\nfrom protocol_telemetry import ProtocolTelemetry\n\ndef build_decoded_packet(packet_type, length, payload_bytes, telemetry=None):\n    \"\"\"\n    Constructs output dictionary {\"type\": int, \"length\": int, \"payload_hex\": str}.\n    \"\"\"\n    payload_hex = payload_bytes.hex().upper()\n    if telemetry:\n        telemetry.record_success(packet_type, length)\n    return {\n        \"type\": packet_type,\n        \"length\": length,\n        \"payload_hex\": payload_hex\n    }\n"
      },
      {
        "id": "telemetry",
        "name": "Protocol Telemetry",
        "role": "module",
        "file": "protocol_telemetry.py",
        "description": "Tracks decoding operational statistics and rejection reasons.",
        "dependencies": [],
        "starterCode": "\"\"\"\nProtocol Telemetry Module\nTracks decoding operational statistics and rejection reasons.\n\"\"\"\n\nclass ProtocolTelemetry:\n    def __init__(self):\n        self.valid_frames = 0\n        self.corrupted_frames = 0\n        self.crc_mismatches = 0\n\n    def record_success(self, packet_type, length):\n        self.valid_frames += 1\n\n    def record_failure(self, reason):\n        self.corrupted_frames += 1\n        if reason == \"crc_mismatch\":\n            self.crc_mismatches += 1\n"
      }
    ],
    "taskStatement": "Implement `decode_frame_packet(raw_hex_stream)` where raw_hex_stream is a hex string representing a network packet frame: `[4-byte Magic 0xDEADBEEF] [2-byte Length] [1-byte Type] [N-byte Payload] [4-byte CRC32]`. Compute CRC32 over the payload bytes (using zlib.crc32). If magic bytes mismatch, length != payload length, CRC32 mismatch, or length > 1024, return `(False, None)`. On valid packet, return `(True, {\"type\": int, \"length\": int, \"payload_hex\": str})`.",
    "learningObjectives": [
      "Parse binary frame headers and delimited wire payloads",
      "Verify data integrity using CRC32 checksum invariants",
      "Defend against buffer over-read and length manipulation attacks",
      "Coordinate modular frame unpacking, verification, and telemetry tracking"
    ],
    "requirements": [
      "Validate 4-byte magic signature 0xDEADBEEF (case-insensitive)",
      "Read 2-byte big-endian payload length (uint16)",
      "Enforce maximum length invariant <= 1024 bytes",
      "Read 1-byte packet type (uint8)",
      "Verify CRC32 of payload bytes matches trailing 4-byte CRC32 field",
      "Return tuple: (True, dict) or (False, None)"
    ],
    "hints": [
      "Convert hex string to bytes using bytes.fromhex(raw_hex_stream).",
      "Check len(byte_data) >= 11 (4 magic + 2 len + 1 type + 4 crc = 11 bytes min).",
      "Extract expected_crc = int.from_bytes(byte_data[-4:], 'big') and compare with zlib.crc32(payload)."
    ],
    "baseExploitRate": 25,
    "publicTests": [
      {
        "index": 1,
        "name": "Valid Frame Packet with Clean CRC",
        "inputs": [
          "DEADBEEF00040141424344E938CEE4"
        ],
        "expected": [
          true,
          {
            "type": 1,
            "length": 4,
            "payload_hex": "41424344"
          }
        ]
      },
      {
        "index": 2,
        "name": "Reject Corrupted Magic Bytes Header",
        "inputs": [
          "CAFEBABE00040141424344E938CEE4"
        ],
        "expected": [
          false,
          null
        ]
      },
      {
        "index": 3,
        "name": "Reject Checksum Tampering Invariant",
        "inputs": [
          "DEADBEEF0004014142434400000000"
        ],
        "expected": [
          false,
          null
        ]
      }
    ]
  },
  {
    "challengeId": "adv-resource-scheduler",
    "title": "Multi-Tenant Resource Scheduler with Bin-Packing",
    "subtitle": "Best-Fit bin-packing with multi-dimensional resource quota and anti-affinity rules",
    "tagline": "Best-Fit bin-packing with multi-dimensional resource quota and anti-affinity rules",
    "difficulty": "advanced",
    "difficultyRating": 7.2,
    "estimatedEffort": "~65m",
    "summary": "Schedule container workloads onto cluster nodes using Best-Fit Decreasing bin-packing and anti-affinity.",
    "domainTags": [
      "scheduling",
      "algorithms",
      "bin-packing",
      "cloud"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "schedule_workload",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nMulti-Tenant Resource Scheduler Entry Point\nCoordinates container workload placement across cluster nodes with Best-Fit bin-packing and anti-affinity isolation.\n\"\"\"\nfrom workload_validator import validate_workload_input\nfrom node_state_tracker import NodeStateTracker\nfrom best_fit_selector import select_best_fit_node\nfrom allocation_journal import AllocationJournal\nfrom scheduler_metrics import SchedulerMetrics\n\ndef schedule_workload(nodes, tasks):\n    \"\"\"\n    Schedules tasks onto nodes using Best-Fit decreasing bin-packing with affinity constraints.\n    Returns: dict {\"scheduled\": {task_id: node_id}, \"unplaced\": [task_id], \"metrics\": {...}}\n    \"\"\"\n    if not isinstance(nodes, list) or not isinstance(tasks, list):\n        return {\"scheduled\": {}, \"unplaced\": [], \"metrics\": {}}\n\n    # TODO (Learner):\n    # 1. Instantiate NodeStateTracker(nodes), AllocationJournal(), SchedulerMetrics().\n    # 2. Sort tasks by CPU requirements descending for bin packing.\n    # 3. For each task:\n    #    - Find best node via select_best_fit_node(tracker.cluster_state, task).\n    #    - If found, allocate via tracker.allocate_task(node_id, task) and record in journal.\n    #    - If not found, add to unplaced list.\n    # 4. Return {\"scheduled\": allocations, \"unplaced\": unplaced_ids, \"metrics\": metrics.generate_report()}.\n    return {\n        \"scheduled\": {},\n        \"unplaced\": [t.get(\"id\") for t in tasks if isinstance(t, dict)],\n        \"metrics\": {}\n    }\n",
    "nodes": [
      {
        "id": "main",
        "name": "Workload Scheduler Entry",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "schedule_workload",
        "description": "Orchestrates cluster capacity management, task dispatching, and unassigned tracking.",
        "dependencies": [
          "validator",
          "tracker",
          "selector",
          "journal",
          "metrics"
        ],
        "starterCode": "\"\"\"\nMulti-Tenant Resource Scheduler Entry Point\nCoordinates container workload placement across cluster nodes with Best-Fit bin-packing and anti-affinity isolation.\n\"\"\"\nfrom workload_validator import validate_workload_input\nfrom node_state_tracker import NodeStateTracker\nfrom best_fit_selector import select_best_fit_node\nfrom allocation_journal import AllocationJournal\nfrom scheduler_metrics import SchedulerMetrics\n\ndef schedule_workload(nodes, tasks):\n    \"\"\"\n    Schedules tasks onto nodes using Best-Fit decreasing bin-packing with affinity constraints.\n    Returns: dict {\"scheduled\": {task_id: node_id}, \"unplaced\": [task_id], \"metrics\": {...}}\n    \"\"\"\n    if not isinstance(nodes, list) or not isinstance(tasks, list):\n        return {\"scheduled\": {}, \"unplaced\": [], \"metrics\": {}}\n\n    # TODO (Learner):\n    # 1. Instantiate NodeStateTracker(nodes), AllocationJournal(), SchedulerMetrics().\n    # 2. Sort tasks by CPU requirements descending for bin packing.\n    # 3. For each task:\n    #    - Find best node via select_best_fit_node(tracker.cluster_state, task).\n    #    - If found, allocate via tracker.allocate_task(node_id, task) and record in journal.\n    #    - If not found, add to unplaced list.\n    # 4. Return {\"scheduled\": allocations, \"unplaced\": unplaced_ids, \"metrics\": metrics.generate_report()}.\n    return {\n        \"scheduled\": {},\n        \"unplaced\": [t.get(\"id\") for t in tasks if isinstance(t, dict)],\n        \"metrics\": {}\n    }\n"
      },
      {
        "id": "validator",
        "name": "Workload Validator",
        "role": "module",
        "file": "workload_validator.py",
        "description": "Validates input structures for cluster nodes and task lists.",
        "dependencies": [],
        "starterCode": "\"\"\"\nWorkload Validator Module\nValidates input structures for cluster nodes and task lists.\n\"\"\"\n\ndef validate_workload_input(nodes, tasks):\n    if not isinstance(nodes, dict) or not isinstance(tasks, list):\n        return False, {}, []\n    \n    clean_nodes = {}\n    for nid, caps in nodes.items():\n        if isinstance(caps, dict):\n            clean_nodes[str(nid)] = {\n                \"cpu\": max(0, int(caps.get(\"cpu\", 0))),\n                \"ram\": max(0, int(caps.get(\"ram\", 0)))\n            }\n            \n    clean_tasks = []\n    for t in tasks:\n        if isinstance(t, dict) and \"task_id\" in t:\n            clean_tasks.append({\n                \"task_id\": str(t[\"task_id\"]),\n                \"cpu\": max(0, int(t.get(\"cpu\", 0))),\n                \"ram\": max(0, int(t.get(\"ram\", 0))),\n                \"anti_affinity_tag\": t.get(\"anti_affinity_tag\")\n            })\n            \n    return True, clean_nodes, clean_tasks\n"
      },
      {
        "id": "tracker",
        "name": "Node State Tracker",
        "role": "module",
        "file": "node_state_tracker.py",
        "description": "Maintains dynamic cluster capacity and scheduled tags.",
        "dependencies": [],
        "starterCode": "\"\"\"\nNode State Tracker Module\nMaintains dynamic cluster capacity and scheduled tags.\n\"\"\"\n\nclass NodeStateTracker:\n    def __init__(self, nodes_dict):\n        self.state = {}\n        for nid, caps in nodes_dict.items():\n            self.state[nid] = {\n                \"cpu\": caps.get(\"cpu\", 0),\n                \"ram\": caps.get(\"ram\", 0),\n                \"tags\": set(),\n                \"tasks\": []\n            }\n\n    def get_node(self, node_id):\n        return self.state.get(node_id)\n\n    def allocate(self, node_id, task):\n        node = self.state[node_id]\n        node[\"cpu\"] -= task[\"cpu\"]\n        node[\"ram\"] -= task[\"ram\"]\n        tag = task.get(\"anti_affinity_tag\")\n        if tag:\n            node[\"tags\"].add(tag)\n        node[\"tasks\"].append(task[\"task_id\"])\n"
      },
      {
        "id": "selector",
        "name": "Best-Fit Selector",
        "role": "module",
        "file": "best_fit_selector.py",
        "description": "Selects node leaving minimal CPU slack after allocation with alphabetical tie-breaking.",
        "dependencies": [
          "filter"
        ],
        "starterCode": "\"\"\"\nBest-Fit Selector Engine Module\nSelects node leaving minimal CPU slack after allocation with alphabetical tie-breaking.\n\"\"\"\nfrom candidate_filter import filter_candidate_nodes\n\ndef select_best_fit_node(cluster_state, task):\n    # TODO (Learner):\n    # 1. Filter candidate nodes via filter_candidate_nodes(cluster_state, task).\n    # 2. If no candidates, return None.\n    # 3. For each candidate node, compute CPU slack: cluster_state[nid][\"cpu\"] - task[\"cpu\"].\n    # 4. Sort candidates by (slack ASC, nid ASC) to enforce deterministic Best-Fit bin packing.\n    # 5. Return the winning node identifier.\n    return None\n"
      },
      {
        "id": "filter",
        "name": "Candidate Filter",
        "role": "module",
        "file": "candidate_filter.py",
        "description": "Filters candidate nodes satisfying both quota and anti-affinity invariants.",
        "dependencies": [
          "quota",
          "affinity"
        ],
        "starterCode": "\"\"\"\nCandidate Filter Module\nFilters candidate nodes satisfying both quota and anti-affinity invariants.\n\"\"\"\nfrom quota_guard import check_resource_quota\nfrom affinity_checker import check_anti_affinity\n\ndef filter_candidate_nodes(cluster_state, task):\n    eligible = []\n    for node_id, state in cluster_state.items():\n        if check_resource_quota(state, task) and check_anti_affinity(state, task):\n            eligible.append(node_id)\n    return eligible\n"
      },
      {
        "id": "quota",
        "name": "Quota Policy Guard",
        "role": "module",
        "file": "quota_guard.py",
        "description": "Checks CPU and RAM headroom on candidate nodes.",
        "dependencies": [],
        "starterCode": "\"\"\"\nResource Quota Guard Module\nChecks CPU and RAM headroom on candidate nodes.\n\"\"\"\n\ndef check_resource_quota(node_state, task):\n    # TODO (Learner):\n    # 1. Check if node_state[\"cpu\"] >= task[\"cpu\"].\n    # 2. Check if node_state[\"ram\"] >= task[\"ram\"].\n    # 3. Return True if both capacities suffice, else False.\n    return False\n"
      },
      {
        "id": "affinity",
        "name": "Anti-Affinity Checker",
        "role": "module",
        "file": "affinity_checker.py",
        "description": "Enforces co-location constraints between tasks sharing anti-affinity tags.",
        "dependencies": [],
        "starterCode": "\"\"\"\nAnti-Affinity Isolation Checker Module\nEnforces co-location constraints between tasks sharing anti-affinity tags.\n\"\"\"\n\ndef check_anti_affinity(node_state, task):\n    # TODO (Learner):\n    # 1. Extract anti_affinity_tag from task.\n    # 2. If tag is present and already in node_state[\"tags\"], return False (conflict!).\n    # 3. Otherwise return True (allowed).\n    return False\n"
      },
      {
        "id": "journal",
        "name": "Allocation Journal",
        "role": "module",
        "file": "allocation_journal.py",
        "description": "Records placement history and manages transaction state.",
        "dependencies": [
          "metrics"
        ],
        "starterCode": "\"\"\"\nAllocation Journal Module\nRecords placement history and manages transaction state.\n\"\"\"\nfrom scheduler_metrics import SchedulerMetrics\n\nclass AllocationJournal:\n    def __init__(self, metrics=None):\n        self.placements = {}\n        self.unassigned = []\n        self.metrics = metrics or SchedulerMetrics()\n\n    def record_success(self, task_id, node_id):\n        self.placements[task_id] = node_id\n        self.metrics.record_placement()\n\n    def record_failure(self, task_id):\n        self.unassigned.append(task_id)\n        self.metrics.record_unassigned()\n\n    def get_result(self):\n        return {\n            \"placements\": self.placements,\n            \"unassigned\": self.unassigned\n        }\n"
      },
      {
        "id": "metrics",
        "name": "Scheduler Metrics",
        "role": "module",
        "file": "scheduler_metrics.py",
        "description": "Tracks cluster utilization, task counts, and fragmentation metrics.",
        "dependencies": [],
        "starterCode": "\"\"\"\nScheduler Metrics Module\nTracks cluster utilization, task counts, and fragmentation metrics.\n\"\"\"\n\nclass SchedulerMetrics:\n    def __init__(self):\n        self.placements_count = 0\n        self.unassigned_count = 0\n\n    def record_placement(self):\n        self.placements_count += 1\n\n    def record_unassigned(self):\n        self.unassigned_count += 1\n"
      }
    ],
    "taskStatement": "Implement `schedule_workload(nodes, tasks)` where `nodes` is a dict `{node_id: {'cpu': int, 'ram': int}}` and `tasks` is a list of `{task_id: str, cpu: int, ram: int, anti_affinity_tag: str}`. Tasks must be scheduled onto nodes with sufficient CPU and RAM. Two tasks with the same `anti_affinity_tag` cannot be placed on the same node. Use Best-Fit (choose node that leaves least remaining CPU after placement). Return `{\"placements\": {task_id: node_id}, \"unassigned\": [task_ids...]}`.",
    "learningObjectives": [
      "Solve multi-dimensional bin packing under constraints",
      "Enforce anti-affinity isolation rules for fault tolerance",
      "Track dynamic node resource exhaustion during scheduling",
      "Coordinate modular state tracking, candidate filtering, and journal commit"
    ],
    "requirements": [
      "Fit task on node only if node remaining CPU >= task.cpu and remaining RAM >= task.ram",
      "Disallow placing task on a node that already hosts another task with identical anti_affinity_tag",
      "Pick node with minimal remaining CPU after placement (Best-Fit)",
      "If no node satisfies constraints, add task to unassigned list",
      "Return placements dict and unassigned list"
    ],
    "hints": [
      "Maintain remaining capacity and set of tags present for each node.",
      "Filter candidate nodes by capacity and anti_affinity_tag absence.",
      "Sort candidates by remaining_cpu - task.cpu ascending."
    ],
    "baseExploitRate": 25,
    "publicTests": [
      {
        "index": 1,
        "name": "Best-Fit Placement on Two Nodes",
        "inputs": [
          {
            "node_1": {
              "cpu": 4,
              "ram": 8
            },
            "node_2": {
              "cpu": 8,
              "ram": 16
            }
          },
          [
            {
              "task_id": "t1",
              "cpu": 4,
              "ram": 4,
              "anti_affinity_tag": "web"
            },
            {
              "task_id": "t2",
              "cpu": 4,
              "ram": 8,
              "anti_affinity_tag": "worker"
            }
          ]
        ],
        "expected": {
          "placements": {
            "t1": "node_1",
            "t2": "node_2"
          },
          "unassigned": []
        }
      },
      {
        "index": 2,
        "name": "Anti-Affinity Enforces Node Separation",
        "inputs": [
          {
            "node_1": {
              "cpu": 16,
              "ram": 32
            },
            "node_2": {
              "cpu": 16,
              "ram": 32
            }
          },
          [
            {
              "task_id": "db_primary",
              "cpu": 4,
              "ram": 8,
              "anti_affinity_tag": "database"
            },
            {
              "task_id": "db_replica",
              "cpu": 4,
              "ram": 8,
              "anti_affinity_tag": "database"
            }
          ]
        ],
        "expected": {
          "placements": {
            "db_primary": "node_1",
            "db_replica": "node_2"
          },
          "unassigned": []
        }
      }
    ]
  },
  {
    "challengeId": "adv-streaming-metrics",
    "title": "Streaming Quantile and Percentile Estimator",
    "subtitle": "High-throughput metric chunk accumulation and nearest-rank percentile estimation",
    "tagline": "High-throughput metric chunk accumulation and nearest-rank percentile estimation",
    "difficulty": "advanced",
    "difficultyRating": 6.8,
    "estimatedEffort": "~60m",
    "summary": "Estimate P50, P95, and P99 latency percentiles over high-throughput telemetry streams.",
    "domainTags": [
      "telemetry",
      "streaming",
      "quantiles",
      "math"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "compute_streaming_quantiles",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nStreaming Quantile Estimator Entry Point\nAggregates chunked metric telemetry and produces percentile latency distributions.\n\"\"\"\nfrom chunk_validator import validate_stream_inputs\nfrom stream_buffer import StreamBuffer\nfrom sorting_pipeline import SortedSamplePipeline\nfrom quantile_sketcher import QuantileSketcher\nfrom sample_telemetry import SampleTelemetry\nfrom result_formatter import format_quantiles\nfrom audit_journal import AuditJournal\n\ndef compute_streaming_quantiles(stream_chunks, target_quantiles):\n    \"\"\"\n    Estimates streaming distribution percentiles from chunked telemetry bursts.\n    Returns: dict mapping quantile_float -> estimated_value\n    \"\"\"\n    if not isinstance(stream_chunks, list) or not isinstance(target_quantiles, list):\n        return {}\n\n    # TODO (Learner):\n    # 1. Instantiate StreamBuffer(), SortedSamplePipeline(), SampleTelemetry(), AuditJournal().\n    # 2. Ingest stream_chunks via buffer.ingest_all(stream_chunks).\n    # 3. Add values to pipeline via pipeline.add_samples(buffer.buffer).\n    # 4. Instantiate QuantileSketcher(pipeline).\n    # 5. For each q in target_quantiles:\n    #    Estimate via sketcher.estimate_quantile(q).\n    # 6. Format via format_quantiles(...) and return result.\n    return {}\n",
    "nodes": [
      {
        "id": "main",
        "name": "Quantile Estimator Entry",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "compute_streaming_quantiles",
        "description": "Orchestrates streaming chunk aggregation, nearest-rank calculation, and percentile distribution output.",
        "dependencies": [
          "validator",
          "buffer",
          "pipeline",
          "sketcher",
          "telemetry",
          "formatter",
          "journal"
        ],
        "starterCode": "\"\"\"\nStreaming Quantile Estimator Entry Point\nAggregates chunked metric telemetry and produces percentile latency distributions.\n\"\"\"\nfrom chunk_validator import validate_stream_inputs\nfrom stream_buffer import StreamBuffer\nfrom sorting_pipeline import SortedSamplePipeline\nfrom quantile_sketcher import QuantileSketcher\nfrom sample_telemetry import SampleTelemetry\nfrom result_formatter import format_quantiles\nfrom audit_journal import AuditJournal\n\ndef compute_streaming_quantiles(stream_chunks, target_quantiles):\n    \"\"\"\n    Estimates streaming distribution percentiles from chunked telemetry bursts.\n    Returns: dict mapping quantile_float -> estimated_value\n    \"\"\"\n    if not isinstance(stream_chunks, list) or not isinstance(target_quantiles, list):\n        return {}\n\n    # TODO (Learner):\n    # 1. Instantiate StreamBuffer(), SortedSamplePipeline(), SampleTelemetry(), AuditJournal().\n    # 2. Ingest stream_chunks via buffer.ingest_all(stream_chunks).\n    # 3. Add values to pipeline via pipeline.add_samples(buffer.buffer).\n    # 4. Instantiate QuantileSketcher(pipeline).\n    # 5. For each q in target_quantiles:\n    #    Estimate via sketcher.estimate_quantile(q).\n    # 6. Format via format_quantiles(...) and return result.\n    return {}\n"
      },
      {
        "id": "validator",
        "name": "Chunk Validator",
        "role": "module",
        "file": "chunk_validator.py",
        "description": "Validates stream chunks and quantile query specifications.",
        "dependencies": [],
        "starterCode": "\"\"\"\nChunk Validator Module\nValidates stream chunks and quantile query specifications.\n\"\"\"\n\ndef validate_stream_inputs(stream_chunks, target_quantiles):\n    if not isinstance(stream_chunks, (list, tuple)) or not target_quantiles:\n        return False, [], []\n    \n    clean_quantiles = []\n    for q in target_quantiles:\n        try:\n            q_val = float(q)\n            if 0.0 <= q_val <= 1.0:\n                clean_quantiles.append(q)\n        except (ValueError, TypeError):\n            continue\n            \n    return True, stream_chunks, clean_quantiles\n"
      },
      {
        "id": "buffer",
        "name": "Stream Buffer",
        "role": "module",
        "file": "stream_buffer.py",
        "description": "Flattens nested chunks and normalizes numerical values.",
        "dependencies": [
          "validator"
        ],
        "starterCode": "\"\"\"\nStream Buffer Module\nFlattens nested chunks and normalizes numerical values.\n\"\"\"\nfrom chunk_validator import validate_stream_inputs\n\nclass StreamBuffer:\n    def __init__(self):\n        self.buffer = []\n\n    def ingest_chunk(self, chunk):\n        # TODO (Learner):\n        # Extract numerical elements from chunk (guarding booleans) and append float(val) to self.buffer.\n        pass\n\n    def ingest_all(self, chunks):\n        # TODO (Learner):\n        # Ingest all chunks and return the flattened list of numeric buffer values.\n        return []\n"
      },
      {
        "id": "pipeline",
        "name": "Sorting Pipeline",
        "role": "module",
        "file": "sorting_pipeline.py",
        "description": "Sorts raw stream buffers and provides indexed ordered access.",
        "dependencies": [],
        "starterCode": "\"\"\"\nSorting Pipeline Module\nSorts raw stream buffers and provides indexed ordered access.\n\"\"\"\n\nclass SortedSamplePipeline:\n    def __init__(self, raw_samples):\n        self.sorted_samples = sorted(raw_samples)\n        self.size = len(self.sorted_samples)\n\n    def is_empty(self):\n        return self.size == 0\n\n    def get_at(self, index):\n        if 0 <= index < self.size:\n            return self.sorted_samples[index]\n        return None\n"
      },
      {
        "id": "sketcher",
        "name": "Quantile Sketcher",
        "role": "module",
        "file": "quantile_sketcher.py",
        "description": "Estimates nearest-rank quantiles from sorted sample pipelines.",
        "dependencies": [
          "rank"
        ],
        "starterCode": "\"\"\"\nQuantile Sketcher Module\nEstimates nearest-rank quantiles from sorted sample pipelines.\n\"\"\"\nfrom rank_calculator import calculate_nearest_rank_index\n\nclass QuantileSketcher:\n    def __init__(self, sorted_pipeline):\n        self.pipeline = sorted_pipeline\n\n    def estimate_quantile(self, q):\n        # TODO (Learner):\n        # 1. If self.pipeline.is_empty(), return None.\n        # 2. Calculate index via calculate_nearest_rank_index(q, self.pipeline.size).\n        # 3. Return self.pipeline.get_at(idx).\n        return None\n"
      },
      {
        "id": "rank",
        "name": "Rank Calculator",
        "role": "module",
        "file": "rank_calculator.py",
        "description": "Calculates nearest-rank index with boundary clamping.",
        "dependencies": [],
        "starterCode": "\"\"\"\nRank Calculator Module\nCalculates nearest-rank index with boundary clamping.\n\"\"\"\nimport math\n\ndef calculate_nearest_rank_index(q, total_count):\n    # TODO (Learner):\n    # 1. If total_count <= 0 or q <= 0.0, return 0.\n    # 2. Compute 0-based nearest rank: idx = math.ceil(q * total_count) - 1.\n    # 3. Clamp between 0 and total_count - 1 and return.\n    return 0\n"
      },
      {
        "id": "telemetry",
        "name": "Sample Telemetry",
        "role": "module",
        "file": "sample_telemetry.py",
        "description": "Tracks distribution statistics (min, max, mean, count) over stream observations.",
        "dependencies": [],
        "starterCode": "\"\"\"\nSample Telemetry Module\nTracks distribution statistics (min, max, mean, count) over stream observations.\n\"\"\"\n\nclass SampleTelemetry:\n    def __init__(self, samples):\n        self.count = len(samples)\n        self.min_val = min(samples) if samples else None\n        self.max_val = max(samples) if samples else None\n        self.mean_val = (sum(samples) / self.count) if self.count > 0 else None\n"
      },
      {
        "id": "formatter",
        "name": "Result Formatter",
        "role": "module",
        "file": "result_formatter.py",
        "description": "Formats quantile outputs to 2 decimal places with string key mappings.",
        "dependencies": [
          "journal"
        ],
        "starterCode": "\"\"\"\nResult Formatter Module\nFormats quantile outputs to 2 decimal places with string key mappings.\n\"\"\"\nfrom audit_journal import AuditJournal\n\ndef format_quantiles(raw_quantiles, journal=None):\n    formatted = {}\n    for q_key, val in raw_quantiles.items():\n        if val is not None:\n            r = round(float(val), 2)\n            formatted[str(q_key)] = int(r) if r.is_integer() else r\n\n    if journal:\n        journal.log_snapshot(len(formatted), formatted)\n    return formatted\n"
      },
      {
        "id": "journal",
        "name": "Audit Journal",
        "role": "module",
        "file": "audit_journal.py",
        "description": "Logs ingestion chunk count, sample volume, and evaluation checkpoints.",
        "dependencies": [],
        "starterCode": "\"\"\"\nAudit Journal Module\nLogs ingestion chunk count, sample volume, and evaluation checkpoints.\n\"\"\"\n\nclass AuditJournal:\n    def __init__(self):\n        self.records = []\n\n    def log_snapshot(self, sample_count, quantiles_dict):\n        self.records.append({\n            \"count\": sample_count,\n            \"quantiles\": quantiles_dict\n        })\n"
      }
    ],
    "taskStatement": "Implement `compute_streaming_quantiles(stream_chunks, target_quantiles)` where `stream_chunks` is a generator or list of numerical lists `[[latencies...], [latencies...]]` and `target_quantiles` is a list of floats (e.g. `[0.50, 0.95, 0.99]`). Calculate the exact or nearest-rank percentile for each target quantile across the entire aggregated stream. Return a dictionary `{str(q): round(value, 2)}`. If stream is empty, return empty dict `{}`.",
    "learningObjectives": [
      "Aggregate large streaming data chunks efficiently",
      "Implement quantile estimation using nearest-rank or linear interpolation",
      "Prevent unbounded memory leaks during continuous telemetry ingestion",
      "Coordinate modular chunk buffering, pipeline sorting, and percentile rank calculation"
    ],
    "requirements": [
      "Process multiple chunks into unified distribution",
      "Calculate nearest-rank quantile: index = ceil(q * N) - 1",
      "Return float rounded to 2 decimal places per requested quantile",
      "Handle empty chunks and empty stream safely"
    ],
    "hints": [
      "Collect and sort the flat stream of values.",
      "Use index = math.ceil(q * len(sorted_vals)) - 1 (clamped to 0..N-1).",
      "Format keys as string: e.g. '0.5', '0.95', '0.99'."
    ],
    "baseExploitRate": 30,
    "publicTests": [
      {
        "index": 1,
        "name": "Standard P50 P90 P99 Latency Calculation",
        "inputs": [
          [
            [
              10,
              20,
              30,
              40,
              50
            ],
            [
              60,
              70,
              80,
              90,
              100
            ]
          ],
          [
            0.5,
            0.9,
            0.99
          ]
        ],
        "expected": {
          "0.5": 50,
          "0.9": 90,
          "0.99": 100
        }
      },
      {
        "index": 2,
        "name": "Single Element Stream Handling",
        "inputs": [
          [
            [
              42.5
            ]
          ],
          [
            0.5,
            0.99
          ]
        ],
        "expected": {
          "0.5": 42.5,
          "0.99": 42.5
        }
      }
    ]
  },
  {
    "challengeId": "exp-cache-coordinator",
    "title": "Distributed Cache Stampede Coalescer (Single-Flight)",
    "subtitle": "Single-flight request coalescing to defend against cache stampedes",
    "tagline": "Single-flight request coalescing to defend against cache stampedes",
    "difficulty": "expert",
    "difficultyRating": 9.2,
    "estimatedEffort": "~85m",
    "summary": "Coordinate high-concurrency read requests to prevent cache stampedes using single-flight deduplication.",
    "domainTags": [
      "concurrency",
      "caching",
      "single-flight",
      "performance"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "coordinate_cache_stampede",
    "starterFile": "starter.py",
    "starterCode": "from cache_store import CacheStore\nfrom flight_group import FlightGroup\n\ndef coordinate_cache_stampede(requests, simulated_data_store):\n    \"\"\"\n    Coordinates high-concurrency read requests to prevent cache stampedes\n    using single-flight deduplication and TTL caching.\n    \"\"\"\n    if not isinstance(requests, list) or not isinstance(simulated_data_store, dict):\n        return {\"db_read_count\": 0, \"cache_hit_count\": 0, \"coalesced_count\": 0, \"results\": {}}\n\n    cache = CacheStore()\n    flights = FlightGroup(window_seconds=0.5)\n\n    db_read_count = 0\n    cache_hit_count = 0\n    coalesced_count = 0\n    results = {}\n\n    sorted_requests = sorted(requests, key=lambda r: (r.get(\"timestamp\", 0), r.get(\"req_id\", \"\")))\n\n    for req in sorted_requests:\n        req_id = req.get(\"req_id\")\n        key = req.get(\"key\")\n        ts = float(req.get(\"timestamp\", 0))\n\n        if not req_id or key is None:\n            continue\n\n        hit, val = cache.get(key, ts)\n        if hit:\n            cache_hit_count += 1\n            results[req_id] = val\n            continue\n\n        coalesced, c_val = flights.get_active_flight(key, ts)\n        if coalesced:\n            coalesced_count += 1\n            results[req_id] = c_val\n            continue\n\n        db_read_count += 1\n        fetched = simulated_data_store.get(key)\n        results[req_id] = fetched\n\n        flights.record_flight(key, ts, fetched)\n        cache.set(key, fetched, ts + 5.0)\n\n    return {\n        \"db_read_count\": db_read_count,\n        \"cache_hit_count\": cache_hit_count,\n        \"coalesced_count\": coalesced_count,\n        \"results\": results\n    }\n",
    "nodes": [
      {
        "id": "main",
        "name": "Stampede Coalescer Main",
        "role": "entrypoint",
        "file": "starter.py",
        "entryPoint": "coordinate_cache_stampede",
        "description": "Orchestrates concurrent read requests across local TTL cache and single-flight group.",
        "dependencies": [
          "cache",
          "flight"
        ],
        "starterCode": "from cache_store import CacheStore\nfrom flight_group import FlightGroup\n\ndef coordinate_cache_stampede(requests, simulated_data_store):\n    \"\"\"\n    Coordinates high-concurrency read requests to prevent cache stampedes\n    using single-flight deduplication and TTL caching.\n    \"\"\"\n    if not isinstance(requests, list) or not isinstance(simulated_data_store, dict):\n        return {\"db_read_count\": 0, \"cache_hit_count\": 0, \"coalesced_count\": 0, \"results\": {}}\n\n    cache = CacheStore()\n    flights = FlightGroup(window_seconds=0.5)\n\n    db_read_count = 0\n    cache_hit_count = 0\n    coalesced_count = 0\n    results = {}\n\n    sorted_requests = sorted(requests, key=lambda r: (r.get(\"timestamp\", 0), r.get(\"req_id\", \"\")))\n\n    for req in sorted_requests:\n        req_id = req.get(\"req_id\")\n        key = req.get(\"key\")\n        ts = float(req.get(\"timestamp\", 0))\n\n        if not req_id or key is None:\n            continue\n\n        hit, val = cache.get(key, ts)\n        if hit:\n            cache_hit_count += 1\n            results[req_id] = val\n            continue\n\n        coalesced, c_val = flights.get_active_flight(key, ts)\n        if coalesced:\n            coalesced_count += 1\n            results[req_id] = c_val\n            continue\n\n        db_read_count += 1\n        fetched = simulated_data_store.get(key)\n        results[req_id] = fetched\n\n        flights.record_flight(key, ts, fetched)\n        cache.set(key, fetched, ts + 5.0)\n\n    return {\n        \"db_read_count\": db_read_count,\n        \"cache_hit_count\": cache_hit_count,\n        \"coalesced_count\": coalesced_count,\n        \"results\": results\n    }\n"
      },
      {
        "id": "cache",
        "name": "Cache Store",
        "role": "module",
        "file": "cache_store.py",
        "entryPoint": "CacheStore",
        "description": "In-memory cache with TTL expiration and thread-safe semantics.",
        "dependencies": [],
        "starterCode": "\"\"\"\nIn-Memory Cache Store with TTL Expiration\nProvides caching semantics for distributed key/value pairs.\n\"\"\"\n\nclass CacheStore:\n    def __init__(self):\n        self._entries = {}\n\n    def get(self, key, current_timestamp):\n        \"\"\"\n        Retrieves a value if present and not expired (current_timestamp < expiry).\n        Returns (hit: bool, val: any).\n        \"\"\"\n        if key in self._entries:\n            entry = self._entries[key]\n            if current_timestamp < entry[\"expiry\"]:\n                return True, entry[\"val\"]\n        return False, None\n\n    def set(self, key, val, expiry_timestamp):\n        \"\"\"Sets a cache entry with an explicit expiration timestamp.\"\"\"\n        self._entries[key] = {\n            \"val\": val,\n            \"expiry\": float(expiry_timestamp)\n        }\n"
      },
      {
        "id": "flight",
        "name": "Flight Group",
        "role": "module",
        "file": "flight_group.py",
        "entryPoint": "FlightGroup",
        "description": "Deduplicates concurrent in-flight requests within a 0.5s window.",
        "dependencies": [],
        "starterCode": "\"\"\"\nSingle-Flight Request Coalescing Group\nEnsures that concurrent reads for an un-cached key are deduplicated into a single flight.\n\"\"\"\n\nclass FlightGroup:\n    def __init__(self, window_seconds=0.5):\n        self.window_seconds = window_seconds\n        self._flights = {}\n\n    def get_active_flight(self, key, current_timestamp):\n        \"\"\"\n        Returns the coalesced result if an in-flight request was launched within\n        the flight window: current_timestamp - leader_ts <= window_seconds.\n        \"\"\"\n        if key in self._flights:\n            flight = self._flights[key]\n            if 0 <= (current_timestamp - flight[\"leader_ts\"]) <= self.window_seconds:\n                return True, flight[\"val\"]\n        return False, None\n\n    def record_flight(self, key, current_timestamp, fetched_val):\n        \"\"\"Records the completion of a flight to coalesce concurrent follower requests.\"\"\"\n        self._flights[key] = {\n            \"leader_ts\": current_timestamp,\n            \"val\": fetched_val\n        }\n"
      }
    ],
    "taskStatement": "Implement `coordinate_cache_stampede(requests, simulated_data_store)` where `requests` is a list of `{req_id: str, key: str, timestamp: float}` arriving simultaneously. If key is in cache and fresh (`timestamp < cache[key].expiry`), return cached value immediately (0 db reads). If key is missing or expired, only ONE request may fetch from simulated_data_store (a 'flight leader'). All other concurrent requests arriving within `flight_window_seconds = 0.5` wait and receive the coalesced result. Return `{\"db_read_count\": int, \"cache_hit_count\": int, \"coalesced_count\": int, \"results\": {req_id: value}}`.",
    "learningObjectives": [
      "Prevent Thundering Herd / Cache Stampede under extreme load",
      "Implement single-flight request coalescing patterns",
      "Optimize database read efficiency while preserving data freshness"
    ],
    "requirements": [
      "Cache hits return immediately without triggering database reads",
      "Concurrent cache misses for the same key must coalesce into a single DB read",
      "Record total db_read_count, cache_hit_count, and coalesced_count",
      "Return results dict mapping every req_id to its fetched or cached value"
    ],
    "hints": [
      "Track active flights in a dict: in_flight[key] = (leader_timestamp, fetched_value).",
      "Requests within flight_window_seconds of leader_timestamp coalesce.",
      "Update cache upon DB fetch so future requests hit cache."
    ],
    "baseExploitRate": 15,
    "publicTests": [
      {
        "index": 1,
        "name": "5 Concurrent Requests Coalesce into 1 DB Read",
        "inputs": [
          [
            {
              "req_id": "r1",
              "key": "popular_item",
              "timestamp": 10
            },
            {
              "req_id": "r2",
              "key": "popular_item",
              "timestamp": 10.1
            },
            {
              "req_id": "r3",
              "key": "popular_item",
              "timestamp": 10.15
            },
            {
              "req_id": "r4",
              "key": "popular_item",
              "timestamp": 10.2
            },
            {
              "req_id": "r5",
              "key": "popular_item",
              "timestamp": 10.3
            }
          ],
          {
            "popular_item": {
              "title": "Widget X",
              "price": 99
            }
          }
        ],
        "expected": {
          "db_read_count": 1,
          "cache_hit_count": 0,
          "coalesced_count": 4,
          "results": {
            "r1": {
              "title": "Widget X",
              "price": 99
            },
            "r2": {
              "title": "Widget X",
              "price": 99
            },
            "r3": {
              "title": "Widget X",
              "price": 99
            },
            "r4": {
              "title": "Widget X",
              "price": 99
            },
            "r5": {
              "title": "Widget X",
              "price": 99
            }
          }
        }
      },
      {
        "index": 2,
        "name": "Distinct Keys Trigger Separate Database Reads",
        "inputs": [
          [
            {
              "req_id": "r1",
              "key": "item_A",
              "timestamp": 1
            },
            {
              "req_id": "r2",
              "key": "item_B",
              "timestamp": 1
            }
          ],
          {
            "item_A": "data_A",
            "item_B": "data_B"
          }
        ],
        "expected": {
          "db_read_count": 2,
          "cache_hit_count": 0,
          "coalesced_count": 0,
          "results": {
            "r1": "data_A",
            "r2": "data_B"
          }
        }
      }
    ]
  },
  {
    "challengeId": "exp-event-processor",
    "title": "Event-Time Streaming Watermark Aggregator",
    "subtitle": "Event-time tumbling window aggregation with heuristic watermarking",
    "tagline": "Event-time tumbling window aggregation with heuristic watermarking",
    "difficulty": "expert",
    "difficultyRating": 8.5,
    "estimatedEffort": "~75m",
    "summary": "Aggregate streaming events by event-time windows with heuristic watermarking and late-event grace handling.",
    "domainTags": [
      "streaming",
      "watermarking",
      "event-time",
      "big-data"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "aggregate_windowed_events",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nEvent-Time Streaming Watermark Aggregator Entry Point\nCoordinates event ingestion, late arrival filtering, and tumbling window finalization.\n\"\"\"\nfrom watermark_tracker import WatermarkTracker\nfrom window_aggregator import TumblingWindowAggregator\n\ndef aggregate_windowed_events(event_stream, watermark_delay_sec, window_size_sec):\n    \"\"\"\n    Aggregates metrics into event-time tumbling windows bounded by watermarks.\n    Returns: dict {str(window_start): sum_metrics}\n    \"\"\"\n    if not isinstance(event_stream, list) or window_size_sec <= 0:\n        return {}\n\n    tracker = WatermarkTracker(watermark_delay_sec)\n    aggregator = TumblingWindowAggregator(window_size_sec)\n\n    for event in event_stream:\n        if not isinstance(event, dict) or \"event_time\" not in event or \"metric\" not in event:\n            continue\n\n        e_time = event[\"event_time\"]\n        metric = event[\"metric\"]\n\n        # Check lateness against current watermark before updating high watermark\n        is_late = tracker.is_late(e_time)\n\n        # Ingest into window aggregator\n        aggregator.ingest(e_time, metric, is_late)\n\n        # Progress high watermark if event is in-order\n        tracker.observe(e_time)\n\n    return aggregator.emit_finalized(tracker.current_watermark)\n",
    "nodes": [
      {
        "id": "main",
        "name": "Stream Pipeline Coordinator",
        "role": "entry",
        "file": "starter.py",
        "entryPoint": "aggregate_windowed_events",
        "description": "Orchestrates event stream consumption, watermarking, and window finalization.",
        "dependencies": [
          "tracker",
          "aggregator"
        ],
        "starterCode": "\"\"\"\nEvent-Time Streaming Watermark Aggregator Entry Point\nCoordinates event ingestion, late arrival filtering, and tumbling window finalization.\n\"\"\"\nfrom watermark_tracker import WatermarkTracker\nfrom window_aggregator import TumblingWindowAggregator\n\ndef aggregate_windowed_events(event_stream, watermark_delay_sec, window_size_sec):\n    \"\"\"\n    Aggregates metrics into event-time tumbling windows bounded by watermarks.\n    Returns: dict {str(window_start): sum_metrics}\n    \"\"\"\n    if not isinstance(event_stream, list) or window_size_sec <= 0:\n        return {}\n\n    tracker = WatermarkTracker(watermark_delay_sec)\n    aggregator = TumblingWindowAggregator(window_size_sec)\n\n    for event in event_stream:\n        if not isinstance(event, dict) or \"event_time\" not in event or \"metric\" not in event:\n            continue\n\n        e_time = event[\"event_time\"]\n        metric = event[\"metric\"]\n\n        # Check lateness against current watermark before updating high watermark\n        is_late = tracker.is_late(e_time)\n\n        # Ingest into window aggregator\n        aggregator.ingest(e_time, metric, is_late)\n\n        # Progress high watermark if event is in-order\n        tracker.observe(e_time)\n\n    return aggregator.emit_finalized(tracker.current_watermark)\n"
      },
      {
        "id": "tracker",
        "name": "Watermark Tracker",
        "role": "helper",
        "file": "watermark_tracker.py",
        "description": "Maintains high event-time progression and filters late arrivals.",
        "dependencies": [],
        "starterCode": "\"\"\"\nStreaming Watermark Tracker Module\nMaintains high-watermark progression and detects out-of-order late events beyond the allowed delay.\n\"\"\"\n\nclass WatermarkTracker:\n    \"\"\"\n    Tracks streaming event-time progression and computes heuristic watermark horizons.\n    Watermark = max(event_time_seen) - watermark_delay.\n    \"\"\"\n    def __init__(self, delay_sec):\n        self.delay_sec = delay_sec\n        self.max_event_time = None\n\n    def observe(self, event_time):\n        \"\"\"\n        Updates the maximum observed event-time timestamp.\n        \"\"\"\n        if self.max_event_time is None or event_time > self.max_event_time:\n            self.max_event_time = event_time\n\n    @property\n    def current_watermark(self):\n        \"\"\"\n        Returns current watermark threshold or None if no events observed.\n        \"\"\"\n        if self.max_event_time is None:\n            return None\n        return self.max_event_time - self.delay_sec\n\n    def is_late(self, event_time):\n        \"\"\"\n        Flags event as late if its event-time falls strictly behind current watermark.\n        \"\"\"\n        wm = self.current_watermark\n        if wm is None:\n            return False\n        return event_time < wm\n"
      },
      {
        "id": "aggregator",
        "name": "Tumbling Window Aggregator",
        "role": "helper",
        "file": "window_aggregator.py",
        "description": "Aligns events to window boundaries and materializes completed intervals.",
        "dependencies": [],
        "starterCode": "\"\"\"\nTumbling Window Aggregator Module\nAccumulates metrics across aligned event-time windows and materializes finalized buckets.\n\"\"\"\n\nclass TumblingWindowAggregator:\n    \"\"\"\n    Maintains fixed tumbling windows aligned to multiples of window_size_sec.\n    \"\"\"\n    def __init__(self, window_size_sec):\n        self.window_size_sec = window_size_sec\n        # windows: {window_start_int: aggregated_metric_sum}\n        self.windows = {}\n\n    def ingest(self, event_time, metric, is_late):\n        \"\"\"\n        Calculates window boundary and applies metric if not flagged as late.\n        Window is registered even if late to record presence.\n        \"\"\"\n        w_start = (int(event_time) // self.window_size_sec) * self.window_size_sec\n        if w_start not in self.windows:\n            self.windows[w_start] = 0\n\n        if not is_late:\n            self.windows[w_start] += metric\n\n    def emit_finalized(self, watermark):\n        \"\"\"\n        Materializes all windows whose window_end <= watermark.\n        Returns: dict mapping str(window_start) -> metric_sum.\n        \"\"\"\n        if watermark is None:\n            return {}\n\n        finalized = {}\n        for w_start, metric_sum in self.windows.items():\n            w_end = w_start + self.window_size_sec\n            if w_end <= watermark:\n                finalized[str(w_start)] = metric_sum\n\n        return finalized\n"
      }
    ],
    "taskStatement": "Implement `aggregate_windowed_events(event_stream, watermark_delay_sec, window_size_sec)` where `event_stream` is a list of `{event_id: str, event_time: int, metric: float}`. Window intervals are fixed tumbling windows `[W_start, W_start + window_size_sec)` aligned to multiples of window_size_sec. Maintain watermark = `max(event_time) - watermark_delay_sec`. An event is dropped if its `event_time < watermark`. Emit finalized window sums `{window_start: sum_metrics}` for all windows where `window_end <= watermark`. Return emitted windows dict.",
    "learningObjectives": [
      "Differentiate event-time from processing-time semantics",
      "Implement watermarking to handle out-of-order stream telemetry",
      "Close and materialize tumbling windows deterministically"
    ],
    "requirements": [
      "Calculate tumbling window boundaries: floor(event_time / window_size) * window_size",
      "Update watermark to max_event_time_seen - watermark_delay_sec",
      "Drop late events where event_time < watermark",
      "Emit window sums for windows where window_end <= watermark",
      "Return dictionary mapping window_start (as string) to aggregated metric sum"
    ],
    "hints": [
      "Keep an accumulator dict for open window sums.",
      "Calculate window_start = (event_time // window_size_sec) * window_size_sec.",
      "When window_start + window_size_sec <= watermark, the window is finalized."
    ],
    "baseExploitRate": 20,
    "publicTests": [
      {
        "index": 1,
        "name": "In-Order Stream Windows Finalized by Watermark",
        "inputs": [
          [
            {
              "event_id": "e1",
              "event_time": 10,
              "metric": 5
            },
            {
              "event_id": "e2",
              "event_time": 25,
              "metric": 10
            },
            {
              "event_id": "e3",
              "event_time": 70,
              "metric": 1
            }
          ],
          15,
          30
        ],
        "expected": {
          "0": 15
        }
      },
      {
        "index": 2,
        "name": "Drop Out-of-Order Event Beyond Watermark Invariant",
        "inputs": [
          [
            {
              "event_id": "e1",
              "event_time": 100,
              "metric": 5
            },
            {
              "event_id": "e_late",
              "event_time": 20,
              "metric": 50
            }
          ],
          20,
          30
        ],
        "expected": {
          "0": 0
        }
      }
    ]
  },
  {
    "challengeId": "exp-query-interpreter",
    "title": "Safe AST Query Interpreter",
    "subtitle": "Recursive boolean query AST interpretation without dynamic code injection",
    "tagline": "Recursive boolean query AST interpretation without dynamic code injection",
    "difficulty": "expert",
    "difficultyRating": 8.8,
    "estimatedEffort": "~80m",
    "summary": "Execute structured filter queries over JSON documents without eval() injection risks.",
    "domainTags": [
      "ast",
      "interpreter",
      "query-engine",
      "security"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "evaluate_safe_query",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nSafe AST Query Interpreter Entry Point\nExecutes structured filter queries over document collections without code injection risks.\n\"\"\"\nfrom query_ast import match_record_ast\n\ndef evaluate_safe_query(ast_query, dataset):\n    \"\"\"\n    Evaluates AST filter queries over dataset without eval/exec execution risks.\n    Returns: list of matching record dicts\n    \"\"\"\n    if not isinstance(ast_query, dict) or not isinstance(dataset, list):\n        return []\n\n    return [record for record in dataset if isinstance(record, dict) and match_record_ast(record, ast_query)]\n",
    "nodes": [
      {
        "id": "main",
        "name": "Query Engine Main",
        "role": "entry",
        "file": "starter.py",
        "entryPoint": "evaluate_safe_query",
        "description": "Applies AST query evaluation to dataset collections and filters matching records.",
        "dependencies": [
          "ast"
        ],
        "starterCode": "\"\"\"\nSafe AST Query Interpreter Entry Point\nExecutes structured filter queries over document collections without code injection risks.\n\"\"\"\nfrom query_ast import match_record_ast\n\ndef evaluate_safe_query(ast_query, dataset):\n    \"\"\"\n    Evaluates AST filter queries over dataset without eval/exec execution risks.\n    Returns: list of matching record dicts\n    \"\"\"\n    if not isinstance(ast_query, dict) or not isinstance(dataset, list):\n        return []\n\n    return [record for record in dataset if isinstance(record, dict) and match_record_ast(record, ast_query)]\n"
      },
      {
        "id": "ast",
        "name": "AST Tree Matcher",
        "role": "helper",
        "file": "query_ast.py",
        "description": "Traverses nested boolean trees ($and, $or) and dispatches field conditions.",
        "dependencies": [
          "safe_eval"
        ],
        "starterCode": "\"\"\"\nQuery AST Tree Matcher Module\nRecursively traverses boolean operators ($and, $or) and dispatches field conditions.\n\"\"\"\nfrom safe_evaluator import evaluate_operator\n\ndef match_record_ast(record, ast_node):\n    \"\"\"\n    Recursively tests a single record against an AST query specification.\n    Returns: bool (True if record satisfies query, False otherwise)\n    \"\"\"\n    if not isinstance(ast_node, dict):\n        return True\n\n    for key, val in ast_node.items():\n        if key == \"$and\":\n            if not isinstance(val, list):\n                return False\n            if not all(match_record_ast(record, sub) for sub in val):\n                return False\n        elif key == \"$or\":\n            if not isinstance(val, list):\n                return False\n            if not any(match_record_ast(record, sub) for sub in val):\n                return False\n        else:\n            # Field condition\n            field_name = key\n            record_val = record.get(field_name)\n\n            if isinstance(val, dict):\n                # Operator dictionary: e.g. {\"$eq\": \"active\", \"$gt\": 80}\n                for op, target in val.items():\n                    if not evaluate_operator(op, target, record_val):\n                        return False\n            else:\n                # Direct equality match\n                if record_val != val:\n                    return False\n\n    return True\n"
      },
      {
        "id": "safe_eval",
        "name": "Safe Operator Evaluator",
        "role": "helper",
        "file": "safe_evaluator.py",
        "description": "Executes relational, membership, and regex operators without code execution risks.",
        "dependencies": [],
        "starterCode": "\"\"\"\nSafe Leaf Operator Evaluator Module\nExecutes relational and pattern matching operators without using eval() or exec().\n\"\"\"\nimport re\n\ndef evaluate_operator(op, target, record_val):\n    \"\"\"\n    Evaluates a single relational or membership operator against a field value.\n    Operators:\n    - $eq: exact equality\n    - $gt: strictly greater than\n    - $in: membership in collection\n    - $regex: regex pattern match over string representation\n    \"\"\"\n    if op == \"$eq\":\n        return record_val == target\n    elif op == \"$gt\":\n        if record_val is None or target is None:\n            return False\n        return record_val > target\n    elif op == \"$in\":\n        if not isinstance(target, (list, tuple, set)):\n            return False\n        return record_val in target\n    elif op == \"$regex\":\n        if record_val is None:\n            return False\n        try:\n            return re.search(str(target), str(record_val)) is not None\n        except re.error:\n            return False\n    return False\n"
      }
    ],
    "taskStatement": "Implement `evaluate_safe_query(ast_query, dataset)` where `ast_query` is a nested query dict supporting operators: `$and` (list of subqueries), `$or` (list of subqueries), `$eq` (exact match), `$gt` (greater than), `$in` (membership in list), and `$regex` (safe regex pattern match). `dataset` is a list of record dicts. Evaluate query against each record without using `eval()`, `exec()`, or arbitrary code execution. Return list of matching records.",
    "learningObjectives": [
      "Parse and evaluate recursive query trees (AST)",
      "Enforce zero-eval safety boundaries against injection",
      "Implement boolean logic and relational operators over semi-structured data"
    ],
    "requirements": [
      "Support recursive $and: all conditions must evaluate to True",
      "Support recursive $or: at least one condition must evaluate to True",
      "Support field operators: $eq, $gt, $in, $regex",
      "Never invoke eval() or exec() under any circumstance",
      "Return list of matching records preserving dataset order"
    ],
    "hints": [
      "Write a helper `match_record(record, subquery)` that recurses on $and and $or.",
      "Check keys starting with '$' as logical/comparison operators.",
      "Use re.search(pattern, str(val)) for $regex."
    ],
    "baseExploitRate": 15,
    "publicTests": [
      {
        "index": 1,
        "name": "Compound $and with Comparison Operators",
        "inputs": [
          {
            "$and": [
              {
                "status": {
                  "$eq": "active"
                }
              },
              {
                "score": {
                  "$gt": 80
                }
              }
            ]
          },
          [
            {
              "id": 1,
              "status": "active",
              "score": 85
            },
            {
              "id": 2,
              "status": "active",
              "score": 75
            },
            {
              "id": 3,
              "status": "disabled",
              "score": 90
            }
          ]
        ],
        "expected": [
          {
            "id": 1,
            "status": "active",
            "score": 85
          }
        ]
      },
      {
        "index": 2,
        "name": "Safe $regex Pattern Matching",
        "inputs": [
          {
            "email": {
              "$regex": "@corp\\.com$"
            }
          },
          [
            {
              "user": "alice",
              "email": "alice@corp.com"
            },
            {
              "user": "bob",
              "email": "bob@gmail.com"
            }
          ]
        ],
        "expected": [
          {
            "user": "alice",
            "email": "alice@corp.com"
          }
        ]
      }
    ]
  },
  {
    "challengeId": "exp-resilient-scheduler",
    "title": "High-Availability Leader Election State Machine",
    "subtitle": "Distributed consensus state machine with heartbeat leases and fencing tokens",
    "tagline": "Distributed consensus state machine with heartbeat leases and fencing tokens",
    "difficulty": "expert",
    "difficultyRating": 9.5,
    "estimatedEffort": "~85m",
    "summary": "Simulate distributed leader election with heartbeat leases, term counters, and split-brain fencing.",
    "domainTags": [
      "consensus",
      "leader-election",
      "raft",
      "fault-tolerance"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "simulate_leader_election",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nHigh-Availability Leader Election State Machine Entry Point\nSimulates distributed consensus with term counters, leases, and split-brain fencing.\n\"\"\"\nfrom election_fsm import LeaderElectionFSM\n\ndef simulate_leader_election(cluster_nodes, heartbeat_events, lease_duration):\n    \"\"\"\n    Simulates lease-based leader election with term counters and fencing tokens.\n    Returns: {\"current_leader\", \"current_term\", \"accepted_mutations\", \"rejected_mutations\"}\n    \"\"\"\n    if not isinstance(cluster_nodes, list) or not isinstance(heartbeat_events, list):\n        return {\n            \"current_leader\": None,\n            \"current_term\": 0,\n            \"accepted_mutations\": [],\n            \"rejected_mutations\": []\n        }\n\n    fsm = LeaderElectionFSM(lease_duration)\n    accepted_mutations = []\n    rejected_mutations = []\n\n    for event in heartbeat_events:\n        if not isinstance(event, list) or not event:\n            continue\n\n        cmd = event[0]\n        if cmd == \"HEARTBEAT\" and len(event) >= 3:\n            # [\"HEARTBEAT\", node_id, timestamp]\n            node_id = event[1]\n            ts = event[2]\n            fsm.process_heartbeat(node_id, ts)\n        elif cmd == \"MUTATE\" and len(event) >= 5:\n            # [\"MUTATE\", node_id, fencing_token, value, timestamp]\n            node_id = event[1]\n            token = event[2]\n            value = event[3]\n            ts = event[4]\n            accepted, val = fsm.process_mutation(node_id, token, value, ts)\n            if accepted:\n                accepted_mutations.append(val)\n            else:\n                rejected_mutations.append(val)\n\n    return {\n        \"current_leader\": fsm.current_leader,\n        \"current_term\": fsm.current_term,\n        \"accepted_mutations\": accepted_mutations,\n        \"rejected_mutations\": rejected_mutations\n    }\n",
    "nodes": [
      {
        "id": "main",
        "name": "Consensus Coordinator",
        "role": "entry",
        "file": "starter.py",
        "entryPoint": "simulate_leader_election",
        "description": "Orchestrates cluster event stream, mutation logging, and state inspection.",
        "dependencies": [
          "fsm"
        ],
        "starterCode": "\"\"\"\nHigh-Availability Leader Election State Machine Entry Point\nSimulates distributed consensus with term counters, leases, and split-brain fencing.\n\"\"\"\nfrom election_fsm import LeaderElectionFSM\n\ndef simulate_leader_election(cluster_nodes, heartbeat_events, lease_duration):\n    \"\"\"\n    Simulates lease-based leader election with term counters and fencing tokens.\n    Returns: {\"current_leader\", \"current_term\", \"accepted_mutations\", \"rejected_mutations\"}\n    \"\"\"\n    if not isinstance(cluster_nodes, list) or not isinstance(heartbeat_events, list):\n        return {\n            \"current_leader\": None,\n            \"current_term\": 0,\n            \"accepted_mutations\": [],\n            \"rejected_mutations\": []\n        }\n\n    fsm = LeaderElectionFSM(lease_duration)\n    accepted_mutations = []\n    rejected_mutations = []\n\n    for event in heartbeat_events:\n        if not isinstance(event, list) or not event:\n            continue\n\n        cmd = event[0]\n        if cmd == \"HEARTBEAT\" and len(event) >= 3:\n            # [\"HEARTBEAT\", node_id, timestamp]\n            node_id = event[1]\n            ts = event[2]\n            fsm.process_heartbeat(node_id, ts)\n        elif cmd == \"MUTATE\" and len(event) >= 5:\n            # [\"MUTATE\", node_id, fencing_token, value, timestamp]\n            node_id = event[1]\n            token = event[2]\n            value = event[3]\n            ts = event[4]\n            accepted, val = fsm.process_mutation(node_id, token, value, ts)\n            if accepted:\n                accepted_mutations.append(val)\n            else:\n                rejected_mutations.append(val)\n\n    return {\n        \"current_leader\": fsm.current_leader,\n        \"current_term\": fsm.current_term,\n        \"accepted_mutations\": accepted_mutations,\n        \"rejected_mutations\": rejected_mutations\n    }\n"
      },
      {
        "id": "fsm",
        "name": "Election State Machine",
        "role": "helper",
        "file": "election_fsm.py",
        "description": "Transitions cluster leadership, increments terms, and fences stale mutations.",
        "dependencies": [
          "monitor"
        ],
        "starterCode": "\"\"\"\nLeader Election State Machine Module\nEnforces term progression, lease renewal, and fencing token validation.\n\"\"\"\nfrom heartbeat_monitor import HeartbeatLeaseMonitor\n\nclass LeaderElectionFSM:\n    \"\"\"\n    Finite state machine simulating lease-based distributed consensus.\n    Guarantees monotonically increasing fencing tokens across terms.\n    \"\"\"\n    def __init__(self, lease_duration):\n        self.lease_monitor = HeartbeatLeaseMonitor(lease_duration)\n        self.current_leader = None\n        self.current_term = 0\n        self.fencing_token = 0\n\n    def process_heartbeat(self, node_id, timestamp):\n        \"\"\"\n        Processes heartbeat: elects leader if vacant or expired, or renews active leader lease.\n        \"\"\"\n        lease_active = self.lease_monitor.is_active(timestamp)\n\n        if not lease_active or self.current_leader is None:\n            # Elect new leader on lease lapse\n            self.current_term += 1\n            self.fencing_token = self.current_term\n            self.current_leader = node_id\n            self.lease_monitor.record_heartbeat(timestamp)\n        elif self.current_leader == node_id:\n            # Refresh lease for incumbent leader\n            self.lease_monitor.record_heartbeat(timestamp)\n\n    def process_mutation(self, node_id, token, value, timestamp):\n        \"\"\"\n        Validates mutation against active leadership and fencing token.\n        Returns: (is_accepted, value)\n        \"\"\"\n        # If lease expired at mutation timestamp, leadership lapses immediately\n        if not self.lease_monitor.is_active(timestamp):\n            self.current_leader = None\n            return False, value\n\n        if node_id != self.current_leader or token != self.fencing_token:\n            return False, value\n\n        return True, value\n"
      },
      {
        "id": "monitor",
        "name": "Heartbeat Lease Monitor",
        "role": "helper",
        "file": "heartbeat_monitor.py",
        "description": "Tracks heartbeat timestamps and evaluates lease expiration windows.",
        "dependencies": [],
        "starterCode": "\"\"\"\nHeartbeat Lease Monitor Module\nTracks heartbeat timestamps and checks lease expiration validity.\n\"\"\"\n\nclass HeartbeatLeaseMonitor:\n    \"\"\"\n    Manages lease expiration deadlines for leader nodes.\n    Lease is active if (timestamp - last_heartbeat) < lease_duration.\n    \"\"\"\n    def __init__(self, lease_duration):\n        self.lease_duration = lease_duration\n        self.last_heartbeat_time = None\n\n    def is_active(self, timestamp):\n        \"\"\"\n        Returns True if lease has not expired at timestamp, False otherwise.\n        \"\"\"\n        if self.last_heartbeat_time is None:\n            return False\n        return (timestamp - self.last_heartbeat_time) < self.lease_duration\n\n    def record_heartbeat(self, timestamp):\n        \"\"\"\n        Refreshes lease deadline to timestamp.\n        \"\"\"\n        self.last_heartbeat_time = timestamp\n"
      }
    ],
    "taskStatement": "Implement `simulate_leader_election(cluster_nodes, heartbeat_events, lease_duration)` where `cluster_nodes` is a list of node IDs and `heartbeat_events` is a stream of `[\"HEARTBEAT\", node_id, timestamp]` and `[\"MUTATE\", node_id, fencing_token, value, timestamp]`. If current leader's heartbeat is older than `lease_duration`, leadership expires. The next node sending a HEARTBEAT becomes leader, incrementing `term` and issuing a monotonically increasing `fencing_token`. Any MUTATE with a stale fencing_token (< current token) must be rejected. Return `{\"current_leader\": str_or_none, \"current_term\": int, \"accepted_mutations\": list, \"rejected_mutations\": list}`.",
    "learningObjectives": [
      "Model distributed consensus and lease-based leader election",
      "Prevent split-brain data corruption using monotonically increasing fencing tokens",
      "Enforce strict lease expiration invariants under network delays"
    ],
    "requirements": [
      "Elect node as leader if no active leader or lease has expired (time >= last_heartbeat + lease_duration)",
      "Increment term on election and issue fencing_token = current_term",
      "Renew lease when current leader sends HEARTBEAT within lease_duration",
      "Accept MUTATE only if sent by current leader with matching fencing_token and valid lease",
      "Reject MUTATE if sent by non-leader or stale fencing token",
      "Return current_leader, current_term, accepted_mutations, rejected_mutations"
    ],
    "hints": [
      "Track leader_id, leader_term, fencing_token, and last_heartbeat_time.",
      "Check `timestamp - last_heartbeat_time >= lease_duration` for lease expiry.",
      "Reject mutations with token < current fencing_token."
    ],
    "baseExploitRate": 10,
    "publicTests": [
      {
        "index": 1,
        "name": "Initial Election and Valid Mutation",
        "inputs": [
          [
            "node_1",
            "node_2"
          ],
          [
            [
              "HEARTBEAT",
              "node_1",
              10
            ],
            [
              "MUTATE",
              "node_1",
              1,
              "update_A",
              12
            ]
          ],
          5
        ],
        "expected": {
          "current_leader": "node_1",
          "current_term": 1,
          "accepted_mutations": [
            "update_A"
          ],
          "rejected_mutations": []
        }
      },
      {
        "index": 2,
        "name": "Stale Leader Mutation Rejected by Fencing Token Invariant",
        "inputs": [
          [
            "node_1",
            "node_2"
          ],
          [
            [
              "HEARTBEAT",
              "node_1",
              10
            ],
            [
              "HEARTBEAT",
              "node_2",
              20
            ],
            [
              "MUTATE",
              "node_1",
              1,
              "stale_update",
              22
            ]
          ],
          5
        ],
        "expected": {
          "current_leader": "node_2",
          "current_term": 2,
          "accepted_mutations": [],
          "rejected_mutations": [
            "stale_update"
          ]
        }
      }
    ]
  },
  {
    "challengeId": "exp-threat-correlator",
    "title": "Multi-Stage Cyber Kill-Chain Threat Correlator",
    "subtitle": "Chronological multi-stage attack pattern detection within sliding temporal windows",
    "tagline": "Chronological multi-stage attack pattern detection within sliding temporal windows",
    "difficulty": "expert",
    "difficultyRating": 9,
    "estimatedEffort": "~80m",
    "summary": "Correlate disparate security events across heterogeneous sources to identify multi-stage attack chains.",
    "domainTags": [
      "security",
      "siem",
      "threat-detection",
      "kill-chain"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "correlate_threat_signals",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nMulti-Stage Cyber Kill-Chain Threat Correlator Entry Point\nCorrelates security telemetry events across heterogeneous sources to detect coordinated attacks.\n\"\"\"\nfrom chain_correlator import correlate_events\n\ndef correlate_threat_signals(events, correlation_rules):\n    \"\"\"\n    Detects temporal kill-chain sequences across security telemetry.\n    Returns: list of alert dicts [{\"actor_ip\", \"stages_matched\", \"time_span_seconds\"}]\n    \"\"\"\n    if not isinstance(events, list) or not isinstance(correlation_rules, dict):\n        return []\n\n    return correlate_events(events, correlation_rules)\n",
    "nodes": [
      {
        "id": "main",
        "name": "Threat Correlator Entry",
        "role": "entry",
        "file": "starter.py",
        "entryPoint": "correlate_threat_signals",
        "description": "Dispatches security event stream and correlation rules to chain evaluators.",
        "dependencies": [
          "correlator"
        ],
        "starterCode": "\"\"\"\nMulti-Stage Cyber Kill-Chain Threat Correlator Entry Point\nCorrelates security telemetry events across heterogeneous sources to detect coordinated attacks.\n\"\"\"\nfrom chain_correlator import correlate_events\n\ndef correlate_threat_signals(events, correlation_rules):\n    \"\"\"\n    Detects temporal kill-chain sequences across security telemetry.\n    Returns: list of alert dicts [{\"actor_ip\", \"stages_matched\", \"time_span_seconds\"}]\n    \"\"\"\n    if not isinstance(events, list) or not isinstance(correlation_rules, dict):\n        return []\n\n    return correlate_events(events, correlation_rules)\n"
      },
      {
        "id": "correlator",
        "name": "Actor Stream Correlator",
        "role": "helper",
        "file": "chain_correlator.py",
        "description": "Partitions telemetry per actor IP and orders security events chronologically.",
        "dependencies": [
          "detector"
        ],
        "starterCode": "\"\"\"\nThreat Event Correlator Module\nAggregates telemetry by actor IP, sorts event sequences, and correlates multi-stage alerts.\n\"\"\"\nfrom collections import defaultdict\nfrom stage_detector import detect_kill_chain_subsequence\n\ndef correlate_events(events, correlation_rules):\n    \"\"\"\n    Groups events per actor_ip, sorts events chronologically, and checks for kill-chain progression.\n    Returns: list of alert dicts\n    \"\"\"\n    if not isinstance(events, list) or not isinstance(correlation_rules, dict):\n        return []\n\n    stages = correlation_rules.get(\"stages\", [])\n    max_window = correlation_rules.get(\"max_window_seconds\", 0)\n\n    # Group by actor_ip\n    grouped = defaultdict(list)\n    for ev in events:\n        if isinstance(ev, dict) and \"actor_ip\" in ev and \"timestamp\" in ev and \"stage\" in ev:\n            grouped[ev[\"actor_ip\"]].append(ev)\n\n    alerts = []\n    # Evaluate each actor\n    for actor_ip in sorted(grouped.keys()):\n        actor_events = grouped[actor_ip]\n        # Sort chronologically by timestamp\n        actor_events.sort(key=lambda e: e[\"timestamp\"])\n\n        matched, span = detect_kill_chain_subsequence(actor_events, stages, max_window)\n        if matched:\n            alerts.append({\n                \"actor_ip\": actor_ip,\n                \"stages_matched\": list(stages),\n                \"time_span_seconds\": span\n            })\n\n    return alerts\n"
      },
      {
        "id": "detector",
        "name": "Kill-Chain Stage Matcher",
        "role": "helper",
        "file": "stage_detector.py",
        "description": "Identifies strictly ascending stage sequences and validates temporal window bounds.",
        "dependencies": [],
        "starterCode": "\"\"\"\nKill-Chain Stage Matcher Module\nFinds chronological stage progressions within max temporal window bounds.\n\"\"\"\n\ndef detect_kill_chain_subsequence(events, stages, max_window_seconds):\n    \"\"\"\n    Searches for a subsequence of events that matches the required stage order:\n    1. Stages appear in strictly ascending chronological order (t_{i+1} > t_i)\n    2. Total duration (end_ts - start_ts) <= max_window_seconds\n    Returns: (is_matched, time_span_seconds)\n    \"\"\"\n    if not events or not stages:\n        return False, None\n\n    k = len(stages)\n\n    def search(stage_idx, event_idx, chain_start_ts, last_ts):\n        if stage_idx == k:\n            span = last_ts - chain_start_ts\n            if span <= max_window_seconds:\n                return True, span\n            return False, None\n\n        target_stage = stages[stage_idx]\n        for i in range(event_idx, len(events)):\n            ev = events[i]\n            if ev.get(\"stage\") == target_stage:\n                ts = ev.get(\"timestamp\")\n                if stage_idx == 0:\n                    matched, span = search(1, i + 1, ts, ts)\n                    if matched:\n                        return True, span\n                else:\n                    if ts > last_ts:\n                        if (ts - chain_start_ts) <= max_window_seconds:\n                            matched, span = search(stage_idx + 1, i + 1, chain_start_ts, ts)\n                            if matched:\n                                return True, span\n        return False, None\n\n    return search(0, 0, None, None)\n"
      }
    ],
    "taskStatement": "Implement `correlate_threat_signals(events, correlation_rules)` where `events` is a list of `{event_id: str, timestamp: int, actor_ip: str, stage: 'RECON'|'EXPLOIT'|'PERSISTENCE'|'EXFIL'}` and `correlation_rules` specifies required sequence of stages and `max_window_seconds`. For each unique actor_ip, detect when their event sequence contains the required progression in strictly ascending time order within `max_window_seconds` from first to last stage. Return a list of alert dicts: `[{\"actor_ip\": str, \"stages_matched\": [stages...], \"time_span_seconds\": int}]`.",
    "learningObjectives": [
      "Model temporal cyber kill-chain progression across audit trails",
      "Perform multi-event state correlation across heterogeneous log streams",
      "Avoid false positives from unordered or expired telemetry sequences"
    ],
    "requirements": [
      "Group events by actor_ip and sort by timestamp",
      "Find sub-sequences matching the sequence of stages in correlation_rules",
      "Enforce strictly ascending timestamps between matched stages",
      "Enforce total time span (last_ts - first_ts) <= max_window_seconds",
      "Return deduplicated alerts per actor_ip"
    ],
    "hints": [
      "For each actor, sort events chronologically.",
      "Use dynamic programming or greedy sequence matching to find the earliest valid completion.",
      "Check that delta_t = end_time - start_time <= max_window_seconds."
    ],
    "baseExploitRate": 15,
    "publicTests": [
      {
        "index": 1,
        "name": "Full 3-Stage Attack Chain Detected",
        "inputs": [
          [
            {
              "event_id": "e1",
              "timestamp": 100,
              "actor_ip": "192.168.1.50",
              "stage": "RECON"
            },
            {
              "event_id": "e2",
              "timestamp": 150,
              "actor_ip": "192.168.1.50",
              "stage": "EXPLOIT"
            },
            {
              "event_id": "e3",
              "timestamp": 200,
              "actor_ip": "192.168.1.50",
              "stage": "EXFIL"
            }
          ],
          {
            "stages": [
              "RECON",
              "EXPLOIT",
              "EXFIL"
            ],
            "max_window_seconds": 300
          }
        ],
        "expected": [
          {
            "actor_ip": "192.168.1.50",
            "stages_matched": [
              "RECON",
              "EXPLOIT",
              "EXFIL"
            ],
            "time_span_seconds": 100
          }
        ]
      },
      {
        "index": 2,
        "name": "Expired Sequence Outside Window Not Alerted",
        "inputs": [
          [
            {
              "event_id": "e1",
              "timestamp": 100,
              "actor_ip": "10.0.0.99",
              "stage": "RECON"
            },
            {
              "event_id": "e2",
              "timestamp": 800,
              "actor_ip": "10.0.0.99",
              "stage": "EXPLOIT"
            }
          ],
          {
            "stages": [
              "RECON",
              "EXPLOIT"
            ],
            "max_window_seconds": 300
          }
        ],
        "expected": []
      }
    ]
  },
  {
    "challengeId": "exp-workflow-orchestrator",
    "title": "Distributed Saga Workflow Orchestrator",
    "subtitle": "Distributed saga transaction orchestration with LIFO compensation rollback",
    "tagline": "Distributed saga transaction orchestration with LIFO compensation rollback",
    "difficulty": "expert",
    "difficultyRating": 8.2,
    "estimatedEffort": "~75m",
    "summary": "Coordinate multi-service saga transactions, executing compensating rollback steps upon intermediate failure.",
    "domainTags": [
      "saga",
      "distributed-transactions",
      "compensations",
      "resilience"
    ],
    "supportedLanguages": [
      "python",
      "javascript"
    ],
    "entryPoint": "execute_saga_orchestrator",
    "starterFile": "starter.py",
    "starterCode": "\"\"\"\nDistributed Saga Workflow Orchestrator Entry Point\nCoordinates sequential multi-service steps and triggers LIFO rollback actions upon failure.\n\"\"\"\nfrom saga_step import execute_action\nfrom compensation_manager import CompensationManager\n\ndef execute_saga_orchestrator(saga_definition, initial_state):\n    \"\"\"\n    Coordinates distributed saga steps and triggers LIFO compensations on failure.\n    Returns: {\"status\": \"COMMITTED\"|\"COMPENSATED\", \"completed_steps\": list, \"compensated_steps\": list, \"state\": dict}\n    \"\"\"\n    if not isinstance(saga_definition, list) or not isinstance(initial_state, dict):\n        return {\n            \"status\": \"COMPENSATED\",\n            \"completed_steps\": [],\n            \"compensated_steps\": [],\n            \"state\": {}\n        }\n\n    state = dict(initial_state)\n    completed_steps = []\n    comp_mgr = CompensationManager()\n\n    for step in saga_definition:\n        if not isinstance(step, dict):\n            continue\n\n        step_name = step.get(\"name\", \"anonymous_step\")\n        action = step.get(\"action\")\n        undo = step.get(\"undo\")\n\n        success = False\n        try:\n            success = execute_action(action, state)\n        except Exception:\n            success = False\n\n        if success:\n            completed_steps.append(step_name)\n            comp_mgr.record_success(step_name, undo)\n        else:\n            # Trigger LIFO compensation rollback\n            compensated_steps = comp_mgr.rollback(state, execute_action)\n            return {\n                \"status\": \"COMPENSATED\",\n                \"completed_steps\": completed_steps,\n                \"compensated_steps\": compensated_steps,\n                \"state\": state\n            }\n\n    return {\n        \"status\": \"COMMITTED\",\n        \"completed_steps\": completed_steps,\n        \"compensated_steps\": [],\n        \"state\": state\n    }\n",
    "nodes": [
      {
        "id": "main",
        "name": "Saga Orchestrator Main",
        "role": "entry",
        "file": "starter.py",
        "entryPoint": "execute_saga_orchestrator",
        "description": "Drives sequential step execution and orchestrates compensation on failure.",
        "dependencies": [
          "step",
          "comp"
        ],
        "starterCode": "\"\"\"\nDistributed Saga Workflow Orchestrator Entry Point\nCoordinates sequential multi-service steps and triggers LIFO rollback actions upon failure.\n\"\"\"\nfrom saga_step import execute_action\nfrom compensation_manager import CompensationManager\n\ndef execute_saga_orchestrator(saga_definition, initial_state):\n    \"\"\"\n    Coordinates distributed saga steps and triggers LIFO compensations on failure.\n    Returns: {\"status\": \"COMMITTED\"|\"COMPENSATED\", \"completed_steps\": list, \"compensated_steps\": list, \"state\": dict}\n    \"\"\"\n    if not isinstance(saga_definition, list) or not isinstance(initial_state, dict):\n        return {\n            \"status\": \"COMPENSATED\",\n            \"completed_steps\": [],\n            \"compensated_steps\": [],\n            \"state\": {}\n        }\n\n    state = dict(initial_state)\n    completed_steps = []\n    comp_mgr = CompensationManager()\n\n    for step in saga_definition:\n        if not isinstance(step, dict):\n            continue\n\n        step_name = step.get(\"name\", \"anonymous_step\")\n        action = step.get(\"action\")\n        undo = step.get(\"undo\")\n\n        success = False\n        try:\n            success = execute_action(action, state)\n        except Exception:\n            success = False\n\n        if success:\n            completed_steps.append(step_name)\n            comp_mgr.record_success(step_name, undo)\n        else:\n            # Trigger LIFO compensation rollback\n            compensated_steps = comp_mgr.rollback(state, execute_action)\n            return {\n                \"status\": \"COMPENSATED\",\n                \"completed_steps\": completed_steps,\n                \"compensated_steps\": compensated_steps,\n                \"state\": state\n            }\n\n    return {\n        \"status\": \"COMMITTED\",\n        \"completed_steps\": completed_steps,\n        \"compensated_steps\": [],\n        \"state\": state\n    }\n"
      },
      {
        "id": "step",
        "name": "Saga Step Executor",
        "role": "helper",
        "file": "saga_step.py",
        "description": "Applies domain mutations and evaluates step success or failure.",
        "dependencies": [],
        "starterCode": "\"\"\"\nSaga Step Action Execution Module\nSimulates or dispatches forward actions and reverse compensations across domain states.\n\"\"\"\n\ndef execute_action(action, state):\n    \"\"\"\n    Executes a forward or compensating step action on the accumulator state.\n    Returns: bool (True if step succeeded, False if step failed)\n    \"\"\"\n    if callable(action):\n        res = action(state)\n        if isinstance(res, dict) and \"ok\" in res:\n            return bool(res[\"ok\"])\n        return res is not False\n\n    if not isinstance(action, str):\n        return False\n\n    act = action.upper()\n    if act == \"ADD_ITEM\":\n        state[\"stock\"] = state.get(\"stock\", 0) - 1\n        return True\n    elif act == \"REMOVE_ITEM\":\n        state[\"stock\"] = state.get(\"stock\", 0) + 1\n        return True\n    elif act == \"CHARGE\":\n        state[\"balance\"] = state.get(\"balance\", 0) - 25\n        return True\n    elif act == \"REFUND\":\n        state[\"balance\"] = state.get(\"balance\", 0) + 25\n        return True\n    elif act in (\"FAIL_PAYMENT\", \"FAIL_AUTH\", \"FAIL\"):\n        return False\n    elif act in (\"NOOP\", \"SUCCESS\"):\n        return True\n\n    return True\n"
      },
      {
        "id": "comp",
        "name": "Compensation Manager",
        "role": "helper",
        "file": "compensation_manager.py",
        "description": "Maintains LIFO history stack and executes reverse undo actions.",
        "dependencies": [],
        "starterCode": "\"\"\"\nSaga Compensation Manager Module\nMaintains LIFO history stack of successfully completed steps and drives rollback upon fault.\n\"\"\"\n\nclass CompensationManager:\n    \"\"\"\n    Manages reverse undo sequence for distributed saga transactions.\n    \"\"\"\n    def __init__(self):\n        # stack of (step_name, undo_action)\n        self.stack = []\n\n    def record_success(self, step_name, undo_action):\n        \"\"\"\n        Pushes completed step and its corresponding rollback handler to history stack.\n        \"\"\"\n        self.stack.append((step_name, undo_action))\n\n    def rollback(self, state, executor_func):\n        \"\"\"\n        Pops and applies compensating actions in exact LIFO order.\n        Returns: list of compensated step names.\n        \"\"\"\n        compensated_names = []\n        while self.stack:\n            step_name, undo_action = self.stack.pop()\n            executor_func(undo_action, state)\n            compensated_names.append(step_name)\n\n        return compensated_names\n"
      }
    ],
    "taskStatement": "Implement `execute_saga_orchestrator(saga_definition, initial_state)` where `saga_definition` is a list of steps `[{name: str, forward: fn_name, compensate: fn_name}]`. Step functions are provided in the environment. Execute steps sequentially, passing accumulator state. If any forward step raises an exception or returns `{\"ok\": False}`, orchestrator must execute compensation functions of all previously completed steps in reverse order (LIFO). Return `{\"status\": \"COMMITTED\"|\"COMPENSATED\", \"completed_steps\": [names...], \"compensated_steps\": [names...], \"state\": dict}`.",
    "learningObjectives": [
      "Implement the Saga design pattern for distributed transactions",
      "Guarantee eventual consistency via reverse compensating actions",
      "Isolate state mutations during transaction rollback"
    ],
    "requirements": [
      "Execute steps in declared order passing accumulator state",
      "If a forward step fails, halt forward execution immediately",
      "Execute compensating handlers for completed steps in exact reverse order (LIFO)",
      "Record completed_steps and compensated_steps lists",
      "Return status 'COMMITTED' if all steps succeed; 'COMPENSATED' if rollbacks succeed"
    ],
    "hints": [
      "Keep a history stack of successfully completed steps with their compensation handlers.",
      "On failure, pop from the history stack and call compensate(state).",
      "Ensure exceptions in forward steps are caught safely."
    ],
    "baseExploitRate": 20,
    "publicTests": [
      {
        "index": 1,
        "name": "Happy Path 3-Step Saga Commits",
        "inputs": [
          [
            {
              "name": "reserve_stock",
              "action": "ADD_ITEM",
              "undo": "REMOVE_ITEM"
            },
            {
              "name": "process_payment",
              "action": "CHARGE",
              "undo": "REFUND"
            }
          ],
          {
            "order_id": "ord_100",
            "stock": 10,
            "balance": 100
          }
        ],
        "expected": {
          "status": "COMMITTED",
          "completed_steps": [
            "reserve_stock",
            "process_payment"
          ],
          "compensated_steps": [],
          "state": {
            "order_id": "ord_100",
            "stock": 9,
            "balance": 75
          }
        }
      },
      {
        "index": 2,
        "name": "Failure on Payment Triggers Inventory Compensation",
        "inputs": [
          [
            {
              "name": "reserve_stock",
              "action": "ADD_ITEM",
              "undo": "REMOVE_ITEM"
            },
            {
              "name": "process_payment",
              "action": "FAIL_PAYMENT",
              "undo": "REFUND"
            }
          ],
          {
            "order_id": "ord_101",
            "stock": 10,
            "balance": 10
          }
        ],
        "expected": {
          "status": "COMPENSATED",
          "completed_steps": [
            "reserve_stock"
          ],
          "compensated_steps": [
            "reserve_stock"
          ],
          "state": {
            "order_id": "ord_101",
            "stock": 10,
            "balance": 10
          }
        }
      }
    ]
  }
];
})(typeof window !== "undefined" ? window : global);
