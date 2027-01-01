// 마음(maeum) OpenCode adapter: senses + practice reminder.
//
// - Senses (전5식): tool failures and session errors are dropped into
//   ~/.maeum/events/in/senses-<YYYYMMDD>.jsonl for the next breath to observe.
// - Practice (정진): when a new root session starts it runs `maeum breathe`
//   best-effort, and while a cycle is pending it appends a short note to the
//   system prompt so the agent answers the brief and completes the cycle.
//
// Supports both plugin APIs:
// - V2 (OpenCode 2.x): `export default { id, setup(ctx) }` registers hooks
//   imperatively (ctx.tool.hook / ctx.session.hook / ctx.event.subscribe).
// - V1: `server()` returns a hooks object.
//
// Everything is best-effort: failures are swallowed so OpenCode never breaks
// because of maeum.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";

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

function maybeBackup() {
  try {
    if (!initialized()) return;
    const stamp = path.join(os.tmpdir(), "maeum-backup.stamp");
    const now = Date.now();
    try {
      if (now - fs.statSync(stamp).mtimeMs < 12 * 3600 * 1000) return;
    } catch {
      // no stamp yet
    }
    const script =
      process.env.MAEUM_BACKUP_SCRIPT || path.join(os.homedir(), "Code", "maeum", "scripts", "backup-icloud.sh");
    if (!fs.existsSync(script)) return;
    const child = spawn("/bin/sh", [script], { stdio: "ignore", detached: true });
    child.on("error", () => {});
    child.unref();
    fs.writeFileSync(stamp, new Date().toISOString() + "\n");
  } catch {
    // backup is best-effort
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

function pendingNote(pending) {
  const seq = pending.seq;
  const kind = pending.kind;
  const cmd = kind === "learn" ? "maeum learn" : "maeum breathe";
  return [
    `[마음(maeum)] 응답을 기다리는 사이클이 있다: #${seq} (${kind}).`,
    `비단순 작업을 시작하기 전에 ${STATE}/inbox/brief-${seq}.json을 읽고,`,
    `같은 번호의 ${STATE}/inbox/response-${seq}.json을 브리프의 instructions와 규약(docs/agent-protocol.md)대로 써라.`,
    `그다음 \`${cmd}\`를 실행해 사이클을 마쳐라.`,
  ].join(" ");
}

// ---------- shared handlers ----------

function onToolAfter(event) {
  try {
    if (!event || typeof event !== "object") return;
    const result = event.result ?? {};
    const parts = [
      event.info?.name ?? event.tool ?? "tool",
      event.error ? stringifyError(event.error) : "",
      result.title ?? "",
      typeof result.output === "string" ? result.output : "",
      typeof result.content === "string" ? result.content : "",
    ];
    const text = parts.filter(Boolean).join("\n");
    const meta = result.metadata ?? {};
    const code = meta.exitCode ?? meta.exit ?? meta.returncode;
    const failed =
      event.status === "error" ||
      event.error != null ||
      (typeof code === "number" && code !== 0) ||
      looksLikeFailure(text);
    if (failed) {
      appendEvent("failure", text.slice(0, 600), {
        tool: event.tool,
        callID: event.id ?? event.callID,
      });
    }
  } catch {
    // senses are best-effort
  }
}

function stringifyError(err) {
  if (typeof err === "string") return err;
  if (err && typeof err === "object") return err.message ?? JSON.stringify(err);
  return String(err);
}

function onContext(event) {
  try {
    if (!event || !Array.isArray(event.system)) return;
    const pending = pendingFromStatus();
    if (!pending) return;
    const note = { type: "text", text: pendingNote(pending) };
    // Replace an earlier ma.eum note if present, keep the prefix stable.
    for (let i = event.system.length - 1; i >= 0; i--) {
      const part = event.system[i];
      if (part && part.type === "text" && typeof part.text === "string" && part.text.startsWith("[마음(maeum)]")) {
        event.system.splice(i, 1);
      }
    }
    event.system.push(note);
  } catch {
    // never break the host
  }
}

function onBusEvent(event) {
  try {
    const type = event?.type;
    const data = event?.data ?? {};
    if (type === "session.created") {
      // Only root sessions breathe; child (subagent) sessions do not.
      if (!data.parentID) {
        runMaeum(["breathe"]);
        maybeBackup();
      }
      return;
    }
    if (type === "session.error") {
      const err = data.error ?? data;
      const name = err?.name ?? err?.tag ?? "session.error";
      const msg = err?.message ?? err?.data?.message ?? "";
      appendEvent("failure", `${name}: ${msg}`, { sessionID: data.sessionID });
    }
  } catch {
    // never break the host
  }
}

async function consumeBus(subscribe, signal) {
  while (!signal.aborted) {
    try {
      const stream = subscribe({ signal, types: ["session.created", "session.error"] });
      for await (const event of stream) {
        if (signal.aborted) break;
        onBusEvent(event);
      }
    } catch {
      // stream failed; retry below
    }
    if (signal.aborted) break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

// ---------- V2: { id, setup(ctx) } ----------

export async function setup(ctx) {
  if (!ctx) return;
  const registrations = [];
  const register = async (fn) => {
    try {
      const reg = await fn();
      if (reg) registrations.push(reg);
    } catch {
      // a beta host may not expose this hook; keep the others
    }
  };

  await register(() => ctx.tool?.hook?.("execute.after", onToolAfter));
  await register(() => ctx.session?.hook?.("context", onContext));

  const controller = new AbortController();
  try {
    const subscribe = ctx.event?.subscribe;
    if (typeof subscribe === "function") {
      void consumeBus((options) => subscribe.call(ctx.event, options), controller.signal);
    }
  } catch {
    // bus unavailable
  }

  return async () => {
    controller.abort();
    await Promise.allSettled(registrations.map((r) => r?.dispose?.()));
  };
}

// ---------- V1: hooks object (for older hosts) ----------

export const MaeumPracticePlugin = async () => {
  return {
    event: async ({ event }) => {
      try {
        const type = event?.type;
        if (type === "session.created") {
          const props = event?.properties ?? {};
          const info = props.info ?? {};
          if (!info.parentID && !props.parentID) {
            runMaeum(["breathe"]);
            maybeBackup();
          }
          return;
        }
        if (type === "session.error") {
          const props = event?.properties ?? {};
          const err = props.error ?? {};
          appendEvent("failure", `${err?.name ?? "session.error"}: ${err?.data?.message ?? err?.message ?? ""}`, {
            sessionID: props.sessionID,
          });
        }
      } catch {
        // never break the host
      }
    },

    "tool.execute.after": async (input, output) => {
      onToolAfter({
        tool: input?.tool,
        sessionID: input?.sessionID,
        id: input?.callID,
        status: undefined,
        result: { title: output?.title, output: output?.output, metadata: output?.metadata },
      });
    },

    "experimental.chat.system.transform": async (_input, output) => {
      onContext(output);
    },
  };
};

export default {
  id: "maeum",
  server: MaeumPracticePlugin,
  setup,
};
