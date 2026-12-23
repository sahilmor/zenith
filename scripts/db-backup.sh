#!/usr/bin/env bash
# Saves the whole database to one encrypted file.
#   MONGODB_URI='...' BACKUP_PASSPHRASE='...' scripts/db-backup.sh [file]
# Without the passphrase the file can't be opened by anyone, you included. Keep it somewhere else.
set -euo pipefail
umask 077

: "${MONGODB_URI:?Set MONGODB_URI to the database to back up}"
: "${BACKUP_PASSPHRASE:?Set BACKUP_PASSPHRASE to a long passphrase you keep in a password manager}"
if ((${#BACKUP_PASSPHRASE} < 20)); then
  echo 'BACKUP_PASSPHRASE must be at least 20 characters.' >&2
  exit 1
fi

file="${1:-backups/zenith-$(date -u +%Y-%m-%dT%H%M%SZ).archive.enc}"
mkdir -p "$(dirname "$file")"
# The address goes in a private file: on the command line, other programs could read it.
config="$(mktemp)"
trap 'rm -f "$config" "$file.partial"' EXIT
printf "uri: '%s'\n" "${MONGODB_URI//\'/\'\'}" >"$config"

mongodump --config="$config" --archive --gzip |
  openssl enc -aes-256-cbc -md sha256 -pbkdf2 -iter 600000 -salt -pass env:BACKUP_PASSPHRASE -out "$file.partial"
# Only a backup that finished gets the real name.
mv "$file.partial" "$file"
echo "Saved $file ($(du -h "$file" | cut -f1 | tr -d ' ')). Test it: npm run db:restore-test -- $file"
