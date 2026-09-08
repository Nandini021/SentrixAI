#!/usr/bin/env python3
"""Small, server-side scikit-learn service for SENTRIXAI Stage 5.

The development dataset is intentionally synthetic and CICIDS-like.  It is
generated deterministically the first time the service runs, persisted as CSV,
and never presented as benchmark data.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import train_test_split


FEATURE_NAMES = [
    "flow_duration_ms",
    "total_fwd_packets",
    "total_bwd_packets",
    "flow_bytes_per_second",
    "flow_packets_per_second",
    "fwd_packet_length_mean",
    "bwd_packet_length_mean",
    "syn_flag_count",
    "ack_flag_count",
    "destination_port",
    "failed_logins",
    "unique_destination_ips",
]
LABEL_NAME = "label"
DATASET_IDENTIFIER = "SYNTHETIC_CICIDS_LIKE_DEVELOPMENT_DATASET_v1"
MODEL_NAME = "RandomForestClassifier"
MODEL_VERSION = "sentrixai-stage5-rf-1"


def paths() -> tuple[Path, Path, Path]:
    root = Path(__file__).resolve().parent
    data_dir = root / "data"
    model_dir = root / "models"
    data_dir.mkdir(parents=True, exist_ok=True)
    model_dir.mkdir(parents=True, exist_ok=True)
    return data_dir / "synthetic_cicids_like.csv", model_dir / "model.joblib", model_dir / "metadata.json"


def ensure_dataset(path: Path) -> None:
    if path.exists() and path.stat().st_size > 0:
        return

    rng = np.random.default_rng(20260908)
    rows: list[dict[str, Any]] = []
    for _ in range(1600):
        attack = bool(rng.random() > 0.62)
        if attack:
            duration = rng.gamma(2.0, 900.0)
            fwd = rng.poisson(75) + 4
            bwd = rng.poisson(22) + 2
            bytes_per_second = rng.lognormal(9.4, 0.8)
            packets_per_second = rng.lognormal(3.9, 0.65)
            fwd_mean = rng.normal(720, 170)
            bwd_mean = rng.normal(190, 75)
            syn = rng.poisson(2.4)
            ack = rng.poisson(1.0)
            port = rng.choice([22, 23, 445, 3389, 4444, 8080])
            failed = rng.poisson(3.0)
            destinations = rng.poisson(3.0) + 1
        else:
            duration = rng.gamma(3.0, 1800.0)
            fwd = rng.poisson(28) + 2
            bwd = rng.poisson(24) + 2
            bytes_per_second = rng.lognormal(8.1, 0.55)
            packets_per_second = rng.lognormal(2.9, 0.45)
            fwd_mean = rng.normal(410, 90)
            bwd_mean = rng.normal(360, 85)
            syn = rng.poisson(0.25)
            ack = rng.poisson(18)
            port = rng.choice([53, 80, 123, 443, 587, 993])
            failed = rng.poisson(0.25)
            destinations = rng.poisson(1.0) + 1

        rows.append(
            {
                "flow_duration_ms": max(1.0, duration),
                "total_fwd_packets": max(1, fwd),
                "total_bwd_packets": max(1, bwd),
                "flow_bytes_per_second": max(1.0, bytes_per_second),
                "flow_packets_per_second": max(0.1, packets_per_second),
                "fwd_packet_length_mean": max(1.0, fwd_mean),
                "bwd_packet_length_mean": max(1.0, bwd_mean),
                "syn_flag_count": max(0, syn),
                "ack_flag_count": max(0, ack),
                "destination_port": int(port),
                "failed_logins": max(0, failed),
                "unique_destination_ips": max(1, destinations),
                "label": "ATTACK" if attack else "BENIGN",
            }
        )

    pd.DataFrame(rows).to_csv(path, index=False)


def load_dataset(path: Path) -> tuple[pd.DataFrame, pd.Series]:
    frame = pd.read_csv(path)
    required = [*FEATURE_NAMES, LABEL_NAME]
    missing = [column for column in required if column not in frame.columns]
    if missing:
        raise ValueError(f"Dataset is missing required fields: {', '.join(missing)}")

    values = frame[FEATURE_NAMES].apply(pd.to_numeric, errors="coerce")
    values = values.replace([np.inf, -np.inf], np.nan)
    values = values.fillna(values.median(numeric_only=True)).fillna(0.0)
    labels = frame[LABEL_NAME].astype(str).str.upper().map({"BENIGN": 0, "ATTACK": 1})
    valid = labels.notna()
    return values.loc[valid].reset_index(drop=True), labels.loc[valid].astype(int).reset_index(drop=True)


def train() -> dict[str, Any]:
    dataset_path, model_path, metadata_path = paths()
    ensure_dataset(dataset_path)
    features, labels = load_dataset(dataset_path)
    x_train, x_test, y_train, y_test = train_test_split(
        features,
        labels,
        test_size=0.2,
        random_state=42,
        stratify=labels,
    )

    model = RandomForestClassifier(
        n_estimators=160,
        random_state=42,
        class_weight="balanced_subsample",
        n_jobs=1,
    )
    model.fit(x_train, y_train)
    predictions = model.predict(x_test)
    probabilities = model.predict_proba(x_test)[:, 1]
    metrics = {
        "accuracy": round(float(accuracy_score(y_test, predictions)), 6),
        "precision": round(float(precision_score(y_test, predictions, zero_division=0)), 6),
        "recall": round(float(recall_score(y_test, predictions, zero_division=0)), 6),
        "f1": round(float(f1_score(y_test, predictions, zero_division=0)), 6),
        "confusion_matrix": confusion_matrix(y_test, predictions, labels=[0, 1]).tolist(),
        "test_rows": int(len(y_test)),
        "mean_attack_probability": round(float(np.mean(probabilities)), 6),
    }
    metadata = {
        "model_name": MODEL_NAME,
        "model_version": MODEL_VERSION,
        "training_timestamp": datetime.now(timezone.utc).isoformat(),
        "dataset_identifier": DATASET_IDENTIFIER,
        "dataset_path": "ml/data/synthetic_cicids_like.csv",
        "dataset_rows": int(len(features)),
        "feature_names": FEATURE_NAMES,
        "metrics": metrics,
        "data_notice": "Metrics are from synthetic development data and are not benchmark results.",
    }
    joblib.dump({"model": model, "feature_names": FEATURE_NAMES}, model_path)
    metadata_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return metadata


def read_metadata() -> dict[str, Any]:
    _, _, metadata_path = paths()
    if not metadata_path.exists():
        return train()
    return json.loads(metadata_path.read_text(encoding="utf-8"))


def predict(payload: dict[str, Any]) -> dict[str, Any]:
    _, model_path, _ = paths()
    metadata = read_metadata()
    bundle = joblib.load(model_path)
    values = []
    for feature in FEATURE_NAMES:
        value = payload.get(feature)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not np.isfinite(value):
            raise ValueError(f"{feature} must be a finite number")
        values.append(float(value))

    probability = float(bundle["model"].predict_proba([values])[0][1])
    prediction = "ATTACK" if probability >= 0.5 else "BENIGN"
    return {
        "prediction": prediction,
        "attack_probability": round(probability, 6),
        "confidence": round(max(probability, 1 - probability), 6),
        "model_version": metadata["model_version"],
        "dataset_identifier": metadata["dataset_identifier"],
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--train", action="store_true")
    parser.add_argument("--metadata", action="store_true")
    parser.add_argument("--predict-json")
    args = parser.parse_args()
    try:
        if args.train:
            result = train()
        elif args.metadata:
            result = read_metadata()
        elif args.predict_json:
            result = predict(json.loads(args.predict_json))
        else:
            raise ValueError("Choose --train, --metadata, or --predict-json")
        print(json.dumps(result))
    except Exception as error:
        print(json.dumps({"error": str(error)}), file=sys.stderr)
        raise SystemExit(1) from error


if __name__ == "__main__":
    main()