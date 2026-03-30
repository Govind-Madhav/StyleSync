import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter_animate/flutter_animate.dart';
import '../theme/app_theme.dart';
import 'home_screen.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  bool isLogin = true;
  int step = 1; // 1 = Login/Register Details, 2 = OTP Input
  
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();

  String errorMsg = "";
  bool isLoading = false;
  final String apiBase = "http://localhost:4000";

  String normalizePhone(String value) {
    return value.replaceAll(RegExp(r'[^0-9+]'), '');
  }

  Future<void> submitDetails() async {
    final email = _emailCtrl.text.trim().toLowerCase();
    final pwd = _passwordCtrl.text;
    final name = _nameCtrl.text.trim();
    final phone = normalizePhone(_phoneCtrl.text.trim());

    if (email.isEmpty || pwd.isEmpty) return;

    if (!isLogin) {
      if (name.isEmpty || phone.isEmpty) {
        setState(() => errorMsg = "Name and phone number are required for registration.");
        return;
      }
      if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email)) {
        setState(() => errorMsg = "Please enter a valid email address.");
        return;
      }
      if (!RegExp(r'^\+?[0-9]{7,15}$').hasMatch(phone)) {
        setState(() => errorMsg = "Phone number must be 7-15 digits (optional +).");
        return;
      }
      if (pwd.length < 8) {
        setState(() => errorMsg = "Password must be at least 8 characters.");
        return;
      }
    }

    setState(() {
      isLoading = true;
      errorMsg = "";
    });

    try {
      final endpoint = isLogin ? "/auth/login" : "/auth/register";
      final payload = isLogin
          ? {"identifier": email, "password": pwd}
          : {
              "email": email,
              "password": pwd,
              "name": name,
              "phoneNumber": phone,
              "metadata": {
                "name": name,
                "phoneNumber": phone,
              }
            };

      final response = await http.post(
        Uri.parse('$apiBase$endpoint'),
        headers: {"Content-Type": "application/json"},
        body: jsonEncode(payload),
      );

      final data = jsonDecode(response.body);

      if (response.statusCode >= 400) {
        throw Exception(data['message'] ?? data['error'] ?? "Auth failed");
      }

      if (isLogin) {
        String? token = data['accessToken'];
        if (token == null && data['tokens'] != null && data['tokens']['access'] != null) {
          token = data['tokens']['access']['token'];
        }
        if (token == null) throw Exception("No token received");

        final prefs = await SharedPreferences.getInstance();
        await prefs.setString('accessToken', token);

        if (!mounted) return;
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(builder: (_) => const HomeScreen()),
        );
      } else {
        setState(() {
          step = 2;
          errorMsg = "";
        });
      }
    } catch (e) {
      setState(() => errorMsg = e.toString().replaceAll("Exception: ", ""));
    } finally {
      setState(() => isLoading = false);
    }
  }

  Future<void> submitOtp() async {
    final otp = _otpCtrl.text;
    if (otp.length < 6) return;
    
    setState(() {
      isLoading = true;
      errorMsg = "";
    });

    try {
      final verifyRes = await http.post(
        Uri.parse('$apiBase/auth/verify-email'),
        headers: {"Content-Type": "application/json"},
        body: jsonEncode({"token": otp}),
      );
      final verifyData = jsonDecode(verifyRes.body);
      
      if (verifyRes.statusCode >= 400) {
        throw Exception(verifyData['message'] ?? verifyData['error'] ?? "OTP Verification failed");
      }

      final loginRes = await http.post(
        Uri.parse('$apiBase/auth/login'),
        headers: {"Content-Type": "application/json"},
        body: jsonEncode({"identifier": _emailCtrl.text.trim(), "password": _passwordCtrl.text}),
      );
      final loginData = jsonDecode(loginRes.body);

      if (loginRes.statusCode >= 400) {
        throw Exception(loginData['message'] ?? loginData['error'] ?? "Login failed after verification");
      }

      String? token = loginData['accessToken'];
      if (token == null && loginData['tokens'] != null && loginData['tokens']['access'] != null) {
        token = loginData['tokens']['access']['token'];
      }
      if (token == null) throw Exception("No token received after verification");

      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('accessToken', token);

      if (!mounted) return;
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const HomeScreen()),
      );

    } catch (e) {
      setState(() => errorMsg = e.toString().replaceAll("Exception: ", ""));
    } finally {
      setState(() => isLoading = false);
    }
  }

  Future<void> resendOtp() async {
    setState(() {
      isLoading = true;
      errorMsg = "";
    });

    try {
      final response = await http.post(
        Uri.parse('$apiBase/auth/resend-verification'),
        headers: {"Content-Type": "application/json"},
        body: jsonEncode({"identifier": _emailCtrl.text.trim()}),
      );
      final data = jsonDecode(response.body);
      if (response.statusCode >= 400) {
        throw Exception(data['message'] ?? data['error'] ?? "Failed to resend OTP");
      }
      setState(() => errorMsg = "✨ OTP sent again. Check your email.");
    } catch (e) {
      setState(() => errorMsg = e.toString().replaceAll("Exception: ", ""));
    } finally {
      setState(() => isLoading = false);
    }
  }

  Widget _buildStep1() {
    return Column(
      key: const ValueKey("step1"),
      children: [
        const Icon(Icons.auto_awesome, color: AppTheme.brand400, size: 48)
            .animate().scale(duration: 400.ms, curve: Curves.easeOutBack),
        const SizedBox(height: 16),
        Text(
          isLogin ? "Welcome Back" : "Join StyleSync",
          style: const TextStyle(fontSize: 28, fontWeight: FontWeight.bold, color: Colors.white),
        ).animate().fadeIn(delay: 100.ms),
        const SizedBox(height: 8),
        Text(
          isLogin ? "Log in to your account" : "Create your account",
          style: TextStyle(fontSize: 14, color: Colors.white.withOpacity(0.6)),
        ).animate().fadeIn(delay: 200.ms),
        const SizedBox(height: 32),
        
        if (errorMsg.isNotEmpty)
          Container(
            padding: const EdgeInsets.all(12),
            margin: const EdgeInsets.only(bottom: 20),
            decoration: BoxDecoration(
              color: errorMsg.contains("✨") ? Colors.green.withOpacity(0.1) : Colors.red.withOpacity(0.1),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: errorMsg.contains("✨") ? Colors.green.withOpacity(0.3) : Colors.red.withOpacity(0.3)),
            ),
            child: Row(
              children: [
                Icon(errorMsg.contains("✨") ? Icons.check_circle : Icons.error_outline, 
                     color: errorMsg.contains("✨") ? Colors.green : Colors.red, size: 20),
                const SizedBox(width: 12),
                Expanded(child: Text(errorMsg, style: TextStyle(color: errorMsg.contains("✨") ? Colors.green : Colors.redAccent))),
              ],
            ),
          ).animate().fadeIn().slideY(begin: -0.1, end: 0),

        GlassInputField(
          controller: _emailCtrl,
          hintText: "Email address",
          icon: Icons.email_outlined,
          keyboardType: TextInputType.emailAddress,
        ),
        
        if (!isLogin) ...[
          const SizedBox(height: 16),
          GlassInputField(
            controller: _nameCtrl,
            hintText: "Full Name",
            icon: Icons.person_outline,
          ).animate().fadeIn().slideY(begin: -0.1, end: 0),
          const SizedBox(height: 16),
          GlassInputField(
            controller: _phoneCtrl,
            hintText: "Phone Number",
            icon: Icons.phone_outlined,
            keyboardType: TextInputType.phone,
          ).animate().fadeIn().slideY(begin: -0.1, end: 0),
        ],

        const SizedBox(height: 16),
        GlassInputField(
          controller: _passwordCtrl,
          hintText: "Password",
          icon: Icons.lock_outline,
          obscureText: true,
        ),
        
        const SizedBox(height: 32),
        BrandGlowButton(
          text: isLogin ? "Log In" : "Sign Up",
          isLoading: isLoading,
          onPressed: submitDetails,
        ),
        
        const SizedBox(height: 24),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              isLogin ? "Don't have an account? " : "Already have an account? ",
              style: TextStyle(color: Colors.white.withOpacity(0.6)),
            ),
            GestureDetector(
              onTap: () {
                setState(() {
                  isLogin = !isLogin;
                  errorMsg = "";
                });
              },
              child: Text(
                isLogin ? "Create one" : "Log in",
                style: const TextStyle(color: AppTheme.brand400, fontWeight: FontWeight.bold),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildStep2() {
    return Column(
      key: const ValueKey("step2"),
      children: [
        const Icon(Icons.mark_email_read_outlined, color: AppTheme.brand400, size: 56)
            .animate().scale(duration: 400.ms, curve: Curves.easeOutBack),
        const SizedBox(height: 16),
        const Text(
          "Check your email",
          style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold, color: Colors.white),
        ).animate().fadeIn(delay: 100.ms),
        const SizedBox(height: 8),
        Text(
          "We sent a 6-digit code to ${_emailCtrl.text}",
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 14, color: Colors.white.withOpacity(0.6)),
        ).animate().fadeIn(delay: 200.ms),
        const SizedBox(height: 32),

        if (errorMsg.isNotEmpty)
          Container(
            padding: const EdgeInsets.all(12),
            margin: const EdgeInsets.only(bottom: 20),
            decoration: BoxDecoration(
              color: errorMsg.contains("✨") ? Colors.green.withOpacity(0.1) : Colors.red.withOpacity(0.1),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: errorMsg.contains("✨") ? Colors.green.withOpacity(0.3) : Colors.red.withOpacity(0.3)),
            ),
            child: Row(
              children: [
                Icon(errorMsg.contains("✨") ? Icons.check_circle : Icons.error_outline, 
                     color: errorMsg.contains("✨") ? Colors.green : Colors.red, size: 20),
                const SizedBox(width: 12),
                Expanded(child: Text(errorMsg, style: TextStyle(color: errorMsg.contains("✨") ? Colors.green : Colors.redAccent))),
              ],
            ),
          ).animate().fadeIn(),

        GlassInputField(
          controller: _otpCtrl,
          hintText: "000000",
          icon: Icons.shield_outlined,
          keyboardType: TextInputType.number,
        ),
        const SizedBox(height: 32),
        
        BrandGlowButton(
          text: "Verify & Log In",
          isLoading: isLoading,
          onPressed: submitOtp,
        ),
        const SizedBox(height: 24),
        TextButton(
          onPressed: isLoading ? null : resendOtp,
          child: const Text("Resend Code", style: TextStyle(color: AppTheme.brand400)),
        ),
        TextButton(
          onPressed: () {
            setState(() {
              step = 1;
              _otpCtrl.clear();
              errorMsg = "";
            });
          },
          child: Text("Cancel & Go Back", style: TextStyle(color: Colors.white.withOpacity(0.6))),
        )
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Container(
        decoration: AppTheme.cosmicBackground,
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 24),
              child: GlassCard(
                child: AnimatedSwitcher(
                  duration: const Duration(milliseconds: 500),
                  transitionBuilder: (Widget child, Animation<double> animation) {
                    return FadeTransition(
                      opacity: animation,
                      child: SlideTransition(
                        position: Tween<Offset>(
                          begin: const Offset(0.0, 0.1),
                          end: Offset.zero,
                        ).animate(animation),
                        child: child,
                      ),
                    );
                  },
                  child: step == 1 ? _buildStep1() : _buildStep2(),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
