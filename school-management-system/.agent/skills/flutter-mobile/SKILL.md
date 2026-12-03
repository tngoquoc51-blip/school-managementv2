---
name: flutter-mobile
description: Build cross-platform mobile apps with Flutter and Dart (widgets, state management, navigation, REST calls, local storage). Use whenever the user mentions Flutter, Dart, pubspec, mobile app, Android/iOS app, or widgets.
---

# Flutter Mobile

## Structure
`lib/{core,features/<feature>/{data,domain,presentation}}`. One feature per folder.

## Guidelines
- State management: Riverpod (default) or Bloc; avoid `setState` beyond local UI state.
- Navigation: `go_router`. HTTP: `dio` with interceptors; parse JSON into typed models (`freezed`/`json_serializable`).
- Split big widgets; use `const` constructors; use `ListView.builder` for long lists.
- Handle loading, empty, and error states explicitly on every screen.
- Secrets/tokens in `flutter_secure_storage`, not SharedPreferences.
- Respect safe areas, text scaling, dark mode, and multiple screen sizes.
- Never use a `BuildContext` after an `await` without checking `mounted`.

## Verify
`flutter analyze`, `flutter test`, `dart format .`, then `flutter run`.
