#!/usr/bin/env bash
set -euo pipefail

test "$GITHUB_EVENT_NAME" = pull_request
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
RUNNER_TEMP=$(mktemp -d)
export RUNNER_TEMP
trap 'rm -rf "$RUNNER_TEMP"' EXIT

# Give the validator an isolated ref store. The checkout and GitHub keep their tags.
objects=$(git rev-parse --path-format=absolute --git-path objects)
git init -q --bare "$RUNNER_TEMP/git"
export GIT_DIR="$RUNNER_TEMP/git" GIT_ALTERNATE_OBJECT_DIRECTORIES="$objects"
export GITHUB_EVENT_NAME=push GITHUB_REF="refs/tags/dev-${PR_NUMBER}-rc0"
export GITHUB_EVENT_PATH="$RUNNER_TEMP/event.json" GITHUB_OUTPUT="$RUNNER_TEMP/result"
git update-ref HEAD "$GITHUB_SHA"
git update-ref refs/remotes/origin/pr "$GITHUB_SHA"
git update-ref "$GITHUB_REF" "$GITHUB_SHA"
jq -n --arg ref "$GITHUB_REF" --arg after "$GITHUB_SHA" \
  '{ref:$ref, after:$after, created:true, forced:false, deleted:false}' > "$GITHUB_EVENT_PATH"
echo '## PR rehearsal — isolated DEV tag, simulated API and artifact, no publication' >> "$GITHUB_STEP_SUMMARY"
node scripts/web-release.mjs identify
grep -qx 'target=dev' "$GITHUB_OUTPUT"
grep -qx "commit=$GITHUB_SHA" "$GITHUB_OUTPUT"

# Reuse the DEV build from Quality Check and keep the image on this runner.
docker build --iidfile "$RUNNER_TEMP/image" --label "org.opencontainers.image.revision=$GITHUB_SHA" -f - dist/dev <<'DOCKER'
FROM nginx:alpine
COPY . /usr/share/nginx/html/
DOCKER
cat > "$RUNNER_TEMP/api.mjs" <<'MOCK'
import assert from 'node:assert/strict'
globalThis.fetch = async (url, options) => {
  const origin = 'https://epolia-dev.vercel.app'
  assert.equal(options.headers.Origin, origin)
  if (url === 'https://epolia-api-dev.onrender.com/api/student-specialty-suggestions') {
    assert.equal(options.method, 'OPTIONS')
    assert.equal(options.headers['Access-Control-Request-Method'], 'POST')
    assert.equal(options.headers['Access-Control-Request-Headers'], 'authorization,content-type')
    return new Response(null, {status: 204, headers: {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET,POST',
      'access-control-allow-headers': 'authorization,content-type',
    }})
  }
  const responses = {
    'https://epolia-api-dev.onrender.com/api/health': { status: 'ok' },
    'https://epolia-api-dev.onrender.com/api/student-profiles': { items: [], nextCursor: null },
  }
  assert(Object.hasOwn(responses, url))
  return Response.json(responses[url], { headers: { 'access-control-allow-origin': origin } })
}
MOCK
BUILD_IMAGE=$(cat "$RUNNER_TEMP/image")
export BUILD_IMAGE TESTED_COMMIT="$GITHUB_SHA" SITE_ARTIFACT=1
node --import "$RUNNER_TEMP/api.mjs" scripts/web-release.mjs plan
APPROVED_PLAN=$(sed -n 's/^plan=//p' "$GITHUB_OUTPUT")
export APPROVED_PLAN
node --import "$RUNNER_TEMP/api.mjs" scripts/web-release.mjs apply
if grep -q '^publish_' "$GITHUB_OUTPUT"; then exit 1; fi
mkdir -p "$RUNNER_TEMP/dev/.vercel/output"
cp -R dist/dev "$RUNNER_TEMP/dev/.vercel/output/static"
APP_VERSION=$(sed -n 's/^version=//p' "$GITHUB_OUTPUT")
TARGET=dev APP_VERSION="$APP_VERSION" node scripts/prepare-web-site.mjs
