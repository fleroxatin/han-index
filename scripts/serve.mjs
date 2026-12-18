import http from "node:http"
import {readFile, readdir} from "node:fs/promises"
import {fileURLToPath} from "node:url"
import path from "node:path"

const root = fileURLToPath(new URL("../", import.meta.url))
const types = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".json":"application/json",
  ".svg":"image/svg+xml", ".woff2":"font/woff2", ".woff":"font/woff", ".md":"text/plain", ".txt":"text/plain" }
const entries = path.join(root, "_data", "entries")
async function catalog() {
  const out = {}
  for (const name of await readdir(entries)) if(name.endsWith(".json"))
    out[name.slice(0,-5)] = JSON.parse(await readFile(path.join(entries,name), "utf8"))
  return JSON.stringify(out)
}
const port = +process.env.PORT || 4186
http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url, "http://localhost")
    const file = decodeURIComponent(url.pathname.slice(1)) || "index.html"
    const full = path.resolve(root,file)
    if (!full.startsWith(root) || /(^|[\\/])\./.test(file)) throw Error()
    const body = file === "entries.json" ? await catalog() : await readFile(full)
    res.writeHead(200, {"Content-Type":types[path.extname(file)]||"application/octet-stream","Cache-Control":"no-cache"})
    res.end(body)
  } catch {res.writeHead(404);res.end("Not found")}
}).listen(port, "127.0.0.1", ()=>console.log("Han Index on http://127.0.0.1:"+port))
