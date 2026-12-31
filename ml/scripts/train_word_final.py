from datetime import datetime
import json

import numpy as np
import torch

from train_word_gru import (
    DATA_FILE,
    MODELS_DIR,
    EPOCHS,
    BATCH,
    LR,
    WEIGHT_DECAY,
    NOISE,
    COORD_DIMS,
    HIDDEN,
    build_features,
)
from cv_word_models_v2 import RNNClassifier

SEED = 0


def main():
    data = np.load(DATA_FILE, allow_pickle=False)
    feats = build_features(data["X"], data["hand_mask"])
    y_text = data["y"].astype(str)

    classes = sorted(set(y_text))
    class_to_id = {c: i for i, c in enumerate(classes)}
    y_all = np.array([class_to_id[c] for c in y_text], dtype=np.int64)

    X = torch.tensor(feats)
    y = torch.tensor(y_all)

    torch.manual_seed(SEED)
    np.random.seed(SEED)

    model = RNNClassifier("GRU", X.shape[2], len(classes))
    optimizer = torch.optim.AdamW(model.parameters(), lr=LR, weight_decay=WEIGHT_DECAY)

    counts = np.bincount(y_all, minlength=len(classes)).astype(np.float32)
    weights = len(y_all) / (len(classes) * np.maximum(counts, 1.0))
    loss_fn = torch.nn.CrossEntropyLoss(
        weight=torch.tensor(weights, dtype=torch.float32)
    )

    for _ in range(EPOCHS):
        model.train()
        perm = torch.randperm(len(X))
        for i in range(0, len(perm), BATCH):
            idx = perm[i:i + BATCH]
            xb = X[idx].clone()
            yb = y[idx]
            xb[:, :, :COORD_DIMS] += NOISE * torch.randn_like(xb[:, :, :COORD_DIMS])

            optimizer.zero_grad()
            loss = loss_fn(model(xb), yb)
            loss.backward()
            optimizer.step()

    model.eval()
    with torch.no_grad():
        train_acc = float((model(X).argmax(1) == y).float().mean())

    out_dir = MODELS_DIR / f"final_gru_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
    out_dir.mkdir(parents=True, exist_ok=True)

    torch.save(model.state_dict(), out_dir / "gru_final.pt")
    (out_dir / "classes.json").write_text(
        json.dumps(classes, ensure_ascii=False), encoding="utf-8"
    )
    (out_dir / "config.json").write_text(
        json.dumps(
            {
                "model": "bidirectional GRU",
                "hidden": HIDDEN,
                "input_dim": int(X.shape[2]),
                "sequence_length": int(X.shape[1]),
                "epochs": EPOCHS,
                "seed": SEED,
                "videos_used": int(len(y_all)),
                "cv_reference": "3-fold CV (GRU): accuracy 0.721, macro F1 0.608",
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    print(f"Videos used: {len(y_all)} | Words: {len(classes)}")
    print(f"Train accuracy (not a test result): {train_acc:.2%}")
    print(f"Saved: {out_dir}")


if __name__ == "__main__":
    main()