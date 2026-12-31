import http from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const files = new Map(Object.entries({
    "index.html": "text/html", "style.css": "text/css",
    "script.js": "text/javascript", "config.js": "text/javascript",
    "analyzer.js": "text/javascript", "sample-resume.pdf": "application/pdf"
}));

export function createServer({ apiKey, agentId, request = fetch } = {}) {
    const enabled = Boolean(apiKey && agentId);
    return http.createServer(async (req, res) => {
        const fail = status => res.writeHead(status).end();
        const host = "127.0.0.1:" + req.socket.localPort;
        if (req.headers.host !== host) return fail(403);
        res.setHeader("Cache-Control", "no-store");
        try {
            if (enabled && req.method === "POST" && req.url === "/api/chat") {
                if (req.headers.origin !== "http://" + host ||
                    req.headers["content-type"] !== "application/json") return fail(403);
                let body = "";
                req.setEncoding("utf8");
                for await (const chunk of req) {
                    body += chunk;
                    if (body.length > 200000) return fail(413);
                }
                let input;
                try { input = JSON.parse(body); } catch { return fail(400); }
                if (typeof input?.message !== "string" || typeof input.session_id !== "string") return fail(400);
                const { session_id, message } = input;
                const upstream = await request("https://agent-prod.studio.lyzr.ai/v3/inference/chat/", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", "x-api-key": apiKey },
                    body: JSON.stringify({ user_id: session_id, agent_id: agentId, session_id, message }),
                    signal: AbortSignal.timeout(85000)
                });
                if (!upstream.ok) return fail(502);
                const result = await upstream.json();
                res.writeHead(200, { "Content-Type": "application/json" });
                return res.end(JSON.stringify(result));
            }
            const file = req.url === "/" ? "index.html" : req.url.slice(1);
            if (req.method !== "GET" || !files.has(file)) return fail(404);
            const content = enabled && file === "config.js"
                ? "const AI_ENABLED = true;"
                : await readFile(new URL(file, import.meta.url));
            res.writeHead(200, { "Content-Type": files.get(file) });
            res.end(content);
        } catch {
            fail(502);
        }
    });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    createServer({ apiKey: process.env.LYZR_API_KEY, agentId: process.env.LYZR_AGENT_ID })
        .listen(8080, "127.0.0.1", () => console.log("http://127.0.0.1:8080"));
}
