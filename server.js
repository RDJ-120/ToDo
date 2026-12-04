import express from "express";
import session from "express-session";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const DATA_FILE = path.join(__dirname, "data.json");

app.use(express.json());
app.use(express.static(__dirname));

app.use(
  session({
    secret: "super-secret-key",
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000 }
  })
);

let database = { users: [], sessions: [] };

if (fs.existsSync(DATA_FILE)) {
  try {
    database = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch (e) {
    database = { users: [], sessions: [] };
  }
}

function savebase() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(database, null, 2));
}

app.get("/", (req, res) => {
	if (!req.session.user) {
		return res.redirect("/login");
	}
	res.sendFile(path.join(__dirname, "main.html"));
});

app.post("/api/check", (req, res) => {
  const { username } = req.body;
  
  if (!username) {
    return res.status(400).json({ exists: false });
  }

  const cleanUser = username.trim();
  const userExists = database.users.some((u) => u.username === cleanUser);

  res.status(200).json({ exists: userExists });
});

app.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "login.html"));
});

app.post("/api/register", (req, res) => {
  const { username, password } = req.body;

  if (!username || !password || username.trim() === "" || password.trim() === "") {
    return res.status(400).json({ message: "All fields are required." });
  }

  if (password.trim().length < 8) {
    return res.status(400).json({ message: "Password must be at least 8 characters long." });
  }

  const cleanUser = username.trim();
  const cleanPass = password.trim();

  const userExists = database.users.find((u) => u.username === cleanUser);
  if (userExists) {
    return res.status(400).json({ message: "Username already exists." });
  }

  database.users.push({ username: cleanUser, password: cleanPass });
  database.sessions.push({
    sessionId: req.session.id,
    username: cleanUser,
    tasks: []
  });

  savebase();
  req.session.user = { username: cleanUser };
  res.status(200).json({ message: "Registered successfully." });
});

app.post("/api/login", (req, res) => {
  const { username, password } = req.body;

  if (!username || !password || username.trim() === "" || password.trim() === "") {
    return res.status(400).json({ message: "All fields are required." });
  }

  if (password.trim().length < 8) {
    return res.status(400).json({ message: "Password must be at least 8 characters long." });
  }

  const cleanUser = username.trim();
  const cleanPass = password.trim();

  const user = database.users.find(
    (u) => u.username === cleanUser && u.password === cleanPass
  );

  if (!user) {
    return res.status(401).json({ message: "Invalid username or password." });
  }

  let sessionObj = database.sessions.find((s) => s.username === cleanUser);
  if (sessionObj) {
    sessionObj.sessionId = req.session.id;
  } else {
    database.sessions.push({
      sessionId: req.session.id,
      username: cleanUser,
      tasks: []
    });
  }

  savebase();
  req.session.user = { username: cleanUser };
  res.status(200).json({ message: "Logged in successfully." });
});

app.get("/api/tasks", (req, res) => {
  if (!req.session.user) {
    return res.sendStatus(401);
  }

  const u = database.sessions.find((s) => s.sessionId == req.session.id);
  if (!u) {
    return res.sendStatus(401);
  }

  res.json(u.tasks || []);
});

app.post("/api/tasks", (req, res) => {
  if (!req.session.user) {
    return res.sendStatus(401);
  }

  const { task } = req.body;
  if (!task || task.trim() === "") {
    return res.status(400).json({ message: "Task content required." });
  }

  const u = database.sessions.find((s) => s.sessionId == req.session.id);
  if (!u) {
    return res.sendStatus(401);
  }

  if (!u.tasks) u.tasks = [];

  const newTask = {
    id: Date.now(),
    task: task.trim(),
    completed: false
  };

  u.tasks.push(newTask);
  savebase();

  res.status(201).json(newTask);
});

app.put("/api/tasks/:id", (req, res) => {
  if (!req.session.user) {
    return res.sendStatus(401);
  }

  const id = Number(req.params.id);
  const { completed } = req.body;

  const u = database.sessions.find((s) => s.sessionId == req.session.id);
  if (!u) {
    return res.sendStatus(401);
  }

  const taskObj = (u.tasks || []).find((t) => t.id === id);
  if (taskObj) {
    taskObj.completed = Boolean(completed);
    savebase();
    return res.sendStatus(200);
  }

  res.sendStatus(404);
});

app.delete("/api/tasks/:id", (req, res) => {
  if (!req.session.user) {
    return res.sendStatus(401);
  }

  const id = Number(req.params.id);

  const u = database.sessions.find((s) => s.sessionId == req.session.id);
  if (!u) {
    return res.sendStatus(401);
  }

  if (u.tasks) {
    u.tasks = u.tasks.filter((t) => t.id !== id);
    savebase();
  }

  res.sendStatus(200);
});

app.get("/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/login");
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

