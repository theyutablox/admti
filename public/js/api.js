export async function api(path, method="GET", body=null) {
  const opts = { method, headers: { "Content-Type":"application/json" } };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.msg || "Erro");
  return data;
}

export function fmtTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString();
}