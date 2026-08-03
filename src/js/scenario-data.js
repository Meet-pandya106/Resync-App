/*
 * Re-Sync — Scenario data
 * Defines nodes, positions, prompts, starter code, and validators
 * for each scenario. Validation is pattern-based (no real compiler/interpreter
 * is run) — checks structural presence of required constructs.
 */
(function (global) {
  "use strict";

  function containsAll(code, patterns) {
    return patterns.every(function (p) {
      return p.test(code);
    });
  }

  const SCENARIOS = {
    c: {
      key: "c",
      name: "C Language",
      language: "c",
      tagline: "Sorting Algorithm Repair",
      nodes: [
        {
          id: "c-bubble",
          index: 0,
          name: "Bubble Sort",
          x: 80,
          y: 220,
          prompt:
            "The bubble sort implementation is missing its comparison and swap logic. Complete the inner loop so adjacent out-of-order elements are swapped, sorting the array in ascending order.",
          starter:
`void bubbleSort(int arr[], int n) {
    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - i - 1; j++) {
            // TODO: compare arr[j] and arr[j+1]
            // TODO: swap if arr[j] > arr[j+1]
        }
    }
}`,
          validator: function (code) {
            const c = code.replace(/\/\/.*$/gm, "");
            return containsAll(c, [
              /arr\[j\]\s*>\s*arr\[j\s*\+\s*1\]/,
              /int\s+\w+\s*=\s*arr\[j\]/,
              /arr\[j\]\s*=\s*arr\[j\s*\+\s*1\]/,
              /arr\[j\s*\+\s*1\]\s*=\s*\w+/,
            ]);
          },
          hint: "You need an if-condition comparing arr[j] and arr[j+1], plus a 3-line swap using a temp variable.",
        },
        {
          id: "c-selection",
          index: 1,
          name: "Selection Sort",
          x: 380,
          y: 120,
          prompt:
            "Selection sort's minimum-finding logic has been stripped out. Track the index of the smallest remaining element and swap it into position after each inner pass.",
          starter:
`void selectionSort(int arr[], int n) {
    for (int i = 0; i < n - 1; i++) {
        int minIdx = i;
        for (int j = i + 1; j < n; j++) {
            // TODO: update minIdx if arr[j] is smaller
        }
        // TODO: swap arr[i] and arr[minIdx]
    }
}`,
          validator: function (code) {
            const c = code.replace(/\/\/.*$/gm, "");
            return containsAll(c, [
              /arr\[j\]\s*<\s*arr\[minIdx\]/,
              /minIdx\s*=\s*j/,
              /int\s+\w+\s*=\s*arr\[i\]/,
              /arr\[i\]\s*=\s*arr\[minIdx\]/,
              /arr\[minIdx\]\s*=\s*\w+/,
            ]);
          },
          hint: "Compare arr[j] against arr[minIdx] inside the inner loop, then swap arr[i] and arr[minIdx] after it.",
        },
        {
          id: "c-insertion",
          index: 2,
          name: "Insertion Sort",
          x: 680,
          y: 220,
          prompt:
            "Insertion sort's shifting logic is incomplete. Shift elements greater than the key one position right, then insert the key into its correct slot.",
          starter:
`void insertionSort(int arr[], int n) {
    for (int i = 1; i < n; i++) {
        int key = arr[i];
        int j = i - 1;
        while (j >= 0 && arr[j] > key) {
            // TODO: shift arr[j] to arr[j+1]
            // TODO: decrement j
        }
        // TODO: place key at arr[j+1]
    }
}`,
          validator: function (code) {
            const c = code.replace(/\/\/.*$/gm, "");
            return containsAll(c, [
              /arr\[j\s*\+\s*1\]\s*=\s*arr\[j\]/,
              /j\s*(--|=\s*j\s*-\s*1)/,
              /arr\[j\s*\+\s*1\]\s*=\s*key/,
            ]);
          },
          hint: "Inside the while loop: shift arr[j] into arr[j+1], then decrement j. After the loop, place key at arr[j+1].",
        },
      ],
    },

    python: {
      key: "python",
      name: "Python",
      language: "python",
      tagline: "Mock API Fetch",
      nodes: [
        {
          id: "py-fetch",
          index: 0,
          name: "Fetch Response",
          x: 160,
          y: 200,
          prompt:
            "Define a function fetch_data(url) that returns the string 'status: 200 OK' regardless of input — this mocks a successful API call without real networking.",
          starter:
`def fetch_data(url):
    # TODO: return the string "status: 200 OK"
    pass
`,
          validator: function (code) {
            const c = code.replace(/#.*$/gm, "");
            return containsAll(c, [
              /def\s+fetch_data\s*\(\s*url\s*\)\s*:/,
              /return\s+["']status:\s*200\s*OK["']/,
            ]);
          },
          hint: 'Replace pass with: return "status: 200 OK"',
        },
        {
          id: "py-print",
          index: 1,
          name: "Print Result",
          x: 480,
          y: 200,
          prompt:
            "Call fetch_data() with the mock URL \"https://api.resync.dev/ping\" and print its return value to complete the sync.",
          starter:
`def fetch_data(url):
    return "status: 200 OK"

# TODO: call fetch_data with "https://api.resync.dev/ping"
# TODO: print the result
`,
          validator: function (code) {
            const c = code.replace(/#.*$/gm, "");
            return containsAll(c, [
              /fetch_data\s*\(\s*["']https:\/\/api\.resync\.dev\/ping["']\s*\)/,
              /print\s*\(/,
            ]);
          },
          hint: 'Try: print(fetch_data("https://api.resync.dev/ping"))',
        },
      ],
    },
  };

  global.ResyncScenarios = SCENARIOS;
})(window);