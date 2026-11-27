import 'package:flutter_test/flutter_test.dart';
import 'package:ubuntu_aid_mobile/main.dart';

void main() {
  test('request model tolerates sparse API payloads', () {
    final request = AidRequest.fromJson({'id': 42, 'title': 'Food support'});
    expect(request.id, '42');
    expect(request.title, 'Food support');
    expect(request.status, 'pending');
    expect(request.description, isEmpty);
  });

  testWidgets('app opens public discovery without an account', (tester) async {
    final api = AidApi(baseUrl: 'http://127.0.0.1:1/api/v1');
    await tester.pumpWidget(UbuntuAidApp(api: api));
    expect(find.text('ubuntu aid'), findsOneWidget);
    expect(find.text('Help starts with\nshowing up.'), findsOneWidget);
    expect(find.text('Sign in'), findsOneWidget);
  });
}
