import http from "node:http";

export const LOCAL_HOST = "127.0.0.1";
export const LOCAL_PORT = 3100;
export const LOCAL_ORIGIN = "http://127.0.0.1:3100";
export const CHAT_PATH = "/api/jarvis/local-chat";
const REQUEST_LIMIT = 16384;
const RESPONSE_LIMIT = 49152;
const TOKEN = /^[A-Za-z0-9_-]{32,180}$/;

class ChatError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function send(res, status, body) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Connection": "close",
  });
  res.end(JSON.stringify(body));
}

function boundedBody(stream, limit, deadline, { destroyOnError = false } = {}) {
  return new Promise((resolve, reject) => {
    let length = 0;
    const chunks = [];
    let finished = false;
    const timer = setTimeout(() => finish(new ChatError(408, "Request or response timed out")), deadline);
    function finish(error, data) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      stream.off("data", dataReceived);
      stream.off("end", ended);
      stream.off("aborted", aborted);
      stream.off("error", aborted);
      stream.off("close", closed);
      if (error) {
        if (destroyOnError) {
          // Rejected upstream responses must not be drained indefinitely.
          stream.once("error", () => {});
          stream.destroy();
        } else {
          stream.resume();
        }
        reject(error);
      } else resolve(data);
    }
    function dataReceived(chunk) {
      length += chunk.length;
      if (length > limit) { finish(new ChatError(413, "Body too large")); return; }
      chunks.push(chunk);
    }
    function ended() { finish(null, Buffer.concat(chunks).toString("utf8")); }
    function aborted() { finish(new ChatError(503, "Connection interrupted")); }
    function closed() { if (!stream.complete) aborted(); }
    stream.on("data", dataReceived);
    stream.once("end", ended);
    stream.once("aborted", aborted);
    stream.once("error", aborted);
    stream.once("close", closed);
  });
}

function decodeJSON(raw) {
  try { return JSON.parse(raw); }
  catch { throw new ChatError(400, "Invalid JSON"); }
}

function normalizedReply(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      value.mode !== "READ_ONLY_NO_ACTIONS" ||
      value.answer_kind !== "LOCAL_MODEL_UNVERIFIED" ||
      typeof value.answer !== "string" || !value.answer.trim() || value.answer.length > 8000 ||
      typeof value.source_fresh !== "boolean" ||
      (value.source_timestamp !== null &&
       (typeof value.source_timestamp !== "string" ||
        value.source_timestamp.length > 40 || !Number.isFinite(Date.parse(value.source_timestamp)))) ||
      (value.source_fresh && value.source_timestamp === null)) {
    throw new ChatError(503, "Local gateway returned an invalid evidence envelope");
  }
  return {
    answer: value.answer, answer_kind: value.answer_kind, mode: value.mode,
    source_timestamp: value.source_timestamp, source_fresh: value.source_fresh,
  };
}

// Fixed transport, not a general proxy. The public Next deployment has no route
// for this path. No environment proxy, redirects, caller-selected URL or tools.
export function gatewayChat({ token, question, signal }) {
  return new Promise((resolve, reject) => {
    const payload = Buffer.from(JSON.stringify({ question, history: [] }));
    const call = http.request({
      hostname: LOCAL_HOST, port: 8898, path: "/api/chat", method: "POST",
      agent: false, signal,
      headers: {
        Authorization: "Bearer " + token, "Content-Type": "application/json",
        "Content-Length": payload.length,
      },
    }, async response => {
      if (response.statusCode !== 200) {
        const status = response.statusCode === 401 ? 401 : response.statusCode === 429 ? 429 : 503;
        response.once("error", () => {});
        response.destroy();
        call.destroy();
        reject(new ChatError(status, status === 401 ? "Local gateway token rejected" :
          status === 429 ? "Local model busy" : "Local gateway unavailable"));
        return;
      }
      try {
        resolve(decodeJSON(await boundedBody(response, RESPONSE_LIMIT, 105000, { destroyOnError: true })));
      } catch {
        response.once("error", () => {});
        response.destroy();
        call.destroy();
        reject(new ChatError(503, "Invalid or interrupted local gateway response"));
      }
    });
    call.once("error", () => reject(new ChatError(503, "Local gateway unavailable")));
    call.end(payload);
  });
}

export function createLocalChatHandler({ ask = gatewayChat } = {}) {
  return async function localChat(req, res) {
    if (req.url !== CHAT_PATH) return false;
    const headers = req.headers;
    if (req.socket.remoteAddress !== LOCAL_HOST ||
        headers.host !== LOCAL_HOST + ":" + LOCAL_PORT ||
        Object.keys(headers).some(name => name === "forwarded" || name === "via" ||
          name === "x-real-ip" || name.startsWith("x-forwarded-")) ||
        (headers.origin !== undefined && headers.origin !== LOCAL_ORIGIN) ||
        headers["sec-fetch-site"] === "cross-site") {
      send(res, 403, { error: "Local direct-origin access required" });
      return true;
    }
    if (req.method === "GET") {
      send(res, 200, { mode: "LOCAL_ONLY_READ_ONLY", gateway: "EXISTING_JARVIS" });
      return true;
    }
    if (req.method !== "POST") {
      send(res, 405, { error: "Only read-only chat is supported" });
      return true;
    }
    if (headers.origin !== LOCAL_ORIGIN) {
      send(res, 403, { error: "Same-origin request required" }); return true;
    }
    const auth = headers.authorization;
    if (typeof auth !== "string" || !auth.startsWith("Bearer ") || !TOKEN.test(auth.slice(7))) {
      send(res, 401, { error: "Local gateway token required" }); return true;
    }
    if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(headers["content-type"] || "")) {
      send(res, 415, { error: "JSON required" }); return true;
    }
    if (headers["content-length"] !== undefined &&
        (!/^\d+$/.test(headers["content-length"]) || Number(headers["content-length"]) > REQUEST_LIMIT)) {
      send(res, 413, { error: "Invalid or oversized request" }); return true;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 115000);
    const disconnect = () => controller.abort();
    res.once("close", disconnect);
    try {
      const body = decodeJSON(await boundedBody(req, REQUEST_LIMIT, 8000));
      if (!body || typeof body !== "object" || Array.isArray(body) ||
          Object.keys(body).length !== 1 || typeof body.question !== "string" ||
          !body.question.trim() || body.question.length > 1500) {
        throw new ChatError(400, "Only one bounded question is accepted");
      }
      if (controller.signal.aborted) return true;
      const result = normalizedReply(await ask({
        token: auth.slice(7), question: body.question.trim(), signal: controller.signal,
      }));
      if (!controller.signal.aborted) send(res, 200, result);
      else send(res, 503, { error: "Local request expired" });
    } catch (error) {
      send(res, error instanceof ChatError ? error.status : 503,
        { error: error instanceof ChatError ? error.message : "Local conversation unavailable" });
    } finally {
      clearTimeout(timer);
      res.off("close", disconnect);
    }
    return true;
  };
}
