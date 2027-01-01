// Test-only preview screens (ios-sheet-se.yml builds with EXPO_PUBLIC_E2E_PREVIEW=1). Inlined at build time, so a
// store or TestFlight build never shows the link or the screen.
export const e2ePreview = () => process.env.EXPO_PUBLIC_E2E_PREVIEW === '1';
