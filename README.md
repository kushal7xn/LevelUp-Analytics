# LevelUp Analytics

[Open the resume analyzer](https://kushal7xn.github.io/LevelUp-Analytics/). Upload a text-based PDF or DOCX, choose a suggested role, and run the analysis. Try [the sample resume](sample-resume.pdf) with Frontend Developer for a 55% match.

On GitHub Pages the resume stays in your browser. The page loads PDF.js, Mammoth and fonts from external services, so it needs internet access. Scanned documents need OCR first.

The six role profiles cover full stack, frontend, backend, data science, DevOps and product management. Readiness counts matching keywords across required and optional skills equally. The ATS estimate checks common headings and keywords. Neither score predicts a hiring decision.

## Run locally

With Node.js 22 or later, run the following commands from the repository directory. No package installation is needed.

~~~sh
node test.mjs
node server.mjs
~~~

Open http://127.0.0.1:8080/ and stop the server with Ctrl+C. Tests use a temporary server and simulated AI responses.

## Optional Lyzr analysis and Areta chat

For private use on your own machine, set LYZR_API_KEY and LYZR_AGENT_ID in the server environment before starting Node. Use a new key and keep it out of browser files and Git. The local server binds only to loopback. GitHub Pages cannot run this server.

In AI mode, submitting sends extracted resume text, the target role and any supplied job description or GitHub URL to Lyzr. Chat messages go to the same agent. Configure the agent to return JSON with readiness_score, ats_score, matched_skills, missing_skills, learning_path, ats_score_improving_tips, github_recommendations and areta_message. If the agent fails, supported roles fall back to local matching.
