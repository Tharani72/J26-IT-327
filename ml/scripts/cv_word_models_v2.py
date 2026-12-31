import warnings
from datetime import datetime

import numpy as np
import pandas as pd
import torch
from torch import nn
from sklearn.metrics import accuracy_score, balanced_accuracy_score, f1_score
from sklearn.model_selection import StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

from train_word_gru import (
    DATA_FILE,
    MODELS_DIR,
    EPOCHS,
    BATCH,
    HIDDEN,
    LR,
    WEIGHT_DECAY,
    NOISE,
    COORD_DIMS,
    build_features,
)

warnings.filterwarnings("ignore", category=UserWarning)

N_FOLDS = 3
SEEDS = [0, 1]


class RNNClassifier(nn.Module):
    def __init__(self, kind, in_dim, n_classes):
        super().__init__()
        cell = nn.GRU if kind == "GRU" else nn.LSTM
        self.rnn = cell(in_dim, HIDDEN, batch_first=True, bidirectional=True)
        self.drop = nn.Dropout(0.3)
        self.fc = nn.Linear(HIDDEN * 2, n_classes)

    def forward(self, x):
        out, _ = self.rnn(x)
        return self.fc(self.drop(out.mean(dim=1)))


def train_rnn(kind, seed, X_train, y_train, X_test, n_classes):
    torch.manual_seed(seed)
    np.random.seed(seed)

    model = RNNClassifier(kind, X_train.shape[2], n_classes)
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
        return model(X_test).argmax(1).numpy()


def score(y_true, y_pred):
    return {
        "accuracy": accuracy_score(y_true, y_pred),
        "balanced_accuracy": balanced_accuracy_score(y_true, y_pred),
        "macro_f1": f1_score(y_true, y_pred, average="macro", zero_division=0),
    }


def main():
    data = np.load(DATA_FILE, allow_pickle=False)
    feats = build_features(data["X"], data["hand_mask"])
    y_text = data["y"].astype(str)

    classes = sorted(set(y_text))
    class_to_id = {c: i for i, c in enumerate(classes)}
    y_all = np.array([class_to_id[c] for c in y_text], dtype=np.int64)

    skf = StratifiedKFold(n_splits=N_FOLDS, shuffle=True, random_state=42)
    rows = []

    for fold, (tr, te) in enumerate(skf.split(feats, y_all), start=1):
        svm = make_pipeline(
            StandardScaler(),
            SVC(kernel="rbf", C=10, gamma="scale", class_weight="balanced"),
        )
        svm.fit(feats[tr].reshape(len(tr), -1), y_all[tr])
        pred = svm.predict(feats[te].reshape(len(te), -1))
        rows.append({"fold": fold, "model": "SVM", **score(y_all[te], pred)})

        X_tr = torch.tensor(feats[tr])
        X_te = torch.tensor(feats[te])
        y_tr = torch.tensor(y_all[tr])

        for kind in ["GRU", "LSTM"]:
            seed_scores = []
            for seed in SEEDS:
                pred = train_rnn(kind, seed, X_tr, y_tr, X_te, len(classes))
                seed_scores.append(score(y_all[te], pred))
            mean_scores = {
                k: float(np.mean([s[k] for s in seed_scores])) for k in seed_scores[0]
            }
            rows.append({"fold": fold, "model": kind, **mean_scores})

        for row in rows[-3:]:
            print(
                f"Fold {fold} {row['model']}: acc {row['accuracy']:.2%} | "
                f"balanced {row['balanced_accuracy']:.2%} | macro F1 {row['macro_f1']:.3f}"
            )

    df = pd.DataFrame(rows)
    summary = (
        df.groupby("model")[["accuracy", "balanced_accuracy", "macro_f1"]]
        .agg(["mean", "std"])
        .round(3)
    )
    print("\nMean and std over folds:")
    print(summary)

    out_file = MODELS_DIR / f"cv_results_v2_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
    df.to_csv(out_file, index=False, encoding="utf-8-sig")
    print(f"\nSaved: {out_file}")


if __name__ == "__main__":
    main()