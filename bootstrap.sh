#!/bin/sh
set -eu

REPO_HTTPS="https://github.com/adamhl8/homelab.git"
REPO_DIR="$HOME/homelab"
AGE_KEY="$HOME/.config/sops/age/keys.txt"

if ! command -v brew >/dev/null 2>&1; then
  echo "Installing homebrew..."
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
fi

BREW="/opt/homebrew/bin/brew"
eval "$("$BREW" shellenv)"

if [ ! -d "$REPO_DIR/.git" ]; then
  echo "Cloning homelab into $REPO_DIR..."
  git clone "$REPO_HTTPS" "$REPO_DIR"
fi
cd "$REPO_DIR"

# Install what tsinfra needs, plus `lefthook` for the `bask prepare` that `bun install` runs.
# Get Bun from the tap `brew.ts` lists, because Homebrew won't switch an installed formula to another tap.
echo "Installing bun, sops, age, lefthook..."
brew install oven-sh/bun/bun sops age lefthook
bun install

if [ ! -f "$AGE_KEY" ]; then
  echo "Decrypting age key..."
  mkdir -p "$(dirname "$AGE_KEY")"
  until age -o "$AGE_KEY" -d secrets/key.age; do
    echo "Failed to decrypt, try again"
  done
  chmod 600 "$AGE_KEY"
fi

# Print the apply command instead of running it, so the apply stays a step of its own.
# Give `bunx` its full path because this script can't change the PATH of the shell that ran it.
cat <<'EOF'

Bootstrap done. Before you apply the macbook host, make sure that:
  - This account is named adam, and its password is homelab_password from the vault
  - FileVault is on
  - You're signed in to iCloud and the App Store, or the apply fails on the App Store apps
  - The Canon printer is on

Then run:
  cd ~/homelab && /opt/homebrew/bin/bunx tsinfra apply macbook
EOF
