import http from "node:http";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createLocalChatHandler, LOCAL_ORIGIN, CHAT_PATH } from "../scripts/jarvis-local-chat.mjs";

test("local-only cockpit chat contract and no unauthorized forwarding", async () => {
  const calls = [];
  let invalid = false;
  const token = "fixture_" + "x".repeat(40);
  const handler = createLocalChatHandler({ ask: async (args) => {
    calls.push({ token: args.token, question: args.question });
    return invalid ? { answer: "fake authority", mode: "ACTION" } : {
      answer: "Synthetic local reply", answer_kind: "LOCAL_MODEL_UNVERIFIED",
      mode: "READ_ONLY_NO_ACTIONS", source_timestamp: "2026-12-05T20:00:00Z",
      source_fresh: false, private_field: "not forwarded",
    };
  } });
  const server = http.createServer(async (req,res) => {
    if (!(await handler(req,res))) { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const port = server.address().port;
  function request({ method = "POST", path = CHAT_PATH, headers = {}, body = { question: "  Test question  " } } = {}) {
    return new Promise((resolve,reject) => {
      const payload = body === null ? null : JSON.stringify(body);
      const req = http.request({ hostname:"127.0.0.1", port, path, method,
        headers: { Host: "127.0.0.1:3100", Origin: LOCAL_ORIGIN,
          Authorization: "Bearer " + token, "Content-Type":"application/json",
          ...(payload === null ? {} : { "Content-Length": Buffer.byteLength(payload) }),
          ...headers } }, response => {
        let data = "";
        response.on("data", chunk => { data += chunk; });
        response.on("end", () => resolve({ status:response.statusCode, body:data ? JSON.parse(data) : null, headers:response.headers }));
      });
      req.on("error",reject);
      req.end(payload);
    });
  }
  try {
    const status = await request({ method:"GET", body:null });
    assert.deepEqual(status.body,{ mode:"LOCAL_ONLY_READ_ONLY", gateway:"EXISTING_JARVIS" });
    assert.equal(calls.length,0);
    const denied = [
      [{headers:{Host:"evil.invalid"}},403],
      [{headers:{Origin:"https://evil.invalid"}},403],
      [{headers:{"X-Forwarded-For":"127.0.0.1"}},403],
      [{headers:{"Sec-Fetch-Site":"cross-site"}},403],
      [{headers:{Authorization:"Bearer short"}},401],
      [{headers:{"Content-Type":"text/plain"}},415],
      [{body:{question:"hello",url:"https://evil.invalid"}},400],
      [{body:{question:"x".repeat(1501)}},400],
      [{body:{question:"x".repeat(17000)}},413],
      [{method:"DELETE",body:null},405],
      [{path:"/api/jarvis/execute"},404],
    ];
    for (const [input, expected] of denied) assert.equal((await request(input)).status, expected);
    assert.equal(calls.length,0);
    const good = await request();
    assert.equal(good.status,200);
    assert.deepEqual(good.body,{answer:"Synthetic local reply",answer_kind:"LOCAL_MODEL_UNVERIFIED",mode:"READ_ONLY_NO_ACTIONS",source_timestamp:"2026-12-05T20:00:00Z",source_fresh:false});
    assert.equal(good.headers["cache-control"],"no-store");
    assert.deepEqual(calls,[{token,question:"Test question"}]);
    invalid = true;
    assert.equal((await request()).status,503);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
