const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const upload = multer({ dest: "uploads/" }); // temp storage

// Serve frontend files
app.use(express.static(path.join(__dirname, "public")));
app.use(express.json());

// Upload endpoint
app.post("/upload", upload.single("video"), (req, res) => {
  const file = req.file;
  const userSocketId = req.body.socketId; // <-- add this
  if (!file || !userSocketId)
    return res.status(400).send("Missing file or socketId");

  io.to("admin").emit("newVideo", {
    filename: file.filename,
    originalName: file.originalname,
    url: `/uploads/${file.filename}`,
    userSocketId,
  });

  res.json({ success: true });
});

// Serve uploaded files
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Admin verdict endpoint via WebSocket
io.on("connection", (socket) => {
  console.log("A client connected:", socket.id);

  // Admin joins "admin" room
  socket.on("joinAdmin", () => {
    socket.join("admin");
    console.log("Admin joined:", socket.id);
  });

  // Send verdict from admin to user
  socket.on("sendVerdict", (data) => {
    const { userSocketId, verdict, reason, fix } = data;
    io.to(userSocketId).emit("receiveVerdict", { verdict, reason, fix });
    // Log verdict
    appendLog({
      event: "verdict_sent",
      userSocketId,
      verdict,
      reason,
      fix,
      timestamp: Date.now(),
    });
  });
});

const LOG_FILE = "./logs.json";
app.post("/logFixClick", (req, res) => {
  appendLog({ event: "show_fix_click", ...req.body });
  res.sendStatus(200);
});

// Helper to append a log
function appendLog(event) {
  const logs = fs.existsSync(LOG_FILE)
    ? JSON.parse(fs.readFileSync(LOG_FILE))
    : [];
  logs.push(event);
  fs.writeFileSync(LOG_FILE, JSON.stringify(logs, null, 2));
}

const PORT = 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
