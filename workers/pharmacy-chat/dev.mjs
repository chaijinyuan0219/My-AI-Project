// Local adapter for Node 22+. Only serve the app, never the repo or secret files.
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import worker from "./worker.mjs";

const file = name => new URL(name, import.meta.url);
if (existsSync(file(".dev.vars"))) process.loadEnvFile(fileURLToPath(file(".dev.vars")));
const config = JSON.parse(readFileSync(file("wrangler.jsonc"), "utf8"));
const html = [file("../../AI-project/pharmacy-ai/index.html"), file("../../pharmacy-ai/index.html")].find(p => existsSync(p));
if (!html) throw Error("找不到药店助手 index.html");
const base = "http://127.0.0.1:8787";
const env = {
  ALLOWED_ORIGINS: base,
  OPENAI_MODEL: process.env.OPENAI_MODEL || config.vars.OPENAI_MODEL,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY
};
for (const {name, simple} of config.ratelimits) {
  let count = 0, reset = 0;
  env[name] = { limit() {
    if (Date.now() >= reset) { reset = Date.now() + simple.period * 1000; count = 0; }
    return { success: ++count <= simple.limit };
  }};
}
createServer(async (req, res) => {
  try {
    if (req.headers.host !== "127.0.0.1:8787") return res.writeHead(403).end();
    if (req.method === "GET" && ["/", "/index.html"].includes(req.url)) {
      return res.writeHead(200, {"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}).end(readFileSync(html));
    }
    const request = new Request(base + req.url, {
      method: req.method, headers: req.headers,
      ...(req.method === "POST" ? {body: Readable.toWeb(req), duplex:"half"} : {})
    });
    const response = await worker.fetch(request, env);
    res.writeHead(response.status, Object.fromEntries(response.headers)).end(await response.text());
  } catch { res.writeHead(500).end(); }
}).listen(8787,"127.0.0.1", () => {
  console.log(base + "/#/home");
  if (!env.OPENAI_API_KEY) console.log("未设置 OPENAI_API_KEY，普通问答将返回 503。");
});
