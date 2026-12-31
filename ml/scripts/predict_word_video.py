import json
import sys
from pathlib import Path

import numpy as np
import torch

from train_word_gru import MODELS_DIR, build_features
from cv_word_models_v2 import RNNClassifier
from extract_word_sequences import extract_video


def latest_final_dir():
    dirs = sorted(MODELS_DIR.glob("final_gru_*"))
    if not dirs:
        raise FileNotFoundError("No final_gru_* folder found. Run train_word_final.py first.")
    return dirs[-1]


def main():
    if len(sys.argv) < 2:
        print('Usage: python ml\\scripts\\predict_word_video.py "path\\to\\video.mov"')
        return

    video = Path(sys.argv[1])
    if not video.is_file():
        raise FileNotFoundError(f"Video not found: {video}")

    model_dir = latest_final_dir()
    classes = json.loads((model_dir / "classes.json").read_text(encoding="utf-8"))
    config = json.loads((model_dir / "config.json").read_text(encoding="utf-8"))

    model = RNNClassifier("GRU", config["input_dim"], len(classes))
    model.load_state_dict(torch.load(model_dir / "gru_final.pt", map_location="cpu"))
    model.eval()

    sequence, mask, frame_count, coverage, fps = extract_video(video)
    feats = build_features(sequence[None], mask[None])

    with torch.no_grad():
        probs = torch.softmax(model(torch.tensor(feats)), dim=1)[0]

    top = torch.topk(probs, k=3)

    print(f"\nModel: {model_dir.name}")
    print(f"Video: {video}")
    print(f"Hand detection: {coverage:.0%} | frames: {frame_count} | fps: {fps:.1f}")
    print("\nTop 3 predictions:")
    for p, i in zip(top.values.tolist(), top.indices.tolist()):
        print(f"  {classes[i]}: {p:.1%}")


if __name__ == "__main__":
    main()