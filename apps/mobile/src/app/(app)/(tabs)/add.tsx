// The "add" tab never actually navigates here — its tabPress is intercepted in
// _layout.tsx to open the /add modal. This screen exists only so expo-router
// registers the route.
export default function AddTabPlaceholder() {
  return null;
}
