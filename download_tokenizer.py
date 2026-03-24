#!/usr/bin/env python3
"""Download tokenizer files from HuggingFace"""

from huggingface_hub import hf_hub_download, list_repo_files
import os
import sys

REPO_ID = "BAAI/bge-m3"
OUTPUT_DIR = "./models/bge-m3"

def download_tokenizer():
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    print(f"Downloading tokenizer from {REPO_ID}...")

    try:
        # List available files
        files = list_repo_files(REPO_ID)

        # Download tokenizer files
        tokenizer_files = [
            'tokenizer.json',
            'tokenizer_config.json',
            'sentencepiece.bpe.model',
            'special_tokens_map.json',
            'config.json'
        ]

        for filename in tokenizer_files:
            if filename in files:
                print(f"Downloading {filename}...")
                hf_hub_download(
                    repo_id=REPO_ID,
                    filename=filename,
                    local_dir=OUTPUT_DIR,
                    local_dir_use_symlinks=False
                )
                print(f"  Done")

        print(f"\nTokenizer files downloaded to {OUTPUT_DIR}/")

    except Exception as e:
        print(f"Error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    download_tokenizer()
