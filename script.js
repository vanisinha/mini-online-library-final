// =====================
// Mini Online Library (Connected to Backend)
// =====================

const API_BASE = "http://localhost:5000/api/resources";

// --------------------
// LOGIN SIMULATION
// --------------------
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    localStorage.setItem("loggedIn", "true");
    showDashboard();
  });
}

function showDashboard() {
  document.getElementById("loginSection").style.display = "none";
  document.getElementById("dashboardSection").style.display = "block";
  updateDashboard();
}

async function updateDashboard() {
  try {
    const res = await fetch(API_BASE);
    const data = await res.json();
    document.getElementById("totalResources").innerText = data.length;
    document.getElementById("totalFavorites").innerText = data.filter(r => r.favorite).length;
  } catch (err) {
    console.error("Error loading resources:", err);
  }
}

const logoutBtn = document.getElementById("logoutBtn");
if (logoutBtn) {
  logoutBtn.addEventListener("click", () => {
    localStorage.removeItem("loggedIn");
    location.reload();
  });
}

// --------------------
// ADD RESOURCE PAGE
// --------------------
const addResourceForm = document.getElementById("addResourceForm");
if (addResourceForm) {
  addResourceForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const title = addResourceForm.elements["title"].value;
    const category = addResourceForm.elements["category"].value;
    const description = addResourceForm.elements["description"].value;

    const newRes = { title, category, description, favorite: false };

    try {
      await fetch(API_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newRes),
      });
      alert("Resource added successfully!");
      addResourceForm.reset();
    } catch (err) {
      alert("Error adding resource.");
      console.error(err);
    }
  });
}

// --------------------
// VIEW RESOURCES PAGE
// --------------------
const resourceTable = document.getElementById("resourceTable");
if (resourceTable) {
  loadResources();
}

async function loadResources() {
  try {
    const res = await fetch(API_BASE);
    const resources = await res.json();
    renderTable(resources);
  } catch (err) {
    console.error("Error loading resources:", err);
  }
}

function renderTable(resources) {
  if (resources.length === 0) {
    const row = resourceTable.insertRow();
    const cell = row.insertCell(0);
    cell.colSpan = 4;
    cell.className = "text-center text-muted";
    cell.innerText = "No resources added yet.";
  } else {
    resources.forEach((r, i) => {
      const row = resourceTable.insertRow();
      row.insertCell(0).innerText = r.title;
      row.insertCell(1).innerText = r.category;
      row.insertCell(2).innerText = r.description;
      row.insertCell(3).innerHTML = `
        <button class="btn btn-sm btn-danger" onclick="deleteResource('${r.id}')">Delete</button>
      `;
    });
  }
}

async function deleteResource(id) {
  if (confirm("Delete this resource?")) {
    try {
      await fetch(`${API_BASE}/${id}`, { method: "DELETE" });
      alert("Deleted successfully");
      location.reload();
    } catch (err) {
      console.error("Error deleting:", err);
    }
  }
}
