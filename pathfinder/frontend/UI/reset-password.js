(() => {
  "use strict";
  const url = "https://gnpurfdfxfhzhisiqqez.supabase.co";
  const key = "sb_publishable_38ZHMsAA0_iPSa6ex9YKuQ_CCTmNjMW";
  const form = document.getElementById("reset-form");
  const message = document.getElementById("recovery-message");
  const password = document.getElementById("new-password");
  const confirmPassword = document.getElementById("confirm-password");
  const params = new URLSearchParams(location.hash.slice(1));
  let token = params.get("access_token");
  const recovery = params.get("type") === "recovery";
  // Remove tokens from the address bar immediately. Never persist a recovery session.
  history.replaceState(null, "", location.pathname);
  for (const name of ["pathfinder-authenticated", "pathfinder-auth-version", "pathfinder-supabase-access-token", "pathfinder-supabase-refresh-token", "pathfinder-supabase-token-expiry"]) sessionStorage.removeItem(name);
  const headers = () => ({ apikey: key, Authorization: "Bearer " + token, "Content-Type": "application/json" });
  async function initialize() {
    if (!recovery || !token) {
      message.textContent = "This recovery link is invalid or expired. Request a new link from the sign-in page.";
      return;
    }
    try {
      const response = await fetch(url + "/auth/v1/user", { headers: headers(), cache: "no-store" });
      if (!response.ok) throw new Error("Invalid recovery session");
      message.textContent = "Enter a new password with at least 12 characters.";
      form.hidden = false;
    } catch {
      token = null;
      message.textContent = "This recovery link could not be verified. Request a new link.";
    }
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!token) return;
    if (password.value.length < 12 || password.value !== confirmPassword.value) {
      message.textContent = "Use at least 12 characters and make sure both passwords match.";
      return;
    }
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const response = await fetch(url + "/auth/v1/user", {
        method: "PUT", headers: headers(), body: JSON.stringify({ password: password.value })
      });
      if (!response.ok) {
        message.textContent = "The password could not be updated. Use a new password or request a fresh recovery link.";
        return;
      }
      let signedOut = false;
      try {
        const result = await fetch(url + "/auth/v1/logout?scope=global", { method: "POST", headers: headers() });
        signedOut = result.ok;
      } catch {}
      token = null;
      form.reset();
      form.hidden = true;
      message.textContent = signedOut
        ? "Password updated. Return to sign in with your new password."
        : "Password updated. Other sessions could not be revoked automatically. Contact the PathFinder team if needed.";
    } catch {
      message.textContent = "Unable to update your password right now. Please retry.";
    } finally { button.disabled = false; }
  });
  initialize();
})();
