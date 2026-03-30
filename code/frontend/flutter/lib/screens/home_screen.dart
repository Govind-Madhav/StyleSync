import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter_animate/flutter_animate.dart';
import '../theme/app_theme.dart';
import 'static_tryon_screen.dart';
import 'live_tryon_screen.dart';
import 'login_screen.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  Future<void> _logout(BuildContext context) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('accessToken');
    if (!context.mounted) return;
    Navigator.pushReplacement(context, MaterialPageRoute(builder: (_) => const LoginScreen()));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Container(
        decoration: AppTheme.cosmicBackground,
        child: SafeArea(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Custom Glass App Bar
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 24.0, vertical: 16.0),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            gradient: const LinearGradient(
                              colors: [AppTheme.brand400, Colors.purpleAccent],
                              begin: Alignment.topLeft,
                              end: Alignment.bottomRight,
                            ),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Icon(Icons.auto_awesome, color: Colors.white, size: 24),
                        ).animate().scale(),
                        const SizedBox(width: 12),
                        const Text(
                          "StyleSync",
                          style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold, color: Colors.white),
                        ).animate().fadeIn(),
                      ],
                    ),
                    IconButton(
                      icon: const Icon(Icons.logout, color: Colors.white70),
                      onPressed: () => _logout(context),
                    ).animate().fadeIn(),
                  ],
                ),
              ),
              
              const SizedBox(height: 24),
              // Welcome Text
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 24.0),
                child: const Text(
                  "Virtual Try-On",
                  style: TextStyle(fontSize: 32, fontWeight: FontWeight.w900, color: Colors.white),
                ).animate().slideX(begin: -0.2).fadeIn(),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 24.0),
                child: Text(
                  "Choose an AI-powered experience below.",
                  style: TextStyle(fontSize: 16, color: Colors.white.withOpacity(0.6)),
                ).animate().slideX(begin: -0.2, delay: 100.ms).fadeIn(delay: 100.ms),
              ),

              const SizedBox(height: 48),

              // Cards
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 24.0),
                  child: Column(
                    children: [
                      _buildFeatureCard(
                        context: context,
                        title: "Static AI",
                        subtitle: "Generate high-res photorealistic try-on results.",
                        iconData: Icons.image_outlined,
                        gradientColors: [AppTheme.brand500, AppTheme.brand600],
                        screen: const StaticTryOnScreen(),
                        delay: 200,
                      ),
                      const SizedBox(height: 24),
                      _buildFeatureCard(
                        context: context,
                        title: "Live AR",
                        subtitle: "Real-time virtual mirror using device camera.",
                        iconData: Icons.camera_alt_outlined,
                        gradientColors: [Colors.purpleAccent, Colors.deepPurpleAccent],
                        screen: const LiveTryOnScreen(),
                        delay: 300,
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildFeatureCard({
    required BuildContext context,
    required String title,
    required String subtitle,
    required IconData iconData,
    required List<Color> gradientColors,
    required Widget screen,
    required int delay,
  }) {
    return GestureDetector(
      onTap: () {
        Navigator.push(context, MaterialPageRoute(builder: (_) => screen));
      },
      child: GlassCard(
        padding: const EdgeInsets.all(0),
        child: Container(
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            border: Border(left: BorderSide(color: gradientColors[0], width: 4)),
          ),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  gradient: LinearGradient(colors: gradientColors),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Icon(iconData, color: Colors.white, size: 32),
              ),
              const SizedBox(width: 20),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: Colors.white),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      subtitle,
                      style: TextStyle(fontSize: 14, color: Colors.white.withOpacity(0.6)),
                    ),
                  ],
                ),
              ),
              Icon(Icons.arrow_forward_ios, color: Colors.white.withOpacity(0.3), size: 20),
            ],
          ),
        ),
      ).animate().fadeIn(delay: delay.ms).slideY(begin: 0.1, delay: delay.ms),
    );
  }
}
