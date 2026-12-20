import 'package:flutter_test/flutter_test.dart';
import 'package:massit_document_assistant/domain/models/chat.dart';
import 'package:massit_document_assistant/domain/models/document.dart';
import 'package:massit_document_assistant/domain/models/user.dart';

void main() {
  group('Domain model JSON parsing', () {
    test('AuthTokenResponse parses user and tokens', () {
      final res = AuthTokenResponse.fromJson({
        'accessToken': 'jwt-access',
        'refreshToken': 'jwt-refresh',
        'expiresIn': 900,
        'user': {
          'id': 'u1',
          'email': 'test@example.com',
          'fullName': 'Test User',
          'roles': ['individual_user'],
          'status': 'active',
        },
      });

      expect(res.accessToken, 'jwt-access');
      expect(res.refreshToken, 'jwt-refresh');
      expect(res.expiresIn, 900);
      expect(res.user.email, 'test@example.com');
      expect(res.user.roles, ['individual_user']);
    });

    test('DocumentDetailsBundle parses versions and instruments', () {
      final bundle = DocumentDetailsBundle.fromJson({
        'document': {
          'id': 'doc-1',
          'title': 'KMBR 2019',
          'language': 'en',
          'status': 'published',
          'isPlatformWide': true,
        },
        'versions': [
          {
            'id': 'v1',
            'documentId': 'doc-1',
            'versionNumber': '1.0',
            'effectiveFrom': '2019-11-08',
            'status': 'published',
          },
        ],
        'instruments': [],
      });

      expect(bundle.document.title, 'KMBR 2019');
      expect(bundle.versions.length, 1);
      expect(bundle.versions.first.effectiveFrom, '2019-11-08');
    });

    test('MessageCitation parses both CitationSource and MessageSource shapes', () {
      final sseCitation = MessageCitation.fromJson({
        'documentId': 'doc-1',
        'documentTitle': 'KMBR 2019',
        'versionNumber': '1.0',
        'sectionRef': 'Rule 26(4)',
        'pageNumber': 14,
        'snippet': 'Minimum rear setback is 1.5m',
        'score': 0.92,
      });
      expect(sseCitation.titleLabel, 'KMBR 2019');
      expect(sseCitation.pageNumber, 14);
      expect(sseCitation.accessRevoked, isFalse);

      final hydratedSource = MessageCitation.fromJson({
        'documentId': 'doc-2',
        'documentVersionId': 'ver-2',
        'sectionRef': 'Rule 10',
        'pageNumber': 3,
        'snippet': '[Source access revoked]',
        'relevanceScore': 0.77,
        'accessRevoked': true,
      });
      expect(hydratedSource.versionId, 'ver-2');
      expect(hydratedSource.accessRevoked, isTrue);
      expect(hydratedSource.score, 0.77);
    });
  });
}
