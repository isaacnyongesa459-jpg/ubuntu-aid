import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

const apiBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: 'http://localhost:8000/api/v1',
);

void main() => runApp(UbuntuAidApp(api: AidApi(baseUrl: apiBaseUrl)));

enum UserRole { applicant, helper, admin }

class AidUser {
  const AidUser({required this.id, required this.email, required this.role});

  final String id;
  final String email;
  final UserRole role;

  factory AidUser.fromJson(Map<String, dynamic> json) => AidUser(
        id: '${json['id'] ?? ''}',
        email: '${json['email'] ?? ''}',
        role: UserRole.values.firstWhere(
          (role) => role.name == json['role'],
          orElse: () => UserRole.applicant,
        ),
      );
}

class AidCategory {
  const AidCategory({required this.id, required this.name});

  final String id;
  final String name;

  factory AidCategory.fromJson(Map<String, dynamic> json) => AidCategory(
        id: '${json['id'] ?? ''}',
        name: '${json['name'] ?? 'Other emergencies'}',
      );
}

class AidRequest {
  const AidRequest({
    required this.id,
    required this.title,
    required this.description,
    this.status = 'pending',
    this.location = '',
    this.amountKes = 0,
  });

  final String id;
  final String title;
  final String description;
  final String status;
  final String location;
  final int amountKes;

  factory AidRequest.fromJson(Map<String, dynamic> json) => AidRequest(
        id: '${json['id'] ?? ''}',
        title: '${json['title'] ?? 'Aid request'}',
        description: '${json['description'] ?? ''}',
        status: '${json['status'] ?? 'pending'}',
        location: '${json['broad_region'] ?? json['location'] ?? ''}',
        amountKes: (json['amount_kes'] as num?)?.toInt() ?? 0,
      );
}

class ApiException implements Exception {
  const ApiException(this.message, [this.statusCode]);
  final String message;
  final int? statusCode;

  @override
  String toString() => message;
}

/// Shared FastAPI client; endpoint paths are relative to the versioned API URL.
class AidApi {
  AidApi({
    required String baseUrl,
    http.Client? client,
    FlutterSecureStorage? storage,
  })  : baseUrl = baseUrl.replaceFirst(RegExp(r'/$'), ''),
        _client = client ?? http.Client(),
        _storage = storage ?? const FlutterSecureStorage();

  final String baseUrl;
  final http.Client _client;
  final FlutterSecureStorage _storage;
  Future<bool>? _refreshInFlight;

  Future<Map<String, String>> _headers({bool authenticated = true}) async {
    final token = authenticated ? await _storage.read(key: 'access_token') : null;
    return {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
    };
  }

  Future<http.Response> _send(
    String method,
    String path, {
    Map<String, dynamic>? body,
    bool authenticated = true,
  }) async {
    final uri = Uri.parse('$baseUrl$path');
    final headers = await _headers(authenticated: authenticated);
    try {
      switch (method) {
        case 'GET':
          return await _client.get(uri, headers: headers);
        case 'POST':
          return await _client.post(uri, headers: headers, body: jsonEncode(body ?? {}));
        case 'DELETE':
          return await _client.delete(uri, headers: headers);
        default:
          throw const ApiException('Unsupported API method.');
      }
    } on ApiException {
      rethrow;
    } on Exception catch (error) {
      throw ApiException('Could not connect to the service. Check the API URL and network. ($error)');
    }
  }

  Future<bool> _refresh() async {
    if (_refreshInFlight != null) return _refreshInFlight!;
    final task = _performRefresh();
    _refreshInFlight = task;
    try {
      return await task;
    } finally {
      _refreshInFlight = null;
    }
  }

  Future<bool> _performRefresh() async {
    final token = await _storage.read(key: 'refresh_token');
    if (token == null || token.isEmpty) return false;
    try {
      final response = await _send(
        'POST',
        '/auth/refresh',
        authenticated: false,
        body: {'refresh_token': token},
      );
      if (response.statusCode < 200 || response.statusCode >= 300) return false;
      final payload = jsonDecode(response.body) as Map<String, dynamic>;
      await _storeTokenPair(payload);
      return true;
    } on Exception {
      return false;
    }
  }

  Future<void> _storeTokenPair(Map<String, dynamic> payload) async {
    final access = payload['access_token'];
    final refresh = payload['refresh_token'];
    if (access is! String || refresh is! String) {
      throw const ApiException('Authentication response did not contain a token pair.');
    }
    await _storage.write(key: 'access_token', value: access);
    await _storage.write(key: 'refresh_token', value: refresh);
  }

  Future<dynamic> _decode(http.Response response) async {
    dynamic payload;
    if (response.body.isNotEmpty) {
      try {
        payload = jsonDecode(response.body);
      } on FormatException {
        payload = response.body;
      }
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final message = payload is Map
          ? '${payload['detail'] ?? payload['message'] ?? 'Request failed'}'
          : 'Request failed (${response.statusCode})';
      throw ApiException(message, response.statusCode);
    }
    return payload;
  }

  Future<dynamic> _request(
    String method,
    String path, {
    Map<String, dynamic>? body,
    bool retryWithRefresh = true,
  }) async {
    var response = await _send(method, path, body: body);
    final publicAuthRoute = path.startsWith('/auth/login') ||
        path.startsWith('/auth/register') ||
        path.startsWith('/auth/refresh');
    if (response.statusCode == 401 && retryWithRefresh && !publicAuthRoute) {
      if (await _refresh()) {
        response = await _send(method, path, body: body);
      } else {
        await clearSession();
      }
    }
    return _decode(response);
  }

  List<dynamic> _list(dynamic payload) => payload is List
      ? payload
      : payload is Map && payload['data'] is List
          ? payload['data'] as List
          : payload is Map && payload['items'] is List
              ? payload['items'] as List
              : const [];

  Future<List<AidCategory>> categories() async => _list(await _request('GET', '/categories'))
      .whereType<Map>()
      .map((row) => AidCategory.fromJson(Map<String, dynamic>.from(row)))
      .toList();

  Future<List<AidRequest>> discoverRequests() async => _list(await _request('GET', '/requests'))
      .whereType<Map>()
      .map((row) => AidRequest.fromJson(Map<String, dynamic>.from(row)))
      .toList();

  Future<AidUser> login(String email, String password) async {
    final tokens = Map<String, dynamic>.from(await _request(
      'POST',
      '/auth/login',
      retryWithRefresh: false,
      body: {'email': email, 'password': password},
    ) as Map);
    await _storeTokenPair(tokens);
    try {
      return AidUser.fromJson(Map<String, dynamic>.from(await _request('GET', '/auth/me') as Map));
    } catch (_) {
      await clearSession();
      rethrow;
    }
  }

  Future<AidUser> register(String email, String password, UserRole role) async {
    await _request(
      'POST',
      '/auth/register',
      retryWithRefresh: false,
      body: {'email': email, 'password': password, 'role': role.name},
    );
    return login(email, password);
  }

  Future<List<AidRequest>> myRequests() async => _list(await _request('GET', '/requests/mine'))
      .whereType<Map>()
      .map((row) => AidRequest.fromJson(Map<String, dynamic>.from(row)))
      .toList();

  Future<AidRequest> submitRequest(Map<String, dynamic> fields) async => AidRequest.fromJson(
        Map<String, dynamic>.from(await _request('POST', '/requests', body: fields) as Map),
      );

  Future<List<AidRequest>> savedRequests() async => _list(await _request('GET', '/saved-requests'))
      .whereType<Map>()
      .map((row) => AidRequest.fromJson(Map<String, dynamic>.from(row)))
      .toList();

  Future<void> saveRequest(String id) async {
    await _request('POST', '/saved-requests/${Uri.encodeComponent(id)}');
  }

  Future<void> unsaveRequest(String id) async {
    await _request('DELETE', '/saved-requests/${Uri.encodeComponent(id)}');
  }

  Future<List<AidRequest>> adminQueue() async => _list(await _request('GET', '/admin/requests'))
      .whereType<Map>()
      .map((row) => AidRequest.fromJson(Map<String, dynamic>.from(row)))
      .toList();

  Future<void> moderateRequest(String id, String decision) async {
    await _request('POST', '/requests/${Uri.encodeComponent(id)}/moderate?decision=$decision');
  }

  Future<Map<String, dynamic>> requestContact(String requestId) async =>
      Map<String, dynamic>.from(await _request(
        'POST',
        '/contact-requests',
        body: {'request_id': requestId},
      ) as Map);

  Future<List<Map<String, dynamic>>> myContactRequests() async =>
      _list(await _request('GET', '/contact-requests/mine'))
          .whereType<Map>()
          .map((row) => Map<String, dynamic>.from(row))
          .toList();

  Future<void> consentToContact(String id, {required bool approve, String? channel}) async {
    await _request(
      'POST',
      '/contact-requests/${Uri.encodeComponent(id)}/consent',
      body: {'approved': approve, 'channel': channel},
    );
  }

  Future<List<dynamic>> donations() async => _list(await _request('GET', '/donations/mine'));

  Future<void> logout() async {
    final refresh = await _storage.read(key: 'refresh_token');
    if (refresh != null) {
      try {
        await _request(
          'POST',
          '/auth/logout',
          retryWithRefresh: false,
          body: {'refresh_token': refresh},
        );
      } on Exception {
        // Always remove local credentials even when the service cannot be reached.
      }
    }
    await clearSession();
  }

  Future<void> clearSession() async {
    await _storage.delete(key: 'access_token');
    await _storage.delete(key: 'refresh_token');
  }
}

class UbuntuAidApp extends StatefulWidget {
  const UbuntuAidApp({super.key, required this.api});
  final AidApi api;

  @override
  State<UbuntuAidApp> createState() => _UbuntuAidAppState();
}

class _UbuntuAidAppState extends State<UbuntuAidApp> {
  AidUser? user;
  int tab = 0;

  void signIn(AidUser value) => setState(() => user = value);

  Future<void> signOut() async {
    await widget.api.logout();
    setState(() => user = null);
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Ubuntu Aid',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(
          colorScheme: ColorScheme.fromSeed(
            seedColor: const Color(0xff123f32),
            primary: const Color(0xff123f32),
            secondary: const Color(0xffd4af62),
            surface: const Color(0xfff6f7f4),
          ),
          useMaterial3: true,
          scaffoldBackgroundColor: const Color(0xfff6f7f4),
        ),
        home: HomeShell(
          api: widget.api,
          user: user,
          tab: tab,
          onTab: (value) => setState(() => tab = value),
          onSignIn: signIn,
          onSignOut: signOut,
        ),
      );
}

class _NavItem {
  const _NavItem(this.label, this.icon);
  final String label;
  final IconData icon;
}

class HomeShell extends StatelessWidget {
  const HomeShell({
    super.key,
    required this.api,
    required this.user,
    required this.tab,
    required this.onTab,
    required this.onSignIn,
    required this.onSignOut,
  });

  final AidApi api;
  final AidUser? user;
  final int tab;
  final ValueChanged<int> onTab;
  final ValueChanged<AidUser> onSignIn;
  final Future<void> Function() onSignOut;

  List<_NavItem> get nav => [
        _NavItem('Discover', Icons.travel_explore),
        if (user?.role == UserRole.applicant) ...[
          _NavItem('My requests', Icons.assignment_outlined),
          _NavItem('Contact requests', Icons.mark_chat_unread_outlined),
        ],
        if (user?.role == UserRole.helper) ...[
          _NavItem('Saved', Icons.bookmark_border),
          _NavItem('Donations', Icons.volunteer_activism),
        ],
        if (user?.role == UserRole.admin) _NavItem('Admin', Icons.admin_panel_settings),
        _NavItem('Settings', Icons.settings_outlined),
      ];

  @override
  Widget build(BuildContext context) {
    final items = nav;
    final selected = tab.clamp(0, items.length - 1).toInt();
    final label = items[selected].label;
    final Widget page = switch (label) {
      'My requests' => RequestsPage(api: api),
      'Contact requests' => ContactInboxPage(api: api),
      'Saved' => DataListPage(title: 'Saved requests', load: api.savedRequests),
      'Donations' => DonationsPage(api: api),
      'Admin' => AdminPage(api: api, user: user),
      'Settings' => SettingsPage(user: user, onSignIn: onSignIn, onSignOut: onSignOut),
      _ => DiscoverPage(api: api, user: user, onSignIn: onSignIn),
    };

    return LayoutBuilder(builder: (context, constraints) {
      final wide = constraints.maxWidth >= 760;
      return Scaffold(
        appBar: AppBar(
          title: const Text('ubuntu aid', style: TextStyle(fontWeight: FontWeight.w800, letterSpacing: -.5)),
          actions: [
            if (user == null)
              TextButton(
                onPressed: () => Navigator.push(context, MaterialPageRoute(
                  builder: (_) => AuthPage(api: api, onSignIn: onSignIn),
                )),
                child: const Text('Sign in'),
              )
            else
              Padding(
                padding: const EdgeInsets.only(right: 18),
                child: Center(child: Text(user!.email)),
              ),
          ],
        ),
        body: Row(children: [
          if (wide)
            NavigationRail(
              selectedIndex: selected,
              onDestinationSelected: onTab,
              labelType: NavigationRailLabelType.all,
              destinations: [
                for (final item in items)
                  NavigationRailDestination(icon: Icon(item.icon), label: Text(item.label)),
              ],
            ),
          Expanded(child: Center(child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 960),
            child: page,
          ))),
        ]),
        bottomNavigationBar: wide
            ? null
            : NavigationBar(
                selectedIndex: selected,
                onDestinationSelected: onTab,
                destinations: [
                  for (final item in items)
                    NavigationDestination(icon: Icon(item.icon), label: item.label),
                ],
              ),
      );
    });
  }
}

class DiscoverPage extends StatefulWidget {
  const DiscoverPage({super.key, required this.api, required this.user, required this.onSignIn});
  final AidApi api;
  final AidUser? user;
  final ValueChanged<AidUser> onSignIn;

  @override
  State<DiscoverPage> createState() => _DiscoverPageState();
}

class _DiscoverPageState extends State<DiscoverPage> {
  late Future<List<AidRequest>> future;

  @override
  void initState() {
    super.initState();
    future = widget.api.discoverRequests();
  }

  void reload() => setState(() => future = widget.api.discoverRequests());

  @override
  Widget build(BuildContext context) => ListView(
        padding: const EdgeInsets.all(22),
        children: [
          Container(
            padding: const EdgeInsets.all(26),
            decoration: BoxDecoration(color: const Color(0xffe4eee7), borderRadius: BorderRadius.circular(24)),
            child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Dignity. Solidarity. Ubuntu.', style: TextStyle(color: Color(0xff123f32), fontWeight: FontWeight.bold)),
              SizedBox(height: 12),
              Text('Help starts with\nshowing up.', style: TextStyle(fontSize: 34, height: 1.1, fontWeight: FontWeight.w800)),
              SizedBox(height: 12),
              Text('Discover community requests and connect with care. Browse publicly; sign in when you are ready to help or ask for support.'),
            ]),
          ),
          const SizedBox(height: 24),
          Row(children: [
            const Expanded(child: Text('Community requests', style: TextStyle(fontSize: 21, fontWeight: FontWeight.bold))),
            IconButton(onPressed: reload, icon: const Icon(Icons.refresh)),
          ]),
          FutureBuilder<List<AidRequest>>(
            future: future,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(child: Padding(padding: EdgeInsets.all(30), child: CircularProgressIndicator()));
              }
              if (snapshot.hasError) return Problem(message: '${snapshot.error}', retry: reload);
              final requests = snapshot.data ?? [];
              if (requests.isEmpty) return const Empty(message: 'No public requests yet. Please check back soon.');
              return Column(children: [
                for (final request in requests)
                  RequestCard(
                    request: request,
                    onSave: widget.user?.role == UserRole.helper
                        ? () async {
                            try {
                              await widget.api.saveRequest(request.id);
                              if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Request saved')));
                            } catch (error) {
                              if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error')));
                            }
                          }
                        : null,
                    onMessage: () => widget.user == null
                        ? Navigator.push(context, MaterialPageRoute(builder: (_) => AuthPage(api: widget.api, onSignIn: widget.onSignIn)))
                        : widget.user?.role != UserRole.helper
                            ? ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Only helper accounts can express interest.')))
                            : showDialog(context: context, builder: (_) => InterestDialog(api: widget.api, request: request)),
                  ),
              ]);
            },
          ),
        ],
      );
}

class RequestCard extends StatelessWidget {
  const RequestCard({super.key, required this.request, this.onSave, this.onMessage});
  final AidRequest request;
  final VoidCallback? onSave;
  final VoidCallback? onMessage;

  @override
  Widget build(BuildContext context) => Card(
        margin: const EdgeInsets.only(bottom: 12),
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Text(request.title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold))),
              Chip(label: Text(request.status)),
            ]),
            if (request.location.isNotEmpty) Text(request.location, style: TextStyle(color: Theme.of(context).colorScheme.primary)),
            const SizedBox(height: 8),
            Text(request.description),
            if (request.amountKes > 0) Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text('Requested amount: KSh ${request.amountKes}'),
            ),
            const SizedBox(height: 12),
            Wrap(spacing: 8, children: [
              if (onSave != null) OutlinedButton.icon(onPressed: onSave, icon: const Icon(Icons.bookmark_add_outlined), label: const Text('Save')),
              FilledButton.icon(onPressed: onMessage, icon: const Icon(Icons.volunteer_activism), label: const Text('Offer help')),
            ]),
          ]),
        ),
      );
}

class AuthPage extends StatefulWidget {
  const AuthPage({super.key, required this.api, required this.onSignIn});
  final AidApi api;
  final ValueChanged<AidUser> onSignIn;

  @override
  State<AuthPage> createState() => _AuthPageState();
}

class _AuthPageState extends State<AuthPage> {
  final form = GlobalKey<FormState>();
  final email = TextEditingController();
  final password = TextEditingController();
  bool register = false;
  bool busy = false;
  UserRole role = UserRole.applicant;

  Future<void> submit() async {
    if (!form.currentState!.validate()) return;
    setState(() => busy = true);
    try {
      final user = register
          ? await widget.api.register(email.text.trim(), password.text, role)
          : await widget.api.login(email.text.trim(), password.text);
      widget.onSignIn(user);
      if (mounted) Navigator.pop(context);
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error')));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(register ? 'Create account' : 'Sign in')),
        body: Center(child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Form(key: form, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              if (register) const Text('Only applicant and helper accounts can self-register. Administrator access is provisioned out of band.'),
              TextFormField(
                controller: email,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(labelText: 'Email'),
                validator: (value) => value == null || !value.contains('@') ? 'Enter a valid email' : null,
              ),
              TextFormField(
                controller: password,
                obscureText: true,
                decoration: const InputDecoration(labelText: 'Password'),
                validator: (value) => value == null || value.length < 12 ? 'Use at least 12 characters' : null,
              ),
              if (register) DropdownButtonFormField<UserRole>(
                value: role,
                decoration: const InputDecoration(labelText: 'I am joining as'),
                items: const [
                  DropdownMenuItem(value: UserRole.applicant, child: Text('Applicant')),
                  DropdownMenuItem(value: UserRole.helper, child: Text('Helper')),
                ],
                onChanged: (value) => setState(() => role = value ?? UserRole.applicant),
              ),
              const SizedBox(height: 18),
              FilledButton(onPressed: busy ? null : submit, child: Text(busy ? 'Please wait…' : register ? 'Create account' : 'Sign in')),
              TextButton(onPressed: () => setState(() => register = !register), child: Text(register ? 'Already have an account? Sign in' : 'New here? Create an account')),
            ])),
          ),
        )),
      );
}

class RequestsPage extends StatefulWidget {
  const RequestsPage({super.key, required this.api});
  final AidApi api;

  @override
  State<RequestsPage> createState() => _RequestsPageState();
}

class _RequestsPageState extends State<RequestsPage> {
  late Future<List<AidRequest>> future;

  @override
  void initState() {
    super.initState();
    future = widget.api.myRequests();
  }

  void reload() => setState(() => future = widget.api.myRequests());

  Future<void> create() async {
    final created = await showDialog<bool>(context: context, builder: (_) => NewRequestDialog(api: widget.api));
    if (created == true) reload();
  }

  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(22), children: [
        Row(children: [
          const Expanded(child: Text('My requests', style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold))),
          FilledButton.icon(onPressed: create, icon: const Icon(Icons.add), label: const Text('New')),
        ]),
        FutureBuilder<List<AidRequest>>(
          future: future,
          builder: (context, snapshot) => snapshot.hasError
              ? Problem(message: '${snapshot.error}', retry: reload)
              : snapshot.connectionState == ConnectionState.waiting
                  ? const Center(child: CircularProgressIndicator())
                  : (snapshot.data?.isEmpty ?? true)
                      ? const Empty(message: 'Your submitted requests will appear here.')
                      : Column(children: [for (final request in snapshot.data!) RequestCard(request: request)]),
        ),
      ]);
}

class NewRequestDialog extends StatefulWidget {
  const NewRequestDialog({super.key, required this.api});
  final AidApi api;

  @override
  State<NewRequestDialog> createState() => _NewRequestDialogState();
}

class _NewRequestDialogState extends State<NewRequestDialog> {
  final title = TextEditingController();
  final description = TextEditingController();
  final region = TextEditingController();
  final amount = TextEditingController();
  late Future<List<AidCategory>> categoryFuture;
  AidCategory? selectedCategory;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    categoryFuture = widget.api.categories();
  }

  Future<void> submit() async {
    final category = selectedCategory;
    final amountValue = int.tryParse(amount.text);
    if (category == null || title.text.trim().length < 5 || description.text.trim().length < 20 || amountValue == null || amountValue < 0) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Choose a category and provide a title, story, and valid amount.')));
      return;
    }
    setState(() => busy = true);
    try {
      await widget.api.submitRequest({
        'category_id': category.id,
        'title': title.text.trim(),
        'description': description.text.trim(),
        'amount_kes': amountValue,
        'broad_region': region.text.trim().isEmpty ? null : region.text.trim(),
      });
      if (mounted) Navigator.pop(context, true);
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error')));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: const Text('Request support'),
        content: SingleChildScrollView(child: FutureBuilder<List<AidCategory>>(
          future: categoryFuture,
          builder: (context, snapshot) {
            if (snapshot.hasError) return Text('Categories are unavailable: ${snapshot.error}');
            if (!snapshot.hasData) return const Padding(padding: EdgeInsets.all(16), child: CircularProgressIndicator());
            final categories = snapshot.data!;
            selectedCategory ??= categories.isEmpty ? null : categories.first;
            return Column(mainAxisSize: MainAxisSize.min, children: [
              if (categories.isEmpty) const Text('No request categories are configured.'),
              if (categories.isNotEmpty) DropdownButtonFormField<AidCategory>(
                value: selectedCategory,
                decoration: const InputDecoration(labelText: 'Category'),
                items: [for (final item in categories) DropdownMenuItem(value: item, child: Text(item.name))],
                onChanged: (value) => setState(() => selectedCategory = value),
              ),
              TextField(controller: title, decoration: const InputDecoration(labelText: 'Story title (5+ characters)')),
              TextField(controller: description, maxLines: 3, decoration: const InputDecoration(labelText: 'Story (20+ characters)')),
              TextField(controller: amount, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Requested amount (KSh)')),
              TextField(controller: region, decoration: const InputDecoration(labelText: 'Broad area (optional)')),
              const Padding(padding: EdgeInsets.only(top: 10), child: Text('Do not include personal contact details, identity information, medical records, or a precise address.', style: TextStyle(fontSize: 12))),
            ]);
          },
        )),
        actions: [
          TextButton(onPressed: busy ? null : () => Navigator.pop(context, false), child: const Text('Cancel')),
          FilledButton(onPressed: busy ? null : submit, child: Text(busy ? 'Submitting…' : 'Submit for review')),
        ],
      );
}

class DataListPage extends StatefulWidget {
  const DataListPage({super.key, required this.title, required this.load});
  final String title;
  final Future<List<AidRequest>> Function() load;

  @override
  State<DataListPage> createState() => _DataListPageState();
}

class _DataListPageState extends State<DataListPage> {
  late Future<List<AidRequest>> future;

  @override
  void initState() {
    super.initState();
    future = widget.load();
  }

  void reload() => setState(() => future = widget.load());

  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(22), children: [
        Text(widget.title, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
        const SizedBox(height: 14),
        FutureBuilder<List<AidRequest>>(
          future: future,
          builder: (context, snapshot) => snapshot.hasError
              ? Problem(message: '${snapshot.error}', retry: reload)
              : snapshot.connectionState == ConnectionState.waiting
                  ? const Center(child: CircularProgressIndicator())
                  : (snapshot.data?.isEmpty ?? true)
                      ? const Empty(message: 'Nothing here yet.')
                      : Column(children: [for (final request in snapshot.data!) RequestCard(request: request)]),
        ),
      ]);
}

class ContactInboxPage extends StatefulWidget {
  const ContactInboxPage({super.key, required this.api});
  final AidApi api;

  @override
  State<ContactInboxPage> createState() => _ContactInboxPageState();
}

class _ContactInboxPageState extends State<ContactInboxPage> {
  late Future<List<Map<String, dynamic>>> future;

  @override
  void initState() {
    super.initState();
    future = widget.api.myContactRequests();
  }

  void reload() => setState(() => future = widget.api.myContactRequests());

  Future<void> consent(Map<String, dynamic> row, bool approve, String? channel) async {
    try {
      await widget.api.consentToContact('${row['id']}', approve: approve, channel: channel);
      reload();
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error')));
    }
  }

  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(22), children: [
        Row(children: [
          const Expanded(child: Text('Contact requests', style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold))),
          IconButton(onPressed: reload, icon: const Icon(Icons.refresh)),
        ]),
        const Text('Approve or decline each helper request. The current service records consent and a selected channel; it does not send personal contact details.'),
        FutureBuilder<List<Map<String, dynamic>>>(
          future: future,
          builder: (context, snapshot) {
            if (snapshot.hasError) return Problem(message: '${snapshot.error}', retry: reload);
            if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
            final rows = snapshot.data ?? [];
            if (rows.isEmpty) return const Empty(message: 'No contact requests yet.');
            return Column(children: [
              for (final row in rows)
                Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${row['title'] ?? 'Request'}', style: const TextStyle(fontWeight: FontWeight.bold)),
                  Text('Status: ${row['status'] ?? 'pending'}'),
                  if (row['status'] == 'pending') Wrap(spacing: 8, children: [
                    OutlinedButton(onPressed: () => consent(row, false, null), child: const Text('Decline')),
                    FilledButton(onPressed: () => consent(row, true, 'email'), child: const Text('Approve email')),
                    FilledButton(onPressed: () => consent(row, true, 'whatsapp'), child: const Text('Approve WhatsApp')),
                  ]),
                ]))),
            ]);
          },
        ),
      ]);
}

class DonationsPage extends StatelessWidget {
  const DonationsPage({super.key, required this.api});
  final AidApi api;

  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(22), children: [
        const Text('Donations', style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
        const SizedBox(height: 8),
        const Text('Payment initiation is disabled until the licensed payment arrangement, Daraja verification and required approvals are in place.'),
        const SizedBox(height: 14),
        FutureBuilder<List<dynamic>>(
          future: api.donations(),
          builder: (context, snapshot) => snapshot.hasError
              ? Problem(message: '${snapshot.error}', retry: () {})
              : snapshot.connectionState == ConnectionState.waiting
                  ? const Center(child: CircularProgressIndicator())
                  : (snapshot.data?.isEmpty ?? true)
                      ? const Empty(message: 'No provider-verified donation history to show.')
                      : Column(children: [for (final row in snapshot.data!) Card(child: ListTile(
                          leading: const Icon(Icons.volunteer_activism),
                          title: Text('KSh ${row is Map ? row['amount_kes'] ?? '—' : '—'}'),
                          subtitle: Text('${row is Map ? row['status'] ?? 'Status unavailable' : 'Status unavailable'}'),
                        ))]),
        ),
        const SizedBox(height: 16),
        const Text('No payment is initiated here, and an STK request alone would never mean payment success.', style: TextStyle(fontStyle: FontStyle.italic)),
      ]);
}

class AdminPage extends StatefulWidget {
  const AdminPage({super.key, required this.api, required this.user});
  final AidApi api;
  final AidUser? user;

  @override
  State<AdminPage> createState() => _AdminPageState();
}

class _AdminPageState extends State<AdminPage> {
  late Future<List<AidRequest>> future;

  @override
  void initState() {
    super.initState();
    future = widget.api.adminQueue();
  }

  void reload() => setState(() => future = widget.api.adminQueue());

  Future<void> moderate(AidRequest request, String decision) async {
    try {
      await widget.api.moderateRequest(request.id, decision);
      reload();
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error')));
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.user?.role != UserRole.admin) return const Empty(message: 'Administrator access requires an authenticated admin account.');
    return ListView(padding: const EdgeInsets.all(22), children: [
      Row(children: [
        const Expanded(child: Text('Admin review', style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold))),
        IconButton(onPressed: reload, icon: const Icon(Icons.refresh)),
      ]),
      const Text('The server enforces administrator authorization. Approval additionally fails closed until applicant verification is completed through an approved process.'),
      FutureBuilder<List<AidRequest>>(
        future: future,
        builder: (context, snapshot) {
          if (snapshot.hasError) return Problem(message: '${snapshot.error}', retry: reload);
          if (snapshot.connectionState == ConnectionState.waiting) return const Center(child: CircularProgressIndicator());
          final rows = snapshot.data ?? [];
          if (rows.isEmpty) return const Empty(message: 'No items in the review queue.');
          return Column(children: [for (final row in rows) Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(row.title, style: const TextStyle(fontWeight: FontWeight.bold)),
            Text('KSh ${row.amountKes} · ${row.status}'),
            Wrap(spacing: 8, children: [
              OutlinedButton(onPressed: () => moderate(row, 'rejected'), child: const Text('Reject')),
              FilledButton(onPressed: () => moderate(row, 'approved'), child: const Text('Approve')),
            ]),
          ])))]);
        },
      ),
    ]);
  }
}

class InterestDialog extends StatefulWidget {
  const InterestDialog({super.key, required this.api, required this.request});
  final AidApi api;
  final AidRequest request;

  @override
  State<InterestDialog> createState() => _InterestDialogState();
}

class _InterestDialogState extends State<InterestDialog> {
  bool busy = false;

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: const Text('Express interest'),
        content: Text('Send an interest request for “${widget.request.title}”? No message or personal contact details are shared. The applicant must approve a contact channel before the API allows private messaging.'),
        actions: [
          TextButton(onPressed: busy ? null : () => Navigator.pop(context), child: const Text('Cancel')),
          FilledButton(
            onPressed: busy ? null : () async {
              setState(() => busy = true);
              try {
                await widget.api.requestContact(widget.request.id);
                if (context.mounted) {
                  Navigator.pop(context);
                  ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Interest request sent; no contact details were shared.')));
                }
              } catch (error) {
                if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$error')));
              } finally {
                if (mounted) setState(() => busy = false);
              }
            },
            child: Text(busy ? 'Sending…' : 'Send request'),
          ),
        ],
      );
}

class SettingsPage extends StatefulWidget {
  const SettingsPage({super.key, required this.user, required this.onSignIn, required this.onSignOut});
  final AidUser? user;
  final ValueChanged<AidUser> onSignIn;
  final Future<void> Function() onSignOut;

  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  bool notifications = false;

  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(22), children: [
        const Text('Settings', style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
        const SizedBox(height: 8),
        SwitchListTile(
          value: notifications,
          onChanged: (value) => setState(() => notifications = value),
          title: const Text('Push notifications'),
          subtitle: const Text('Preference UI only; FCM/APNs delivery is not configured.'),
        ),
        const Divider(),
        if (widget.user == null)
          ListTile(
            leading: const Icon(Icons.login),
            title: const Text('Sign in or create account'),
            onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => AuthPage(api: AidApi(baseUrl: apiBaseUrl), onSignIn: widget.onSignIn))),
          )
        else
          ListTile(leading: const Icon(Icons.logout), title: const Text('Sign out'), onTap: () => widget.onSignOut()),
        const ListTile(leading: Icon(Icons.palette_outlined), title: Text('Ubuntu Aid — Premium Emerald'), subtitle: Text('Community support, with dignity.')),
      ]);
}

class Empty extends StatelessWidget {
  const Empty({super.key, required this.message});
  final String message;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 32),
        child: Center(child: Text(message, textAlign: TextAlign.center, style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant))),
      );
}

class Problem extends StatelessWidget {
  const Problem({super.key, required this.message, required this.retry});
  final String message;
  final VoidCallback retry;

  @override
  Widget build(BuildContext context) => Card(
        color: Theme.of(context).colorScheme.errorContainer,
        child: Padding(padding: const EdgeInsets.all(16), child: Column(children: [
          Text(message),
          TextButton.icon(onPressed: retry, icon: const Icon(Icons.refresh), label: const Text('Retry')),
        ])),
      );
}
