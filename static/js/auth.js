function getToken() {
  return localStorage.getItem("access_token");
}

function getRole() {
  const token = getToken();
  if (!token) return null;
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(base64)).role;
  } catch (e) {
    return null;
  }
}
function logout() {
  localStorage.removeItem("access_token");
  window.location.href = "/login";
}

function updateNavbar() {
  const role = getRole();

  document.querySelectorAll("[data-show]").forEach((element) => {
    const rule = element.dataset.show;
    if (rule === "guest") element.hidden = Boolean(role);
    else if (rule === "user") element.hidden = !role;
    else element.hidden = role !== rule;
  });

  const logoutLink = document.getElementById("logout-link");
  if (logoutLink) {
    logoutLink.addEventListener("click", (event) => {
      event.preventDefault();
      logout();
    });
  }
}

document.addEventListener("DOMContentLoaded", updateNavbar);