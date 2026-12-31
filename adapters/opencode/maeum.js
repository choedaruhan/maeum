// 마음(maeum) OpenCode adapter: senses + practice reminder.
//
// - Senses (전5식): tool failures and session errors are dropped into
//   ~/.maeum/events/in/senses-<YYYYMMDD>.jsonl for the next breath to observe.
// - Practice (정진): on a new session it runs `maeum breathe` best-effort, and
//   while a cycle is pending it appends a short note to the system prompt so
//   the agent answers the brief and completes the cycle.
//
// Everything here is best-effort: failures are swallowed so OpenCode never
// breaks because of maeum.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const STATE = process.env.MAEUM_STATE || path.join(os.homedir(), ".maeum");
const BIN = process.env.MAEUM_BIN || path.join(os.homedir(), ".local", "bin", "maeum");

function initialized() {
  try {
    return fs.statSync(STATE).isDirectory() && fs.existsSync(path.join(STATE, "policy.json"));
  } catch {
    return false;
  }
}

function appendEvent(kind, text, data) {
  try {
    if (!initialized()) return;
    const dir = path.join(STATE, "events", "in");
    fs.mkdirSync(dir, { recursive: true });
    const day = new Date().toISOString().slice(0, 10).replaceAll("-", "");
    const line =
      JSON.stringify({
        ts: new Date().toISOString(),
        kind,
        text: String(text ?? "").slice(0, 1000),
        data: data ?? {},
      }) + "\n";
    fs.appendFileSync(path.join(dir, `senses-${day}.jsonl`), line);
  } catch {
    // senses are best-effort
  }
}

const FAILURE_RE =
  /(^|\n)\s*(error|fatal|exception|traceback|panic)\b|\b(exit(ed)? (with )?(code|status) [1-9]\d*|command not found|no such file|permission denied|timed? ?out|assertion failed)\b/i;

function looksLikeFailure(text) {
  return FAILURE_RE.test(text);
}

function runMaeum(args, timeout = 3000) {
  try {
    if (!initialized()) return null;
    return execFileSync(BIN, args, {
      timeout,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return null;
  }
}

function pendingFromStatus() {
  try {
    const out = runMaeum(["status", "--json"], 1500);
    if (!out) return null;
    const parsed = JSON.parse(out);
    return parsed && parsed.pending ? parsed.pending : null;
  } catch {
    return null;
  }
}

export const MaeumPracticePlugin = async () => {
  return {
    event: async ({ event }) => {
      try {
        const type = event?.type;
        if (type === "session.created") {
          runMaeum(["breathe"]);
          return;
        }
        if (type === "session.error") {
          const err = event?.properties?.error ?? {};
          const name = err?.name ?? "session.error";
          const msg = err?.data?.message ?? err?.message ?? "";
          appendEvent("failure", `${name}: ${msg}`, { sessionID: event?.properties?.sessionID });
        }
      } catch {
        // never break the host
      }
    },

    "tool.execute.after": async (input, output) => {
      try {
        const text = `${output?.title ?? ""}\n${output?.output ?? ""}`;
        const meta = output?.metadata ?? {};
        const code = meta.exitCode ?? meta.exit ?? meta.returncode;
        const failed = (typeof code === "number" && code !== 0) || looksLikeFailure(text);
        if (failed) {
          appendEvent("failure", `${input?.tool ?? "tool"}: ${text.slice(0, 600)}`, {
            tool: input?.tool,
            callID: input?.callID,
          });
        }
      } catch {
        // senses are best-effort
      }
    },

    "experimental.chat.system.transform": async (_input, output) => {
      try {
        if (!Array.isArray(output?.system)) return;
        const pending = pendingFromStatus();
        if (!pending) return;
        const seq = pending.seq;
        const kind = pending.kind;
        const cmd = kind === "learn" ? "maeum learn" : "maeum breathe";
        output.system.push(
          [
            `[마음(maeum)] 응답을 기다리는 사이클이 있다: #${seq} (${kind}).`,
            `비단순 작업을 시작하기 전에 ${STATE}/inbox/brief-${seq}.json을 읽고,`,
            `같은 번호의 ${STATE}/inbox/response-${seq}.json을 브리프의 instructions와 규약(docs/agent-protocol.md)대로 써라.`,
            `그다음 \`${cmd}\`를 실행해 사이클을 마쳐라.`,
          ].join(" ")
        );
      } catch {
        // never break the host
      }
    },
  };
};

export default {
  id: "maeum",
  server: MaeumPracticePlugin,
  setup() {},
};
