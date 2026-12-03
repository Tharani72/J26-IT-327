from datetime import datetime, timezone
from fastapi.testclient import TestClient

from app import main
from app.seed_sync import build_expected_records, load_seed_payload


class FakeRepository:
    def __init__(self, session_source="synthetic"):
        students, rows = build_expected_records(load_seed_payload())
        self.student = {
            **students[0],
            "student_code": "ST001",
            "data_source": "synthetic",
        }
        self.rows = [
            {
                **row,
                "id": "session-" + str(row["session_number"]),
                "recorded_at": datetime(2026, 10, row["session_number"], tzinfo=timezone.utc),
                "data_source": session_source,
            }
            for row in rows
            if row["student_code"] == "ST001"
        ]

    def get_synthetic_dashboard(self, code):
        return (self.student, self.rows) if code == "ST001" else (None, [])


def test_api_serves_synthetic_dashboard_and_unpersisted_model_prediction(monkeypatch):
    monkeypatch.setattr(main, "repository", lambda: FakeRepository())
    with TestClient(main.app) as client:
        dashboard = client.get("/api/student/dashboard?studentId=ST001")
        assert dashboard.status_code == 200
        payload = dashboard.json()
        assert len(payload["sessions"]) == 5
        assert payload["prediction"]["modelVersion"]
        assert payload["prediction"]["persisted"] is False
        assert payload["prediction"]["sourceSessionNumber"] == 5


def test_api_rejects_student_codes_outside_demo_allowlist(monkeypatch):
    monkeypatch.setattr(main, "repository", lambda: FakeRepository())
    with TestClient(main.app) as client:
        dashboard = client.get("/api/student/dashboard?studentId=ST006")
        assert dashboard.status_code == 404
        assert dashboard.json()["detail"]["code"] == "DEMO_STUDENT_NOT_FOUND"


def test_api_rejects_real_session_rows_without_login(monkeypatch):
    monkeypatch.setattr(main, "repository", lambda: FakeRepository(session_source="real"))
    with TestClient(main.app) as client:
        dashboard = client.get("/api/student/dashboard?studentId=ST001")
        assert dashboard.status_code == 403