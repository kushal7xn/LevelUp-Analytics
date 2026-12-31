import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import vm from "node:vm";
import { createServer } from "./server.mjs";

const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
server.unref();
const BASE = "http://127.0.0.1:" + server.address().port;
let passed = 0;
let failed = 0;

function assert(name, condition) {
  if (condition) {
    console.log(`PASS: ${name}`);
    passed++;
  } else {
    console.log(`FAIL: ${name}`);
    failed++;
  }
}

function fetchText(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: data }));
    }).on("error", reject);
  });
}

// --- Static asset tests ---
console.log("=== Static Assets ===");
const indexRes = await fetchText(`${BASE}/index.html`);
const scriptRes = await fetchText(`${BASE}/script.js`);
const analyzerRes = await fetchText(`${BASE}/analyzer.js`);
const configRes = await fetchText(`${BASE}/config.js`);

assert("index.html → 200", indexRes.status === 200);
assert("script.js → 200", scriptRes.status === 200);
assert("analyzer.js → 200", analyzerRes.status === 200);
assert("config.js → 200", configRes.status === 200);
assert("index loads analyzer.js", indexRes.body.includes("analyzer.js"));
assert("index loads mammoth.js", indexRes.body.includes("mammoth"));
assert("index sets pdf.js worker", indexRes.body.includes("pdf.worker.min.js"));

// --- Local analyzer logic (evaluated from file) ---
console.log("\n=== Local Analyzer Logic ===");
// Load classic scripts into one global scope just like index.html.
const element = {
  addEventListener() {}, appendChild() {}, remove() {},
  closest() { return this; }, classList: { add() {} }
};
const analyzer = vm.createContext({
  window: {}, document: { getElementById: () => element, querySelector: () => element },
  Option: class {}
});
for (const source of [configRes, analyzerRes, scriptRes]) vm.runInContext(source.body, analyzer);

const resumeText = `
John Doe - Software Developer
Skills: JavaScript, React, Node.js, HTML, CSS, Git, REST APIs, SQL
Experience: 3 years building web applications with React and Express.
`;

const result = await analyzer.analyzeSkillGap("Senior Full Stack Developer", resumeText);

assert("returns readiness_score", typeof result.readiness_score === "number");
assert("readiness_score in range 0-100", result.readiness_score >= 0 && result.readiness_score <= 100);
assert("six of fifteen skills match", result.readiness_score === 40);
assert("matched_skills is array", Array.isArray(result.matched_skills));
assert("matched JavaScript", result.matched_skills.includes("JavaScript"));
assert("matched React", result.matched_skills.includes("React"));
assert("missing_skills is array", Array.isArray(result.missing_skills));
assert("has missing skills when gaps exist", result.missing_skills.length > 0);
assert("learning_path matches missing count", result.learning_path.length === result.missing_skills.length);
assert("github_recommendations populated", result.github_recommendations.length > 0);

const dataScience = analyzer.analyzeSkillGapLocally(resumeText, "Data Scientist");
assert("data scientist role detects ML gap", dataScience.missing_skills.includes("Machine Learning"));

// --- Response parser logic ---
console.log("\n=== Lyzr Response Parser ===");

assert("R is a standalone skill", !analyzer.resumeContainsSkill("React", "R"));
assert("Git is distinct from digital", !analyzer.resumeContainsSkill("digital", "Git"));
const { parseAgentResponse } = analyzer;

const directJson = parseAgentResponse({
  readiness_score: 80,
  matched_skills: ["Python"],
  missing_skills: ["Docker"],
  learning_path: ["Learn Docker"],
  github_recommendations: ["Containerize an app"]
});
assert("parses direct JSON payload", directJson.readiness_score === 80);

const nestedResponse = parseAgentResponse({
  response: JSON.stringify({
    readiness_score: 65,
    matched_skills: ["Git"],
    missing_skills: ["Kubernetes"],
    learning_path: ["Study K8s"],
    github_recommendations: ["Deploy with K8s"]
  })
});
assert("parses nested response string", nestedResponse.readiness_score === 65);

const markdownResponse = parseAgentResponse({
  response: 'Here is the analysis:\n```json\n{"readiness_score": 70, "matched_skills": ["SQL"], "missing_skills": ["AWS"], "learning_path": ["Learn AWS"], "github_recommendations": ["S3 project"]}\n```'
});
assert("parses markdown JSON block", markdownResponse.readiness_score === 70);

// Exercise the optional server without external requests or real credentials.
const ai = createServer({
  apiKey: "test-only", agentId: "demo",
  request: async (_, options) => {
    const body = JSON.parse(options.body);
    assert("server sets agent and API key", body.agent_id === "demo" && options.headers["x-api-key"] === "test-only");
    return Response.json({ readiness_score: 87 });
  }
});
await new Promise(resolve => ai.listen(0, "127.0.0.1", resolve));
ai.unref();
const origin = "http://127.0.0.1:" + ai.address().port;
const config = await fetchText(origin + "/config.js");
assert("browser gets mode only", config.body === "const AI_ENABLED = true;");
const post = source => fetch(origin + "/api/chat", {
  method: "POST", headers: { Origin: source, "Content-Type": "application/json" },
  body: JSON.stringify({ session_id: "demo", message: "test" })
});
assert("rejects cross-origin POST", (await post("https://example.org")).status === 403);
assert("returns agent result", (await (await post(origin)).json()).readiness_score === 87);
ai.close();

const offline = vm.createContext({
  window: {}, document: { querySelector: () => element, getElementById: () => ({ ...element, value: "" }) },
  Option: class {}, crypto, AbortSignal, fetch: async () => new Response(null, { status: 503 })
});
for (const source of [config, analyzerRes, scriptRes]) vm.runInContext(source.body, offline);
const fallback = await offline.analyzeSkillGap("Frontend Developer", resumeText);
assert("agent failure falls back with notice", fallback.readiness_score === 55 && fallback.areta_message.includes("AI unavailable"));

// --- Sample PDF exists ---
console.log("\n=== Sample Resume ===");
const pdfPath = path.join(__dirname, "sample-resume.pdf");
assert("sample-resume.pdf exists", fs.existsSync(pdfPath));
assert("sample-resume.pdf has content", fs.statSync(pdfPath).size > 500);

console.log(`\n=== Summary: ${passed} passed, ${failed} failed ===`);
process.exit(failed > 0 ? 1 : 0);
