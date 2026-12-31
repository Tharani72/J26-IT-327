import json
import sys
import urllib.request
from pathlib import Path

import numpy as np

PROJECT_ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:8000/predict-word"

data = np.load(
    PROJECT_ROOT / "data" / "processed" / "words" / "word_sequences.npz",
    allow_pickle=False,
)
X, mask, y = data["X"], data["hand_mask"], data["y"]

i = int(sys.argv[1]) if len(sys.argv) > 1 else 0

frames = []
for t in range(X.shape[1]):
    hands = []
    for slot, name in enumerate(["Left", "Right"]):
        if mask[i, t, slot]:
            pts = X[i, t, slot * 63:(slot + 1) * 63].reshape(21, 3)
            hands.append({
                "handedness": name,
                "landmarks": [
                    {"x": float(a), "y": float(b), "z": float(c)}
                    for a, b, c in pts
                ],
            })
    frames.append({"hands": hands})

body = json.dumps({"selected_word": str(y[i]), "frames": frames}).encode("utf-8")
request = urllib.request.Request(
    URL, data=body, headers={"Content-Type": "application/json"}
)

with urllib.request.urlopen(request) as response:
    print(json.dumps(json.loads(response.read()), indent=2, ensure_ascii=False))