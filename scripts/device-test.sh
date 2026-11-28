#!/bin/bash
set -e

echo "=== Device Testing Setup ==="
echo

echo "Validating code..."
npm run typecheck
npm test
npx expo-doctor

echo
echo "=== Ready for device testing ==="
echo "Starting Expo dev server with tunnel..."
echo "This creates a secure tunnel to your device."
echo "Scan the QR code with Expo Go on your phone/tablet."
echo

npx expo start --tunnel
