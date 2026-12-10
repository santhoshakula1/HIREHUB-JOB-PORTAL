async function readError(response) {
  const data = await response.json().catch(() => ({}));
  if (Array.isArray(data.detail)) {
    const error = data.detail[0];
    const field = error?.loc?.at(-1);              // last item of loc = the field name, e.g. "title"
    return field ? `${field}: ${error.msg}` : (error?.msg || "Invalid input");
  }
  return data.detail || "Request failed";
}

const registerForm = document.getElementById("register-form");
if (registerForm) {
  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const button = registerForm.querySelector("button[type='submit']");
    button.disabled = true;                      // block a second click
    button.textContent = "Creating account...";  // show the user something is happening

    const form = new FormData(registerForm);
    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          password: form.get("password"),
          role: form.get("role"),
        }),
      });

      if (response.ok) {
        window.location.href = "/login";
        return;                                  
      }
      alert(await readError(response));
    } catch (error) {
      alert("Network error. Please check your internet and try again.");
    }

    button.disabled = false;                     
    button.textContent = "Register";
  });
}

const loginForm = document.getElementById("login-form");
if (loginForm) {
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(loginForm);
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: form.get("email"),
        password: form.get("password"),
      }),
    });

    if (response.ok) {
      const data = await response.json();
      localStorage.setItem("access_token", data.access_token);

           const next = new URLSearchParams(window.location.search).get("next");
      let safeNext = null;
      if (next) {
        const url = new URL(next, window.location.origin);
        if (url.origin === window.location.origin) {
          safeNext = url.href;
        }
      }

      if (safeNext) {
        window.location.href = safeNext;
      } else if (getRole() === "recruiter") {
        window.location.href = "/recruiter/my-jobs";
      } else {
        window.location.href = "/my-applications";
      }
    } else {
      alert(await readError(response));
    }
  });
}

const postJobForm = document.getElementById("post-job-form");
if (postJobForm) {
  postJobForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const token = getToken();
    if (!token) {
      window.location.href = "/login?next=/recruiter/post-job";
      return;
    }

    const form = new FormData(postJobForm);
    const payload = Object.fromEntries(form.entries());
    const response = await fetch("/api/jobs", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    if (response.ok) {
      window.location.href = "/recruiter/my-jobs";
    } else if (response.status === 401) {
      localStorage.removeItem("access_token");
      window.location.href = "/login?next=/recruiter/post-job";
    } else {
      alert(await readError(response));
    }
  });
}

const applicationsList = document.getElementById("applications-list");
if (applicationsList) {
  loadMyApplications();
}

async function loadMyApplications() {
  const response = await fetch("/api/my-applications", {
    headers: { "Authorization": `Bearer ${getToken()}` },
  });

  if (response.status === 401) {
    localStorage.removeItem("access_token");
    window.location.href = "/login?next=/my-applications";
    return;
  }
  if (!response.ok) {
    applicationsList.textContent = await readError(response);
    return;
  }

  const applications = await response.json();
  applicationsList.textContent = "";

  if (applications.length === 0) {
    applicationsList.textContent = "You have not applied to any jobs yet.";
    return;
  }

  for (const item of applications) {
    const card = document.createElement("div");
    card.className = "application-card";

    const title = document.createElement("h3");
    const link = document.createElement("a");
    link.href = `/jobs/${item.job.id}`;
    link.textContent = item.job.title;
    title.appendChild(link);

    const details = document.createElement("p");
    details.textContent = `${item.job.company} · ${item.job.location} · ${item.job.salary}`;

    const meta = document.createElement("p");
    const status = document.createElement("span");
    status.className = `application-status status-${item.status}`;
    status.textContent = item.status;
    const appliedOn = new Date(item.applied_at).toLocaleDateString("en-IN", {
      day: "numeric", month: "short", year: "numeric",
    });
    meta.append("Status: ", status, ` · Applied on ${appliedOn}`);

    card.append(title, details, meta);
    applicationsList.appendChild(card);
  }
}

const applyArea = document.getElementById("apply-area");
if (applyArea) {
  setupApplyButton();
}

async function setupApplyButton() {
  const jobId = Number(applyArea.dataset.jobId);
  const button = document.getElementById("apply-btn");
  const message = document.getElementById("apply-message");
  const role = getRole();

  // Recruiters cannot apply, so hide the whole area
  if (role === "recruiter") {
    applyArea.hidden = true;
    return;
  }

  function markApplied() {
    button.disabled = true;
    button.textContent = "Applied ✓";
    message.textContent = "";
    const link = document.createElement("a");
    link.href = "/my-applications";
    link.textContent = "View my applications";
    message.append("Your application is submitted. ", link);
  }

  // Not logged in: send to login, then come back to this job
  if (!role) {
    button.textContent = "Login to Apply";
    button.addEventListener("click", () => {
      window.location.href = `/login?next=/jobs/${jobId}`;
    });
    return;
  }

  // Job seeker: did they already apply to this job?
  const check = await fetch("/api/my-applications", {
    headers: { "Authorization": `Bearer ${getToken()}` },
  });
  if (check.ok) {
    const mine = await check.json();
    if (mine.some((item) => item.job_id === jobId)) {
      markApplied();
      return;
    }
  }

  button.addEventListener("click", async () => {
    button.disabled = true;
    const response = await fetch(`/api/jobs/${jobId}/apply`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${getToken()}` },
    });

    if (response.ok || response.status === 409) {
      markApplied();
    } else if (response.status === 401) {
      localStorage.removeItem("access_token");
      window.location.href = `/login?next=/jobs/${jobId}`;
    } else {
      button.disabled = false;
      message.textContent = await readError(response);
    }
  });
}

const applicantsList = document.getElementById("applicants-list");
if (applicantsList) {
  loadApplicants();
}

async function loadApplicants() {
  const jobId = Number(applicantsList.dataset.jobId);
  const response = await fetch(`/api/jobs/${jobId}/applications`, {
    headers: { "Authorization": `Bearer ${getToken()}` },
  });

  if (response.status === 401) {
    localStorage.removeItem("access_token");
    window.location.href = `/login?next=/recruiter/jobs/${jobId}/applicants`;
    return;
  }
  if (!response.ok) {
    applicantsList.textContent = await readError(response);
    return;
  }

  const applicants = await response.json();
  applicantsList.textContent = "";

  if (applicants.length === 0) {
    applicantsList.textContent = "No one has applied to this job yet.";
    return;
  }

  for (const item of applicants) {
    const card = document.createElement("div");
    card.className = "application-card";

    const name = document.createElement("h3");
    name.textContent = item.applicant.name;

    const email = document.createElement("p");
    const emailLink = document.createElement("a");
    emailLink.href = `mailto:${item.applicant.email}`;
    emailLink.textContent = item.applicant.email;
    email.appendChild(emailLink);

    const meta = document.createElement("p");
    const status = document.createElement("span");
    status.className = `application-status status-${item.status}`;
    status.textContent = item.status;
    const appliedOn = new Date(item.applied_at).toLocaleDateString("en-IN", {
      day: "numeric", month: "short", year: "numeric",
    });
    meta.append("Status: ", status, ` · Applied on ${appliedOn}`);

    const actions = document.createElement("p");
    const message = document.createElement("span");

    for (const [label, newStatus] of [["Shortlist", "shortlisted"], ["Reject", "rejected"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.textContent = label;

      button.addEventListener("click", async () => {
        button.disabled = true;
        const result = await fetch(`/api/applications/${item.id}/status`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${getToken()}`,
          },
          body: JSON.stringify({ status: newStatus }),
        });
        button.disabled = false;

        if (result.ok) {
          status.textContent = newStatus;
          status.className = `application-status status-${newStatus}`;
          message.textContent = "";
        } else if (result.status === 401) {
          localStorage.removeItem("access_token");
          window.location.href = `/login?next=/recruiter/jobs/${jobId}/applicants`;
        } else {
          message.textContent = await readError(result);
        }
      });

      actions.appendChild(button);
      actions.append(" ");
    }
    actions.appendChild(message);

    card.append(name, email, meta, actions);
    applicantsList.appendChild(card);
  }
}

const myJobsList = document.getElementById("my-jobs-list");
if (myJobsList) {
  loadMyJobs().catch((error) => {
    myJobsList.textContent = `Could not load your jobs: ${error.message}`;
    console.error(error);
  });
}

async function loadMyJobs() {
  const response = await fetch("/api/my-jobs", {
    headers: { "Authorization": `Bearer ${getToken()}` },
  });

  if (response.status === 401) {
    localStorage.removeItem("access_token");
    window.location.href = "/login?next=/recruiter/my-jobs";
    return;
  }
  if (!response.ok) {
    myJobsList.textContent = `Could not load your jobs (${response.status}): ${await readError(response)}`;
    return;
  }

  const jobs = await response.json();
  myJobsList.textContent = "";

  if (jobs.length === 0) {
    myJobsList.textContent =
      "You have not posted any jobs yet with this account. " +
      "If you just posted one, you may be logged in as a different recruiter.";
    return;
  }

  for (const job of jobs) {
    const card = document.createElement("div");
    card.className = "application-card";

    const title = document.createElement("h3");
    const link = document.createElement("a");
    link.href = `/jobs/${job.id}`;
    link.textContent = job.title;
    title.appendChild(link);

    const details = document.createElement("p");
    details.textContent = `${job.company} · ${job.location} · ${job.salary}`;

    const count = document.createElement("p");
    const applicantsLink = document.createElement("a");
    applicantsLink.href = `/recruiter/jobs/${job.id}/applicants`;
    applicantsLink.textContent = `View applicants (${job.applicant_count})`;
    count.appendChild(applicantsLink);

    const actions = document.createElement("p");

    const editLink = document.createElement("a");
    editLink.href = `/recruiter/jobs/${job.id}/edit`;
    editLink.className = "btn btn-edit";
    editLink.textContent = "Edit";

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-delete";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteJob(job, card, deleteButton));

    actions.append(editLink, " ", deleteButton);

    card.append(title, details, count, actions);
    myJobsList.appendChild(card);
  }
}

async function deleteJob(job, card, button) {
  const sure = confirm(`Delete "${job.title}"? Its applications will also be deleted.`);
  if (!sure) return;

  button.disabled = true;
  try {
    const response = await fetch(`/api/jobs/${job.id}`, {
      method: "DELETE",
      headers: { "Authorization": `Bearer ${getToken()}` },
    });

    if (response.ok) {
      card.remove();
      if (myJobsList.children.length === 0) {
        myJobsList.textContent = "You have no jobs posted.";
      }
      return;
    }
    if (response.status === 401) {
      localStorage.removeItem("access_token");
      window.location.href = "/login?next=/recruiter/my-jobs";
      return;
    }
    alert(await readError(response));
  } catch (error) {
    alert("Network error. Please check your internet and try again.");
  }
  button.disabled = false;
}

const editJobForm = document.getElementById("edit-job-form");
if (editJobForm) {
  editJobForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const jobId = Number(editJobForm.dataset.jobId);
    const loginUrl = `/login?next=/recruiter/jobs/${jobId}/edit`;
    const token = getToken();
    if (!token) {
      window.location.href = loginUrl;
      return;
    }

    const button = editJobForm.querySelector("button[type='submit']");
    button.disabled = true;
    const payload = Object.fromEntries(new FormData(editJobForm).entries());
    try {
      const response = await fetch(`/api/jobs/${jobId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        window.location.href = "/recruiter/my-jobs";
        return;
      }
      if (response.status === 401) {
        localStorage.removeItem("access_token");
        window.location.href = loginUrl;
        return;
      }
      alert(await readError(response));
    } catch (error) {
      alert("Network error. Please check your internet and try again.");
    }
    button.disabled = false;
  });
}