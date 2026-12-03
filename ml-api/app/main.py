import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request

from .database import AnalyticsRepository, DatabaseUnavailable
from .dashboard_access import SyntheticOnlyViolation, validate_synthetic_dashboard
from .feature_contract import DEMO_STUDENT_CODES
from .model_service import ModelService

SERVICE_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(SERVICE_ROOT / ".env")
MODEL_PATH = Path(os.getenv("MODEL_PATH", str(SERVICE_ROOT / "artifacts" / "Day14_10000_Linear_Regression.joblib")))
METADATA_PATH = Path(os.getenv("MODEL_METADATA_PATH", str(SERVICE_ROOT / "artifacts" / "Day14_10000_Model_Metadata.json")))


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.model_service = ModelService.load(MODEL_PATH, METADATA_PATH)
    yield


app = FastAPI(title="OmniSign SL Component 03 ML API", version="0.1.0", lifespan=lifespan)


def repository() -> AnalyticsRepository:
    return AnalyticsRepository("ML_DATABASE_URL")


@app.get("/api/health")
def health(request: Request):
    model: ModelService | None = getattr(request.app.state, "model_service", None)
    return {"status": "ok", "modelLoaded": model is not None}


@app.get("/api/student/dashboard")
def student_dashboard(
    request: Request,
    student_id: str = Query(..., alias="studentId"),
):
    student_code = student_id.strip().upper()
    if student_code not in DEMO_STUDENT_CODES:
        raise HTTPException(status_code=404, detail={"code": "DEMO_STUDENT_NOT_FOUND"})
    try:
        student, sessions = repository().get_synthetic_dashboard(student_code)
    except DatabaseUnavailable:
        raise HTTPException(status_code=503, detail={"code": "DATA_UNAVAILABLE"}) from None
    if not student or student.get("data_source") != "synthetic":
        raise HTTPException(status_code=404, detail={"code": "DEMO_STUDENT_NOT_FOUND"})
    try:
        validate_synthetic_dashboard(student_code, student, sessions)
    except SyntheticOnlyViolation:
        raise HTTPException(status_code=403, detail={"code": "SYNTHETIC_ONLY"}) from None
    if not sessions:
        raise HTTPException(status_code=404, detail={"code": "NO_SYNTHETIC_SESSIONS"})

    model: ModelService = request.app.state.model_service
    latest = sessions[-1]
    result = model.predict(latest)
    prediction = {
        "value": result.value,
        "rawValue": result.raw_value,
        "wasClipped": result.was_clipped,
        "modelName": model.metadata["model_name"],
        "modelVersion": model.model_version,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "realWorldValidation": model.metadata.get("real_world_validation", "Not yet performed"),
        "sourceSessionNumber": latest["session_number"],
        "persisted": False,
    }

    for item in sessions:
        recorded_at = item.get("recorded_at")
        item["recorded_at"] = recorded_at.isoformat() if recorded_at else None

    return {
        "student": {
            "studentCode": student["student_code"],
            "fullName": student["full_name"],
            "email": student.get("email"),
            "grade": student.get("grade"),
        },
        "sessions": sessions,
        "prediction": prediction,
    }
