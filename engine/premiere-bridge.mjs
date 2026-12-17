import { spawn } from "node:child_process";
import readline from "node:readline";

/**
 * Calls any tool on the locally installed `premiere-pro-mcp` server over stdio JSON-RPC.
 * Requires the `MCP for Adobe Premiere Pro` CEP extension panel to be open in Premiere Pro.
 */
export async function callPremiereTool(toolName, toolArgs = {}, { timeoutMs = 25000 } = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn("premiere-pro-mcp", [], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env },
    });

    let settled = false;
    let stderrBuf = "";

    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.kill();
      } catch {}
      if (err) rejectPromise(err);
      else resolvePromise(val);
    };

    const timer = setTimeout(() => {
      finish(new Error(`Premiere MCP tool "${toolName}" timed out after ${timeoutMs}ms. Is Premiere Pro open with Window > Extensions > MCP for Adobe Premiere Pro running?`));
    }, timeoutMs);

    child.stderr.on("data", (chunk) => {
      stderrBuf += chunk.toString();
    });

    child.on("error", (err) => finish(err));

    const rl = readline.createInterface({ input: child.stdout });
    let initialized = false;

    rl.on("line", (line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("{")) return;
      let msg;
      try {
        msg = JSON.parse(trimmed);
      } catch {
        return;
      }

      if (msg.id === 1 && !initialized) {
        initialized = true;
        child.stdin.write(
          JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n"
        );
        child.stdin.write(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 2,
            method: "tools/call",
            params: { name: toolName, arguments: toolArgs },
          }) + "\n"
        );
        return;
      }

      if (msg.id === 2) {
        if (msg.error) {
          finish(new Error(msg.error.message || JSON.stringify(msg.error)));
          return;
        }
        const text = msg.result?.content?.[0]?.text ?? "";
        let parsed = text;
        try {
          parsed = JSON.parse(text);
        } catch {}
        finish(null, {
          ok: !msg.result?.isError,
          tool: toolName,
          data: parsed,
        });
      }
    });

    child.on("exit", (code) => {
      if (!settled) {
        finish(new Error(`premiere-pro-mcp exited with code ${code}: ${stderrBuf.trim()}`));
      }
    });

    // Kick off MCP handshake
    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "after-effects-editor", version: "0.1.0" },
        },
      }) + "\n"
    );
  });
}
