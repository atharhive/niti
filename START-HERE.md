# Niti hackathon demo

## Start on a Windows laptop

1. Extract the entire ZIP to a writable folder. Keep its folders together. Open the folder containing this guide in File Explorer. Type powershell in the address bar and press Enter.
2. If uv is missing, run `winget install --id=astral-sh.uv -e`, then reopen PowerShell in this folder.
3. While online, run the following two commands. The first installs Python 3.12 if needed. The second installs the locked core dependencies and starts the server. The compiled browser UI ships with this ZIP.

~~~powershell
uv python install 3.12
uv run --python 3.12 --project services/agent --frozen --no-dev uvicorn niti.api.app:build_default_app --factory --host 127.0.0.1 --port 8642
~~~

4. Leave the terminal open. Open http://127.0.0.1:8642 in your browser. To stop, press Ctrl+C in the terminal. For subsequent offline starts add --offline immediately after "uv run". On macOS or Linux use the same two commands after installing uv.
5. If the browser says connection refused, check the terminal. If the port is already occupied, stop your previous Niti server before starting again. The frontend expects port 8642. Keep the ZIP extracted on local disk.

## Two-minute stage demo

| Time | Show | What to say |
|---|---|---|
| 0:00 | data/samples/client_01, then the browser | “A CA has three documents for Sharma. The question is whether the interest reported in those documents agrees.” The examples are synthetic. |
| 0:20 | Run Sharma sample (no model) | “For reproducibility I'm running the fixed workflow. It reads the actual PDFs and computes the discrepancy locally.” |
| 0:40 | Feed, then Download draft workbook | “The AIS includes ₹14,200 of savings interest missing from the employer declaration. This is the amount to reconcile.” Open the workbook in Excel or LibreOffice and show the Mismatches and Regime Comparison tabs. |
| 1:10 | Clients, then Audit → Verify integrity | “The tracker records the pending review. These entries record which tools ran. Niti checks the hash chain for edits.” |
| 1:40 | eval/report.md or run the command below | “On our 20 generated examples, the parsers matched the reference data and reconciliation found all five planted discrepancies.” The manual-time figure is an estimate. |

The repeatable sample writes its workbook to data/local/excel and updates the tracker and audit log under data/local. Close an open workbook there before rerunning on Windows. The workflow works with Wi-Fi off once installed. The status badge uses an external connectivity probe and can report offline on a filtered network.

## Where the AI fits

The browser sends typed commands to FastAPI. In live mode, Ollama proposes tool calls. Python executes the registered tools, applies approval policy, and streams events. The Python code extracts numbers, reconciles documents and creates Excel files. The sample button runs a fixed sequence of those same tools without AI. For a separate live rehearsal, start Ollama, run `ollama pull qwen3:4b` while online, then type “Build the draft computation workbook for client_01” and press Run. Inspect each tool result. The recommendation card does not change the model used by the backend.

For this build use the sample and browser workflow above. Voice capture and Tally control are separate from the shipped browser command route. Approving a queue action produces an email draft. Editing the message and automatic delivery on reconnect are incomplete. The native desktop build needs separate sidecar packaging. The original docs/DEMO.md describes the team’s broader intended workflow.

## Check the results

From this folder, run:

~~~powershell
uv run --python 3.12 --project services/agent --frozen --no-dev python eval/run_eval.py --json
~~~

Inspect eval/report.md and eval/report.json. The evaluation covers the synthetic parsers and reconciliation. It does not measure real-document accuracy or the model's decisions.

## Security and operating scope

Use the bundled fake clients and the loopback address. The browser server trusts processes on the same laptop. It has no user login, per-client authorization or job limit. Local database, workbook and audit files rely on OS file permissions. The log and its hash head share the same local trust boundary. Before handling real records, add access controls, per-client confinement, sensitive-data retention controls and independently protected audit checkpoints. Keep SMTP credentials out of the demo.

The reviewed changes include the startup entry point, browser-origin checks, PDF and client-folder restrictions, server-side tool selection enforcement, local Ollama connection and request formatting, job failure reporting, a WebSocket dependency, SMTP certificate verification and updated frontend tooling. Optional Rust, voice and vision dependencies require their own review before deployment.
