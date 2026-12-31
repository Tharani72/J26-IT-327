from pathlib import Path
import csv

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python
from mediapipe.tasks.python import vision


PROJECT_ROOT = Path(__file__).resolve().parents[1]

RAW_DIR = PROJECT_ROOT / "data" / "raw" / "\u0dc0\u0da0\u0db1"
MODEL_PATH = PROJECT_ROOT / "models" / "hand_landmarker.task"

OUTPUT_DIR = PROJECT_ROOT / "data" / "processed" / "words"
OUTPUT_FILE = OUTPUT_DIR / "word_sequences.npz"
MANIFEST_FILE = OUTPUT_DIR / "word_manifest.csv"

VIDEO_EXTENSIONS = {".mp4", ".mov", ".avi", ".mkv"}

SEQUENCE_LENGTH = 30
FEATURE_COUNT = 126  # Left: 63 values, Right: 63 values
MAX_GAP = 4  # fill missing-hand gaps up to 4 frames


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


def extract_video(video_path):
    cap = cv2.VideoCapture(str(video_path))

    if not cap.isOpened():
        cap.release()
        raise RuntimeError("Cannot open video")

    fps = cap.get(cv2.CAP_PROP_FPS)

    if not np.isfinite(fps) or fps <= 0:
        cap.release()
        raise RuntimeError("Video FPS is missing or invalid")

    options = vision.HandLandmarkerOptions(
        base_options=python.BaseOptions(
            model_asset_path=str(MODEL_PATH)
        ),
        running_mode=vision.RunningMode.VIDEO,
        num_hands=2,
        min_hand_detection_confidence=0.5,
        min_hand_presence_confidence=0.5,
        min_tracking_confidence=0.5,
    )

    frames = []
    presence_masks = []
    previous_timestamp = -1

    try:
        # A fresh tracker keeps each video's tracking state separate.
        with vision.HandLandmarker.create_from_options(options) as tracker:
            frame_index = 0

            while True:
                success, frame = cap.read()

                if not success:
                    break

                timestamp_ms = max(
                    previous_timestamp + 1,
                    round(frame_index * 1000.0 / fps),
                )

                previous_timestamp = timestamp_ms
                frame_index += 1

                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                rgb = np.ascontiguousarray(rgb)

                image = mp.Image(
                    image_format=mp.ImageFormat.SRGB,
                    data=rgb,
                )

                result = tracker.detect_for_video(
                    image,
                    timestamp_ms,
                )

                # Slot 0: reported Left hand; slot 1: reported Right hand.
                hands = np.zeros((2, 63), dtype=np.float32)
                present = np.zeros(2, dtype=np.uint8)
                best_scores = [-1.0, -1.0]

                for landmarks, categories in zip(
                    result.hand_landmarks,
                    result.handedness,
                ):
                    if not categories or len(landmarks) != 21:
                        continue

                    category = categories[0]
                    hand_name = (category.category_name or "").lower()

                    if hand_name == "left":
                        slot = 0
                    elif hand_name == "right":
                        slot = 1
                    else:
                        continue

                    score = float(category.score)

                    # Keep the most confident detection if labels duplicate.
                    if score <= best_scores[slot]:
                        continue

                    hands[slot] = np.array(
                        [
                            coordinate
                            for point in landmarks
                            for coordinate in (point.x, point.y, point.z)
                        ],
                        dtype=np.float32,
                    )

                    present[slot] = 1
                    best_scores[slot] = score

                # Keep no-hand frames too, so timing/order is preserved.
                frames.append(hands.reshape(FEATURE_COUNT))
                presence_masks.append(present)

    finally:
        cap.release()

    if len(frames) < 2:
        raise RuntimeError("Fewer than two readable frames")

    frames = np.asarray(frames, dtype=np.float32)
    presence_masks = np.asarray(presence_masks, dtype=np.uint8)

    detected_frames = int(presence_masks.any(axis=1).sum())

    if detected_frames == 0:
        raise RuntimeError("No hands detected")

    # Fill short missing-hand gaps, then trim leading/trailing no-hand frames.
    frames_f, masks_f = fill_short_gaps(
        frames.copy(),
        presence_masks.copy(),
    )

    active = np.flatnonzero(masks_f.any(axis=1))
    frames_f = frames_f[active[0]:active[-1] + 1]
    masks_f = masks_f[active[0]:active[-1] + 1]

    # Sample the active clip in time order into 30 positions.
    indices = np.rint(
        np.linspace(0, len(frames_f) - 1, SEQUENCE_LENGTH)
    ).astype(int)

    sequence = frames_f[indices]
    mask = masks_f[indices]

    if not mask.any():
        raise RuntimeError("No hands found in the sampled sequence")

    return (
        sequence,
        mask,
        len(frames),
        detected_frames / len(frames),
        fps,
    )


def main():
    if not RAW_DIR.is_dir():
        raise FileNotFoundError(
            f"Words folder not found: {RAW_DIR}"
        )

    if not MODEL_PATH.is_file():
        raise FileNotFoundError(
            f"MediaPipe model not found: {MODEL_PATH}"
        )

    if OUTPUT_FILE.exists() or MANIFEST_FILE.exists():
        raise FileExistsError(
            "Word dataset output already exists. "
            "Back it up or rename it before running again."
        )

    video_files = sorted(
        path
        for path in RAW_DIR.rglob("*")
        if path.is_file()
        and path.suffix.lower() in VIDEO_EXTENSIONS
    )

    if not video_files:
        raise FileNotFoundError(
            f"No supported videos found in: {RAW_DIR}"
        )

    sequences = []
    masks = []
    labels = []
    source_paths = []
    manifest = []
    skipped = 0

    for video_path in video_files:
        relative_path = video_path.relative_to(RAW_DIR)

        # Expected: category / word / video
        if len(relative_path.parts) != 3:
            print(f"SKIP - unexpected folder structure: {relative_path}")
            skipped += 1
            continue

        category, word, _ = relative_path.parts
        label = f"{category}/{word}"

        try:
            sequence, mask, frame_count, coverage, fps = extract_video(
                video_path
            )
        except (RuntimeError, ValueError) as error:
            print(f"SKIP - {relative_path}: {error}")
            skipped += 1
            continue

        sample_index = len(sequences)

        sequences.append(sequence)
        masks.append(mask)
        labels.append(label)
        source_paths.append(relative_path.as_posix())

        manifest.append({
            "sample_index": sample_index,
            "category": category,
            "word": word,
            "label": label,
            "source_video": relative_path.as_posix(),
            "signer_id": "",
            "original_frames": frame_count,
            "fps": round(fps, 3),
            "hand_detection_ratio": round(coverage, 4),
        })

        print(
            f"OK - {relative_path} | "
            f"hand detection: {coverage:.0%}"
        )

    if not sequences:
        raise RuntimeError(
            "No usable sequences extracted. No dataset was saved."
        )

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    X = np.stack(sequences).astype(np.float32)
    hand_mask = np.stack(masks).astype(np.uint8)
    y = np.asarray(labels, dtype=str)
    sources = np.asarray(source_paths, dtype=str)

    np.savez_compressed(
        OUTPUT_FILE,
        X=X,
        y=y,
        hand_mask=hand_mask,
        source_video=sources,
    )

    with MANIFEST_FILE.open(
        "w", newline="", encoding="utf-8-sig"
    ) as file:
        writer = csv.DictWriter(
            file,
            fieldnames=list(manifest[0].keys()),
        )
        writer.writeheader()
        writer.writerows(manifest)

    print(f"\nSaved dataset: {OUTPUT_FILE}")
    print(f"Saved manifest: {MANIFEST_FILE}")
    print(f"X shape: {X.shape}")
    print(f"Videos saved: {len(X)}")
    print(f"Videos skipped: {skipped}")

    unique_labels, counts = np.unique(y, return_counts=True)

    print("\nVideos per word:")
    for label, count in zip(unique_labels, counts):
        print(f"  {label}: {count}")


if __name__ == "__main__":
    main()