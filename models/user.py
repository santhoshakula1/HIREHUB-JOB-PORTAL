
from sqlalchemy import Column, Integer, String
from sqlalchemy.orm import relationship

from database.database import Base


class User(Base):

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)

    name = Column(String(100), nullable=False)

    email = Column(String(150), unique=True, index=True, nullable=False)

    password = Column(String(255), nullable=False)

    role = Column(String(20), nullable=False)

    # Relationships
    jobs = relationship(
        "Job",
        back_populates="recruiter",
        foreign_keys="Job.recruiter_id"
    )
    applications = relationship(
        "Application",
        back_populates="applicant",
        cascade="all, delete-orphan",
    )