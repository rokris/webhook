const fs = require("fs");
const http = require("http");
const path = require("path");
const querystring = require("querystring");
const { URL } = require("url");

const port = process.env.PORT || 3000;
const maxLogs = Number(process.env.MAX_LOGS || 100);
const publicDir = path.join(__dirname, "public");
const indexHtml = fs.readFileSync(path.join(publicDir, "index.html"), "utf8");

const logs = [];
const clients = new Set();

function formatBody(body) {
  if (body === undefined || body === null || body === "") {
    return null;
  }

  if (typeof body === "string") {
    return body;
  }

  return JSON.stringify(body, null, 2);
}

function createLogEntry(req) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  return {
    id: Date.now() + Math.random(),
    timestamp: new Date().toISOString(),
    method: req.method,
    path: url.pathname,
    ip: req.headers["x-forwarded-for"] || req.socket.remoteAddress,
    headers: req.headers,
    query: Object.fromEntries(url.searchParams.entries()),
    body: null,
  };
}

function broadcastLog(entry) {
  const payload = `data: ${JSON.stringify(entry)}\n\n`;
  for (const client of clients) {
    client.write(payload);
  }
}

function addLog(entry) {
  logs.unshift(entry);
  if (logs.length > maxLogs) {
    logs.length = maxLogs;
  }
  broadcastLog(entry);
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function sendHtml(res, html) {
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
}

function parseBody(req, rawBody) {
  if (!rawBody) {
    return null;
  }

  const contentType = req.headers["content-type"] || "";

  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(rawBody);
    } catch {
      return rawBody;
    }
  }

  if (contentType.includes("application/x-www-form-urlencoded")) {
    return querystring.parse(rawBody);
  }

  return rawBody;
}

function handleEvents(req, res) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  clients.add(res);
  res.write(`data: ${JSON.stringify({ type: "bootstrap", logs })}\n\n`);

  req.on("close", () => {
    clients.delete(res);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/") {
    sendHtml(res, indexHtml);
    return;
  }

  if (req.method === "GET" && url.pathname === "/health") {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === "GET" && url.pathname === "/logs") {
    sendJson(res, 200, logs);
    return;
  }

  if (req.method === "GET" && url.pathname === "/events") {
    handleEvents(req, res);
    return;
  }

  if (req.method === "POST" && url.pathname === "/webhook") {
    const chunks = [];

    req.on("data", (chunk) => {
      chunks.push(chunk);
    });

    req.on("end", () => {
      const rawBody = Buffer.concat(chunks).toString("utf8");
      const entry = createLogEntry(req);
      entry.body = formatBody(parseBody(req, rawBody));

      addLog(entry);

      console.log(`[${entry.timestamp}] Webhook received`);
      console.log(JSON.stringify(entry, null, 2));

      sendJson(res, 200, {
        ok: true,
        message: "Webhook received",
        id: entry.id,
      });
    });

    return;
  }

  sendJson(res, 404, { ok: false, message: "Not found" });
});

server.listen(port, () => {
  console.log(`Webhook server listening on port ${port}`);
});
