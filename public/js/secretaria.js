import { api } from "./api.js";

const techSel = document.querySelector("#tech");
const check = document.querySelector("#check");

check.classList.remove("show");

async function loadTechs() {
  const techs = await api("/api/technicians");
  techSel.innerHTML = techs.map((t) => `<option value="${t.name}">${t.name}</option>`).join("");
}


loadTechs();

document.querySelector("#send").addEventListener("click", async () => {
  check.classList.remove("show");

  const payload = {
    type: "SECRETARIA",
    requester_name: document.querySelector("#name").value.trim(),
    room_or_location: document.querySelector("#loc").value.trim(),
    subject: document.querySelector("#subject").value.trim(),
    technician_name: techSel.value
  };

  if (!payload.requester_name || !payload.room_or_location || !payload.subject) {
    alert("Preencha tudo.");
    return;
  }

  await api("/api/tickets", "POST", payload);
  check.classList.add("show");
});