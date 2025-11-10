import express from "express";
import cors from "cors";
import admin from "firebase-admin";
import fs from "fs";
import multer from "multer";
import path from "path";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";

// --------------------
// ENV + APP SETUP
dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

// --------------------
// FIREBASE SETUP
const serviceAccount = JSON.parse(fs.readFileSync("./serviceAccountKey.json", "utf-8"));
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});
const db = admin.firestore();

// --------------------
// FILE UPLOADS SETUP
const uploadFolder = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadFolder)) fs.mkdirSync(uploadFolder);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadFolder),
  filename: (req, file, cb) => cb(null, Date.now() + "_" + file.originalname),
});
const upload = multer({ storage });
app.use("/uploads", express.static(uploadFolder));

// --------------------
// JWT SECRET
const JWT_SECRET = process.env.JWT_SECRET || "minilibrary_secret";

// --------------------
// VERIFY TOKEN MIDDLEWARE
function verifyToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  if (!authHeader) return res.status(401).json({ error: "No token provided" });

  const token = authHeader.split(" ")[1];
  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      console.error("JWT verification error:", err.message);
      return res.status(403).json({ error: "Invalid or expired token" });
    }
    req.userId = decoded.userId;
    next();
  });
}

// --------------------
// TEST ROUTE
app.get("/", (req, res) => res.send("✅ Backend running securely with JWT + Firestore"));

// --------------------
// AUTH ROUTES

// SIGNUP
app.post("/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password)
      return res.status(400).json({ message: "Name, email, password required" });

    const userSnap = await db.collection("users").where("email", "==", email).get();
    if (!userSnap.empty)
      return res.status(400).json({ message: "User already exists" });

    const hashedPassword = await bcrypt.hash(password, 10);
    const userRef = await db.collection("users").add({
      name,
      email,
      password: hashedPassword,
      createdAt: new Date().toISOString(), // store as readable string
    });

    res.status(200).json({ message: "Signup successful!", user: { id: userRef.id, name, email } });
  } catch (err) {
    console.error("Signup error:", err);
    res.status(500).json({ message: "Signup failed" });
  }
});

// LOGIN
app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ message: "Email and password required" });

    const usersSnap = await db.collection("users").where("email", "==", email).get();
    if (usersSnap.empty) return res.status(400).json({ message: "User not found" });

    const userDoc = usersSnap.docs[0];
    const userData = userDoc.data();

    const valid = await bcrypt.compare(password, userData.password);
    if (!valid) return res.status(400).json({ message: "Incorrect password" });

    const token = jwt.sign({ userId: userDoc.id }, JWT_SECRET, { expiresIn: "2h" });

    res.status(200).json({
      message: "Login successful!",
      token,
      user: { id: userDoc.id, name: userData.name, email },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Login failed" });
  }
});

// --------------------
// RESOURCE ROUTES (Protected)

// ADD RESOURCE
app.post("/add-resource", verifyToken, upload.single("file"), async (req, res) => {
  try {
    const { title, author, category } = req.body;
    const userId = req.userId;

    if (!title || !author)
      return res.status(400).json({ error: "Title and author required" });
    if (!req.file) return res.status(400).json({ error: "PDF file required" });

    const fileUrl = `http://localhost:${process.env.PORT || 3000}/uploads/${req.file.filename}`;
    const fileSize = req.file.size;

    // ✅ Fix: store createdAt as a human-readable date string
    const createdAt = new Date().toISOString();

    await db.collection("resources").add({
      title,
      author,
      category: category || "Uncategorized",
      link: fileUrl,
      size: fileSize,
      favorite: false,
      userId,
      createdAt,
    });

    res.status(200).json({ message: "✅ Resource added successfully!" });
  } catch (err) {
    console.error("Error adding resource:", err);
    res.status(500).json({ error: "Failed to add resource" });
  }
});

// GET RESOURCES (with safe date handling)
app.get("/get-resources", verifyToken, async (req, res) => {
  try {
    const userId = req.userId;
    const snapshot = await db.collection("resources").where("userId", "==", userId).get();

    const resources = snapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json(resources);
  } catch (err) {
    console.error("🔥 Error fetching resources:", err);
    res.status(500).json({ error: "Failed to fetch resources" });
  }
});

// TOGGLE FAVORITE
app.post("/toggle-favorite/:id", verifyToken, async (req, res) => {
  try {
    const { id } = req.params;
    const docRef = db.collection("resources").doc(id);
    const doc = await docRef.get();

    if (!doc.exists) return res.status(404).json({ error: "Resource not found" });

    await docRef.update({ favorite: !doc.data().favorite });
    res.json({ message: "Favorite updated!" });
  } catch (err) {
    console.error("Error toggling favorite:", err);
    res.status(500).json({ error: "Failed to toggle favorite" });
  }
});

// DELETE RESOURCE
app.delete("/delete-resource/:id", verifyToken, async (req, res) => {
  try {
    await db.collection("resources").doc(req.params.id).delete();
    res.json({ message: "Deleted successfully" });
  } catch (err) {
    console.error("Error deleting resource:", err);
    res.status(500).json({ error: "Failed to delete resource" });
  }
});

// --------------------
// START SERVER
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✅ Server running securely at http://localhost:${PORT}`));
