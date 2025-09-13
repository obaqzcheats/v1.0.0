
// simple end to end, this is not for public use a LOT needs to be done for public use/json db
const http = require("http");
const fs = require("fs");
const path = require("path");
const WebSocket = require("ws");
const crypto = require("crypto");
/* 
    // uncomment if starting first time.
if (!fs.existsSync(path.join(__dirname, "users.json"))) fs.writeFileSync(path.join(__dirname, "users.json"), JSON.stringify([]));
if (!fs.existsSync(path.join(__dirname, "messages.json"))) fs.writeFileSync(path.join(__dirname, "messages.json"), JSON.stringify([]));
*/

function readusers(){ return JSON.parse(fs.readFileSync(path.join(__dirname, "users.json"),"utf8")); }
function writeusers(u){ fs.writeFileSync(path.join(__dirname, "users.json"), JSON.stringify(u,null,2)); }
function readmsg(){ return JSON.parse(fs.readFileSync(path.join(__dirname, "messages.json"),"utf8")); }
function writemsg(m){ fs.writeFileSync(path.join(__dirname, "messages.json"), JSON.stringify(m,null,2)); }

const server = http.createServer((req,res) => {
  if (req.method === "GET" && req.url === "/") {
    const index = path.join(__dirname, "public/html/index.html");
    fs.readFile(index, (err,data) => {
      if (err) { res.writeHead(500); res.end("index load error"); }
      else { res.writeHead(200,{ "Content-Type":"text/html" }); res.end(data); }
    });
    return;
  }

  if (req.method === "POST" && req.url === "/register") {
    let body="";
    req.on("data",c=>body+=c);
    req.on("end",()=>{
      try {
        const { displayName, publicKey } = JSON.parse(body);
        if (!publicKey) { res.writeHead(400); res.end("pubkey required"); return; }
        const users = readusers();
        const id = crypto.randomBytes(9).toString("hex");
        users.push({ id, displayName: displayName||null, publicKey });
        writeusers(users);
        res.writeHead(200,{ "Content-Type":"application/json" });
        res.end(JSON.stringify({ id }));
      } catch(e) {
        res.writeHead(500); res.end("server error");
      }
    });
    return;
  }

  if (req.method === "GET" && req.url === "/pubkeys") {
    const users = readusers();
    res.writeHead(200,{ "Content-Type":"application/json" });
    return res.end(JSON.stringify(users));
  }

  if (req.method === "GET" && req.url === "/messages") {
    const messages = readmsg();
    const last10 = messages.slice(-10);
    res.writeHead(200,{ "Content-Type":"application/json" });
    return res.end(JSON.stringify(last10));
  }

  res.writeHead(404); res.end("not found");
});

const wss = new WebSocket.Server({ server });
wss.on("connection", ws => {
  ws.on("message", msg => {
    // { senderId, recipients: [id,...], iv: base64, ciphertext: base64, wrappedKeys: { id: base64, ... }, ts }
    try {
      const envelope = JSON.parse(msg.toString());
      if (!envelope || !envelope.senderId || !Array.isArray(envelope.recipients) || !envelope.wrappedKeys) return;
      const messages = readmsg();
      messages.push(envelope);
      writemsg(messages);
      wss.clients.forEach(c => {
        if (c.readyState === WebSocket.OPEN) {
          c.send(JSON.stringify(envelope));
        }
      });
    } catch(e) {
      console.error("invalid envelope", e && e.message);
    }
  });
});

server.listen(8080, ()=> console.log(`Server running on http://localhost:8080`));
