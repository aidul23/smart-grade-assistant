from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.db.session import get_session
from app.models.course import Course
from app.schemas.courses import CourseCreate, CourseRead, CourseUpdate

router = APIRouter()


@router.post("", response_model=CourseRead)
def create_course(payload: CourseCreate, session: Session = Depends(get_session)) -> CourseRead:
    course = Course(**payload.model_dump())
    session.add(course)
    session.commit()
    session.refresh(course)
    return CourseRead.model_validate(course)


@router.get("", response_model=List[CourseRead])
def list_courses(session: Session = Depends(get_session)) -> List[CourseRead]:
    courses = session.exec(select(Course)).all()
    return [CourseRead.model_validate(c) for c in courses]


@router.get("/{course_id}", response_model=CourseRead)
def get_course(course_id: int, session: Session = Depends(get_session)) -> CourseRead:
    course = session.get(Course, course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    return CourseRead.model_validate(course)


@router.put("/{course_id}", response_model=CourseRead)
def update_course(
    course_id: int,
    payload: CourseUpdate,
    session: Session = Depends(get_session),
) -> CourseRead:
    course = session.get(Course, course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(course, k, v)
    session.add(course)
    session.commit()
    session.refresh(course)
    return CourseRead.model_validate(course)


@router.delete("/{course_id}")
def delete_course(course_id: int, session: Session = Depends(get_session)) -> dict:
    course = session.get(Course, course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    session.delete(course)
    session.commit()
    return {"deleted": course_id}
