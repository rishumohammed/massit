import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:massit_document_assistant/core/network/sse_client.dart';

void main() {
  group('parseSseStream', () {
    test('parses meta, token, citations, and done frames across chunks', () async {
      const payload = 'event: meta\n'
          'data: {"userMessageId":"u1","assistantMessageId":"a1","language":"en","insufficientEvidence":false}\n\n'
          'event: token\n'
          'data: {"delta":"Minimum setback "}\n\n'
          'event: token\n'
          'data: {"delta":"is 1.5 meters."}\n\n'
          'event: citations\n'
          'data: {"citations":[{"documentId":"d1","documentTitle":"KMBR","pageNumber":12,"snippet":"1.5m"}],"relatedInstruments":[]}\n\n'
          'event: done\n'
          'data: {"assistantMessage":{"id":"a1","sessionId":"s1","role":"assistant","content":"Minimum setback is 1.5 meters.","language":"en","createdAt":"2026-01-01"}}\n\n';

      // Split into arbitrary small byte chunks to verify framing resilience
      final bytes = utf8.encode(payload);
      final chunks = <List<int>>[];
      for (var i = 0; i < bytes.length; i += 17) {
        final end = (i + 17 < bytes.length) ? i + 17 : bytes.length;
        chunks.add(bytes.sublist(i, end));
      }

      final events = await parseSseStream(Stream.fromIterable(chunks)).toList();

      expect(events.length, 5);
      expect(events[0].event, 'meta');
      expect(events[0].data['assistantMessageId'], 'a1');
      expect(events[1].event, 'token');
      expect(events[1].data['delta'], 'Minimum setback ');
      expect(events[2].event, 'token');
      expect(events[2].data['delta'], 'is 1.5 meters.');
      expect(events[3].event, 'citations');
      expect((events[3].data['citations'] as List).length, 1);
      expect(events[4].event, 'done');
    });
  });
}
