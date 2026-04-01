import { api } from "./api.js";

const role = document.querySelector("#role");
const pass = document.querySelector("#pass");
const msg = document.querySelector("#msg");

document.querySelector("#btnLogin").addEventListener("click", async () => {
  msg.textContent = "";
  try{
    const r = await api("/api/login", "POST", { role: role.value, password: pass.value });
    if (!r.ok) return msg.textContent = "Senha incorreta.";

    if (role.value === "PROFESSOR") location.href = "/professor.html";
    if (role.value === "SECRETARIA") location.href = "/secretaria.html";
  }catch(e){
    msg.textContent = e.message;
  }
});