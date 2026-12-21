import 'package:flutter_test/flutter_test.dart';
import 'package:massit_client_reader/core/config/app_config.dart';
import 'package:massit_client_reader/domain/models/document.dart';

void main() {
  group('AppConfig URL Normalization', () {
    test('appends /api/v1 once and strips trailing slashes', () {
      expect(
        AppConfig.normalizeBaseApiUrl('https://api.manqo.in'),
        'https://api.manqo.in/api/v1',
      );
      expect(
        AppConfig.normalizeBaseApiUrl('https://api.manqo.in/'),
        'https://api.manqo.in/api/v1',
      );
      expect(
        AppConfig.normalizeBaseApiUrl('https://api.manqo.in/api/v1/'),
        'https://api.manqo.in/api/v1',
      );
      expect(
        AppConfig.normalizeServerRoot('https://api.manqo.in/api/v1/'),
        'https://api.manqo.in',
      );
    });
  });

  group('Digital Document Models', () {
    test('parses DigitalDocumentContentBundle with index, prose, and table', () {
      final json = <String, dynamic>{
        'document': {
          'id': 'd1',
          'categoryId': 'c1',
          'title': 'KPBR 2019',
          'referenceNumber': 'GO 78/2019',
          'issuingAuthority': 'LSGD',
          'language': 'en',
          'status': 'published',
          'isPlatformWide': true,
          'createdAt': '2026-01-01T00:00:00Z',
          'updatedAt': '2026-01-01T00:00:00Z',
        },
        'version': {
          'id': 'v1',
          'documentId': 'd1',
          'versionNumber': '1.0',
          'status': 'published',
        },
        'versions': [
          {
            'id': 'v1',
            'documentId': 'd1',
            'versionNumber': '1.0',
            'status': 'published',
          },
        ],
        'index': [
          {
            'anchorId': 'blk-1',
            'level': 1,
            'kind': 'chapter',
            'title': 'CHAPTER I',
            'chapterRef': 'CHAPTER I',
            'sectionRef': null,
            'pageStart': 1,
            'pageEnd': 1,
          },
          {
            'anchorId': 'tbl-1',
            'level': 2,
            'kind': 'table',
            'title': 'Table 1: Setbacks',
            'chapterRef': 'CHAPTER I',
            'sectionRef': 'Rule 24',
            'pageStart': 2,
            'pageEnd': 2,
          },
        ],
        'blocks': [
          {
            'anchorId': 'blk-1',
            'order': 0,
            'type': 'prose',
            'chapterRef': 'CHAPTER I',
            'sectionRef': 'Rule 1',
            'pageStart': 1,
            'pageEnd': 1,
            'language': 'en',
            'content': 'Short title and commencement.',
            'contentMalayalam': null,
            'table': null,
          },
          {
            'anchorId': 'tbl-1',
            'order': 1,
            'type': 'table',
            'chapterRef': null,
            'sectionRef': 'Rule 24',
            'pageStart': 2,
            'pageEnd': 2,
            'language': 'en',
            'content': 'Table 1: Setbacks Residential 3.0 m',
            'contentMalayalam': null,
            'table': {
              'id': 't1',
              'tableIndex': 0,
              'title': 'Table 1: Setbacks',
              'sectionRef': 'Rule 24',
              'pageNumber': 2,
              'headers': ['Category', 'Front'],
              'rows': [
                ['Residential', '3.0 m'],
              ],
              'units': 'm',
              'footnotes': 'Corner plot note.',
              'markdownRepresentation': '| Category | Front |',
            },
          },
        ],
        'stats': {
          'blockCount': 2,
          'tableCount': 1,
          'pageCount': 2,
          'wordCount': 10,
        },
      };

      final bundle = DigitalDocumentContentBundle.fromJson(json);
      expect(bundle.document.title, 'KPBR 2019');
      expect(bundle.index.length, 2);
      expect(bundle.blocks.length, 2);
      expect(bundle.blocks[1].table?.headers, ['Category', 'Front']);
      expect(bundle.stats.tableCount, 1);
      expect(bundle.blocks[0].matchesQuery('short title'), isTrue);
      expect(bundle.blocks[1].matchesQuery('3.0 m'), isTrue);
      expect(bundle.blocks[0].matchesQuery('missing'), isFalse);
    });
  });
}

