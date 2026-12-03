from app.dashboard_access import SyntheticOnlyViolation, validate_synthetic_dashboard
from app.feature_contract import DEMO_STUDENT_CODES


def test_dashboard_access_rejects_real_rows_and_mismatched_codes():
    assert DEMO_STUDENT_CODES == {"ST001", "ST002", "ST003", "ST004", "ST005"}
    student = {"student_code": "ST001", "data_source": "synthetic"}
    synthetic_session = {"student_code": "ST001", "data_source": "synthetic"}
    validate_synthetic_dashboard("ST001", student, [synthetic_session])

    real_student = {**student, "data_source": "real"}
    try:
        validate_synthetic_dashboard("ST001", real_student, [synthetic_session])
        assert False, "real student row must be rejected"
    except SyntheticOnlyViolation:
        pass

    real_session = {**synthetic_session, "data_source": "real"}
    try:
        validate_synthetic_dashboard("ST001", student, [real_session])
        assert False, "real session row must be rejected"
    except SyntheticOnlyViolation:
        pass

    try:
        validate_synthetic_dashboard("ST006", student, [synthetic_session])
        assert False, "unknown demo code must be rejected"
    except SyntheticOnlyViolation:
        pass