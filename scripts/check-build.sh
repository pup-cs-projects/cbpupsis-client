#!/usr/bin/env bash
# Checks the production builds in apps/*/dist before they can ship (FR-008):
#
#   1. No source maps. Each vite.config.ts sets build.sourcemap: false; this proves it.
#   2. No secrets. Vite inlines every VITE_* value into the public JavaScript, so a secret key put
#      in one by mistake would be readable by anyone. Fails on the shapes of the keys this
#      project could leak: Stripe-style secret keys (sk_live_, sk_test_), Xendit keys (xnd_),
#      Resend keys (re_), and AWS access key ids (AKIA).
#
# Run after `npm run build`: bash scripts/check-build.sh
set -euo pipefail

shopt -s nullglob
dists=(apps/*/dist)
if [ ${#dists[@]} -eq 0 ]; then
  echo "No apps/*/dist folders. Run npm run build first." >&2
  exit 1
fi

status=0

maps=$(find "${dists[@]}" -name '*.map' -print)
if [ -n "$maps" ]; then
  echo "::error::Source maps found in the build output:"
  echo "$maps"
  status=1
else
  echo "No source maps in ${dists[*]}."
fi

# Whole tokens only, so minified identifiers such as `pre_` or `store_` never match.
pattern='(^|[^A-Za-z0-9_])(sk_(live|test)_[A-Za-z0-9]{8,}|xnd_[a-z]+_[A-Za-z0-9]{8,}|re_[A-Za-z0-9]{6,}_[A-Za-z0-9]{8,}|AKIA[0-9A-Z]{16})'
if hits=$(grep -rEno --include='*.js' --include='*.html' "$pattern" "${dists[@]}"); then
  echo "::error::Something shaped like a secret key is in the built JavaScript:"
  # Show where, never the whole value.
  echo "$hits" | sed -E 's/(sk_|xnd_|re_|AKIA)([A-Za-z0-9_]{4}).*/\1\2…/'
  status=1
else
  echo "No secret keys in the built JavaScript."
fi

exit $status
