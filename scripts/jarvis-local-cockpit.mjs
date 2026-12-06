import http from "node:http";
import next from "next";
import { LOCAL_HOST, LOCAL_PORT, createLocalChatHandler } from "./jarvis-local-chat.mjs";

// Deliberately absent from the hosted Next route tree. This is a local UI
// transport only, not an agent scheduler, CompanyStore or authority service.
if (process.env.JARVIS_LOCAL_COCKPIT !== "1" ||
    process.env.VERCEL || process.env.VERCEL_ENV || process.env.VERCEL_URL) {
  throw new Error("Explicit local cockpit opt-in required; hosted operation prohibited");
}
const app = next({ dev: false, hostname: LOCAL_HOST, port: LOCAL_PORT });
await app.prepare();
const nextHandler = app.getRequestHandler();
const localChat = createLocalChatHandler();
const server = http.createServer(async (req, res) => {
  try {
    if (await localChat(req, res)) return;
    await nextHandler(req, res);
  } catch {
    if (!res.headersSent) res.writeHead(503, { "Cache-Control": "no-store" });
    res.end();
  }
});
server.headersTimeout = 10000;
server.requestTimeout = 15000;
server.listen(LOCAL_PORT, LOCAL_HOST, () => {
  console.log("Local Founder cockpit ready at http://127.0.0.1:3100/jarvis; read-only, no remote bind");
});
