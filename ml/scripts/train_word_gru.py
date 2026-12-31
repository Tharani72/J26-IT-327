from pathlib import Path
from datetime import datetime
import json

import numpy as np
import pandas as pd
import torch
from torch import nn
from sklearn.metrics import (
    accuracy_score,
    balanced_accuracy_score,
    f1_score,
    classification_report,
)

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = PROJECT_ROOT / "data" / "processed" / "words" / "word_sequences.npz"
MODELS_DIR = PROJECT_ROOT / "models" / "words"

SEEDS = [0, 1, 2, 3, 4]
EPOCHS = 80
BATCH = 16
HIDDEN = 64
LR = 1e-3
WEIGHT_DECAY = 1e-2
NOISE = 0.01
COORD_DIMS = 132  # 126 relative coords + 6 wrist positions


def pick(columns, options):
    lower = {c.lower(): c for c in columns}
    for option in options:
        if option in lower:
            return lower[option]
    raise KeyError(f"Expected one of {options}. Columns found: {list(columns)}")


def find_latest_split():
    files = sorted(MODELS_DIR.glob("*/split_manifest.csv"))
    if not files:
        raise FileNotFoundError("No split_manifest.csv found. Run train_word_model_v3.py first.")
    return files[-1]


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
        self.gru = nn.GRU(in_dim, HIDDEN, batch_first=True, bidirectional=True)
        self.drop = nn.Dropout(0.3)
        self.fc = nn.Linear(HIDDEN * 2, n_classes)

    def forward(self, x):
        out, _ = self.gru(x)
        return self.fc(self.drop(out.mean(dim=1)))


def train_one(seed, X_train, y_train, X_test, n_classes):
    torch.manual_seed(seed)
    np.random.seed(seed)

    model = GRUClassifier(X_train.shape[2], n_classes)
    optimizer = torch.optim.AdamW(model.parameters(), lr=LR, weight_decay=WEIGHT_DECAY)

    counts = np.bincount(y_train.numpy(), minlength=n_classes).astype(np.float32)
    weights = len(y_train) / (n_classes * np.maximum(counts, 1.0))
    loss_fn = nn.CrossEntropyLoss(weight=torch.tensor(weights, dtype=torch.float32))

    for _ in range(EPOCHS):
        model.train()
        perm = torch.randperm(len(X_train))
        for i in range(0, len(perm), BATCH):
            idx = perm[i:i + BATCH]
            xb = X_train[idx].clone()
            yb = y_train[idx]
            xb[:, :, :COORD_DIMS] += NOISE * torch.randn_like(xb[:, :, :COORD_DIMS])

            optimizer.zero_grad()
            loss = loss_fn(model(xb), yb)
            loss.backward()
            optimizer.step()

    model.eval()
    with torch.no_grad():
        train_pred = model(X_train).argmax(1).numpy()
        test_pred = model(X_test).argmax(1).numpy()
    return model, train_pred, test_pred


def main():
    data = np.load(DATA_FILE, allow_pickle=False)
    X_raw = data["X"]
    y_text = data["y"].astype(str)
    mask = data["hand_mask"]
    sources = [s.replace("\\", "/") for s in data["source_video"].astype(str)]

    split_path = find_latest_split()
    split_df = pd.read_csv(split_path, encoding="utf-8-sig")
    src_col = pick(split_df.columns, ["source_video", "video", "video_path", "path"])
    split_col = pick(split_df.columns, ["split", "set", "subset"])

    split_df[src_col] = split_df[src_col].astype(str).str.replace("\\", "/", regex=False)
    split_df[split_col] = split_df[split_col].astype(str).str.lower()

    index_of = {s: i for i, s in enumerate(sources)}
    train_idx = [index_of[s] for s in split_df.loc[split_df[split_col] == "train", src_col]]
    test_idx = [index_of[s] for s in split_df.loc[split_df[split_col] == "test", src_col]]

    classes = sorted(set(y_text))
    class_to_id = {c: i for i, c in enumerate(classes)}
    y_all = np.array([class_to_id[c] for c in y_text], dtype=np.int64)

    feats = build_features(X_raw, mask)

    X_train = torch.tensor(feats[train_idx])
    X_test = torch.tensor(feats[test_idx])
    y_train = torch.tensor(y_all[train_idx])
    y_test = y_all[test_idx]

    print(f"Split file: {split_path}")
    print(f"Videos: {len(y_all)} | Words: {len(classes)} | Input per frame: {feats.shape[2]}")
    print(f"Train videos: {len(train_idx)} | Test videos: {len(test_idx)}")
    print("NOTE: video-level split, not signer-independent.\n")

    results = []
    first = None

    for seed in SEEDS:
        model, train_pred, test_pred = train_one(
            seed, X_train, y_train, X_test, len(classes)
        )
        metrics = {
            "seed": seed,
            "train_accuracy": float(accuracy_score(y_train.numpy(), train_pred)),
            "test_accuracy": float(accuracy_score(y_test, test_pred)),
            "balanced_accuracy": float(balanced_accuracy_score(y_test, test_pred)),
            "macro_f1": float(f1_score(y_test, test_pred, average="macro", zero_division=0)),
        }
        results.append(metrics)
        if first is None:
            first = (model, test_pred)

        print(
            f"Seed {seed}: train {metrics['train_accuracy']:.2%} | "
            f"test {metrics['test_accuracy']:.2%} | "
            f"balanced {metrics['balanced_accuracy']:.2%} | "
            f"macro F1 {metrics['macro_f1']:.3f}"
        )

    summary = {}
    for key in ["train_accuracy", "test_accuracy", "balanced_accuracy", "macro_f1"]:
        values = np.array([r[key] for r in results])
        summary[key] = {"mean": float(values.mean()), "std": float(values.std())}

    print("\nMean +/- std over seeds:")
    for key, value in summary.items():
        print(f"  {key}: {value['mean']:.3f} +/- {value['std']:.3f}")

    model0, pred0 = first
    labels = np.unique(np.concatenate([y_test, pred0]))
    report = classification_report(
        y_test,
        pred0,
        labels=labels,
        target_names=[classes[i] for i in labels],
        digits=3,
        zero_division=0,
    )
    print("\nClassification report (seed 0):\n")
    print(report)

    out_dir = MODELS_DIR / f"gru_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
    out_dir.mkdir(parents=True, exist_ok=True)

    (out_dir / "metrics.json").write_text(
        json.dumps(
            {"split_file": str(split_path), "per_seed": results, "summary": summary},
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    (out_dir / "classification_report_seed0.txt").write_text(report, encoding="utf-8")
    (out_dir / "classes.json").write_text(
        json.dumps(classes, ensure_ascii=False), encoding="utf-8"
    )
    torch.save(model0.state_dict(), out_dir / "gru_seed0.pt")

    print(f"Saved GRU results: {out_dir}")


if __name__ == "__main__":
    main()