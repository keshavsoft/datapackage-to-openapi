const idEl = document.getElementById("id-input");
const numberEl = document.getElementById("number-input");
const dateEl = document.getElementById("date-input");
const refEl = document.getElementById("ref-input");
const statusPill = document.getElementById("status-pill");
const locationLine = document.getElementById("location-line");
const outputEl = document.getElementById("output");

const today = new Date();
dateEl.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

async function run(label, url, options = {}) {
  statusPill.textContent = `Sending ${label}…`;
  locationLine.textContent = "";
  try {
    const res = await fetch(url, options);
    const location = res.headers.get("location");
    statusPill.textContent = `${label} → HTTP ${res.status} ${res.statusText}`;
    statusPill.className = res.ok ? "status-pill ok" : "status-pill err";
    locationLine.textContent = location ? `Location: ${location}` : "";

    if (res.status === 204) {
      outputEl.textContent = "(204 No Content)";
      return null;
    }

    const text = await res.text();
    try {
      const json = JSON.parse(text);
      outputEl.textContent = JSON.stringify(json, null, 2);
      return json;
    } catch {
      outputEl.textContent = text;
      return null;
    }
  } catch (err) {
    statusPill.textContent = `Error: ${err.message}`;
    statusPill.className = "status-pill err";
    outputEl.textContent = String(err);
    return null;
  }
}

document.getElementById("btn-list").addEventListener("click", () => {
  run("GET /vouchers", "/api/v1/vouchers", { cache: "no-store" });
});

document.getElementById("btn-get").addEventListener("click", () => {
  const id = encodeURIComponent(idEl.value.trim());
  run("GET /vouchers/{id}", `/api/v1/vouchers/${id}`, { cache: "no-store" });
});

document.getElementById("btn-create").addEventListener("click", async () => {
  const body = {
    voucherNumber: numberEl.value.trim(),
    voucherDate: dateEl.value
  };
  const reference = refEl.value.trim();
  if (reference) body.reference = reference;

  const data = await run("POST /vouchers", "/api/v1/vouchers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (data?.id !== undefined) idEl.value = String(data.id);
});

document.getElementById("btn-patch").addEventListener("click", () => {
  const id = encodeURIComponent(idEl.value.trim());
  const body = {};
  if (numberEl.value.trim()) body.voucherNumber = numberEl.value.trim();
  if (dateEl.value) body.voucherDate = dateEl.value;
  if (refEl.value.trim()) body.reference = refEl.value.trim();

  run("PATCH /vouchers/{id}", `/api/v1/vouchers/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
});

document.getElementById("btn-delete").addEventListener("click", () => {
  const id = encodeURIComponent(idEl.value.trim());
  run("DELETE /vouchers/{id}", `/api/v1/vouchers/${id}`, { method: "DELETE" });
});
