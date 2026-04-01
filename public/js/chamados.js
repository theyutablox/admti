import { api, fmtTime } from "./api.js";

const filterType = document.querySelector("#filterType");
const search = document.querySelector("#search");
const viewActive = document.querySelector("#viewActive");
const viewHistory = document.querySelector("#viewHistory");
const toggleBtn = document.querySelector("#toggleHistory");
const pageTitle = document.querySelector("#pageTitle");
const pageSub = document.querySelector("#pageSub");

let showHistory = false;
let activeCache = [];
let closedCache = [];

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function badge(type) {
  if (type === "PROFESSOR") {
    return `<span class="badge"><span class="dot blue"></span>PROFESSOR</span>`;
  }
  return `<span class="badge"><span class="dot red"></span>SECRETARIA</span>`;
}

function getStatusInfo(ticket) {
  if (ticket.status === "ENCERRADO") {
    return { label: "Finalizado", className: "status-badge status-finalizado" };
  }
  if (ticket.started_at) {
    return { label: "Em atendimento", className: "status-badge status-iniciado" };
  }
  return { label: "Aguardando", className: "status-badge status-aguardando" };
}

function renderStatus(ticket) {
  const s = getStatusInfo(ticket);
  return `<span class="${s.className}">${s.label}</span>`;
}

function applyFilters(list) {
  const t = filterType.value;
  const q = search.value.trim().toLowerCase();

  return list.filter((x) => {
    if (t !== "ALL" && x.type !== t) return false;
    if (!q) return true;

    const blob = `${x.requester_name} ${x.room_or_location} ${x.subject} ${x.technician_name}`.toLowerCase();
    return blob.includes(q);
  });
}

function activeButtons(ticket) {
  if (ticket.started_at) {
    return `
      <div class="right" style="gap:8px">
        <button class="secondary" disabled style="width:auto;padding:8px 12px;border-radius:12px;opacity:.65;cursor:not-allowed;">Iniciado</button>
        <button class="danger" data-finish="${ticket.id}" style="width:auto;padding:8px 12px;border-radius:12px">Finalizar</button>
      </div>
    `;
  }

  return `
    <div class="right" style="gap:8px">
      <button class="secondary" data-start="${ticket.id}" style="width:auto;padding:8px 12px;border-radius:12px">Iniciar</button>
      <button class="danger" data-finish="${ticket.id}" style="width:auto;padding:8px 12px;border-radius:12px">Finalizar</button>
    </div>
  `;
}

function renderActive() {
  const tbody = document.querySelector("#activeTbl tbody");
  const list = applyFilters(activeCache);

  tbody.innerHTML = list.map((t) => `
    <tr>
      <td>${fmtTime(t.created_at)}</td>
      <td>${badge(t.type)}</td>
      <td>${escapeHtml(t.requester_name)}</td>
      <td>${escapeHtml(t.room_or_location)}</td>
      <td>${escapeHtml(t.subject)}</td>
      <td>${escapeHtml(t.technician_name)}</td>
      <td>${renderStatus(t)}</td>
      <td>${activeButtons(t)}</td>
    </tr>
  `).join("") || `<tr><td colspan="8" class="small">Sem chamados ativos.</td></tr>`;

  document.querySelectorAll("[data-start]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        btn.disabled = true;
        btn.textContent = "Iniciando...";
        await api(`/api/tickets/${btn.dataset.start}/start`, "POST");
        await refresh();
      } catch (e) {
        alert(e.message);
      }
    });
  });

  document.querySelectorAll("[data-finish]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        btn.disabled = true;
        btn.textContent = "Finalizando...";
        await api(`/api/tickets/${btn.dataset.finish}/finish`, "POST");
        await refresh();
      } catch (e) {
        alert(e.message);
      }
    });
  });
}

function renderClosed() {
  const tbody = document.querySelector("#closedTbl tbody");
  const list = applyFilters(closedCache);

  tbody.innerHTML = list.map((t) => `
    <tr>
      <td>${fmtTime(t.created_at)}</td>
      <td>${badge(t.type)}</td>
      <td>${escapeHtml(t.requester_name)}</td>
      <td>${escapeHtml(t.room_or_location)}</td>
      <td>${escapeHtml(t.subject)}</td>
      <td>${escapeHtml(t.technician_name)}</td>
      <td>${renderStatus(t)}</td>
      <td>${fmtTime(t.finished_at)}</td>
    </tr>
  `).join("") || `<tr><td colspan="8" class="small">Sem histórico.</td></tr>`;
}

function setMode(historyOn) {
  showHistory = historyOn;

  viewActive.style.display = historyOn ? "none" : "block";
  viewHistory.style.display = historyOn ? "block" : "none";

  toggleBtn.textContent = historyOn ? "Ver chamados" : "Ver histórico";
  toggleBtn.className = historyOn ? "secondary" : "danger";

  pageTitle.textContent = historyOn ? "Histórico (encerrados)" : "Chamados ativos";
  pageSub.textContent = historyOn
    ? "Histórico completo de atendimentos encerrados"
    : "Iniciar = começa atendimento • Finalizar = encerra chamado";

  toggleBtn.blur();
}

async function refresh() {
  activeCache = await api("/api/tickets/active");
  closedCache = await api("/api/tickets/closed");
  renderActive();
  renderClosed();
}

toggleBtn.addEventListener("click", () => {
  setMode(!showHistory);
});

filterType.addEventListener("change", () => {
  renderActive();
  renderClosed();
});

search.addEventListener("input", () => {
  renderActive();
  renderClosed();
});

document.querySelector("#btnClearHistory").addEventListener("click", async () => {
  const pass = prompt("Digite a senha raiz para limpar o histórico (encerrados):");
  if (!pass) return;

  try {
    await api("/api/tickets/clear-closed", "POST", { root_password: pass });
    await refresh();
    alert("Histórico limpo com sucesso.");
  } catch (e) {
    alert(e.message);
  }
});

let alertasArmados = false;

function armarAlertas() {
  if (alertasArmados) return;
  alertasArmados = true;

  const a = new Audio("/assets/alarm.mp3");
  a.volume = 0;
  a.play().catch(() => {});

  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().catch(() => {});
  }
}

["click", "touchstart", "keydown"].forEach((evt) => {
  document.addEventListener(evt, armarAlertas, { once: true });
});

function tocarAlarme() {
  const som = new Audio("/assets/alarm.mp3");
  som.volume = 1;
  som.currentTime = 0;
  som.play().catch(() => {});
}

function popupWindows(ticket) {
  if (!("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const tipo = ticket?.type || "CHAMADO";
  const nome = ticket?.requester_name || "—";
  const local = ticket?.room_or_location || "—";
  const assunto = ticket?.subject || "—";

  const n = new Notification("Novo chamado de suporte", {
    body: `${tipo} • ${nome}
${local}
${assunto}`,
    icon: "/assets/icon-192.png"
  });

  n.onclick = () => {
    window.focus();
    n.close();
  };

  setTimeout(() => n.close(), 8000);
}

function conectarSocket() {
  if (!window.io) return;
  const socket = window.io();

  socket.on("new_ticket", async (ticket) => {
    tocarAlarme();
    popupWindows(ticket);
    await refresh();
  });

  socket.on("ticket_updated", async () => {
    await refresh();
  });

  socket.on("history_cleared", async () => {
    await refresh();
  });
}

setMode(false);
refresh();
conectarSocket();
