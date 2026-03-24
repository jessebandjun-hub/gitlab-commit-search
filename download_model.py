#!/usr/bin/env python3
"""Download BGE-M3 ONNX model from HuggingFace"""

from huggingface_hub import hf_hub_download, list_repo_files
import os
import sys

REPO_ID = "gpahal/bge-m3-onnx-int8"
OUTPUT_DIR = "./onnx"

def download_model():
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    print(f"Downloading model from {REPO_ID}...")

    try:
        # List available files
        files = list_repo_files(REPO_ID)
        print(f"Available files: {files}")

        # Download main model files
        files_to_download = [f for f in files if f.endswith('.onnx') or f.endswith('.onnx_data')]

        if not files_to_download:
            print("No ONNX files found in repository")
            sys.exit(1)

        for filename in files_to_download:
            print(f"Downloading {filename}...")
            filepath = hf_hub_download(
                repo_id=REPO_ID,
                filename=filename,
                local_dir=OUTPUT_DIR,
                local_dir_use_symlinks=False
            )
            size_mb = os.path.getsize(filepath) / (1024 * 1024)
            print(f"{filename} downloaded ({size_mb:.1f} MB)")

        print(f"\nAll files downloaded to {OUTPUT_DIR}/")

        # List downloaded files
        for f in os.listdir(OUTPUT_DIR):
            size_mb = os.path.getsize(os.path.join(OUTPUT_DIR, f)) / (1024 * 1024)
            print(f"   - {f} ({size_mb:.1f} MB)")

    except Exception as e:
        print(f"Error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    download_model()
