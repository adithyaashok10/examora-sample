import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:examora_app/app/app_router.dart';
import 'package:examora_app/app/examora_app.dart';
import 'package:examora_app/core/accessibility/accessibility_config.dart';
import 'package:examora_app/core/config/env_config.dart';
import 'package:examora_app/features/administrator/presentation/admin_dashboard_screen.dart';
import 'package:examora_app/features/authentication/domain/models/user_model.dart';
import 'package:examora_app/features/authentication/presentation/auth_provider.dart';
import 'package:examora_app/features/faculty/presentation/faculty_dashboard_screen.dart';
import 'package:examora_app/features/student/presentation/student_dashboard_screen.dart';

void main() {
  test('EnvConfig avoids hardcoded localhost on Android and builds LAN / HTTPS endpoints cleanly', () {
    expect(EnvConfig.buildLanApiUrl('192.168.1.42'), 'http://192.168.1.42:8000/api');
    expect(EnvConfig.normalizeApiUrl('https://examora.university.edu/'), 'https://examora.university.edu/api');
    expect(EnvConfig.normalizeApiUrl('10.0.2.2:8000'), 'http://10.0.2.2:8000/api');
  });

  test('Role-based router guards enforce Student, Faculty, and Administrator boundaries', () {
    const unauth = AuthState(initialized: true);
    expect(evaluateRouteRedirect(auth: unauth, path: '/'), '/login');
    expect(evaluateRouteRedirect(auth: unauth, path: '/student'), '/login');
    expect(evaluateRouteRedirect(auth: unauth, path: '/faculty'), '/login');
    expect(evaluateRouteRedirect(auth: unauth, path: '/admin'), '/login');
    expect(evaluateRouteRedirect(auth: unauth, path: '/exams/session/5'), '/login');
    expect(evaluateRouteRedirect(auth: unauth, path: '/settings'), isNull);

    const stu = AuthState(
      initialized: true,
      token: 'tok',
      user: UserModel(id: 1, email: 's@u.edu', fullName: 'S', role: UserRole.student),
    );
    expect(evaluateRouteRedirect(auth: stu, path: '/login'), '/student');
    expect(evaluateRouteRedirect(auth: stu, path: '/faculty'), '/student');
    expect(evaluateRouteRedirect(auth: stu, path: '/admin'), '/student');
    expect(evaluateRouteRedirect(auth: stu, path: '/student'), isNull);
    expect(evaluateRouteRedirect(auth: stu, path: '/exams/session/5'), isNull);

    const fac = AuthState(
      initialized: true,
      token: 'tok',
      user: UserModel(id: 2, email: 'f@u.edu', fullName: 'F', role: UserRole.faculty),
    );
    expect(evaluateRouteRedirect(auth: fac, path: '/login'), '/faculty');
    expect(evaluateRouteRedirect(auth: fac, path: '/student'), '/faculty');
    expect(evaluateRouteRedirect(auth: fac, path: '/exams/session/5'), '/faculty');
    expect(evaluateRouteRedirect(auth: fac, path: '/admin'), '/faculty');
    expect(evaluateRouteRedirect(auth: fac, path: '/faculty/upload'), isNull);

    const adm = AuthState(
      initialized: true,
      token: 'tok',
      user: UserModel(id: 3, email: 'a@u.edu', fullName: 'A', role: UserRole.admin),
    );
    expect(evaluateRouteRedirect(auth: adm, path: '/login'), '/admin');
    expect(evaluateRouteRedirect(auth: adm, path: '/admin'), isNull);
    expect(evaluateRouteRedirect(auth: adm, path: '/faculty'), isNull);
    expect(evaluateRouteRedirect(auth: adm, path: '/student'), '/admin');
  });

  testWidgets('AdaptiveScaffold renders NavigationBar on mobile and NavigationRail on desktop', (tester) async {
    tester.view.physicalSize = const Size(400, 820);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      const ProviderScope(child: MaterialApp(home: StudentDashboardScreen(autoLoad: false))),
    );
    await tester.pump();
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(find.byType(NavigationRail), findsNothing);

    tester.view.physicalSize = const Size(1280, 840);
    await tester.pump();
    expect(find.byType(NavigationRail), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing);
  });

  testWidgets('Faculty & Admin dashboards render desktop tables without overflow', (tester) async {
    tester.view.physicalSize = const Size(1320, 960);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);

    await tester.pumpWidget(
      const ProviderScope(child: MaterialApp(home: FacultyDashboardScreen(autoLoad: false))),
    );
    await tester.pump();
    expect(find.text('Examination Courseware (0)'), findsOneWidget);

    await tester.pumpWidget(
      const ProviderScope(child: MaterialApp(home: AdminDashboardScreen(autoLoad: false))),
    );
    await tester.pump();
    expect(find.text('User Management (0)'), findsOneWidget);
    expect(find.text('Security Audit Logs & System Activity (0)'), findsOneWidget);
  });

  testWidgets('AccessibilityConfig scales UI typography up to 200%', (tester) async {
    await tester.pumpWidget(const ProviderScope(child: ExamoraApp(autoRestoreSession: false)));
    final container = ProviderScope.containerOf(tester.element(find.byType(ExamoraApp)));
    container.read(accessibilityConfigProvider.notifier).applyMode(AccessibilityMode.lowVision);
    container.read(accessibilityConfigProvider.notifier).setTextScale(2.0);
    await tester.pump();

    final state = container.read(accessibilityConfigProvider);
    expect(state.themeVariant, AdaptiveThemeVariant.yellowBlack);
    expect(state.textScaleFactor, 2.0);
  });
}
