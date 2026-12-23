#!/usr/bin/env bash
# Puts a backup into the database at RESTORE_URI. Use a new, empty database, look at it, then point
# the server at it. It never deletes or replaces anything: it stops if a record is already there.
#   RESTORE_URI='...' BACKUP_PASSPHRASE='...' scripts/db-restore.sh <file>
set -euo pipefail
umask 077

file="${1:?Which backup file?}"
: "${RESTORE_URI:?Set RESTORE_URI to the database to restore into}"
: "${BACKUP_PASSPHRASE:?Set BACKUP_PASSPHRASE to the one the backup was made with}"

config="$(mktemp)"
trap 'rm -f "$config"' EXIT
printf "uri: '%s'\n" "${RESTORE_URI//\'/\'\'}" >"$config"

openssl enc -d -aes-256-cbc -md sha256 -pbkdf2 -iter 600000 -pass env:BACKUP_PASSPHRASE -in "$file" |
  mongorestore --config="$config" --archive --gzip --stopOnError
