import json
from pathlib import Path

import numpy as np
import torch
from torch import nn

MODELS_DIR = Path(__file__).resolve().parents[1] / "models" / "words"
SEQUENCE_LENGTH = 30
MAX_GAP = 4
HIDDEN = 64


def fill_short_gaps(frames, presence_masks):
    for slot in range(2):
        present = np.flatnonzero(presence_masks[:, slot])
        if len(present) < 2:
            continue

        cols = slice(slot * 63, (slot + 1) * 63)

        for i in range(present[0] + 1, present[-1]):
            if presence_masks[i, slot]:
                continue

            right = np.searchsorted(present, i)
            prev_i, next_i = present[right - 1], present[right]

            if next_i - prev_i - 1 > MAX_GAP:
                continue

            t = (i - prev_i) / (next_i - prev_i)
            frames[i, cols] = (
                (1 - t) * frames[prev_i, cols] + t * frames[next_i, cols]
            )
            presence_masks[i, slot] = 1

    return frames, presence_masks


def prepare_sequence(frames):
    n = len(frames)
    raw = np.zeros((n, 126), dtype=np.float32)
    presence = np.zeros((n, 2), dtype=np.uint8)

    for t, frame in enumerate(frames):
        for hand in frame:
            name = str(hand["handedness"]).lower()
            if name == "left":
                slot = 0
            elif name == "right":
                slot = 1
            else:
                continue

            points = hand["landmarks"]
            if len(points) != 21 or presence[t, slot]:
                continue

            raw[t, slot * 63:(slot + 1) * 63] = np.asarray(
                points, dtype=np.float32
            ).reshape(-1)
            presence[t, slot] = 1

    if not presence.any():
        raise ValueError("No hands detected in the frames")

    ratio = float(presence.any(axis=1).mean())

    raw, presence = fill_short_gaps(raw.copy(), presence.copy())
    active = np.flatnonzero(presence.any(axis=1))
    raw = raw[active[0]:active[-1] + 1]
    presence = presence[active[0]:active[-1] + 1]

    indices = np.rint(
        np.linspace(0, len(raw) - 1, SEQUENCE_LENGTH)
    ).astype(int)

    return raw[indices], presence[indices], ratio


def build_features(X, mask):
    n, t, _ = X.shape
    pts = X.reshape(n, t, 2, 21, 3)
    present = mask.astype(np.float32)

    wrist = pts[:, :, :, 0:1, :]
    rel = pts - wrist
    scale = np.linalg.norm(rel[:, :, :, 9, :], axis=-1)[..., None, None]
    rel = rel / np.maximum(scale, 1e-6)
    rel = rel * present[..., None, None]

    wrist_abs = wrist[:, :, :, 0, :] * present[..., None]

    feats = np.concatenate(
        [rel.reshape(n, t, 126), wrist_abs.reshape(n, t, 6), present],
        axis=2,
    )
    return feats.astype(np.float32)


class GRUClassifier(nn.Module):
    def __init__(self, in_dim, n_classes):
        super().__init__()
        self.rnn = nn.GRU(in_dim, HIDDEN, batch_first=True, bidirectional=True)
        self.drop = nn.Dropout(0.3)
        self.fc = nn.Linear(HIDDEN * 2, n_classes)

    def forward(self, x):
        out, _ = self.rnn(x)
        return self.fc(self.drop(out.mean(dim=1)))


class WordPredictor:
    def __init__(self, model_dir=None):
        if model_dir is None:
            dirs = sorted(MODELS_DIR.glob("final_gru_*"))
            if not dirs:
                raise FileNotFoundError(
                    f"No final_gru_* model folder in {MODELS_DIR}"
                )
            model_dir = dirs[-1]

        self.model_dir = Path(model_dir)
        self.classes = json.loads(
            (self.model_dir / "classes.json").read_text(encoding="utf-8")
        )
        config = json.loads(
            (self.model_dir / "config.json").read_text(encoding="utf-8")
        )

        self.model = GRUClassifier(config["input_dim"], len(self.classes))
        self.model.load_state_dict(
            torch.load(
                self.model_dir / "gru_final.pt",
                map_location="cpu",
                weights_only=True,
            )
        )
        self.model.eval()

    def predict(self, frames):
        sequence, mask, ratio = prepare_sequence(frames)
        feats = build_features(sequence[None], mask[None])

        with torch.no_grad():
            probs = torch.softmax(self.model(torch.tensor(feats)), dim=1)[0]

        top = torch.topk(probs, k=3)
        top3 = [
            {"label": self.classes[i], "confidence": round(float(p), 4)}
            for p, i in zip(top.values.tolist(), top.indices.tolist())
        ]

        return {
            "predicted_label": top3[0]["label"],
            "confidence": top3[0]["confidence"],
            "top3": top3,
            "hand_detection_ratio": round(ratio, 3),
            "model": self.model_dir.name,
        }