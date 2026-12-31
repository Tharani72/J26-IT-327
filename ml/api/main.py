from pathlib import Path
from collections import Counter, deque
from typing import List, Optional
import sys

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field


PROJECT_ROOT = Path(__file__).resolve().parents[1]
SRC_DIR = PROJECT_ROOT / "src"

if str(SRC_DIR) not in sys.path:
    sys.path.append(str(SRC_DIR))

from ml.src.reference_feedback_service import analyze_landmarks, TEMPLATE_DATA


SIGN_MODEL_FILE = PROJECT_ROOT / "models" / "sign_model.pkl"
LABEL_ENCODER_FILE = PROJECT_ROOT / "models" / "label_encoder.pkl"

if not SIGN_MODEL_FILE.exists():
    raise FileNotFoundError(f"Missing sign model: {SIGN_MODEL_FILE}")

if not LABEL_ENCODER_FILE.exists():
    raise FileNotFoundError(f"Missing label encoder: {LABEL_ENCODER_FILE}")

sign_model = joblib.load(SIGN_MODEL_FILE)
label_encoder = joblib.load(LABEL_ENCODER_FILE)

feature_columns = []
for i in range(21):
    feature_columns.extend([f"x_{i}", f"y_{i}", f"z_{i}"])

prediction_history = deque(maxlen=8)

REFERENCE_LETTERS = set(TEMPLATE_DATA["templates"].keys())

app = FastAPI(title="Sinhala Sign Language Prediction API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LandmarkPoint(BaseModel):
    x: float
    y: float
    z: float


class PredictRequest(BaseModel):
    selected_item: str
    landmarks: List[LandmarkPoint] = Field(min_length=21, max_length=21)


class PredictResponse(BaseModel):
    status: str
    predicted_label: str
    confidence: float
    error_type: Optional[str] = None
    child_hint: str
    wrong_points: List[int] = []
    finger_feedback: List[dict] = []
    landmark_distances: Optional[List[float]] = None
    mode: str


def normalize_selected_item(selected_item: str) -> str:
    return selected_item.replace(" sign", "").strip()


def get_child_hint(predicted_label: str, selected_item: str, status: str) -> str:
    if status == "correct":
        return "නියමයි! හරි."

    return f"මෙය {predicted_label} වගේ පේනවා. නැවත {selected_item} sign එක උත්සාහ කරන්න."


def get_classifier_prediction(req: PredictRequest) -> dict:
    normalized_item = normalize_selected_item(req.selected_item)

    features = []
    for point in req.landmarks:
        features.extend([point.x, point.y, point.z])

    X_live = pd.DataFrame([features], columns=feature_columns)

    pred_encoded = sign_model.predict(X_live)[0]
    predicted_label = str(label_encoder.inverse_transform([pred_encoded])[0])

    prediction_history.append(predicted_label)
    stable_label = Counter(prediction_history).most_common(1)[0][0]

    confidence = 1.0
    if hasattr(sign_model, "predict_proba"):
        probabilities = sign_model.predict_proba(X_live)[0]
        pred_classes = sign_model.classes_
        decoded_labels = label_encoder.inverse_transform(pred_classes)
        probability_map = {
            str(label): float(prob)
            for label, prob in zip(decoded_labels, probabilities)
        }
        confidence = probability_map.get(stable_label, float(max(probabilities)))

    status = "correct" if stable_label == normalized_item else "wrong"

    return {
        "status": status,
        "predicted_label": stable_label,
        "confidence": float(confidence),
        "error_type": None if status == "correct" else "sign_mismatch",
        "child_hint": get_child_hint(stable_label, normalized_item, status),
        "wrong_points": [],
        "finger_feedback": [],
        "landmark_distances": None,
        "mode": "classifier",
    }


def get_reference_prediction(req: PredictRequest) -> dict:
    normalized_item = normalize_selected_item(req.selected_item)

    result = analyze_landmarks(
        selected_item=normalized_item,
        landmarks=[point.model_dump() for point in req.landmarks],
    )

    status_map = {
        "correct": "correct",
        "incorrect": "wrong",
        "wrong": "wrong",
        "unsupported": "wrong",
    }

    return {
        "status": status_map.get(result["status"], "wrong"),
        "predicted_label": normalized_item,
        "confidence": float(result.get("confidence", 0.0)),
        "error_type": result.get("error_type"),
        "child_hint": result.get("child_hint", "නැවත උත්සාහ කරන්න."),
        "wrong_points": result.get("wrong_points", []),
        "finger_feedback": result.get("finger_feedback", []),
        "landmark_distances": result.get("landmark_distances"),
        "mode": "reference",
    }


@app.get("/health")
def health():
    return {
        "ok": True,
        "reference_letters": sorted(list(REFERENCE_LETTERS)),
    }


@app.post("/predict", response_model=PredictResponse)
def predict(req: PredictRequest):
    try:
        normalized_item = normalize_selected_item(req.selected_item)

        if normalized_item in REFERENCE_LETTERS:
            result = get_reference_prediction(req)
        else:
            result = get_classifier_prediction(req)

        return PredictResponse(**result)

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    except FileNotFoundError as error:
        raise HTTPException(status_code=500, detail=str(error)) from error

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Prediction failed: {error}",
        ) from error

from ml.src.word_service import WordPredictor

try:
    word_predictor = WordPredictor()
except FileNotFoundError:
    word_predictor = None


class WordHand(BaseModel):
    handedness: str
    landmarks: List[LandmarkPoint] = Field(min_length=21, max_length=21)


class WordFrame(BaseModel):
    hands: List[WordHand] = []


class WordPredictRequest(BaseModel):
    selected_word: Optional[str] = None
    frames: List[WordFrame] = Field(min_length=8, max_length=150)


@app.post("/predict-word")
def predict_word(req: WordPredictRequest):
    if word_predictor is None:
        raise HTTPException(status_code=503, detail="Word model is not available")

    try:
        frames = [
            [
                {
                    "handedness": hand.handedness,
                    "landmarks": [[p.x, p.y, p.z] for p in hand.landmarks],
                }
                for hand in frame.hands
            ]
            for frame in req.frames
        ]

        result = word_predictor.predict(frames)

        if req.selected_word:
            result["selected_word"] = req.selected_word
            result["matches_selected"] = (
                result["predicted_label"] == req.selected_word
            )

        return result

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Word prediction failed: {error}",
        ) from error