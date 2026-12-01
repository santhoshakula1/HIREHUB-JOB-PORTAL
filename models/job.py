
from sqlalchemy import Column, Integer, String, Text, ForeignKey
from sqlalchemy.orm import relationship

from database.database import Base


class Job(Base):

    __tablename__ = "jobs"

    id = Column(Integer, primary_key=True, index=True)

    recruiter_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    title = Column(String(150), nullable=False)

    description = Column(Text, nullable=False)

    location = Column(String(100), nullable=False)

    salary = Column(String(50), nullable=False)
    company = Column(String(150), nullable=False)
    requirements = Column(Text, nullable=False)

    # Relationships
    recruiter = relationship(
        "User",
        back_populates="jobs",
        foreign_keys=[recruiter_id]
    )
    
    applications = relationship(
        "Application",
        back_populates="job",
        cascade="all, delete-orphan",
    )

