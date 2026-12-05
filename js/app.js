/**
 * CodeQuest - Core Frontend Logic (js/app.js)
 * Beginner-friendly interactions, progress tracking via localStorage,
 * and educational test-runner simulation.
 */

// Local Storage Key
const STORAGE_KEY = "codequest_student_v1";
const CURRENT_SCHEMA_VERSION = 2;

// -----------------------------------------------------------------------------
// Storage & Progress State Management
// -----------------------------------------------------------------------------
function migrateStudentDataIfNeeded(data) {
  if (!data || typeof data !== "object") {
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      completed: {},
      drafts: {},
      activeLanguage: "python"
    };
  }

  let modified = false;
  if (!data.completed) data.completed = {};

  // 1. Migrate legacy unmigrated keys (keys without a colon delimiter, e.g. "hello-world")
  // In CodeQuest legacy v1, all completed quests represented Python curriculum completions.
  for (const [key, value] of Object.entries(data.completed)) {
    if (!key.includes(":")) {
      const problemId = (value && value.problemId) || key;
      const targetKey = `${problemId}:python`;
      if (!data.completed[targetKey]) {
        data.completed[targetKey] = {
          problemId: problemId,
          language: "python",
          completedAt: (value && value.completedAt) || new Date().toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          }),
          xp: (value && typeof value.xp === "number") ? value.xp : 50
        };
      }
      delete data.completed[key];
      modified = true;
    }
  }

  // 2. Repair legacy records erroneously migrated to JavaScript in early v2
  // In CodeQuest legacy v1, all 8 completed quests represented Python completions.
  // If a problem is missing from Python, but exists under :javascript where problemId !== "hello-world"
  // (since only hello-world was newly completed in JS during testing), restore it to Python.
  const fallbackProblems = [
    { id: "hello-world", xp: 50 },
    { id: "sum-two-numbers", xp: 50 },
    { id: "even-or-odd", xp: 50 },
    { id: "reverse-string", xp: 75 },
    { id: "find-maximum", xp: 75 },
    { id: "fizz-buzz", xp: 100 },
    { id: "palindrome-checker", xp: 100 },
    { id: "count-vowels", xp: 100 }
  ];
  const problemList = (typeof getAllProblems === "function" && getAllProblems().length > 0)
    ? getAllProblems()
    : fallbackProblems;

  problemList.forEach(prob => {
    const pythonKey = `${prob.id}:python`;
    const jsKey = `${prob.id}:javascript`;

    if (!data.completed[pythonKey] && data.completed[jsKey] && prob.id !== "hello-world") {
      const existing = data.completed[jsKey];
      data.completed[pythonKey] = {
        problemId: prob.id,
        language: "python",
        completedAt: existing.completedAt || new Date().toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        }),
        xp: typeof existing.xp === "number" ? existing.xp : (prob.xp || 50)
      };
      delete data.completed[jsKey];
      modified = true;
    }
  });

  if (data.schemaVersion !== CURRENT_SCHEMA_VERSION || modified) {
    data.schemaVersion = CURRENT_SCHEMA_VERSION;
    saveStudentData(data);
  }

  return data;
}

function getStudentData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return migrateStudentDataIfNeeded(parsed);
      }
    }
  } catch (err) {
    console.error("Error reading localStorage:", err);
  }
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    completed: {}, // `${problemId}:${lang}` -> { problemId, language, completedAt, xp }
    drafts: {},    // `${problemId}_${lang}` -> codeString
    activeLanguage: "python"
  };
}

function saveStudentData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.error("Error saving to localStorage:", err);
  }
}

/**
 * Checks whether a problem is completed.
 * If language is specified, checks completion for that exact language.
 * If language is omitted or null, checks whether completed in ANY language.
 */
function isProblemCompleted(problemId, language = null) {
  const data = getStudentData();
  if (!data.completed) return false;
  if (language) {
    return Boolean(data.completed[`${problemId}:${language}`]);
  }
  return Object.values(data.completed).some(item => item && item.problemId === problemId);
}

/**
 * Returns a list of language keys in which the given problem has been completed.
 */
function getCompletedLanguagesForProblem(problemId) {
  const data = getStudentData();
  const completedLangs = [];
  for (const item of Object.values(data.completed || {})) {
    if (item && item.problemId === problemId && item.language) {
      if (!completedLangs.includes(item.language)) {
        completedLangs.push(item.language);
      }
    }
  }
  return completedLangs;
}

/**
 * Records completion for a problem in a specific language.
 * Returns true if this language completion is brand new (XP awarded),
 * or false if this problem was already completed in this exact language.
 */
function markProblemCompleted(problemId, language, xp) {
  const data = getStudentData();
  if (!data.completed) data.completed = {};

  const targetLang = language || "python";
  const key = `${problemId}:${targetLang}`;
  const wasAlreadyCompleted = Boolean(data.completed[key]);

  data.completed[key] = {
    problemId: problemId,
    language: targetLang,
    completedAt: new Date().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }),
    xp: typeof xp === "number" ? xp : 50
  };

  saveStudentData(data);
  updateNavXPBadge();
  return !wasAlreadyCompleted;
}

/**
 * Count of distinct unique problems solved in at least one language.
 */
function getUniqueCompletedCount() {
  const data = getStudentData();
  const uniqueSet = new Set();
  for (const item of Object.values(data.completed || {})) {
    if (item && item.problemId) {
      uniqueSet.add(item.problemId);
    }
  }
  return uniqueSet.size;
}

/**
 * Count of problems solved in a specific language.
 */
function getLanguageCompletedCount(language) {
  const data = getStudentData();
  let count = 0;
  for (const item of Object.values(data.completed || {})) {
    if (item && item.language === language) {
      count++;
    }
  }
  return count;
}

/**
 * Total count of language-specific completions across all languages.
 */
function getTotalCompletedCount() {
  const data = getStudentData();
  return Object.keys(data.completed || {}).length;
}

/**
 * Backward-compatible alias for getUniqueCompletedCount.
 */
function getCompletedCount() {
  return getUniqueCompletedCount();
}

/**
 * Sum of earned XP across all completed language milestones.
 */
function getTotalXP() {
  const data = getStudentData();
  let total = 0;
  for (const key in data.completed || {}) {
    const item = data.completed[key];
    total += (item && typeof item.xp === "number") ? item.xp : 0;
  }
  return total;
}

/**
 * Scaling ranks gracefully up to 2400 XP while keeping existing 600 XP ranks intact.
 */
function getStudentRank(xp) {
  if (xp >= 1800) return { title: "Grandmaster Adventurer", icon: "👑" };
  if (xp >= 1200) return { title: "Master Polyglot", icon: "🌐" };
  if (xp >= 600) return { title: "Code Sage", icon: "🧙‍♂️" };
  if (xp >= 300) return { title: "Skilled Navigator", icon: "🧭" };
  if (xp >= 100) return { title: "Apprentice Coder", icon: "⚔️" };
  return { title: "Novice Explorer", icon: "🌱" };
}

function saveDraft(problemId, lang, code) {
  const data = getStudentData();
  if (!data.drafts) data.drafts = {};
  data.drafts[`${problemId}_${lang}`] = code;
  saveStudentData(data);
}

function getDraft(problemId, lang) {
  const data = getStudentData();
  return (data.drafts && data.drafts[`${problemId}_${lang}`]) || null;
}

function resetAllStudentData() {
  try {
    const freshData = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      completed: {},
      drafts: {},
      activeLanguage: "python"
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(freshData));
  } catch (err) {
    console.error("Error resetting student data:", err);
    localStorage.removeItem(STORAGE_KEY);
  }
  updateNavXPBadge();
}

// -----------------------------------------------------------------------------
// UI Utilities: Toast Notifications & XP Badges
// -----------------------------------------------------------------------------
function showToast(message, type = "success") {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    document.body.appendChild(container);
  }

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <span>${type === "success" ? "🎉" : "💡"}</span>
    <div>${message}</div>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(50px)";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function updateNavXPBadge() {
  const badge = document.getElementById("nav-xp-counter");
  if (badge) {
    const xp = getTotalXP();
    badge.textContent = `${xp} XP`;
  }
}

// -----------------------------------------------------------------------------
// Home Page Controller (index.html)
// -----------------------------------------------------------------------------
function initHomePage() {
  const grid = document.getElementById("problems-grid");
  const searchInput = document.getElementById("search-input");
  const difficultyFilter = document.getElementById("difficulty-filter");
  const langTabsContainer = document.getElementById("lang-filter-tabs");
  const statTotal = document.getElementById("stat-total-problems");
  const statCompleted = document.getElementById("stat-completed-problems");
  const statXP = document.getElementById("stat-total-xp");

  let currentLang = "all";
  let currentDifficulty = "all";
  let searchQuery = "";

  const allProblems = getAllProblems();

  function updateHeroStats() {
    if (statTotal) statTotal.textContent = allProblems.length;
    if (statCompleted) {
      if (currentLang === "all") {
        statCompleted.textContent = getUniqueCompletedCount();
      } else {
        statCompleted.textContent = `${getLanguageCompletedCount(currentLang)} / ${allProblems.length}`;
      }
    }
    if (statXP) statXP.textContent = getTotalXP();
  }

  updateHeroStats();

  function renderCards() {
    if (!grid) return;
    grid.innerHTML = "";

    const filtered = allProblems.filter(problem => {
      // Language filter
      if (currentLang !== "all" && !problem.languages.includes(currentLang)) {
        return false;
      }
      // Difficulty filter
      if (currentDifficulty !== "all" && problem.difficulty.toLowerCase() !== currentDifficulty.toLowerCase()) {
        return false;
      }
      // Search filter
      if (searchQuery.trim() !== "") {
        const query = searchQuery.toLowerCase();
        const matchesTitle = problem.title.toLowerCase().includes(query);
        const matchesDesc = problem.summary.toLowerCase().includes(query);
        const matchesCategory = problem.category.toLowerCase().includes(query);
        const matchesConcepts = problem.concepts && problem.concepts.some(c => c.toLowerCase().includes(query));
        if (!matchesTitle && !matchesDesc && !matchesCategory && !matchesConcepts) {
          return false;
        }
      }
      return true;
    });

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 3rem 1rem; color: var(--text-muted);">
          <div style="font-size: 2.5rem; margin-bottom: 0.5rem;">🔍</div>
          <h3>No quests found</h3>
          <p>Try adjusting your search query or filters.</p>
        </div>
      `;
      return;
    }

    filtered.forEach(prob => {
      const isDoneInTarget = currentLang === "all"
        ? isProblemCompleted(prob.id)
        : isProblemCompleted(prob.id, currentLang);
      const solvedLangs = getCompletedLanguagesForProblem(prob.id);

      const card = document.createElement("div");
      card.className = "problem-card";

      const difficultyClass = prob.difficulty.toLowerCase() === "easy" ? "easy" : "medium";
      const targetLang = currentLang === "all" ? "python" : currentLang;

      const langBadges = [
        { key: "python", label: "Python", icon: "🐍" },
        { key: "javascript", label: "JS", icon: "⚡" },
        { key: "java", label: "Java", icon: "☕" },
        { key: "cpp", label: "C++", icon: "⚙️" }
      ].map(l => {
        const isSolved = solvedLangs.includes(l.key);
        return `<span class="lang-icon-badge" title="${l.label}${isSolved ? ' (Solved)' : ''}">${l.icon} ${l.label}${isSolved ? ' ✓' : ''}</span>`;
      }).join(' ');

      card.innerHTML = `
        <div class="problem-card-top">
          <span class="category-tag">${prob.category}</span>
          <span class="badge-difficulty ${difficultyClass}">${prob.difficulty}</span>
        </div>
        <h3 class="problem-card-title">${prob.title}</h3>
        <p class="problem-card-desc">${prob.summary}</p>
        
        <div class="languages-supported">
          ${langBadges}
        </div>

        <div class="problem-card-footer">
          <span class="xp-indicator">⚡ +${prob.xp} XP</span>
          ${isDoneInTarget ? `<span class="card-status-badge">✓ Solved</span>` : ''}
          <a href="problem.html?id=${prob.id}&lang=${targetLang}" class="btn btn-secondary" style="font-size: 0.85rem; padding: 0.45rem 0.9rem;">
            ${isDoneInTarget ? 'Practice Again →' : 'Solve Quest →'}
          </a>
        </div>
      `;
      grid.appendChild(card);
    });
  }

  // Set up language tabs event listeners
  if (langTabsContainer) {
    langTabsContainer.querySelectorAll(".lang-tab").forEach(tab => {
      tab.addEventListener("click", () => {
        langTabsContainer.querySelectorAll(".lang-tab").forEach(t => t.classList.remove("active"));
        tab.classList.add("active");
        currentLang = tab.getAttribute("data-lang");
        updateHeroStats();
        renderCards();
      });
    });
  }

  // Set up search and filter listeners
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      searchQuery = e.target.value;
      renderCards();
    });
  }

  if (difficultyFilter) {
    difficultyFilter.addEventListener("change", (e) => {
      currentDifficulty = e.target.value;
      renderCards();
    });
  }

  renderCards();
}

// -----------------------------------------------------------------------------
// JavaScript Sandbox Test Runner (Isolated Web Worker)
// -----------------------------------------------------------------------------
function formatValueForDisplay(val) {
  if (val === undefined) return "undefined";
  if (val === null) return "null";
  if (typeof val === "string") return `"${val}"`;
  if (typeof val === "object") {
    try {
      return JSON.stringify(val);
    } catch (_) {
      return String(val);
    }
  }
  return String(val);
}

function escapeHtml(str) {
  if (typeof str !== "string") str = String(str);
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function deepEqualValues(a, b) {
  if (typeof a === "number" && typeof b === "number" && isNaN(a) && isNaN(b)) return true;
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return a === b;
  if (typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqualValues(a[i], b[i])) return false;
    }
    return true;
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (!keysB.includes(k) || !deepEqualValues(a[k], b[k])) return false;
  }
  return true;
}

/**
 * Safely executes JavaScript code inside an isolated Web Worker sandbox.
 * Returns a Promise that resolves to:
 * {
 *   workerStarted: boolean,
 *   success: boolean,
 *   allPassed: boolean,
 *   results: Array<{ status, expected, actual, error, duration }>,
 *   logs: string[],
 *   error?: string
 * }
 */
function runJavaScriptInWorker(code, entryPoint, testCases, timeoutMs = 2500) {
  return new Promise((resolve) => {
    // Check Web Worker support
    if (typeof Worker === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") {
      resolve({
        workerStarted: false,
        success: false,
        allPassed: false,
        error: "Web Workers are not supported in this browser environment.",
        logs: [],
        results: testCases.map(tc => ({
          status: "error",
          error: "Web Workers unsupported"
        }))
      });
      return;
    }

    const workerScript = `
      self.onmessage = function(e) {
      const { code, entryPoint, testCases } = e.data;
        const logs = [];

        // Intercept console.log inside the isolated worker thread
        console.log = function(...args) {
          logs.push(args.map(a => {
            if (typeof a === 'object') {
              try { return JSON.stringify(a); } catch (_) { return String(a); }
            }
            return String(a);
          }).join(' '));
        };

        try {
          // Validate compilation and entry point existence before running the test suite
          const factorySrc = code + '\\n return (typeof ' + entryPoint + ' === "function" ? ' + entryPoint + ' : null);';
          let initialCheckFn;
          try {
            initialCheckFn = new Function(factorySrc)();
          } catch (compErr) {
            self.postMessage({
              success: false,
              allPassed: false,
              error: compErr && compErr.message ? compErr.message : String(compErr),
              logs: logs,
              results: testCases.map(tc => ({
                status: "error",
                error: compErr && compErr.message ? compErr.message : String(compErr)
              }))
            });
            return;
          }

          if (!initialCheckFn) {
            self.postMessage({
              success: false,
              allPassed: false,
              error: "Function '" + entryPoint + "' was not found or is not defined.",
              logs: logs,
              results: testCases.map(tc => ({
                status: "failed",
                error: "Function '" + entryPoint + "' is not defined in your code."
              }))
            });
            return;
          }

          const results = [];
          let allPassed = true;

          for (let i = 0; i < testCases.length; i++) {
            const tc = testCases[i];
            const startTime = performance.now();
            try {
              // Create a fresh student-code execution instance for each test case
              // so top-level variables and closure state cannot leak between tests
              const freshFactory = new Function(factorySrc);
              const fn = freshFactory();

              if (!fn) {
                throw new Error("Function '" + entryPoint + "' is not defined.");
              }

              // Deep clone arguments so student code in-place mutations cannot alter test definitions
              const clonedArgs = typeof structuredClone === "function"
                ? structuredClone(tc.args || [])
                : JSON.parse(JSON.stringify(tc.args || []));

              const actual = fn.apply(null, clonedArgs);
              const duration = (performance.now() - startTime).toFixed(1);
              const passed = deepEqual(actual, tc.expectedValue);
              if (!passed) allPassed = false;
              results.push({
                status: passed ? "passed" : "failed",
                actual: actual,
                expected: tc.expectedValue,
                duration: duration
              });
            } catch (err) {
              allPassed = false;
              results.push({
                status: "error",
                error: err && err.message ? err.message : String(err),
                duration: (performance.now() - startTime).toFixed(1)
              });
            }
          }

          self.postMessage({
            success: true,
            allPassed: allPassed,
            results: results,
            logs: logs
          });
        } catch (err) {
          self.postMessage({
            success: false,
            allPassed: false,
            error: err && err.message ? err.message : String(err),
            logs: logs,
            results: testCases.map(tc => ({
              status: "error",
              error: err && err.message ? err.message : String(err)
            }))
          });
        }
      };

      function deepEqual(a, b) {
        if (typeof a === "number" && typeof b === "number" && isNaN(a) && isNaN(b)) return true;
        if (a === b) return true;
        if (typeof a !== typeof b) return false;
        if (a === null || b === null) return a === b;
        if (typeof a !== 'object') return false;
        if (Array.isArray(a) !== Array.isArray(b)) return false;
        if (Array.isArray(a)) {
          if (a.length !== b.length) return false;
          for (let i = 0; i < a.length; i++) {
            if (!deepEqual(a[i], b[i])) return false;
          }
          return true;
        }
        const keysA = Object.keys(a);
        const keysB = Object.keys(b);
        if (keysA.length !== keysB.length) return false;
        for (let k of keysA) {
          if (!keysB.includes(k) || !deepEqual(a[k], b[k])) return false;
        }
        return true;
      }
    `;

    let blob;
    let workerUrl;
    let worker;

    try {
      blob = new Blob([workerScript], { type: "application/javascript" });
      workerUrl = URL.createObjectURL(blob);
      worker = new Worker(workerUrl);
    } catch (err) {
      if (workerUrl) URL.revokeObjectURL(workerUrl);
      resolve({
        workerStarted: false,
        success: false,
        allPassed: false,
        error: "Secure Web Worker Sandbox could not start (" + (err.message || err) + "). Note: Some browsers restrict Web Workers over file:// URLs. Please run CodeQuest via a local web server (e.g. VS Code Live Server or 'npx serve') for secure execution.",
        logs: [],
        results: testCases.map(tc => ({
          status: "error",
          error: "Sandbox initialization error: Worker could not be started."
        }))
      });
      return;
    }

    let settled = false;
    const cleanup = () => {
      if (worker) {
        try { worker.terminate(); } catch (_) { }
      }
      if (workerUrl) {
        try { URL.revokeObjectURL(workerUrl); } catch (_) { }
      }
    };

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve({
          workerStarted: true,
          success: false,
          allPassed: false,
          error: `Execution timed out (${timeoutMs}ms). Check for infinite loops or heavy operations.`,
          logs: [],
          results: testCases.map(tc => ({
            status: "error",
            error: `Execution timed out (${timeoutMs}ms)`
          }))
        });
      }
    }, timeoutMs);

    worker.onmessage = function (e) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        cleanup();
        resolve({
          workerStarted: true,
          ...e.data
        });
      }
    };

    worker.onerror = function (e) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        cleanup();
        resolve({
          workerStarted: true,
          success: false,
          allPassed: false,
          error: e.message || "An uncaught runtime error occurred in the sandbox.",
          logs: [],
          results: testCases.map(tc => ({
            status: "error",
            error: e.message || "Sandbox runtime error"
          }))
        });
      }
    };

    // Send payload to worker
    worker.postMessage({
      code: code,
      entryPoint: entryPoint,
      testCases: testCases
    });
  });
}

// -----------------------------------------------------------------------------
// Python Sandbox Test Runner (Isolated Pyodide Web Worker)
// -----------------------------------------------------------------------------
let pythonWorkerInstance = null;
let pythonWorkerActiveRequest = null;

/**
 * Retrieves or lazily creates the singleton Python Web Worker instance.
 */
function getOrCreatePythonWorker() {
  if (pythonWorkerInstance) {
    return pythonWorkerInstance;
  }

  try {
    pythonWorkerInstance = new Worker("js/python-worker.js");
  } catch (err) {
    console.error("Failed to create Python Web Worker:", err);
    return null;
  }

  pythonWorkerInstance.onmessage = function (e) {
    const data = e.data || {};
    // Ignore standalone readiness probe messages
    if (data.type === "init_complete") {
      return;
    }
    // Route matching request
    if (pythonWorkerActiveRequest && data.id === pythonWorkerActiveRequest.id) {
      const { resolve, timer } = pythonWorkerActiveRequest;
      clearTimeout(timer);
      pythonWorkerActiveRequest = null;
      resolve(data);
    }
  };

  pythonWorkerInstance.onerror = function (e) {
    console.error("Python worker error event:", e);
    if (pythonWorkerActiveRequest) {
      const { resolve, timer, testCases } = pythonWorkerActiveRequest;
      clearTimeout(timer);
      pythonWorkerActiveRequest = null;
      terminatePythonWorker();
      resolve({
        workerStarted: true,
        success: false,
        allPassed: false,
        error: e.message || "An uncaught runtime error occurred in the Python sandbox worker.",
        logs: [],
        duration: "0.0",
        results: (testCases || []).map(tc => ({
          status: "error",
          error: e.message || "Python worker runtime error",
          expected: tc.expectedValue
        }))
      });
    } else {
      terminatePythonWorker();
    }
  };

  return pythonWorkerInstance;
}

/**
 * Terminates the active Python Web Worker and clears its state.
 */
function terminatePythonWorker() {
  if (pythonWorkerInstance) {
    try {
      pythonWorkerInstance.terminate();
    } catch (_) { }
    pythonWorkerInstance = null;
  }
}

// Ensure worker cleanup on page teardown
window.addEventListener("beforeunload", terminatePythonWorker);

/**
 * Triggers background pre-warming of the Pyodide runtime to reduce cold-start latency.
 */
function prewarmPythonWorker() {
  const worker = getOrCreatePythonWorker();
  if (worker && !pythonWorkerActiveRequest) {
    try {
      worker.postMessage({ type: "init" });
    } catch (_) { }
  }
}

/**
 * Safely executes Python 3 code inside the isolated Pyodide Web Worker sandbox.
 */
function runPythonInWorker(code, entryPoint, testCases, timeoutMs = 15000) {
  return new Promise((resolve) => {
    // Check Web Worker support
    if (typeof Worker === "undefined") {
      resolve({
        workerStarted: false,
        success: false,
        allPassed: false,
        error: "Web Workers are not supported in this browser environment.",
        logs: [],
        duration: "0.0",
        results: (testCases || []).map(tc => ({
          status: "error",
          error: "Web Workers unsupported",
          expected: tc.expectedValue
        }))
      });
      return;
    }

    // Abort and recreate if a request was already in flight
    if (pythonWorkerActiveRequest) {
      clearTimeout(pythonWorkerActiveRequest.timer);
      pythonWorkerActiveRequest.resolve({
        workerStarted: true,
        success: false,
        allPassed: false,
        error: "Execution superseded by a new test run.",
        logs: [],
        duration: "0.0",
        results: (pythonWorkerActiveRequest.testCases || []).map(tc => ({
          status: "error",
          error: "Superseded",
          expected: tc.expectedValue
        }))
      });
      pythonWorkerActiveRequest = null;
      terminatePythonWorker();
    }

    const worker = getOrCreatePythonWorker();
    if (!worker) {
      resolve({
        workerStarted: false,
        success: false,
        allPassed: false,
        error: "Python Web Worker Sandbox could not start. Note: Some browsers restrict Web Workers over file:// URLs. Please run CodeQuest via a local web server (e.g. VS Code Live Server or 'npx serve') for secure execution.",
        logs: [],
        duration: "0.0",
        results: (testCases || []).map(tc => ({
          status: "error",
          error: "Sandbox initialization error: Worker could not be started.",
          expected: tc.expectedValue
        }))
      });
      return;
    }

    const requestId = "py_" + Date.now() + "_" + Math.random().toString(36).substring(2, 7);

    const timer = setTimeout(() => {
      if (pythonWorkerActiveRequest && pythonWorkerActiveRequest.id === requestId) {
        pythonWorkerActiveRequest = null;
        terminatePythonWorker();
        resolve({
          workerStarted: true,
          success: false,
          allPassed: false,
          error: `Execution timed out (${timeoutMs}ms). Check for infinite loops or heavy operations.`,
          logs: [],
          duration: (timeoutMs / 1000).toFixed(1),
          results: (testCases || []).map(tc => ({
            status: "error",
            error: `Execution timed out (${timeoutMs}ms)`,
            expected: tc.expectedValue
          }))
        });
      }
    }, timeoutMs);

    pythonWorkerActiveRequest = {
      id: requestId,
      resolve: resolve,
      timer: timer,
      testCases: testCases
    };

    try {
      worker.postMessage({
        id: requestId,
        code: code,
        entryPoint: entryPoint,
        testCases: testCases
      });
    } catch (postErr) {
      clearTimeout(timer);
      pythonWorkerActiveRequest = null;
      terminatePythonWorker();
      resolve({
        workerStarted: false,
        success: false,
        allPassed: false,
        error: "Failed to dispatch payload to Python worker: " + (postErr.message || postErr),
        logs: [],
        duration: "0.0",
        results: (testCases || []).map(tc => ({
          status: "error",
          error: "PostMessage error",
          expected: tc.expectedValue
        }))
      });
    }
  });
}

// -----------------------------------------------------------------------------
// Java & C++ Remote Sandbox Test Runner (Codapi)
// -----------------------------------------------------------------------------
const CODAPI_EXEC_URL = "https://api.codapi.org/v1/exec";
const CODAPI_TIMEOUT_MS = 12000;
const CODAPI_RESULT_START = "__CODEQUEST_RESULT_START__";
const CODAPI_RESULT_END = "__CODEQUEST_RESULT_END__";

/**
 * Advances past a comment, string literal, or char literal starting at index `i`.
 * Returns the new index after the skipped token, or -1 if `src[i]` does not start one.
 */
function skipCommentOrLiteral(src, i, { allowTextBlocks = false, allowRawStrings = false } = {}) {
  const len = src.length;
  const ch = src[i];

  // Single-line comment //
  if (ch === "/" && src[i + 1] === "/") {
    let j = i + 2;
    while (j < len && src[j] !== "\n") j++;
    return j;
  }

  // Multi-line comment /* ... */
  if (ch === "/" && src[i + 1] === "*") {
    let j = i + 2;
    while (j < len && !(src[j] === "*" && src[j + 1] === "/")) j++;
    return Math.min(len, j + 2);
  }

  // Java text block """..."""
  if (allowTextBlocks && ch === '"' && src.slice(i, i + 3) === '"""') {
    let j = i + 3;
    while (j < len) {
      if (src[j] === "\\") {
        j += 2;
        continue;
      }
      if (src.slice(j, j + 3) === '"""') {
        return j + 3;
      }
      j++;
    }
    return len;
  }

  // C++ raw string literal R"delim(...)delim"
  if (allowRawStrings && ch === "R" && src[i + 1] === '"') {
    const openParen = src.indexOf("(", i + 2);
    if (openParen !== -1) {
      const delim = src.slice(i + 2, openParen);
      if (!/[\s()\\]/.test(delim)) {
        const endMarker = ")" + delim + '"';
        const endIdx = src.indexOf(endMarker, openParen + 1);
        return endIdx === -1 ? len : endIdx + endMarker.length;
      }
    }
  }

  // Standard string "..." or char '...'
  if (ch === '"' || ch === "'") {
    const quote = ch;
    let j = i + 1;
    while (j < len) {
      if (src[j] === "\\") {
        j += 2;
        continue;
      }
      if (src[j] === quote) {
        return j + 1;
      }
      if (src[j] === "\n") {
        return j + 1;
      }
      j++;
    }
    return len;
  }

  return -1;
}

/**
 * Prepares student Java code for single-file Codapi execution:
 * - Hoists top-level `import ...;` statements so they sit above the harness class.
 * - Strips any top-level `package ...;` statement.
 * - Removes `public` only from top-level type declarations (keeping Solution.main intact).
 */
function prepareJavaStudentCode(code) {
  const imports = [];
  const seenImports = new Set();
  const out = [];
  let i = 0;
  let depth = 0;
  const len = code.length;

  while (i < len) {
    const skipped = skipCommentOrLiteral(code, i, { allowTextBlocks: true });
    if (skipped !== -1) {
      out.push(code.slice(i, skipped));
      i = skipped;
      continue;
    }

    const ch = code[i];
    if (ch === "{") {
      depth++;
      out.push(ch);
      i++;
      continue;
    }
    if (ch === "}") {
      if (depth > 0) depth--;
      out.push(ch);
      i++;
      continue;
    }

    if (depth === 0 && /[a-zA-Z_]/.test(ch)) {
      const prev = i > 0 ? code[i - 1] : "";
      if (!/[a-zA-Z0-9_$]/.test(prev)) {
        // Match top-level package or import statements up to semicolon
        const stmtMatch = code.slice(i).match(/^(package|import)\b/);
        if (stmtMatch) {
          let j = i;
          while (j < len && code[j] !== ";") {
            const innerSkip = skipCommentOrLiteral(code, j, { allowTextBlocks: true });
            j = innerSkip !== -1 ? innerSkip : j + 1;
          }
          if (j < len && code[j] === ";") j++;
          const stmt = code.slice(i, j).trim();
          if (stmtMatch[1] === "import" && !seenImports.has(stmt)) {
            seenImports.add(stmt);
            imports.push(stmt);
          }
          i = j;
          continue;
        }

        // Strip `public` modifier from top-level class/interface/enum/record
        const pubMatch = code.slice(i).match(/^public\b(\s+(?:(?:final|abstract|sealed|non-sealed|static)\s+)*(?:class|interface|enum|record)\b)/);
        if (pubMatch) {
          i += "public".length;
          while (i < len && /\s/.test(code[i])) i++;
          continue;
        }
      }
    }

    out.push(ch);
    i++;
  }

  return {
    imports: imports,
    body: out.join("").trim()
  };
}

/**
 * Rewrites ONLY a top-level C++ `main` function declaration/definition identifier
 * to `__codequest_student_main` using brace-depth and literal/comment-aware scanning.
 * Leaves variables, strings, comments, #includes, and nested members untouched.
 */
function rewriteCppStudentMain(code) {
  const len = code.length;
  const spansToReplace = [];
  let i = 0;
  let depth = 0;
  let topTokens = [];

  function findMatchingParen(openIdx) {
    let k = openIdx + 1;
    let pDepth = 1;
    while (k < len && pDepth > 0) {
      const sk = skipCommentOrLiteral(code, k, { allowRawStrings: true });
      if (sk !== -1) {
        k = sk;
        continue;
      }
      if (code[k] === "(") pDepth++;
      else if (code[k] === ")") pDepth--;
      k++;
    }
    return pDepth === 0 ? k - 1 : -1;
  }

  while (i < len) {
    const skipped = skipCommentOrLiteral(code, i, { allowRawStrings: true });
    if (skipped !== -1) {
      i = skipped;
      continue;
    }

    const ch = code[i];

    // Skip preprocessor directives at line start (respecting `\` continuations)
    if (ch === "#") {
      while (i < len) {
        if (code[i] === "\\" && code[i + 1] === "\r" && code[i + 2] === "\n") {
          i += 3;
          continue;
        }
        if (code[i] === "\\" && code[i + 1] === "\n") {
          i += 2;
          continue;
        }
        if (code[i] === "\n") {
          i++;
          break;
        }
        i++;
      }
      topTokens = [];
      continue;
    }

    if (ch === "{") {
      depth++;
      topTokens = [];
      i++;
      continue;
    }
    if (ch === "}") {
      if (depth > 0) depth--;
      topTokens = [];
      i++;
      continue;
    }

    if (depth === 0) {
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (ch === ";") {
        topTokens = [];
        i++;
        continue;
      }
      if (/[a-zA-Z_]/.test(ch)) {
        let j = i + 1;
        while (j < len && /[a-zA-Z0-9_]/.test(code[j])) j++;
        const word = code.slice(i, j);

        if (word === "main" && topTokens.length > 0) {
          const prevTok = topTokens[topTokens.length - 1];
          const validReturnPrev = /^(int|signed|void|auto)$/.test(prevTok);
          if (validReturnPrev) {
            let k = j;
            while (k < len) {
              if (/\s/.test(code[k])) {
                k++;
                continue;
              }
              const sk = skipCommentOrLiteral(code, k, { allowRawStrings: true });
              if (sk !== -1) {
                k = sk;
                continue;
              }
              break;
            }
            if (code[k] === "(") {
              const closeParen = findMatchingParen(k);
              if (closeParen !== -1) {
                let m = closeParen + 1;
                while (m < len) {
                  if (/\s/.test(code[m])) {
                    m++;
                    continue;
                  }
                  const sk = skipCommentOrLiteral(code, m, { allowRawStrings: true });
                  if (sk !== -1) {
                    m = sk;
                    continue;
                  }
                  // Handle optional trailing return type `-> int` or qualifiers like `noexcept`
                  if (code[m] === "-" && code[m + 1] === ">") {
                    m += 2;
                    continue;
                  }
                  if (/[a-zA-Z0-9_:]/.test(code[m])) {
                    m++;
                    continue;
                  }
                  break;
                }
                if (code[m] === "{" || code[m] === ";") {
                  spansToReplace.push({ start: i, end: j });
                }
              }
            }
          }
        }

        topTokens.push(word);
        i = j;
        continue;
      }

      // Other punctuation at top level
      topTokens.push(ch);
    }

    i++;
  }

  if (spansToReplace.length === 0) {
    return code;
  }

  let result = "";
  let cursor = 0;
  for (const span of spansToReplace) {
    result += code.slice(cursor, span.start) + "__codequest_student_main";
    cursor = span.end;
  }
  result += code.slice(cursor);
  return result;
}

function escapeCLikeString(str) {
  return String(str)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t");
}

function toJavaLiteral(val, paramType) {
  switch (paramType) {
    case "String":
      return val === null || val === undefined ? "null" : `"${escapeCLikeString(val)}"`;
    case "int":
      return String(Math.trunc(Number(val)));
    case "long":
      return String(Math.trunc(Number(val))) + "L";
    case "double":
      return String(Number(val));
    case "boolean":
      return val ? "true" : "false";
    case "int[]": {
      const items = Array.isArray(val) ? val.map(v => Math.trunc(Number(v))).join(", ") : "";
      return `new int[]{${items}}`;
    }
    case "String[]": {
      const items = Array.isArray(val) ? val.map(v => `"${escapeCLikeString(v)}"`).join(", ") : "";
      return `new String[]{${items}}`;
    }
    case "List<String>": {
      const items = Array.isArray(val) ? val.map(v => `"${escapeCLikeString(v)}"`).join(", ") : "";
      return `java.util.Arrays.asList(${items})`;
    }
    case "List<Integer>": {
      const items = Array.isArray(val) ? val.map(v => Math.trunc(Number(v))).join(", ") : "";
      return `java.util.Arrays.asList(${items})`;
    }
    default:
      throw new Error(`Unsupported Java parameter type: ${paramType}`);
  }
}

function getJavaJsonSerializerCall(expr, returnType) {
  switch (returnType) {
    case "String":
      return `_cqJsonStr(${expr})`;
    case "int":
    case "long":
    case "double":
      return `String.valueOf(${expr})`;
    case "boolean":
      return `(${expr} ? "true" : "false")`;
    case "int[]":
      return `_cqJsonIntArray(${expr})`;
    case "String[]":
      return `_cqJsonStrArray(${expr})`;
    case "List<String>":
      return `_cqJsonStrList(${expr})`;
    case "List<Integer>":
      return `_cqJsonIntList(${expr})`;
    default:
      throw new Error(`Unsupported Java return type: ${returnType}`);
  }
}

function buildJavaTestHarness(studentCode, problem) {
  const prepared = prepareJavaStudentCode(studentCode);
  const className = problem.javaClass || "Solution";
  const methodName = problem.javaEntry;
  const paramTypes = problem.javaParams || [];
  const returnType = problem.javaReturnType;
  const testCases = problem.testCases || [];

  const defaultImports = ["import java.io.*;", "import java.util.*;", "import java.nio.charset.StandardCharsets;"];
  const mergedImports = [...defaultImports];
  for (const imp of prepared.imports) {
    if (!mergedImports.includes(imp)) mergedImports.push(imp);
  }

  const testBlocks = testCases.map((tc, idx) => {
    const args = tc.args || [];
    const argExprs = paramTypes.map((pType, argIdx) => toJavaLiteral(args[argIdx], pType));
    const callExpr = `${className}.${methodName}(${argExprs.join(", ")})`;
    const jsonCall = getJavaJsonSerializerCall("_actual", returnType);

    return `
      if (${idx} > 0) _resultsJson.append(",");
      {
        long _t0 = System.nanoTime();
        try {
          ${returnType} _actual = ${callExpr};
          double _ms = (System.nanoTime() - _t0) / 1_000_000.0;
          _resultsJson.append("{\\"status\\":\\"ok\\",\\"actual\\":").append(${jsonCall}).append(",\\"duration\\":\\"").append(String.format(java.util.Locale.US, "%.1f", _ms)).append("\\"}");
        } catch (Throwable _t) {
          double _ms = (System.nanoTime() - _t0) / 1_000_000.0;
          String _msg = _t.getClass().getSimpleName() + (_t.getMessage() != null ? ": " + _t.getMessage() : "");
          _resultsJson.append("{\\"status\\":\\"error\\",\\"error\\":").append(_cqJsonStr(_msg)).append(",\\"duration\\":\\"").append(String.format(java.util.Locale.US, "%.1f", _ms)).append("\\"}");
        }
      }`;
  }).join("\n");

  return `${mergedImports.join("\n")}

class _CodeQuestHarness {
  private static String _cqJsonStr(String s) {
    if (s == null) return "null";
    StringBuilder sb = new StringBuilder("\\"");
    for (int i = 0; i < s.length(); i++) {
      char c = s.charAt(i);
      if (c == '\\\\') sb.append("\\\\\\\\");
      else if (c == '"') sb.append("\\\\\\"");
      else if (c == '\\n') sb.append("\\\\n");
      else if (c == '\\r') sb.append("\\\\r");
      else if (c == '\\t') sb.append("\\\\t");
      else if (c < 0x20) sb.append(String.format("\\\\u%04x", (int) c));
      else sb.append(c);
    }
    sb.append("\\"");
    return sb.toString();
  }

  private static String _cqJsonIntArray(int[] arr) {
    if (arr == null) return "null";
    StringBuilder sb = new StringBuilder("[");
    for (int i = 0; i < arr.length; i++) {
      if (i > 0) sb.append(",");
      sb.append(arr[i]);
    }
    sb.append("]");
    return sb.toString();
  }

  private static String _cqJsonStrArray(String[] arr) {
    if (arr == null) return "null";
    StringBuilder sb = new StringBuilder("[");
    for (int i = 0; i < arr.length; i++) {
      if (i > 0) sb.append(",");
      sb.append(_cqJsonStr(arr[i]));
    }
    sb.append("]");
    return sb.toString();
  }

  private static String _cqJsonStrList(List<String> list) {
    if (list == null) return "null";
    StringBuilder sb = new StringBuilder("[");
    for (int i = 0; i < list.size(); i++) {
      if (i > 0) sb.append(",");
      sb.append(_cqJsonStr(list.get(i)));
    }
    sb.append("]");
    return sb.toString();
  }

  private static String _cqJsonIntList(List<Integer> list) {
    if (list == null) return "null";
    StringBuilder sb = new StringBuilder("[");
    for (int i = 0; i < list.size(); i++) {
      if (i > 0) sb.append(",");
      sb.append(list.get(i) == null ? "null" : String.valueOf(list.get(i)));
    }
    sb.append("]");
    return sb.toString();
  }

  public static void main(String[] args) {
    PrintStream _origOut = System.out;
    ByteArrayOutputStream _logBuf = new ByteArrayOutputStream();
    StringBuilder _resultsJson = new StringBuilder("[");
    try {
      System.setOut(new PrintStream(_logBuf, true, StandardCharsets.UTF_8));
${testBlocks}
    } finally {
      System.out.flush();
      System.setOut(_origOut);
    }
    _resultsJson.append("]");
    String _capturedLogs = _logBuf.toString(StandardCharsets.UTF_8);
    _origOut.println("${CODAPI_RESULT_START}");
    _origOut.println("{\\"logs\\":" + _cqJsonStr(_capturedLogs) + ",\\"results\\":" + _resultsJson.toString() + "}");
    _origOut.println("${CODAPI_RESULT_END}");
  }
}

${prepared.body}
`;
}

function toCppLiteral(val, paramType) {
  const normalized = paramType.replace(/^const\s+/, "").replace(/&$/, "").trim();
  switch (normalized) {
    case "std::string":
      return `std::string("${escapeCLikeString(val == null ? "" : val)}")`;
    case "int":
      return String(Math.trunc(Number(val)));
    case "long":
    case "long long":
      return String(Math.trunc(Number(val))) + "LL";
    case "double":
      return String(Number(val));
    case "bool":
      return val ? "true" : "false";
    case "std::vector<int>": {
      const items = Array.isArray(val) ? val.map(v => Math.trunc(Number(v))).join(", ") : "";
      return `std::vector<int>{${items}}`;
    }
    case "std::vector<std::string>": {
      const items = Array.isArray(val) ? val.map(v => `std::string("${escapeCLikeString(v)}")`).join(", ") : "";
      return `std::vector<std::string>{${items}}`;
    }
    default:
      throw new Error(`Unsupported C++ parameter type: ${paramType}`);
  }
}

function buildCppTestHarness(studentCode, problem) {
  const rewrittenStudent = rewriteCppStudentMain(studentCode);
  const funcName = problem.cppEntry;
  const paramTypes = problem.cppParams || [];
  const returnType = problem.cppReturnType;
  const testCases = problem.testCases || [];

  const testBlocks = testCases.map((tc, idx) => {
    const args = tc.args || [];
    const argExprs = paramTypes.map((pType, argIdx) => toCppLiteral(args[argIdx], pType));
    const callExpr = `${funcName}(${argExprs.join(", ")})`;

    return `
  if (${idx} > 0) _resultsJson << ",";
  {
    auto _t0 = std::chrono::steady_clock::now();
    try {
      ${returnType} _actual = ${callExpr};
      double _ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - _t0).count();
      _resultsJson << "{\\"status\\":\\"ok\\",\\"actual\\":" << _cqToJson(_actual) << ",\\"duration\\":\\"" << std::fixed << std::setprecision(1) << _ms << "\\"}";
    } catch (const std::exception& _e) {
      double _ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - _t0).count();
      _resultsJson << "{\\"status\\":\\"error\\",\\"error\\":" << _cqJsonStr(std::string(_e.what())) << ",\\"duration\\":\\"" << std::fixed << std::setprecision(1) << _ms << "\\"}";
    } catch (...) {
      double _ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - _t0).count();
      _resultsJson << "{\\"status\\":\\"error\\",\\"error\\":\\"Unknown C++ exception\\",\\"duration\\":\\"" << std::fixed << std::setprecision(1) << _ms << "\\"}";
    }
  }`;
  }).join("\n");

  return `${rewrittenStudent}

#include <iostream>
#include <string>
#include <vector>
#include <sstream>
#include <iomanip>
#include <chrono>
#include <exception>
#include <cstdio>

namespace _codequest_harness {
  inline std::string _cqJsonStr(const std::string& s) {
    std::string out = "\\"";
    for (unsigned char c : s) {
      if (c == '\\\\') out += "\\\\\\\\";
      else if (c == '"') out += "\\\\\\"";
      else if (c == '\\n') out += "\\\\n";
      else if (c == '\\r') out += "\\\\r";
      else if (c == '\\t') out += "\\\\t";
      else if (c < 0x20) {
        char buf[8];
        std::snprintf(buf, sizeof(buf), "\\\\u%04x", (unsigned int)c);
        out += buf;
      } else {
        out += static_cast<char>(c);
      }
    }
    out += "\\"";
    return out;
  }

  inline std::string _cqToJson(int v) { return std::to_string(v); }
  inline std::string _cqToJson(long long v) { return std::to_string(v); }
  inline std::string _cqToJson(double v) {
    std::ostringstream oss;
    oss << v;
    return oss.str();
  }
  inline std::string _cqToJson(bool v) { return v ? "true" : "false"; }
  inline std::string _cqToJson(const std::string& v) { return _cqJsonStr(v); }

  inline std::string _cqToJson(const std::vector<int>& vec) {
    std::ostringstream oss;
    oss << "[";
    for (size_t i = 0; i < vec.size(); ++i) {
      if (i > 0) oss << ",";
      oss << vec[i];
    }
    oss << "]";
    return oss.str();
  }

  inline std::string _cqToJson(const std::vector<std::string>& vec) {
    std::ostringstream oss;
    oss << "[";
    for (size_t i = 0; i < vec.size(); ++i) {
      if (i > 0) oss << ",";
      oss << _cqJsonStr(vec[i]);
    }
    oss << "]";
    return oss.str();
  }
}

int main() {
  using namespace _codequest_harness;
  std::ostringstream _logBuf;
  std::ostringstream _resultsJson;
  _resultsJson << "[";
  std::streambuf* _origCoutBuf = std::cout.rdbuf(_logBuf.rdbuf());
  try {
${testBlocks}
  } catch (...) {
    std::cout.rdbuf(_origCoutBuf);
    throw;
  }
  std::cout.flush();
  std::cout.rdbuf(_origCoutBuf);
  _resultsJson << "]";

  std::cout << "${CODAPI_RESULT_START}\\n";
  std::cout << "{\\"logs\\":" << _cqJsonStr(_logBuf.str()) << ",\\"results\\":" << _resultsJson.str() << "}\\n";
  std::cout << "${CODAPI_RESULT_END}\\n";
  return 0;
}
`;
}

function extractCodapiResultJson(stdout) {
  if (typeof stdout !== "string") return null;
  const startIdx = stdout.lastIndexOf(CODAPI_RESULT_START);
  if (startIdx === -1) return null;
  const afterStart = startIdx + CODAPI_RESULT_START.length;
  const endIdx = stdout.indexOf(CODAPI_RESULT_END, afterStart);
  if (endIdx === -1) return null;
  const rawJson = stdout.slice(afterStart, endIdx).trim();
  if (!rawJson) return null;
  return JSON.parse(rawJson);
}

/**
 * Compiles and executes Java or C++ solutions against all problem test cases via Codapi.
 */
async function runCompiledTestsInCodapi(lang, code, problem, timeoutMs = CODAPI_TIMEOUT_MS) {
  const testCases = (problem && problem.testCases) || [];
  const makeErrorEvaluation = (workerStarted, errorMsg) => ({
    workerStarted: workerStarted,
    success: false,
    allPassed: false,
    error: errorMsg,
    logs: [],
    duration: "0.0",
    results: testCases.map(tc => ({
      status: "error",
      error: errorMsg,
      expected: tc.expectedValue
    }))
  });

  if (testCases.length === 0) {
    return makeErrorEvaluation(false, "No test cases found to evaluate this quest.");
  }

  if (lang === "java" && (!problem.javaEntry || !problem.javaReturnType)) {
    return makeErrorEvaluation(false, "Java test metadata is missing for this quest.");
  }
  if (lang === "cpp" && (!problem.cppEntry || !problem.cppReturnType)) {
    return makeErrorEvaluation(false, "C++ test metadata is missing for this quest.");
  }

  let wrappedSource;
  try {
    wrappedSource = lang === "java"
      ? buildJavaTestHarness(code || "", problem)
      : buildCppTestHarness(code || "", problem);
  } catch (prepErr) {
    return makeErrorEvaluation(false, prepErr && prepErr.message ? prepErr.message : String(prepErr));
  }

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = setTimeout(() => {
    if (controller) controller.abort();
  }, timeoutMs);

  let response;
  try {
    response = await fetch(CODAPI_EXEC_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        sandbox: lang,
        command: "run",
        files: {
          "": wrappedSource
        }
      }),
      signal: controller ? controller.signal : undefined
    });
  } catch (netErr) {
    clearTimeout(timer);
    if (netErr && netErr.name === "AbortError") {
      return makeErrorEvaluation(
        false,
        `Execution timed out after ${Math.round(timeoutMs / 1000)} seconds. Check for infinite loops or slow network.`
      );
    }
    return makeErrorEvaluation(
      false,
      "Could not reach the remote compilation sandbox (network error or offline). Please check your connection and try again."
    );
  }
  clearTimeout(timer);

  if (response.status === 429) {
    return makeErrorEvaluation(
      false,
      "Remote execution rate limit reached (HTTP 429). Please wait a moment and try again."
    );
  }

  if (!response.ok) {
    let detail = "";
    try {
      detail = (await response.text()).trim();
    } catch (_) { }
    const suffix = detail ? ` (${detail.slice(0, 200)})` : "";
    return makeErrorEvaluation(
      false,
      `Remote execution service returned HTTP ${response.status}${suffix}.`
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch (_) {
    return makeErrorEvaluation(false, "Malformed JSON response received from remote execution service.");
  }

  if (!payload || typeof payload !== "object" || typeof payload.ok !== "boolean") {
    return makeErrorEvaluation(false, "Unexpected response structure from remote execution service.");
  }

  const totalDuration = typeof payload.duration === "number" ? payload.duration.toFixed(1) : "0.0";
  const stderrText = typeof payload.stderr === "string" ? payload.stderr.trim() : "";
  const stdoutText = typeof payload.stdout === "string" ? payload.stdout : "";

  if (!payload.ok) {
    const diag = stderrText || stdoutText.trim() || "Compilation or runtime execution failed.";
    return {
      workerStarted: true,
      success: false,
      allPassed: false,
      error: diag,
      logs: [],
      duration: totalDuration,
      results: testCases.map(tc => ({
        status: "error",
        error: diag.split("\n")[0] || "Compilation/Runtime Error",
        expected: tc.expectedValue
      }))
    };
  }

  let parsed;
  try {
    parsed = extractCodapiResultJson(stdoutText);
  } catch (_) {
    return makeErrorEvaluation(true, "Failed to parse test evaluation output from sandbox.");
  }

  if (!parsed || !Array.isArray(parsed.results) || parsed.results.length !== testCases.length) {
    const diag = stderrText || "Program exited before test evaluation completed.";
    return {
      workerStarted: true,
      success: false,
      allPassed: false,
      error: diag,
      logs: stdoutText ? stdoutText.trim().split("\n").slice(0, 200) : [],
      duration: totalDuration,
      results: testCases.map(tc => ({
        status: "error",
        error: diag,
        expected: tc.expectedValue
      }))
    };
  }

  const rawLogs = typeof parsed.logs === "string" && parsed.logs.length > 0
    ? parsed.logs.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n").slice(0, 200)
    : [];

  let allPassed = true;
  const mappedResults = testCases.map((tc, idx) => {
    const item = parsed.results[idx];
    if (!item || typeof item !== "object") {
      allPassed = false;
      return {
        status: "error",
        error: "Missing test result",
        expected: tc.expectedValue
      };
    }
    if (item.status === "error") {
      allPassed = false;
      return {
        status: "error",
        error: item.error || "Runtime error",
        expected: tc.expectedValue,
        duration: item.duration || "0.0"
      };
    }
    const passed = deepEqualValues(item.actual, tc.expectedValue);
    if (!passed) allPassed = false;
    return {
      status: passed ? "passed" : "failed",
      actual: item.actual,
      expected: tc.expectedValue,
      duration: item.duration || "0.0"
    };
  });

  if (mappedResults.length === 0) allPassed = false;

  return {
    workerStarted: true,
    success: true,
    allPassed: allPassed,
    results: mappedResults,
    logs: rawLogs,
    duration: totalDuration,
    error: stderrText || null
  };
}

// -----------------------------------------------------------------------------
// Problem Solver Page Controller (problem.html)
// -----------------------------------------------------------------------------
function initProblemPage() {
  const urlParams = new URLSearchParams(window.location.search);
  const problemId = urlParams.get("id") || "hello-world";
  let activeLang = urlParams.get("lang") || "python";

  const problem = getProblemById(problemId);
  const allProblems = getAllProblems();

  // Populate Dropdown selector
  const selector = document.getElementById("problem-select-dropdown");
  if (selector) {
    selector.innerHTML = "";
    allProblems.forEach(p => {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = `${p.title} (${p.difficulty})`;
      if (p.id === problem.id) opt.selected = true;
      selector.appendChild(opt);
    });
    selector.addEventListener("change", (e) => {
      window.location.href = `problem.html?id=${e.target.value}&lang=${activeLang}`;
    });
  }

  // Render Left Column Specs
  const titleEl = document.getElementById("problem-title");
  const diffBadge = document.getElementById("problem-diff-badge");
  const xpBadge = document.getElementById("problem-xp-badge");
  const categoryBadge = document.getElementById("problem-category-badge");
  const descEl = document.getElementById("problem-description");
  const sampleInputEl = document.getElementById("sample-input-code");
  const sampleOutputEl = document.getElementById("sample-output-code");
  const hintsContainer = document.getElementById("hints-accordion-group");
  const conceptsContainer = document.getElementById("concepts-tag-cloud");

  if (titleEl) titleEl.textContent = problem.title;
  if (diffBadge) {
    diffBadge.textContent = problem.difficulty;
    diffBadge.className = `badge-difficulty ${problem.difficulty.toLowerCase()}`;
  }
  if (xpBadge) xpBadge.textContent = `⚡ +${problem.xp} XP`;
  if (categoryBadge) categoryBadge.textContent = problem.category;

  // Convert basic markdown-like description lines to readable HTML
  if (descEl) {
    descEl.innerHTML = problem.description
      .replace(/### (.*?)\n/g, '<h3 style="margin-top: 1rem; margin-bottom: 0.4rem; color: #f8fafc; font-size: 1.05rem;">$1</h3>')
      .replace(/`([^`]+)`/g, '<code style="font-family: var(--font-mono); background: rgba(255,255,255,0.08); padding: 0.15rem 0.35rem; border-radius: 4px; color: #38bdf8;">$1</code>')
      .replace(/\n\n/g, '<br><br>');
  }

  if (sampleInputEl) sampleInputEl.textContent = problem.sampleInput;
  if (sampleOutputEl) sampleOutputEl.textContent = problem.sampleOutput;

  // Render Hints Accordion
  if (hintsContainer) {
    hintsContainer.innerHTML = "";
    problem.hints.forEach((hint, index) => {
      const accordion = document.createElement("div");
      accordion.className = "hint-accordion";
      accordion.innerHTML = `
        <div class="hint-summary" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? 'block' : 'none'">
          <span>💡 Hint ${index + 1}</span>
          <span style="font-size: 0.8rem; color: var(--text-dim);">Click to reveal</span>
        </div>
        <div class="hint-content" style="display: none;">
          ${hint}
        </div>
      `;
      hintsContainer.appendChild(accordion);
    });
  }

  // Render Concepts Cloud
  if (conceptsContainer && problem.concepts) {
    conceptsContainer.innerHTML = "";
    problem.concepts.forEach(concept => {
      const span = document.createElement("span");
      span.className = "concept-pill";
      span.textContent = concept;
      conceptsContainer.appendChild(span);
    });
  }

  // Code Editor Elements
  const codeEditor = document.getElementById("code-editor-textarea");
  const langTabs = document.querySelectorAll(".editor-lang-btn");
  const resetBtn = document.getElementById("reset-code-btn");
  const copyBtn = document.getElementById("copy-code-btn");
  const fontIncBtn = document.getElementById("font-increase-btn");
  const fontDecBtn = document.getElementById("font-decrease-btn");
  const runBtn = document.getElementById("run-tests-btn");
  const submitBtn = document.getElementById("submit-solution-btn");
  const consoleTabs = document.querySelectorAll(".console-tab");
  const testCasesView = document.getElementById("test-cases-view");
  const consoleLogsView = document.getElementById("console-logs-view");
  const explanationView = document.getElementById("explanation-view");

  let currentFontSize = 14;

  function loadCodeForLanguage(lang) {
    activeLang = lang;
    // Check if there is an existing draft, otherwise use starterCode
    const savedDraft = getDraft(problem.id, lang);
    const starter = (problem.starterCode && problem.starterCode[lang]) || `// Write your ${lang} code here\n`;
    if (codeEditor) {
      codeEditor.value = savedDraft || starter;
    }

    // Pre-warm Python Web Worker in background when Python is active
    if (lang === "python") {
      prewarmPythonWorker();
    }

    // Update active tab buttons
    langTabs.forEach(btn => {
      if (btn.getAttribute("data-lang") === lang) {
        btn.classList.add("active");
      } else {
        btn.classList.remove("active");
      }
    });

    // Update URL parameter without reload
    const newUrl = `${window.location.pathname}?id=${problem.id}&lang=${lang}`;
    window.history.replaceState({ path: newUrl }, '', newUrl);

    // Sync Submit button state
    if (submitBtn) {
      if (isProblemCompleted(problem.id, lang)) {
        submitBtn.innerHTML = `<span>✓ Completed</span>`;
        submitBtn.classList.remove("btn-primary");
        submitBtn.classList.add("btn-success");
      } else {
        submitBtn.innerHTML = `<span>🚀</span> Submit Solution`;
        submitBtn.classList.add("btn-primary");
        submitBtn.classList.remove("btn-success");
      }
    }
  }

  // Handle Tab Switching
  langTabs.forEach(btn => {
    btn.addEventListener("click", () => {
      // Save draft of current lang before switching
      if (codeEditor) {
        saveDraft(problem.id, activeLang, codeEditor.value);
      }
      const lang = btn.getAttribute("data-lang");
      loadCodeForLanguage(lang);
    });
  });

  // Enable Tab Key Indentation in Textarea
  if (codeEditor) {
    codeEditor.addEventListener("keydown", function (e) {
      if (e.key === "Tab") {
        e.preventDefault();
        const start = this.selectionStart;
        const end = this.selectionEnd;
        // Insert 4 spaces
        this.value = this.value.substring(0, start) + "    " + this.value.substring(end);
        this.selectionStart = this.selectionEnd = start + 4;
      }
    });

    // Auto save draft on change and reset submit button if previously completed
    codeEditor.addEventListener("input", function () {
      saveDraft(problem.id, activeLang, this.value);
      if (submitBtn && submitBtn.classList.contains("btn-success")) {
        submitBtn.innerHTML = `<span>🚀</span> Submit Solution`;
        submitBtn.classList.add("btn-primary");
        submitBtn.classList.remove("btn-success");
      }
    });
  }

  // Reset Code Button
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      if (confirm("Reset code back to original starter template?")) {
        const starter = (problem.starterCode && problem.starterCode[activeLang]) || "";
        if (codeEditor) codeEditor.value = starter;
        saveDraft(problem.id, activeLang, starter);
        showToast("Code reset to starter template.", "info");
      }
    });
  }

  // Copy Code Button
  if (copyBtn) {
    copyBtn.addEventListener("click", () => {
      if (codeEditor) {
        navigator.clipboard.writeText(codeEditor.value).then(() => {
          showToast("Code copied to clipboard!", "info");
        });
      }
    });
  }

  // Font Size Adjusters
  if (fontIncBtn) {
    fontIncBtn.addEventListener("click", () => {
      if (currentFontSize < 22) {
        currentFontSize += 2;
        if (codeEditor) codeEditor.style.fontSize = `${currentFontSize}px`;
      }
    });
  }

  if (fontDecBtn) {
    fontDecBtn.addEventListener("click", () => {
      if (currentFontSize > 12) {
        currentFontSize -= 2;
        if (codeEditor) codeEditor.style.fontSize = `${currentFontSize}px`;
      }
    });
  }

  // Console Tabs Switcher
  consoleTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      consoleTabs.forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      const target = tab.getAttribute("data-tab");

      if (testCasesView) testCasesView.style.display = target === "cases" ? "block" : "none";
      if (consoleLogsView) consoleLogsView.style.display = target === "logs" ? "block" : "none";
      if (explanationView) explanationView.style.display = target === "explanation" ? "block" : "none";
    });
  });

  // Render Initial Test Cases
  function renderTestCases(statusList = []) {
    if (!testCasesView) return;
    testCasesView.innerHTML = `
      <div class="test-cases-list">
        ${problem.testCases.map((tc, idx) => {
      const item = statusList[idx];
      const status = (typeof item === "object" && item !== null) ? item.status : (item || "pending");

      let statusPill = "";
      let errorDetails = "";

      if (status === "passed") {
        const dur = item && item.duration ? ` (${item.duration}ms)` : "";
        statusPill = `<span class="test-status-pill status-passed">✓ Passed${dur}</span>`;
      } else if (status === "failed") {
        statusPill = `<span class="test-status-pill status-failed">✗ Failed</span>`;
        if (item && item.expected !== undefined && item.actual !== undefined) {
          errorDetails = `
                <div class="test-case-error-msg">
                  <strong>Expected:</strong> <code>${escapeHtml(formatValueForDisplay(item.expected))}</code><br>
                  <strong>Received:</strong> <code>${escapeHtml(formatValueForDisplay(item.actual))}</code>
                </div>
              `;
        } else if (item && item.error) {
          errorDetails = `<div class="test-case-error-msg"><strong>Detail:</strong> ${escapeHtml(item.error)}</div>`;
        }
      } else if (status === "error") {
        statusPill = `<span class="test-status-pill status-error">⚠ Error</span>`;
        const errMsg = item && item.error ? item.error : "Runtime Error";
        errorDetails = `<div class="test-case-error-msg"><strong>Error:</strong> ${escapeHtml(errMsg)}</div>`;
      } else if (status === "running") {
        statusPill = `<span class="test-status-pill status-pending">⏳ Testing...</span>`;
      } else {
        statusPill = `<span class="test-status-pill status-pending">Pending</span>`;
      }

      return `
            <div class="test-case-row">
              <div class="test-case-info" style="flex: 1; padding-right: 1rem;">
                <span class="test-case-title">Test ${idx + 1}: ${tc.description}</span>
                <span class="test-case-io">Input: <code>${tc.input}</code> | Expected: <code>${tc.expected}</code></span>
                ${errorDetails}
              </div>
              <div style="flex-shrink: 0;">${statusPill}</div>
            </div>
          `;
    }).join('')}
      </div>
    `;
  }

  renderTestCases();

  // Populate Explanation Tab
  if (explanationView) {
    explanationView.innerHTML = `
      <div style="font-size: 0.9rem; color: #cbd5e1; line-height: 1.6;">
        <h4 style="color: #f8fafc; margin-bottom: 0.5rem;">Approach & Concept Walkthrough</h4>
        <p>This challenge exercises <strong>${problem.category}</strong>.</p>
        <p style="margin-top: 0.5rem;">Key steps to solve:</p>
        <ol style="margin-left: 1.25rem; margin-top: 0.25rem;">
          <li>Review the input data types and return requirements.</li>
          <li>Handle standard base conditions or empty boundary cases first.</li>
          <li>Apply the core transformation logic using clean, readable language syntax.</li>
          <li>Return the final result as expected by the test cases.</li>
        </ol>
      </div>
    `;
  }

  // Real Test Suite Runner for JavaScript
  async function runJavaScriptTestSuite() {
    const code = codeEditor ? codeEditor.value : "";
    const entryPoint = problem.jsEntry || "sayHello";

    // Switch to test cases view
    consoleTabs.forEach(t => t.classList.remove("active"));
    const testTab = document.querySelector('[data-tab="cases"]');
    if (testTab) testTab.classList.add("active");
    if (testCasesView) testCasesView.style.display = "block";
    if (consoleLogsView) consoleLogsView.style.display = "none";
    if (explanationView) explanationView.style.display = "none";

    renderTestCases(problem.testCases.map(() => "running"));

    const evaluation = await runJavaScriptInWorker(code, entryPoint, problem.testCases);
    renderTestCases(evaluation.results);

    // Update Console Logs Output
    if (consoleLogsView) {
      const now = new Date().toLocaleTimeString();
      let logLines = [];
      logLines.push(`[${now}] Target Environment: JAVASCRIPT (Isolated Web Worker Sandbox)`);
      logLines.push(`[${now}] Target Entry Function: ${entryPoint}()`);
      logLines.push(`[${now}] ----------------------------------------------------`);

      if (evaluation.logs && evaluation.logs.length > 0) {
        logLines.push(`[${now}] Student Console Output:`);
        evaluation.logs.forEach(l => logLines.push(`  > ${l}`));
        logLines.push(`[${now}] ----------------------------------------------------`);
      }

      if (evaluation.error && (!evaluation.results || evaluation.results.length === 0 || !evaluation.workerStarted)) {
        logLines.push(`[${now}] Sandbox Notice: ${evaluation.error}`);
      } else {
        evaluation.results.forEach((res, i) => {
          const desc = problem.testCases[i] ? problem.testCases[i].description : `Test ${i + 1}`;
          if (res.status === "passed") {
            logLines.push(`[${now}] Test ${i + 1} (${desc}): PASSED (${res.duration}ms)`);
          } else if (res.status === "failed") {
            logLines.push(`[${now}] Test ${i + 1} (${desc}): FAILED - Expected ${formatValueForDisplay(res.expected)}, Received ${formatValueForDisplay(res.actual)}`);
          } else {
            logLines.push(`[${now}] Test ${i + 1} (${desc}): ERROR - ${res.error || 'Execution failed'}`);
          }
        });
      }

      logLines.push(`[${now}] ----------------------------------------------------`);
      const passedCount = evaluation.results ? evaluation.results.filter(r => r.status === "passed").length : 0;
      const totalCount = problem.testCases.length;
      logLines.push(`[${now}] Status: ${passedCount}/${totalCount} test cases passed.`);

      if (evaluation.allPassed) {
        logLines.push(`[${now}] Success! Click "Submit Solution" to complete the quest and claim +${problem.xp} XP!`);
      } else {
        logLines.push(`[${now}] Keep going! Fix any failing tests or syntax issues and run tests again.`);
      }

      consoleLogsView.innerHTML = `<div class="console-logs-output">${escapeHtml(logLines.join('\n'))}</div>`;
    }

    return evaluation;
  }

  // Real Test Suite Runner for Python 3 (Pyodide Web Worker)
  async function runPythonTestSuite() {
    const code = codeEditor ? codeEditor.value : "";
    const entryPoint = problem.pythonEntry || "say_hello";

    // Switch to test cases view
    consoleTabs.forEach(t => t.classList.remove("active"));
    const testTab = document.querySelector('[data-tab="cases"]');
    if (testTab) testTab.classList.add("active");
    if (testCasesView) testCasesView.style.display = "block";
    if (consoleLogsView) consoleLogsView.style.display = "none";
    if (explanationView) explanationView.style.display = "none";

    renderTestCases((problem.testCases || []).map(() => "running"));

    const evaluation = await runPythonInWorker(code, entryPoint, problem.testCases || []);
    renderTestCases(evaluation.results);

    // Update Console Logs Output
    if (consoleLogsView) {
      const now = new Date().toLocaleTimeString();
      let logLines = [];
      logLines.push(`[${now}] Target Environment: PYTHON 3 (Pyodide WebAssembly Sandbox)`);
      logLines.push(`[${now}] Target Entry Function: ${entryPoint}()`);
      logLines.push(`[${now}] ----------------------------------------------------`);

      if (evaluation.logs && evaluation.logs.length > 0) {
        logLines.push(`[${now}] Student Console Output:`);
        evaluation.logs.forEach(l => logLines.push(`  > ${l}`));
        logLines.push(`[${now}] ----------------------------------------------------`);
      }

      if (evaluation.error && (!evaluation.results || evaluation.results.length === 0 || !evaluation.workerStarted || !evaluation.success)) {
        logLines.push(`[${now}] Python Diagnostic / Error:`);
        const errLines = String(evaluation.error).split('\n');
        errLines.forEach(el => logLines.push(`  ${el}`));
        logLines.push(`[${now}] ----------------------------------------------------`);
      }

      if (evaluation.results && evaluation.results.length > 0) {
        evaluation.results.forEach((res, i) => {
          const desc = problem.testCases[i] ? problem.testCases[i].description : `Test ${i + 1}`;
          if (res.status === "passed") {
            logLines.push(`[${now}] Test ${i + 1} (${desc}): PASSED (${res.duration}ms)`);
          } else if (res.status === "failed") {
            logLines.push(`[${now}] Test ${i + 1} (${desc}): FAILED - Expected ${formatValueForDisplay(res.expected)}, Received ${formatValueForDisplay(res.actual)}`);
          } else {
            logLines.push(`[${now}] Test ${i + 1} (${desc}): ERROR - ${res.error || 'Execution failed'}`);
          }
        });
      }

      logLines.push(`[${now}] ----------------------------------------------------`);
      const passedCount = evaluation.results ? evaluation.results.filter(r => r.status === "passed").length : 0;
      const totalCount = (problem.testCases || []).length;
      logLines.push(`[${now}] Status: ${passedCount}/${totalCount} test cases passed.`);

      if (evaluation.allPassed && totalCount > 0) {
        logLines.push(`[${now}] Success! Click "Submit Solution" to complete the quest and claim +${problem.xp} XP!`);
      } else {
        logLines.push(`[${now}] Keep going! Fix any failing tests or syntax issues and run tests again.`);
      }

      consoleLogsView.innerHTML = `<div class="console-logs-output">${escapeHtml(logLines.join('\n'))}</div>`;
    }

    return evaluation;
  }

  // Real Test Suite Runner for Java and C++ (Codapi Remote Sandbox)
  async function runCompiledTestSuite(lang) {
    const code = codeEditor ? codeEditor.value : "";
    const isJava = lang === "java";
    const entryPoint = isJava
      ? `${problem.javaClass || "Solution"}.${problem.javaEntry || "sayHello"}`
      : (problem.cppEntry || "sayHello");
    const envLabel = isJava
      ? "JAVA (Codapi OpenJDK Sandbox)"
      : "C++ (Codapi GCC/G++ Sandbox)";
    const langDisplay = isJava ? "Java" : "C++";

    // Switch to test cases view
    consoleTabs.forEach(t => t.classList.remove("active"));
    const testTab = document.querySelector('[data-tab="cases"]');
    if (testTab) testTab.classList.add("active");
    if (testCasesView) testCasesView.style.display = "block";
    if (consoleLogsView) consoleLogsView.style.display = "none";
    if (explanationView) explanationView.style.display = "none";

    renderTestCases((problem.testCases || []).map(() => "running"));

    const evaluation = await runCompiledTestsInCodapi(lang, code, problem);
    renderTestCases(evaluation.results);

    // Update Console Logs Output
    if (consoleLogsView) {
      const now = new Date().toLocaleTimeString();
      let logLines = [];
      logLines.push(`[${now}] Target Environment: ${envLabel}`);
      logLines.push(`[${now}] Target Entry Function: ${entryPoint}()`);
      logLines.push(`[${now}] ----------------------------------------------------`);

      if (evaluation.logs && evaluation.logs.length > 0) {
        logLines.push(`[${now}] Student Console Output:`);
        evaluation.logs.forEach(l => logLines.push(`  > ${l}`));
        logLines.push(`[${now}] ----------------------------------------------------`);
      }

      if (evaluation.error && (!evaluation.results || evaluation.results.length === 0 || !evaluation.workerStarted || !evaluation.success)) {
        logLines.push(`[${now}] ${langDisplay} Diagnostic / Error:`);
        const errLines = String(evaluation.error).split('\n');
        errLines.forEach(el => logLines.push(`  ${el}`));
        logLines.push(`[${now}] ----------------------------------------------------`);
      }

      if (evaluation.results && evaluation.results.length > 0 && evaluation.success) {
        evaluation.results.forEach((res, i) => {
          const desc = problem.testCases[i] ? problem.testCases[i].description : `Test ${i + 1}`;
          if (res.status === "passed") {
            logLines.push(`[${now}] Test ${i + 1} (${desc}): PASSED (${res.duration}ms)`);
          } else if (res.status === "failed") {
            logLines.push(`[${now}] Test ${i + 1} (${desc}): FAILED - Expected ${formatValueForDisplay(res.expected)}, Received ${formatValueForDisplay(res.actual)}`);
          } else {
            logLines.push(`[${now}] Test ${i + 1} (${desc}): ERROR - ${res.error || 'Execution failed'}`);
          }
        });
      }

      logLines.push(`[${now}] ----------------------------------------------------`);
      const passedCount = evaluation.results ? evaluation.results.filter(r => r.status === "passed").length : 0;
      const totalCount = (problem.testCases || []).length;
      logLines.push(`[${now}] Status: ${passedCount}/${totalCount} test cases passed.`);

      if (evaluation.allPassed && totalCount > 0) {
        logLines.push(`[${now}] Success! Click "Submit Solution" to complete the quest and claim +${problem.xp} XP!`);
      } else {
        logLines.push(`[${now}] Keep going! Fix any failing tests or compiler errors and run tests again.`);
      }

      consoleLogsView.innerHTML = `<div class="console-logs-output">${escapeHtml(logLines.join('\n'))}</div>`;
    }

    return evaluation;
  }

  // Run Test Cases Action
  if (runBtn) {
    runBtn.addEventListener("click", async () => {
      if (activeLang === "javascript") {
        runBtn.disabled = true;
        const originalText = runBtn.innerHTML;
        runBtn.innerHTML = `<span>⏳</span> Running...`;

        try {
          const evaluation = await runJavaScriptTestSuite();
          if (evaluation.allPassed) {
            showToast("All test cases passed! Ready to submit.", "success");
          } else if (evaluation.workerStarted === false) {
            showToast(evaluation.error || "Sandbox could not be started.", "info");
          } else {
            showToast("Some test cases failed. Review the results below.", "info");
          }
        } finally {
          runBtn.disabled = false;
          runBtn.innerHTML = originalText;
        }
      } else if (activeLang === "python") {
        runBtn.disabled = true;
        const originalText = runBtn.innerHTML;
        runBtn.innerHTML = `<span>⏳</span> Running...`;

        try {
          const evaluation = await runPythonTestSuite();
          if (evaluation.allPassed) {
            showToast("All test cases passed! Ready to submit.", "success");
          } else if (evaluation.workerStarted === false) {
            showToast(evaluation.error || "Python runtime could not be started.", "info");
          } else {
            showToast("Some test cases failed. Review the results below.", "info");
          }
        } finally {
          runBtn.disabled = false;
          runBtn.innerHTML = originalText;
        }
      } else if (activeLang === "java" || activeLang === "cpp") {
        runBtn.disabled = true;
        const originalText = runBtn.innerHTML;
        runBtn.innerHTML = `<span>⏳</span> Compiling...`;

        try {
          const evaluation = await runCompiledTestSuite(activeLang);
          if (evaluation.allPassed) {
            showToast("All test cases passed! Ready to submit.", "success");
          } else if (evaluation.workerStarted === false) {
            showToast(evaluation.error || "Remote execution sandbox unavailable.", "info");
          } else if (!evaluation.success) {
            showToast("Compilation or runtime error. Check Terminal Output.", "info");
          } else {
            showToast("Some test cases failed. Review the results below.", "info");
          }
        } finally {
          runBtn.disabled = false;
          runBtn.innerHTML = originalText;
        }
      }
    });
  }

  // Submit Solution Action
  if (submitBtn) {
    submitBtn.addEventListener("click", async () => {
      if (activeLang === "javascript") {
        submitBtn.disabled = true;
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = `<span>⏳</span> Verifying...`;

        let evaluation;
        try {
          evaluation = await runJavaScriptTestSuite();
        } finally {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalText;
        }

        // Strictly enforce: ONLY award XP and complete when ALL genuine tests pass!
        if (!evaluation || !evaluation.allPassed) {
          showToast("❌ All test cases must pass before submitting!", "info");
          return;
        }

        const isNew = markProblemCompleted(problem.id, "javascript", problem.xp);

        if (isNew) {
          showToast(`🎉 Quest Completed in JavaScript! You earned +${problem.xp} XP!`, "success");
        } else {
          showToast(`⭐ JavaScript solution updated in your learning record!`, "info");
        }

        submitBtn.innerHTML = `<span>✓ Completed</span>`;
        submitBtn.classList.remove("btn-primary");
        submitBtn.classList.add("btn-success");

        const currentIndex = allProblems.findIndex(p => p.id === problem.id);
        const nextProblem = allProblems[currentIndex + 1];

        if (nextProblem) {
          setTimeout(() => {
            if (confirm(`Great job solving "${problem.title}"! Would you like to advance to the next quest: "${nextProblem.title}"?`)) {
              window.location.href = `problem.html?id=${nextProblem.id}&lang=${activeLang}`;
            }
          }, 1200);
        }
      } else if (activeLang === "python") {
        submitBtn.disabled = true;
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = `<span>⏳</span> Verifying...`;

        let evaluation;
        try {
          evaluation = await runPythonTestSuite();
        } finally {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalText;
        }

        // Strictly enforce: ONLY award XP and complete when ALL genuine tests pass!
        if (!evaluation || !evaluation.allPassed || !problem.testCases || problem.testCases.length === 0) {
          if (!problem.testCases || problem.testCases.length === 0) {
            showToast("❌ No test cases found to evaluate this quest.", "info");
          } else {
            showToast("❌ All test cases must pass before submitting!", "info");
          }
          return;
        }

        const isNew = markProblemCompleted(problem.id, "python", problem.xp);

        if (isNew) {
          showToast(`🎉 Quest Completed in Python! You earned +${problem.xp} XP!`, "success");
        } else {
          showToast(`⭐ Python solution updated in your learning record!`, "info");
        }

        submitBtn.innerHTML = `<span>✓ Completed</span>`;
        submitBtn.classList.remove("btn-primary");
        submitBtn.classList.add("btn-success");

        const currentIndex = allProblems.findIndex(p => p.id === problem.id);
        const nextProblem = allProblems[currentIndex + 1];

        if (nextProblem) {
          setTimeout(() => {
            if (confirm(`Great job solving "${problem.title}"! Would you like to advance to the next quest: "${nextProblem.title}"?`)) {
              window.location.href = `problem.html?id=${nextProblem.id}&lang=${activeLang}`;
            }
          }, 1200);
        }
      } else if (activeLang === "java" || activeLang === "cpp") {
        submitBtn.disabled = true;
        const originalText = submitBtn.innerHTML;
        submitBtn.innerHTML = `<span>⏳</span> Verifying...`;

        let evaluation;
        try {
          evaluation = await runCompiledTestSuite(activeLang);
        } finally {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalText;
        }

        // Strictly enforce: ONLY award XP and complete when ALL genuine tests pass!
        if (!evaluation || !evaluation.allPassed || !problem.testCases || problem.testCases.length === 0) {
          if (!problem.testCases || problem.testCases.length === 0) {
            showToast("❌ No test cases found to evaluate this quest.", "info");
          } else if (evaluation && evaluation.workerStarted === false) {
            showToast(evaluation.error || "❌ Remote execution unavailable. XP not awarded.", "info");
          } else {
            showToast("❌ All test cases must pass before submitting!", "info");
          }
          return;
        }

        const isNew = markProblemCompleted(problem.id, activeLang, problem.xp);
        const langDisplay = activeLang === "cpp" ? "C++" : "Java";

        if (isNew) {
          showToast(`🎉 Quest Completed in ${langDisplay}! You earned +${problem.xp} XP!`, "success");
        } else {
          showToast(`⭐ ${langDisplay} solution updated in your learning record!`, "info");
        }

        submitBtn.innerHTML = `<span>✓ Completed</span>`;
        submitBtn.classList.remove("btn-primary");
        submitBtn.classList.add("btn-success");

        const currentIndex = allProblems.findIndex(p => p.id === problem.id);
        const nextProblem = allProblems[currentIndex + 1];

        if (nextProblem) {
          setTimeout(() => {
            if (confirm(`Great job solving "${problem.title}"! Would you like to advance to the next quest: "${nextProblem.title}"?`)) {
              window.location.href = `problem.html?id=${nextProblem.id}&lang=${activeLang}`;
            }
          }, 1200);
        }
      }
    });
  }

  // Initialize with current language
  loadCodeForLanguage(activeLang);
}

// -----------------------------------------------------------------------------
// Progress Page Controller (progress.html)
// -----------------------------------------------------------------------------
function initProgressPage() {
  const studentData = getStudentData();
  const allProblems = getAllProblems();

  const totalXP = getTotalXP();
  const uniqueSolved = getUniqueCompletedCount();
  const totalCompletions = getTotalCompletedCount();
  const totalCount = allProblems.length;
  const totalMilestones = totalCount * 4; // 8 problems * 4 languages = 32 milestones
  const completionPct = Math.min(100, Math.round((totalCompletions / totalMilestones) * 100));
  const rank = getStudentRank(totalXP);

  // Update Hero Metrics
  const heroRankTitle = document.getElementById("profile-rank-title");
  const heroRankIcon = document.getElementById("profile-avatar-icon");
  const statXPVal = document.getElementById("metric-total-xp");
  const statSolvedVal = document.getElementById("metric-solved-count");
  const statRateVal = document.getElementById("metric-completion-rate");

  if (heroRankTitle) heroRankTitle.textContent = rank.title;
  if (heroRankIcon) heroRankIcon.textContent = rank.icon;
  if (statXPVal) statXPVal.textContent = totalXP;
  if (statSolvedVal) statSolvedVal.textContent = `${uniqueSolved} / ${totalCount}`;
  if (statRateVal) statRateVal.textContent = `${completionPct}%`;

  // Language Breakdown Progress
  const langGrid = document.getElementById("languages-progress-grid");
  if (langGrid) {
    langGrid.innerHTML = "";
    const languages = getAvailableLanguages();

    languages.forEach(lang => {
      // Count problems solved in this specific language
      const count = getLanguageCompletedCount(lang.key);
      const langPct = Math.min(100, Math.round((count / totalCount) * 100));

      const card = document.createElement("div");
      card.className = "lang-progress-card";
      card.innerHTML = `
        <div class="lang-progress-header">
          <span class="lang-name-icon">${lang.icon} ${lang.label}</span>
          <span style="font-weight: 700; color: #38bdf8;">${count} / ${totalCount} Solved</span>
        </div>
        <div class="progress-bar-bg">
          <div class="progress-bar-fill" style="width: ${langPct}%"></div>
        </div>
        <div class="progress-stats-txt">
          <span>${langPct}% mastered</span>
          <a href="problem.html?lang=${lang.key}" style="color: #818cf8; font-weight: 600;">Practice →</a>
        </div>
      `;
      langGrid.appendChild(card);
    });
  }

  // Render Achievements
  const achievementsGrid = document.getElementById("achievements-grid");
  if (achievementsGrid) {
    const distinctLanguages = new Set();
    for (const item of Object.values(studentData.completed || {})) {
      if (item && item.language) distinctLanguages.add(item.language);
    }

    const achievements = [
      {
        id: "first-step",
        title: "First Code Quest",
        desc: "Solve your very first programming challenge",
        icon: "🌱",
        unlocked: uniqueSolved >= 1
      },
      {
        id: "three-quests",
        title: "Problem Solver",
        desc: "Successfully complete 3 coding quests",
        icon: "⚡",
        unlocked: uniqueSolved >= 3
      },
      {
        id: "century-xp",
        title: "Century Club",
        desc: "Accumulate 100 or more total XP",
        icon: "💯",
        unlocked: totalXP >= 100
      },
      {
        id: "polyglot",
        title: "Language Explorer",
        desc: "Complete challenges in multiple programming languages",
        icon: "🌐",
        unlocked: distinctLanguages.size >= 2
      },
      {
        id: "perfectionist",
        title: "Master Adventurer",
        desc: "Complete 6 or more coding quests",
        icon: "🏆",
        unlocked: uniqueSolved >= 6
      }
    ];

    achievementsGrid.innerHTML = achievements.map(ach => `
      <div class="achievement-card ${ach.unlocked ? 'unlocked' : 'locked'}">
        <div class="achievement-icon">${ach.icon}</div>
        <div class="achievement-title">${ach.title}</div>
        <div class="achievement-desc">${ach.desc}</div>
        <div style="font-size: 0.72rem; font-weight: 700; color: ${ach.unlocked ? '#34d399' : 'var(--text-dim)'}; margin-top: 0.3rem;">
          ${ach.unlocked ? '✓ UNLOCKED' : '🔒 LOCKED'}
        </div>
      </div>
    `).join('');
  }

  // Render History Table
  const historyTableBody = document.getElementById("history-table-body");
  const emptyState = document.getElementById("history-empty-state");

  if (historyTableBody) {
    const completedList = Object.values(studentData.completed || {});
    if (completedList.length === 0) {
      if (emptyState) emptyState.style.display = "block";
    } else {
      if (emptyState) emptyState.style.display = "none";
      historyTableBody.innerHTML = completedList.map(info => {
        const prob = getProblemById(info.problemId);
        const langObj = getAvailableLanguages().find(l => l.key === info.language) || { label: info.language, icon: "💻" };
        return `
          <tr>
            <td style="font-weight: 600; color: #ffffff;">
              <a href="problem.html?id=${prob.id}&lang=${info.language}" style="color: #38bdf8;">${prob.title}</a>
            </td>
            <td>
              <span class="category-tag">${prob.category}</span>
            </td>
            <td>
              <span class="lang-icon-badge">${langObj.icon} ${langObj.label}</span>
            </td>
            <td style="color: #fbbf24; font-weight: 700;">+${info.xp} XP</td>
            <td style="color: var(--text-muted); font-size: 0.85rem;">${info.completedAt}</td>
            <td>
              <a href="problem.html?id=${prob.id}&lang=${info.language}" class="btn btn-secondary" style="font-size: 0.78rem; padding: 0.25rem 0.6rem;">Review →</a>
            </td>
          </tr>
        `;
      }).join('');
    }
  }

  // Reset Progress Button
  const resetBtn = document.getElementById("reset-all-progress-btn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      if (confirm("Are you sure you want to reset all your progress, XP, and solved quests? This action cannot be undone.")) {
        resetAllStudentData();
        showToast("Progress has been reset.", "info");
        setTimeout(() => window.location.reload(), 400);
      }
    });
  }
}

// -----------------------------------------------------------------------------
// Global Page Bootstrap
// -----------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
  updateNavXPBadge();

  // Page detection
  const path = window.location.pathname.toLowerCase();
  if (path.includes("problem.html")) {
    initProblemPage();
  } else if (path.includes("progress.html")) {
    initProgressPage();
  } else {
    // Defaults to home page
    initHomePage();
  }
});
