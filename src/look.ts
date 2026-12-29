// Preview only: ?hub=2&lobby=1&logo=2 swaps between the designs being compared.
const q = new URLSearchParams(location.search);
for (const k of ["hub", "lobby", "logo"]) {
  const v = q.get(k) ?? sessionStorage.getItem("look-" + k) ?? "1";
  sessionStorage.setItem("look-" + k, v);
  document.documentElement.dataset[k] = v;
}
export const look = (k: "hub" | "lobby" | "logo") => document.documentElement.dataset[k]!;
