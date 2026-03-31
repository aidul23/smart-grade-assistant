from __future__ import annotations

from fastapi import APIRouter

from app.api.routes.assessments import router as assessments_router
from app.api.routes.courses import router as courses_router
from app.api.routes.questions import router as questions_router
from app.api.routes.rubrics import router as rubrics_router
from app.api.routes.submissions import router as submissions_router
from app.api.routes.evaluations import router as evaluations_router

api_router = APIRouter()

api_router.include_router(courses_router, prefix="/courses", tags=["courses"])
api_router.include_router(assessments_router, prefix="/assessments", tags=["assessments"])
api_router.include_router(questions_router, prefix="/questions", tags=["questions"])
api_router.include_router(rubrics_router, prefix="/rubrics", tags=["rubrics"])
api_router.include_router(submissions_router, prefix="/submissions", tags=["submissions"])
api_router.include_router(evaluations_router, prefix="/evaluations", tags=["evaluations"])

