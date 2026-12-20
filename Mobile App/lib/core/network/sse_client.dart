import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';

import '../config/app_config.dart';

/// Parsed Server-Sent Event frame from `/api/v1/chat/sessions/:id/messages`.
class SseEvent {
  const SseEvent({required this.event, required this.data});

  final String event;
  final Map<String, dynamic> data;
}

/// Parses a stream of UTF-8 text chunks into [SseEvent] frames.
/// Exposed as a pure helper so it can be unit-tested independently of HTTP.
Stream<SseEvent> parseSseStream(Stream<List<int>> byteStream) async* {
  final lines = utf8.decoder
      .bind(byteStream)
      .transform(const LineSplitter());

  String currentEvent = 'message';
  final dataBuffer = StringBuffer();

  await for (final line in lines) {
    if (line.isEmpty) {
      if (dataBuffer.isNotEmpty) {
        final rawJson = dataBuffer.toString().trim();
        dataBuffer.clear();
        try {
          final decoded = jsonDecode(rawJson);
          if (decoded is Map<String, dynamic>) {
            yield SseEvent(event: currentEvent, data: decoded);
          }
        } catch (_) {
          // Ignore malformed keepalive or partial frames
        }
      }
      currentEvent = 'message';
      continue;
    }

    if (line.startsWith(':')) {
      continue; // SSE comment / keepalive
    }

    if (line.startsWith('event:')) {
      currentEvent = line.substring(6).trim();
    } else if (line.startsWith('data:')) {
      if (dataBuffer.isNotEmpty) {
        dataBuffer.write('\n');
      }
      dataBuffer.write(line.substring(5).trim());
    }
  }

  // Flush trailing frame if stream closed without final blank line
  if (dataBuffer.isNotEmpty) {
    try {
      final decoded = jsonDecode(dataBuffer.toString().trim());
      if (decoded is Map<String, dynamic>) {
        yield SseEvent(event: currentEvent, data: decoded);
      }
    } catch (_) {}
  }
}

/// Client for streaming POST SSE responses via Dio with cancellation support.
class SseClient {
  SseClient(this._dio);

  final Dio _dio;

  Stream<SseEvent> streamPost({
    required String path,
    required Map<String, dynamic> body,
    required CancelToken cancelToken,
  }) async* {
    final response = await _dio.post<ResponseBody>(
      path,
      data: {...body, 'stream': true},
      cancelToken: cancelToken,
      options: Options(
        responseType: ResponseType.stream,
        receiveTimeout: AppConfig.streamTimeout,
        headers: const {
          'Accept': 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
      ),
    );

    final stream = response.data?.stream;
    if (stream == null) return;

    yield* parseSseStream(stream);
  }
}
