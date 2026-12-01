# HireHub – Job Portal

A full-stack job portal built with **FastAPI**, **PostgreSQL** and **SQLAlchemy**. Recruiters post jobs and manage applicants. Job seekers search jobs, apply with one click and track their application status.

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-D71F00?logo=sqlalchemy&logoColor=white)
![JWT](https://img.shields.io/badge/Auth-JWT-000000?logo=jsonwebtokens&logoColor=white)

![HireHub jobs page](screenshots/jobs.png)

---

## Features

### For job seekers
- Register and log in (role: **Job Seeker**)
- Browse all jobs and **search by job title**
- View full job details and **apply with one click**
- **My Applications** page showing the status of every application: `applied`, `shortlisted` or `rejected`
- You can't apply to the same job twice (blocked in both the code and the database)

### For recruiters
- Register and log in (role: **Recruiter**)
- **Post new jobs** (title, company, location, salary, description, requirements)
- **My Jobs** dashboard with the number of applicants for each job
- View the applicants for each job and **shortlist or reject** them
- Edit and delete your own jobs through the REST API

### Security
- Passwords hashed with **Argon2** (using `pwdlib`). Plain-text passwords are never stored.
- **JWT** login tokens that expire after 60 minutes
- **Role-based access**: only recruiters can post jobs, only job seekers can apply
- **Ownership checks**: a recruiter can only edit, delete or view applicants for their own jobs (returns `403` otherwise)
- **Input validation** with Pydantic (spaces are stripped before length checks, emails are validated)
- Safe login redirects (`?next=` only accepts links on this site) and XSS-safe rendering (Jinja autoescape and `textContent` in JavaScript)

---

## Screenshots

| Job seeker: job details | Job seeker: My Applications |
|---|---|
| ![Job details](screenshots/job_details.png) | ![My applications](screenshots/my_applications.png) |

| Recruiter: My Jobs | Recruiter: Applicants |
|---|---|
| ![My jobs](screenshots/recruiter_my_jobs.png) | ![Applicants](screenshots/recruiter_applicants.png) |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python, FastAPI, Uvicorn |
| Database | PostgreSQL (SQLite also works for quick local testing) |
| ORM | SQLAlchemy 2 |
| Validation | Pydantic v2 |
| Authentication | JWT (PyJWT), Argon2 password hashing (pwdlib) |
| Frontend | Jinja2 templates, HTML, CSS, vanilla JavaScript (Fetch API) |

---

## How It Works

1. **Pages** (`/jobs`, `/login` …) are HTML rendered on the server with Jinja2.
2. **Actions** (login, apply, post job …) are sent by JavaScript to the **REST API** (`/api/...`) as JSON.
3. On login, the API returns a **JWT**. The browser stores it and sends it in the `Authorization: Bearer <token>` header.
4. FastAPI dependencies (`get_current_user`, `require_recruiter`, `require_job_seeker`) check the token, load the user from the database, and allow or block the request.

### Database design

```mermaid
erDiagram
    USERS ||--o{ JOBS : "posts (recruiter)"
    USERS ||--o{ APPLICATIONS : "submits (job seeker)"
    JOBS ||--o{ APPLICATIONS : "receives"

    USERS {
        int id PK
        string name
        string email UK
        string password "Argon2 hash"
        string role "recruiter or job_seeker"
    }
    JOBS {
        int id PK
        int recruiter_id FK
        string title
        string company
        text description
        string location
        string salary
        text requirements
    }
    APPLICATIONS {
        int id PK
        int job_id FK
        int user_id FK
        string status "applied, shortlisted or rejected"
        datetime applied_at
    }
```

- A user can apply to a job **only once** (unique constraint on `job_id + user_id`).
- Deleting a job also deletes its applications (SQLAlchemy `cascade="all, delete-orphan"`).

---

## Getting Started

### Prerequisites
- Python 3.11 or newer
- PostgreSQL (optional: you can use SQLite to try the app quickly)

### 1. Clone the repository
```bash
git clone https://github.com/santhoshakula1/HIREHUB-JOB-PORTAL.git
cd HIREHUB-JOB-PORTAL
```

### 2. Create and activate a virtual environment
```bash
python -m venv .venv

# Windows
.venv\Scripts\activate

# macOS / Linux
source .venv/bin/activate
```

### 3. Install dependencies
```bash
pip install -r requirements.txt
```

### 4. Create the database (PostgreSQL)
```sql
CREATE DATABASE hirehub_db;
```
The tables are created automatically when the app starts.

### 5. Set up environment variables
Copy the example file and fill in your own values:
```bash
# Windows
copy .env.example .env

# macOS / Linux
cp .env.example .env
```
Generate a secret key for signing login tokens:
```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

| Variable | Description | Example |
|---|---|---|
| `DATABASE_URL` | Database connection string | `postgresql://postgres:YOUR_PASSWORD@localhost:5432/hirehub_db` |
| `SECRET_KEY` | Long random string used to sign JWTs | output of the command above |

> **Just want to try it?** Use `DATABASE_URL=sqlite:///./hirehub.db`. No database server is needed.

### 6. Run the app
```bash
uvicorn main:app --reload
```
- App: <http://127.0.0.1:8000>
- Interactive API docs (Swagger UI): <http://127.0.0.1:8000/docs>

Register one **Recruiter** and one **Job Seeker** account to try both flows.

---

## API Endpoints

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/api/register` | Public | Create an account (recruiter or job seeker) |
| POST | `/api/login` | Public | Log in and receive a JWT |
| GET | `/api/jobs` | Public | List all jobs (newest first) |
| GET | `/api/jobs/{job_id}` | Public | Get one job |
| POST | `/api/jobs` | Recruiter | Post a new job |
| PUT | `/api/jobs/{job_id}` | Recruiter (owner) | Update a job |
| DELETE | `/api/jobs/{job_id}` | Recruiter (owner) | Delete a job and its applications |
| GET | `/api/my-jobs` | Recruiter | My posted jobs with applicant counts |
| GET | `/api/jobs/{job_id}/applications` | Recruiter (owner) | Applicants for a job |
| PATCH | `/api/applications/{application_id}/status` | Recruiter (owner) | Set status: `applied`, `shortlisted` or `rejected` |
| POST | `/api/jobs/{job_id}/apply` | Job seeker | Apply to a job |
| GET | `/api/my-applications` | Job seeker | My applications with job details |

---

## Project Structure

```
HIREHUB-JOB-PORTAL/
├── main.py                # FastAPI app: page routes and REST API
├── schemas.py             # Pydantic models for request validation and responses
├── requirements.txt
├── .env.example           # Template for environment variables
├── auth/
│   ├── security.py        # Password hashing (Argon2), JWT create/decode
│   └── dependencies.py    # get_current_user, require_recruiter, require_job_seeker
├── database/
│   └── database.py        # Engine, session and get_db dependency
├── models/
│   ├── user.py            # User (recruiter or job seeker)
│   ├── job.py             # Job posted by a recruiter
│   └── application.py     # A job seeker's application to a job
├── templates/             # Jinja2 HTML pages
├── static/
│   ├── css/style.css
│   └── js/
│       ├── auth.js        # Token storage and role-based navbar
│       └── app.js         # Forms and API calls (Fetch API)
└── screenshots/           # Images used in this README
```

---

## Challenges I Solved

- **Race condition on registration.** Two simultaneous sign-ups with the same email (for example, a double-click) both passed the "email exists?" check, and the second one crashed with a 500 error. I fixed it by relying on the database's unique constraint and catching `IntegrityError` to return a clean `400`, and I disabled the button while the request is running. I confirmed the fix with a script that sends 10 registrations at the same time.
- **Orphaned applications after deleting a job.** The cascade delete depended only on the database, and SQLite doesn't enforce foreign keys by default. I added a SQLAlchemy relationship with `cascade="all, delete-orphan"` so applications are deleted with their job on any database.
- **Values made only of spaces passed validation.** `min_length` counted spaces as characters, so names like `"   "` were saved as empty. I moved whitespace stripping into Pydantic so values are cleaned *before* they are validated.

---

## Future Improvements

- [ ] Search by company and location, plus filters
- [ ] Pagination for the job list
- [ ] Database migrations with Alembic
- [ ] Automated tests with pytest and GitHub Actions CI
- [ ] Resume upload when applying
- [ ] Live deployment

---

## Author

**Santhosh Akula**
- GitHub: [@santhoshakula1](https://github.com/santhoshakula1)
- LinkedIn: [add your LinkedIn profile link here](https://www.linkedin.com/)
