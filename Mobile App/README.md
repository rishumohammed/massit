# Massit AI Document Assistant (Flutter)

Individual-user mobile application for grounded English & Malayalam AI document Q&A, verifiable source citations, and in-app PDF viewing.

## Architecture
- **Core (`lib/core/`)**: Design system tokens (Apple-inspired light/dark themes, Malayalam-safe typography), Dio API client with JWT access + refresh token rotation, SSE streaming client, and secure storage.
- **Domain (`lib/domain/`)**: Immutable models aligned with `Backend/src/types/domain.ts` and repository interfaces.
- **Data (`lib/data/`)**: Remote repository implementations targeting `/api/v1/auth`, `/api/v1/documents`, and `/api/v1/chat`.
- **Features (`lib/features/`)**: Riverpod controllers and screens for Splash, Login, Home, Document Library, Document Details, PDF Viewer, New Conversation, Chat (SSE), Conversation History, and Account Settings.

## Running
```bash
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000
```

## Testing
```bash
flutter analyze
flutter test
```
