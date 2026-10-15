# RE-SYNC — MULTI-LANGUAGE RUNTIME ARCHITECTURE
## Document 07: Shared Runner Interface, Toolchains, Runtime Lifecycles & Cross-Language Consistency

**Document ID:** `DOC-RESYNC-ARCH-07`  
**Classification:** Runtime Engineering, Toolchain Specification & Sandbox Compatibility  
**Authors:** Programming Language Runtime Engineer, Principal Systems Architect  
**Date:** October 14, 2026  
**Status:** Recommended Production Specification (Remediated)  
**Target Repository:** `c:\Resync-App`  

---

### 1. Authoritative Language Roadmap & Release Alignment

#### 1.1 Resolution of C vs. C++ in Scenario Lineup
The existing repository (`src/js/scenario-data.js`) features two distinct narrative tracks: **Python Nexus** and **C Vortex**. The C Vortex track specifically tests low-level memory corruption, off-by-one pointer arithmetic, and buffer bounds checking in pure C.

**Architectural Decision:** Re-Sync officially supports **both C and C++ at launch**. Both languages are compiled using the GCC 13 toolchain container, distinguishing them by their runner language identifier (`c` vs `cpp`):

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ INITIAL LAUNCH LINEUP (6 LANGUAGE IDENTIFIERS ACROSS 5 RUNTIME CONTAINERS)             │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ 1. Python (`python`): Python 3.12.3 CPython (Active LTS; Security updates to Oct 2028) │
│ 2. C (`c`): C17 standard via GCC 13.2 (`gcc -std=c17`) for memory-safety scenarios     │
│ 3. C++ (`cpp`): C++17 / C++20 via GCC 13.2 (`g++ -std=c++17`) for systems architecture │
│ 4. Node.js (`javascript`): Node.js 22 LTS (Active LTS to April 2027) on hosted API     │
│    (Note: Electron v31 client embeds Node 20.14.0; execution worker is decoupled)      │
│ 5. Java (`java`): OpenJDK 21 LTS Temurin (Active LTS to Sept 2028)                     │
│ 6. Go (`go`): Go 1.22 / 1.23 (Active toolchain; Linux x86_64)                         │
└────────────────────────────────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────────────────────────────────┐
│ PHASE 2 EXTENSION LINEUP (POST-LAUNCH ROADMAP)                                         │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ 7. Rust (`rust`): Rustc 1.78+ (Memory safety, borrow-checker security scenarios)       │
│ 8. C# (`csharp`): .NET 8.0 LTS (High-performance enterprise services)                 │
│ 9. PHP (`php`): PHP 8.3 CLI (Web vulnerabilities, legacy serialization exploits)       │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

### 2. Supported Runtime Baselines & Official Lifecycles (As of October 2026)

| Language ID | Selected Version | Official Lifecycle Status | Image / Package Provenance | Security Patch Strategy | Upgrade Criteria |
|---|---|---|---|---|---|
| `python` | **3.12.3** | Active Security Support (PEP 693: EOL Oct 2028) | Official `python:3.12-alpine` | Auto-rebuild on Alpine CVE fix | Migrate to 3.13 when all dependencies stabilize |
| `c` | **C17 (GCC 13.2)** | Stable ISO/IEC 9899:2018 | Alpine Linux `gcc` package | Rebuild on GCC security update | Upgrade to GCC 14 on next OS LTS baseline |
| `cpp` | **C++17 (GCC 13.2)** | Stable ISO/IEC 14882:2017 | Alpine Linux `g++` package | Rebuild on GCC security update | Upgrade to C++20 default when curriculum requires |
| `javascript` | **Node.js 22 LTS** | Active LTS (Supported to April 2027) | Official `node:22-alpine` | Weekly automated security patch scan | Migrate to Node.js 24 LTS upon release |
| `java` | **Java 21 LTS** | Eclipse Temurin 21.0.3 (EOL Sept 2028) | `eclipse-temurin:21-jre-alpine` | Quarterly Oracle/Temurin CPU patches | Retain 21 LTS; do not upgrade to short-lived releases |
| `go` | **Go 1.22.4** | Official Go Release (Supported to Feb 2027) | Official `golang:1.22-alpine` | Point release updates (`1.22.x`) | Minor version upgrades tracking active Go support |

> [!NOTE]
> **Client vs. Server Node.js Decoupling:** The Electron desktop application bundles Node.js v20.14.0 inside Electron v31. The server-side code execution sandbox runs isolated inside `node:22-alpine`. The desktop version has no bearing on server sandbox capabilities.

---

### 3. The Common Language Runner Contract

All language execution adapters adhere to a standardized JSON-based **Execution Protocol**:

```mermaid
flowchart LR
    Orchestrator["Job Orchestrator (Express API / BullMQ)"] -->|runner_input.json| Adapter["Language Runner Adapter"]
    
    subgraph AdapterPipeline ["Language Adapter Lifecycle"]
        Validate["1. Source Size & Character Encoding Guard"]
        Compile["2. Compilation Phase (C, C++, Java, Go)"]
        Execute["3. Isolated Execution Phase (--net=none)"]
        Collect["4. Collect stdout, stderr, exit_code, metrics"]
    end
    
    Adapter --> AdapterPipeline
    AdapterPipeline -->|runner_output.json| Orchestrator
```

#### 3.1 Input Schema (`runner_input.json`)
```json
{
  "job_id": "sub_7f8e3b20",
  "language_id": "c",
  "runtime_version": "gcc-13",
  "source_files": [
    {
      "name": "solution.c",
      "content": "#include <stdio.h>\nint main() { printf(\"Secure\\n\"); return 0; }"
    }
  ],
  "entry_point": "solution.c",
  "stdin_payload": "{\"test_vector_id\": 1, \"input\": \"auth_token_xyz\"}",
  "limits": {
    "cpu_quota_ms": 100,
    "wall_clock_timeout_ms": 5000,
    "memory_limit_mb": 256,
    "max_output_bytes": 65536,
    "max_pids": 64
  }
}
```

#### 3.2 Output Schema (`runner_output.json`)
```json
{
  "job_id": "sub_7f8e3b20",
  "status": "SUCCESS",
  "compilation": {
    "required": true,
    "success": true,
    "compiler_output": "",
    "duration_ms": 145
  },
  "execution": {
    "exit_code": 0,
    "stdout": "{\"status\":\"VALID\",\"exploit_prevented\":true}\n",
    "stderr": "",
    "duration_ms": 12,
    "peak_memory_bytes": 4194304,
    "cpu_time_ms": 8,
    "truncated": false
  }
}
```

---

### 4. Toolchain, Compiler Flags & Sandbox Constraints

| Language | Compilation Command & Flags | Execution Command | Memory Baseline | Sandbox Compatibility Adjustments |
|---|---|---|:---:|---|
| **C** | `gcc -O2 -std=c17 -Wall -Wextra -D_FORTIFY_SOURCE=2 solution.c -o solution` | `./solution` | ~4 MB | Native Linux ELF execution; minimal syscalls (`write`, `brk`, `exit`). |
| **C++** | `g++ -O2 -std=c++17 -Wall -Wextra solution.cpp -o solution` | `./solution` | ~6 MB | Standard libstdc++ runtime; musl compatibility verified. |
| **Python** | None (Pre-compiled to `.pyc` in-memory) | `python3 -u solution.py` | ~18 MB | Requires `read`, `openat`, `fstat` on site-packages. No network access. |
| **JavaScript** | None (V8 JIT compilation) | `node --max-old-space-size=192 solution.js` | ~32 MB | Requires `mmap`, `mprotect` for V8 JIT code generation. |
| **Java** | `javac -encoding UTF-8 Solution.java` | `java -Xmx192m -Xms32m -XX:+UseSerialGC -XX:CICompilerCount=2 Solution` | ~48 MB | **Crucial:** SerialGC and limited compiler threads prevent hitting `pids.max=64`. |
| **Go** | `go build -ldflags="-s -w" -o solution solution.go` | `./solution` | ~8 MB | **Crucial:** Go runtime requires `clone`, `futex`, and `sigaltstack` in seccomp profile. |

> [!WARNING]
> **AddressSanitizer (ASan) Memory Quota Trap:**  
> When compiling C/C++ with `-fsanitize=address`, ASan reserves ~16–20 Terabytes of virtual memory space via `mmap`. Enforcing a virtual memory limit (`ulimit -v`) crashes ASan instantly.  
> **Resolution:** Resource limits must be enforced on **Resident Set Size (RSS)** via cgroups v2 `memory.max = 268435456` (256MB), NOT on virtual address space.

---

### 5. Multi-Language Container Specifications (Dockerfiles)

#### 5.1 C & C++ (GCC 13) Base Image (`Dockerfile.cpp`)
```dockerfile
FROM alpine:3.20

RUN apk add --no-cache gcc g++ musl-dev make && \
    addgroup -g 1000 sandbox && \
    adduser -D -u 1000 -G sandbox sandbox && \
    rm -rf /var/cache/apk/*

USER sandbox
WORKDIR /tmp/sandbox
```

#### 5.2 Python 3.12 Base Image (`Dockerfile.python`)
```dockerfile
FROM python:3.12-alpine

RUN addgroup -g 1000 sandbox && \
    adduser -D -u 1000 -G sandbox sandbox && \
    rm -rf /var/cache/apk/* /root/.cache

USER sandbox
WORKDIR /tmp/sandbox
ENTRYPOINT ["python3", "-u"]
```

#### 5.3 Java 21 Base Image (`Dockerfile.java`)
```dockerfile
FROM eclipse-temurin:21-jre-alpine

RUN addgroup -g 1000 sandbox && \
    adduser -D -u 1000 -G sandbox sandbox && \
    rm -rf /var/cache/apk/*

USER sandbox
WORKDIR /tmp/sandbox
```

---

### 6. Language-Specific Sandbox Compatibility Test Suite

Before certifying a worker image for production, the following test programs must compile and execute cleanly within the restricted sandbox (`pids.max=64`, `memory.max=256MB`, `--net=none`, seccomp-bpf enabled):

| Language | Test Script | Target Validated Feature | Expected Outcome |
|---|---|---|---|
| **C** | `test/compat/c_memory.c` | Stack allocation, pointer arithmetic, string formatting | Clean exit 0; stdout matches expected JSON |
| **C++** | `test/compat/cpp_stl.cpp` | `std::vector`, `std::unordered_map`, lambdas | Clean exit 0; memory RSS < 16MB |
| **Python** | `test/compat/py_regex.py` | Built-in `re`, `json`, `math`, `sys.stdin.read` | Clean exit 0; stdout captured in <50ms |
| **JavaScript** | `test/compat/node_async.js` | Promises, JSON parsing, Buffer operations | Clean exit 0; V8 JIT compiles without seccomp violation |
| **Java** | `test/compat/JavaHeap.java` | Object allocation within 192MB heap, SerialGC | Clean exit 0; threads under 24; memory RSS < 120MB |
| **Go** | `test/compat/go_routines.go`| 10 Goroutines communicating via channels | Clean exit 0; Go runtime initializes without seccomp panic |
