from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from sqlalchemy.orm import Session
from sqlalchemy.orm import Session, joinedload
from auth.dependencies import require_recruiter
from auth.security import create_access_token, hash_password, verify_password
from database.database import Base, engine, get_db
from models.job import Job
from models.user import User
from models.application import Application
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func

from auth.dependencies import require_job_seeker, require_recruiter

from schemas import (
    
    MyJobOut,
    StatusUpdate,
    ApplicantOut,
    ApplicationOut,
    MyApplicationOut,
    JobCreate,
    JobOut,
    JobUpdate,
    LoginRequest,
    TokenResponse,
    UserCreate,
    UserOut,
)

Base.metadata.create_all(bind=engine)

app = FastAPI(title="HireHub Job Portal")
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")


@app.get("/")
def home(request: Request):
    return templates.TemplateResponse(request=request, name="index.html", context={})


@app.get("/jobs")
def jobs_page(request: Request, q: str = "", db: Session = Depends(get_db)):
    query = db.query(Job)

    search = q.strip()
    if search:
        query = query.filter(Job.title.icontains(search, autoescape=True))

    jobs = query.order_by(Job.id.desc()).all()
    return templates.TemplateResponse(
        request=request, name="jobs.html", context={"jobs": jobs}
    )


@app.get("/jobs/{job_id}")
def job_details(job_id: int, request: Request, db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return templates.TemplateResponse(
        request=request, name="job_details.html", context={"job": job}
    )


@app.get("/register")
def register_page(request: Request):
    return templates.TemplateResponse(request=request, name="register.html", context={})


@app.get("/login")
def login_page(request: Request):
    return templates.TemplateResponse(request=request, name="login.html", context={})


@app.get("/recruiter/post-job")
def post_job_page(request: Request):
    return templates.TemplateResponse(request=request, name="post_job.html", context={})


@app.get("/recruiter/jobs/{job_id}/edit")
def edit_job_page(job_id: int, request: Request, db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return templates.TemplateResponse(
        request=request, name="edit_job.html", context={"job": job}
    )


@app.post("/api/register", response_model=UserOut, status_code=201)
def register_user(user: UserCreate, db: Session = Depends(get_db)):
    email = user.email.lower()

    existing_user = db.query(User).filter(User.email == email).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = User(
        name=user.name.strip(),
        email=email,
        password=hash_password(user.password),
        role=user.role,
    )
    db.add(new_user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Email already registered")
    db.refresh(new_user)
    return new_user

@app.post("/api/login", response_model=TokenResponse)
def login_user(login_data: LoginRequest, db: Session = Depends(get_db)):
    email = login_data.email.lower()
    user = db.query(User).filter(User.email == email).first()
    if user is None or not verify_password(login_data.password, user.password):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_access_token({"sub": str(user.id), "role": user.role})
    return {"access_token": token, "token_type": "bearer"}


@app.get("/api/jobs", response_model=list[JobOut])
def list_jobs(db: Session = Depends(get_db)):
    return db.query(Job).order_by(Job.id.desc()).all()


@app.get("/api/jobs/{job_id}", response_model=JobOut)
def get_job(job_id: int, db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@app.post("/api/jobs", response_model=JobOut, status_code=201)
def create_job(
    job: JobCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_recruiter),
):
    new_job = Job(recruiter_id=current_user.id, **job.model_dump())
    db.add(new_job)
    db.commit()
    db.refresh(new_job)
    return new_job


@app.put("/api/jobs/{job_id}", response_model=JobOut)
def update_job(
    job_id: int,
    updated_job: JobUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_recruiter),
):
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.recruiter_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only update your own jobs")

    for field, value in updated_job.model_dump().items():
        setattr(job, field, value)
    db.commit()
    db.refresh(job)
    return job


@app.delete("/api/jobs/{job_id}")
def delete_job(
    job_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_recruiter),
):
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.recruiter_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only delete your own jobs")

    db.delete(job)
    db.commit()
    return {"message": "Job deleted successfully"}
@app.post("/api/jobs/{job_id}/apply", response_model=ApplicationOut, status_code=201)
def apply_to_job(
    job_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_job_seeker),
):
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")

    already_applied = (
        db.query(Application)
        .filter(
            Application.job_id == job_id,
            Application.user_id == current_user.id,
        )
        .first()
    )
    if already_applied:
        raise HTTPException(status_code=409, detail="You have already applied to this job")

    application = Application(job_id=job_id, user_id=current_user.id)
    db.add(application)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="You have already applied to this job")
    db.refresh(application)
    return application
@app.get("/api/my-applications", response_model=list[MyApplicationOut])
def my_applications(
    db: Session = Depends(get_db),
    current_user=Depends(require_job_seeker),
):
    return (
        db.query(Application)
        .options(joinedload(Application.job))
        .filter(Application.user_id == current_user.id)
        .order_by(Application.id.desc())
        .all()
    )
@app.get("/my-applications")
def my_applications_page(request: Request):
    return templates.TemplateResponse(
        request=request, name="my_applications.html", context={}
    )
    
@app.get("/api/jobs/{job_id}/applications", response_model=list[ApplicantOut])
def job_applications(
    job_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_recruiter),
):
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.recruiter_id != current_user.id:
        raise HTTPException(
            status_code=403, detail="You can only view applicants of your own jobs"
        )

    return (
        db.query(Application)
        .options(joinedload(Application.applicant))
        .filter(Application.job_id == job_id)
        .order_by(Application.id.desc())
        .all()
    )
    
@app.get("/recruiter/jobs/{job_id}/applicants")
def applicants_page(job_id: int, request: Request, db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return templates.TemplateResponse(
        request=request, name="applicants.html", context={"job": job}
    )
@app.patch("/api/applications/{application_id}/status", response_model=ApplicantOut)
def update_application_status(
    application_id: int,
    data: StatusUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_recruiter),
):
    application = db.get(Application, application_id)
    if application is None:
        raise HTTPException(status_code=404, detail="Application not found")
    if application.job.recruiter_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="You can only update applications for your own jobs",
        )

    application.status = data.status
    db.commit()
    db.refresh(application)
    return application
@app.get("/recruiter/my-jobs")
def my_jobs_page(request: Request):
    return templates.TemplateResponse(request=request, name="my_jobs.html", context={})


@app.get("/api/my-jobs", response_model=list[MyJobOut])
def my_jobs(
    db: Session = Depends(get_db),
    current_user=Depends(require_recruiter),
):
    rows = (
        db.query(Job, func.count(Application.id))
        .outerjoin(Application, Application.job_id == Job.id)
        .filter(Job.recruiter_id == current_user.id)
        .group_by(Job.id)
        .order_by(Job.id.desc())
        .all()
    )
    return [
        MyJobOut(**JobOut.model_validate(job).model_dump(), applicant_count=count)
        for job, count in rows
    ]