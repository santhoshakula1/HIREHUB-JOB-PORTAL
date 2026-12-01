from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field,StringConstraints


# ---------- Jobs ----------
class JobCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(min_length=2, max_length=150)
    company: str = Field(min_length=2, max_length=150)
    description: str = Field(min_length=10)
    location: str = Field(min_length=2, max_length=100)
    salary: str = Field(min_length=1, max_length=50)
    requirements: str = Field(min_length=2)


class JobUpdate(JobCreate):
    pass


class JobOut(JobCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int
    recruiter_id: int


class MyJobOut(JobOut):
    applicant_count: int = 0


# ---------- Applications ----------
class ApplicationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    job_id: int
    user_id: int
    status: str
    applied_at: datetime


class MyApplicationOut(ApplicationOut):
    job: JobOut


class ApplicantUserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr


class ApplicantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    applied_at: datetime
    applicant: ApplicantUserOut


class StatusUpdate(BaseModel):
    status: Literal["applied", "shortlisted", "rejected"]


# ---------- Users and login ----------
class UserCreate(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
    email: EmailStr
    password: str = Field(min_length=8)
    role: Literal["recruiter", "job_seeker"]


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: EmailStr
    role: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str