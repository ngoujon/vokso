#!/usr/bin/env bash
# Construit l'app iOS sans signature et la lance dans un simulateur : aucun
# compte Apple Developer n'est nécessaire.
#
# Usage : npm run ios:sim              (iPhone 17 par défaut)
#         npm run ios:sim -- "iPad (A16)"
set -euo pipefail

cd "$(dirname "$0")/.."
DEVICE="${1:-iPhone 17}"
BUILD="${TMPDIR:-/tmp}/vokso-ios-build"

npm run build
npx cap sync ios
xcodebuild -quiet -project ios/App/App.xcodeproj -scheme App -configuration Debug \
  -sdk iphonesimulator -destination "platform=iOS Simulator,name=$DEVICE" \
  -derivedDataPath "$BUILD" CODE_SIGNING_ALLOWED=NO build

xcrun simctl boot "$DEVICE" 2>/dev/null || true # déjà démarré
# VOKSO_SIM_HEADLESS=1 : ne pas amener la fenêtre du simulateur au premier plan.
[[ -n "${VOKSO_SIM_HEADLESS:-}" ]] || open -a Simulator
xcrun simctl install "$DEVICE" "$BUILD/Build/Products/Debug-iphonesimulator/App.app"
xcrun simctl launch "$DEVICE" fr.vokso.app
