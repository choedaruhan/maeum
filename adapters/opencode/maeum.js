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

const pointerNotes = new Map();
let lastPointer = null;
const records = new Map();
let activeSid = null;
let lastHandledPrompt = null;
const PROMPT_DEDUPE_WINDOW_MS = 750;

const CORRECTION_RE = /그\s*스킬\s*말고|틀렸|not that|wrong/i;
const OPEN_RE = /\bmaeum\s+(?:open|read)\s+(?:(?:--sid\s+\S+|--json)\s+)*((?:skill:|seed:)?[A-Za-z0-9_][A-Za-z0-9_:.-]*)/g;

function safeStringify(value) {
  if (value == null) return "";
  if (typeof value === "string") return value;
  try {
    const seen = new WeakSet();
    return (
      JSON.stringify(value, (_key, v) => {
        if (v && typeof v === "object") {
          if (seen.has(v)) return undefined;
          seen.add(v);
        }
        return v;
      }) ?? ""
    );
  } catch {
    return "";
  }
}

function extractSid(args) {
  for (const a of args) {
    if (!a || typeof a !== "object") continue;
    if (typeof a.sessionID === "string" && a.sessionID) return a.sessionID;
    if (a.session && typeof a.session.id === "string") return a.session.id;
    if (a.properties && typeof a.properties.sessionID === "string") return a.properties.sessionID;
    if (a.info && typeof a.info.sessionID === "string") return a.info.sessionID;
    if (a.message && typeof a.message.sessionID === "string") return a.message.sessionID;
  }
  return null;
}

function textOf(parts) {
  if (!Array.isArray(parts)) return "";
  const out = [];
  for (const part of parts) {
    if (part && typeof part.text === "string" && (!part.type || part.type === "text")) out.push(part.text);
  }
  return out.join("\n");
}

function extractText(args) {
  for (const a of args) {
    if (typeof a === "string") return a;
    if (!a || typeof a !== "object") continue;
    if (typeof a.text === "string") return a.text;
    if (typeof a.prompt === "string") return a.prompt;
    if (a.prompt && typeof a.prompt === "object" && typeof a.prompt.text === "string") return a.prompt.text;
    if (a.message && typeof a.message.text === "string") return a.message.text;
    const p = textOf(a.parts);
    if (p) return p;
    if (a.message) {
      const mp = textOf(a.message.parts);
      if (mp) return mp;
      if (typeof a.message.content === "string") return a.message.content;
      const mc = textOf(a.message.content);
      if (mc) return mc;
    }
    if (a.properties) {
      if (typeof a.properties.text === "string") return a.properties.text;
      const pp = textOf(a.properties.parts);
      if (pp) return pp;
    }
  }
  return "";
}

function telemetryLines() {
  try {
    const p = path.join(STATE, "telemetry", "telemetry.jsonl");
    return fs.readFileSync(p, "utf8").split("\n").filter((l) => l.trim());
  } catch {
    return [];
  }
}

function mergeOpenedFromTelemetry(rec) {
  try {
    const offset = typeof rec.telemetry_offset === "number" ? rec.telemetry_offset : 0;
    for (const line of telemetryLines().slice(offset)) {
      try {
        const ev = JSON.parse(line);
        if (!ev || (ev.ev !== "star_opened" && ev.ev !== "seed_opened")) continue;
        if (ev.sid !== rec.sid || typeof ev.id !== "string" || !ev.id) continue;
        const kind = ev.ev === "star_opened" ? "skill" : "seed";
        if (!rec.opened.some((o) => o.kind === kind && o.id === ev.id)) {
          rec.opened.push({ kind, id: ev.id, via: typeof ev.via === "string" ? ev.via : "open" });
        }
      } catch {
        // ignore malformed telemetry lines
      }
    }
  } catch {
    // telemetry merge is best-effort
  }
}

function finishVoyage(sid, nextText) {
  try {
    if (!sid || !records.has(sid)) return;
    const rec = records.get(sid);
    records.delete(sid);
    rec.ended_at = Date.now() * 1e6;
    rec.correction_cue = CORRECTION_RE.test(String(nextText ?? "")) ? "matched" : null;
    mergeOpenedFromTelemetry(rec);
    delete rec.telemetry_offset;
    runMaeum(["voyage", "record", "--json", JSON.stringify(rec)], 1500);
  } catch {
    // voyage recording is best-effort
  }
}

function injectBrief(sid, rawText) {
  try {
    if (!initialized() || !sid) return;
    const text = String(rawText ?? "");
    if (text.trim().length < 15) return;
    const q = text.slice(0, 500);
    const out = runMaeum(["brief", "--sid", sid, "--json", q], 3000);
    if (!out) return;
    const parsed = JSON.parse(out);
    const block = typeof parsed?.block === "string" ? parsed.block : "";
    const starSkip = typeof parsed?.star_skip === "string" ? parsed.star_skip : "";
    const guide =
      starSkip === "non_english"
        ? `[마음(maeum) 스킬 검색 안내] 한국어 프롬프트라 스킬 후보를 생략했다. 스킬이 필요할 수 있는 작업이면 작업을 영어 키워드로 바꿔 \`maeum find --sid ${sid} --skills "<english keywords>"\`를 실행하고, 고른 스킬은 \`maeum open --sid ${sid} skill:<id>\`로 읽어라.`
        : "";
    const noteText = [block, guide].filter(Boolean).join("\n");
    if (!noteText) {
      pointerNotes.delete(sid);
      lastPointer = null;
    } else {
      const note = { at: Date.now(), text: noteText };
      pointerNotes.set(sid, note);
      lastPointer = note;
    }
    const routeIds = Array.isArray(parsed?.routes)
      ? parsed.routes.map((r) => r?.id).filter((id) => typeof id === "string" && id)
      : [];
    const starIds = Array.isArray(parsed?.stars)
      ? parsed.stars.map((s) => s?.id).filter((id) => typeof id === "string" && id)
      : [];
    records.set(sid, {
      sid,
      started_at: Date.now() * 1e6,
      ended_at: null,
      routes: routeIds,
      stars: starIds,
      opened: [],
      tool_ok: 0,
      tool_failed: 0,
      correction_cue: null,
      telemetry_offset: telemetryLines().length,
    });
    activeSid = sid;
  } catch {
    // brief injection is best-effort
  }
}

function noteToolForVoyage(event, failed) {
  try {
    const sid = extractSid([event]) ?? activeSid;
    if (!sid) return;
    const rec = records.get(sid);
    if (!rec) return;
    if (failed) rec.tool_failed += 1;
    else rec.tool_ok += 1;
    const sources = [
      event.args,
      event.input,
      event.arguments,
      event.parameters,
      event.metadata,
      event.result?.metadata,
      event.result?.args,
      event.result?.input,
      event.result?.parameters,
    ];
    let blob = "";
    for (const src of sources) {
      if (typeof src === "string") blob += src + "\n";
      else if (src && typeof src === "object") blob += safeStringify(src) + "\n";
    }
    OPEN_RE.lastIndex = 0;
    let m;
    while ((m = OPEN_RE.exec(blob)) !== null) {
      const raw = m[1];
      let kind = "skill";
      let id = raw;
      if (raw.startsWith("skill:")) {
        kind = "skill";
        id = raw.slice("skill:".length);
      } else if (raw.startsWith("seed:")) {
        kind = "seed";
        id = raw.slice("seed:".length);
      } else if (/^s_\d+$/.test(raw)) {
        kind = "seed";
      }
      if (!id) continue;
      if (!rec.opened.some((o) => o.kind === kind && o.id === id)) {
        rec.opened.push({ kind, id, via: "open" });
      }
    }
  } catch {
    // voyage tracking is best-effort
  }
}

function handlePrompt(sid, text) {
  try {
    if (!sid) return;
    activeSid = sid;
    const now = Date.now();
    if (
      lastHandledPrompt &&
      lastHandledPrompt.sid === sid &&
      lastHandledPrompt.text === text &&
      now - lastHandledPrompt.at < PROMPT_DEDUPE_WINDOW_MS
    ) {
      return;
    }
    lastHandledPrompt = { sid, text, at: now };
    finishVoyage(sid, text);
    if (text) injectBrief(sid, text);
  } catch {
    // never break the host
  }
}

function onPrompt(...args) {
  try {
    const sid = extractSid(args);
    const text = extractText(args);
    handlePrompt(sid, text);
  } catch {
    // never break the host
  }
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
    noteToolForVoyage(event, failed);
  } catch {
    // senses are best-effort
  }
}

function stringifyError(err) {
  if (typeof err === "string") return err;
  if (err && typeof err === "object") return err.message ?? JSON.stringify(err);
  return String(err);
}

function onContext(event, sid) {
  try {
    if (!event || !Array.isArray(event.system)) return;
    const pending = pendingFromStatus();
    let ptr = null;
    if (sid && pointerNotes.has(sid)) ptr = pointerNotes.get(sid);
    else if (lastPointer && Date.now() - lastPointer.at < 10 * 60 * 1000) ptr = lastPointer;
    if (ptr && Date.now() - ptr.at >= 10 * 60 * 1000) ptr = null;
    // Replace earlier ma.eum notes if present, keep the prefix stable.
    // Cleanup must run even when there is no replacement note.
    for (let i = event.system.length - 1; i >= 0; i--) {
      const part = event.system[i];
      if (
        part &&
        part.type === "text" &&
        typeof part.text === "string" &&
        (part.text.startsWith("[마음(maeum)") || part.text.startsWith("<maeum_context"))
      ) {
        event.system.splice(i, 1);
      }
    }
    if (pending) event.system.push({ type: "text", text: pendingNote(pending) });
    if (ptr) event.system.push({ type: "text", text: ptr.text });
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
  await register(() => ctx.session?.hook?.("context", (event) => onContext(event, extractSid([event]))));
  await register(() => ctx.session?.hook?.("prompt", onPrompt));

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

    "chat.message": async (input, output) => {
      try {
        const sid = input?.sessionID ?? input?.session?.id;
        const text = extractText([output?.parts, output?.message, output, input]);
        handlePrompt(sid, text);
      } catch {
        // best-effort
      }
    },

    "tool.execute.after": async (input, output) => {
      onToolAfter({
        tool: input?.tool,
        sessionID: input?.sessionID,
        id: input?.callID,
        args: input?.args,
        status: undefined,
        result: { title: output?.title, output: output?.output, metadata: output?.metadata },
      });
    },

    "experimental.chat.system.transform": async (_input, output) => {
      const sid = _input?.sessionID ?? _input?.session?.id;
      onContext(output, sid);
    },
  };
};

export default {
  id: "maeum",
  server: MaeumPracticePlugin,
  setup,
};
