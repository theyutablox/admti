import { api } from "./api.js";

const loginCard = document.querySelector("#loginCard");
const panel = document.querySelector("#panel");
const msg = document.querySelector("#msg");

let muted = false;
let chartInstance = null;
let socket = null;
const ADM_SESSION_KEY = "adm_authenticated";

function openAdminPanel() {
  loginCard.style.display = "none";
  panel.style.display = "block";
  setTab("tecnicos");
}

async function initAdminPanel() {
  await ensureNotificationPermission();
  await loadTechs();
  await loadSettings();
  await loadDashboard();
  await loadTechDashboard();
  bindSocketEvents();
}


function showToast(title, text) {
  const t = document.querySelector("#toast");
  t.innerHTML = `<b>${title}</b><div class="small">${text}</div>`;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 4500);
}

function playAlarmAlways() {
  if (muted) return;
  const a = new Audio("/assets/alarm.mp3");
  a.volume = 1.0;
  a.currentTime = 0;
  a.play().catch(() => {});
}

async function ensureNotificationPermission() {
  if (!("Notification" in window)) return;
  if (Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch {}
  }
}

function windowsPopup(title, body) {
  if (!("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  try {
    new Notification(title, {
      body,
      icon: "/assets/icon-192.png"
    });
  } catch {}
}

function setTab(tab) {
  document.querySelectorAll("[data-tab]").forEach((p) => p.classList.remove("active"));
  document.querySelector(`[data-tab="${tab}"]`).classList.add("active");

  const show = (id, ok) => {
    document.querySelector(id).style.display = ok ? "block" : "none";
  };

  show("#tab-tecnicos", tab === "tecnicos");
  show("#tab-senhas", tab === "senhas");
  show("#tab-dashtech", tab === "dashtech");
}

document.querySelectorAll("[data-tab]").forEach((p) => {
  p.addEventListener("click", () => setTab(p.dataset.tab));
});

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function loadTechs() {
  const techs = await api("/api/technicians");
  const list = document.querySelector("#techList");

  list.innerHTML = techs.map((t) => `
    <div class="techItem">
      <div class="techName">${escapeHtml(t.name)}</div>
      <button class="danger miniDanger" data-deltech="${t.id}">Remover</button>
    </div>
  `).join("") || `<div class="small">Nenhum técnico cadastrado.</div>`;

  document.querySelectorAll("[data-deltech]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.deltech;
      if (!confirm("Remover este técnico?")) return;

      const out = document.querySelector("#techMsg");
      out.textContent = "";

      try {
        const res = await fetch(`/api/technicians/${id}`, { method: "DELETE" });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.msg || "Erro ao remover");
        out.textContent = "Técnico removido.";
        await loadTechs();
      } catch (e) {
        out.textContent = e.message;
      }
    });
  });
}

async function loadSettings() {
  const s = await api("/api/settings");
  const get = (k) => s.find((x) => x.key === k)?.value || "";

  document.querySelector("#passProf").value = get("PASS_PROFESSOR");
  document.querySelector("#passSec").value = get("PASS_SECRETARIA");
  document.querySelector("#passAdm").value = get("PASS_ADM");
}

async function saveSettings() {
  await api("/api/settings", "POST", { key: "PASS_PROFESSOR", value: document.querySelector("#passProf").value });
  await api("/api/settings", "POST", { key: "PASS_SECRETARIA", value: document.querySelector("#passSec").value });
  await api("/api/settings", "POST", { key: "PASS_ADM", value: document.querySelector("#passAdm").value });

  document.querySelector("#passMsg").textContent = "Senhas salvas.";
  showToast("Configuração", "Senhas atualizadas.");
}

async function loadDashboard() {
  const stats = await api("/api/stats");

  document.querySelector("#kpiAtivos").textContent = stats.ativos;
  document.querySelector("#kpiEncerrados").textContent = stats.encerrados;
  document.querySelector("#kpiProf").textContent = stats.professor;
  document.querySelector("#kpiSec").textContent = stats.secretaria;

  const ctx = document.getElementById("chart");
  if (chartInstance) chartInstance.destroy();

  chartInstance = new Chart(ctx, {
    type: "bar",
    data: {
      labels: ["Professor", "Secretaria"],
      datasets: [{
        data: [stats.professor, stats.secretaria],
        backgroundColor: ["#3b82f6", "#ef4444"]
      }]
    },
    options: {
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true } }
    }
  });
}

async function loadTechDashboard() {
  const rows = await api("/api/stats/technicians");
  const tbody = document.querySelector("#techDashTbl tbody");

  tbody.innerHTML = rows.map((r) => `
    <tr>
      <td>${escapeHtml(r.technician)}</td>
      <td>${r.ativos}</td>
      <td>${r.encerrados}</td>
      <td>${r.total}</td>
    </tr>
  `).join("") || `<tr><td colspan="4" class="small">Sem dados.</td></tr>`;
}

function bindSocketEvents() {
  if (socket) return;

  socket = window.__appSocket || io();
  window.__appSocket = socket;

  socket.on("new_ticket", async (ticket) => {
    playAlarmAlways();
    showToast("Novo chamado!", `${ticket.type} • ${ticket.requester_name} • ${ticket.room_or_location}`);
    windowsPopup("Novo chamado de suporte", `${ticket.type} • ${ticket.requester_name} • ${ticket.subject}`);
    await loadDashboard();
    await loadTechDashboard();
  });

  socket.on("ticket_updated", async () => {
    await loadDashboard();
    await loadTechDashboard();
  });

  socket.on("history_cleared", async () => {
    await loadDashboard();
    await loadTechDashboard();
  });
}


document.querySelector("#btnLoginAdm").addEventListener("click", async () => {
  msg.textContent = "";

  try {
    const pass = document.querySelector("#pass").value;
    const r = await api("/api/login", "POST", { role: "ADM", password: pass });

    if (!r.ok) {
      msg.textContent = "Senha incorreta.";
      return;
    }

    sessionStorage.setItem(ADM_SESSION_KEY, "true");
    openAdminPanel();
    await initAdminPanel();
  } catch (e) {
    msg.textContent = e.message;
  }
});

document.querySelector("#testAlarm").addEventListener("click", () => playAlarmAlways());

document.querySelector("#mute").addEventListener("click", () => {
  muted = !muted;
  document.querySelector("#mute").textContent = muted ? "Ativar som" : "Silenciar";
});

document.querySelector("#addTech").addEventListener("click", async () => {
  const name = document.querySelector("#newTech").value.trim();
  const out = document.querySelector("#techMsg");
  out.textContent = "";

  if (!name) {
    out.textContent = "Digite um nome.";
    return;
  }

  try {
    await api("/api/technicians", "POST", { name });
    out.textContent = "Técnico adicionado.";
    document.querySelector("#newTech").value = "";
    await loadTechs();
  } catch (e) {
    out.textContent = e.message;
  }
});

document.querySelector("#savePass").addEventListener("click", saveSettings);

if (sessionStorage.getItem(ADM_SESSION_KEY) === "true") {
  openAdminPanel();
  initAdminPanel().catch((e) => {
    console.error(e);
    sessionStorage.removeItem(ADM_SESSION_KEY);
    loginCard.style.display = "block";
    panel.style.display = "none";
    msg.textContent = "Faça login novamente.";
  });
}
